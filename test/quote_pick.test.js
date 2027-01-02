'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../quote_pick.js');
const QZ = require('../quote_zones.js');

const 단가 = (품목명, 단위, 인, 자) => ({ 품목명, 단위, 인건비단가: 인, 자재비단가: 자, 자재소모량: 0, 품목설명: '' });
function 마스터() {
  const 방문 = (id) => ({ 체크_ID: id, 표시_품목명: '방문', 적용평형: '공통', 단위: '세트', 기본수량: 1, 최대수량: 2, 옵션들: [단가('방문', '세트', 110000, 111000)] });
  const 샤시 = (id, n) => ({ 체크_ID: id, 표시_품목명: '샤시' + n, 적용평형: '공통', 단위: 'm', 기본수량: 1, 최대수량: 10, 옵션들: [단가('샤시(단창)', 'm', 40000, 27000), 단가('샤시(2중창)', 'm', 70000, 40500)] });
  const 하나 = (id, 이름, 단위) => ({ 체크_ID: id, 표시_품목명: 이름, 적용평형: '공통', 단위: 단위 || '세트', 기본수량: 1, 최대수량: 2, 옵션들: [단가(이름, 단위 || '세트', 100000, 50000)] });
  return [
    { 구역: '전체공통', items: [] },
    { 구역: '현관', items: [하나('h1', '중문'), 하나('h2', '현관문')] },
    { 구역: '거실', items: [샤시('g1', 1), 샤시('g2', 2), 하나('g3', '화장실문'), Object.assign(방문('g0'), { 표시_품목명: '거실베란다 통로문' })] },
    { 구역: '방1', items: [방문('a1'), 샤시('a2', 1), 하나('a3', '화장실문')] },
    { 구역: '방2', items: [방문('b1'), 샤시('b2', 1)] },
    { 구역: '방3', items: [방문('c1'), 샤시('c2', 1)] },
  ];
}
// 화면이 하는 것처럼: 고친 뒤 도면품목을 구역에 다시 붙인다
function 판() {
  const zones = 마스터(), state = { 선택: {}, 직접품목: [], 도면품목: [], 설명: {} };
  const 다시 = () => QZ.파생품목붙이기(zones, state);
  다시();
  return { zones, state, 다시, 묶: () => { 다시(); return Q.묶기(Q.줄들(zones, state)); } };
}
const 찾 = (묶, 키) => 묶.find((g) => g.키 === 키);

test('구역 안 말한 품목은 구역 미정에 개수로 담긴다 (방문 5세트, 샤시 4세트)', () => {
  const p = 판();
  const r = Q.글담기(p.zones, p.state, [
    { 품목명: '방문', 수량: 5, 표시수량: '5세트', 근거: '방문5세트' },
    { 품목명: '샤시(2중창)', 수량: 12, 표시수량: '4세트', 근거: '샤시2중창 4세트' },
    { 품목명: '중문', 수량: 1, 표시수량: '1개', 구역: '현관', 근거: '현관3연동중문 1개' },
    { 품목명: '중문', 수량: 1, 표시수량: '1개', 구역: '거실', 근거: '거실미닫이문1개' },
  ], {}, '방문5세트, 거실미닫이문1개, 샤시2중창 4세트, 거실베란다미닫이문 1개, 현관3연동중문 1개');
  const 묶 = p.묶();
  assert.equal(찾(묶, '방문').개수, 5);
  assert.equal(찾(묶, '방문').미정수, 5);
  assert.equal(찾(묶, '샤시(2중창)').개수, 4);
  assert.ok(찾(묶, '샤시(2중창)').줄들.every((l) => l.길이 === 3));
  assert.equal(찾(묶, '중문').개수, 1);
  assert.equal(찾(묶, '중문').줄들[0].id, 'h1');
  assert.equal(r.확인.length, 2);                    // 미닫이문 둘은 금액을 말없이 정하지 않는다
  assert.deepEqual(r.확인.map((q) => q.구역), ['거실', '거실']);
});

