/* 신제품수집.js 가 모은 것을 에어테이블에 새 레코드로 넣는다.
 *
 * 색(HEX·명도·색상계열)은 여기서 넣지 않는다. 이미지를 받아봐야 알 수 있다.
 * 순서가 이렇다:
 *   1) 신제품등록.js        레코드만 만든다 (코드·제조사·색상명·분류·이미지주소)
 *   2) fetch.js --force     새 레코드까지 캐시에 받는다
 *   3) mirror.js            이미지를 받아 3점 색을 뽑는다
 *   4) 신제품색채우기.js     뽑은 색을 에어테이블에 되적는다
 *
 * 사용법: node filmdb/신제품등록.js          넣을 것만 보여준다
 *         node filmdb/신제품등록.js --쓰기   실제로 넣는다
 *         node filmdb/신제품등록.js --고침   이미 넣은 것의 값만 지금 수집본으로 고친다
 *                                            (수집 규칙을 고쳐 다시 돌렸을 때 쓴다)
 *
 * typecast 를 켠다. 세부분류에 '소프트터치', '레이어우드' 같은 새 선택지가 나오는데,
 * 끄면 Airtable 이 400 을 돌려준다. 켜면 선택지를 알아서 만들어 준다.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 필드 = {
  코드:        'fld3Y5OthMmTMi5Tj',
  제조사:      'fld7Zz29Io3nUDyK9',
  색상명:      'fldsa4P0C0cKfmDRY',
  카테고리:    'fldaBmOZ9W10kMicA',
  세부분류:    'fldDoAToFdhv1c8wb',
  썸네일URL:   'fldUbOyQz9As24FVd',
  원본이미지URL:'fldeQELKtGH9CbcSe',
  상세페이지URL:'fldpKqI6nsYJZ5pYt',
  특성:        'fldZcNNFq9jmw5eik',
  판매상태:    'fldsXi4XCTSoyku3e',
};

function env읽기() {
  const p = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(p)) throw new Error('.env 가 없다.');
  const out = {};
  fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((줄) => {
    const m = 줄.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i);
    if (m) out[m[1]] = m[2].trim();
  });
  return out;
}

// 이미 만든 레코드를 지금 수집본으로 맞춘다. 수집 규칙을 고쳐 다시 돌렸을 때 쓴다.
// 코드는 건드리지 않는다. 코드가 바뀌었다면 그건 다른 제품이므로 사람이 봐야 한다.
async function 고치기(넣을것, env, base, table) {
  const 있는것 = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'films.json'), 'utf8'));
  const 열쇠 = (제조사, 코드) => 제조사 + '|' + String(코드).toUpperCase().replace(/\s+/g, '');
  const 찾기 = new Map(있는것.map((p) => [열쇠(p.제조사, p.코드), p]));

  const 바꿀것 = [];
  넣을것.forEach((x) => {
    const 있 = 찾기.get(열쇠(x.제조사, x.코드));
    if (!있) return;
    const 새것 = {};
    if ((있.썸네일URL || null) !== (x.썸네일URL || null)) 새것[필드.썸네일URL] = x.썸네일URL;
    if ((있.원본이미지URL || null) !== (x.원본이미지URL || x.썸네일URL || null)) 새것[필드.원본이미지URL] = x.원본이미지URL || x.썸네일URL;
    if ((있.카테고리 || null) !== (x.카테고리 || null)) 새것[필드.카테고리] = x.카테고리;
    if ((있.세부분류 || null) !== (x.세부분류 || null)) 새것[필드.세부분류] = x.세부분류;
    if (Object.keys(새것).length) 바꿀것.push({ id: 있.id, 제조사: x.제조사, 코드: x.코드, fields: 새것 });
  });

  console.log('고칠 것 ' + 바꿀것.length + '건');
  바꿀것.forEach((x) => console.log('  ' + x.제조사 + ' ' + x.코드 + ' — ' + Object.keys(x.fields).length + '칸'));
  if (!바꿀것.length) return [];

  for (let i = 0; i < 바꿀것.length; i += 10) {
    const 조각 = 바꿀것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ typecast: true, records: 조각.map((x) => ({ id: x.id, fields: x.fields })) }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 400));
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log('다 고쳤다.');
  return 바꿀것.map((x) => x.id);
}

(async () => {
  const 진짜 = process.argv.includes('--쓰기');
  const 고침 = process.argv.includes('--고침');
  const 모음 = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', '신제품상세.json'), 'utf8'));
  const 넣을것 = 모음.제품;

  if (고침) {
    const env = env읽기();
    const 고친것 = await 고치기(넣을것, env,
      env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR', env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF');
    if (고친것.length) {
      fs.writeFileSync(path.join(__dirname, 'cache', '신제품고침결과.json'),
        JSON.stringify({ 날짜: new Date().toISOString().slice(0, 10), 레코드: 고친것 }, null, 1));
      console.log('\n이미지 주소가 바뀐 것은 색을 다시 뽑아야 한다:');
      console.log('  node filmdb/fetch.js --force  &&  node filmdb/색지우기.js  &&  node filmdb/mirror.js');
    }
    return;
  }

  // 넣기 전에 캐시와 다시 맞대어 본다. 두 번 돌려 중복으로 들어가는 사고를 막는다.
  const 캐시경로 = path.join(__dirname, 'cache', 'films.json');
  if (fs.existsSync(캐시경로)) {
    const 있는것 = JSON.parse(fs.readFileSync(캐시경로, 'utf8'));
    const 열쇠 = new Set(있는것.map((p) => p.제조사 + '|' + String(p.코드).toUpperCase().replace(/\s+/g, '')));
    const 겹침 = 넣을것.filter((x) => 열쇠.has(x.제조사 + '|' + String(x.코드).toUpperCase().replace(/\s+/g, '')));
    if (겹침.length) {
      console.log('이미 들어있는 것이 ' + 겹침.length + '건 있다. 넣지 않는다:');
      겹침.forEach((x) => console.log('  ' + x.제조사 + ' ' + x.코드));
      return;
    }
  }

  const 묶음별 = {};
  넣을것.forEach((x) => { 묶음별[x.제조사] = (묶음별[x.제조사] || 0) + 1; });
  console.log('넣을 것 ' + 넣을것.length + '건 — ' +
    Object.entries(묶음별).map(([k, v]) => k + ' ' + v).join(', '));
  if (!진짜) {
    console.log('\n보기 3건:');
    넣을것.slice(0, 3).forEach((x) => console.log('  ' + JSON.stringify(x, null, 1)));
    console.log('\n(보기만 했다. 실제로 넣으려면 --쓰기 를 붙여라)');
    return;
  }

  const env = env읽기();
  const base = env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR';
  const table = env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF';

  const 만든것 = [];
  for (let i = 0; i < 넣을것.length; i += 10) {
    const 조각 = 넣을것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        typecast: true,
        records: 조각.map((x) => {
          const f = {
            [필드.코드]: x.코드,
            [필드.제조사]: x.제조사,
            [필드.카테고리]: x.카테고리,
            [필드.세부분류]: x.세부분류,
            [필드.썸네일URL]: x.썸네일URL,
            [필드.원본이미지URL]: x.원본이미지URL || x.썸네일URL,
            [필드.상세페이지URL]: x.상세페이지URL,
            [필드.판매상태]: '판매중',
          };
          if (x.색상명) f[필드.색상명] = x.색상명;
          if (x.특성) f[필드.특성] = x.특성;
          return { fields: f };
        }),
      }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 500));
    const j = await res.json();
    만든것.push(...j.records.map((r) => r.id));
    process.stdout.write('  ' + 만든것.length + '/' + 넣을것.length + '\r');
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log('  다 넣었다: ' + 만든것.length + '건            ');
  fs.writeFileSync(path.join(__dirname, 'cache', '신제품등록결과.json'),
    JSON.stringify({ 날짜: new Date().toISOString().slice(0, 10), 레코드: 만든것 }, null, 1));
})();
