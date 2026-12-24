/* ⚙ 모양 순서 · 배율 · 지우기 (2026-12-23 사장님). 품목 단추를 누르면 그 품목에 나오는 모양이 보이고,
   순서를 끌어서 바꾸고 배율을 1.0~3.0 으로 고치고 안 쓰는 모양을 지운다(숨김 - 다시 넣을 수 있다).
   가구 문짝은 붙박이장·싱크대·화장대가 같은 목록이라 원래 있던 모양을 지우면 다 같이 빠진다.
   방문견적 첫 화면 [⚙ 난이도 설정]·3D 고르기 창(quote_side_pick.js)·모양 고르기 창(quote_shape_pick.js)의 [순서 · 배율] 에서 연다.
   [저장] 을 눌러야 바뀐다. 서버의 '고르기 숨김' 한 줄에 숨김과 같이 저장되고(ShapePick.설정저장), 이미 낸 견적서는 그대로다.
   저장되면 document 에 'shape-setting' 을 알린다 (detail.전 = 바꾸기 전 설정) - 방문견적이 고른 품목 난이도를 새 배율로 맞춘다.
   ShapeSet.열기({ 품목명, 닫음: (바뀜) => {} }) */
(function () {
  const Q = window.QuoteShapes;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const 배율글 = (v) => '×' + (Math.round(v * 100) % 10 ? v.toFixed(2) : v.toFixed(1));

  const css = `
.sst{position:fixed;inset:0;z-index:2147483640;display:flex;justify-content:center;background:rgba(0,0,0,.45);word-break:keep-all}
.sst-in{display:flex;flex-direction:column;width:100%;max-width:560px;height:100vh;height:100dvh;background:#f6f7f9;color:#1c1e21}
.sst button{font:inherit;color:inherit;cursor:pointer}
.sst button:focus-visible,.sst input:focus-visible{outline:3px solid #2563eb;outline-offset:2px}
.sst-top{display:flex;justify-content:space-between;align-items:center;padding:4px 4px 4px 14px;background:#fff;border-bottom:1px solid #e3e5e9}
.sst-top b{font-size:17px}
.sst-x{min-width:48px;min-height:48px;border:0;background:none;font-size:22px}
.sst-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 20px}
.sst-body>p{margin:0 0 12px;font-size:14px;line-height:1.5;color:#4b5563}
.sst-rows{display:grid;gap:6px}
.sst-row{position:relative;border:1px solid #dfe2e7;border-radius:12px;background:#fff}
.sst-row.drag{z-index:3;border-color:#2563eb;box-shadow:0 8px 24px rgba(0,0,0,.22)}
.sst-row>div:first-child{display:flex;align-items:center;gap:8px;padding:4px 10px 4px 0}
.sst .sst-grip{flex:none;display:grid;place-items:center;width:44px;height:60px;border:0;background:none;touch-action:none;cursor:grab}
.sst-grip i{width:20px;height:15px;background:linear-gradient(#8b93a0 3px,transparent 3px 6px,#8b93a0 6px 9px,transparent 9px 12px,#8b93a0 12px)}
.sst-row svg,.sst-row img{flex:none}
.sst-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.sst-tabs button{min-height:44px;padding:0 13px;border:1px solid #d0d4da;border-radius:22px;background:#fff;font-size:15px}
.sst-tabs button[aria-pressed=true]{border-color:#2563eb;background:#2563eb;color:#fff;font-weight:700}
.sst .sst-del{flex:none;min-width:56px;min-height:44px;padding:0 6px;border:1px solid #fecaca;border-radius:10px;background:#fff;color:#b91c1c;font-size:14px;font-weight:700}
.sst-row.off .sst-del{border-color:#c7d2fe;color:#1e40af}
.sst-row.off img,.sst-row.off svg,.sst-row.off .sst-mul{opacity:.35}
.sst-row.off b{color:#6b7280}
.sst-row b{flex:1;min-width:0;font-size:16px;line-height:1.25}
.sst-row b small{display:block;font-size:13px;font-weight:500;color:#6b7280}
.sst .sst-mul{flex:none;min-width:60px;min-height:44px;border:1px solid #c7d2fe;border-radius:10px;background:#eff4ff;color:#1e40af;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}
.sst-fix{flex:none;min-width:60px;text-align:center;font-size:14px;line-height:1.3;color:#4b5563}
.sst-adj{display:grid;grid-template-columns:52px 1fr 52px;gap:8px;align-items:center;padding:4px 12px 12px}
.sst-adj button{height:48px;border:1px solid #c5cad3;border-radius:10px;background:#fff;font-size:24px;font-weight:700}
.sst-adj input{width:100%;height:44px;margin:0;accent-color:#2563eb;touch-action:pan-y}
.sst-msg{margin:0 0 8px;font-size:14px;font-weight:700;color:#1e40af}
.sst-msg:empty{display:none}
.sst-foot{padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e3e5e9}
.sst-foot>div{display:grid;grid-template-columns:auto 1fr;gap:8px}
.sst-foot button{min-height:50px;padding:0 14px;border:1px solid #d0d4da;border-radius:12px;background:#fff;font-size:15px;font-weight:700}
.sst-foot .ok{border:0;background:#2563eb;color:#fff;font-size:16px}
.sst-foot button:disabled{opacity:.6}
`;
  let 붙임 = false;
  function 스타일() {
    if (붙임) return;
    붙임 = true;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  function 열기(o) {
    스타일();
    o = o || {};
    // 단추마다 [글, 저장 칸, 품목 이름]. 손잡이는 고르지 않게 돼서 없다 (12/23 사장님) - 서버에 저장된 손잡이 설정은 안 건드린다
    const 탭들 = [['붙박이장 · 신발장', '가구', '붙박이장'], ['싱크대', '가구', '싱크대'], ['아일랜드', '아일랜드', ''], ['냉장고장', '가구', '냉장고장'], ['화장대', '가구', '화장대'], ['중문', '문', '중문'], ['현관문', '문', '현관문'], ['방문', '문', '방문'],
      ['샤시', '샤시', ''], ['몰딩 · 걸레받이', '몰딩', ''], ['벽 · 아트월', '벽', ''], ['그 밖의 품목', '기타', '']];   // 12/24 사장님: 모든 품목에
    const 처음탭 = (글) => {
      const t = Q.품목종류(글), i = 탭들.findIndex((x) => x[2] && x[2] === t);
      const 분 = Q.분류(글);
      return i >= 0 ? i : 분 === '문' ? 7 : Math.max(0, 탭들.findIndex((x) => x[1] === 분));
    };
    let 번 = 처음탭(o.품목명), 탭 = 탭들[번][1];
    const 칸들 = ['가구', '문', '아일랜드', '샤시', '몰딩', '벽', '기타'];
    let 열린 = '', 고침 = false, 닫을까 = false, 저장함 = false, 잡 = null, 일 = false;
    const 목록 = {};   // 저장 전에 고치는 사본 [{ 이름, 배율, 처음, 숨김 }]
    const 사본 = () => 칸들.forEach((k) => {
      목록[k] = Q.모양들(k).map((m) => ({ 이름: m.이름, 배율: m.배율, 처음: Q.처음배율(k, m.이름), 숨김: Q.숨겼나(k, m.이름), 원래: m, 모두: k === '가구' && !m.품목들 }));
    });
    사본();
    const 보일 = () => 목록[탭].filter((m) => Q.품목에맞나(m.원래, 탭들[번][2]));

    const dim = document.createElement('div');
    dim.className = 'sst';
    dim.innerHTML = '<div class="sst-in" role="dialog" aria-label="모양 순서, 배율, 지우기"><div class="sst-top"><b>모양 순서 · 배율 · 지우기</b><button type="button" class="sst-x" aria-label="닫기">✕</button></div>' +
      '<div class="sst-body"><div class="sst-tabs" role="group" aria-label="품목">' + 탭들.map((t, i) => '<button type="button" data-t="' + i + '">' + t[0] + '</button>').join('') + '</div>' +
      '<p>안 쓰는 모양은 [지우기]를 누르고, 다 고르면 맨 아래 [저장]을 누르세요. 줄 세 개를 끌면 순서가, 파란 숫자를 누르면 배율이 바뀌어요. 이미 보낸 견적서는 그대로예요.</p>' +
      '<div class="sst-rows"></div></div>' +
      '<div class="sst-foot"><p class="sst-msg" role="status"></p><div><button type="button" class="undo">처음 값으로</button><button type="button" class="ok">저장</button></div></div></div>';
    document.body.appendChild(dim);
    const $ = (q) => dim.querySelector(q), 몸 = $('.sst-body'), 줄칸 = $('.sst-rows');
    const 말 = (t) => { $('.sst-msg').textContent = t || ''; };
    const 줄 = (n) => [...줄칸.children].find((r) => r.dataset.n === n);

    function 그리기() {
      dim.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.t) === 번));
      const 글로 = !Q.그림분류(탭) && 탭 !== '아일랜드';   // 그림이 없는 품목은 설명으로 알아본다
      줄칸.innerHTML = 보일().map((m) => {
        const n = esc(m.이름), 기준 = Q.기준인가(탭, m.이름), 폄 = !기준 && 열린 === m.이름;
        return '<div class="sst-row' + (m.숨김 ? ' off' : '') + '" data-n="' + n + '"><div><button type="button" class="sst-grip" aria-label="' + n + ' 순서 옮기기 (위아래 화살표)"><i></i></button>' +
          Q.그림(탭, m.이름, 탭 === '샤시' ? { w: 56, h: 40 } : { w: 32, h: 48 }) + '<b>' + n + (m.숨김 ? '<small>지운 모양</small>' : m.모두 && !기준 ? '<small>가구 모두 같이 써요</small>' : 글로 ? '<small>' + esc(m.원래.설명) + '</small>' : '') + '</b>' +
          (탭 === '아일랜드' ? '' : 기준 ? '<span class="sst-fix"><strong>×1.0</strong><br>기준</span>'
            : '<button type="button" class="sst-mul" aria-expanded="' + 폄 + '" aria-label="' + n + ' 배율 고치기">' + 배율글(m.배율) + '</button>') +
          (기준 ? '' : '<button type="button" class="sst-del" aria-label="' + n + (m.숨김 ? ' 다시 넣기' : ' 지우기') + '">' + (m.숨김 ? '다시 넣기' : '지우기') + '</button>') + '</div>' +
          (폄 ? '<div class="sst-adj"><button type="button" data-d="-1" aria-label="0.1 내리기">−</button><input type="range" min="1" max="3" step="0.1" value="' + m.배율 + '" aria-label="' + n + ' 배율"><button type="button" data-d="1" aria-label="0.1 올리기">＋</button></div>' : '') + '</div>';
      }).join('');
    }
    const 고쳤다 = () => { 고침 = true; 닫을까 = false; 말(''); };
    function 배율(n, v) {
      const m = 목록[탭].find((x) => x.이름 === n), r = 줄(n);
      m.배율 = Math.round(Math.max(1, Math.min(3, v)) * 10) / 10;
      r.querySelector('.sst-mul').textContent = 배율글(m.배율);
      r.querySelector('input').value = m.배율;
      고쳤다();
    }
    function 순서맞춤() {
      // 보이는 줄끼리만 자리를 바꾼다 (다른 품목에만 나오는 모양은 제자리)
      const 이름들 = [...줄칸.children].map((r) => r.dataset.n), 전것 = 보일(), 전 = 전것.map((m) => m.이름).join('\n');
      const 새것 = 이름들.map((n) => 전것.find((m) => m.이름 === n));
      목록[탭] = 목록[탭].map((m) => (전것.includes(m) ? 새것.shift() : m));
      if (전 !== 이름들.join('\n')) 고쳤다();
    }

    function 닫기() {
      if (일) return;
      if (고침 && !닫을까) { 닫을까 = true; 말('저장 안 한 것이 있어요. 한 번 더 누르면 저장하지 않고 닫아요.'); return; }
      ShapePick.설정잠금(false);
      removeEventListener('pointermove', 끌기);
      removeEventListener('pointerup', 놓기);
      removeEventListener('pointercancel', 놓기);
      document.removeEventListener('keydown', 키, true);
      dim.remove();
      if (o.닫음) o.닫음(저장함);
    }
    // 아래 깔린 고르기 창까지 같이 닫히지 않게 먼저 받는다
    const 키 = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); 닫기(); } };
    document.addEventListener('keydown', 키, true);

    async function 저장() {
      const 전 = Q.숨김목록(), 새 = Q.숨김목록();
      칸들.forEach((k) => {
        새[k] = (새[k] || []).filter((n) => !목록[k].some((m) => m.이름 === n)).concat(목록[k].filter((m) => m.숨김).map((m) => m.이름));
        // 순서는 바꿨을 때만 싣는다 (서버가 4000자까지만 받는다)
        const 순 = 목록[k].map((m) => m.이름);
        새.순서[k] = 순.join('\n') === Q.처음순서(k).join('\n') ? [] : 순;
        새.배율[k] = {};
        목록[k].forEach((m) => { if (m.배율 !== m.처음) 새.배율[k][m.이름] = m.배율; });
      });
      일 = true; $('.ok').disabled = $('.undo').disabled = true; 말('저장하는 중이에요…');
      try {
        await ShapePick.설정저장(새);
        고침 = false; 저장함 = true;
        document.dispatchEvent(new CustomEvent('shape-setting', { detail: { 전: 전 } }));
        말('저장했어요. 이제부터 고르는 모양과 새로 내는 견적서에 쓰여요.');
      } catch (e) { 말(e.message); }
      일 = false; $('.ok').disabled = $('.undo').disabled = false;
    }

    dim.addEventListener('click', (e) => {
      if (e.target === dim || e.target.closest('.sst-x')) { 닫기(); return; }
      if (일) return;
      const r = e.target.closest('.sst-row'), 탭단추 = e.target.closest('[data-t]');
      if (탭단추) { 번 = Number(탭단추.dataset.t); 탭 = 탭들[번][1]; 열린 = ''; 그리기(); return; }
      if (e.target.closest('.ok')) { 저장(); return; }
      if (e.target.closest('.undo')) {
        목록[탭].forEach((m) => { m.배율 = m.처음; });
        const 처음순서 = Q.처음순서(탭);
        목록[탭].sort((a, b) => 처음순서.indexOf(a.이름) - 처음순서.indexOf(b.이름));
        열린 = ''; 그리기(); 고쳤다();
        말('순서와 배율을 처음 값으로 돌렸어요. 저장을 눌러야 바뀌어요.');
        return;
      }
      if (!r) return;
      const n = r.dataset.n, d = e.target.closest('[data-d]');
      if (e.target.closest('.sst-del')) {
        const m = 목록[탭].find((x) => x.이름 === n);
        m.숨김 = !m.숨김; 그리기(); 고쳤다(); 줄(n).querySelector('.sst-del').focus({ preventScroll: true });
      } else if (d) 배율(n, 목록[탭].find((x) => x.이름 === n).배율 + d.dataset.d / 10);
      else if (e.target.closest('.sst-mul')) { 열린 = 열린 === n ? '' : n; 그리기(); 줄(n).querySelector('.sst-mul').focus({ preventScroll: true }); }
    });
    dim.addEventListener('input', (e) => { if (!일) 배율(e.target.closest('.sst-row').dataset.n, Number(e.target.value)); });
    줄칸.addEventListener('keydown', (e) => {
      const g = e.target.closest('.sst-grip'), k = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!g || !k || 일) return;
      e.preventDefault();
      const r = g.closest('.sst-row'), 옆 = k < 0 ? r.previousElementSibling : r.nextElementSibling;
      if (!옆) return;
      if (k < 0) r.after(옆); else r.before(옆);
      순서맞춤();
    });

    // 끌어서 순서 바꾸기. 끄는 줄은 그대로 두고 지나친 줄을 옮긴다 (손가락이 잡은 것을 놓치지 않게)
    줄칸.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.sst-grip');
      if (!g || 일 || 잡) return;
      e.preventDefault();
      const r = g.closest('.sst-row');
      잡 = { r: r, id: e.pointerId, 잡은: e.clientY - r.getBoundingClientRect().top };
      r.classList.add('drag');
    });
    function 끌기(e) {
      if (!잡 || e.pointerId !== 잡.id) return;
      const r = 잡.r, 칸 = 몸.getBoundingClientRect(), 위 = e.clientY - 잡.잡은;
      if (e.clientY < 칸.top + 50) 몸.scrollTop -= 10; else if (e.clientY > 칸.bottom - 50) 몸.scrollTop += 10;
      r.style.transform = '';
      const 가운데 = (x) => { const b = x.getBoundingClientRect(); return b.top + b.height / 2; };
      for (let p; (p = r.previousElementSibling) && 위 < 가운데(p);) r.after(p);
      for (let n; (n = r.nextElementSibling) && 위 + r.offsetHeight > 가운데(n);) r.before(n);
      r.style.transform = 'translateY(' + (위 - r.getBoundingClientRect().top) + 'px)';
    }
    function 놓기(e) {
      if (!잡 || e.pointerId !== 잡.id) return;
      잡.r.classList.remove('drag');
      잡.r.style.transform = '';
      잡 = null;
      순서맞춤();
    }
    addEventListener('pointermove', 끌기);
    addEventListener('pointerup', 놓기);
    addEventListener('pointercancel', 놓기);

    그리기();
    // 다른 기기에서 바꾼 것을 먼저 받는다. 그새 고치기 시작했으면 지금 것을 둔다
    ShapePick.새모양받기().then(() => { if (dim.isConnected) ShapePick.설정잠금(true); if (!고침 && !잡 && dim.isConnected) { 사본(); 그리기(); } });
  }

  window.ShapeSet = { 열기: 열기 };

  // 방문견적 첫 화면 [⚙ 난이도 설정] (12/24 사장님: 품목을 고르고 창을 여는 단계 없이 바로). [도면 견적] 옆 - 그 버튼이 생긴 뒤에 넣는다
  document.addEventListener('DOMContentLoaded', () => {
    const 바 = document.getElementById('draftBar');
    if (!바) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'shapeSetBtn'; b.textContent = '⚙ 난이도 설정';
    b.addEventListener('click', () => 열기({}));
    (바.querySelector('.pq-row') || 바).appendChild(b);
  });
})();
