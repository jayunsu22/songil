/* 제조사 사이트의 현재 목록과 우리 DB 를 맞대어 본다.
 *   신제품  = 사이트에는 있는데 우리에게 없는 것
 *   단종후보 = 우리에게는 있는데 사이트에서 사라진 것
 *
 * 사용법: node filmdb/신제품확인.js            (전부)
 *         node filmdb/신제품확인.js 삼성 LX     (일부만)
 * 결과는 filmdb/cache/신제품확인.json 에도 남긴다.
 *
 * 브랜드마다 목록을 주는 곳이 다르다. 다 직접 찾아 확인한 것이다:
 *   삼성  POST /ajax/item/item_list_json.php  (pageScale 과 pageScaleDefault 를 같이 크게)
 *   영림  GET  /list/api/?page=N              (한 쪽 30건, film_no 가 코드)
 *   LX    GET  /zin/category/a120000?page=N   (img alt = "분류 | 색상명 | 코드")
 *   현대  GET  /Product/Product/ListData?...&pageSize=10000  (JSON 이 아니라 HTML 조각)
 *   한솔  GET  /extension/deco/product/index.do?...&pageIndex=N  (코드가 없어 이름으로 맞춘다)
 *
 * 예림은 못 한다. 홈페이지 제품목록에 인테리어필름이 17건밖에 없다(우리 DB 는 242건).
 * 전체 목록을 공개하지 않는다 - 우리 데이터는 다른 경로로 들어온 것이다.
 *
 * '단종후보' 라고 부르는 이유: 사이트에서 빠졌다고 반드시 단종은 아니다.
 * 재고만 남겨두고 목록에서 내리기도 하고, 사이트 개편 중 누락되기도 한다. 사람이 확인해야 한다.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 쉬기 = (ms) => new Promise((r) => setTimeout(r, ms));

async function 받기(주소, 옵션) {
  for (let 시도 = 1; 시도 <= 3; 시도++) {
    try {
      const r = await fetch(주소, 옵션);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (시도 === 3) throw e;
      await 쉬기(1500 * 시도);
    }
  }
}

// 코드는 사람이 넣은 값이라 공백·대소문자가 들쭉날쭉하다. 비교 전에 눌러 편다.
//
// 제조사마다 한 번 더 눌러야 하는 것이 있다:
//   삼성 - 우리 DB 는 'SG/SF 315', 새 사이트는 'SG 315' 다. 뒤쪽 짝(/SF)을 떼고 맞춘다.
//   현대 - 우리 DB 는 'ZX145(XP105)' 처럼 괄호가 붙은 것이 있다. 괄호 안을 떼고 맞춘다.
function 코드키(s, 제조사) {
  let t = String(s || '').toUpperCase().replace(/\s+/g, '').trim();
  if (제조사 === '삼성') t = t.replace(/^([A-Z]{1,3})\/[A-Z]{1,3}/, '$1');
  if (제조사 === '현대') {
    t = t.replace(/\(.*$/, '');
    // 현대 코드는 이미지 파일명에서 뽑는데 파일을 다시 올리면 꼬리가 붙는다
    // (S244_NEW_COPY, W011_1). 같은 제품이므로 꼬리를 뗀다.
    t = t.replace(/_NEW_COPY$|_COPY$|_\d+$/g, '');
  }
  return t;
}
// 한솔은 코드가 사이트에 없어 이름으로 맞춘다. 그런데 같은 제품을 양쪽이 다르게 적는다
// (내추럴크랙오크 ↔ 내츄럴크랙오크). 읽는 소리가 같은 표기를 하나로 눌러 편다.
const 이름키 = (s) => String(s || '')
  .replace(/\s+/g, '')
  .replace(/츄/g, '추').replace(/쥬/g, '주').replace(/셔/g, '서')
  .replace(/네이/g, '내이').replace(/내츄/g, '내추')
  .trim();

/* ---------- 제조사별 현재 목록 ---------- */