test('구역 나누기: 원래 자리로 들어가고, 다시 누르면 미정으로 돌아온다', () => {
  const p = 판();
  Q.더하기(p.zones, p.state, '방문'); Q.더하기(p.zones, p.state, '방문'); Q.더하기(p.zones, p.state, '방문');
  const r1 = Q.구역넣기(p.zones, p.state, 찾(p.묶(), '방문'), '방1');
  assert.equal(r1.뒤, 'a1'); assert.equal(r1.모두, false);
  Q.구역넣기(p.zones, p.state, 찾(p.묶(), '방문'), '방2');
  const r3 = Q.구역넣기(p.zones, p.state, 찾(p.묶(), '방문'), '거실');     // 거실에는 방문 줄이 없다 → 새 줄
  assert.equal(r3.모두, true);
  let g = 찾(p.묶(), '방문');
  assert.equal(g.개수, 3); assert.equal(g.미정수, 0);
  assert.deepEqual(g.줄들.map((l) => l.구역), ['거실', '방1', '방2']);
  Q.구역빼기(p.zones, p.state, g, '방1'); Q.구역빼기(p.zones, p.state, 찾(p.묶(), '방문'), '방2');
  g = 찾(p.묶(), '방문');
  assert.equal(g.개수, 3); assert.equal(g.미정수, 2);
  assert.ok(!p.state.선택.a1 && !p.state.선택.b1);
});

test('구역 나눌 때 모양·난이도·설명·2중창 종류가 따라간다', () => {
  const p = 판();
  const id = Q.더하기(p.zones, p.state, '샤시(2중창)', '', 4);
  Object.assign(p.state.선택[id], { 난이도: 1.3, 모양: '격자' }); p.state.설명[id] = '메모';
  const r = Q.구역넣기(p.zones, p.state, 찾(p.묶(), '샤시(2중창)'), '방1');
  assert.equal(r.뒤, 'a2');
  assert.deepEqual(p.state.선택.a2, { 수량: 4, 난이도: 1.3, 옵션: 1, 모양: '격자' });
  assert.equal(p.state.설명.a2, '메모');
  assert.equal(찾(p.묶(), '샤시(2중창)').개수, 1);
});

test('개수 줄이기: 안 정한 것부터, 사진 붙은 줄은 나중에', () => {
  const p = 판();
  const a = Q.더하기(p.zones, p.state, '샤시(단창)'), b = Q.더하기(p.zones, p.state, '샤시(단창)');
  Q.하나덜(p.state, 찾(p.묶(), '샤시(단창)'), new Set([b]));
  assert.ok(!p.state.선택[a] && p.state.선택[b]);
  Q.하나덜(p.state, 찾(p.묶(), '샤시(단창)'), new Set());
  assert.equal(p.묶().length, 0); assert.equal(p.state.도면품목.length, 0);
});

test('손으로 고친 금액은 개수·구역을 바꿔도 비율대로 (합계가 안 변한다)', () => {
  const p = 판();
  const id = Q.더하기(p.zones, p.state, '방문'); Q.더하기(p.zones, p.state, '방문');
  p.state.선택[id].고정 = { 금액: 400000, 인건비: 200000, 자재비: 200000 };
  Q.구역넣기(p.zones, p.state, 찾(p.묶(), '방문'), '방1');
  assert.equal(p.state.선택.a1.고정.금액 + p.state.선택[id].고정.금액, 400000);
});

test('직접 추가한 품목: 개수·구역 나누기·되돌리기에도 합계 그대로', () => {
  const p = 판();
  Q.직접넣기(p.state, { 이름: '간살문', 인건비: 100000, 자재비: 30000, 개수: 2 });
  let g = 찾(p.묶(), '직접:간살문');
  assert.equal(g.개수, 2); assert.equal(p.state.직접품목[0].금액, 260000);
  Q.구역넣기(p.zones, p.state, g, '거실');
  const 합 = () => p.state.직접품목.reduce((a, c) => a + c.금액, 0);
  assert.equal(합(), 260000); assert.equal(p.state.직접품목.length, 2);
  Q.구역빼기(p.zones, p.state, 찾(p.묶(), '직접:간살문'), '거실');
  assert.equal(합(), 260000); assert.equal(p.state.직접품목.length, 1);
  Q.하나더(p.zones, p.state, 찾(p.묶(), '직접:간살문'));
  assert.equal(합(), 390000);
});

