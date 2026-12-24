/* 방문견적 '가 · 정리' 화면 (2026-12-24 사장님이 시안 셋 중에 고름).
   머리줄은 한 줄(현장명 · 저장 · ⋮), 나머지 칸은 창 세 개로:
     #infoSheet 현장 정보 / #moreSheet 견적 시작하기·저장함·새 견적·난이도 설정 / #finSheet 자재비·부가·조정·내 메모
   칸과 버튼의 id 는 그대로라 quote_pro.js 쪽 동작은 바뀌지 않는다. quote_pro.js 뒤에 부른다. */
(function () {
  const 창들 = ['info', 'more', 'fin'];
  const 열린것 = () => 창들.find((n) => !$('#' + n + 'Sheet').hidden);
  let 부른버튼 = null;

  function 닫기() {
    창들.forEach((n) => { $('#' + n + 'Sheet').hidden = true; $('#' + n + 'Back').hidden = true; });
    if (부른버튼) { 부른버튼.setAttribute('aria-expanded', 'false'); 부른버튼.focus({ preventScroll: true }); 부른버튼 = null; }
  }
  function 열기(이름, 버튼) {
    const 같은것 = 열린것() === 이름;
    닫기();
    if (같은것) return;
    부른버튼 = 버튼;
    버튼.setAttribute('aria-expanded', 'true');
    $('#' + 이름 + 'Back').hidden = false;
    $('#' + 이름 + 'Sheet').hidden = false;
    $('#' + 이름 + 'Sheet').scrollTop = 0;
  }
  $('#headSite').addEventListener('click', (e) => {
    열기('info', e.currentTarget);
    if (열린것() === 'info' && !$('#siteName').value.trim()) $('#siteName').focus();
  });
  $('#moreBtn').addEventListener('click', (e) => 열기('more', e.currentTarget));
  $('#finBtn').addEventListener('click', (e) => 열기('fin', e.currentTarget));
  창들.forEach((n) => {
    $('#' + n + 'Back').addEventListener('click', 닫기);
    $('#' + n + 'Sheet').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', 닫기));
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && 열린것()) 닫기(); });
  // 다른 창을 여는 버튼이면 이 창은 먼저 닫는다 (누르는 순간이라 그 버튼의 원래 동작은 그대로 이어진다)
  ['#boxBtn', '#resetBtn', '#vendorBtn', '#publishBtn'].forEach((id) => $(id).addEventListener('click', 닫기, true));

  // ⋮ 의 [요청 붙여넣기]·[사진으로 견적]·[도면 견적]·[난이도 설정] 은 원래 버튼(#draftBar 안, 화면에는 숨김)을 누른다
  $('#moreSheet').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    닫기();
    const 원래 = document.getElementById(b.dataset.go);
    if (!원래) return;
    if (b.dataset.go === 'draftToggle') {
      window.scrollTo({ top: 0 });
      if (!$('#draftBody').hidden) { $('#draftText').focus(); return; }
    }
    원래.click();
  });
  // 붙여넣기 칸은 펼쳤을 때만 보이므로 닫는 버튼이 따로 있어야 한다
  const 접기 = document.createElement('button');
  접기.type = 'button';
  접기.id = 'draftClose';
  접기.textContent = '닫기';
  접기.addEventListener('click', () => $('#draftToggle').click());
  $('#draftBody').appendChild(접기);

  const 부호 = (n) => (n > 0 ? '+' : '') + n;
  function 머리() {
    const 이름 = $('#siteName').value.trim();
    $('#headName').textContent = 이름 || '현장 이름 넣기';
    $('#headSite').classList.toggle('empty', !이름);
    const 업체 = state.업체 && state.업체.이름;
    const 평형 = $('#sizeSelect').value;
    $('#headSub').textContent = [업체 || '업체 선택 안 함', 평형 === '확인안됨' ? '' : 평형, '방 ' + $('#roomSelect').value + '개'].filter(Boolean).join(' · ');

    // 금액 아래 줄: 손댄 것이 있으면 그것을, 없으면 무엇을 여는 버튼인지
    const 부가수 = (state.부가 || []).length;
    const 조정 = (state.조정 || []).filter(Boolean);
    const 퍼센트 = Math.round(조정.reduce((a, x) => a + (x.금액 == null ? x.비율 || 0 : 0), 0) * 1000) / 10;
    const 손댄 = [
      $('#filmNote').textContent ? '자재비 바꿈' : '',
      부가수 ? '부가 ' + 부가수 : '',
      조정.length ? (퍼센트 ? '조정 ' + 부호(퍼센트) + '%' : '조정 있음') : '',
      (state.내부메모 || '').trim() ? '내 메모' : '',
    ].filter(Boolean);
    $('#finSub').textContent = 손댄.length ? 손댄.join(' · ') : '자재비 · 부가 · 조정';
    $('#finSub').classList.toggle('on', 손댄.length > 0);
  }

  /* 품목 줄 접기: 펼친 줄은 다시 그려도 펼쳐져 있게 기억한다 */
  const 펼친 = new Set();
  function 줄(row) {
    const body = row.body, id = row.item.체크_ID, s = state.선택[id];
    if (!body.classList.contains('fold')) return;
    if (!s) { 펼친.delete(id); return; }
    let b = body.querySelector(':scope > .fold-btn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'fold-btn';
      b.addEventListener('click', () => { if (펼친.has(id)) 펼친.delete(id); else 펼친.add(id); 줄(row); });
      const 수량 = body.querySelector(':scope > .qty, :scope > .fixed-qty');
      body.prepend(...[row.kind, row.half && row.half.parentNode, 수량, b].filter(Boolean));
    }
    const 폄 = 펼친.has(id);
    body.classList.toggle('open', 폄);
    b.setAttribute('aria-expanded', String(폄));
    const 난이도 = s.난이도 || 1;
    const 글 = [
      s.모양 ? QuoteShapes.지금이름(QuoteShapes.분류(row.item.표시_품목명), s.모양) + (난이도 !== 1 ? ' ×' + 난이도 : '') : (난이도 !== 1 ? '난이도 ' + 난이도 : ''),
      state.설명 && state.설명[id] ? '설명 고침' : '',
      row.scope && row.scope.querySelector('.sc-part.no') ? '안 하는 것' : '',
    ].filter(Boolean).join(' · ');
    b.textContent = 폄 ? '접기' : (글 || '모양 · 사진 · 설명');
  }

  window.QuoteSimple = { 머리: 머리, 줄: 줄 };
  머리();
  ROWS.forEach(줄);

  // 끌어 옮긴 앱 바로가기 단추가 [견적서 발행] 을 가리면 그 위로 올린다 (이 화면에서만, 저장된 자리는 그대로)
  window.addEventListener('load', () => {
    const b = document.querySelector('.aswBtn');
    if (!b) return;
    const 바 = $('#totalBar').getBoundingClientRect(), r = b.getBoundingClientRect();
    if (r.bottom > 바.top) b.style.top = (바.top - r.height / 2 - 8) + 'px';
  });
})();
