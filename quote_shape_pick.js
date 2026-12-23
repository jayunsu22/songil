/* 🚪 문 모양 그림 고르기 (2026-12-13 사장님): 사진은 각도가 다 달라서, 단순한 그림 12가지 중에서 고른다.
   방문견적(quote_pro.js)·견적요청 작성(quote_request.js) 둘 다 쓴다. 그림·배율은 quote_shapes.js 한 곳.
   판넬문(사각 몰딩 판넬·6판 판넬)을 고르면 [판넬 그대로] / [MDF로 막고 시공] 을 고른다 - 금액은 같다.
   12/22 가구(문짝 × 손잡이)·샤시도 같은 창으로.
   ShapePick.버튼글(분류, 모양, mdf, 손잡이) = 고르기 버튼 안에 넣을 HTML
   ShapePick.열기({ 분류, 품목명, 모양, mdf, 손잡이, 고름: (모양 | '', { mdf, 손잡이 }) => {} }) = 아래에서 올라오는 고르기 창
   12/23 사장님이 '새 모양 추가'(shape_new.html)로 넣은 모양도 서버 목록(shape-list)에서 받아 같이 보인다 (폰에도 저장해 둠).
   12/23 [목록 정리]: 안 쓰는 모양·손잡이를 숨기고 다시 보이게 한다 (서버에 저장, 이미 낸 견적서 그림은 그대로). */