test('확인거리에 단가를 고르면 그 단가 · 받은 이름으로 따로 한 칸', () => {
  const p = 판();
  const q = Q.확인거리('미닫이문', '거실', 1, Q.종류들(p.zones));
  assert.deepEqual(q.단가들, ['중문', '방문']);
  Q.단가로넣기(p.zones, p.state, q, '중문');
  const g = 찾(p.묶(), '이름:미닫이문');
  assert.equal(g.개수, 1); assert.equal(g.줄들[0].구역, '거실');
  Q.더하기(p.zones, p.state, '중문');
  assert.equal(찾(p.묶(), '중문').개수, 1);          // 진짜 중문과 안 섞인다
});

test('업체가 다르게 부른 샤시·중문: 이름은 그대로, 단가만 맞춘다 (2027-01-02 사장님)', () => {
  const p = 판();
  const r = Q.글담기(p.zones, p.state, [
    { 품목명: '분합창', 수량: 2, 표시수량: '2개', 구역: '', 근거: '분합창 2개' },                      // AI 가 모르는 이름 그대로 준 것
    { 품목명: '샤시(2중창)', 수량: 3, 표시수량: '1세트', 구역: '거실', 근거: '거실 미닫이 2중창 샤시 1개' },
    { 품목명: '샤시(단창)', 수량: 4, 표시수량: '4m', 구역: '방1', 근거: '방1 창호 4m' },
    { 품목명: '중문', 수량: 1, 표시수량: '1개', 구역: '현관', 근거: '미닫이 중문 1개' },
    { 품목명: '샤시(단창)', 수량: 6, 표시수량: '2세트', 구역: '', 근거: '샷시 2개' },
    { 품목명: '슬라이딩도어', 수량: 1, 표시수량: '1개', 구역: '거실', 근거: '슬라이딩도어 1개' },
  ], {}, '');
  const 줄 = Q.줄들(p.zones, (p.다시(), p.state)), 이름 = (n) => 줄.filter((l) => l.줄이름 === n);
  const 단 = (l) => { const o = l.item.옵션들[p.state.선택[l.id].옵션 || 0]; return o.품목명; };
  assert.deepEqual(줄.filter((l) => /^분합창/.test(l.줄이름)).map((l) => [l.줄이름, 단(l), l.길이, l.구역]), [['분합창', '샤시(단창)', 3, Q.미정], ['분합창2', '샤시(단창)', 3, Q.미정]]);
  assert.deepEqual(이름('미닫이 2중창 샤시').map((l) => [단(l), l.길이, l.구역]), [['샤시(2중창)', 3, '거실']]);
  assert.deepEqual(이름('창호').map((l) => [단(l), l.길이, l.구역]), [['샤시(단창)', 4, '방1']]);
  assert.equal(이름('미닫이 중문').length, 1);
  assert.equal(찾(p.묶(), '샤시(단창)').개수, 2);       // '샷시' 는 그냥 샤시
  assert.deepEqual(r.확인.map((q) => q.이름), ['슬라이딩도어']);   // 미닫이문은 단가가 없어 묻고, 이름은 그대로
});

test('글에 시스템 2중창 → 2중창 단가에 그 모양 ×1.5, 그냥 2중창은 ×1 (2027-01-02)', () => {
  const p = 판(), S = require('../quote_shapes.js');
  Q.글담기(p.zones, p.state, [
    { 품목명: '시스템샤시', 수량: 3, 표시수량: '1세트', 근거: '시스템 2중창 1개' },
    { 품목명: '샤시(2중창)', 수량: 6, 표시수량: '2세트', 근거: '샤시 2중창 2개' },
  ], {}, '시스템 2중창 1개, 샤시 2중창 2개');
  const g = 찾(p.묶(), '샤시(2중창)');
  assert.equal(g.개수, 3);
  assert.deepEqual(g.줄들.map((l) => [p.state.선택[l.id].모양, p.state.선택[l.id].난이도]), [[S.시스템둘모양, 1.5], [undefined, 1], [undefined, 1]]);
});

test("받은 글에 '현관문 양쪽' 이면 양쪽면, 아무 말 없으면 안쪽면", () => {
  ['현관문 양쪽면 1개', '현관문 1개'].forEach((글, i) => {
    const p = 판();
    Q.글담기(p.zones, p.state, [{ 품목명: '현관문', 수량: 1, 표시수량: '1개', 구역: '현관', 근거: 글 }], {}, 글);
    assert.strictEqual(!!p.state.선택.h2.양쪽면, i === 0);
  });
});
