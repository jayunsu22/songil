const assert = require('assert');
const P = require('../plan_quote.js');

const l = P.길이목록(12);
assert.deepStrictEqual(l.slice(0, 4), [0.5, 1, 1.5, 2]);
assert.ok(l.includes(4.5) && l.includes(10) && l.includes(11) && l.includes(12) && !l.includes(10.5));
assert.deepStrictEqual(P.길이목록(6).slice(-1), [6]);
assert.deepStrictEqual(P.수량목록(2), [1, 2]);
assert.strictEqual(P.수량목록(200).length, 20);
assert.strictEqual(P.뿌리('샤시2'), '샤시');
assert.strictEqual(P.뿌리('베란다샤시1'), '베란다샤시');

const opts = [{ 품목명: '샤시(단창)', 단위: 'm' }, { 품목명: '샤시(2중창)', 단위: 'm' }];
const 샤시1 = { 체크_ID: 'z_샤시1', 표시_품목명: '샤시1', 최대수량: 10, 옵션들: opts };
const 샤시2 = { 체크_ID: 'z_샤시2', 표시_품목명: '샤시2', 최대수량: 10, 옵션들: opts };
const 아트월 = { 체크_ID: 'z_아트월', 표시_품목명: '아트월', 최대수량: 2, 옵션들: [{ 품목명: '아트월', 단위: '세트' }] };
const zone = [샤시1, 샤시2, 아트월];
assert.ok(P.m단위(샤시1, 1) && !P.m단위(아트월));

const 선택 = {};
// 핀 하나 = 줄 하나: 같은 종류·같은 품목이라도 합치지 않는다 (침실1 샤시 7·8번)
let r = P.핀넣기(선택, zone, 샤시1, { 옵션: 0, 수량: 2 });
assert.deepStrictEqual(r, { id: 'z_샤시1', 새줄: false });
assert.deepStrictEqual(선택['z_샤시1'], { 수량: 2, 난이도: 1, 옵션: 0, 도면: true });
r = P.핀넣기(선택, zone, 샤시1, { 옵션: 0, 수량: 2 });
assert.strictEqual(r.id, 'z_샤시2'); assert.strictEqual(선택['z_샤시1'].수량, 2); assert.strictEqual(선택['z_샤시2'].수량, 2);
// 형제가 다 찼으면 새 줄이 필요
r = P.핀넣기(선택, zone, 샤시1, { 옵션: 1, 수량: 3 });
assert.deepStrictEqual(r, { id: null, 새줄: true });
// 최대수량을 넘지 않는다
P.핀넣기(선택, zone, 아트월, { 수량: 5 });
assert.strictEqual(선택['z_아트월'].수량, 2);
// 빼기
P.핀빼기(선택, { id: 'z_샤시2', 수량: 2 });
assert.ok(!선택['z_샤시2']);
assert.strictEqual(P.다음번호([{ n: 1 }, { n: 4 }]), 5);
assert.strictEqual(P.다음번호([]), 1);
// 모양을 안 고른 도면 줄은 민자로 보여 준다 (3D 가 나오게). 손으로 고친 줄·손으로 체크한 줄은 그대로
assert.strictEqual(P.기본모양({ 도면: true, 난이도: 1 }, '문'), '민자');
assert.strictEqual(P.기본모양({ 도면: true, 난이도: 1, 모양: '세로홈' }, '문'), '세로홈');
assert.strictEqual(P.기본모양({ 도면: true, 난이도: 1 }, '샤시', '샤시(단창)'), '일반 단창');
assert.strictEqual(P.기본모양({ 도면: true, 난이도: 1.3 }, '가구'), '');
assert.strictEqual(P.기본모양({ 도면: true, 난이도: 1, 고정: { 금액: 1 } }, '문'), '');
assert.strictEqual(P.기본모양({ 난이도: 1 }, '문'), '민자');
assert.strictEqual(P.기본모양(null, '문'), '');
console.log('plan_quote ok');
