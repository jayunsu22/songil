/* 신제품확인.js 가 찾아낸 '새로 올라옴' 목록에, 에어테이블에 넣을 수 있을 만큼의
 * 상세(카테고리·세부분류·이미지·상세주소)를 채워 넣는다.
 *
 * 사용법: node filmdb/신제품수집.js
 * 들어오는 것: filmdb/cache/변동보고.json  (신제품확인.js 가 쓴 것)
 * 나가는 것:  filmdb/cache/신제품상세.json
 *
 * 브랜드마다 상세를 주는 방식이 다르다. 다 직접 열어 확인한 것이다:
 *   삼성  /api/sync.php 가 카테고리·이미지까지 다 준다. 상세주소는 goods_view.html?id=<제품id>.
 *         (2026-11 개편 전 주소 goods/detail.php?num=N 은 모두 목록으로 301 된다)
 *   LX    상세 페이지의 breadcrumb 이 "인테리어필름 > 솔리드 > 소프트터치 > 클린 화이트".
 *         이미지는 m2img.lxzin.com/zinPrd/... 하나뿐이다.
 *   한솔  상세 페이지에 제품 코드가 아예 없다. 기존 14건이 그랬듯 색상명을 코드 자리에 넣고
 *         특성을 '코드미확인' 으로 둔다. 카테고리는 '디자인 설명' 글귀에서 가린다.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 쉬기 = (ms) => new Promise((r) => setTimeout(r, ms));
const 캐시 = (이름) => path.join(__dirname, 'cache', 이름);

async function 받기(주소) {
  for (let 시도 = 1; 시도 <= 3; 시도++) {
    try {
      const r = await fetch(주소, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; filmdamoa/1.0)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (시도 === 3) throw e;
      await 쉬기(1500 * 시도);
    }
  }
}

/* ---------- 삼성 ---------- */

// 삼성이 쓰는 대분류 이름을 우리 쪽 이름으로 옮긴다.
const 삼성대분류 = {
  '우드': '우드',
  '솔리드': '솔리드',
  '스톤 & 마블': '스톤마블',
  '메탈': '메탈',
  '패브릭 & 레더': '패브릭',
  '벌사타일': '스톤마블',     // 기존 4건이 스톤마블/버사타일 로 들어와 있다
  '윈도우 필름': '솔리드',     // 기존 2건이 솔리드/윈도우필름 이다
};

