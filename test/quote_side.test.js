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

test('싱크대 모양: 나누기만 하면 금액 그대로, 식탁은 보이는 면만큼 (12/23)', () => {
  const 줄 = (옆, 폭) => Object.assign({ 인건비단가: 40000, 자재비단가: 9000, 자재소모량: 2, 난이도: 1, 수량: 폭 }, S.줄칸(옆, 폭, '싱크대'));
  const ㄱ = 줄({ 배치: 'ㄱ자' }, 5);
  assert.deepStrictEqual([ㄱ.옆면.배치, ㄱ.옆면.꺾1, ㄱ.옆면.셈m], ['ㄱ자', 2, 0]);
  assert.strictEqual(QC.lineAmount(ㄱ), 490000);
  // 떨어진 아일랜드 1.5m: 앞뒤 1.5×0.82×2 + 양옆 0.8×0.82×2 = 3.772㎡ ÷ 1.52 = 2.5m 몫
  const 섬 = 줄({ 식탁: '섬', 식탁폭: 1.5 }, 5);
  assert.deepStrictEqual([섬.옆면.넓이, 섬.옆면.셈m], [3.772, 2.5]);
  assert.strictEqual(QC.lineAmount(섬), 490000 + 245000);
  assert.strictEqual(줄({ 식탁: '붙은', 식탁폭: 1.5 }, 5).옆면.셈m, 1.95);
  assert.strictEqual(줄({ 식탁: '다리' }, 5).옆면.셈m, 0);
  // 큰 장은 자기 품목으로 계산하므로 여기서는 0
  assert.strictEqual(줄({ 냉장고장: true, 키큰장: true }, 5).옆면.셈m, 0);
  assert.strictEqual(S.줄칸({ 배치: 'ㄱ자', 식탁: '섬', 냉장고장: true }, 3, '상부장').옆면.식탁, undefined);
  assert.deepStrictEqual(S.줄칸({ 배치: 'ㄱ자', 식탁: '섬' }, 3, '장'), {});
});

test('문짝 수만 골라도 남고 금액은 그대로 (12/23)', () => {
  assert.strictEqual(S.정리({ 문수: S.기본문수(3) }, 3), null);
  const o = S.정리({ 문수: 12 }, 3);
  assert.deepStrictEqual([o.문수, S.글들(o), S.계산(o).셈m], [12, ['앞면 문짝 12짝'], 0]);
  assert.strictEqual(S.정리({ 문수: 12 }, 1).문수, 5);
});

test('식탁은 주방 쪽 문짝에만 모양 배율 - 견적서에서 모양을 바꾸면 그 몫도 바뀐다 (12/23)', () => {
  const 줄 = (배율, 옆) => QC.calcQuote([Object.assign({ 인건비단가: 40000, 자재비단가: 9000, 자재소모량: 2, 난이도: 배율, 수량: 5 }, S.줄칸(옆 || { 식탁: '섬', 식탁폭: 1.5 }, 5, '싱크대', 배율))], []).라인들[0];
  const 민자 = 줄(1), 음각 = 줄(1.3);
  assert.strictEqual(민자.옆면금액, 245000);
  // (3.772 + 문짝 1.23 × 0.3) ÷ 1.52 = 2.7m 몫
  assert.deepStrictEqual([음각.옆면.셈m, 음각.옆면.문배율, 음각.옆면금액, 음각.라인금액], [2.7, 1.3, 264600, 637000 + 264600]);
  const 바꿈 = Q.비곱한줄(S.문배율바꾼줄(음각, 1), 1 / 1.3);
  assert.deepStrictEqual([바꿈.표시금액, 바꿈.인건비표시금액, 바꿈.옆면.문배율], [민자.표시금액, 민자.인건비표시금액, undefined]);
  // 식탁이 없으면 옆판엔 안 곱한다
  assert.strictEqual(줄(1.3, { 오른: '평평' }).옆면금액, 줄(1, { 오른: '평평' }).옆면금액);
  assert.strictEqual(S.식탁문배율('오픈 선반', 1.3), 1);
});

test('싱크대 모양: 길이가 안 맞거나 식탁·큰 장에 가린 끝', () => {
  const g = (옆, 폭) => S.정리(옆, 폭, '싱크대');
  assert.strictEqual(g({ 배치: 'ㄷ자' }, 1), null);                     // 너무 짧으면 일자
  const c = g({ 배치: 'ㄷ자', 꺾1: 4, 꺾2: 4 }, 3);
  assert.deepStrictEqual([c.꺾1, c.꺾2], [2, 0.5]);                    // 가운데 0.5m 는 남긴다
  // 오른쪽 끝에 냉장고장이 붙으면 옆판은 안 보인다. 뒤집으면 왼쪽
  const e = g({ 냉장고장: true, 왼: '평평', 오른: '평평' }, 3);
  assert.deepStrictEqual([e.왼, e.오른], ['평평', '없음']);
  const f = g({ 냉장고장: true, 왼: '평평', 오른: '평평', 뒤집기: true }, 3);
  assert.deepStrictEqual([f.왼, f.오른], ['없음', '평평']);
  // 저장했다 다시 정리해도 같다
  assert.deepStrictEqual(S.정리(S.고른값(S.줄칸(c, 3, '싱크대').옆면), 3, '싱크대'), c);
  assert.deepStrictEqual(S.글들(g({ 배치: 'ㄱ자', 식탁: '붙은', 냉장고장: true, 키큰장: true }, 5)), ['싱크대 모양: ㄱ자', '붙은 식탁 1.5m', '함께 있는 장: 냉장고장 · 키큰장']);
});

