/* 📐 도면 견적 (2026-11-30 사장님): 도면 사진을 올리고 견적 낼 곳을 눌러 → 구역 → 품목 → (종류·길이/수량) → 자동 계산.
   DOM/네트워크 없는 순수 모듈. 화면은 plan_quote_view.js, node 테스트: test/plan_quote.test.js
   핀 하나 = 방문견적 품목 한 줄에 수량을 보탠다 (state.선택[체크_ID]). 핀을 빼면 그만큼 뺀다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./quote_shapes.js'));
  else root.PlanQuote = factory(root.QuoteShapes);
})(typeof self !== 'undefined' ? self : this, function (QuoteShapes) {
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

  /* 핀 하나를 방문견적 선택에 넣는다. 돌려주는 값 = { id: 실제로 넣은 체크_ID, 새줄: 빈 줄이 없어 새 줄이 필요함 }.
     핀 하나 = 견적 한 줄 (2026-11-30 사장님: 침실1 샤시 7번·8번을 따로 냈는데 4m 한 줄로 합쳐졌다).
     - 아직 안 고른 품목이면 그 줄에
     - 이미 쓰인 줄이면 비어 있는 형제(샤시1 → 샤시2)에
     - 형제도 다 찼으면 새줄=true (화면이 그 구역에 샤시3 줄을 만들고 다시 부른다)
     zoneItems = 그 구역 품목들 (형제 찾기), 선택 = state.선택 (고친다) */
  function 핀넣기(선택, zoneItems, item, 핀) {
    const 수량 = Number(핀.수량) || 1, 종류 = 핀.옵션 || 0;
    const 넣기 = (it) => {
      선택[it.체크_ID] = { 수량: Math.min(Number(it.최대수량) || 999, 수량), 난이도: 1, 옵션: 종류, 도면: true };
      if (핀.반창) 선택[it.체크_ID].반창 = true;   // 🪟 반창 = 금액 60% (quote_pro.js 품목줄)
      return { id: it.체크_ID, 새줄: false };
    };
    if (!선택[item.체크_ID]) return 넣기(item);
    const 빈 = (zoneItems || []).find((it) => it !== item && !it.파생 && 뿌리(it.표시_품목명) === 뿌리(item.표시_품목명) && !선택[it.체크_ID]);
    if (빈) return 넣기(빈);
    return { id: null, 새줄: true };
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

  /* 아직 모양을 안 고른 줄은 기본 모양(민자, 샤시는 고른 종류의 첫 모양)으로 보여 준다
     (12/23 사장님: 평면도 견적에도 3D 가 나와야. 2027-01-02: 도면이 아닌 줄도 - '고른 품목' 에서 넣은 줄에 3D 가 안 나왔음).
     s.모양 에 적어 두지는 않는다 — 적으면 문 하나를 판넬로 고를 때 나머지 문에 같이 깔리지 않는다.
     난이도나 금액을 손으로 고친 줄은 민자 기준이 아닐 수 있어 그대로 둔다 */
  function 기본모양(s, 분류, 종류이름) {
    if (!s) return '';
    if (s.모양) return s.모양;
    return !s.고정 && (s.난이도 || 1) === 1 ? QuoteShapes.기본모양(분류, 종류이름) : '';
  }

  return { 기본모양, 길이목록, 수량목록, 옵션, m단위, 뿌리, 핀넣기, 핀빼기, 다음번호 };
});
