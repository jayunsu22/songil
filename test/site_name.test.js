const test = require('node:test');
const assert = require('node:assert');
const S = require('../site_name.js');

const 때 = '2027-01-02T01:29:00Z';   // 한국 10:29
const 글 = '지인인테리어(원종점) 견적문의 27/01/02 am10:29';
const 업체 = { id: 'a', 이름: '지인인테리어(원종점)' };

test('사장님이 적어 준 모양 그대로', () => {
  assert.equal(S.만들기(업체.이름, 때), 글);
  assert.match(S.만들기('가', '2027-01-02T05:05:00Z'), /27\/01\/02 pm2:05$/);
  assert.match(S.만들기('가', '2027-01-02T03:00:00Z'), /pm12:00$/);
  assert.match(S.만들기('가', '2027-01-01T15:07:00Z'), /27\/01\/02 am12:07$/);
});
test('비어 있으면 채우고, 적은 이름·지운 칸은 그대로 둔다', () => {
  assert.equal(S.채울이름({ 현장명: '', 업체 }, 때), 글);
  assert.equal(S.채울이름({ 현장명: '역곡 레스코', 업체 }, 때), null);
  assert.equal(S.채울이름({ 현장명: '', 업체, 현장명지움: true }, 때), null);
  assert.equal(S.채울이름({ 현장명: '', 업체: null }, 때), null);
});
test('저절로 넣은 이름만 업체를 따라 바뀐다', () => {
  const st = { 현장명: 글, 현장명자동: 글, 업체 };
  assert.equal(S.채울이름(st, '2027-01-03T01:29:00Z'), null);   // 같은 업체면 처음 시각 그대로
  assert.equal(S.채울이름({ ...st, 업체: { 이름: '나' } }, 때), '나 견적문의 27/01/02 am10:29');
  assert.equal(S.채울이름({ ...st, 업체: null }, 때), '');
  assert.equal(S.채울이름({ ...st, 현장명: 글 + ' 역곡', 업체: { 이름: '나' } }, 때), null);
});
test('발행 시각이 붙어도 저절로 넣은 이름으로 안다', () => {
  assert.equal(S.적은이름({ 현장명: 글 + '(1/2 10:40)', 현장명자동: 글 }), '');
  assert.equal(S.적은이름({ 현장명: '역곡', 현장명자동: 글 }), '역곡');
  assert.equal(S.적은이름({ 현장명: '' }), '');
});
