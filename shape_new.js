/* ＋ 새 모양 추가 (2026-12-23 사장님: 현장마다 새 모양이 나오니 사진을 넣으면 맞는 그림이 만들어지게).
   ① 품목·묶음 → ② 사진 → n8n shape-draw(AI)가 그림 설계(칸·살 수)를 돌려줌
   → ③ 버튼으로 고치기 → ④ 이름·배율·품목설명에 붙는 글 → shape-save (Airtable 모양목록).
   견적 고르기 창(quote_shape_pick.js)은 shape-list 로 받아 기본 모양 뒤에 붙인다. 그림은 quote_shape_design.js. */
(function () {
  const Q = window.QuoteShapes, D = window.ShapeDesign;
  const W = 'https://primary-production-a6fa.up.railway.app/webhook/';
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const 묶음표 = { 문: ['유리 없는 문', '작은 유리 있는 문', '유리가 넓거나 많은 문'], 샤시: ['일반 샤시', '시스템 샤시', '상가 샤시'], 가구: [], 손잡이: [] };
  const 빈설계 = {
    손잡이: () => D.손잡이설계정리({}),
    문: () => ({ 칸들: [{ 높이: 1, 종류: '민자', 가로살: 0, 세로살: 0 }], 손잡이: true }),
    가구: () => ({ 칸들: [{ 높이: 1, 종류: '민자', 가로살: 0, 세로살: 0 }], 손잡이: false }),
    샤시: () => ({ 틀: '일반', 줄들: [{ 높이: 1, 칸들: [{ 너비: 1, 종류: '미닫이' }, { 너비: 1, 종류: '미닫이' }] }] }),
  };

  // ① 에서 고르는 품목 (12/23 사장님: 모든 품목). 가구 문짝은 여러 품목을 같이 골라 한 번에 넣고, 고른 품목에만 나온다.
  // 몰딩·벽·기타(Q.글분류)는 견적에서도 글로 고르는 품목이라 그림 없이 이름·배율만
  const 하나품목 = [['문', '문'], ['샤시', '샤시'], ['몰딩 · 걸레받이', '몰딩'], ['벽 · 아트월', '벽'], ['그 밖의 품목', '기타']];
  const 같은개념 = ['신발장', '수납장', '붙박이장'];
  const 글로 = () => Q.글분류.includes(st.분류);
  function 처음품목들(글) {
    const t = Q.품목종류(글);
    return !t || 같은개념.includes(t) ? 같은개념.slice() : [t];
  }

  const qs = new URLSearchParams(location.search);
  const st = { 분류: qs.get('kind') === '가구' || 하나품목.some((x) => x[1] === qs.get('kind')) ? qs.get('kind') : '문', 묶음: '', 사진: null, 설계: null, 배율: 1.0, AI: false };
  st.품목들 = 처음품목들(qs.get('item'));
  st.묶음 = (묶음표[st.분류] || [])[0] || '';
  const 칩 = (k, 글) => '<button type="button" data-k="' + k + '" data-item="' + 글 + '">' + 글 + '</button>';
  $('furnChips').innerHTML = Q.가구품목.map((x) => 칩('가구', x)).join('');
  $('kindChips').innerHTML = 하나품목.map((x) => 칩(x[1], x[0])).join('');

  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
  }

  /* ① 품목·묶음 */
  function 칩그리기() {
    document.querySelectorAll('#kindChips button, #furnChips button').forEach((b) => {
      const on = b.dataset.k === st.분류 && (st.분류 !== '가구' || st.품목들.includes(b.dataset.item));
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    const g = 묶음표[st.분류] || [];
    const 말 = st.분류 === '가구' ? st.품목들.join(', ') + '에 나와요.'
      : 글로() ? '이 품목은 그림 없이 이름과 배율로 골라요. 사진은 필요 없어요.' : '';
    $('kindMsg').textContent = 말; $('kindMsg').hidden = !말;
    $('drawCard').hidden = $('quickChips').hidden = 글로();
    $('infoNo').textContent = 글로() ? '2' : '4';
    $('groupBox').hidden = !g.length;
    $('workBox').hidden = st.분류 === '손잡이';   // 손잡이는 품목설명에 글을 붙이지 않는다
    $('rateLab').textContent = st.분류 === '손잡이' ? '문짝 배율에 곱하기' : 글로() ? '\'' + Q.모양표[st.분류][0].이름 + '\'보다 시공 시간' : '민자보다 시공 시간';
    $('groupChips').innerHTML = g.map((x) => '<button type="button" data-g="' + esc(x) + '"' + (x === st.묶음 ? ' class="on"' : '') + '>' + esc(x) + '</button>').join('');
  }
  function 품목누름(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k === st.분류) {
      if (st.분류 !== '가구') return;
      // 가구는 누를 때마다 켜고 끈다. 그리던 그림은 그대로 둔다
      const 켠 = Q.가구품목.filter((x) => (x === b.dataset.item) !== st.품목들.includes(x));
      if (!켠.length) return toast('품목을 하나는 골라 주세요');
      st.품목들 = 켠; 칩그리기(); return;
    }
    if (b.dataset.k === '가구') st.품목들 = [b.dataset.item];
    st.분류 = b.dataset.k; st.묶음 = (묶음표[st.분류] || [])[0] || '';
    st.설계 = null; st.AI = false;
    칩그리기(); 그림(); 고치기그리기();
  }
  $('kindChips').addEventListener('click', 품목누름);
  $('furnChips').addEventListener('click', 품목누름);
  $('groupChips').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    st.묶음 = b.dataset.g; 칩그리기();
  });

  /* ② 사진: 긴 쪽 1024 로 줄여 JPEG (AI 에 보내는 크기·요금 줄임) */
  $('photoInput').addEventListener('change', () => {
    const f = $('photoInput').files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', 0.82);
      URL.revokeObjectURL(img.src);
      st.사진 = url.split(',')[1];
      $('photoBox').innerHTML = '<img alt="현장 사진" src="' + url + '">';
      $('drawBtn').disabled = false;
    };
    img.onerror = () => toast('사진을 못 읽었어요');
    img.src = URL.createObjectURL(f);
  });

  $('drawBtn').addEventListener('click', async () => {
    if (!st.사진) return;
    const btn = $('drawBtn');
    btn.disabled = true; btn.textContent = '🤖 그리는 중… (10~30초)';
    $('drawMsg').textContent = 'AI가 사진을 보고 칸·살 수를 세고 있어요.';
    try {
      const r = await fetch(W + 'shape-draw', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 분류: st.분류, 사진: { mime: 'image/jpeg', data: st.사진 } }) });
      if (r.status === 401 || r.status === 403) throw new Error('사장님 열쇠가 있는 폰에서만 돼요');
      const j = await r.json().catch(() => null);
      if (!j || !j.ok) throw new Error((j && j.error) || '그림을 못 만들었어요');
      st.설계 = D.정리(st.분류, j.설계); st.AI = true;
      if (j.이름 && !$('nameInput').value) $('nameInput').value = j.이름;
      if (j.설명 && !$('descInput').value) $('descInput').value = j.설명;
      if (j.묶음 && 묶음표[st.분류].includes(j.묶음)) st.묶음 = j.묶음;
      if (j.배율) st.배율 = Math.max(1, Math.min(2, Number(j.배율) || 1));
      if (Array.isArray(j.작업설명) && j.작업설명.length && !$('workInput').value.trim()) $('workInput').value = j.작업설명.join('\n');
      $('drawMsg').textContent = '그림이 사진과 다르면 아래 ③에서 고쳐요.';
      칩그리기(); 그림(); 고치기그리기(); 배율그리기();
    } catch (e) {
      $('drawMsg').textContent = (e && e.message) || '그림을 못 만들었어요. [직접 그리기]로 만들 수 있어요.';
    } finally {
      btn.disabled = false; btn.textContent = '🤖 AI로 그림 다시 만들기';
    }
  });
  $('blankBtn').addEventListener('click', () => {
    st.설계 = 빈설계[st.분류](); st.AI = false;
    그림(); 고치기그리기();
  });

  const 손잡이그림 = (설, w, h) => '<svg width="' + w + '" height="' + h + '" viewBox="0 0 60 90">' + D.가구짝({}) + D.손잡이짝(설) + '</svg>';
  function 그림() {
    if (글로()) {
      st.설계 = { 품목: st.분류 };
      $('editCard').hidden = true; $('infoCard').hidden = $('saveBtn').hidden = false;
      return;
    }
    $('aiTag').hidden = !st.설계 || !st.AI;
    if (!st.설계) { $('art').innerHTML = '<span style="color:#9ca3af">그림</span>'; $('editCard').hidden = $('infoCard').hidden = $('saveBtn').hidden = true; return; }
    $('art').innerHTML = st.분류 === '샤시' ? D.샤시그림(st.설계, { w: 200, h: 143 })
      : st.분류 === '손잡이' ? 손잡이그림(st.설계, 150, 225)
      : st.분류 === '가구' ? '<svg width="150" height="225" viewBox="0 0 60 90">' + D.가구짝(st.설계) + '</svg>'
        : D.문그림(st.설계, { w: 130, h: 236 });
    $('editCard').hidden = $('infoCard').hidden = $('saveBtn').hidden = false;
  }

  /* ③ 그림 고치기 */
  const 스텝 = (이름, 값, 글) => '<span class="sn-step"><button type="button" data-a="' + 이름 + '" data-d="-1">−</button><b>' + 글 + '</b>' +
    '<button type="button" data-a="' + 이름 + '" data-d="1">＋</button></span>';
  const 고르기 = (이름, 목록, 값) => '<select data-a="' + 이름 + '">' + 목록.map((x) => '<option' + (x === 값 ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>';
  function 고치기그리기() {
    const el = $('editor');
    if (!st.설계 || 글로()) { el.innerHTML = ''; return; }
    const H = [];
    if (st.분류 === '손잡이') {
      const s = st.설계, 긴 = s.종류 === '막대' || s.종류 === '홈';
      const 줄 = (이름, 안) => H.push('<div class="sn-line"><span>' + 이름 + '</span>' + 안 + '</div>');
      줄('종류', 고르기('손종류', D.손잡이종류, s.종류));
      줄('높이 자리', 고르기('손자리', ['위', '가운데', '아래'], s.자리));
      if (s.종류 !== '컷') 줄('옆 · 중앙', 고르기('손쪽', ['옆', '중앙'], s.쪽));
      if (긴) { 줄('방향', 고르기('손방향', ['세로', '가로'], s.방향)); 줄('길이', 스텝('손길이', s.길이, s.길이 + 'cm')); }
    } else if (st.분류 === '샤시') {
      H.push('<div class="sn-line"><span>틀</span>' + 고르기('틀', D.틀종류, st.설계.틀) + '</div>');
      st.설계.줄들.forEach((j, ji) => {
        H.push('<div class="sn-sec" data-j="' + ji + '"><div class="sn-sec-h">' + (st.설계.줄들.length > 1 ? (ji + 1) + '번째 줄 (위에서)' : '창') +
          (st.설계.줄들.length > 1 ? '<button type="button" data-a="줄빼기">이 줄 빼기</button>' : '') + '</div>' +
          (st.설계.줄들.length > 1 ? '<div class="sn-line"><span>높이</span>' + 스텝('줄높이', j.높이, j.높이.toFixed(1)) + '</div>' : ''));
        j.칸들.forEach((k, ki) => {
          H.push('<div class="sn-line" data-k="' + ki + '"><span>' + (ki + 1) + '번 창 ' + 고르기('칸종류', D.샤시칸종류, k.종류) + '</span>' +
            '<span>' + 스텝('칸너비', k.너비, '너비 ' + k.너비.toFixed(1)) + (j.칸들.length > 1 ? ' <button type="button" data-a="칸빼기" style="border:0;background:none;color:#dc2626">✕</button>' : '') + '</span></div>');
        });
        H.push('<button type="button" class="sn-add" data-a="칸더하기">＋ 창 하나 더 (오른쪽)</button></div>');
      });
      H.push('<button type="button" class="sn-add" data-a="줄더하기">＋ 아래에 줄 더하기 (들창 등)</button>');
    } else {
      st.설계.칸들.forEach((k, ki) => {
        H.push('<div class="sn-sec" data-k="' + ki + '"><div class="sn-sec-h">' + (st.설계.칸들.length > 1 ? (ki + 1) + '번째 칸 (위에서)' : '문 전체') +
          (st.설계.칸들.length > 1 ? '<button type="button" data-a="칸빼기">이 칸 빼기</button>' : '') + '</div>' +
          '<div class="sn-line"><span>종류</span>' + 고르기('문칸종류', D.문칸종류, k.종류) + '</div>' +
          (st.설계.칸들.length > 1 ? '<div class="sn-line"><span>높이</span>' + 스텝('문높이', k.높이, k.높이.toFixed(1)) + '</div>' : '') +
          '<div class="sn-line"><span>가로 줄 (살·홈)</span>' + 스텝('가로살', k.가로살, k.가로살 + '줄') + '</div>' +
          '<div class="sn-line"><span>세로 줄 (살·홈·판 나눔)</span>' + 스텝('세로살', k.세로살, k.세로살 + '줄') + '</div></div>');
      });
      H.push('<button type="button" class="sn-add" data-a="문칸더하기">＋ 아래에 칸 더하기</button>');
      H.push('<div class="sn-line"><span>손잡이 그리기</span>' + 고르기('손잡이', ['있음', '없음'], st.설계.손잡이 ? '있음' : '없음') + '</div>');
    }
    el.innerHTML = H.join('');
  }
  function 고침(e) {
    const t = e.target.closest('[data-a]');
    if (!t || (e.type === 'click' && t.tagName === 'SELECT')) return;
    const a = t.dataset.a, d = Number(t.dataset.d || 0);
    const 섹 = t.closest('[data-j]'), 칸줄 = t.closest('[data-k]');
    const ji = 섹 ? Number(섹.dataset.j) : -1, ki = 칸줄 ? Number(칸줄.dataset.k) : -1;
    const 설 = st.설계;
    const 한 = (v, step, lo, hi) => Math.max(lo, Math.min(hi, Math.round((v + step) * 10) / 10));
    if (st.분류 === '손잡이') {
      if (a === '손길이') 설.길이 += d * (설.길이 >= 60 && !(설.길이 === 60 && d < 0) ? 10 : 5);
      else 설[{ 손종류: '종류', 손자리: '자리', 손쪽: '쪽', 손방향: '방향' }[a]] = t.value;
      st.설계 = D.손잡이설계정리(설);
    } else if (st.분류 === '샤시') {
      const j = 설.줄들[ji], k = j && j.칸들[ki];
      if (a === '틀') 설.틀 = t.value;
      else if (a === '줄높이') j.높이 = 한(j.높이, d * 0.5, 0.5, 6);
      else if (a === '칸종류') k.종류 = t.value;
      else if (a === '칸너비') k.너비 = 한(k.너비, d * 0.5, 0.5, 6);
      else if (a === '칸빼기') j.칸들.splice(ki, 1);
      else if (a === '칸더하기') j.칸들.push(Object.assign({}, j.칸들[j.칸들.length - 1]));
      else if (a === '줄빼기') 설.줄들.splice(ji, 1);
      else if (a === '줄더하기') 설.줄들.push({ 높이: 1, 칸들: [{ 너비: 1, 종류: '들창' }, { 너비: 1, 종류: '들창' }] });
      st.설계 = D.샤시설계정리(설);
    } else {
      const k = 설.칸들[ki];
      if (a === '문칸종류') k.종류 = t.value;
      else if (a === '문높이') k.높이 = 한(k.높이, d * 0.2, 0.2, 6);
      else if (a === '가로살') k.가로살 = Math.max(0, Math.min(20, k.가로살 + d));
      else if (a === '세로살') k.세로살 = Math.max(0, Math.min(8, k.세로살 + d));
      else if (a === '칸빼기') 설.칸들.splice(ki, 1);
      else if (a === '문칸더하기') 설.칸들.push({ 높이: 1, 종류: '민자', 가로살: 0, 세로살: 0 });
      else if (a === '손잡이') 설.손잡이 = t.value === '있음';
      st.설계 = D.문설계정리(설);
    }
    그림(); 고치기그리기();
  }
  $('editor').addEventListener('click', 고침);
  $('editor').addEventListener('change', 고침);

  /* ④ 배율 · 품목설명 */
  function 배율그리기() { $('rateVal').textContent = '×' + st.배율.toFixed(1); }
  document.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
    st.배율 = Math.max(1, Math.min(2, Math.round((st.배율 + Number(b.dataset.r) * 0.1) * 10) / 10));
    배율그리기();
  }));
  $('quickChips').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const 줄들 = $('workInput').value.split('\n').map((x) => x.trim()).filter(Boolean);
    const t = b.textContent.trim();
    const i = 줄들.indexOf(t);
    if (i >= 0) 줄들.splice(i, 1); else 줄들.push(t);
    $('workInput').value = 줄들.join('\n');
    칩표시();
  });
  function 칩표시() {
    const 줄들 = $('workInput').value.split('\n').map((x) => x.trim());
    document.querySelectorAll('#quickChips button').forEach((b) => b.classList.toggle('on', 줄들.includes(b.textContent.trim())));
  }
  $('workInput').addEventListener('input', 칩표시);

  $('saveBtn').addEventListener('click', async () => {
    const 이름 = $('nameInput').value.trim();
    if (!st.설계) return toast('먼저 그림을 만들어 주세요');
    if (!이름) { $('nameInput').focus(); return toast('이름을 적어 주세요'); }
    const 겹침 = (st.분류 === '손잡이' ? Q.손잡이표 : Q.모양들(st.분류)).find((m) => m.이름 === 이름 && !m.새);
    if (겹침) return toast('이미 있는 기본 모양 이름이에요. 다른 이름으로 적어 주세요');
    const btn = $('saveBtn');
    btn.disabled = true; btn.textContent = '저장하는 중…';
    try {
      const 몸 = { 이름, 분류: 글로() ? '가구' : st.분류, 묶음: st.묶음,   // 글로 고르는 품목은 설계.품목 이 진짜 (quote_shapes.js 새모양분류)
        배율: st.배율, 설명: $('descInput').value.trim(),
        작업설명: st.분류 === '손잡이' ? [] : $('workInput').value.split('\n').map((x) => x.trim()).filter(Boolean),
        설계: st.분류 === '가구' ? Object.assign({}, st.설계, { 품목들: st.품목들 }) : st.설계 };
      const 있던 = 목록.find((m) => m.이름 === 이름 && Q.새모양분류(m) === st.분류);
      if (있던) 몸.id = 있던.id;
      const r = await fetch(W + 'shape-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(몸) });
      if (r.status === 401 || r.status === 403) throw new Error('사장님 열쇠가 있는 폰에서만 저장돼요');
      if (!r.ok) throw new Error('저장을 못 했어요');
      // 순서·배율 설정에서 따로 정한 배율이 있으면 그것도 지금 고친 값으로 (안 그러면 옛 설정이 이긴다)
      const 설정 = Q.숨김목록(), 칸 = 설정.배율[st.분류];
      if (있던 && 설정id && 칸 && 칸[이름] != null && 칸[이름] !== st.배율) {
        칸[이름] = st.배율;
        const r2 = await fetch(W + 'shape-save', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: 설정id, 이름: '고르기 숨김', 분류: '설정', 설계: { 숨김: 설정 } }) });
        if (!r2.ok) throw new Error('모양은 저장했는데 배율을 못 바꿨어요. 다시 눌러 주세요');
      }
      toast(있던 ? '고친 모양을 저장했어요' : '새 모양을 저장했어요. 견적 고르기 창에 나와요');
      st.사진 = null; st.설계 = null; st.AI = false; st.배율 = 1;
      ['nameInput', 'descInput', 'workInput'].forEach((id) => { $(id).value = ''; });
      $('photoBox').innerHTML = '<span>사진</span>'; $('drawBtn').disabled = true; $('drawBtn').textContent = '🤖 AI로 그림 만들기';
      $('editCard').hidden = $('infoCard').hidden = $('saveBtn').hidden = true;
      그림(); 고치기그리기(); 배율그리기(); 칩표시();
      목록받기();
    } catch (e) {
      toast((e && e.message) || '저장을 못 했어요');
    } finally {
      btn.disabled = false; btn.textContent = '이 모양 저장하기';
    }
  });

  /* 지금까지 넣은 새 모양 (누르면 다시 고치기, 숨기기) */
  let 목록 = [], 설정id = '';
  function 목록그리기() {
    const el = $('myList');
    if (!목록.length) { el.innerHTML = '<div class="sn-s">아직 없어요</div>'; return; }
    el.innerHTML = 목록.map((m, i) => {
      if (m.분류 === '손잡이') return '';   // 손잡이는 이제 고르지 않는다 (12/23)
      const 분 = Q.새모양분류(m);
      const g = Q.글분류.includes(분) ? '' : m.분류 === '샤시' ? D.샤시그림(m.설계, { w: 84, h: 60 }) : m.분류 === '손잡이' ? 손잡이그림(m.설계, 40, 60) : m.분류 === '가구'
        ? '<svg width="40" height="60" viewBox="0 0 60 90">' + D.가구짝(m.설계) + '</svg>' : D.문그림(m.설계, { w: 36, h: 66 });
      return '<div class="sn-it" data-i="' + i + '">' + g + '<b>' + esc(m.이름) + '</b><small>' + esc(분 === '가구' ? (m.설계.품목들 || ['모든 가구']).join(', ') : 분 === '손잡이' ? '가구 손잡이' : 분 === '기타' ? '그 밖의 품목' : 분) + ' ×' + Number(m.배율 || 1).toFixed(1) + '</small><br>' +
        '<button type="button" data-x="edit">고치기</button> <button type="button" data-x="hide">숨기기</button></div>';
    }).join('');
  }
  async function 목록받기() {
    try {
      const r = await fetch(W + 'shape-list');
      const j = await r.json();
      const 받은것 = (j && j.모양들) || [];
      목록 = 받은것.filter((m) => !Q.설명줄인가(m));   // 품목설명 고친 줄은 모양이 아니다
      if (j && j.숨김) { Q.숨김넣기(j.숨김); 설정id = j.설정id || ''; }
      try { localStorage.setItem('quote_shapes_custom_v1', JSON.stringify(받은것)); } catch (e) { /* 가득 참 */ }
      Q.새모양넣기(목록);
    } catch (e) {
      try { 목록 = JSON.parse(localStorage.getItem('quote_shapes_custom_v1') || '[]').filter((m) => !Q.설명줄인가(m)); } catch (e2) { 목록 = []; }
    }
    목록그리기();
  }
  $('myList').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-x]'); if (!b) return;
    const m = 목록[Number(b.closest('[data-i]').dataset.i)]; if (!m) return;
    if (b.dataset.x === 'edit') {
      st.분류 = Q.새모양분류(m); if (st.분류 === '가구') st.품목들 = (m.설계.품목들 || Q.가구품목).slice(); st.묶음 = m.묶음 || (묶음표[st.분류] || [])[0] || ''; st.설계 = 글로() ? null : D.정리(m.분류, m.설계); st.AI = false;
      st.배율 = m.분류 === '손잡이' ? Q.손잡이배율('가구', m.이름) : Q.배율(st.분류, m.이름);   // 설정 화면에서 고친 배율이 있으면 그것
      $('nameInput').value = m.이름; $('descInput').value = m.설명 || ''; $('workInput').value = (m.작업설명 || []).join('\n');
      칩그리기(); 그림(); 고치기그리기(); 배율그리기(); 칩표시();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!confirm('"' + m.이름 + '" 을 고르기 창에서 숨길까요? (이미 낸 견적서 그림은 그대로)')) return;
    const r = await fetch(W + 'shape-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: m.id, 숨김: true }) }).catch(() => null);
    toast(r && r.ok ? '숨겼어요' : '못 숨겼어요');
    목록받기();
  });

  칩그리기(); 그림(); 배율그리기(); 목록받기();
})();