async function 삼성(새것) {
  const j = JSON.parse(await 받기('https://samsungfilm.co.kr/api/sync.php?t=' + Date.now()));
  const 칸 = Object.values(j).find((o) => o && o.key === 'soif_products');
  const 전부 = (칸 && 칸.value) || [];
  const 코드로 = new Map(전부.map((p) => [String(p.code || '').trim(), p]));

  return 새것.map((x) => {
    const p = 코드로.get(x.코드);
    if (!p) return { ...x, 제조사: '삼성', 실패: '사이트 목록에서 사라졌다' };
    // imgPattern 이 무늬 전면, imgCloseup 이 확대다. 색을 뽑으려면 전면이 맞다.
    const 그림 = p.imgPattern || p.imgCloseup || '';
    const 주소화 = (u) => (!u ? null : /^https?:/.test(u) ? u
      : 'https://samsungfilm.co.kr/' + String(u).replace(/^\//, ''));
    return {
      제조사: '삼성',
      코드: x.코드,
      색상명: p.name || x.이름 || null,
      카테고리: 삼성대분류[p.categoryMain] || p.categoryMain || null,
      세부분류: p.categorySub || null,
      썸네일URL: 주소화(그림),
      원본이미지URL: 주소화(p.imgCloseup || 그림),
      상세페이지URL: p.id ? 'https://samsungfilm.co.kr/goods_view.html?id=' + encodeURIComponent(p.id) : null,
      특성: /방염/.test(String(p.fireproof || '')) && !/비방염/.test(String(p.fireproof || '')) ? '방염' : null,
      설명: p.description || null,
    };
  });
}

/* ---------- LX ---------- */

// LX 가 쓰는 대분류 이름을 우리 쪽 이름으로 옮긴다. 기존 510건이 쓰는 말과 맞춘다.
const LX대분류 = {
  '우드': '우드', '솔리드': '솔리드', '메탈': '메탈',
  '스톤': '스톤마블', '마블': '스톤마블', '스톤&마블': '스톤마블',
  '텍스타일': '패브릭', '패브릭': '패브릭', '레더': '레더',
};

// 사이트는 '프리미엄 우드' 로 띄워 쓰는데 우리 DB 는 '프리미엄우드' 로 붙여 쓴다.
// 그냥 넣으면 에어테이블 선택지가 '프리미엄 우드' 와 '프리미엄우드' 로 둘이 되고,
// 화면 재질별 목록에도 같은 것이 두 줄로 뜬다. 기존 이름에 맞춰 붙인다.
// (콘크리트/모르타르 는 사이트도 우리도 빗금째 한 덩어리 이름이라 그대로 둔다.)
function LX세부(s) {
  if (!s) return null;
  const 붙임 = String(s).replace(/\s+/g, '');
  const 이미있는것 = ['빅스톤', '빅우드', '클래식우드', '프리미엄우드', '소프트터치', '콘크리트/모르타르'];
  return 이미있는것.indexOf(붙임) >= 0 ? 붙임 : String(s).replace(/\s+/g, ' ').trim();
}

async function LX(새것) {
  const 결과 = [];
  for (const x of 새것) {
    try {
      const 글 = await 받기(x.주소);
      // breadcrumb: 제품보기 | 인테리어필름 | 솔리드 | 소프트터치 | 클린 화이트
      // breadcrumb_list 는 <div> 이고 안에는 <span> 만 들어 있다. 첫 </div> 가 닫는 짝이다.
      const b = 글.match(/class="breadcrumb_list[^"]*"[^>]*>([\s\S]{0,900}?)<\/div>/);
      let 길 = [];
      if (b) {
        길 = b[1].replace(/<[^>]+>/g, '|').split('|')
          .map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
      }
      const i = 길.indexOf('인테리어필름');
      const 대 = i >= 0 ? 길[i + 1] : null;
      const 소 = i >= 0 ? 길[i + 2] : null;
      // LX 는 사진 주소를 두 가지로 쓴다. 올린 시기가 다를 뿐 둘 다 멀쩡한 견본 사진이다.
      //   새것  m2img.lxzin.com/zinPrd/expandFileSeq/...jpg
      //   옛것  m2img.lxzin.com/upload/product/...jpg/dims/resize/240x240   (2021년쯤)
      // 'zinPrd' 만 보면 옛것 58건이 통째로 '이미지 없음' 이 된다.
      // 옛것의 /dims/resize/240x240 은 줄인 판을 달라는 꼬리다. 떼야 원본이 온다 -
      // 240px 로 색을 뽑으면 가는 나뭇결이 뭉개져 대비폭이 실제보다 작게 나온다.
      let 그림 = (글.match(/https:\/\/m2img\.lxzin\.com\/zinPrd\/[^"']+?\.(?:jpg|jpeg|png)/i) || [])[0] || null;
      if (!그림) {
        그림 = (글.match(/https:\/\/m2img\.lxzin\.com\/upload\/[^"']+?\.(?:jpg|jpeg|png)/i) || [])[0] || null;
        // 옛것은 _thumb_l 이 붙은 썸네일이라 550x550 인데도 5KB 로 눌려 있다. 이름에서
        // _thumb_? 를 떼면 같은 크기의 40KB 원본이 온다(58건 전부 확인). 눌린 쪽으로 색을
        // 뽑으면 가는 결이 JPEG 뭉개짐에 묻혀 대비폭이 실제보다 작게 나온다.
        if (그림) 그림 = 그림.replace(/_thumb_[a-z]\./i, '.');
      }
      결과.push({
        제조사: 'LX',
        코드: x.코드,
        색상명: x.이름 || null,
        카테고리: (대 && LX대분류[대.replace(/\s+/g, '')]) || 대 || null,
        세부분류: LX세부(소 || 대),
        썸네일URL: 그림,
        원본이미지URL: 그림,
        상세페이지URL: x.주소,
        특성: null,
        설명: null,
        실패: 그림 ? undefined : '이미지를 못 찾았다',
      });
    } catch (e) {
      결과.push({ 제조사: 'LX', 코드: x.코드, 색상명: x.이름, 상세페이지URL: x.주소, 실패: e.message });
    }
    process.stdout.write('LX ' + 결과.length + '/' + 새것.length + '\r');
    await 쉬기(400);
  }
  console.log('');
  return 결과;
}

/* ---------- 한솔 ---------- */

// 한솔은 카테고리 칸이 없다. '디자인 설명' 과 제품명에서 가린다.
// 순서가 중요하다 - '스톤 패턴' 이 '우드' 보다 먼저 걸려야 '플라스터화이트' 가 스톤이 된다.
// '타일' 은 '프렌치스타일' 에 걸린다. 앞에 '스' 가 붙은 것은 뺀다.
// '브레시아' 는 대리석 이름이지만 한솔에서는 우드 제품 이름이다(브레시아티크). 규칙에서 뺐다.
const 한솔낌새 = [
  [/가죽|레더/, '레더', '레더'],
  [/우드|오크|월넛|베니아|무늬목|나뭇결|원목|티크|애쉬|메이플/, '우드', '우드'],
  [/패브릭|직조|직물|린넨|텍스타일/, '패브릭', '패브릭'],
  [/마블|대리석|트래버틴/, '스톤마블', '스톤'],
  [/스톤|콘크리트|플라스터|스타코|테라조|세라믹|(?<!스)타일/, '스톤마블', '스톤'],
  [/메탈|금속|헤어라인|스테인/, '메탈', '메탈'],
];

// 글귀만으로는 못 가리는 것. 같은 제품 줄의 다른 색을 보고 사람이 정한 것이다.
//   엘리다크브라운 - 짝인 '엘리내추럴' 이 오크다("섹션마다 빛을 다르게 반사" 가 같은 줄).
const 한솔손봄 = {
  '엘리다크브라운': ['우드', '우드'],
};

async function 한솔(새것) {
  const 결과 = [];
  for (const x of 새것) {
    try {
      const 글 = await 받기(x.주소);
      // 한솔 상세는 사진을 둘 올린다. 어느 쪽인지 HTML 주석이 말해 준다:
      //   <!-- 제품썸네일이미지 -->  첫 장. 실내 연출 사진인 경우가 많다(세탁기가 찍힌 것도 있다).
      //   <!-- 제품이미지 -->        필름 견본을 평평하게 찍은 것. 색을 뽑을 것은 이쪽이다.
      // 첫 장을 쓰면 방 사진에서 색을 뽑게 된다. 리유베이지 SM 이 그래서 균일도 63 이 나왔다.
      const 견본 = (글.match(/<!--\s*제품이미지\s*-->[\s\S]{0,400}?<img[^>]+src="([^"]+)"/) || [])[1];
      const 연출 = (글.match(/<!--\s*제품썸네일이미지\s*-->[\s\S]{0,400}?<img[^>]+src="([^"]+)"/) || [])[1];
      const 첫장 = (글.match(/<img[^>]+src="([^"]+)"[^>]*class="view_img"/) || [])[1];
      const 그림 = 견본 || 연출 || 첫장 || null;
      const 견본없음 = !견본;
      // '디자인 설명' 칸. <th>디자인 설명</th><td>...</td>
      const 설명 = ((글.match(/디자인\s*설명[\s\S]{0,200}?<td[^>]*>([\s\S]{0,300}?)<\/td>/) || [])[1] || '')
        .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || null;
      const 방염 = /\bSM\b|준불연|방염/.test(x.이름 + ' ' + (설명 || ''));

      let 카테고리 = null, 세부분류 = null, 미심쩍음 = null;
      const 손봄 = 한솔손봄[x.이름.replace(/\s+/g, '')];
      if (손봄) { [카테고리, 세부분류] = 손봄; }
      else {
        for (const [규칙, 대, 소] of 한솔낌새) {
          if (규칙.test((설명 || '') + ' ' + x.이름)) { 카테고리 = 대; 세부분류 = 소; break; }
        }
        // 글귀에 재질을 가리킬 말이 하나도 없으면 솔리드로 두되 표시를 남긴다.
        if (!카테고리) { 카테고리 = '솔리드'; 세부분류 = '솔리드'; 미심쩍음 = '설명에 재질 단서가 없다'; }
      }

      결과.push({
        제조사: '한솔',
        // 한솔 사이트에는 HSF 코드가 없다. 기존 14건과 같이 색상명을 코드 자리에 넣는다.
        코드: x.이름,
        색상명: x.이름,
        카테고리: 카테고리,
        세부분류: 방염 ? '방염' : 세부분류,
        썸네일URL: 그림 ? 'https://www.hansolhomedeco.co.kr' + 그림 : null,
        원본이미지URL: 그림 ? 'https://www.hansolhomedeco.co.kr' + 그림 : null,
        상세페이지URL: x.주소,
        특성: '코드미확인',
        설명: 설명,
        미심쩍음: 미심쩍음 || (견본없음 ? '견본 사진이 없어 연출 사진에서 색을 뽑는다' : null),
        실패: 그림 ? undefined : '이미지를 못 찾았다',
      });
    } catch (e) {
      결과.push({ 제조사: '한솔', 코드: x.이름, 색상명: x.이름, 상세페이지URL: x.주소, 실패: e.message });
    }
    process.stdout.write('한솔 ' + 결과.length + '/' + 새것.length + '\r');
    await 쉬기(500);
  }
  console.log('');
  return 결과;
}

/* ---------- 실행 ---------- */

(async () => {
  const 보고 = JSON.parse(fs.readFileSync(캐시('변동보고.json'), 'utf8'));
  const 전체 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'film', 'film-db.json'), 'utf8'));

  const 모은것 = [];
  모은것.push(...await 삼성(보고.브랜드.삼성.새로올라옴 || []));
  모은것.push(...await LX(보고.브랜드.LX.새로올라옴 || []));
  모은것.push(...await 한솔(보고.브랜드.한솔.새로올라옴 || []));

  // 이미 있는 것과 겹치지 않는지 한 번 더 본다. 사이에 누가 넣었을 수도 있다.
  const 있는키 = new Set(전체.map((p) => p.제조사 + '|' + String(p.코드).toUpperCase().replace(/\s+/g, '')));
  모은것.forEach((x) => {
    if (있는키.has(x.제조사 + '|' + String(x.코드).toUpperCase().replace(/\s+/g, ''))) x.실패 = '이미 DB 에 있다';
  });

  const 쓸것 = 모은것.filter((x) => !x.실패);
  const 못쓴것 = 모은것.filter((x) => x.실패);

  fs.writeFileSync(캐시('신제품상세.json'),
    JSON.stringify({ 생성일: new Date().toISOString().slice(0, 10), 제품: 쓸것, 실패: 못쓴것 }, null, 1));

  console.log('\n모은 것 ' + 모은것.length + '건 → 넣을 수 있는 것 ' + 쓸것.length + '건');
  const 묶음 = {};
  쓸것.forEach((x) => {
    const k = x.제조사 + ' ' + x.카테고리 + '/' + x.세부분류;
    묶음[k] = (묶음[k] || 0) + 1;
  });
  Object.entries(묶음).sort().forEach(([k, n]) => console.log('  ' + String(n).padStart(3) + '  ' + k));
  if (못쓴것.length) {
    console.log('\n못 넣는 것 ' + 못쓴것.length + '건:');
    못쓴것.forEach((x) => console.log('  ' + x.제조사 + ' ' + x.코드 + ' — ' + x.실패));
  }
})();
