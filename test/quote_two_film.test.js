// 엠보·무광 두 금액 (quote_two_film.js). 기준: 사장님 12/30 — 엠보는 인건비만 20% 낮춤, 자재비 그대로, 단가표는 무광 민자 금액
const test = require('node:test');
const assert = require('node:assert');
const T = require('../quote_two_film.js');
const Calc = require('../quote_calc.js');
const Q = require('../quick_card.js');
const M = require('../publish_memo.js');

test('엠보는 인건비만 20% 줄고 자재비는 그대로, 인건비를 모르면 안 줄인다', () => {
  assert.strictEqual(T.금액(100000, 70000, '엠보'), 86000);
  assert.strictEqual(T.금액(100000, 70000, '무광'), 100000);
  assert.strictEqual(T.금액(100000, null, '엠보'), 100000);
  assert.strictEqual(T.금액(100000, 70000, '엠보', 0.9), 93000);
});

test('엠보총액: 조정(%)은 줄어든 소계에 다시 걸고 만원 아래를 버린다', () => {
  const 줄 = [{ 표시금액: 1000000, 인건비표시금액: 700000 }, { 표시금액: 105000, 인건비표시금액: null }];
  assert.strictEqual(T.엠보총액(Calc, 줄, []), 960000);              // 860,000 + 105,000
  assert.strictEqual(T.엠보총액(Calc, 줄, [{ 항목명: '할인', 비율: -0.1 }]), 860000);   // 868,500
  assert.strictEqual(T.엠보총액(Calc, 줄, [], true), 660000);        // 560,000 + 105,000
});

test('1분견적: 고른 필름대로 합계·상담 글·저장이 바뀌고, 고르지 않은 옛 카트는 그대로', () => {
  const 줄 = [{ name: '30평 몰딩', label: '1세트', subtotal: 484000, labor: 385000, material: 99000 }, { name: '방문', label: '2개', subtotal: 400000, labor: 300000, material: 100000 }];
  const 옛 = Q.붙이기(Q.새카트(), 줄, { quoteId: 'A' });
  assert.strictEqual(Q.합계(옛), 884000);
  assert.ok(!Q.고른글(옛).includes('필름:'));
  const c = Q.붙이기(Object.assign(Q.새카트(), { film: '엠보' }), 줄, { quoteId: 'A' });
  assert.strictEqual(Q.합계(c), 407000 + 340000);
  assert.strictEqual(Q.묶음줄(c.items[0]).reduce((s, x) => s + x.amount, 0), 407000);
  assert.ok(Q.고른글(c).includes('필름: 엠보 솔리드 (무광 민자로 하면 884,000원)'));
  const 저장 = Q.저장꼴(c);
  assert.deepStrictEqual(저장.줄들.map((l) => [l.금액, l.인건비, l.자재비]), [[407000, 308000, 99000], [340000, 240000, 100000]]);
  assert.ok(저장.줄들.every((l) => / · 엠보$/.test(l.이름)));
  const 다시 = Q.카트읽기(JSON.parse(JSON.stringify(c)));   // 새로고침해도 남는다
  assert.strictEqual(Q.합계(다시), 747000);
  Q.필름고르기(다시, '무광');
  assert.strictEqual(Q.합계(다시), 884000);
});

test('발행 창: 두 금액 보여주기를 끄면 바뀐 것으로 본다', () => {
  const 내 = (엠) => ({ 현장명: 'a', 총액: 1, 라인들: [Object.assign({ 체크_ID: 'x', 라인금액: 1 }, 엠 ? { 엠보비: 0.8 } : {})] });
  const 판 = M.판단(M.기억('AAA', 'a', 내(true)), 'AAA', 내(false));
  assert.strictEqual(판.상태, '바뀜');
  assert.ok(판.바뀐점.includes('엠보·무광 두 금액 빼기'), 판.바뀐점.join());
});
