// 시공 범위 (포함/제외) · 상가 구역 (2026-12-15 사장님). DOM/네트워크 없음.
// node 테스트: test/quote_scope.test.js
//
// 상가 견적에서 '창틀만 하고 창문은 안 함', '문틀만 하고 문짝은 안 함', '유리 테두리 실리콘은 그대로'
// 를 어정쩡하게 두면 나중에 꼭 다툼이 생겨 사장님이 손해를 본다. 품목마다 부위를 ✅ 함 / ❌ 안 함 으로
// 찍어 견적서에 크게 내보내고, 견적서 맨 아래에 '포함 안 된 것' 을 모아 업체가 확인 체크를 해야
// 시공 요청이 되게 한다.
//
// 상가 구역: 현장사진 앱에서 사장님이 만든 구역(1층 입구, 2층 클린룸 …)을 그 이름 그대로 견적서 구역으로 쓴다.
// 견적서 마스터(주택 기준) 품목을 이름마다 하나씩 모아 상가 구역마다 붙인다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./quote_shapes.js'));
  else root.QuoteScope = factory(root.QuoteShapes);
})(typeof self !== 'undefined' ? self : this, function (QS) {
  'use strict';

  /* ---------- 시공 범위 ---------- */
  // 분류마다 짚을 부위 (QuoteShapes.분류). 몰딩·벽·기타는 부위 대신 '그 밖에 안 하는 것' 글로 적는다
  const 부위표 = {
    문: ['문틀', '문짝', '문틀 안쪽면'],
    샤시: ['창틀', '창문(창짝)', '유리'],
    가구: ['몸통 바깥면', '문짝', '안쪽(내부)'],
    싱크대: ['문짝', '몸통 바깥면', '안쪽(내부)'],
    화장대: ['몸통 바깥면', '문짝', '안쪽(내부)'],
  };
  const 실리콘들 = ['그대로 둠', '떼고 새로 쏨', '유리 없음'];

  function 분류(품목명) { return QS.분류(품목명); }
  function 부위들(품목명) { return (부위표[분류(품목명)] || []).slice(); }
  // 유리 테두리 실리콘을 정해야 하는 품목 — 창(샤시)
  function 실리콘필요(품목명) { return 분류(품목명) === '샤시'; }

  // 누를 때마다 (안 정함) → 함 → 안 함 → (안 정함)
  function 다음상태(지금) { return 지금 === '함' ? '안함' : 지금 === '안함' ? '' : '함'; }

  /* state.선택[id].범위 = { 부위: { 문틀: '함', 문짝: '안함' }, 실리콘: '그대로 둠', 기타: '손잡이 주변' }
     → 견적서 줄에 싣는 모양 { 함: [...], 안함: [...], 실리콘, 기타 } (아무것도 없으면 null) */
  function 줄범위(범위, 품목명) {
    if (!범위) return null;
    const 순서 = 부위들(품목명);
    const 부위 = 범위.부위 || {};
    const 키들 = Object.keys(부위).sort((a, b) => (순서.indexOf(a) + 1 || 99) - (순서.indexOf(b) + 1 || 99));
    const 함 = 키들.filter((k) => 부위[k] === '함');
    const 안함 = 키들.filter((k) => 부위[k] === '안함');
    const 실리콘 = 실리콘필요(품목명) && 실리콘들.indexOf(범위.실리콘) >= 0 ? 범위.실리콘 : '';
    const 기타 = String(범위.기타 || '').trim();
    if (!함.length && !안함.length && !실리콘 && !기타) return null;
    const out = { 함: 함, 안함: 안함 };
    if (실리콘) out.실리콘 = 실리콘;
    if (기타) out.기타 = 기타;
    return out;
  }

  // 견적서에 쓰는 실리콘 글
  function 실리콘글(값) {
    if (값 === '그대로 둠') return '유리 테두리 실리콘: 기존 것 그대로 둡니다 (떼고 새로 쏘지 않음)';
    if (값 === '떼고 새로 쏨') return '유리 테두리 실리콘: 기존 것 떼고 새로 시공합니다';
    if (값 === '유리 없음') return '유리 테두리 실리콘: 유리 없음';
    return '';
  }

  /* 견적서 맨 아래 '⚠️ 이 견적에 포함 안 된 것' — 줄마다 안 하는 부위·실리콘 그대로·기타 글.
     lines = 견적서 라인들 [{ 구역, 품목명, 시공범위 }] */
  function 안하는것모음(lines) {
    const out = [];
    (lines || []).forEach((l, i) => {
      const r = l && l.시공범위;
      if (!r) return;
      const 것들 = (r.안함 || []).slice();
      if (r.실리콘 === '그대로 둠') 것들.push('유리 테두리 실리콘 교체');
      if (r.기타) 것들.push(r.기타);
      if (!것들.length) return;
      out.push({ i: i, 구역: l.구역 || '', 품목명: String(l.품목명 || '').split(' (')[0], 것들: 것들, 함: (r.함 || []).slice() });
    });
    return out;
  }

  /* 발행 전에 막을 것: 상가 견적에서 창 품목인데 실리콘을 안 정했다 → ['1층 입구 샤시1', …] */
  function 실리콘빠짐(lines) {
    return (lines || []).filter((l) => l && l.체크_ID && 실리콘필요(String(l.품목명 || '').split(' (')[0]) &&
      !(l.시공범위 && l.시공범위.실리콘)).map((l) => (l.구역 ? l.구역 + ' ' : '') + String(l.품목명 || '').split(' (')[0]);
  }

  /* ---------- 상가 구역 ---------- */
  // 집에만 있는 이름(베란다·복도 …)은 빼고, 같은 이름은 하나만. 평형별 묶음(30평 몰딩 등)은 상가에 안 맞아 빼고 실측만 둔다
  const 상가빼기 = /베란다|복도|통로문|침대|화장실 가벽|화장실 샤시|신발장[12]$/;
  const 분류순서 = ['문', '샤시', '몰딩', '벽', '가구', '싱크대', '화장대', '기타'];

  function 상가품목(zones) {
    const 본 = {};
    const out = [];
    (zones || []).forEach((z) => {
      if (z.상가) return;
      (z.items || []).forEach((it) => {
        const 이름 = it.표시_품목명;
        if (!이름 || 본[이름] || it.적용평형 !== '공통' || it.파생 || it.도면추가 || 상가빼기.test(이름)) return;
        본[이름] = 1;
        out.push(it);
      });
    });
    const 순 = (it) => { const k = 분류순서.indexOf(분류(it.표시_품목명) || '기타'); return k < 0 ? 99 : k; };
    return out.map((it, i) => ({ it: it, i: i })).sort((a, b) => 순(a.it) - 순(b.it) || a.i - b.i).map((x) => x.it);
  }

  // 상가 구역 품목의 체크_ID — 구역 이름 + 원래 체크_ID (구역 순서가 바뀌어도 그대로)
  function 상가ID(구역, 원ID) { return 'zS_' + String(구역).replace(/[\\/?#%&]/g, ' ').trim() + '_' + 원ID; }

  /* MASTER.zones 에 상가 구역을 붙인다. 지난번에 붙인 상가 구역은 먼저 뗀다 (여러 번 불러도 같음) */
  function 상가구역붙이기(zones, 상가구역들) {
    if (!zones) return;
    for (let k = zones.length - 1; k >= 0; k--) if (zones[k].상가) zones.splice(k, 1);
    const 이름들 = [];
    (상가구역들 || []).forEach((n) => { n = String(n || '').trim(); if (n && 이름들.indexOf(n) < 0) 이름들.push(n); });
    if (!이름들.length) return;
    const 품목 = 상가품목(zones);
    이름들.forEach((이름) => {
      zones.push({
        구역: 이름,
        상가: true,
        items: 품목.map((it, i) => Object.assign({}, it, { 체크_ID: 상가ID(이름, it.체크_ID), 품목_순서: i + 1, 상가원ID: it.체크_ID })),
      });
    });
  }

  /* 현장사진 앱 방문 → 상가 구역 목록: 사진이 있는 구역 + 고른 구역, 구역설정 순서대로 (미정 빼고) */
  function 방문상가구역(방문, 사진구역들, 미정) {
    const out = [];
    const 넣기 = (z) => { z = String(z || '').trim(); if (z && z !== 미정 && out.indexOf(z) < 0) out.push(z); };
    const 사진 = new Set((사진구역들 || []).filter(Boolean));
    ((방문 && 방문.구역설정) || []).forEach((z) => { if (사진.has(z)) 넣기(z); });
    (사진구역들 || []).forEach(넣기);
    return out;
  }

  return {
    부위표, 실리콘들, 분류, 부위들, 실리콘필요, 다음상태, 줄범위, 실리콘글, 안하는것모음, 실리콘빠짐,
    상가품목, 상가ID, 상가구역붙이기, 방문상가구역, 분류순서,
  };
});
