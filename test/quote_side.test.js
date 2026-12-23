const test = require('node:test');
const assert = require('node:assert');
const S = require('../quote_side.js');
const QC = require('../quote_calc.js');
const Q = require('../quote_shapes.js');

// 붙박이장 (단가표 견본): 1m = (16,000 + 9,000) × 2.5 = 62,500원
const 장 = (더) => Object.assign({ 체크_ID: 'a', 인건비단가: 16000, 자재비단가: 9000, 자재소모량: 2.5, 난이도: 1, 수량: 3 }, 더);

test('옆면 넓이 표 = 3D 모양에서 잰 넓이', () => {
  global.self = global;
  global.THREE = {};
  require('../quote_shape3d.js');
  S.옆면표.forEach((t) => {
    const m = global.Shape3D.measure(Object.assign({ 폭: 3, 문수: 3, 문짝: '민자', 옆면: t.이름, 왼옆면: '없음' }, S.크기));
    assert.ok(Math.abs(m.right - t.넓이) < 0.001, t.이름 + ' ' + m.right);
  });
});

test('옆면 금액: 넓이만큼 더하고 선반·칸은 1.3배를 한 번 더', () => {
  assert.strictEqual(QC.lineAmount(장()), 187500);
  // 평평한 옆면 65cm → 앞면 0.65m 몫, 배율 없음
  assert.strictEqual(S.계산({ 오른: '평평' }).셈m, 0.65);
  assert.strictEqual(QC.lineAmount(장(S.줄칸({ 오른: '평평' }, 3))), 187500 + 40625);
  // 선반 + 거울 칸 + 아래 문: 2.439㎡ ÷ 2.3 = 1.06m × 1.3 = 1.4m 몫
  const c = S.계산({ 오른: '사진' });
  assert.deepStrictEqual([c.넓이, c.더한m, c.셈m, c.배율], [2.439, 1.06, 1.4, 1.3]);
  assert.strictEqual(QC.lineAmount(장(S.줄칸({ 오른: '사진' }, 3))), 187500 + 87500);
  assert.strictEqual(QC.lineAmount(장(S.줄칸({ 왼: '사진', 오른: '사진' }, 3))), 187500 + 175000);
  // 거울 칸만 넣으면 금액은 그대로
  assert.strictEqual(QC.lineAmount(장(S.줄칸({ 거울칸: '거울민자' }, 3))), 187500);
  // 금액을 직접 적은 줄에는 더하지 않는다
  assert.strictEqual(QC.lineAmount(장(Object.assign({ 직접금액: 100000 }, S.줄칸({ 오른: '사진' }, 3)))), 100000);
});

test('문짝 모양 배율은 앞면에만 - 견적서에서 모양을 바꿔도 옆면 몫은 그대로', () => {
  const r = QC.calcQuote([장(Object.assign({ 난이도: 1.5, 모양: '세로홈', 모양들: [{ 이름: '민자', 배율: 1 }, { 이름: '세로홈', 배율: 1.5 }] }, S.줄칸({ 오른: '사진' }, 3)))], []);
  const l = r.라인들[0];
  assert.strictEqual(l.라인금액, 281250 + 87500);
  assert.strictEqual(l.옆면금액, 87500);
  assert.strictEqual(l.옆면인건비, 56000);
  const 민자 = Q.비곱한줄(l, Q.금액비(l, '민자'));
  assert.strictEqual(민자.표시금액, 187500 + 87500);
  assert.strictEqual(민자.인건비표시금액, 120000 + 56000);
});

test('싱크대 옆판: 상부장·하부장 넓이만큼 (12/23)', () => {
  assert.deepStrictEqual(['싱크대', '싱크대 상부장', '싱크대 하부장', '신발장'].map((n) => S.종류(n, 'm')), ['싱크대', '상부장', '하부장', '장']);
  assert.strictEqual(S.종류('싱크대문짝', 'm') + S.종류('싱크대', '개'), '');
  const m = (종류) => S.줄칸({ 오른: '평평' }, 3, 종류).옆면.셈m;
  assert.deepStrictEqual([m('싱크대'), m('상부장'), m('하부장')], [0.45, 0.3, 0.6]);
  const 줄 = { 인건비단가: 40000, 자재비단가: 9000, 자재소모량: 2, 난이도: 1, 수량: 3 };
  assert.strictEqual(QC.lineAmount(Object.assign(줄, S.줄칸({ 오른: '평평' }, 3, '싱크대'))), 294000 + 44100);
  // 장에만 있는 선반 옆면·거울은 싱크대에서 버린다
  assert.deepStrictEqual(S.줄칸({ 오른: '사진', 거울칸: '전체' }, 3, '싱크대'), {});
});

test('옆면을 고를 수 있는 품목과 값 정리', () => {
  assert.ok(S.가능('붙박이장', 'm') && S.가능('신발장', 'm'));
  assert.ok(!S.가능('붙박이장문짝', '개') && !S.가능('붙박이장틀', 'm') && !S.가능('방문', '개'));
  assert.deepStrictEqual(S.줄칸({ 왼: '없음', 오른: '없음' }, 3), {});
  assert.deepStrictEqual(S.줄칸(undefined, 3), {});
  // 1m 장에 양쪽 선반 칸이면 문짝은 1짝까지
  const o = S.정리({ 왼: '사진', 오른: '선반', 거울칸: '전체', 거울자리: 9, 문수: 8 }, 1);
  assert.deepStrictEqual([o.문수, o.거울자리], [1, 0]);
  assert.strictEqual(S.정리({ 오른: '<b>' }, 3), null);
  assert.deepStrictEqual(S.글들({ 왼: '평평', 오른: '평평', 거울칸: '움푹', 거울자리: 1 }), ['양쪽 옆면: 평평한 옆면', '앞면 2번째 칸: 들어간 거울 칸 + 아래 민자 문']);
});
