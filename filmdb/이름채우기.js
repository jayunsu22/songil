/* 색상명이 빈칸인 제품의 이름을 제조사 사이트에서 가져와 채운다.
 *
 * 왜: 업자·고객은 코드가 아니라 이름으로 부른다("발렌블랑 있어요?").
 * 이름이 빈칸이면 그 제품은 이름으로는 영영 안 나온다. 오류도 안 나고 "없다" 고만 뜬다 -
 * 조용히 틀리는 쪽이다. 2026-12-24 기준 632건(LX 510, 영림 122)이 그랬다.
 *
 * 사용법:  node filmdb/이름채우기.js            맞춰만 보고 보여준다
 *          node filmdb/이름채우기.js --쓰기     빈칸을 에어테이블 색상명에 넣는다
 *          node filmdb/이름채우기.js LX --쓰기  제조사를 골라서
 *
 * 규칙 하나: 이미 이름이 있는 것은 건드리지 않는다. 빈칸만 채운다.
 * 사람이 손으로 고쳐둔 이름이 있을 수 있고, 사이트 쪽이 늘 옳다는 보장이 없다.
 * 값이 다른 것은 따로 세어서 보여만 준다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { 수집, 쉬기, 코드키 } = require('./신제품확인.js');

const 색상명필드 = 'fldsa4P0C0cKfmDRY';
const 할수있는곳 = ['LX', '영림', '삼성', '현대', '예림'];   // 한솔은 코드가 없어 이름으로 맞춘다 - 여기서는 뺀다

function env읽기() {
  const p = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(p)) throw new Error('.env 가 없다.');
  const out = {};
  fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach(function (줄) {
    const m = 줄.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i);
    if (m) out[m[1]] = m[2].trim();
  });
  return out;
}

(async () => {
  const 진짜쓰기 = process.argv.includes('--쓰기');
  const 고른것 = process.argv.slice(2).filter((a) => 할수있는곳.indexOf(a) >= 0);
  const 볼것 = 고른것.length ? 고른것 : 할수있는곳;

  const 캐시 = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'films.json'), 'utf8'));

  const 채울것 = [];
  const 요약 = [];

  for (const 제조사 of 볼것) {
    const 우리빈칸 = 캐시.filter((p) => p.제조사 === 제조사 && !String(p.색상명 || '').trim());
    if (!우리빈칸.length) { 요약.push([제조사, 0, 0, 0, 0]); continue; }

    process.stdout.write(제조사 + ' 사이트 목록 받는 중…\r');
    let 사이트;
    try { 사이트 = await 수집[제조사](); }
    catch (e) { console.log(제조사.padEnd(5) + '  사이트를 못 읽었다: ' + e.message); continue; }

    // 같은 코드가 여러 번 오를 수 있다(분류를 겹쳐 단 것). 이름이 있는 쪽을 쓴다.
    const 이름표 = new Map();
    for (const x of 사이트) {
      const k = 코드키(x.코드, 제조사);
      const 이름 = String(x.이름 || '').trim();
      if (!k) continue;
      if (!이름표.has(k) || (!이름표.get(k) && 이름)) 이름표.set(k, 이름);
    }

    let 사이트에없음 = 0, 사이트도빈칸 = 0;
    for (const p of 우리빈칸) {
      const k = 코드키(p.코드, 제조사);
      if (!이름표.has(k)) { 사이트에없음++; continue; }
      const 이름 = 이름표.get(k);
      if (!이름) { 사이트도빈칸++; continue; }
      채울것.push({ 제품: p, 이름: 이름 });
    }

    const 이번에채울것 = 우리빈칸.length - 사이트에없음 - 사이트도빈칸;
    요약.push([제조사, 우리빈칸.length, 이번에채울것, 사이트도빈칸, 사이트에없음]);
    console.log(제조사.padEnd(5) + '  빈칸 ' + String(우리빈칸.length).padStart(4) +
      '  →  채울 수 있음 ' + String(이번에채울것).padStart(4) +
      ' · 사이트도 빈칸 ' + String(사이트도빈칸).padStart(3) +
      ' · 사이트에 그 코드가 없음 ' + String(사이트에없음).padStart(3));
  }

  console.log('\n모두 ' + 채울것.length + '건을 채울 수 있다.');
  if (채울것.length) {
    console.log('\n[앞 20개]');
    채울것.slice(0, 20).forEach(function (r) {
      console.log('   ' + r.제품.제조사.padEnd(3) + r.제품.코드.padEnd(12) + '-> ' + r.이름);
    });
  }

  if (!진짜쓰기) { console.log('\n(맞춰만 봤다. 실제로 넣으려면 --쓰기 를 붙여라)'); return; }
  if (!채울것.length) { console.log('넣을 것이 없다.'); return; }

  const env = env읽기();
  const base = env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR';
  const table = env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF';
  console.log('\n에어테이블에 넣는다…');
  for (let i = 0; i < 채울것.length; i += 10) {
    const 묶음 = 채울것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        records: 묶음.map((r) => ({ id: r.제품.id, fields: { [색상명필드]: r.이름 } })),
      }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 300));
    process.stdout.write('  ' + Math.min(i + 10, 채울것.length) + '/' + 채울것.length + '\r');
    await 쉬기(250);
  }
  console.log('  다 썼다: ' + 채울것.length + '건            ');
})();
