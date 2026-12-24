// 🟧 손이 많이 가는 곳 (12/25 사장님 '가 · 면 전체를 색칠')
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../quote_shapes.js');
const S = require('../quote_side.js');

test('배율이 1.0 보다 큰 문·가구 모양은 모두 까닭 글이 있고, 뭉뚱그린 글이 아니다', () => {
  const 모두 = Q.모양들('문').concat(Q.모양들('가구'), Q.모양들('싱크대'));
  모두.filter((m) => m.배율 > 1).forEach((m) => {
    assert.ok(Q.손곳(m.이름), m.이름);
    assert.ok(!/^모양이 복잡/.test(Q.손곳(m.이름)), m.이름);
  });
  assert.strictEqual(Q.손곳('민자'), '');
  assert.match(Q.손곳('사장님이 새로 넣은 모양'), /복잡/);
});

test('배율 1.0 이면 색도 글도 없다', () => {
  const 장 = S.강조장({ 종류: '장', 폭: 2, 문짝: '긴 막대 손잡이', 옆면: null }, 1);
  assert.strictEqual(장.강조, false);
  assert.strictEqual(S.손곳칸(장), '');
});

test('옆면 선반은 민자여도 알리고, 강조가 없는 1분견적에는 안 나온다', () => {
  const 옆면 = { 왼: '없음', 오른: '선반' };
  assert.strictEqual(S.손곳들(S.강조장({ 종류: '장', 문짝: '민자', 옆면 }, 1)).length, 1);
  assert.strictEqual(S.손곳들(S.강조장({ 종류: '장', 문짝: '세로홈', 옆면 }, 1.5)).length, 2);
  assert.strictEqual(S.손곳칸({ 종류: '장', 문짝: '세로홈', 옆면 }), '');
});

test('판넬을 MDF 로 막고 시공하는 문은 그 글로', () => {
  assert.match(S.손곳칸(S.강조장({ 종류: '문', 문짝: '6판 판넬', MDF: true }, 2)), /MDF로/);
});

test('사장님이 고친 까닭 글이 나온다: 문과 가구는 따로, 비우면 글 없이 제목만', () => {
  const 줄 = (대상, 글) => ({ id: 'rec1', 이름: '설명', 분류: '손잡이', 설계: { 품목: '품목설명', 대상, 글, 원래: '' } });
  Q.품목설명넣기([줄(Q.손곳키('세로홈', true), '홈 <b>줄</b>'), 줄(Q.손곳키('루바', false), '')]);
  assert.strictEqual(Q.손곳('세로홈', true), '홈 <b>줄</b>');
  assert.strictEqual(Q.손곳('세로홈', false), Q.손곳원래('세로홈'));
  assert.ok(!S.손곳칸(S.강조장({ 종류: '문', 문짝: '세로홈' }, 1.5)).includes('<b>줄'));
  assert.match(S.손곳칸(S.강조장({ 종류: '장', 문짝: '루바' }, 1.8)), /손이 많이 가는 곳<\/strong><\/div>/);
  Q.품목설명넣기([]);
});
