const test = require('node:test');
const assert = require('node:assert');
const S = require('../quote_shapes.js');

test('문 품목만 문 분류', () => {
  ['방문', '방1문+틀', '화장실문', '현관문', '중문', '세탁실문', '실외기실문', '방화문', '문+틀'].forEach((n) => assert.strictEqual(S.분류(n), '문', n));
  ['신발장문짝', '중문틀', '샤시1', '싱크대', '붙박이장', '문틀만 시공'].forEach((n) => assert.strictEqual(S.분류(n), '', n));
});

test('기본 배율과 근거 글', () => {
  assert.strictEqual(S.기본배율('문', '세로홈'), 1.5);
  assert.strictEqual(S.기본배율('문', '없는모양'), 1);
  assert.strictEqual(S.근거글('세로홈', 1.7), '세로홈 문 기준 · 민자보다 시공 시간 1.7배');
  assert.strictEqual(S.근거글('민자', 1), '민자 문 기준');
});

test('처음 고른 문 모양을 모양 없는 다른 문에 깐다 (고정 금액·다른 분류·이미 고른 것은 그대로)', () => {
  const 이름 = { a: '방문', b: '화장실문', c: '현관문', d: '싱크대', e: '중문' };
  const 선택 = { a: { 모양: '세로홈', 난이도: 1.5 }, b: { 난이도: 1 }, c: { 난이도: 1, 고정: { 금액: 1 } }, d: { 난이도: 1 }, e: { 모양: '민자', 난이도: 1 } };
  const 바뀐 = S.같은분류에깔기(선택, (id) => 이름[id], 'a', '세로홈');
  assert.deepStrictEqual(바뀐, ['b']);
  assert.strictEqual(선택.b.모양, '세로홈');
  assert.strictEqual(선택.b.난이도, 1.5);
  assert.strictEqual(선택.c.모양, undefined);
  assert.strictEqual(선택.d.모양, undefined);
  assert.strictEqual(선택.e.모양, '민자');
});

test('근거 사진: 자기 사진 먼저, 없으면 같은 모양 문 사진', () => {
  const 줄들 = [
    { 체크_ID: 'a', 품목명: '방문', 모양: '세로홈' },
    { 체크_ID: 'b', 품목명: '화장실문', 모양: '세로홈' },
    { 체크_ID: 'c', 품목명: '현관문', 모양: '민자' },
  ];
  const 있음 = (id) => id === 'a';
  assert.strictEqual(S.근거사진ID(줄들, 줄들[0], 있음), 'a');
  assert.strictEqual(S.근거사진ID(줄들, 줄들[1], 있음), 'a');
  assert.strictEqual(S.근거사진ID(줄들, 줄들[2], 있음), '');
});

test('업체가 모양 탭을 누르면 금액이 배율 비로 바뀐다 (손 조정한 배율 기준)', () => {
  const 줄 = { 모양: '세로홈', 난이도: 1.5, 표시금액: 750000, 인건비표시금액: 600000,
    모양들: [{ 이름: '민자', 배율: 1 }, { 이름: '판넬문', 배율: 1.3 }, { 이름: '세로홈', 배율: 1.5 }] };
  assert.strictEqual(S.금액비(줄, '세로홈'), 1);
  assert.strictEqual(S.금액비(줄, undefined), 1);
  const 민자 = S.비곱한줄(줄, S.금액비(줄, '민자'));
  assert.strictEqual(민자.표시금액, 500000);
  assert.strictEqual(민자.인건비표시금액, 400000);
  const 손 = Object.assign({}, 줄, { 난이도: 1.7, 표시금액: 850000 });
  assert.strictEqual(S.비곱한줄(손, S.금액비(손, '민자')).표시금액, 500000);
});
