/* 1분견적 카드의 3D 그림과 [모양 바꾸기] (12/24 사장님: 현장방문견적처럼). quick_card.js 가 이 파일이 있을 때만 쓴다.
   그림·배율·목록은 견적서와 같은 것을 쓴다: quote_shapes.js · quote_side.js · quote_shape3d.js · quote_side3d.js.
   샤시·화장대·벽·몰딩·아치 3D 는 quote_shape3d_items.js. 세면대장·등박스처럼 그림이 없는 품목은 [난이도 바꾸기] 만 나온다 */
(function (root) {
  'use strict';
  const 원 = (n) => Math.round(n).toLocaleString('ko-KR') + '원';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const 찍은 = new Map(), 마지막 = {};   // 장 → 그림 주소, 줄 id → 방금 보이던 그림 (바꾸는 동안 비지 않게)

  /* 샤시 모양은 고른 종류(단창·2중창·시스템)에 맞는 것만. 첫 이름이 기본. 시스템 2중창은 1분견적에 넣지 않는다 (사장님) */
  const 샤시것 = [['일반 단창'], ['일반 2중창', '일반 2중창 + 레일', '일반 2중창 · 위아래 나뉨'],
    ['시스템 단창', '시스템 고정창 + 들창', '큰 고정창 + 아래 들창', '칸 많은 통창', '가운데 고정 + 양쪽 여닫이']];
  const 상가것 = ['상가 고정창', '상가 출입문'];
  const 길이 = (it, 없으면) => { const m = /(\d+(?:\.\d+)?)\s*m/i.exec(it.label + ' ' + it.name); return m ? Number(m[1]) : 없으면; };
  const 개수 = (it) => { const m = /(\d+)\s*개/.exec(it.label); return m ? Math.max(1, Math.min(10, Number(m[1]))) : 1; };

  /* 이 줄을 어떻게 그리나 → { 분, 품목, 기본(모양 이름), 지금(고른 모양), 목록?, 장, 안골라? }
     장 = quote_side3d.js 에 넘기는 것, 3D 그림이 없는 품목은 null */
  function 정보(it) {
    const n = String(it.part ? it.part.세트 : it.name).replace(/\s+/g, ''), 분 = root.QuoteShapes.분류(n), 품목 = root.QuickCard.보이는이름(it);
    const 짓기 = (분, 기본, 장, 더) => Object.assign({ 분, 품목, 기본, 지금: (it.shape && it.shape.이름) || 기본, 장: 장 && Object.assign({ 문짝: (it.shape && it.shape.이름) || 기본 }, 장) }, 더);
    if (/샤시|샷시/.test(n)) {
      const 목록 = /상가/.test(n) ? 상가것 : 샤시것[it.kind ? it.kind.cur : 1];
      return 짓기('샤시', 목록[0], { 종류: '샤시', 폭: 길이(it, 3) }, { 목록 });
    }
    if (/아치/.test(n)) return 짓기('기타', '보통', { 종류: '아치', 폭: 길이(it, 1), 문짝: '민자' });
    if (분 === '문') {
      const 안함 = it.part && it.part.cur ? (it.part.cur === 1 ? '문틀' : '문짝') : '';
      return 짓기('문', '민자', Object.assign({ 종류: '문', 꼴: root.QuoteShapes.품목종류(n) }, 안함 && { 안함 }), { 안골라: 안함 === '문짝' });
    }
    if (n === '중문틀' || n === '중문짝') return 짓기('문', '민자', { 종류: '문', 안함: n === '중문틀' ? '문짝' : '문틀' }, { 안골라: n === '중문틀' });
    if (/(장)(문짝|틀)$/.test(n)) {   // 신발장문짝·붙박이장틀 …
      const 틀 = /틀$/.test(n), 몇 = 틀 ? 4 : 개수(it);
      return 짓기('가구', '민자', { 종류: '장', 폭: Math.max(1, 몇 * 0.5), 문수: 몇, 안함: 틀 ? '문짝' : '틀' }, { 안골라: 틀 });
    }
    if (분 === '화장대') return 짓기('화장대', '민자', { 종류: '화장대' });
    if (분 === '몰딩') return 짓기('몰딩', '평몰딩', Object.assign({ 종류: '몰딩' }, !/몰딩/.test(n) && { 자리: '아래' }));
    if (/아트월|가벽|알판|웨인스코팅/.test(n)) return 짓기('벽', '평면', Object.assign({ 종류: '벽' }, /웨인/.test(n) && { 품목: '웨인스코팅' }));
    if (분 === '벽') return 짓기('벽', '평면', null);
    if (분 !== '가구' && 분 !== '싱크대') return 짓기('기타', '보통', null);   // 세면대장·틀 … 방문견적처럼 보통/손 많이 감 (12/24 사장님: 모든 품목)
    const 종류 = it.kind && it.kind.group === '싱크대' ? ['싱크대', '상부장', '하부장'][it.kind.cur] : root.QuoteSide.종류(n, 'm');
    return 짓기(분, '민자', 종류 ? { 종류, 폭: 길이(it, 3) } : null);
  }
  function 모양목록(it, g) {
    const 다 = root.QuoteShapes.견적모양들(g.분, g.지금, '', g.품목);
    return g.목록 ? 다.filter((m) => g.목록.indexOf(m.이름) >= 0) : 다;   // 순서는 방문견적에서 정한 대로
  }
  // 종류를 바꾼 뒤 고른 모양이 아직 쓸 수 있나 (단창 → 시스템, 상하부장 → 상부장만)
  function 맞나(it) {
    const g = 정보(it);
    if (!g || !it.shape) return true;
    if (g.목록) return g.목록.indexOf(it.shape.이름) >= 0;
    const m = root.QuoteShapes.모양들(g.분, '').find((x) => x.이름 === it.shape.이름);
    return !m || root.QuoteShapes.품목에맞나(m, g.품목);
  }
  const 버튼글 = (g) => (g.분 === '기타' ? '난이도' : g.분 === '문' ? '문 모양' : g.분 === '샤시' ? '샤시 모양' : g.분 === '가구' || g.분 === '싱크대' ? '문짝 모양' : '모양') + ' 바꾸기';
  const 고르기단추 = (g) => '<button type="button" class="qk-shape" data-act="shape">' + 버튼글(g) + '<small>지금 ' + esc(g.지금) + '</small></button>';
  function 칸(it, 작게) {
    const g = 정보(it);
    if (!g) return '';
    if (!g.장) return '<div class="qk-3d">' + 고르기단추(g) + '</div>';
    const src = 찍은.get(JSON.stringify(g.장)) || 마지막[it.id];
    const 고를 = !g.안골라 && 모양목록(it, g).length > 1;
    const 안함글 = g.장.안함 ? '나무색은 시공 안 하는 ' + g.장.안함 : '';
    return '<div class="qk-3d' + (작게 ? ' mini' : '') + '"><button type="button" class="qk-3dpic" data-act="3d" aria-label="' + esc(g.품목) + ' 3D로 돌려 보기">' +
      (src ? '<img src="' + src + '" alt="">' : '<span>' + (작게 ? '3D' : '3D 그림을 불러오고 있어요…') + '</span>') + '<b>' + (작게 ? '3D' : '돌려 보기') + '</b>' +
      (안함글 && !작게 ? '<em>' + 안함글 + '</em>' : '') + '</button>' +
      (고를 ? 고르기단추(g) : 작게 ? '<p>' + (안함글 || '그림을 누르면 돌려 볼 수 있어요') + '</p>' : '') + '</div>';
  }
  // 화면에 들어온 것만 찍는다 (품목이 많아도 폰이 안 버벅이게)
  function 채우기(box, items) {
    const 볼 = new Map();
    items.forEach((it) => {
      const b = box.querySelector('.qk-it[data-id="' + it.id + '"] .qk-3dpic'), g = b && 정보(it);
      if (!g) return;
      const 키 = JSON.stringify(g.장);
      if (찍은.has(키)) 마지막[it.id] = 찍은.get(키); else 볼.set(b, () => 찍기(it, b, g.장, 키));
    });
    if (!볼.size) return;
    if (typeof IntersectionObserver === 'undefined') { 볼.forEach((f) => f()); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); 볼.get(e.target)(); } }), { rootMargin: '300px' });
    볼.forEach((f, b) => io.observe(b));
  }
  function 찍기(it, b, 장, 키) {
    root.QuoteSide3D.사진(장, 360, 270).then((src) => {
      찍은.set(키, src);
      if (!b.isConnected) return;   // 그새 카드가 다시 그려졌다
      마지막[it.id] = src;
      const 전 = b.querySelector('img, span');
      if (전) 전.outerHTML = '<img src="' + src + '" alt="">';
    }).catch(() => { const s = b.querySelector('span'); if (s) s.textContent = '3D 그림을 열 수 없어요'; });
  }
  function 크게(it) { const g = 정보(it); if (g && g.장) root.QuoteSide3D.크게(root.QuickCard.보이는이름(it) + ' · ' + g.지금, g.장); }

  // 모양 고르기 창: 위 3D + 그림·금액 단추 + 이 품목 금액. 누르면 카드도 바로 바뀐다
  let 여는중 = false;
  function 고르기(it, 고름) {
    if (여는중) return;
    여는중 = true;
    설정받기().then(() => { 여는중 = false; 고르기창(it, 고름); });
  }
  function 고르기창(it, 고름) {
    const g = 정보(it), Q = root.QuoteShapes;
    if (!g) return;
    const 지금 = () => (it.shape && it.shape.이름) || g.기본;
    const 목록 = 모양목록(it, g);
    const 창 = document.createElement('div'), 연곳 = document.activeElement;
    창.className = 'qk-sheet';
    창.innerHTML = '<div class="qk-sheet-in" role="dialog" aria-modal="true" aria-label="모양 고르기"><div class="qk-sheet-h"><b>' + esc(root.QuickCard.보이는이름(it)) + (g.분 === '기타' ? ' 난이도' : ' 모양') + '</b><button type="button" class="x" aria-label="닫기">✕</button></div>' +
      (g.장 ? '<div class="qk-sheet-3d">3D 그림을 불러오고 있어요…</div>' : '') + '<div class="qk-sheet-b">' + 목록.map((m) => '<button type="button" class="qk-sh" data-m="' + esc(m.이름) + '">' +
        Q.그림(g.분, m.이름, g.분 === '샤시' ? { w: 84, h: 60 } : { w: 38, h: g.분 === '문' ? 66 : 54 }) + '<span>' + esc(m.이름) + '</span><small>' + 원(QuickCard.필름금액(it, it.plain * m.배율)) + '</small></button>').join('') + '</div>' +
      '<div class="qk-sheet-f"><span>이 품목 금액<b></b></span><button type="button" class="ok">이대로 보기</button></div></div>';
    document.body.appendChild(창);
    let 화면 = null, 닫힘 = false;
    const 칠 = () => {
      창.querySelectorAll('.qk-sh').forEach((b) => { const 켬 = b.dataset.m === 지금(); b.classList.toggle('on', 켬); b.setAttribute('aria-pressed', 켬); });
      창.querySelector('.qk-sheet-f b').textContent = 원(QuickCard.필름금액(it));
    };
    const 키 = (e) => { if (e.key === 'Escape') 닫기(); };
    function 닫기() {
      if (닫힘) return;
      닫힘 = true;
      if (화면) 화면.끄기();
      document.removeEventListener('keydown', 키);
      창.remove();
      if (연곳 && 연곳.isConnected) 연곳.focus({ preventScroll: true });
    }
    창.addEventListener('click', (e) => {
      if (e.target === 창 || e.target.closest('.x, .ok')) { 닫기(); return; }
      const b = e.target.closest('.qk-sh');
      if (!b) return;
      고름(b.dataset.m === g.기본 ? '' : b.dataset.m, 목록.find((m) => m.이름 === b.dataset.m).배율);
      칠();
      if (화면) { 화면.그리기(정보(it).장); 화면.시점('비스듬히'); }
    });
    document.addEventListener('keydown', 키);
    칠();
    const 켠 = 창.querySelector('.qk-sh.on');
    if (켠) 켠.scrollIntoView({ block: 'nearest' });
    창.querySelector('.ok').focus({ preventScroll: true });
    const 곳 = 창.querySelector('.qk-sheet-3d');
    if (곳) root.QuoteSide3D.보기(곳, g.장).then((v) => { if (닫힘) v.끄기(); else { 화면 = v; v.그리기(정보(it).장); } }).catch(() => 곳.remove());
  }
  /* 방문견적 [순서 · 배율 · 지우기] 에서 정한 배율·순서·지운 모양·새 모양을 그대로 쓴다 (12/24 사장님: 거기서 설정하면 1분견적에도).
     고르기 창을 열 때 1분이 지났으면 다시 받는다. 2.5초 안에 못 받으면 전에 받은 것으로 연다. 이미 고른 줄 금액은 그대로 */
  let 받은때 = 0, 받는중 = null;
  function 설정받기() {
    if (Date.now() - 받은때 < 60000) return Promise.resolve();
    받는중 = 받는중 || fetch('https://primary-production-a6fa.up.railway.app/webhook/shape-list').then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !Array.isArray(j.모양들)) return;
      root.QuoteShapes.새모양넣기(j.모양들);
      if (j.숨김) root.QuoteShapes.숨김넣기(j.숨김);
      받은때 = Date.now();
    }).catch(() => { /* 전에 받은 것으로 */ }).then(() => { 받는중 = null; });
    return Promise.race([받는중, new Promise((ok) => setTimeout(ok, 2500))]);
  }
  설정받기();
  root.QuickCard3D = { 칸, 채우기, 크게, 고르기, 맞나, 정보 };
})(self);
