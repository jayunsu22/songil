/* 📐 도면 견적 (2026-11-30 사장님): 도면 사진을 올리고 견적 낼 곳을 눌러 → 구역 → 품목 → (종류·길이/수량) → 자동 계산.
   DOM/네트워크 없는 순수 모듈. 화면은 plan_quote_view.js, node 테스트: test/plan_quote.test.js
   핀 하나 = 방문견적 품목 한 줄에 수량을 보탠다 (state.선택[체크_ID]). 핀을 빼면 그만큼 뺀다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlanQuote = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const r1 = (n) => Math.round(n * 10) / 10;

  // m 로 세는 품목(샤시·싱크대·등박스…)의 길이 목록 — 0.5m 단위로 10m 까지, 그 뒤는 1m 단위 (정산견적과 같은 규칙)
  function 길이목록(최대) {
    const top = Math.max(1, Number(최대) || 10), out = [];
    for (let v = 0.5; v <= Math.min(10, top) + 1e-9; v += 0.5) out.push(r1(v));
    for (let v = 11; v <= top; v++) out.push(v);
    return out;
  }
  // 개·세트로 세는 품목 — 1 부터 최대수량까지 (너무 길면 20 까지)
  function 수량목록(최대) {
    const top = Math.min(20, Math.max(1, Math.floor(Number(최대) || 1))), out = [];
    for (let v = 1; v <= top; v++) out.push(v);
    return out;
  }
  // 고른 종류 (샤시 단창/2중창/시스템 …)
  function 옵션(item, i) { const l = (item && item.옵션들) || []; return l[i || 0] || l[0] || item || {}; }
  function m단위(item, i) { return String(옵션(item, i).단위 || item.단위 || '').trim() === 'm'; }
  // 이름 끝 숫자를 뗀 것 — '샤시1' 과 '샤시2' 는 같은 품목 형제
  function 뿌리(이름) { return String(이름 || '').replace(/\s*\d+$/, ''); }

  /* 핀 하나를 방문견적 선택에 넣는다. 돌려주는 값 = 실제로 넣은 체크_ID.
     - 아직 안 고른 품목이면 그 수량·종류로 체크
     - 이미 같은 종류로 체크돼 있으면 수량을 더한다 (방문 2곳 → 2세트, 샤시 3m+2m → 5m)
     - 종류가 다르면 (거실 샤시 2중창 다음 단창) 비어 있는 형제(샤시2)에 넣는다. 형제가 없으면 더하고 다름=true
     zoneItems = 그 구역 품목들 (형제 찾기), 선택 = state.선택 (고친다) */
  function 핀넣기(선택, zoneItems, item, 핀) {
    const 수량 = Number(핀.수량) || 1, 종류 = 핀.옵션 || 0;
    const 최대 = (it) => Number(it.최대수량) || 999;
    const 넣기 = (it) => {
      const s = 선택[it.체크_ID];
      if (!s) { 선택[it.체크_ID] = { 수량: Math.min(최대(it), 수량), 난이도: 1, 옵션: 종류, 도면: true }; return it.체크_ID; }
      delete s.고정;
      s.수량 = Math.min(최대(it), r1((Number(s.수량) || 0) + 수량));
      return it.체크_ID;
    };
    const s = 선택[item.체크_ID];
    if (!s || (s.옵션 || 0) === 종류) return { id: 넣기(item), 다름: false };
    const 형제들 = (zoneItems || []).filter((it) => it !== item && !it.파생 && 뿌리(it.표시_품목명) === 뿌리(item.표시_품목명));
    const 같은종류 = 형제들.find((it) => 선택[it.체크_ID] && (선택[it.체크_ID].옵션 || 0) === 종류);
    if (같은종류) return { id: 넣기(같은종류), 다름: false };
    const 빈 = 형제들.find((it) => !선택[it.체크_ID]);
    if (빈) return { id: 넣기(빈), 다름: false };
    return { id: 넣기(item), 다름: true };
  }
  // 핀을 빼면 그 수량만큼 뺀다. 0 이 되면 체크를 푼다 (도면에서 넣은 줄만 — 손으로 체크한 줄은 수량만 줄인다)
  function 핀빼기(선택, 핀) {
    const s = 선택[핀.id];
    if (!s) return;
    const 남은 = r1((Number(s.수량) || 0) - (Number(핀.수량) || 0));
    if (남은 > 0) s.수량 = 남은;
    else delete 선택[핀.id];
  }
  // 다음 핀 번호 (빈 번호를 다시 쓰지 않는다 — 지운 번호를 또 쓰면 견적서·도면 번호가 헷갈린다)
  function 다음번호(핀들) { return (핀들 || []).reduce((m, p) => Math.max(m, p.n || 0), 0) + 1; }

  return { 길이목록, 수량목록, 옵션, m단위, 뿌리, 핀넣기, 핀빼기, 다음번호 };
});
