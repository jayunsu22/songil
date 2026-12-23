/* 신제품확인.js 가 찾은 '최근 단종' 을 에어테이블 판매상태 칸에 적는다.
 *
 * 최근 단종 = 9월 스냅샷에는 있었는데 지금 제조사 사이트에서 사라진 것.
 * 처음부터 사이트에 없던 것(LX 74건)은 건드리지 않는다 - 단종이 아니라 우리가
 * 애초에 사이트 밖에서 받은 데이터다.
 *
 * '단종의심' 이라고만 적는다. 사이트에서 빠졌다고 반드시 단종은 아니다.
 * 화면에서는 아무것도 바꾸지 않는다 - 숨길지 표시만 할지는 사장님이 정할 일이다.
 *
 * 사용법: node filmdb/단종표시.js          적을 것만 보여준다
 *         node filmdb/단종표시.js --쓰기   실제로 적는다
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 판매상태필드 = 'fldsXi4XCTSoyku3e';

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

(async () => {
  const 진짜 = process.argv.includes('--쓰기');
  const 보고 = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', '변동보고.json'), 'utf8'));

  const 적을것 = [];
  Object.entries(보고.브랜드).forEach(([제조사, v]) => {
    (v.최근단종 || []).forEach((x) => 적을것.push({ id: x.id, 제조사, 코드: x.코드, 이름: x.이름 }));
  });

  console.log('단종의심으로 적을 것: ' + 적을것.length + '건');
  Object.entries(보고.브랜드).forEach(([m, v]) => {
    if (v.최근단종 && v.최근단종.length) console.log('  ' + m + ' ' + v.최근단종.length + '건');
  });
  if (!진짜) { console.log('\n(보기만 했다. 실제로 적으려면 --쓰기 를 붙여라)'); return; }

  const env = env읽기();
  const base = env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR';
  const table = env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF';
  for (let i = 0; i < 적을것.length; i += 10) {
    const 묶음 = 적을것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        records: 묶음.map((x) => ({ id: x.id, fields: { [판매상태필드]: '단종의심' } })),
      }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 300));
    process.stdout.write('  ' + Math.min(i + 10, 적을것.length) + '/' + 적을것.length + '\r');
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log('  다 적었다: ' + 적을것.length + '건            ');
})();
