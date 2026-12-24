// 🟧 손이 많이 가는 곳 (12/25 사장님 '가 · 면 전체를 색칠'): 장.강조 = true 모양까지, false 옆면·아일랜드만, 없으면 안 칠함
const test = require('node:test');
const assert = require('node:assert');
const S = require('../quote_side.js');

test('배율이 1.0 보다 큰 모양만 강조한다. 기준 모양(민자)은 손으로 난이도를 올려도 안 한다', () => {
  assert.strictEqual(S.강조장({ 종류: '문', 문짝: '세로홈' }, 1.5).강조, true);
  assert.strictEqual(S.강조장({ 종류: '장', 문짝: '긴 막대 손잡이' }, 1).강조, false);
  assert.strictEqual(S.강조장({ 종류: '문', 문짝: '민자' }, 1.3).강조, false);
});
