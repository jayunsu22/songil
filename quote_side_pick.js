/* 🧊 붙박이장 옆면 고르기 창 (2026-12-23 사장님). 방문견적(quote_pro.js)에서 앞면 폭으로 재는 장에만 나온다.
   위에 3D 그림(아래로 내리면 같이 올라간다, 12/23 사장님), 아래에서 앞면 폭(1~5m, 옆으로 미는 눈금)·보이는 옆면·거울 칸·문짝 수를 고른다. 금액 규칙은 quote_side.js.
   QuoteSidePick.버튼그리기(버튼, { 품목명, 폭, 분류, 모양, 손잡이, 난이도, 옆면, 더한금액, 종류 }) = 품목 칸의 작은 3D 그림 + 요약 버튼
     (12/23 사장님: 길이·모양·난이도 칸이 이 창과 겹쳐서 품목 칸에는 이 버튼 하나만 둔다)
   문짝 모양도 이 창에서 고른다 (12/23 사장님) - 모양·배율은 quote_shapes.js 한 곳, '모양 고르기' 와 같은 값.
   손잡이는 견적에 큰 영향이 없어 고르지 않는다 (12/23 사장님). 전에 고른 줄은 문짝을 다시 고를 때까지 금액 그대로 둔다.
   QuoteSidePick.열기({ 품목명, 종류, 폭, 최대폭, 폭고정, 분류, 모양, 손잡이, 옆면,
     금액: (폭, 옆면, 문) => { 앞면, 옆면 }, 고름: (폭, 옆면 | null, 문) => {} })
     문 = { 모양 }, 창에서 바꾸지 않았으면 null */
