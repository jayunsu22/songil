/* 🧊 모양이 안 실린 견적서 줄의 3D (2027-01-02 사장님: 발행한 견적서에 3D 가 안 나왔다).
   이름만 보고 기본 모양을 그린다 - 금액·모양 바꾸기와는 상관없고 그림만. quote_view.js 가 쓴다.
   장(품목명, 단위, 수량) → quote_side3d.js 에 넘기는 장, 그릴 것이 없는 품목은 null.  node 테스트: test/quote_line3d.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./quote_shapes.js'), require('./quote_side.js'));
  else root.QuoteLine3D = factory(root.QuoteShapes, root.QuoteSide);
})(typeof self !== 'undefined' ? self : this, function (Q, QS) {
  'use strict';
  const 몇짝 = (수량) => Math.max(1, Math.min(10, Math.round(Number(수량) || 1)));
  const 길이 = (단위, 수량, 없으면) => (단위 === 'm' && Number(수량) > 0 ? Number(수량) : 없으면);

  function 장(품목명, 단위, 수량) {
    const n = String(품목명 || '').replace(/\s+/g, ''), 분 = Q.분류(n);
    if (!n) return null;
    if (/^(방|화장실)?문틀|중문틀/.test(n)) return { 종류: '문', 문짝: '민자', 안함: '문짝' };
    if (/(장|대)틀/.test(n)) return { 종류: '장', 문짝: '민자', 폭: 길이(단위, 수량, 2), 안함: '문짝' };
    if (분 === '문') return { 종류: '문', 문짝: '민자', 꼴: Q.품목종류(n) };
    if (분 === '샤시') return { 종류: '샤시', 문짝: Q.기본모양('샤시', n), 폭: 길이(단위, 수량, 3) };
    if (분 === '화장대') return { 종류: '화장대', 문짝: '민자' };
    if (분 === '가구' || 분 === '싱크대') {
      const 종류 = QS.종류(품목명, 'm') || (분 === '싱크대' ? '싱크대' : '장');
      if (단위 === 'm') return { 종류, 문짝: '민자', 폭: Number(수량) || 3 };
      if (/문짝/.test(n)) return { 종류, 문짝: '민자', 문수: 몇짝(수량), 폭: Math.max(1, 몇짝(수량) * 0.5) };
      return { 종류, 문짝: '민자', 폭: 분 === '싱크대' ? 3 : 2 };
    }
    if (분 === '몰딩') return Object.assign({ 종류: '몰딩', 문짝: '평몰딩' }, /몰딩/.test(n) ? {} : { 자리: '아래' });
    if (/^아치/.test(n)) return { 종류: '아치', 문짝: '민자', 폭: 길이(단위, 수량, 1) };
    if (/아트월|가벽|알판|웨인스코팅/.test(n)) return Object.assign({ 종류: '벽', 문짝: '평면' }, /웨인/.test(n) ? { 품목: '웨인스코팅' } : {});
    return null;
  }
  return { 장 };
});