(function () {
  const Q = window.QuoteShapes;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 새 모양 목록: 폰에 저장해 둔 것을 먼저 넣고(바로 그림이 보이게), 서버 것으로 새로 고친다 */
  const 새모양키 = 'quote_shapes_custom_v1';
  const 목록주소 = 'https://primary-production-a6fa.up.railway.app/webhook/shape-list';
  try { Q.새모양넣기(JSON.parse(localStorage.getItem(새모양키) || '[]')); } catch (e) { /* 처음 */ }
  const 숨김키 = 'quote_shapes_hidden_v1';
  const 저장주소 = 목록주소.replace('shape-list', 'shape-save');
  let 설정id = '';
  try { const h = JSON.parse(localStorage.getItem(숨김키) || '{}'); 설정id = h.id || ''; Q.숨김넣기(h.숨김); } catch (e) { Q.숨김넣기({}); }
  function 숨김적기(숨김) {
    Q.숨김넣기(숨김);
    try { localStorage.setItem(숨김키, JSON.stringify({ id: 설정id, 숨김: Q.숨김목록() })); } catch (e) { /* 가득 참 */ }
  }
  // 숨긴 목록 전체를 서버 한 줄에 덮어쓴다. 사장님 열쇠 있는 기기에서만 된다
  function 숨김저장() {
    return fetch(저장주소, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 설정id || undefined, 이름: '고르기 숨김', 분류: '설정', 설계: { 숨김: Q.숨김목록() } }) }).then((r) => {
      if (r.status === 401 || r.status === 403) throw new Error('사장님 열쇠가 있는 기기에서만 저장돼요');
      if (!r.ok) throw new Error('저장을 못 했어요. 다시 눌러 주세요');
      return r.json();
    }).then((j) => { if (j && j.id) 설정id = j.id; 숨김적기(Q.숨김목록()); });
  }
  // 순서·배율 설정 (quote_shape_set.js). 못 저장하면 전 것으로 돌린다
  function 설정저장(새) {
    const 전 = Q.숨김목록();
    Q.숨김넣기(새);
    return 숨김저장().catch((e) => { 숨김적기(전); throw e instanceof TypeError ? new Error('인터넷이 안 돼서 저장을 못 했어요. 다시 눌러 주세요') : e; });
  }
  function 새모양받기() {
    if (typeof fetch !== 'function') return Promise.resolve(0);
    return fetch(목록주소).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !Array.isArray(j.모양들)) return 0;
      try { localStorage.setItem(새모양키, JSON.stringify(j.모양들)); } catch (e) { /* 가득 참 */ }
      if (j.숨김 && !정리중) { 설정id = j.설정id || ''; 숨김적기(j.숨김); }
      const n = Q.새모양넣기(j.모양들);
      document.dispatchEvent(new Event('shape-list'));   // 글로 고르는 칸(몰딩·벽·기타)도 새로 채우게
      return n;
    }).catch(() => 0);
  }
  let 정리중 = false;   // 정리하는 동안엔 서버 것으로 덮지 않는다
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
.spk-set{min-height:44px;margin-left:auto;border:0;background:none;color:#1e40af;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.spk-set+.spk-edit{margin-left:0}
.spk-top b{flex:0 1 auto}
.spk-top button{white-space:nowrap}
.spk-edit{min-height:44px;margin-left:auto;border:0;background:none;color:#1e40af;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.spk-tag[hidden]{display:none!important}
.spk-sheet:not(.edit) .spk-tag{display:none}
.spk-sheet:not(.edit) .spk-it.hid{display:none}
.spk-sheet.edit .spk-it.hid{opacity:.5;border-style:dashed}
.spk-sheet.edit .spk-tag{display:block;margin-top:3px;padding:2px 8px;border-radius:9px;background:#fee2e2;color:#b91c1c;font-size:12px;font-weight:700;font-style:normal}
.spk-sheet.edit .hid .spk-tag{background:#dbeafe;color:#1e40af}
.spk-sheet.edit .spk-mdf,.spk-sheet.edit .spk-ok,.spk-sheet.edit .spk-clear{display:none}
.spk-help{margin:0;font-size:13px;color:#374151}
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
    스타일();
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
  function 묶음들(분류, 품목명, 고른) {
    const out = [];
    Q.모양들(분류).forEach((m) => {
      if (m.이름 !== 고른 && !Q.품목에맞나(m, 품목명)) return;   // 새 문짝은 넣을 때 고른 품목에만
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
      '<b>' + esc(m.이름) + '</b><span>' + esc(m.설명) + '</span><small>×' + Q.배율글(m.배율) + '</small><i class="spk-tag"></i></button>';
  }

  const 새링크 = (kind, 글, 품목) => '<a class="spk-add" href="shape_new.html?kind=' + encodeURIComponent(kind) + (품목 ? '&item=' + encodeURIComponent(품목) : '') + '" target="_blank" rel="noopener">＋ ' + 글 + '</a>';

  /* o = { 분류 ('문' 기본), 모양, mdf, 손잡이, 고름: (모양 | '', { mdf, 손잡이 }) => {} } */
  function 열기(o) {
    스타일();
    const 분류 = o.분류 || '문';
    const 가구 = Q.손잡이있음(분류);
    const 샤시 = 분류 === '샤시';
    let 모양 = Q.지금이름(분류, o.모양 || '');
    let mdf = !!o.mdf;
    let 손잡이 = 가구 ? (o.손잡이 || '') : '';
    const 제목 = 분류 === '문' ? '문 모양 고르기' : 샤시 ? '샤시 모양 고르기' : '문짝·손잡이 고르기';
    const dim = document.createElement('div');
    dim.className = 'spk-dim';
    dim.innerHTML = '<div class="spk-sheet" role="dialog" aria-label="' + esc(제목) + '">' +
      '<div class="spk-top"><b>' + esc(제목) + '</b>' + (가구 && window.ShapeSet ? '<button type="button" class="spk-set">순서 · 배율</button>' : '') + '<button type="button" class="spk-edit">목록 정리</button><button type="button" class="spk-x" aria-label="닫기">×</button></div><p class="spk-help" hidden></p>' +
      (가구 ? '<div class="spk-group">① 문짝 모양</div>' : '') +
      묶음들(분류, o.품목명, 모양).map((g) => (g.이름 ? '<div class="spk-group">' + esc(g.이름) + '</div>' : '') +
        '<div class="spk-grid' + (샤시 ? ' two' : '') + '">' + g.모양.map((m) => 칸글(분류, m)).join('') + '</div>').join('') +
      (가구 ? 새링크('가구', '여기 없는 문짝 새로 넣기 (사진으로)', o.품목명 || 분류) : '') +
      (가구 ? '<div class="spk-group">② 손잡이 모양</div><div class="spk-grid">' + Q.손잡이들().map((h) =>
        '<button type="button" class="spk-it spk-h" data-h="' + esc(h.이름) + '">' + Q.손잡이그림(h.이름, 44, 66) +
        '<b>' + esc(h.이름) + '</b><span>' + esc(h.설명) + '</span><small>×' + Q.배율글(h.배율) + '</small><i class="spk-tag"></i></button>').join('') + '</div>' +
        새링크('손잡이', '여기 없는 손잡이 새로 넣기 (사진으로)') +
        '<div class="spk-mdf spk-sum" hidden></div>' : '') +
      (샤시 ? '<div class="spk-mdf spk-rail" hidden><b style="font-size:13px">가운데 레일까지 시공</b>' + Q.레일그림(300, 120) +
        '<p>바깥창과 안쪽창 사이 가운데 레일까지 필름을 붙여요. \'일반 2중창\'은 레일은 빼고 창만 해요.</p></div>' : '') +
      (분류 === '문' ? '<div class="spk-mdf spk-panel" hidden><b style="font-size:13px">판넬 작업 방법</b>' +
        '<div class="spk-two"><button type="button" data-mdf="0">판넬 그대로<small>홈마다 필름</small></button>' +
        '<button type="button" data-mdf="1">MDF로 막고 시공<small>자재+작업 포함 · 같은 금액</small></button></div>' +
        '<div class="spk-stepbox"></div><p>' + esc(Q.MDF글) + '</p></div>' : '') +
      (가구 ? '' : 새링크(분류, '여기 없는 모양 새로 넣기 (사진으로)')) +
      '<button type="button" class="spk-ok">이 모양으로</button>' +
      '<button type="button" class="spk-clear">모양 지우기</button></div>';
    document.body.appendChild(dim);
    const 닫기 = () => { 정리중 = false; dim.remove(); };
    let 정리 = false;
    const 칸이름 = (b) => (b.dataset.m != null ? [분류, b.dataset.m] : ['손잡이', b.dataset.h]);
    const 숨김표시 = () => dim.querySelectorAll('.spk-it').forEach((b) => {
      const k = 칸이름(b), 숨 = Q.숨겼나(k[0], k[1]), 고른 = k[1] === 모양 || k[1] === 손잡이;
      b.classList.toggle('hid', 숨 && (정리 || !고른));   // 지금 고른 것은 숨겼어도 보인다
      b.querySelector('.spk-tag').textContent = k[1] === '민자' ? '' : 숨 ? '다시 보이기' : '숨기기';
      b.querySelector('.spk-tag').hidden = k[1] === '민자';
    });
    const 안내 = (t) => { const p = dim.querySelector('.spk-help'); p.hidden = !t; p.textContent = t || ''; };
    const 숨김바꾸기 = (b) => {
      const k = 칸이름(b), 칸 = Q.손잡이있음(k[0]) ? '가구' : k[0];
      if (k[1] === '민자') return 안내('민자는 배율 기준이라 숨길 수 없어요.');
      const 전 = Q.숨김목록(), 새 = Q.숨김목록();
      새[칸] = Q.숨겼나(k[0], k[1]) ? 새[칸].filter((n) => n !== k[1]) : (새[칸] || []).concat(k[1]);
      Q.숨김넣기(새); 숨김표시();
      저장줄 = 저장줄.then(숨김저장).catch((e) => { 숨김적기(전); 숨김표시(); 안내(e.message); });
    };
    // 순서·배율을 저장하고 오면 고르던 모양 그대로 창을 새로 그린다
    const 설정단추 = dim.querySelector('.spk-set');
    if (설정단추) 설정단추.addEventListener('click', () => window.ShapeSet.열기({ 탭: '가구', 닫음: (바뀜) => {
      if (!바뀜) return;
      닫기(); 열기(Object.assign({}, o, { 모양: 모양, mdf: mdf, 손잡이: 손잡이 }));
    } }));
    let 저장줄 = Promise.resolve();
    dim.querySelector('.spk-edit').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const 바꿈 = () => {
        정리 = !정리; 정리중 = 정리;
        dim.querySelector('.spk-sheet').classList.toggle('edit', 정리);
        btn.textContent = 정리 ? '정리 끝' : '목록 정리'; btn.disabled = false;
        안내(정리 ? '누르면 숨겨지고, 다시 누르면 보여요. 이미 낸 견적서 그림은 그대로예요.' : '');
        숨김표시();
      };
      if (정리) return 바꿈();
      btn.disabled = true; 새모양받기().then(바꿈);   // 다른 기기에서 숨긴 것을 먼저 받는다
    });
    const 그리기 = () => {
      숨김표시();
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
    dim.querySelectorAll('.spk-it[data-m]').forEach((b) => b.addEventListener('click', () => { if (정리) return 숨김바꾸기(b); 모양 = b.dataset.m; 그리기(); }));
    dim.querySelectorAll('.spk-it[data-h]').forEach((b) => b.addEventListener('click', () => { if (정리) return 숨김바꾸기(b); 손잡이 = 손잡이 === b.dataset.h ? '' : b.dataset.h; 그리기(); }));
    dim.querySelectorAll('.spk-two button').forEach((b) => b.addEventListener('click', () => { mdf = b.dataset.mdf === '1'; 그리기(); }));
    dim.querySelector('.spk-ok').addEventListener('click', () => {
      닫기();
      o.고름(모양, { mdf: 분류 === '문' && Q.MDF가능('문', 모양) && mdf, 손잡이: 가구 && 모양 !== '오픈 선반' ? 손잡이 : '' });
    });
    dim.querySelector('.spk-clear').addEventListener('click', () => { 닫기(); o.고름('', { mdf: false, 손잡이: '' }); });
    그리기();
  }

  window.ShapePick = { 버튼글: 버튼글, 열기: 열기, 단계글: 단계글, 새모양받기: 새모양받기, 설정저장: 설정저장, 설정잠금: (v) => { 정리중 = v; } };
})();
