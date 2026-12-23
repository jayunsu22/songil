/* 🚪 문 모양 그림 고르기 (2026-12-13 사장님): 사진은 각도가 다 달라서, 단순한 그림 12가지 중에서 고른다.
   방문견적(quote_pro.js)·견적요청 작성(quote_request.js) 둘 다 쓴다. 그림·배율은 quote_shapes.js 한 곳.
   판넬문(사각 몰딩 판넬·6판 판넬)을 고르면 [판넬 그대로] / [MDF로 막고 시공] 을 고른다 - 금액은 같다.
   12/22 가구(문짝 × 손잡이)·샤시도 같은 창으로.
   ShapePick.버튼글(분류, 모양, mdf, 손잡이) = 고르기 버튼 안에 넣을 HTML
   ShapePick.열기({ 분류, 모양, mdf, 손잡이, 고름: (모양 | '', { mdf, 손잡이 }) => {} }) = 아래에서 올라오는 고르기 창
   12/23 사장님이 '새 모양 추가'(shape_new.html)로 넣은 모양도 서버 목록(shape-list)에서 받아 같이 보인다 (폰에도 저장해 둠). */
(function () {
  const Q = window.QuoteShapes;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 새 모양 목록: 폰에 저장해 둔 것을 먼저 넣고(바로 그림이 보이게), 서버 것으로 새로 고친다 */
  const 새모양키 = 'quote_shapes_custom_v1';
  const 목록주소 = 'https://primary-production-a6fa.up.railway.app/webhook/shape-list';
  try { Q.새모양넣기(JSON.parse(localStorage.getItem(새모양키) || '[]')); } catch (e) { /* 처음 */ }
  function 새모양받기() {
    if (typeof fetch !== 'function') return Promise.resolve(0);
    return fetch(목록주소).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !Array.isArray(j.모양들)) return 0;
      try { localStorage.setItem(새모양키, JSON.stringify(j.모양들)); } catch (e) { /* 가득 참 */ }
      return Q.새모양넣기(j.모양들);
    }).catch(() => 0);
  }
  새모양받기();
  // 새 모양 넣는 창(다른 탭)에서 돌아오면 다시 받는다
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') 새모양받기(); });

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
.spk-grid.two{grid-template-columns:repeat(2,1fr)}
.spk-it{border:1px solid #e3e5e9;border-radius:12px;background:#fff;padding:6px 2px;display:flex;flex-direction:column;align-items:center;gap:1px;cursor:pointer;font:inherit;min-height:120px}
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
.spk-new{position:absolute;top:4px;right:4px;font-size:10px;font-weight:800;color:#fff;background:#7c3aed;border-radius:8px;padding:1px 6px}
.spk-add{display:block;margin:4px 0 12px;padding:12px;border:1px dashed #7c3aed;border-radius:12px;color:#7c3aed;font-weight:700;text-align:center;text-decoration:none;font-size:14px}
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

  // 고르기 버튼 안 글: 분류 '문'·'샤시'·가구(가구·싱크대·화장대). 가구는 문짝 · 손잡이
  function 버튼글(분류, 모양, mdf, 손잡이) {
    if (!모양) return (분류 === '샤시' ? '🪟' : 분류 === '문' ? '🚪' : '🗄') + ' 모양 고르기';
    const 이름 = Q.지금이름(분류, 모양);
    const 판 = 분류 === '문' && !!mdf && Q.MDF가능('문', 이름);
    const 손 = Q.손잡이있음(분류) ? 손잡이 : '';
    const 그림 = 분류 === '샤시' ? Q.그림('샤시', 이름, { w: 42, h: 30 }) : Q.그림(분류, 이름, { w: 20, h: 32, mdf: 판, 손잡이: 손 });
    return 그림 + '<span>' + esc(이름) + (판 ? ' · MDF' : '') + (손 ? ' · ' + esc(손) : '') + '</span><small>×' +
      Q.배율글(Q.배율(분류, 이름, 손)) + '</small>';
  }

  // 3단계 그림 (지금 문 → MDF로 막기 → 필름 마감)
  function 단계글(모양) {
    const g = Q.MDF단계그림(모양, 40, 72);
    if (!g.length) return '';
    const 칸 = (svg, t) => '<div>' + svg + t + '</div>';
    return '<div class="spk-steps">' + 칸(g[0], '① 지금 문') + '<i>→</i>' + 칸(g[1], '② MDF로 막기') + '<i>→</i>' + 칸(g[2], '③ 필름 마감') + '</div>';
  }

  // 줄마다 제목 (문: 유리 없는 문 / 작은 유리 / 넓은 유리, 샤시: 일반 / 시스템 / 상가). 묶음 없는 분류는 한 덩어리
  function 묶음들(분류) {
    const out = [];
    Q.모양들(분류).forEach((m) => {
      const 이름 = m.묶음 || '';
      let g = out.find((x) => x.이름 === 이름);
      if (!g) out.push(g = { 이름: 이름, 모양: [] });
      g.모양.push(m);
    });
    return out;
  }

  function 칸글(분류, m) {
    const 그림 = 분류 === '샤시' ? Q.그림('샤시', m.이름, { w: 120, h: 86 }) : Q.그림(분류, m.이름, { w: 44, h: 분류 === '문' ? 80 : 66 });
    return '<button type="button" class="spk-it" style="position:relative" data-m="' + esc(m.이름) + '">' + (m.새 ? '<i class="spk-new">새</i>' : '') + 그림 +
      '<b>' + esc(m.이름) + '</b><span>' + esc(m.설명) + '</span><small>×' + Q.배율글(m.배율) + '</small></button>';
  }

  /* o = { 분류 ('문' 기본), 모양, mdf, 손잡이, 고름: (모양 | '', { mdf, 손잡이 }) => {} } */
  function 열기(o) {
    스타일();
    const 분류 = o.분류 || '문';
    const 가구 = Q.손잡이있음(분류);
    const 샤시 = 분류 === '샤시';
    let 모양 = Q.지금이름(분류, o.모양 || '');
    let mdf = !!o.mdf;
    let 손잡이 = 가구 ? (o.손잡이 || '') : '';
    const 제목 = 분류 === '문' ? '문 모양 고르기' : 샤시 ? '샤시 모양 고르기' : Q.분류글(분류) + ' 문짝·손잡이 고르기';
    const dim = document.createElement('div');
    dim.className = 'spk-dim';
    dim.innerHTML = '<div class="spk-sheet" role="dialog" aria-label="' + esc(제목) + '">' +
      '<div class="spk-top"><b>' + esc(제목) + '</b><button type="button" class="spk-x" aria-label="닫기">×</button></div>' +
      (가구 ? '<div class="spk-group">① 문짝 모양</div>' : '') +
      묶음들(분류).map((g) => (g.이름 ? '<div class="spk-group">' + esc(g.이름) + '</div>' : '') +
        '<div class="spk-grid' + (샤시 ? ' two' : '') + '">' + g.모양.map((m) => 칸글(분류, m)).join('') + '</div>').join('') +
      (가구 ? '<div class="spk-group">② 손잡이 모양</div><div class="spk-grid">' + Q.손잡이표.map((h) =>
        '<button type="button" class="spk-it spk-h" data-h="' + esc(h.이름) + '">' + Q.손잡이그림(h.이름, 44, 66) +
        '<b>' + esc(h.이름) + '</b><span>' + esc(h.설명) + '</span><small>×' + Q.배율글(h.배율) + '</small></button>').join('') + '</div>' +
        '<div class="spk-mdf spk-sum" hidden></div>' : '') +
      (샤시 ? '<div class="spk-mdf spk-rail" hidden><b style="font-size:13px">가운데 레일까지 시공</b>' + Q.레일그림(300, 120) +
        '<p>바깥창과 안쪽창 사이 가운데 레일까지 필름을 붙여요. \'일반 2중창\'은 레일은 빼고 창만 해요.</p></div>' : '') +
      (분류 === '문' ? '<div class="spk-mdf spk-panel" hidden><b style="font-size:13px">판넬 작업 방법</b>' +
        '<div class="spk-two"><button type="button" data-mdf="0">판넬 그대로<small>홈마다 필름</small></button>' +
        '<button type="button" data-mdf="1">MDF로 막고 시공<small>자재+작업 포함 · 같은 금액</small></button></div>' +
        '<div class="spk-stepbox"></div><p>' + esc(Q.MDF글) + '</p></div>' : '') +
      '<a class="spk-add" href="shape_new.html?kind=' + encodeURIComponent(가구 ? '가구' : 분류) + '" target="_blank" rel="noopener">＋ 여기 없는 모양 새로 넣기 (사진으로)</a>' +
      '<button type="button" class="spk-ok">이 모양으로</button>' +
      '<button type="button" class="spk-clear">모양 지우기</button></div>';
    document.body.appendChild(dim);
    const 닫기 = () => dim.remove();
    const 그리기 = () => {
      dim.querySelectorAll('.spk-it[data-m]').forEach((b) => { b.classList.toggle('on', b.dataset.m === 모양); b.setAttribute('aria-pressed', b.dataset.m === 모양); });
      dim.querySelectorAll('.spk-it[data-h]').forEach((b) => { b.classList.toggle('on', b.dataset.h === 손잡이); b.setAttribute('aria-pressed', b.dataset.h === 손잡이); });
      const 판넬칸 = dim.querySelector('.spk-panel');
      if (판넬칸) {
        const 판넬 = Q.MDF가능('문', 모양);
        판넬칸.hidden = !판넬;
        if (판넬) {
          dim.querySelector('.spk-stepbox').innerHTML = 단계글(모양);
          dim.querySelectorAll('.spk-two button').forEach((b) => b.classList.toggle('on', (b.dataset.mdf === '1') === mdf));
        }
      }
      const 레일칸 = dim.querySelector('.spk-rail');
      if (레일칸) 레일칸.hidden = 모양 !== '일반 2중창 + 레일';
      const 합칸 = dim.querySelector('.spk-sum');
      if (합칸) {
        합칸.hidden = !모양;
        if (모양) {
          const 문짝b = Q.기본배율(분류, 모양), 손b = Q.손잡이배율(분류, 손잡이);
          합칸.innerHTML = '<b style="font-size:13px">고른 모양 (2짝 장으로 보기)</b><div style="display:flex;justify-content:center">' +
            Q.그림(분류, 모양, { two: true, 손잡이: 손잡이, w: 150, h: 113 }) + '</div><p style="text-align:center">' + esc(모양) +
            (손잡이 ? ' + ' + esc(손잡이) : '') + ' · 문짝 ×' + Q.배율글(문짝b) + (손잡이 ? ' × 손잡이 ×' + Q.배율글(손b) : '') +
            ' = <b>×' + String(Q.배율(분류, 모양, 손잡이)) + '</b></p>';
        }
      }
      dim.querySelector('.spk-ok').disabled = !모양;
    };
    dim.addEventListener('click', (e) => { if (e.target === dim) 닫기(); });
    dim.querySelector('.spk-x').addEventListener('click', 닫기);
    dim.querySelectorAll('.spk-it[data-m]').forEach((b) => b.addEventListener('click', () => { 모양 = b.dataset.m; 그리기(); }));
    dim.querySelectorAll('.spk-it[data-h]').forEach((b) => b.addEventListener('click', () => { 손잡이 = 손잡이 === b.dataset.h ? '' : b.dataset.h; 그리기(); }));
    dim.querySelectorAll('.spk-two button').forEach((b) => b.addEventListener('click', () => { mdf = b.dataset.mdf === '1'; 그리기(); }));
    dim.querySelector('.spk-ok').addEventListener('click', () => {
      닫기();
      o.고름(모양, { mdf: 분류 === '문' && Q.MDF가능('문', 모양) && mdf, 손잡이: 가구 && 모양 !== '오픈 선반' ? 손잡이 : '' });
    });
    dim.querySelector('.spk-clear').addEventListener('click', () => { 닫기(); o.고름('', { mdf: false, 손잡이: '' }); });
    그리기();
  }

  window.ShapePick = { 버튼글: 버튼글, 열기: 열기, 단계글: 단계글, 새모양받기: 새모양받기 };
})();
