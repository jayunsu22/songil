/* ⚙ 모양 순서 · 배율 · 지우기 (2026-12-23 사장님). 품목 단추를 누르면 그 품목에 나오는 모양이 보이고,
   순서를 끌어서 바꾸고 배율을 1.0~3.0 으로 고치고 안 쓰는 모양을 지운다(숨김 - 다시 넣을 수 있다).
   지우기는 품목 단추마다 따로 (12/25 사장님), 배율·순서는 같은 모양이면 같이 쓴다. 화장대는 화장대 모양만 (12/25).
   붙박이장·신발장은 앞면 + 옆면을 붙인 모양(세트)이 한 줄이고 난이도도 하나, 지우기도 세트마다 (12/25 사장님 '나 · 한 줄에 하나씩').
   냉장고장에는 맨 위에 옆면 배율이 따로 있다 (금액은 둘 다 quote_side.js).
   방문견적 첫 화면 [⚙ 난이도 설정]·3D 고르기 창(quote_side_pick.js)·모양 고르기 창(quote_shape_pick.js)의 [순서 · 배율] 에서 연다.
   [저장] 을 눌러야 바뀐다. 서버의 '고르기 숨김' 한 줄에 숨김과 같이 저장되고(ShapePick.설정저장), 이미 낸 견적서는 그대로다.
   저장되면 document 에 'shape-setting' 을 알린다 (detail.전 = 바꾸기 전 설정) - 방문견적이 고른 품목 난이도를 새 배율로 맞춘다.
   12/25 사장님: 품목 단추를 네 칸짜리 표로, [견적서 설명] 쪽에서 견적서에 나가는 품목설명도 고친다 (품목은 quote_pro.js 설명품목들, 저장은 ShapePick.설명저장).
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
.sst .sst-row.off .sst-grip{visibility:hidden}
.sst-grip{flex:none;display:grid;place-items:center;width:44px;height:60px;border:0;background:none;touch-action:none;cursor:grab}
.sst-grip i{width:20px;height:15px;background:linear-gradient(#8b93a0 3px,transparent 3px 6px,#8b93a0 6px 9px,transparent 9px 12px,#8b93a0 12px)}
.sst-row svg,.sst-row img{flex:none}
.sst-row.set>div:first-child{gap:4px}
.sst .set .sst-grip{width:36px;height:120px}
.sst-pic{flex:none;display:block;width:105px;height:120px;border-radius:8px;overflow:hidden;background:#e9e4da}
.sst-pic img{display:block;width:105px;height:120px;object-fit:cover;object-position:right}
.sst-pic svg{display:block;margin:20px auto}
.sst-set{flex:1;min-width:0;padding-left:8px}
.sst .sst-set b{display:block}
.sst-set em{display:block;margin:2px 0 8px;font-size:15px;font-style:normal;font-weight:700;line-height:1.3;color:#1d4ed8}
.sst-row.off .sst-set em{color:#6b7280}
.sst-set>div{display:flex;align-items:center;gap:8px}
.sst-set small{display:block;margin-top:4px;font-size:13px;color:#6b7280}
.sst-side h3{margin:4px 0 8px;font-size:16px}
.sst-side .sst-rows+h3{margin-top:20px}
.sst-side h3 small{margin-left:6px;font-size:13px;font-weight:500;color:#6b7280}
.sst .sst-all{width:100%;min-height:48px;margin-top:10px;border:1px solid #c7d2fe;border-radius:12px;background:#fff;color:#1e40af;font-size:15px;font-weight:700}
/* 12/25 사장님이 셋 중 고른 '가 · 진한 판': 아래 하얀 목록과 확실히 구분되게 남색 바탕, 고른 품목은 노란색 */
.sst-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:10px 12px 12px;background:#1f2a44}
.sst-tabs button{min-height:44px;padding:2px;border:0;border-radius:8px;background:#33415f;color:#fff;font-size:15px;font-weight:600;line-height:1.2}
.sst-tabs button:last-child{grid-column:span 2}
.sst .sst-tabs button:focus-visible{outline-color:#fff}
.sst .sst-tabs button[aria-pressed=true]{background:#ffd84d;color:#1b2130;font-weight:800}
.sst-mode{display:flex;margin:0 0 10px;padding:3px;border-radius:10px;background:#e4e8ef}
.sst-mode button{flex:1;min-height:44px;border:0;border-radius:8px;background:none;font-size:15px;font-weight:700;color:#4a5260}
.sst-mode button[aria-pressed=true]{background:#fff;color:#1d4ed8;box-shadow:0 1px 3px rgba(20,30,60,.2)}
.sst-desc{margin:0 0 12px;border:1px solid #d3d9e3;border-radius:12px;background:#fff;overflow:hidden}
.sst-desc>div{display:flex;align-items:center;justify-content:space-between;min-height:48px;padding:0 6px 0 14px;background:#eef1f6}
.sst-desc b{font-size:16px}
.sst-desc .sst-tag{flex:none;margin-right:6px;padding:4px 10px;border-radius:14px;background:#1f2a44;color:#fff;font-size:13px;font-weight:700}
.sst-note{display:flex;align-items:center;gap:4px;min-height:46px;margin:0;padding:0 6px 0 14px;border-top:1px solid #e3e6ec;font-size:14px;line-height:1.35;color:#4b5563}
.sst-note span{flex:1}
.sst-note button{flex:none;min-height:44px;padding:0 8px;border:0;background:none;color:#1d4ed8;font-size:14px;font-weight:700}
.sst-desc textarea{display:block;box-sizing:border-box;width:100%;margin:0;padding:12px 14px;border:0;background:#fff;color:inherit;font:inherit;font-size:16px;line-height:1.55;resize:none;overflow:hidden}
.sst-desc textarea:focus{outline:2px solid #2563eb;outline-offset:-2px;border-radius:0 0 12px 12px}
.sst [hidden]{display:none!important}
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
.sst-foot>div:has(.undo[hidden]){grid-template-columns:1fr}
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
    const 탭들 = [['붙박이장 신발장', '가구', '붙박이장'], ['싱크대 아일랜드', '가구', '싱크대'], ['냉장고장', '가구', '냉장고장'], ['화장대', '가구', '화장대'], ['중문', '문', '중문'], ['현관문', '문', '현관문'], ['방문', '문', '방문'],
      ['샤시', '샤시', ''], ['몰딩 걸레받이', '몰딩', ''], ['벽 아트월', '벽', ''], ['그 밖', '기타', '']];   // 12/24 사장님: 모든 품목에
    const 처음탭 = (글) => {
      const t = Q.품목종류(글), i = 탭들.findIndex((x) => x[2] && x[2] === t);
      const 분 = Q.분류(글);
      return i >= 0 ? i : 분 === '문' ? 6 : Math.max(0, 탭들.findIndex((x) => x[1] === 분));
    };
    let 번 = 처음탭(o.품목명), 탭 = 탭들[번][1], 설명쪽 = false;
    // 견적서에 나가는 품목설명 [{ 품목명, 번: 품목 단추 순번, 원래, 처음: 저장돼 있는 글, 글 }]
    const 설명탭 = (이름) => {
      const 종류 = Q.품목종류(이름), 칸 = { 붙박이장: 0, 신발장: 0, 수납장: 0, 싱크대: 1, 냉장고장: 2, 화장대: 3, 중문: 4, 현관문: 5 }[종류];
      if (칸 != null) return 칸;
      const 분 = Q.분류(이름);
      return 분 === '문' || /^문틀/.test(이름) ? 6 : 분 === '가구' ? 0 : Math.max(7, 탭들.findIndex((x) => x[1] === 분));
    };
    const 나눔 = new Map();   // 묶음 이름 → 나눴나
    let 설명들 = [];
    const 설명사본 = () => {
      나눔.clear();
      const 적던 = new Map(설명들.filter((d) => d.글 !== d.처음).map((d) => [d.품목명, d.글]));
      설명들 = (typeof 설명품목들 === 'function' ? 설명품목들() : []).map((d) => {
        const 처음 = String(Q.품목설명(d.품목명, d.원래) || '').trim();
        const 평 = /^(\d+)평\s+(.+)$/.exec(d.품목명);   // '20평 싱크대 전체' → 20, '싱크대 전체'
        return { 품목명: d.품목명, 평: 평 ? Number(평[1]) : 0, 묶음: 평 ? 평[2] : '', 단위: d.단위, 원래: d.원래, 번: 설명탭(d.품목명), 처음: 처음, 글: 적던.has(d.품목명) ? 적던.get(d.품목명) : 처음 };
      });
    };
    설명사본();
    /* 평수만 다른 품목은 한 칸으로 묶어 함께 고친다 (12/25 사장님 '가 · 한 칸으로 묶기'). 글 속의 '20평' 은 평수마다 맞춘다.
       싱크대 전체·상부장·하부장은 이름이 달라 저절로 따로 묶인다. [따로 고치기] 로 나눌 수 있고, 따로 고쳐 저장해 둔 것은 처음부터 나뉘어 나온다 */
    const 평맞춤 = (글, 에서, 으로) => 글.replace(new RegExp('(^|\\D)' + 에서 + '평', 'g'), '$1' + 으로 + '평');
    const 묶음줄 = (이름) => 설명들.filter((d) => d.묶음 === 이름).sort((a, b) => a.평 - b.평);
    const 글같나 = (줄들) => 줄들.every((d) => 평맞춤(d.글, d.평, 줄들[0].평).trim() === 줄들[0].글.trim());
    function 나눴나(이름) {
      if (!나눔.has(이름)) { const 줄들 = 묶음줄(이름); 나눔.set(이름, !글같나(줄들) && 줄들.some((d) => d.처음 !== d.원래.trim())); }
      return 나눔.get(이름);
    }
    // 이 품목 단추에서 보일 설명 칸들 [{ 이름, 줄들, 묶였나 }]
    function 설명칸들() {
      const 나온 = new Set(), 칸 = [];
      설명들.filter((d) => d.번 === 번).forEach((d) => {
        const 줄들 = d.묶음 ? 묶음줄(d.묶음) : [d];
        if (줄들.length < 2) { 칸.push({ 이름: d.품목명, 줄들: [d] }); return; }
        if (나온.has(d.묶음)) return;
        나온.add(d.묶음);
        if (나눴나(d.묶음)) 줄들.forEach((x, i) => 칸.push({ 이름: x.품목명, 줄들: [x], 합칠: i ? '' : d.묶음 }));
        else 칸.push({ 이름: d.묶음, 줄들: 줄들, 묶였나: true });
      });
      // '싱크대 상부장' 처럼 평수 묶음과 이름이 같은 길이(m) 품목은 단위를 붙여 구분한다
      칸.forEach((k) => { if (!k.묶였나 && 칸.some((x) => x.묶였나 && x.이름 === k.이름)) k.이름 += ' (' + (k.줄들[0].단위 || '') + ' 단위)'; });
      return 칸;
    }
    const 칸들 = ['가구', '문', '샤시', '몰딩', '벽', '기타'];
    let 열린 = '', 고침 = false, 모양고침 = false, 닫을까 = false, 저장함 = false, 잡 = null, 일 = false;
    const 목록 = {};   // 저장 전에 고치는 사본 [{ 이름, 배율, 처음, 숨김 }]
    let 옆줄 = [];   // 옆면 배율 (12/25 사장님)
    let 세트들 = [], 세트순서고침 = false;   // 앞면 + 옆면 세트 (12/25 사장님). '벽에 붙음' 의 난이도는 앞면 모양의 난이도 그 자체다
    const 세트사본 = () => {
      const 지운 = Q.옆면숨김(), 정한 = Q.옆면설정(), 순서 = Q.옆면순서(), 자리 = (x) => { const i = 순서.indexOf(x.키); return i < 0 ? 순서.length : i; };
      세트순서고침 = 순서.length > 0;
      세트들 = 목록.가구.filter((m) => Q.품목에맞나(m.원래, '붙박이장')).flatMap((m) => QuoteSide.옆면표.map((t, i) => {
        const 키 = Q.세트키(m.이름, i), x = { 이름: '세트:' + 키, 키: 키, 앞: m, 옆: t, 번: i, 글: m.이름 + ' + ' + t.글, 기준: Q.기준인가('옆면', 키),
          지움: !Q.기준인가('가구', m.이름) && m.지운.includes('붙박이장') || 지운.includes(키), 제값: 정한[키] || QuoteSide.세트처음(m.배율, t.이름) };
        return Object.defineProperty(x, '배율', { get: () => (i ? x.제값 : m.배율), set: (v) => { if (i) x.제값 = v; else m.배율 = v; } });
      })).sort((a, b) => 자리(a) - 자리(b));
    };
    const 사본 = () => 칸들.forEach((k) => {
      목록[k] = Q.모양들(k).map((m) => ({ 이름: m.이름, 배율: m.배율, 처음: Q.처음배율(k, m.이름), 지운: Q.지운칸들(k, m), 나옴: Q.나오는칸들(k, m), 원래: m }));
    });
    const 옆사본 = () => { 옆줄 = QuoteSide.옆면표.filter((t) => t.넓이).map((t) => ({ 이름: '옆면:' + t.이름, 키: t.이름, 글: t.글, 기준: !t.칸, 배율: t.칸 ? Q.옆면설정()[t.이름] || QuoteSide.선반배율 : 1, 처음: t.칸 ? QuoteSide.선반배율 : 1 })); };
    사본(); 옆사본(); 세트사본();
    const 옆있나 = () => 탭들[번][2] === '냉장고장', 세트탭 = () => 탭들[번][2] === '붙박이장';
    // 지금 품목 단추에서 지웠나. 한 품목에만 나오는 모양은 그 하나
    const 여기 = (m) => (m.나옴.length < 2 ? m.나옴[0] : 탭들[번][2]);
    const 숨김 = (m) => (m.옆 ? m.지움 : m.지운.includes(여기(m)));
    // 지운 모양은 저절로 맨 아래로 (12/25 사장님). [다시 넣기] 하면 원래 자리로 돌아온다
    const 보일 = () => (세트탭() ? 세트들.slice() : 목록[탭].filter((m) => Q.품목에맞나(m.원래, 탭들[번][2]))).sort((a, b) => 숨김(a) - 숨김(b));
    const 모양찾기 = (n) => 목록[탭].concat(옆줄, 세트들).find((m) => m.이름 === n);

    const dim = document.createElement('div');
    dim.className = 'sst';
    dim.innerHTML = '<div class="sst-in" role="dialog" aria-label="난이도 설정"><div class="sst-top"><b>난이도 설정</b><button type="button" class="sst-x" aria-label="닫기">✕</button></div>' +
      '<div class="sst-tabs" role="group" aria-label="품목">' + 탭들.map((t, i) => '<button type="button" data-t="' + i + '">' + t[0].replace(/^(\S{2,}|벽) (?=\S)/, '$1<br>') + '</button>').join('') + '</div>' +
      '<div class="sst-body"><div class="sst-mode" role="group" aria-label="무엇을 고칠까요"><button type="button" data-m="0">모양 · 배율</button><button type="button" data-m="1">견적서 설명</button></div>' +
      '<p class="sst-help"></p><div class="sst-side"></div><div class="sst-rows sst-main"></div><button type="button" class="sst-all"></button><div class="sst-descs"></div></div>' +
      '<div class="sst-foot"><p class="sst-msg" role="status"></p><div><button type="button" class="undo">처음 값으로</button><button type="button" class="ok">저장</button></div></div></div>';
    document.body.appendChild(dim);
    const $ = (q) => dim.querySelector(q), 몸 = $('.sst-body'), 줄칸 = $('.sst-main'), 옆칸 = $('.sst-side'), 모두단추 = $('.sst-all'), 설명칸 = $('.sst-descs');
    const 말 = (t) => { $('.sst-msg').textContent = t || ''; };
    const 줄 = (n) => [...몸.querySelectorAll('.sst-row')].find((r) => r.dataset.n === n);

    function 그리기() {
      dim.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.t) === 번));
      dim.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.m === '1') === 설명쪽));
      줄칸.hidden = 설명쪽; 설명칸.hidden = !설명쪽;
      $('.sst-help').textContent = 설명쪽 ? '견적서에 나가는 글이에요. 고치고 [저장]을 누르면 새로 내는 견적서부터 바뀌어요.'
        : '왼쪽 줄 세 개를 끌면 순서, 파란 숫자를 누르면 배율이 바뀌어요. 이미 보낸 견적서는 그대로예요.';
      $('.undo').hidden = 설명쪽;   // 설명은 품목마다 [원래 글로]
      옆칸.hidden = 설명쪽 || !옆있나(); 모두단추.hidden = true;
      if (설명쪽) { 설명그리기(); return; }
      const 조절 = (m, n) => '<div class="sst-adj"><button type="button" data-d="-1" aria-label="0.1 내리기">−</button><input type="range" min="1" max="3" step="0.1" value="' + m.배율 + '" aria-label="' + n + ' 배율"><button type="button" data-d="1" aria-label="0.1 올리기">＋</button></div>';
      const 배율칸 = (m, n, 기준, 폄) => (기준 ? '<span class="sst-fix"><strong>×1.0</strong><br>기준</span>'
        : '<button type="button" class="sst-mul" aria-expanded="' + 폄 + '" aria-label="' + n + ' 배율 고치기">' + 배율글(m.배율) + '</button>');
      if (옆있나()) 옆칸.innerHTML = '<h3>옆면 모양</h3><div class="sst-rows">' + 옆줄.map((m) => {
        const n = esc(m.글), 폄 = !m.기준 && 열린 === m.이름;
        return '<div class="sst-row" data-n="' + m.이름 + '"><div><img src="/shape_img/side_' + ({ 평평: 'flat', 사진: 'mix', 선반: 'open' })[m.키] + '.webp?v=1" width="64" height="64" style="object-fit:cover;border-radius:6px;margin-left:10px" alt=""><b>' + n + '</b>' +
          배율칸(m, n, m.기준, 폄) + '</div>' + (폄 ? 조절(m, n) : '') + '</div>';
      }).join('') + '</div><h3>앞면 문짝 모양</h3>';
      const 글로 = !Q.그림분류(탭);   // 그림이 없는 품목은 설명으로 알아본다
      const 지운수 = 보일().filter(숨김).length;
      모두단추.hidden = 지운수 < 2; 모두단추.textContent = '지운 모양 ' + 지운수 + '개 모두 다시 넣기';
      if (세트탭()) {
        줄칸.innerHTML = 보일().map((m) => {
          const n = esc(m.글), 폄 = !m.기준 && 열린 === m.이름, 다른 = m.번 || m.앞.나옴.length < 2 ? [] : m.앞.나옴.filter((t) => t !== '붙박이장');
          return '<div class="sst-row set' + (m.지움 ? ' off' : '') + '" data-n="' + esc(m.이름) + '"><div><button type="button" class="sst-grip" aria-label="' + n + ' 순서 옮기기 (위아래 화살표)"><i></i></button>' +
            '<span class="sst-pic">' + 세트그림(m) + '</span><div class="sst-set"><b>' + esc(m.앞.이름) + '</b><em>+ ' + esc(m.옆.글) + '</em><div>' + 배율칸(m, n, m.기준, 폄) +
            (m.기준 ? '' : '<button type="button" class="sst-del" aria-label="' + n + (m.지움 ? ' 다시 넣기' : ' 지우기') + '">' + (m.지움 ? '다시 넣기' : '지우기') + '</button>') + '</div>' +
            (다른.length && !m.기준 ? '<small>배율은 ' + 다른.join('·') + '도 같이</small>' : '') + '</div></div>' + (폄 ? 조절(m, n) : '') + '</div>';
        }).join('');
        새모양찍기();
        return;
      }
      줄칸.innerHTML = 보일().map((m) => {
        const n = esc(m.이름), 기준 = Q.기준인가(탭, m.이름), 폄 = !기준 && 열린 === m.이름;
        return '<div class="sst-row' + (숨김(m) ? ' off' : '') + '" data-n="' + n + '"><div><button type="button" class="sst-grip" aria-label="' + n + ' 순서 옮기기 (위아래 화살표)"><i></i></button>' +
          Q.그림(탭들[번][2] === '화장대' ? '화장대' : 탭, m.이름, 탭 === '샤시' ? { w: 56, h: 40 } : { w: 32, h: 48, 강조: m.배율 > 1 }) + '<b>' + n + (숨김(m) ? '<small>지운 모양</small>' : m.나옴.length > 1 && !기준 ? '<small>배율은 ' + m.나옴.filter((t) => t !== 여기(m)).join('·') + '도 같이</small>' : 글로 ? '<small>' + esc(m.원래.설명) + '</small>' : '') + '</b>' +
          배율칸(m, n, 기준, 폄) +
          (기준 ? '' : '<button type="button" class="sst-del" aria-label="' + n + (숨김(m) ? ' 다시 넣기' : ' 지우기') + '">' + (숨김(m) ? '다시 넣기' : '지우기') + '</button>') + '</div>' +
          (폄 ? 조절(m, n) : '') + '</div>';
      }).join('');
    }
    // 앞면과 옆면이 붙은 3D 그림. 새로 넣은 문짝은 그림 파일이 없어 그 자리에서 찍는다
    const 찍은 = new Map();
    function 세트그림(m) {
      const 글 = Q.세트그림(m.앞.이름), 색 = m.앞.배율 > 1 && 글 !== 'g0';
      if (글) return '<img src="/shape_img/set_' + 글 + '_' + m.번 + (색 ? 'h' : '') + '.webp?v=1" width="105" height="120" alt="" loading="lazy">';
      return 찍은.get(m.키) ? '<img src="' + 찍은.get(m.키) + '" alt="">' : Q.그림('가구', m.앞.이름, { two: true, w: 100, h: 80, 강조: 색 });
    }
    async function 새모양찍기() {
      if (!window.QuoteSide3D) return;
      for (const m of 세트들.filter((x) => !Q.세트그림(x.앞.이름) && !찍은.has(x.키))) {
        찍은.set(m.키, '');
        try {
          const src = await window.QuoteSide3D.사진(QuoteSide.강조장({ 종류: '장', 폭: 1.5, 문짝: m.앞.이름, 문짝설계: Q.새모양설계('가구', m.앞.이름), 옆면: { 왼: '없음', 오른: m.옆.이름, 거울칸: '없음', 문수: 3 } }, m.앞.배율), 240, 240);
          찍은.set(m.키, src);
          const r = 줄(m.이름);
          if (r) r.querySelector('.sst-pic').innerHTML = 세트그림(m);
        } catch (e) { 찍은.delete(m.키); return; }   // 3D 를 못 여는 기기는 납작한 그림 그대로
      }
    }
    const 키맞춤 = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    const 원래인가 = (줄들) => 줄들.every((d) => d.글.trim() === d.원래.trim());
    const 묶음글 = (줄들) => (글같나(줄들) ? '평수 숫자는 저절로 바뀌어요' : '지금은 평수마다 글이 조금 달라요. 고치면 모두 이 글이 돼요');
    let 보인칸 = [];
    function 설명그리기() {
      보인칸 = 설명칸들();
      설명칸.innerHTML = 보인칸.map((k, i) => '<div class="sst-desc" data-i="' + i + '"><div><b>' + esc(k.이름) + '</b>' +
        (k.묶였나 ? '<span class="sst-tag">' + k.줄들.map((d) => d.평).join('·') + '평 함께</span>' : '') + '</div>' +
        '<textarea rows="2" maxlength="1200" aria-label="' + esc(k.이름) + ' 설명" placeholder="설명 없음"></textarea>' +
        '<p class="sst-note"><span>' + (k.묶였나 ? 묶음글(k.줄들) : '') + '</span><button type="button" class="sst-back">원래 글로</button>' +
        (k.묶였나 ? '<button type="button" class="sst-split">따로 고치기</button>' : k.합칠 ? '<button type="button" class="sst-join">함께 고치기</button>' : '') + '</p></div>').join('') ||
        '<p>여기에는 설명이 있는 품목이 없어요.</p>';
      보인칸.forEach((k, i) => { const t = 설명칸.children[i].querySelector('textarea'); t.value = k.줄들[0].글; 키맞춤(t); 설명줄맞춤(i); });
    }
    function 설명줄맞춤(i) {
      const k = 보인칸[i], c = 설명칸.children[i];
      c.querySelector('.sst-back').hidden = 원래인가(k.줄들);
      if (k.묶였나) c.querySelector('.sst-note span').textContent = 묶음글(k.줄들);
      c.querySelector('.sst-note').hidden = !k.묶였나 && !k.합칠 && 원래인가(k.줄들);
    }
    const 고쳤다 = () => { 고침 = true; if (!설명쪽) 모양고침 = true; 닫을까 = false; 말(''); };
    function 배율(n, v) {
      const m = 모양찾기(n), r = 줄(n);
      m.배율 = Math.round(Math.max(1, Math.min(3, v)) * 10) / 10;
      r.querySelector('.sst-mul').textContent = 배율글(m.배율);
      r.querySelector('input').value = m.배율;
      고쳤다();
    }
    const 새것아래 = () => { const 줄들 = [...줄칸.children], i = 줄들.findIndex((r) => r.classList.contains('off')); return i >= 0 && 줄들.slice(i).some((r) => !r.classList.contains('off')); };
    function 순서맞춤() {
      // 보이는 줄끼리만 자리를 바꾼다 (다른 품목에만 나오는 모양은 제자리)
      const 이름들 = [...줄칸.children].map((r) => r.dataset.n), 전것 = 보일(), 전 = 전것.map((m) => m.이름).join('\n');
      const 새것 = 이름들.map((n) => 전것.find((m) => m.이름 === n));
      if (세트탭()) 세트들 = 새것;
      else 목록[탭] = 목록[탭].map((m) => (전것.includes(m) ? 새것.shift() : m));
      if (전 !== 이름들.join('\n')) {
        고쳤다();
        if (세트탭()) {   // 3D 고르기 창의 문짝 순서도 위에서부터 처음 나온 앞면 순서로
          세트순서고침 = true;
          const 앞들 = [...new Set(보일().map((x) => x.앞))];
          목록.가구 = 목록.가구.map((m) => (앞들.includes(m) ? 앞들.find((x) => !x.놓음 && (x.놓음 = true)) : m));
          목록.가구.forEach((m) => { delete m.놓음; });
        }
      }
      if (새것아래()) 그리기();   // 지운 모양 아래로 끌어 내렸으면 지운 것을 다시 맨 아래로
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
      const 바꿀설명 = 설명들.filter((d) => d.글.trim() !== d.처음).map((d) => ({ 품목명: d.품목명, 글: d.글.trim(), 원래: d.원래 }));
      const 전 = Q.숨김목록(), 새 = Q.숨김목록(), 앞들 = [...new Set(세트들.map((x) => x.앞))];
      // 옆면 네 가지를 다 지운 앞면은 앞면째 지운 것으로 (방문견적·견적서의 문짝 목록에서도 빠진다)
      const 다지움 = (m) => 세트들.filter((x) => x.앞 === m).every((x) => x.지움);
      앞들.forEach((m) => { m.지운 = m.지운.filter((t) => t !== '붙박이장').concat(다지움(m) ? '붙박이장' : []); });
      칸들.forEach((k) => {
        새[k] = (새[k] || []).filter((n) => !목록[k].some((m) => Q.지움글인가(n, m.이름))).concat(...목록[k].map((m) => Q.지움글(k, m.원래, m.지운)));
        // 순서는 바꿨을 때만 싣는다 (서버가 4000자까지만 받는다)
        const 순 = 목록[k].map((m) => m.이름);
        새.순서[k] = 순.join('\n') === Q.처음순서(k).join('\n') ? [] : 순;
        새.배율[k] = {};
        목록[k].forEach((m) => { if (m.배율 !== m.처음) 새.배율[k][m.이름] = m.배율; });
      });
      새.배율.옆면 = {};
      옆줄.forEach((m) => { if (m.배율 !== m.처음) 새.배율.옆면[m.키] = m.배율; });
      세트들.forEach((x) => { if (x.번 && x.제값 !== QuoteSide.세트처음(x.앞.배율, x.옆.이름)) 새.배율.옆면[x.키] = x.제값; });
      새.옆면 = 세트들.filter((x) => x.지움 && !다지움(x.앞)).map((x) => x.키);
      새.순서.옆면 = 세트순서고침 ? 세트들.map((x) => x.키) : [];
      일 = 설명칸.inert = true; $('.ok').disabled = $('.undo').disabled = true; 말('저장하는 중이에요…');
      try {
        if (모양고침) { await ShapePick.설정저장(새); 모양고침 = false; 저장함 = true; }
        if (바꿀설명.length) await ShapePick.설명저장(바꿀설명, (n) => { const d = 설명들.find((x) => x.품목명 === n); d.글 = d.처음 = d.글.trim(); });
        고침 = false; 저장함 = true;
        document.dispatchEvent(new CustomEvent('shape-setting', { detail: { 전: 전 } }));
        말('저장했어요. 새로 내는 견적서부터 쓰여요.');
      } catch (e) { 말(e.message); }
      일 = 설명칸.inert = false; $('.ok').disabled = $('.undo').disabled = false;
      if (설명쪽) 설명그리기();
    }

    dim.addEventListener('click', (e) => {
      if (e.target === dim || e.target.closest('.sst-x')) { 닫기(); return; }
      if (일) return;
      const r = e.target.closest('.sst-row'), 탭단추 = e.target.closest('[data-t]');
      if (탭단추) { 번 = Number(탭단추.dataset.t); 탭 = 탭들[번][1]; 열린 = ''; 몸.scrollTop = 0; 그리기(); return; }
      const 쪽 = e.target.closest('[data-m]');
      if (쪽) { 설명쪽 = 쪽.dataset.m === '1'; 그리기(); return; }
      const 설명줄 = e.target.closest('.sst-desc');
      if (설명줄) {
        const k = 보인칸[설명줄.dataset.i], 묶음 = k.줄들[0].묶음;
        if (e.target.closest('.sst-back')) { k.줄들.forEach((d) => { d.글 = d.원래.trim(); }); 설명그리기(); 고쳤다(); }
        else if (e.target.closest('.sst-split')) { 나눔.set(묶음, true); 설명그리기(); }
        else if (e.target.closest('.sst-join')) { 나눔.set(묶음, false); 설명그리기(); }
        return;
      }
      if (e.target.closest('.ok')) { 저장(); return; }
      if (e.target.closest('.undo')) {
        목록[탭].concat(옆있나() ? 옆줄 : []).forEach((m) => { m.배율 = m.처음; });
        const 처음순서 = Q.처음순서(탭);
        목록[탭].sort((a, b) => 처음순서.indexOf(a.이름) - 처음순서.indexOf(b.이름));
        if (세트탭()) {
          세트들.sort((a, b) => 처음순서.indexOf(a.앞.이름) - 처음순서.indexOf(b.앞.이름) || a.번 - b.번).forEach((x) => { x.제값 = QuoteSide.세트처음(x.앞.처음, x.옆.이름); });
          세트순서고침 = false;
        }
        열린 = ''; 그리기(); 고쳤다();
        말('순서와 배율을 처음 값으로 돌렸어요. 저장을 눌러야 바뀌어요.');
        return;
      }
      if (e.target.closest('.sst-all')) { 보일().forEach((m) => { if (m.옆) m.지움 = false; else m.지운 = m.지운.filter((t) => t !== 여기(m)); }); 그리기(); 고쳤다(); 말('모두 다시 넣었어요. 저장을 눌러야 바뀌어요.'); return; }
      if (!r) return;
      const n = r.dataset.n, d = e.target.closest('[data-d]');
      if (e.target.closest('.sst-del')) {
        const m = 모양찾기(n);
        if (m.옆) m.지움 = !m.지움; else m.지운 = 숨김(m) ? m.지운.filter((t) => t !== 여기(m)) : m.지운.concat(여기(m)); 그리기(); 고쳤다(); 줄(n).querySelector('.sst-del').focus({ preventScroll: true });
      } else if (d) 배율(n, 모양찾기(n).배율 + d.dataset.d / 10);
      else if (e.target.closest('.sst-mul')) { 열린 = 열린 === n ? '' : n; 그리기(); 줄(n).querySelector('.sst-mul').focus({ preventScroll: true }); }
    });
    dim.addEventListener('input', (e) => {
      const 칸 = e.target.closest('.sst-desc');
      if (칸) {
        const 줄들 = 보인칸[칸.dataset.i].줄들;
        줄들.forEach((d) => { d.글 = 평맞춤(e.target.value, 줄들[0].평, d.평); });   // 묶은 칸이면 모두 (평 0 은 혼자라 그대로)
        키맞춤(e.target); 설명줄맞춤(칸.dataset.i); 고쳤다();
        return;
      }
      if (!일) 배율(e.target.closest('.sst-row').dataset.n, Number(e.target.value)); });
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
    ShapePick.새모양받기().then(() => { if (dim.isConnected) ShapePick.설정잠금(true); if (!고침 && !잡 && dim.isConnected) { 사본(); 옆사본(); 세트사본(); 설명사본(); 그리기(); } });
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
