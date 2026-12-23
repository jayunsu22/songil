/* colors.json 에서 몇 건만 지운다. mirror.js 는 colors.json 에 있는 것을 건너뛰므로,
 * 지우면 그 건만 이미지를 다시 받아 색을 다시 뽑는다. mirror.js --force 는 2,200건을
 * 처음부터 다시 받아 10분 넘게 걸린다 - 몇 건 고치자고 쓸 것이 아니다.
 *
 * 사용법:
 *   node filmdb/색지우기.js --파일 cache/신제품고침결과.json   그 파일의 '레코드' 목록을 지운다
 *   node filmdb/색지우기.js rec123 rec456                    레코드 id 를 직접 준다
 *   node filmdb/색지우기.js --제조사 한솔                      한 제조사를 통째로 지운다
 */
'use strict';
const fs = require('fs');
const path = require('path');

const 결과경로 = path.join(__dirname, 'cache', 'colors.json');
const 인자 = process.argv.slice(2);

const 지울것 = new Set();

const 파일자리 = 인자.indexOf('--파일');
if (파일자리 >= 0) {
  const p = path.resolve(__dirname, 인자[파일자리 + 1]);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  (j.레코드 || j).forEach((id) => 지울것.add(id));
}

const 제조사자리 = 인자.indexOf('--제조사');
if (제조사자리 >= 0) {
  const 이름 = 인자[제조사자리 + 1];
  JSON.parse(fs.readFileSync(path.join(__dirname, 'cache', 'films.json'), 'utf8'))
    .filter((f) => f.제조사 === 이름).forEach((f) => 지울것.add(f.id));
}

인자.filter((a) => /^rec[A-Za-z0-9]+$/.test(a)).forEach((a) => 지울것.add(a));

if (!지울것.size) {
  console.log('지울 것이 없다. 사용법은 파일 맨 위를 봐라.');
  process.exit(1);
}

const 색 = JSON.parse(fs.readFileSync(결과경로, 'utf8'));
const 남길것 = 색.filter((c) => !지울것.has(c.id));
console.log('colors.json ' + 색.length + '건 → ' + 남길것.length + '건 (지운 것 ' + (색.length - 남길것.length) + '건)');
fs.writeFileSync(결과경로, JSON.stringify(남길것), 'utf8');
console.log('이제 node filmdb/mirror.js 를 돌리면 지운 것만 다시 받는다.');
