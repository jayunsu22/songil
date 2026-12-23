/* 삼성 상세페이지 주소를 새 사이트 주소로 고친다.
 *
 * 삼성이 2026-11 에 사이트를 새로 만들면서 주소 체계가 바뀌었다.
 *   예전: https://samsungfilm.co.kr/goods/detail.php?lang=Ko&num=147
 *   지금: https://samsungfilm.co.kr/goods_view.html?id=PRD-001
 * 예전 주소는 404 가 아니라 301 로 제품 목록 첫 화면으로 보낸다. 그래서 눌러도
 * 오류가 안 뜨고 엉뚱한 데로 간다 - 화면에서는 멀쩡해 보이는 고장이다.
 *
 * 새 id 는 /api/sync.php 가 제품 코드와 함께 준다. 코드로 맞춘다.
 * 우리 코드는 'SG/SF 315', 사이트는 'SG 315' 라 뒤쪽 짝을 떼고 맞춘다(신제품확인.js 와 같다).
 *
 * 사용법: node filmdb/삼성주소고침.js          고칠 것만 보여준다
 *         node filmdb/삼성주소고침.js --쓰기   실제로 고친다
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 상세페이지URL = 'fldpKqI6nsYJZ5pYt';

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

const 코드키 = (s) => String(s || '').toUpperCase().replace(/\s+/g, '')
  .replace(/^([A-Z]{1,3})\/[A-Z]{1,3}/, '$1');

(async () => {
  const 진짜 = process.argv.includes('--쓰기');

  const j = await (await fetch('https://samsungfilm.co.kr/api/sync.php?t=' + Date.now())).json();
  const 칸 = Object.values(j).find((o) => o && o.key === 'soif_products');
  const 사이트 = (칸 && 칸.value) || [];
  const id로 = new Map(사이트.filter((p) => p.code && p.id).map((p) => [코드키(p.code), p.id]));
  console.log('사이트 제품 ' + 사이트.length + '건');

  const films = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'films.json'), 'utf8'));
  const 삼성것 = films.filter((f) => f.제조사 === '삼성');

  const 고칠것 = [], 못찾음 = [];
  삼성것.forEach((f) => {
    const id = id로.get(코드키(f.코드));
    if (!id) { 못찾음.push(f.코드); return; }
    const 새주소 = 'https://samsungfilm.co.kr/goods_view.html?id=' + encodeURIComponent(id);
    if (f.상세페이지URL !== 새주소) 고칠것.push({ id: f.id, 코드: f.코드, 새주소, 옛주소: f.상세페이지URL });
  });

  console.log('삼성 ' + 삼성것.length + '건 중 고칠 것 ' + 고칠것.length + '건, 사이트에 없어 못 고치는 것 ' + 못찾음.length + '건');
  if (못찾음.length) console.log('  (못 고치는 것은 사이트에서 내려간 제품이다. 예전 주소를 그대로 둔다)');
  고칠것.slice(0, 3).forEach((x) => console.log('  보기  ' + x.코드 + '\n        ' + x.옛주소 + '\n     -> ' + x.새주소));
  if (!진짜 || !고칠것.length) {
    if (!진짜) console.log('\n(보기만 했다. 실제로 고치려면 --쓰기 를 붙여라)');
    return;
  }

  const env = env읽기();
  const base = env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR';
  const table = env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF';
  for (let i = 0; i < 고칠것.length; i += 10) {
    const 조각 = 고칠것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: 조각.map((x) => ({ id: x.id, fields: { [상세페이지URL]: x.새주소 } })) }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 400));
    process.stdout.write('  ' + Math.min(i + 10, 고칠것.length) + '/' + 고칠것.length + '\r');
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log('  다 고쳤다: ' + 고칠것.length + '건          ');
})();