const 수집 = {
  async 삼성() {
    // 2026-11 사이트를 통째로 바꿨다. 예전 /ajax/item/item_list_json.php 는 404 다.
    // 지금은 /api/sync.php 가 soif_products 로 현재 목록을 준다(js/products-seed.js 는 내장 예비본).
    const j = JSON.parse(await 받기('https://samsungfilm.co.kr/api/sync.php?t=' + Date.now()));
    const 칸 = Object.values(j).find((o) => o && o.key === 'soif_products');
    const 것 = (칸 && 칸.value) || [];
    return 것.map((p) => ({
      코드: String(p.code || '').trim(),
      이름: String(p.name || '').trim(),
      신제품표시: !!p.isNew,
      주소: 'https://samsungfilm.co.kr/goods_list.html?lang=Ko',
    })).filter((x) => x.코드);
  },

  async 영림() {
    const 것 = [];
    for (let 쪽 = 1; 쪽 <= 60; 쪽++) {
      const j = JSON.parse(await 받기('https://ylfilm.co.kr/list/api/?page=' + 쪽));
      (j.film_items || []).forEach((f) => 것.push({
        코드: String(f.film_no || '').trim(),
        이름: String(f.film_name || '').trim(),
        주소: 'https://ylfilm.co.kr/detail/' + f.if_code,
      }));
      if (쪽 >= (j.total_pages || 1)) break;
      await 쉬기(300);
    }
    return 것.filter((x) => x.코드);
  },

  async LX() {
    const 것 = [];
    for (let 쪽 = 1; 쪽 <= 80; 쪽++) {
      const 글 = await 받기('https://www.lxzin.com/zin/category/a120000?page=' + 쪽);
      const 정규 = /href="(\/zin\/product\/\d+)"[^>]*class="thumb_area"[^>]*>\s*<img[^>]*alt="([^"]*)"/g;
      let m, 이번 = 0;
      while ((m = 정규.exec(글))) {
        const 조각 = m[2].split('|').map((s) => s.trim()).filter(Boolean);
        const 코드 = 조각[조각.length - 1];
        if (!코드) continue;
        if (!것.some((x) => x.코드 === 코드)) 이번++;
        것.push({ 코드: 코드, 이름: 조각[조각.length - 2] || '', 주소: 'https://www.lxzin.com' + m[1] });
      }
      if (!이번) break;
      await 쉬기(300);
    }
    return 것;
  },

  async 현대() {
    // JSON 이 아니라 목록 HTML 조각을 준다. 코드는 이미지 파일명에 들어 있다.
    const 글 = await 받기('https://www.ebodaq.com/Product/Product/ListData' +
      '?pattern=&gloss=&color=&listType=0&searchText=&sortOrder=2&currentPage=1&pageSize=10000');
    const 본것 = new Set(), 것 = [];
    const 정규 = /\/Upload\/Product\/List\/([^"'\s]+?)\.jpg/g;
    let m;
    while ((m = 정규.exec(글))) {
      const 코드 = decodeURIComponent(m[1]).trim();
      if (!코드 || 본것.has(코드)) continue;
      본것.add(코드);
      것.push({ 코드: 코드, 이름: '', 주소: 'https://www.ebodaq.com/Product/Product/List' });
    }
    return 것;
  },

  async 한솔() {
    // 사이트에 HSF 코드가 없다. 색상명으로 맞춘다(상세주소수집.js 와 같은 사정).
    const 메뉴 = 'MENU0000000000010297';
    const 것 = [];
    for (let 쪽 = 1; 쪽 <= 30; 쪽++) {
      const 글 = await 받기('https://www.hansolhomedeco.co.kr/extension/deco/product/index.do' +
        '?proMode=productList&depth2MenuId=' + 메뉴 + '&pageIndex=' + 쪽);
      // 2026-12 확인: onclick="fnView('PRD…')" 에서 data-prd-id 로 바뀌었다.
      const 정규 = /data-prd-id="(PRD[0-9]+)"[^>]*>\s*([^<]*?)\s*</g;
      let m, 이번 = 0;
      while ((m = 정규.exec(글))) {
        const 이름 = m[2].trim();
        if (!이름 || 이름.length > 40) continue;   // 같은 id 가 사진·글자 두 번 나온다. 글자 쪽만 쓴다.
        if (것.some((x) => x.id === m[1])) continue;
        것.push({ id: m[1], 코드: '', 이름: 이름, 주소: 'https://www.hansolhomedeco.co.kr/extension/deco/product/index.do?proMode=view&prdId=' + m[1] + '&depth2MenuId=' + 메뉴 });
        이번++;
      }
      if (!이번) break;
      await 쉬기(300);
    }
    return 것;
  },
};

// 한솔은 이름으로, 나머지는 코드로 맞춘다.
const 이름으로맞출곳 = { 한솔: 1 };

(async () => {
  const 고른것 = process.argv.slice(2).filter((a) => 수집[a]);
  const 볼것 = 고른것.length ? 고른것 : Object.keys(수집);

  const 전체 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'film', 'film-db.json'), 'utf8'));
  // 2026-09-07 에 받아둔 제조사 목록. 그때와 견주면 '그 사이에 새로 올라온 것' 을 가릴 수 있다.
  let 옛스냅샷 = {};
  try { 옛스냅샷 = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', '상세주소.json'), 'utf8')); }
  catch (e) { console.log('(9월 스냅샷이 없다. 새로 올라온 것은 가릴 수 없다)'); }
  const 결과 = {};

  for (const 제조사 of 볼것) {
    process.stdout.write(제조사 + ' 확인 중…\r');
    let 사이트;
    try { 사이트 = await 수집[제조사](); }
    catch (e) { console.log(제조사.padEnd(5) + '  사이트를 못 읽었다: ' + e.message); continue; }

    const 이름으로 = !!이름으로맞출곳[제조사];
    const 열쇠 = (x) => (이름으로 ? 이름키(x.이름) : 코드키(x.코드, 제조사));

    const 우리것 = 전체.filter((p) => p.제조사 === 제조사);
    const 우리열쇠 = new Set(우리것.map((p) => (이름으로 ? 이름키(p.색상명 || p.코드) : 코드키(p.코드, 제조사))));
    const 사이트열쇠 = new Set(사이트.map(열쇠).filter(Boolean));

    const 본것 = new Set();
    const 신제품 = 사이트.filter((x) => {
      const k = 열쇠(x);
      if (!k || 우리열쇠.has(k) || 본것.has(k)) return false;
      본것.add(k); return true;
    });
    const 단종후보 = 우리것.filter((p) => !사이트열쇠.has(이름으로 ? 이름키(p.색상명 || p.코드) : 코드키(p.코드, 제조사)));

    // 사이트에 있는데 우리에게 없다고 다 '신제품' 은 아니다. 우리 데이터가 애초에
    // 사이트 전체를 담지 않은 제조사가 있다(LX 가 그렇다 - 우리 510, 사이트 936).
    // 9월에 받아둔 스냅샷(cache/상세주소.json)이 있으면 그것과도 견주어, 그때는 없다가
    // 지금 생긴 것만 '새로 올라옴' 으로 따로 센다.
    let 새로올라옴 = null;
    if (옛스냅샷[제조사]) {
      // 스냅샷의 열쇠도 지금과 같은 방식으로 눌러야 한다. 한솔은 이름으로 맞추는데
      // 스냅샷은 '이름|방염' 으로 저장돼 있어서 꼬리를 떼고 본다.
      const 옛 = new Set(Object.keys(옛스냅샷[제조사]).map((k) =>
        이름으로 ? 이름키(k.split('|')[0]) : 코드키(k, 제조사)));
      새로올라옴 = 사이트.filter((x) => { const k = 열쇠(x); return k && !옛.has(k); })
        .filter((x, i, a) => a.findIndex((y) => 열쇠(y) === 열쇠(x)) === i)
        .map((x) => ({ 코드: x.코드, 이름: x.이름, 주소: x.주소 }));
    }

    결과[제조사] = {
      사이트: 사이트열쇠.size, 우리: 우리것.length,
      새로올라옴: 새로올라옴,
      신제품: 신제품.map((x) => ({ 코드: x.코드, 이름: x.이름, 주소: x.주소 })),
      단종후보: 단종후보.map((p) => ({ 코드: p.코드, 이름: p.색상명 || '', 카테고리: p.카테고리, id: p.id })),
    };
    const r = 결과[제조사];
    console.log(제조사.padEnd(5) + '  사이트 ' + String(r.사이트).padStart(4) + ' · 우리 ' + String(r.우리).padStart(4) +
      '  →  우리에게 없음 ' + String(r.신제품.length).padStart(3) +
      ' · 그중 9월 이후 새것 ' + String(r.새로올라옴 ? r.새로올라옴.length : '-').padStart(3) +
      ' · 사이트에서 사라짐 ' + String(r.단종후보.length).padStart(3));
  }

  const 갈곳 = path.join(__dirname, 'cache', '신제품확인.json');
  fs.mkdirSync(path.dirname(갈곳), { recursive: true });
  fs.writeFileSync(갈곳, JSON.stringify(결과, null, 2), 'utf8');
  console.log('\n저장: ' + 갈곳);
})();
