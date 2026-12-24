// 🟧 손이 많이 가는 곳 (12/25 사장님 '가 · 면 전체를 색칠', 까닭 글 없이 표시만)
const test = require('node:test');
const assert = require('node:assert');
const S = require('../quote_side.js');
const 칸 = (장, 배율) => S.손곳칸(S.강조장(장, 배율));

test('배율이 1.0 보다 큰 모양에만 표시가 나온다', () => {
  assert.match(칸({ 종류: '문', 문짝: '세로홈' }, 1.5), /손이 많이 가는 곳/);
  assert.strictEqual(칸({ 종류: '장', 폭: 2, 문짝: '긴 막대 손잡이', 옆면: null }, 1), '');
  assert.strictEqual(칸({ 종류: '문', 문짝: '민자' }, 1.3), '');
});

test('옆면 선반·아일랜드는 민자여도 표시하고, 강조가 없는 1분견적에는 안 나온다', () => {
  const 옆면 = { 왼: '없음', 오른: '선반' };
  assert.match(칸({ 종류: '장', 문짝: '민자', 옆면 }, 1), /손이 많이/);
  assert.match(칸({ 종류: '싱크대', 문짝: '민자', 옆면: { 식탁: '섬' } }, 1), /손이 많이/);
  assert.strictEqual(칸({ 종류: '장', 문짝: '민자', 옆면: { 왼: '평평', 오른: '없음' } }, 1), '');
  assert.strictEqual(S.손곳칸({ 종류: '장', 문짝: '세로홈', 옆면 }), '');
});
