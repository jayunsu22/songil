/* mirror.js 가 뽑은 색을 에어테이블에 되적는다. HEX·R·G·B·명도·색상계열.
 *
 * 왜 되적어야 하나:
 *   HEX/밝은/어두운은 build_db.js 가 colors.json 에서 가져가므로 화면에는 없어도 된다.
 *   그런데 '명도' 와 '색상계열' 은 에어테이블에만 있고, 화면의 '색상별 보기' 탭이 그걸 쓴다.
 *   비워 두면 새 제품 87건이 색상별 보기에서 통째로 빠진다.
 *
 * 명도는 L* 에서 바로 나온다. 기존 2,118건에 L<35=어두움, L<70=중간, 나머지=밝음 을
 * 대 보면 99.3% 가 맞는다. 사람이 그 선으로 넣어 온 것이다.
 *
 * 색상계열은 13가지라 공식으로 가르기 어렵다(베이지와 브라운의 경계가 특히 그렇다).
 * 그래서 기존 2,118건을 그대로 본보기로 쓴다 - Lab 공간에서 가장 가까운 다섯 건이
 * 무엇이라 불리는지 보고 따라 부른다. 기존 건으로 하나씩 빼고 맞춰보면(leave-one-out)
 * 91.6% 가 맞는다. 나머지는 경계에 걸친 것이라 사람이 에어테이블에서 고치면 된다.
 *
 * 사용법: node filmdb/신제품색채우기.js          적을 것만 보여준다
 *         node filmdb/신제품색채우기.js --쓰기   실제로 적는다
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { deltaE2000, hex를lab } = require('../film_color.js');

const 필드 = {
  HEX: 'fldjtkydiHASx4HK2',
  R: 'flduT3NcfjTUrWOF4',
  G: 'fldnuj6BhNyidS6TQ',
  B: 'fldfG7PmCqexYRgB6',
  명도: 'fldbHFctrLCy1tCr0',
  색상계열: 'fld6MO3ORsVCIvsoG',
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

const 명도가리기 = (L) => (L < 35 ? '어두움' : L < 70 ? '중간' : '밝음');

function 계열가리기(lab, 본보기, k) {
  const 거리 = 본보기.map((p) => [deltaE2000(lab, p.lab, { kL: 1 }), p.색상계열]);
  거리.sort((a, b) => a[0] - b[0]);
  const 표 = {};
  for (let i = 0; i < k && i < 거리.length; i++) 표[거리[i][1]] = (표[거리[i][1]] || 0) + 1 / (거리[i][0] + 0.5);
  const 순 = Object.entries(표).sort((a, b) => b[1] - a[1]);
  // 1등과 2등이 엇비슷하면 사람이 봐야 한다는 뜻이다. 그래도 값은 넣되 표시를 남긴다.
  const 아슬 = 순.length > 1 && 순[1][1] / 순[0][1] > 0.7;
  return { 이름: 순[0][0], 아슬: 아슬, 가까운것: 거리.slice(0, 3).map((d) => d[1] + '(ΔE' + d[0].toFixed(1) + ')') };
}

(async () => {
  const 진짜 = process.argv.includes('--쓰기');
  const films = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'films.json'), 'utf8'));
  const colors = JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'colors.json'), 'utf8'));
  const 색 = new Map(colors.map((c) => [c.id, c]));

  // 본보기: 색상계열이 이미 적혀 있고 색을 제대로 뽑은 것.
  const 본보기 = films.filter((f) => f.색상계열 && 색.has(f.id)).map((f) => {
    const c = 색.get(f.id);
    return { 색상계열: f.색상계열, lab: { L: c.L, a: c.a, b: c.b } };
  });
  console.log('본보기 ' + 본보기.length + '건');

  // 채울 것: 색은 있는데 명도나 색상계열이 비어 있는 것.
  const 채울것 = films.filter((f) => 색.has(f.id) && (!f.명도 || !f.색상계열));
  console.log('채울 것 ' + 채울것.length + '건\n');
  if (!채울것.length) return;

  const 적을것 = 채울것.map((f) => {
    const c = 색.get(f.id);
    const lab = { L: c.L, a: c.a, b: c.b };
    const 계열 = 계열가리기(lab, 본보기, 5);
    const rgb = hex를rgb(c.대표HEX);
    return {
      id: f.id, 제조사: f.제조사, 코드: f.코드, 색상명: f.색상명,
      HEX: c.대표HEX, ...rgb,
      명도: 명도가리기(c.L),
      색상계열: 계열.이름,
      아슬: 계열.아슬,
      가까운것: 계열.가까운것,
    };
  });

  적을것.forEach((x) => console.log(
    String(x.제조사).padEnd(3) + ' ' + String(x.코드).padEnd(16) +
    x.HEX + '  ' + String(x.명도).padEnd(4) + ' ' + String(x.색상계열).padEnd(7) +
    (x.아슬 ? '  ← 아슬아슬: ' + x.가까운것.join(' ') : '')));

  const 아슬수 = 적을것.filter((x) => x.아슬).length;
  console.log('\n아슬아슬한 것 ' + 아슬수 + '건 (에어테이블에서 손으로 고치면 된다)');

  if (!진짜) { console.log('\n(보기만 했다. 실제로 적으려면 --쓰기 를 붙여라)'); return; }

  const env = env읽기();
  const base = env.AIRTABLE_BASE || 'appJWgB2xIMFLENKR';
  const table = env.AIRTABLE_TABLE || 'tblin6fznxRjdqQSF';
  for (let i = 0; i < 적을것.length; i += 10) {
    const 조각 = 적을것.slice(i, i + 10);
    const res = await fetch('https://api.airtable.com/v0/' + base + '/' + table, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        typecast: true,
        records: 조각.map((x) => ({
          id: x.id,
          fields: {
            [필드.HEX]: x.HEX, [필드.R]: x.R, [필드.G]: x.G, [필드.B]: x.B,
            [필드.명도]: x.명도, [필드.색상계열]: x.색상계열,
          },
        })),
      }),
    });
    if (!res.ok) throw new Error('Airtable ' + res.status + ': ' + (await res.text()).slice(0, 400));
    process.stdout.write('  ' + Math.min(i + 10, 적을것.length) + '/' + 적을것.length + '\r');
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log('  다 적었다: ' + 적을것.length + '건          ');
})();

function hex를rgb(hex) {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return { R: null, G: null, B: null };
  const n = parseInt(m[1], 16);
  return { R: (n >> 16) & 255, G: (n >> 8) & 255, B: n & 255 };
}
