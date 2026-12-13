/* 🚪 문 모양 그림 고르기 (2026-12-13 사장님): 사진은 각도가 다 달라서, 단순한 그림 12가지 중에서 고른다.
   방문견적(quote_pro.js)·견적요청 작성(quote_request.js) 둘 다 쓴다. 그림·배율은 quote_shapes.js 한 곳.
   판넬문(사각 몰딩 판넬·6판 판넬)을 고르면 [판넬 그대로] / [MDF로 막고 시공] 을 고른다 - 금액은 같다.
   ShapePick.버튼글(모양, mdf) = 고르기 버튼 안에 넣을 HTML
   ShapePick.열기({ 모양, mdf, 고름: (모양 | '', mdf) => {} }) = 아래에서 올라오는 고르기 창 */
(function () {
  const Q = window.QuoteShapes;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const css = `
.spk-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:2px 10px 2px 4px;border:1px solid #d0d4da;border-radius:10px;background:#fff;font:inherit;font-size:13px;color:#1c1e21;cursor:pointer}
.spk-btn svg{flex:none}
.spk-btn.empty{padding-left:10px;color:#6b7280}
.spk-btn small{color:#1e40af;font-weight:700}
.spk-dim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:flex-end;justify-content:center}
.spk-sheet{background:#f6f7f9;width:100%;max-width:520px;max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 12px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}
.spk-top{display:flex;justify-content:space-between;align-items:center}
.spk-top b{font-size:16px}
.spk-x{min-width:44px;min-height:44px;border:0;background:none;font-size:22px;cursor:pointer}
.spk-group{font-size:13px;font-weight:700;color:#374151;margin:4px 2px -4px}
.spk-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.spk-it{border:1px solid #e3e5e9;border-radius:12px;background:#fff;padding:6px 2px;display:flex;flex-direction:column;align-items:center;gap:1px;cursor:pointer;font:inherit;min-height:138px}
.spk-it.on{border:2px solid #2563eb}
.spk-it b{font-size:12px;line-height:1.2;text-align:center;word-break:keep-all}
.spk-it span{font-size:10px;color:#6b7280;text-align:center;word-break:keep-all}
.spk-it small{font-size:11px;font-weight:700;color:#1e40af}
.spk-mdf{background:#fff;border:1px solid #e3e5e9;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px}
.spk-mdf[hidden]{display:none}
.spk-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.spk-two button{border:1px solid #e3e5e9;border-radius:10px;background:#fff;min-height:52px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.spk-two button.on{border:2px solid #2563eb}
.spk-two button small{display:block;font-size:11px;font-weight:400;color:#6b7280}
.spk-steps{display:flex;align-items:center;justify-content:space-between;gap:2px}
.spk-steps>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;font-size:11px;font-weight:700}
.spk-steps i{font-style:normal;color:#2563eb;font-weight:700;font-size:18px}
.spk-mdf p{margin:0;font-size:12px;color:#374151}
.spk-ok{min-height:52px;border:0;border-radius:12px;background:#2563eb;color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer}
.spk-clear{min-height:44px;border:0;background:none;color:#6b7280;font:inherit;font-size:13px;cursor:pointer}
`;
  let 붙임 = false;
  function 스타일() {
    if (붙임) return;
    붙임 = true;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  function 버튼글(모양, mdf) {
    if (!모양) return '🚪 모양 고르기';
    const 이름 = Q.지금이름('문', 모양);
    return Q.문그림(이름, { w: 20, h: 36, mdf: !!mdf && Q.MDF가능('문', 이름) }) + '<span>' + esc(이름) +
      (mdf && Q.MDF가능('문', 이름) ? ' · MDF' : '') + '</span><small>×' + Q.배율글(Q.기본배율('문', 이름)) + '</small>';
  }

  // 3단계 그림 (지금 문 → MDF로 막기 → 필름 마감)
  function 단계글(모양) {
    const g = Q.MDF단계그림(모양, 40, 72);
    if (!g.length) return '';
    const 칸 = (svg, t) => '<div>' + svg + t + '</div>';
    return '<div class="spk-steps">' + 칸(g[0], '① 지금 문') + '<i>→</i>' + 칸(g[1], '② MDF로 막기') + '<i>→</i>' + 칸(g[2], '③ 필름 마감') + '</div>';
  }

  // 유리 없는 문 / 작은 유리 / 넓거나 많은 유리 (12/13 사장님) - 줄마다 제목
  function 묶음들() {
    const out = [];
    Q.모양들('문').forEach((m) => {
      const 이름 = m.묶음 || '';
      let g = out.find((x) => x.이름 === 이름);
      if (!g) out.push(g = { 이름: 이름, 모양: [] });
      g.모양.push(m);
    });
    return out;
  }

  function 열기(o) {
    스타일();
    let 모양 = Q.지금이름('문', o.모양 || '');
    let mdf = !!o.mdf;
    const dim = document.createElement('div');
    dim.className = 'spk-dim';
    dim.innerHTML = '<div class="spk-sheet" role="dialog" aria-label="문 모양 고르기">' +
      '<div class="spk-top"><b>문 모양 고르기</b><button type="button" class="spk-x" aria-label="닫기">×</button></div>' +
      묶음들().map((g) => '<div class="spk-group">' + esc(g.이름) + '</div><div class="spk-grid">' + g.모양.map((m) =>
        '<button type="button" class="spk-it" data-m="' + esc(m.이름) + '">' + Q.문그림(m.이름, { w: 44, h: 80 }) +
        '<b>' + esc(m.이름) + '</b><span>' + esc(m.설명) + '</span><small>×' + Q.배율글(m.배율) + '</small></button>').join('') + '</div>').join('') +
      '<div class="spk-mdf" hidden><b style="font-size:13px">판넬 작업 방법</b>' +
        '<div class="spk-two"><button type="button" data-mdf="0">판넬 그대로<small>홈마다 필름</small></button>' +
        '<button type="button" data-mdf="1">MDF로 막고 시공<small>자재+작업 포함 · 같은 금액</small></button></div>' +
        '<div class="spk-stepbox"></div><p>' + esc(Q.MDF글) + '</p></div>' +
      '<button type="button" class="spk-ok">이 모양으로</button>' +
      '<button type="button" class="spk-clear">모양 지우기</button></div>';
    document.body.appendChild(dim);
    const 닫기 = () => dim.remove();
    const 그리기 = () => {
      dim.querySelectorAll('.spk-it').forEach((b) => { b.classList.toggle('on', b.dataset.m === 모양); b.setAttribute('aria-pressed', b.dataset.m === 모양); });
      const 판넬 = Q.MDF가능('문', 모양);
      const box = dim.querySelector('.spk-mdf');
      box.hidden = !판넬;
      if (판넬) {
        dim.querySelector('.spk-stepbox').innerHTML = 단계글(모양);
        dim.querySelectorAll('.spk-two button').forEach((b) => b.classList.toggle('on', (b.dataset.mdf === '1') === mdf));
      }
      dim.querySelector('.spk-ok').disabled = !모양;
    };
    dim.addEventListener('click', (e) => { if (e.target === dim) 닫기(); });
    dim.querySelector('.spk-x').addEventListener('click', 닫기);
    dim.querySelectorAll('.spk-it').forEach((b) => b.addEventListener('click', () => { 모양 = b.dataset.m; 그리기(); }));
    dim.querySelectorAll('.spk-two button').forEach((b) => b.addEventListener('click', () => { mdf = b.dataset.mdf === '1'; 그리기(); }));
    dim.querySelector('.spk-ok').addEventListener('click', () => { 닫기(); o.고름(모양, Q.MDF가능('문', 모양) && mdf); });
    dim.querySelector('.spk-clear').addEventListener('click', () => { 닫기(); o.고름('', false); });
    그리기();
  }

  window.ShapePick = { 버튼글: 버튼글, 열기: 열기, 단계글: 단계글 };
})();
