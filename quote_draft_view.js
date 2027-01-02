/* 받은 견적 요청 글 읽기 (2026-10-29 업무자동화 1단계, 2027-01-02 화면은 '고른 품목' 으로 옮김).
   카톡·문자·통화로 받은 글을 n8n 견적초안_읽기(1분견적 프롬프트 복사, 사장님 열쇠)가 품목으로 읽고,
   quote_pick.js 글담기 가 견적에 담는다. 금액은 방문견적이 평소대로 계산한다.
   받은 글과 공통 정보(사는 집인지·위치·다른 공정·날짜·필름)는 state.요청초안 에 남는다 → 자동저장·저장함·서버 백업을 그대로 탄다.
   금액을 정할 수 없는 품목은 state.확인품목 에 남아 노란 카드로 묻는다.
   화면(글 칸·버튼)은 quote_pick_view.js. quote_pro.js 전역(MASTER, state, CONFIG)은 부를 때 쓴다. */
(function () {
  const 시간초과 = 100000;   // n8n Gemini 노드가 90초까지 기다린다

  const 오늘 = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  // 공통 정보는 새로 읽은 값이 있을 때만 덮는다 - 답장을 두 번째로 붙여넣으면 앞에서 알아낸 게 지워지면 안 된다
  function 공통합치기(앞, 새) {
    const out = Object.assign({}, 앞 || {});
    Object.keys(새 || {}).forEach((k) => { if (String(새[k] || '').trim()) out[k] = 새[k]; });
    return out;
  }

  /* 글을 읽어 state 에 담는다. 화면은 부른 쪽이 다시 그린다.
     돌려주는 것: { 오류: '글' } 또는 { 담음, 확인, 보통길이, 평형샤시, 건너뜀 } */
  async function 읽기(글) {
    if (!MASTER || !MASTER.zones) return { 오류: '품목을 아직 못 받았어요. 잠시 뒤 다시 눌러 주세요.' };
    const 현장 = state.현장ID, 출처 = state.문의출처 || '카톡', 보낸이 = state.업체 || (state.요청 && state.요청.거래처ID) ? '업체' : '고객';
    const ac = new AbortController();
    const 타이머 = setTimeout(() => ac.abort(), 시간초과);
    let j = null;
    try {
      const res = await fetch(CONFIG.draftReadUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 출처, 보낸이, 글, 오늘: 오늘() }),
        signal: ac.signal,
      });
      if (res.status === 401 || res.status === 403) throw new Error('열쇠');
      j = await res.json();
      if (!j || !j.ok) throw new Error('빈답');
    } catch (e) {
      return { 오류: e.message === '열쇠' ? '사장님 열쇠가 없는 기기라 글을 읽을 수 없어요.' : '글을 못 읽었어요. 다시 눌러 주세요.' };
    } finally {
      clearTimeout(타이머);
    }
    // 읽는 사이에 새 견적을 시작했거나 다른 견적을 불러왔으면 거기에 섞지 않는다
    if (state.현장ID !== 현장) return { 오류: '읽는 동안 다른 견적으로 바뀌어서 넣지 않았어요.' };
    if (!(j.items || []).length) return { 오류: '품목을 못 찾았어요. 아래 직접 고르기로 넣어 주세요.' };

    const r = QuotePick.글담기(MASTER.zones, state, j.items, j.공통, 글, 보이는가);
    state.확인품목 = (state.확인품목 || []).concat(r.확인);

    const 앞 = state.요청초안 || { 붙여넣기: [], 공통: {} };
    state.요청초안 = {
      붙여넣기: (앞.붙여넣기 || []).concat([{ 출처, 보낸이, 글, 일시: new Date().toISOString() }]),
      공통: 공통합치기(앞.공통, j.공통),
      // 제목에 쓸 요약 '30평 아파트 샤시' (2026-11-02). 이번에 없으면 앞의 것
      요약: RequestDraft.요청요약(r) || 앞.요약 || '',
      보통길이: (앞.보통길이 || []).concat(r.보통길이),
    };
    // 현장관리 앱의 견적요청 내역이 받은 글을 보여 준다
    if (state.요청) state.요청.원문 = [state.요청.원문, 글].filter(Boolean).join('\n');

    // 견적서 제목(현장명)이 비어 있으면 '위치 가견적 10월29일 오후8시(거래처)' 로 채운다 (사장님 2026-10-29)
    const 제목 = 요청제목만들기();
    if (제목 && !$('#siteName').value.trim()) $('#siteName').value = 제목;
    return r;
  }

  window.QuoteDraft = { 읽기 };
})();
