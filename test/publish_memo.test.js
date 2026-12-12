// 발행 기억 (publish_memo.js): 발행 창을 다시 열 때 앞 발행과 같은지
const test = require('node:test');
const assert = require('node:assert');
const M = require('../publish_memo.js');

const 내용 = (덧) => Object.assign({
  현장명: '자이하버뷰 38평 가견적(12/9 19:40)', 평형: '확인안됨', 총액: 4920000, 소계: 4920000,
  라인들: [{ 체크_ID: 'z07_방1_방문', 구역: '방1', 품목명: '방문', 수량: 1, 라인금액: 221000, 품목설명: '긴 설명' }],
  조정_내역: [], 부가세_별도표기: true, 메모: '', 소비자_전달사항: '', 안내문구_수정: '',
  현장관리_거래처ID: 'c_1', 견적종류: '가견적', 비교견적코드: '',
}, 덧 || {});

test('발행 시각만 다르면 같은 내용', () => {
  const 앞 = M.기억('AAA', '자이', 내용());
  const 판 = M.판단(앞, 'AAA', 내용({ 현장명: '자이하버뷰 38평 가견적(12/9 19:48)' }));
  assert.strictEqual(판.상태, '그대로');
  assert.strictEqual(판.코드, 'AAA');
});

test('키 순서가 달라도 같은 내용', () => {
  const a = 내용(), b = {};
  Object.keys(a).reverse().forEach((k) => { b[k] = a[k]; });
  assert.strictEqual(M.지문(a), M.지문(b));
});

test('앞견적코드 꼬리표는 내용이 아니다', () => {
  assert.strictEqual(M.지문(내용()), M.지문(내용({ 앞견적코드: 'AAA' })));
});

test('금액을 고치면 바뀜 + 총액·품목 금액을 알려 준다', () => {
  const 앞 = M.기억('AAA', '자이', 내용());
  const 판 = M.판단(앞, 'AAA', 내용({ 총액: 4900000, 라인들: [Object.assign({}, 내용().라인들[0], { 라인금액: 200000 })] }));
  assert.strictEqual(판.상태, '바뀜');
  assert.deepStrictEqual(판.바뀐점, ['총액 4,920,000원 → 4,900,000원', '품목 금액·수량']);
});

test('품목을 더하거나 빼면 이름으로 알려 준다', () => {
  const 앞 = M.기억('AAA', '자이', 내용());
  const 판 = M.판단(앞, 'AAA', 내용({ 라인들: [{ 체크_ID: 'z04_주방_싱크대', 구역: '주방', 품목명: '싱크대', 수량: 8, 라인금액: 240000 }] }));
  assert.ok(판.바뀐점.includes('추가: 주방 싱크대'));
  assert.ok(판.바뀐점.includes('뺌: 방1 방문'));
});

test('메모·거래처만 바꿔도 바뀜', () => {
  const 앞 = M.기억('AAA', '자이', 내용());
  assert.deepStrictEqual(M.판단(앞, 'AAA', 내용({ 메모: '안방 연결문 포함' })).바뀐점, ['메모']);
  assert.deepStrictEqual(M.판단(앞, 'AAA', 내용({ 현장관리_거래처ID: 'c_2' })).바뀐점, ['거래처']);
});

test('기억이 없거나 다른 견적이면 처음처럼', () => {
  assert.strictEqual(M.판단(null, 'AAA', 내용()).상태, '처음');
  assert.strictEqual(M.판단(M.기억('AAA', '', 내용()), 'BBB', 내용()).상태, '처음');
});

test('기억에는 긴 품목 설명을 싣지 않는다', () => {
  const 기 = M.기억('AAA', '자이', 내용());
  assert.strictEqual(기.내용.라인들[0].품목설명, undefined);
  assert.strictEqual(기.내용.라인들[0].금액, 221000);
});
