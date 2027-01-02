/* 현장명 저절로 넣기 (2027-01-02 사장님): 업체를 고른 견적은 현장명 칸에 '지인인테리어(원종점) 27/01/02 am10:29' 가 먼저 들어간다.
   저절로 넣은 글은 state.현장명자동 에 남겨 두어 사장님이 적은 이름과 구별한다. 지우면 state.현장명지움 — 다시 채우지 않는다.
   DOM 없는 순수 모듈. node 테스트: test/site_name.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./publish_memo.js'));
  else root.SiteName = factory(root.PublishMemo);
})(typeof self !== 'undefined' ? self : this, function (PublishMemo) {
  'use strict';

  const 앞글 = (업체이름) => String(업체이름 || '').trim() + ' ';

  // 때 = ISO 글 또는 Date. 폰 시간대와 상관없이 한국 시각으로 적는다
  function 만들기(업체이름, 때) {
    const t = 때 ? new Date(때).getTime() : NaN;
    const k = new Date((Number.isFinite(t) ? t : Date.now()) + 9 * 3600 * 1000);
    const p2 = (n) => String(n).padStart(2, '0'), h = k.getUTCHours();
    return 앞글(업체이름) + [k.getUTCFullYear() % 100, k.getUTCMonth() + 1, k.getUTCDate()].map(p2).join('/') +
      ' ' + (h < 12 ? 'am' : 'pm') + (h % 12 || 12) + ':' + p2(k.getUTCMinutes());
  }

  // 지금 현장명이 저절로 넣은 그대로인가 (발행 때 끝에 붙는 '(1/2 10:40)' 은 떼고 본다)
  function 자동인가(st) {
    return !!(st && st.현장명자동) && PublishMemo.시각떼기(st.현장명) === st.현장명자동;
  }

  // 사장님이 적은 이름만. 저절로 넣은 이름은 빈 것으로 본다
  function 적은이름(st) { return 자동인가(st) ? '' : String((st && st.현장명) || '').trim(); }

  // 업체가 정해지거나 바뀌었을 때 들어갈 현장명. 바꿀 것이 없으면 null
  function 채울이름(st, 때) {
    const 지금 = String(st.현장명 || '').trim(), 자동 = 자동인가(st), 업체이름 = st.업체 && st.업체.이름;
    if (지금 ? !자동 : st.현장명지움) return null;
    if (!업체이름) return 자동 ? '' : null;
    if (자동 && st.현장명자동.replace(/\d\d\/\d\d\/\d\d [ap]m\d{1,2}:\d\d$/, '') === 앞글(업체이름)) return null;
    return 만들기(업체이름, 때);
  }

  // ✕ 로 지운 뒤 [되살리기] 로 돌아올 이름. 손으로 지워서 남은 것이 없으면 저절로 넣었던 이름. 없으면 ''
  function 되살릴이름(st, 때) {
    if (String(st.현장명 || '').trim()) return '';
    return st.지운현장명 || st.현장명자동 || (st.현장명지움 && st.업체 && st.업체.이름 ? 만들기(st.업체.이름, 때) : '');
  }

  return { 만들기, 자동인가, 적은이름, 채울이름, 되살릴이름 };
});