(function () {
  const S = window.QuoteSide, Q = window.QuoteShapes;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';

  const css = `
.qsd-btn{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px 10px 10px;border:0;background:none;font:inherit;color:#1c1e21;cursor:pointer;text-align:left;word-break:keep-all}
.qsd-btn:active{background:#f3f6fd}
.qsd-btn:focus-visible{outline:2px solid #2563eb;outline-offset:-2px;border-radius:14px}
.qsd-pic{flex:none;display:grid;place-items:center;width:104px;height:104px;border-radius:10px;background:#e6e0d6;overflow:hidden}
.qsd-pic img{display:block;width:100%;height:100%;object-fit:cover}
.qsd-txt{flex:1;min-width:0;display:grid;font-size:14px;color:#4b5563;line-height:1.45}
.qsd-txt b{font-size:17px;color:#1c1e21}
.qsd-txt small{font-size:inherit;color:#2563eb;font-weight:700;white-space:nowrap}
.qsd-txt em{font-style:normal;font-weight:700;color:#2563eb;margin-top:2px}
.qsd-dim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483600;display:flex;align-items:flex-end;justify-content:center}
.qsd-sheet{background:#f6f7f9;color:#1c1e21;width:100%;max-width:560px;height:100vh;height:100dvh;overflow:hidden;display:flex;flex-direction:column;word-break:keep-all}
.qsd-sheet button{font:inherit;color:inherit;cursor:pointer}
.qsd-top{display:flex;justify-content:space-between;align-items:center;padding:4px 4px 4px 14px}
.qsd-top b{font-size:16px}
.qsd-sheet .qsd-set{margin-left:auto;min-height:44px;padding:0 8px;border:0;background:none;color:#1e40af;font-size:14px;font-weight:700}
.qsd-x{min-width:44px;min-height:44px;border:0;background:none;font-size:22px}
.qsd-scroll{flex:1;min-height:0;overflow:auto;overflow-x:hidden}
.qsd-view canvas{touch-action:pan-y !important}
.qsd-view{position:relative;height:43vh;height:43dvh;background:#bdb6ab;overflow:hidden}
.qsd-view p{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:20px;text-align:center;font-size:14px;color:#3f3a33}
.qsd-at{display:flex;gap:6px;padding:8px 12px;background:#2a2723}
.qsd-at button{flex:1 1 auto;padding:0 4px;white-space:nowrap;min-height:44px;border:0;border-radius:22px;background:#fff;color:#211e1b;font-size:14px;font-weight:700}
.qsd-body{padding:4px 14px 16px}
.qsd-h{display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 6px;font-size:14px;font-weight:700}
.qsd-h output{font-size:22px;color:#1e40af}
.qsd-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.qsd-g.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.qsd-g.four{grid-template-columns:repeat(4,minmax(0,1fr))}
.qsd-g button{min-height:48px;padding:6px 4px;border:1px solid #d0d4da;border-radius:10px;background:#fff;font-size:14px;line-height:1.3}
.qsd-g button:disabled{color:#9ca3af;background:#eceef1;cursor:default}
.qsd-g button[aria-pressed=true]{border:2px solid #2563eb;background:#eff4ff;font-weight:700}
.qsd-rail{display:flex;overflow-x:auto;overscroll-behavior-x:contain;margin:0 -14px;padding:0 14px 6px;scrollbar-width:none;cursor:grab;-webkit-mask:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}
.qsd-rail::-webkit-scrollbar{display:none}
.qsd-rail.drag{cursor:grabbing;user-select:none}
.qsd-rail button{flex:none;position:relative;width:88px;height:72px;padding:28px 0 0;border:0;font-size:17px;background:linear-gradient(#cbd0d8,#cbd0d8) 0 17px/100% 4px no-repeat}
.qsd-rail button:first-child{width:58px;text-align:left;background-position:14px 17px}
.qsd-rail button:first-child::before{left:14px}
.qsd-rail button:last-child{background-size:44px 4px}
.qsd-rail button:only-child{background:none}
.qsd-rail button::before{content:"";position:absolute;left:50%;top:8px;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:#fff;border:3px solid #6b7280;box-sizing:border-box}
.qsd-rail button[aria-pressed=true]{color:#1e40af;font-weight:700;font-size:20px}
.qsd-rail button[aria-pressed=true]::before{background:#2563eb;border-color:#2563eb;transform:scale(1.3)}
.qsd-strip{display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;margin:0 -14px;padding:0 14px 6px;scrollbar-width:none}
.qsd-strip::-webkit-scrollbar{display:none}
.qsd-strip button{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;width:82px;padding:8px 4px;border:1px solid #d0d4da;border-radius:10px;background:#fff;font-size:13px;line-height:1.25}
.qsd-strip button[aria-pressed=true]{border:2px solid #2563eb;background:#eff4ff;font-weight:700}
.qsd-strip a{flex:none;display:flex;align-items:center;justify-content:center;width:82px;padding:8px 6px;box-sizing:border-box;border:1px dashed #7c3aed;border-radius:10px;background:#fff;color:#6d28d9;font-size:13px;font-weight:700;line-height:1.35;text-align:center;text-decoration:none}
.qsd-strip small{margin-top:auto;color:#1e40af;font-weight:700}
.qsd-h small{font-size:13px;color:#1e40af}
.qsd-note{margin:12px 0 0;font-size:13px;color:#4b5563}
.qsd-foot{padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e3e5e9}
.qsd-sum{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:14px;margin-bottom:8px}
.qsd-sum b{font-size:19px;white-space:nowrap}
.qsd-go{display:grid;grid-template-columns:auto 1fr;gap:8px}
.qsd-go button{padding:0 12px;min-height:50px;border-radius:12px;border:1px solid #d0d4da;background:#fff;font-weight:700}
.qsd-go .ok{border:0;background:#2563eb;color:#fff;font-size:16px}
`;
  let 붙임 = false;
  function 스타일() {
    if (붙임) return;
    붙임 = true;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  function 버튼글(o, 이름) {
    const 배율 = !이름 ? 1 : o.옆면 && o.옆면.한배율 ? S.세트배율(o.분류, 이름, o.옆면, o.손잡이) : Q.배율(o.분류, 이름, o.손잡이);
    const 줄 = ['<b>' + o.폭 + 'm' + (이름 ? ' · ' + esc(이름) : '') + (배율 !== 1 ? ' <small>×' + Q.배율글(배율) + '</small>' : '') + '</b>'];
    if ((o.난이도 || 1) !== 배율) 줄.push('난이도 ' + o.난이도 + '로 고쳐 둠');
    // 좁은 칸이라 앞말은 줄인다
    const 글 = S.글들(o.옆면).map((t) => esc(t.replace(/^(싱크대 모양|함께 있는 장): /, '').replace('옆면: ', '옆면 ').replace(/ \+ /g, '+')));
    const 더 = o.더한금액 ? '<small>+' + won(o.더한금액) + '</small>' : '';
    if (글.length === 1) 줄.push(글[0] + ' ' + 더);
    else if (글.length) 줄.push.apply(줄, 글.concat(더 ? '더한 금액 ' + 더 : []));   // 여러 줄이면 어느 한 줄의 금액처럼 안 보이게
    if (줄.length === 1 && !이름) 줄.push('길이 · 문짝 모양 · ' + (o.종류 === '장' ? '옆면' : o.종류 === '상부장' ? '옆판' : '아일랜드'));
    return 줄.map((t) => '<span>' + t + '</span>').join('') + '<em>' + (이름 || o.옆면 ? '바꾸기' : '고르기') + '</em>';
  }

  // 품목 칸의 작은 3D 그림: 화면에 보일 때만 찍고, 같은 장은 한 번만. 못 찍는 기기는 납작한 그림 그대로
  const 찍음 = new Map();
  const 보임 = window.IntersectionObserver ? new IntersectionObserver((es) => es.forEach((e) => { e.target._보임 = e.isIntersecting; if (e.isIntersecting) 찍기(e.target); }), { rootMargin: '200px' }) : null;
  function 찍기(b) {
    const 키 = b._키;
    if (!window.QuoteSide3D || b._찍은키 === 키) return;
    b._찍은키 = 키;
    if (!찍음.has(키)) 찍음.set(키, window.QuoteSide3D.사진(JSON.parse(키), 104, 104));
    찍음.get(키).then((src) => {
      if (b._키 !== 키) return;   // 그새 다른 모양을 골랐다
      const img = new Image();
      img.alt = '';
      img.src = src;
      b.firstChild.replaceChildren(img);
    }).catch(() => { 찍음.delete(키); if (b._키 === 키) b._찍은키 = ''; });
  }
  function 버튼그리기(b, o) {
    스타일();
    const 이름 = o.모양 ? Q.지금이름(o.분류, o.모양) : '';
    if (!b.firstChild) {
      b.innerHTML = '<span class="qsd-pic"></span><span class="qsd-txt"></span>';
      if (보임) 보임.observe(b);
    }
    b.lastChild.innerHTML = 버튼글(o, 이름);
    const 키 = JSON.stringify(S.강조장({ 종류: o.종류, 폭: o.폭, 문짝: 이름 || '민자', 문짝설계: Q.새모양설계(o.분류, 이름 || '민자'), 옆면: o.옆면 || { 문수: S.기본문수(o.폭, o.종류) } }, Q.배율(o.분류, 이름 || '민자')));
    if (b._키 === 키) return;
    b._키 = 키;
    // 3D 그림이 이미 있으면 새 그림이 올 때까지 그대로 둔다 (깜빡이지 않게)
    if (!b.firstChild.querySelector('img')) b.firstChild.innerHTML = Q.그림(o.분류, 이름 || '민자', { w: 44, h: 72 });
    if (b._보임) 찍기(b);
  }

  function 열기(o) {
    스타일();
    const 처음 = o.옆면 || {}, 종류 = o.종류 || '장', 장인가 = 종류 === '장', 규격 = S.규격[종류];
    // 길이만 바꾸려고 열어도 옆면 금액이 붙지 않게, 처음에는 옆면 없이 연다 (12/23)
    const st = {
      폭: Number(o.폭) || 1,
      왼: 처음.왼 || '없음', 오른: 처음.오른 || '없음',
      거울칸: 처음.거울칸 || '없음', 거울자리: 처음.거울자리 || 0, 문수: 처음.문수 || 0,
      배치: 처음.배치 || '일자', 꺾1: 처음.꺾1 || 0, 꺾2: 처음.꺾2 || 0, 뒤집기: !!처음.뒤집기,
      식탁: 처음.식탁 || '없음', 식탁폭: 처음.식탁폭 || 1.5, 이음: 처음.이음 || '', 냉장고장: !!처음.냉장고장, 키큰장: !!처음.키큰장,
      한배율: !!처음.한배율,
      문짝: Q.지금이름(o.분류, o.모양 || '') || '민자',
    };
    let 문바뀜 = false;
    const 고른문 = () => (문바뀜 ? { 모양: st.문짝 } : null);
    /* 붙박이장·신발장·수납장은 앞면 + 옆면 세트에 난이도 하나 (12/25 사장님). 앞면이나 옆면을 새로 고르면 그때부터 -
       전에 넣은 줄을 길이만 바꾸려고 열었을 때 금액 계산이 말없이 바뀌지 않게 */
    const 세트 = S.세트품목(o.품목명, 'm'), 세트표 = (문짝) => S.세트표(o.분류, 문짝 || st.문짝);
    const 지금배율 = () => (st.한배율 ? S.세트배율(o.분류, st.문짝, st, 문바뀜 ? '' : o.손잡이) : Q.배율(o.분류, st.문짝, 문바뀜 ? '' : o.손잡이));
    function 세트맞춤() {   // 지운 세트가 되면 쓸 수 있는 옆면으로
      const 표 = 세트표();
      ['왼', '오른'].forEach((k) => { if (!표[st[k]]) st[k] = '없음'; });
      if (!S.되는세트(표, st)) st.오른 = (S.옆면표.find((t) => t.넓이 && 표[t.이름]) || { 이름: '없음' }).이름;
    }
    const 낱말 = 장인가 ? '옆면' : '모양';
    // 싱크대는 꺾인 쪽까지 더한 길이라 10m 까지 (장은 5m)
    const 폭목록 = (장인가 ? S.폭들 : Array.from({ length: 19 }, (_, i) => 1 + i / 2)).filter((v) => v <= (o.최대폭 || 5));
    if (폭목록.indexOf(st.폭) < 0) 폭목록.push(st.폭);
    폭목록.sort((a, b) => a - b);
    // 아일랜드는 싱크대 모양에서 고른다 (12/25 사장님). '아일랜드 · 식탁' 칸은 전에 그 칸으로 넣은 줄에만 남는다 - 금액이 말없이 바뀌지 않게
    const 섬 = () => Q.섬모양(st.문짝), 옛식탁 = st.식탁 !== '없음';
    const 지금 = () => S.정리(Object.assign({}, st, { 배치: 섬() || st.배치 !== '일자' ? st.배치 : '' }), st.폭, 종류);
    const 보이는 = () => S.섬그림(st.문짝, 지금(), st.폭, 종류) || {};
    const 문수 = () => (지금() || {}).문수 || Math.min(S.최대문수(st.폭, st), S.기본문수(st.폭, 종류));
    const 장 = () => S.강조장({ 종류: 종류, 폭: st.폭, 문짝: st.문짝, 문짝설계: Q.새모양설계(o.분류, st.문짝), 옆면: 지금() || { 문수: 문수() } }, Q.배율(o.분류, st.문짝));

    const dim = document.createElement('div');
    dim.className = 'qsd-dim';
    dim.innerHTML = '<div class="qsd-sheet" role="dialog" aria-label="' + 낱말 + ' 고르기">' +
      '<div class="qsd-top"><b>' + esc(o.품목명) + ' ' + 낱말 + ' 고르기</b><button type="button" class="qsd-set">순서 · 배율 · 지우기</button><button type="button" class="qsd-x" aria-label="닫기">✕</button></div>' +
      '<div class="qsd-scroll"><div class="qsd-view"><p>3D 그림을 불러오고 있어요…</p></div>' +
      '<div class="qsd-at"></div><div class="qsd-body"></div></div>' +
      '<div class="qsd-foot"><div class="qsd-sum"></div><div class="qsd-go"><button type="button" class="off">' + (장인가 ? '옆면' : 종류 === '상부장' ? '배치' : 옛식탁 ? '배치 · 식탁' : '배치') + ' 빼기</button><button type="button" class="ok">이대로 넣기</button></div></div></div>';
    document.body.appendChild(dim);
    const $ = (q) => dim.querySelector(q);
    let 화면 = null, 닫힘 = false;

    const 단추 = (k, v, 글, 켬) => '<button type="button" data-k="' + k + '" data-v="' + esc(v) + '" aria-pressed="' + !!켬 + '">' + esc(글) + '</button>';
    const 옆고르기 = (k, 제목) => {
      if (!세트) return 고르기(k, 제목, 규격.옆면표);
      const 표 = 세트표();
      return 고르기(k, 제목, 규격.옆면표.filter((t) => st[k] === t.이름 || S.되는세트(표, Object.assign({}, st, { [k]: t.이름 }))));
    };
    const 고르기 = (k, 제목, 표) => '<div class="qsd-h">' + 제목 + '</div><div class="qsd-g">' + 표.map((t) => 단추(k, t.이름, t.글, st[k] === t.이름)).join('') + '</div>';
    const 길이눈금 = (k, 제목, 표, 값) => '<div class="qsd-h">' + 제목 + '<output>' + 값 + 'm</output></div><div class="qsd-rail" role="group" data-rail="' + k + '" aria-label="' + 제목 + '">' + 표.map((v) => 단추(k, v, v + 'm', 값 === v)).join('') + '</div>';
    // 문짝 모양. 숨긴 모양은 빼되 지금 고른 것은 보인다. 전에 손잡이까지 고른 줄은 바꾸기 전까지 그 배율
    function 문짝칸() {
      const 표 = Q.모양들(o.분류).filter((m) => m.이름 === st.문짝 || (Q.품목에맞나(m, o.품목명) && !Q.숨겼나(o.분류, m.이름, o.품목명)));
      return '<div class="qsd-h">' + (종류 === '싱크대' || 종류 === '하부장' ? '싱크대 · 아일랜드 모양' : '문짝 모양') + '<small>' + esc(st.문짝) + ' ×' + Q.배율글(지금배율()) + '</small></div>' +
        '<div class="qsd-strip" role="group" data-rail="문짝" aria-label="문짝 모양">' + 표.map((m) => '<button type="button" data-k="문짝" data-v="' + esc(m.이름) + '" aria-pressed="' + (st.문짝 === m.이름) + '">' +
          Q.그림(o.분류, m.이름, { w: 44, h: 66, 강조: m.배율 > 1 }) + '<span>' + esc(m.이름) + '</span><small>×' + Q.배율글(세트 && S.옆보임(st) ? S.세트배율(o.분류, m.이름, st) : m.배율) + '</small></button>').join('') +
        '<a href="shape_new.html?kind=' + encodeURIComponent('가구') + '&item=' + encodeURIComponent(o.품목명) + '" target="_blank" rel="noopener">＋ 새 문짝<br>사진으로</a></div>';
    }
    // 싱크대에 이어진 아일랜드 생김새 10가지 (12/23 사장님). 고르면 붙은 식탁이 되고 배치도 그 모양으로
    function 이음칸() {
      const 고른 = st.식탁 === '붙은' ? st.이음 : '', 표 = Q.더모양.아일랜드.filter((m) => !m.섬 && (m.이름 === 고른 || !Q.숨겼나('가구', m.이름, '싱크대')));
      return !표.length ? '' : '<div class="qsd-h">싱크대에 이어진 아일랜드' + (고른 ? '<small>' + esc(고른) + '</small>' : '') + '</div><div class="qsd-strip" role="group" data-rail="이음" aria-label="싱크대에 이어진 아일랜드">' +
        표.map((m) => '<button type="button" data-k="이음" data-v="' + esc(m.이름) + '" aria-pressed="' + (고른 === m.이름) + '">' + Q.그림('아일랜드', m.이름, { w: 72, h: 72, 강조: true }) + '<span>' + esc(m.이름) + '</span></button>').join('') + '</div>';
    }
    // 정해진 생김새라 문짝 수·거울 칸을 안 고르는 모양
    const 정한모양 = () => { const m = Q.모양들(o.분류).find((x) => x.이름 === st.문짝); return m && m.품목들 && m.그림 ? m.품목들[0] : ''; };
    const 배치맞춤 = (배치) => { if ((배치 === '일자') !== (st.배치 === '일자')) { st.배치 = 배치; st.꺾1 = 0; st.꺾2 = 0; st.문수 = 0; } };
    // 싱크대: 배치 → 길이 → 식탁 → 큰 장. 길이를 나눠도 앞면 길이(금액)는 그대로다
    function 싱크칸() {
      const 옆 = 지금() || {}, 꺾수 = 옆.배치 === 'ㄷ자' ? 2 : 옆.배치 === 'ㄱ자' ? 1 : 0;
      const 최대꺾 = (i) => Math.min(4, st.폭 - 0.5 - (꺾수 === 2 ? 옆['꺾' + (3 - i)] : 0));
      const 목록 = (i) => Array.from({ length: Math.floor(최대꺾(i) * 2 + 1e-6) }, (_, n) => (n + 1) / 2);
      const 좌우 = 옆.뒤집기 ? ['오른쪽', '왼쪽'] : ['왼쪽', '오른쪽'];
      let H = '<div class="qsd-h">벽에 붙은 싱크대</div><div class="qsd-g three">' + S.배치표.map((t) => 단추('배치', t.이름, t.글, (옆.배치 || '일자') === t.이름)).join('') + '</div>';
      if (st.배치 !== '일자' && !꺾수) H += '<p class="qsd-note">앞면 길이가 짧아서 ' + st.배치 + '로 나눌 수 없어요. 길이를 늘려 주세요.</p>';
      if (꺾수 && !o.폭고정) for (let i = 1; i <= 꺾수; i++) H += 길이눈금('꺾' + i, 꺾수 === 2 ? 좌우[i - 1] + ' 꺾인 쪽' : '꺾인 쪽', 목록(i), 옆['꺾' + i]);
      if (꺾수) H += '<p class="qsd-note">가운데 벽 ' + (st.폭 - 옆.꺾1 - (옆.꺾2 || 0)) + 'm + 꺾인 쪽 ' + 옆.꺾1 + 'm' + (옆.꺾2 ? ' + ' + 옆.꺾2 + 'm' : '') + ' = 앞면 ' + st.폭 + 'm. 나누기만 해서 금액은 그대로예요.</p>';
      if (종류 !== '상부장') {
        if (섬()) H += '<p class="qsd-note">아일랜드 몫은 모양 배율에 들어 있어요. 앞면 길이에는 벽 쪽 싱크대만 넣어 주세요.</p>';
        else if (옛식탁) H += 고르기('식탁', '아일랜드 · 식탁', S.식탁표) + 이음칸();
        if (st.식탁 !== '없음') H += 길이눈금('식탁폭', '식탁 길이', S.식탁폭들, st.식탁폭);
        if (st.식탁 === '붙은' || st.식탁 === '섬') H += '<p class="qsd-note">식탁은 주방 쪽 앞면, 뒷판, 보이는 옆판을 따로 더해요. 문짝 모양 배율은 주방 쪽 문짝에만 곱해요. 앞면 길이에는 넣지 마세요.</p>';
        H += '<div class="qsd-h">큰 장</div><div class="qsd-g">' + S.큰장표.map((t) => 단추(t.이름, st[t.이름] ? '0' : '1', t.이름 + (st[t.이름] ? ' 있음' : ' 없음'), st[t.이름])).join('') + '</div>';
        if (st.냉장고장 || st.키큰장) H += '<p class="qsd-note">' + S.큰장표.filter((t) => st[t.이름]).map((t) => t.이름 + '은 ' + (t.이름 === t.품목 ? '냉장고장' : '주방 수납장') + ' 품목').join(', ') + '으로 따로 계산해요. 넣으면 그 품목도 같이 체크돼요.</p>';
      }
      if (섬() || S.모양있음(옆)) H += '<div class="qsd-h">방향</div><div class="qsd-g">' + 단추('뒤집기', '0', '이대로', !st.뒤집기) + 단추('뒤집기', '1', '좌우 뒤집기', st.뒤집기) + '</div>';
      return H;
    }
    function 그리기() {
      const 가림 = 장인가 ? {} : S.끝가림(보이는());
      const 양쪽 = st.왼 !== '없음' && st.오른 !== '없음';
      const 옆 = 지금() || {}, n = 문수(), 자리 = Math.min(st.거울자리, n - 1), 최대 = S.최대문수(st.폭 - (옆.꺾1 || 0) - (옆.꺾2 || 0), st);
      const 문수들 = Array.from({ length: Math.max(12, n) }, (_, i) => i + 1);   // 12짝까지 (12/23 사장님). 한 짝이 20cm 가 안 되면 못 누른다
      $('.qsd-body').innerHTML =
        '<div class="qsd-h">' + (장인가 ? '앞면 폭' : '앞면 길이 (벽 쪽 모두 더해서)') + '<output>' + st.폭 + 'm</output></div>' +
        (o.폭고정 ? '<p class="qsd-note">이 품목은 평형에 맞춰 폭이 정해져 있어요.</p>'
          : '<div class="qsd-rail" role="group" data-rail="폭" aria-label="앞면 폭">' + 폭목록.map((v) => 단추('폭', v, v + 'm', st.폭 === v)).join('') + '</div>') +
        (정한모양() === '냉장고장' || 정한모양() === '싱크대' ? '' : '<div class="qsd-h">' + (옆.꺾1 ? '가운데 벽' : '앞면') + ' 문짝 수</div><div class="qsd-g four">' + 문수들.map((v) => 단추('문수', v, v + '짝', n === v).replace('<button', v > 최대 ? '<button disabled' : '<button')).join('') + '</div>' +
        (최대 < 12 ? '<p class="qsd-note">이 폭에서는 ' + 최대 + '짝까지 돼요. 문짝 한 짝을 20cm보다 좁게는 안 만들어요.</p>' : '')) +
        문짝칸() +
        (정한모양() === '냉장고장' ? '<p class="qsd-note">이 모양의 3D 그림은 보통 크기로 정해져 있어요. 금액은 고른 앞면 폭으로 계산해요.</p>' : '') +
        (장인가 ? '' : 싱크칸()) +
        (가림.왼 ? '' : 옆고르기('왼', 장인가 ? '왼쪽 옆면' : '왼쪽 끝 옆판')) + (가림.오른 ? '' : 옆고르기('오른', 장인가 ? '오른쪽 옆면' : '오른쪽 끝 옆판')) +
        (장인가 && 정한모양() !== '냉장고장' ? 고르기('거울칸', '앞면 거울 칸', S.거울표) : '') +
        (st.거울칸 === '없음' || 정한모양() === '냉장고장' ? '' : '<div class="qsd-h">거울을 넣을 칸 (왼쪽부터)</div><div class="qsd-g four">' +
          Array.from({ length: n }, (_, i) => 단추('거울자리', i, (i + 1) + '번째', 자리 === i)).join('') + '</div>') +
        '<p class="qsd-note">' + (장인가 ? '높이 2.3m, 옆면 폭 65cm, 칸 깊이 30cm로 계산해요. 거울 칸은 그림에만 나오고 금액은 바뀌지 않아요.'
          : '보통 싱크대 크기로 계산해요. ' + (종류 === '하부장' ? '' : '상부장 높이 70cm · 깊이 32cm. ') + (종류 === '상부장' ? '' : '하부장 높이 82cm · 깊이 58cm.') + (섬() ? '' : st.식탁 === '섬' ? ' 아일랜드 깊이 80cm.' : st.식탁 === '붙은' ? ' 식탁 깊이 60cm.' : '')) + '</p>';
      $('.qsd-at').innerHTML = (양쪽 ? ['왼쪽', '앞', '오른쪽'] : ['비스듬히', '앞', '옆']).concat('가까이').map((v) => '<button type="button" data-at="' + v + '">' + v + (v === '비스듬히' || v === '가까이' ? '' : '에서') + '</button>').join('');
      const 돈 = o.금액(st.폭, 지금(), 고른문());
      $('.qsd-sum').innerHTML = '<span>앞면 ' + won(돈.앞면) + (돈.옆면 ? '<br>' + (장인가 ? '옆면' : '옆판 · 식탁') + ' +' + won(돈.옆면) : '') + '</span><b>' + won(돈.앞면 + 돈.옆면) + '</b>';
    }
    function 눈금가운데(부드럽게, 어느) {
      dim.querySelectorAll('[data-rail]').forEach((r) => { if (!어느 || r.dataset.rail === 어느) 하나가운데(r, 부드럽게); });
    }
    function 하나가운데(r, 부드럽게) {
      const b = r.querySelector('[aria-pressed=true]');
      if (b) r.scrollTo({ left: b.offsetLeft - r.offsetLeft + b.offsetWidth / 2 - r.clientWidth / 2, behavior: 부드럽게 ? 'smooth' : 'instant' });
    }

    function 다시그리기() {
      if (닫힘) return;
      const 틀 = $('.qsd-scroll'), y = 틀.scrollTop;
      그리기(); 눈금가운데(false);
      틀.scrollTop = y;
    }
    // [＋ 새 문짝] 은 새 탭에서 만든다. 돌아오면 만든 모양을 받아 목록에 보인다
    const 돌아옴 = () => { if (document.visibilityState === 'visible') window.ShapePick.새모양받기().then(다시그리기); };
    document.addEventListener('visibilitychange', 돌아옴);

    function 닫기() {
      닫힘 = true;
      document.removeEventListener('visibilitychange', 돌아옴);
      if (화면) 화면.끄기();
      document.removeEventListener('keydown', 키);
      dim.remove();
    }
    const 키 = (e) => { if (e.key === 'Escape') 닫기(); };
    document.addEventListener('keydown', 키);

    // 마우스로도 눈금을 끌 수 있게 (손가락은 원래 밀린다). 끌다가 놓은 자리의 단추는 안 눌린다
    let 끌기 = null, 움직임 = false;
    dim.addEventListener('pointerdown', (e) => {
      const r = e.target.closest('[data-rail]');
      움직임 = false;
      끌기 = r && e.pointerType === 'mouse' ? { r: r, x: e.clientX, 왼: r.scrollLeft } : null;
    });
    dim.addEventListener('pointermove', (e) => {
      if (!끌기) return;
      const d = e.clientX - 끌기.x;
      if (Math.abs(d) > 5) { 움직임 = true; 끌기.r.classList.add('drag'); }
      if (움직임) 끌기.r.scrollLeft = 끌기.왼 - d;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => dim.addEventListener(n, () => {
      if (끌기) { 끌기.r.classList.remove('drag'); 끌기 = null; }
    }));

    dim.addEventListener('click', (e) => {
      if (움직임) { 움직임 = false; return; }
      if (e.target === dim || e.target.closest('.qsd-x')) { 닫기(); return; }
      if (e.target.closest('.qsd-set')) {
        window.ShapeSet.열기({ 품목명: o.품목명, 닫음: (바뀜) => { if (바뀜) 다시그리기(); } });
        return;
      }
      if (e.target.closest('.ok')) { const v = 지금(), 문 = 고른문(); 닫기(); o.고름(st.폭, v, 문); return; }
      if (e.target.closest('.off')) { const 문 = 고른문() || (st.한배율 ? { 모양: st.문짝 } : null); 닫기(); o.고름(st.폭, null, 문); return; }
      const at = e.target.closest('[data-at]');
      if (at) { if (화면) 화면.시점(at.dataset.at); return; }
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const k = b.dataset.k, v = b.dataset.v, 앞눈금 = {};
      dim.querySelectorAll('[data-rail]').forEach((r) => { 앞눈금[r.dataset.rail] = r.scrollLeft; });
      const 켜기 = k === '뒤집기' || k === '냉장고장' || k === '키큰장';
      st[k] = 켜기 ? v === '1' : ['폭', '거울자리', '문수', '꺾1', '꺾2', '식탁폭'].indexOf(k) >= 0 ? Number(v) : v;
      if (k === '문짝') { 문바뀜 = true; if (정한모양() === '냉장고장') st.거울칸 = '없음'; if (섬()) { st.식탁 = '없음'; st.이음 = ''; 배치맞춤(섬().배치); } }
      if (세트 && (k === '문짝' || k === '왼' || k === '오른')) { 문바뀜 = st.한배율 = true; 세트맞춤(); }
      if (k === '이음') {
        if (st.식탁 !== '붙은') { st.식탁 = '붙은'; st.식탁폭 = Math.max(2, st.식탁폭); }
        배치맞춤(Q.섬모양(v).배치);
      }
      if (k === '배치') { st.꺾1 = 0; st.꺾2 = 0; st.문수 = 0; }   // 길이에 맞춰 다시 나눈다
      if (k === '폭' || k === '꺾1' || k === '꺾2') st.문수 = 0;   // 폭을 바꾸면 문짝 수는 폭에 맞춰 다시
      그리기();
      dim.querySelectorAll('[data-rail]').forEach((r) => { if (앞눈금[r.dataset.rail] == null) 하나가운데(r, false); else r.scrollLeft = 앞눈금[r.dataset.rail]; });
      if (b.closest('[data-rail]')) { 눈금가운데(true, k); if (k === '폭') ['꺾1', '꺾2'].forEach((x) => 눈금가운데(false, x)); }
      const 다시 = [...dim.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k && (켜기 && k !== '뒤집기' || x.dataset.v === v));
      if (다시) 다시.focus({ preventScroll: true });
      if (화면) {
        화면.그리기(장());
        // 무엇을 바꿔도 장 전체가 보이는 기본 크기로 (12/23 사장님). 옆면은 방금 고른 쪽에서
        화면.시점((k === '왼' || k === '오른') && st.왼 !== '없음' && st.오른 !== '없음' ? (k === '왼' ? '왼쪽' : '오른쪽') : '비스듬히');
      }
    });

    그리기();
    눈금가운데(false);
    window.QuoteSide3D.보기($('.qsd-view'), 장()).then((v) => {
      if (닫힘) { v.끄기(); return; }
      화면 = v;
      화면.그리기(장());   // 불러오는 사이에 고른 것
    }).catch(() => {
      if (!닫힘) $('.qsd-view').innerHTML = '<p>이 기기에서는 3D 그림을 열 수 없어요. 옆면은 아래에서 그대로 고를 수 있어요.</p>';
    });
  }

  window.QuoteSidePick = { 버튼그리기: 버튼그리기, 열기: 열기 };
})();