test('견적서에서 업체가 옆면을 바꾸면 그 옆면을 고르고 낸 견적과 금액이 같다 (12/23)', () => {
  const 낸줄 = (옆, 더) => QC.calcQuote([장(Object.assign({ 품목명: '붙박이장', 단위: 'm', 난이도: 1.5, 모양: '세로홈' }, S.줄칸(옆, 3, '장'), 더))], []).라인들[0];
  const 돈 = (l) => [l.표시금액, l.인건비표시금액, l.옆면금액 || 0, l.옆면인건비 || 0];
  const 원 = 낸줄({ 오른: '사진' });
  assert.ok(S.고를수있나(원) && S.고를수있나(낸줄(null)));
  [['없음', '평평'], ['사진', '사진'], ['선반', '없음'], ['없음', '없음'], ['없음', '사진']].forEach(([왼, 오른]) => {
    [원, 낸줄(null)].forEach((l) => assert.deepStrictEqual(돈(S.옆면바꾼줄(l, { 왼: 왼, 오른: 오른 })), 돈(낸줄({ 왼: 왼, 오른: 오른 }))));
  });
  // 거울 칸은 남는다
  assert.strictEqual(S.옆면바꾼줄(낸줄({ 오른: '사진', 거울칸: '전체' }), { 왼: '평평', 오른: '없음' }).옆면.거울칸, '전체');
  // 금액을 직접 적었거나 조정이 섞여 단가와 안 맞는 줄, 문짝만 하는 줄은 못 고른다
  assert.ok(!S.고를수있나(낸줄(null, { 직접금액: 100000 })));
  assert.ok(!S.고를수있나(Object.assign({}, 원, { 표시금액: 원.표시금액 * 1.1 })));
  assert.ok(!S.고를수있나(낸줄(null, { 품목명: '붙박이장문짝' })));
});

test('싱크대 옆판도 견적서에서 고른다 - 식탁이 붙은 끝은 빼고, 식탁 몫은 그대로', () => {
  const 싱 = { 품목명: '싱크대', 단위: 'm', 인건비단가: 40000, 자재비단가: 9000, 자재소모량: 2, 난이도: 1.3, 수량: 3 };
  const 낸줄 = (옆) => QC.calcQuote([Object.assign({}, 싱, S.줄칸(옆, 3, '싱크대', 1.3))], []).라인들[0];
  const 원 = 낸줄({ 식탁: '붙은', 식탁폭: 1.5 });
  assert.deepStrictEqual(S.고를옆면(원).map((k) => k.쪽), ['오른']);
  assert.strictEqual(S.옆면바꾼줄(원, { 왼: '없음', 오른: '평평' }).표시금액, 낸줄({ 식탁: '붙은', 식탁폭: 1.5, 오른: '평평' }).표시금액);
});

test('싱크대에 이어진 아일랜드 생김새 (12/23)', () => {
  const S = require('../quote_side.js');
  const 옆 = (이음, 더) => S.줄칸(Object.assign({ 식탁: '붙은', 식탁폭: 2, 이음 }, 더), 3, '싱크대', 1).옆면;
  const 기본 = 옆(undefined);
  assert.strictEqual(기본.이음, undefined);
  assert.strictEqual(옆('없는 이름').이음, undefined);
  // 생김새만 다르면 금액은 붙은 식탁 그대로
  assert.strictEqual(옆('의자 놓는 홈바').셈m, 기본.셈m);
  // 뒷판이 28cm 높으면 그 넓이만큼, 거실 쪽도 문짝이면 문짝 모양 배율이 양쪽에
  assert.ok(Math.abs(옆('뒷판이 높은 가림형').넓이 - 기본.넓이 - 0.56) < 0.002);
  const 배 = (이음) => S.줄칸({ 식탁: '붙은', 식탁폭: 2, 이음 }, 3, '싱크대', 1.5).옆면.셈m - 기본.셈m;
  assert.ok(Math.abs(배('거실 쪽도 문짝') - 2 * 배(undefined)) < 0.11);
  assert.strictEqual(S.고른값(옆('의자 놓는 홈바')).이음, '의자 놓는 홈바');
  assert.ok(S.글들(옆('의자 놓는 홈바'))[0].includes('의자 놓는 홈바'));
  // 떨어진 아일랜드로 바꾸면 빠진다
  assert.strictEqual(S.정리({ 식탁: '섬', 이음: '의자 놓는 홈바' }, 3, '싱크대').이음, undefined);
});

test('아일랜드 모양은 그림만 바꾸고 금액은 배율로 (12/25)', () => {
  assert.strictEqual(S.섬그림('민자', null, 3, '싱크대'), null);
  const 그림 = S.섬그림('의자 놓는 홈바', null, 4, '싱크대');
  assert.deepStrictEqual([그림.배치, 그림.식탁, 그림.이음], ['ㄱ자', '붙은', '의자 놓는 홈바']);
  assert.strictEqual(S.섬그림('떨어진 아일랜드', null, 4, '싱크대').식탁, '섬');
  // 일자로 고르면 일자로 남고, 줄에는 더하는 금액이 없다
  const 줄 = S.줄칸({ 배치: '일자', 뒤집기: true }, 4, '싱크대', 1.5).옆면;
  assert.deepStrictEqual([줄.배치, 줄.뒤집기, 줄.셈m], ['일자', true, 0]);
  assert.strictEqual(S.섬그림('의자 놓는 홈바', 줄, 4, '싱크대').배치, '일자');
});
