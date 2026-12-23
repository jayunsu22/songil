/* 🧊 붙박이장 옆면 고르기 창 (2026-12-23 사장님). 방문견적(quote_pro.js)에서 앞면 폭으로 재는 장에만 나온다.
   위에 3D 그림, 아래에서 앞면 폭(1~5m, 옆으로 미는 눈금)·보이는 옆면·거울 칸·문짝 수를 고른다. 금액 규칙은 quote_side.js.
   QuoteSidePick.버튼글(옆면, 더한금액, 종류) = 고르기 버튼 안 글
   QuoteSidePick.열기({ 품목명, 종류, 폭, 최대폭, 폭고정, 문짝, 손잡이, 문짝설계, 손잡이설계, 옆면,
     금액: (폭, 옆면) => { 앞면, 옆면 }, 고름: (폭, 옆면 | null) => {} }) */
(function () {
  const S = window.QuoteSide;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';

  const css = `
.qsd-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:4px 10px;border:1px solid #d0d4da;border-radius:10px;background:#fff;font:inherit;font-size:13px;color:#6b7280;cursor:pointer;text-align:left}
.qsd-btn.on{color:#1c1e21;border-color:#1e40af}
.qsd-btn small{color:#1e40af;font-weight:700;white-space:nowrap}
.qsd-dim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483600;display:flex;align-items:flex-end;justify-content:center}
.qsd-sheet{background:#f6f7f9;color:#1c1e21;width:100%;max-width:560px;height:94vh;height:94dvh;border-radius:16px 16px 0 0;overflow:hidden;display:flex;flex-direction:column;word-break:keep-all}
.qsd-sheet button{font:inherit;color:inherit;cursor:pointer}
.qsd-top{display:flex;justify-content:space-between;align-items:center;padding:4px 4px 4px 14px}
.qsd-top b{font-size:16px}
.qsd-x{min-width:44px;min-height:44px;border:0;background:none;font-size:22px}
.qsd-view{position:relative;flex:0 0 36%;background:#bdb6ab;overflow:hidden}
.qsd-view p{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:20px;text-align:center;font-size:14px;color:#3f3a33}
.qsd-at{display:flex;gap:6px;padding:8px 12px;background:#2a2723}
.qsd-at button{flex:1;min-height:44px;border:0;border-radius:22px;background:#fff;color:#211e1b;font-size:14px;font-weight:700}
.qsd-body{flex:1;min-height:0;overflow:auto;overflow-x:hidden;padding:4px 14px 16px}
.qsd-h{display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 6px;font-size:14px;font-weight:700}
.qsd-h output{font-size:22px;color:#1e40af}
.qsd-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.qsd-g.four{grid-template-columns:repeat(4,minmax(0,1fr))}
.qsd-g button{min-height:48px;padding:6px 4px;border:1px solid #d0d4da;border-radius:10px;background:#fff;font-size:14px;line-height:1.3}
.qsd-g button[aria-pressed=true]{border:2px solid #2563eb;background:#eff4ff;font-weight:700}
.qsd-rail{display:flex;overflow-x:auto;overscroll-behavior-x:contain;margin:0 -14px;padding:0 calc(50% - 30px) 6px;scrollbar-width:none;cursor:grab;-webkit-mask:linear-gradient(90deg,transparent,#000 28px calc(100% - 28px),transparent);mask:linear-gradient(90deg,transparent,#000 28px calc(100% - 28px),transparent)}
.qsd-rail::-webkit-scrollbar{display:none}
.qsd-rail.drag{cursor:grabbing;user-select:none}
.qsd-rail button{flex:none;position:relative;width:88px;height:72px;padding:28px 0 0;border:0;font-size:17px;background:linear-gradient(#cbd0d8,#cbd0d8) 0 17px/100% 4px no-repeat}
.qsd-rail button:first-child{background-position:44px 17px;background-size:44px 4px}
.qsd-rail button:last-child{background-size:44px 4px}
.qsd-rail button:only-child{background:none}
.qsd-rail button::before{content:"";position:absolute;left:50%;top:8px;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:#fff;border:3px solid #6b7280;box-sizing:border-box}
.qsd-rail button[aria-pressed=true]{color:#1e40af;font-weight:700;font-size:20px}
.qsd-rail button[aria-pressed=true]::before{background:#2563eb;border-color:#2563eb;transform:scale(1.3)}
.qsd-note{margin:12px 0 0;font-size:13px;color:#4b5563}
.qsd-foot{padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e3e5e9}
.qsd-sum{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:14px;margin-bottom:8px}
.qsd-sum b{font-size:19px;white-space:nowrap}
.qsd-go{display:grid;grid-template-columns:1fr 2fr;gap:8px}
.qsd-go button{min-height:50px;border-radius:12px;border:1px solid #d0d4da;background:#fff;font-weight:700}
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

  function 버튼글(옆면, 더한금액, 종류) {
    스타일();
    const 글 = S.글들(옆면);
    if (!글.length) return 종류 && 종류 !== '장' ? '🧊 3D · 옆면 넣기' : '🧊 3D · 옆면 · 거울 넣기';
    return '🧊 <span>' + 글.map(esc).join('<br>') + '</span>' + (더한금액 ? '<small>+' + won(더한금액) + '</small>' : '');
  }

  function 열기(o) {
    스타일();
    const 처음 = o.옆면 || {}, 종류 = o.종류 || '장', 장인가 = 종류 === '장', 규격 = S.규격[종류];
    // 처음 여는 장은 오른쪽 옆면(선반 + 거울 칸 + 아래 문, 싱크대는 옆판)을 미리 보여 준다 - [이대로 넣기] 를 눌러야 들어간다
    const st = {
      폭: Number(o.폭) || 1,
      왼: 처음.왼 || '없음', 오른: o.옆면 ? 처음.오른 || '없음' : 장인가 ? '사진' : '평평',
      거울칸: 처음.거울칸 || '없음', 거울자리: 처음.거울자리 || 0, 문수: 처음.문수 || 0,
    };
    const 폭목록 = S.폭들.filter((v) => v <= (o.최대폭 || 5));
    if (폭목록.indexOf(st.폭) < 0) 폭목록.push(st.폭);
    폭목록.sort((a, b) => a - b);
    const 지금 = () => S.정리(st, st.폭, 종류);
    const 문수 = () => (지금() || {}).문수 || Math.min(S.최대문수(st.폭, st), S.기본문수(st.폭, 종류));
    const 장 = () => ({ 종류: 종류, 폭: st.폭, 문짝: o.문짝, 손잡이: o.손잡이, 문짝설계: o.문짝설계, 손잡이설계: o.손잡이설계, 옆면: 지금() || { 문수: 문수() } });

    const dim = document.createElement('div');
    dim.className = 'qsd-dim';
    dim.innerHTML = '<div class="qsd-sheet" role="dialog" aria-label="옆면 고르기">' +
      '<div class="qsd-top"><b>' + esc(o.품목명) + ' 옆면 고르기</b><button type="button" class="qsd-x" aria-label="닫기">✕</button></div>' +
      '<div class="qsd-view"><p>3D 그림을 불러오고 있어요…</p></div>' +
      '<div class="qsd-at"></div><div class="qsd-body"></div>' +
      '<div class="qsd-foot"><div class="qsd-sum"></div><div class="qsd-go"><button type="button" class="off">옆면 빼기</button><button type="button" class="ok">이대로 넣기</button></div></div></div>';
    document.body.appendChild(dim);
    const $ = (q) => dim.querySelector(q);
    let 화면 = null, 닫힘 = false;

    const 단추 = (k, v, 글, 켬) => '<button type="button" data-k="' + k + '" data-v="' + esc(v) + '" aria-pressed="' + !!켬 + '">' + esc(글) + '</button>';
    const 고르기 = (k, 제목, 표) => '<div class="qsd-h">' + 제목 + '</div><div class="qsd-g">' + 표.map((t) => 단추(k, t.이름, t.글, st[k] === t.이름)).join('') + '</div>';
    function 그리기() {
      const 양쪽 = st.왼 !== '없음' && st.오른 !== '없음';
      const n = 문수(), 자리 = Math.min(st.거울자리, n - 1), 최대 = S.최대문수(st.폭, st);
      const 문수들 = [1, 2, 3, 4, 5, 6, 8, 10].filter((v) => v <= 최대);
      if (문수들.indexOf(n) < 0) { 문수들.push(n); 문수들.sort((a, b) => a - b); }
      $('.qsd-body').innerHTML =
        '<div class="qsd-h">앞면 폭<output>' + st.폭 + 'm</output></div>' +
        (o.폭고정 ? '<p class="qsd-note">이 품목은 평형에 맞춰 폭이 정해져 있어요.</p>'
          : '<div class="qsd-rail" role="group" aria-label="앞면 폭">' + 폭목록.map((v) => 단추('폭', v, v + 'm', st.폭 === v)).join('') + '</div>') +
        고르기('왼', '왼쪽 옆면', 규격.옆면표) + 고르기('오른', '오른쪽 옆면', 규격.옆면표) +
        (장인가 ? 고르기('거울칸', '앞면 거울 칸', S.거울표) : '') +
        (st.거울칸 === '없음' ? '' : '<div class="qsd-h">거울을 넣을 칸 (왼쪽부터)</div><div class="qsd-g four">' +
          Array.from({ length: n }, (_, i) => 단추('거울자리', i, (i + 1) + '번째', 자리 === i)).join('') + '</div>') +
        '<div class="qsd-h">앞면 문짝 수</div><div class="qsd-g four">' + 문수들.map((v) => 단추('문수', v, v + '짝', n === v)).join('') + '</div>' +
        '<p class="qsd-note">' + (장인가 ? '높이 2.3m, 옆면 폭 65cm, 칸 깊이 30cm로 계산해요. 거울 칸은 그림에만 나오고 금액은 바뀌지 않아요.'
          : '보통 싱크대 크기로 계산해요. ' + (종류 === '하부장' ? '' : '상부장 높이 70cm · 깊이 32cm. ') + (종류 === '상부장' ? '' : '하부장 높이 82cm · 깊이 58cm.')) + '</p>';
      $('.qsd-at').innerHTML = (양쪽 ? ['왼쪽', '앞', '오른쪽'] : ['비스듬히', '앞', '옆']).map((v) => '<button type="button" data-at="' + v + '">' + v + (v === '비스듬히' ? '' : '에서') + '</button>').join('');
      const 돈 = o.금액(st.폭, 지금());
      $('.qsd-sum').innerHTML = '<span>앞면 ' + won(돈.앞면) + (돈.옆면 ? '<br>옆면 +' + won(돈.옆면) : '') + '</span><b>' + won(돈.앞면 + 돈.옆면) + '</b>';
    }
    function 눈금가운데(부드럽게) {
      const r = $('.qsd-rail'), b = r && r.querySelector('[aria-pressed=true]');
      if (b) r.scrollTo({ left: b.offsetLeft - r.offsetLeft + b.offsetWidth / 2 - r.clientWidth / 2, behavior: 부드럽게 ? 'smooth' : 'instant' });
    }

    function 닫기() {
      닫힘 = true;
      if (화면) 화면.끄기();
      document.removeEventListener('keydown', 키);
      dim.remove();
    }
    const 키 = (e) => { if (e.key === 'Escape') 닫기(); };
    document.addEventListener('keydown', 키);

    // 마우스로도 눈금을 끌 수 있게 (손가락은 원래 밀린다). 끌다가 놓은 자리의 단추는 안 눌린다
    let 끌기 = null, 움직임 = false;
    dim.addEventListener('pointerdown', (e) => {
      const r = e.target.closest('.qsd-rail');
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
      if (e.target.closest('.ok')) { const v = 지금(); 닫기(); o.고름(st.폭, v); return; }
      if (e.target.closest('.off')) { 닫기(); o.고름(st.폭, null); return; }
      const at = e.target.closest('[data-at]');
      if (at) { if (화면) 화면.시점(at.dataset.at); return; }
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const k = b.dataset.k, v = b.dataset.v, 앞눈금 = $('.qsd-rail') ? $('.qsd-rail').scrollLeft : 0;
      st[k] = k === '폭' || k === '거울자리' || k === '문수' ? Number(v) : v;
      if (k === '폭') st.문수 = 0;   // 폭을 바꾸면 문짝 수는 폭에 맞춰 다시
      그리기();
      if ($('.qsd-rail')) $('.qsd-rail').scrollLeft = 앞눈금;
      if (k === '폭') 눈금가운데(true);
      const 다시 = [...dim.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k && x.dataset.v === v);
      if (다시) 다시.focus({ preventScroll: true });
      if (화면) {
        화면.그리기(장());
        if (k === '왼' || k === '오른') 화면.시점(st.왼 !== '없음' && st.오른 !== '없음' ? (k === '왼' ? '왼쪽' : '오른쪽') : '비스듬히');
        if (k === '거울칸' || k === '거울자리') 화면.시점('앞');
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

  window.QuoteSidePick = { 버튼글: 버튼글, 열기: 열기 };
})();
