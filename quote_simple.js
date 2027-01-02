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
    이름맞춤();   // 이름 칸에 커서는 넣지 않는다 - 키보드가 올라와 아래 단추를 가린다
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
    원래.click();
  });

  // 저절로 들어간 현장명은 길어서 끝의 시각이 잘린다 — 칸에 다 보이게 글자를 줄인다 (13px 까지)
  function 이름맞춤() {
    const 칸 = $('#siteName');
    칸.style.fontSize = '';
    for (let px = 15.5; px >= 13 && 칸.scrollWidth > 칸.clientWidth; px -= 0.5) 칸.style.fontSize = px + 'px';
  }

  // 현장 정보 창의 문의 출처·평형 단추
  const 단추들 = (이름) => document.querySelectorAll('#infoSheet input[name="' + 이름 + '"]');
  단추들('askFrom').forEach((b) => b.addEventListener('change', () => { state.문의출처 = b.value; persist(); }));
  단추들('sizePick').forEach((b) => b.addEventListener('change', () => {
    $('#sizeSelect').value = b.value;
    $('#sizeSelect').dispatchEvent(new Event('change'));
  }));

  const 부호 = (n) => (n > 0 ? '+' : '') + n;
  function 머리() {
    const 이름 = $('#siteName').value.trim();
    $('#siteClear').hidden = !이름;
    $('#geoBtn').hidden = !!이름;
    $('#siteUndo').hidden = !SiteName.되살릴이름(Object.assign({}, state, { 현장명: 이름 }));
    if (열린것() === 'info') 이름맞춤();
    $('#headName').textContent = 이름 || '현장 이름 넣기';
    $('#headSite').classList.toggle('empty', !이름);
    const 업체 = state.업체 && state.업체.이름;
    const 평형 = $('#sizeSelect').value;
    단추들('askFrom').forEach((b) => { b.checked = b.value === state.문의출처; });
    단추들('sizePick').forEach((b) => { b.checked = b.value === 평형; });
    $('#headSub').textContent = [업체 || '업체 선택 안 함', 평형 === '확인안됨' ? '' : 평형, state.문의출처, state.방수고름 ? '방 ' + state.방수 + '개' : ''].filter(Boolean).join(' · ');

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

  /* 품목 세부설정 '가 · 표' (2026-12-25 사장님이 디자인 셋 중에 고름): 왼쪽 이름, 오른쪽 같은 모양 버튼 한 줄씩.
     원래 칸(종류 select·반창 체크·난이도 select)은 숨겨 두고 버튼이 그 값을 바꾼 뒤 change 를 보낸다 — 계산·저장은 quote_pro.js 그대로.
     처음엔 종류·높이·길이만, 나머지는 맨 아래 줄을 눌러 편다. 펼친 줄은 다시 그려도 펼쳐져 있게 기억한다 */
  const 펼친 = new Set();
  const 접힌 = new Set();   // 몰딩·걸레받이는 평형·구역이 처음부터 펴져 있어서, [접기] 를 누른 줄만 기억한다 (2027-01-02 사장님)
  const 요소 = (태그, 반, 글) => { const e = document.createElement(태그); if (태그 === 'button') e.type = 'button'; if (반) e.className = 반; if (글 != null) e.textContent = 글; return e; };
  const 바꿈 = (el) => el.dispatchEvent(new Event('change'));
  // '샤시(단창)' → '단창', '시스템샤시' → '시스템'
  const 짧은 = (t) => t.replace(/^샤시\((.+)\)$/, '$1').replace(/^시스템샤시$/, '시스템');

  function 표만들기(row) {
    const body = row.body, 표 = { 새로: [] };
    const 줄놓기 = (이름, 칸, 더) => {
      const r = 요소('div', 'tr' + (더 ? ' more' : ''));
      r.append(요소('em', '', 이름), 칸);
      body.append(r);
      return r;
    };
    const 버튼들 = (목록, 켜짐, 누름) => {
      const seg = 요소('div', 'tseg');
      목록.forEach(([값, 글]) => { const b = 요소('button', '', 글); b.addEventListener('click', () => 누름(값)); seg.append(b); });
      표.새로.push(() => [...seg.children].forEach((b, i) => { const on = 켜짐(목록[i][0]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }));
      return seg;
    };

    if (row.kind) {
      const 옵션 = [...row.kind.options], 옵 = 옵션.map((o) => [o.value, 짧은(o.textContent)]);
      if (옵션.filter((o) => !o.dataset.old).length <= 4) {
        row.kind.hidden = true;
        const 칸 = 버튼들(옵, (v) => row.kind.value === v, (v) => { row.kind.value = v; 바꿈(row.kind); });
        줄놓기('종류', 칸);
        표.새로.push(() => 옵션.forEach((o, i) => { if (o.dataset.old) 칸.children[i].style.display = o.selected ? '' : 'none'; }));   // 없앤 종류
      } else 줄놓기('종류', row.kind);
    }
    if (row.half) {
      row.half.parentNode.hidden = true;
      줄놓기('높이', 버튼들([[false, '온창'], [true, '반창 (60%)']], (v) => row.half.checked === v, (v) => { if (row.half.checked !== v) { row.half.checked = v; 바꿈(row.half); } }));
    }
    if (row.both) {   // 현관문·방화문·실외기실문: 단가표 금액이 안쪽면 기준, 양쪽면은 +50% (2027-01-02 사장님)
      row.both.parentNode.hidden = true;
      줄놓기('시공면', 버튼들([[false, '안쪽면'], [true, '양쪽면 (+50%)']], (v) => row.both.checked === v, (v) => { if (row.both.checked !== v) { row.both.checked = v; 바꿈(row.both); } }));
    }
    if (row.몰딩) body.append(row.몰딩);   // 몰딩·걸레받이: 평형 + 구역 체크 (quote_pro.js 몰딩칸만들기)
    const 수량 = body.querySelector(':scope > .qty, :scope > .fixed-qty');
    줄놓기(row.item.단위 === 'm' ? '길이' : '수량', 수량);

    if (row.shape) {
      const 칸 = 요소('div', 'tpic');
      칸.append(...[row.shapePic, row.shape, row.door3d].filter(Boolean));
      if (row.door3d) row.door3d.textContent = '3D';
      줄놓기('모양', 칸, true);
    }
    // 난이도: 목록에 있는 값을 한 칸씩 (모양 배율처럼 목록 밖 값이 들어 있어도 그 다음 값으로)
    const 난 = 요소('div', 'tst'), 빼 = 요소('button', '', '−'), 값 = 요소('span'), 더 = 요소('button', '', '+');
    빼.setAttribute('aria-label', '난이도 내리기'); 더.setAttribute('aria-label', '난이도 올리기');
    const 지금 = () => parseFloat(row.diff.value) || 1;
    const 다음 = (쪽) => [...row.diff.options].map((o) => parseFloat(o.value)).filter((v) => (쪽 > 0 ? v > 지금() : v < 지금())).sort((a, b) => 쪽 * (a - b))[0];
    [[빼, -1], [더, 1]].forEach(([b, 쪽]) => b.addEventListener('click', () => { const v = 다음(쪽); if (v == null) return; row.diff.value = String(v); 바꿈(row.diff); 줄(row); }));
    난.append(빼, 값, 더);
    row.diff.hidden = true;
    줄놓기('난이도', 난, true);
    표.새로.push(() => { 값.textContent = Number.isInteger(지금()) ? 지금().toFixed(1) : String(지금()); 빼.disabled = 다음(-1) == null; 더.disabled = 다음(1) == null; });

    row.scope.classList.add('more');
    body.append(row.scope);
    const 끝 = 요소('div', 'tend');
    표.접기 = 요소('button', 'fold-btn');
    표.접기.addEventListener('click', () => { const id = row.item.체크_ID; if (접힌.has(id)) 접힌.delete(id); else if (펼친.has(id)) 펼친.delete(id); else 펼친.add(id); 줄(row); });
    끝.append(row.descBtn, body.querySelector(':scope > .photo-btn'), 표.접기);
    if (row.몰딩) {
      표.몰딩접기 = 요소('button', 'fold-btn mz-fold', '접기');
      표.몰딩접기.addEventListener('click', () => {
        const id = row.item.체크_ID;
        펼친.delete(id); 접힌.add(id); 줄(row);
        // 긴 칸이 줄어들어 품목 이름이 위로 숨었으면 다시 보이게
        const 위 = row.box.getBoundingClientRect().top, 바닥 = Math.max(0, ...[...document.querySelectorAll('header, .ztabs')].map((e) => e.getBoundingClientRect().bottom));
        if (위 < 바닥) window.scrollBy(0, 위 - 바닥 - 8);
      });
      끝.append(표.몰딩접기);
    }
    body.append(끝);
    return 표;
  }

  function 줄(row) {
    const body = row.body, id = row.item.체크_ID, s = state.선택[id];
    if (!body.classList.contains('fold')) return;
    if (!s) { 펼친.delete(id); 접힌.delete(id); return; }
    if (!row.표) row.표 = 표만들기(row);
    row.표.새로.forEach((f) => f());
    const 접음 = 접힌.has(id) && !(s.구역들 && !s.구역들.length), 폄 = !접음 && 펼친.has(id);
    body.classList.toggle('shut', 접음);
    body.classList.toggle('open', 폄);
    row.표.접기.setAttribute('aria-expanded', String(폄));
    const 난이도 = s.난이도 || 1, 범위 = s.범위 || {}, 안함 = Object.keys(범위.부위 || {}).filter((p) => 범위.부위[p] === '안함');
    const 글 = [
      s.모양 ? QuoteShapes.지금이름(QuoteShapes.분류(row.item.표시_품목명), s.모양) + (난이도 !== 1 ? ' ×' + 난이도 : '') : (난이도 !== 1 ? '난이도 ' + 난이도 : ''),
      안함.length ? 안함.join('·') + ' 안 함' : (범위.기타 ? '안 하는 것 적음' : ''),
      state.설명 && state.설명[id] ? '설명 고침' : '',
    ].filter(Boolean).join(' · ');
    if (접음) {
      const 구역 = s.구역들 ? s.구역들.map(표시구역명).join('·') : '전체';
      row.표.접기.textContent = [구역, s.수량 + 'm', 글, '펼치기'].filter(Boolean).join(' · ');
      return;
    }
    row.표.접기.textContent = 폄 ? '접기' : (글 || '모양 · 시공 범위 · 사진');
  }

  // '고른 품목' 카드를 펼치면 세부설정도 다 펼친 채로 (quote_pick_view.js)
  function 펴기(id) { 접힌.delete(id); 펼친.add(id); const row = ROWS.get(id); if (row) 줄(row); }

  window.QuoteSimple = { 머리: 머리, 줄: 줄, 펴기: 펴기 };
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
