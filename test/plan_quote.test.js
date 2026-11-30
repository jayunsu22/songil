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

const 샤시1 = { 체크_ID: 'z_거실_샤시1', 표시_품목명: '샤시1', 최대수량: 10, 옵션들: [{ 품목명: '샤시(단창)', 단위: 'm' }, { 품목명: '샤시(2중창)', 단위: 'm' }] };
const 샤시2 = { 체크_ID: 'z_거실_샤시2', 표시_품목명: '샤시2', 최대수량: 10, 옵션들: 샤시1.옵션들 };
const 아트월 = { 체크_ID: 'z_거실_아트월', 표시_품목명: '아트월', 최대수량: 2, 옵션들: [{ 품목명: '아트월', 단위: '세트' }] };
const zone = [샤시1, 샤시2, 아트월];
assert.ok(P.m단위(샤시1, 1) && !P.m단위(아트월));

const 선택 = {};
let r = P.핀넣기(선택, zone, 샤시1, { 옵션: 1, 수량: 4.5 });
assert.strictEqual(r.id, 'z_거실_샤시1');
assert.deepStrictEqual(선택['z_거실_샤시1'], { 수량: 4.5, 난이도: 1, 옵션: 1, 도면: true });
// 같은 종류 → 더한다
r = P.핀넣기(선택, zone, 샤시1, { 옵션: 1, 수량: 2 });
assert.strictEqual(선택['z_거실_샤시1'].수량, 6.5);
// 다른 종류 → 빈 형제(샤시2)
r = P.핀넣기(선택, zone, 샤시1, { 옵션: 0, 수량: 3 });
assert.strictEqual(r.id, 'z_거실_샤시2');
assert.strictEqual(선택['z_거실_샤시2'].옵션, 0);
// 같은 종류가 형제에 있으면 거기 더한다
r = P.핀넣기(선택, zone, 샤시1, { 옵션: 0, 수량: 1 });
assert.strictEqual(r.id, 'z_거실_샤시2'); assert.strictEqual(선택['z_거실_샤시2'].수량, 4);
// 형제도 다 찼고 종류가 다르면 더하고 다름
r = P.핀넣기(선택, [샤시1, 샤시2], 샤시1, { 옵션: 2, 수량: 1 });
assert.ok(r.다름);
// 최대수량을 넘지 않는다
P.핀넣기(선택, zone, 아트월, { 수량: 2 }); P.핀넣기(선택, zone, 아트월, { 수량: 2 });
assert.strictEqual(선택['z_거실_아트월'].수량, 2);
// 빼기
P.핀빼기(선택, { id: 'z_거실_샤시2', 수량: 4 });
assert.ok(!선택['z_거실_샤시2']);
P.핀빼기(선택, { id: 'z_거실_샤시1', 수량: 2 });
assert.strictEqual(선택['z_거실_샤시1'].수량, 5.5);   // 6.5 + 1(다름) - 2
assert.strictEqual(P.다음번호([{ n: 1 }, { n: 4 }]), 5);
assert.strictEqual(P.다음번호([]), 1);
console.log('plan_quote ok');
