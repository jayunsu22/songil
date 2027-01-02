/* 📐 도면 견적 화면 (2026-11-30 사장님 목업 확정). 방문견적 위 [📐 도면 견적].
   ① 도면 사진 1장 올리기 (이 견적에 붙어 남는다 — 폰 저장, 현장ID 별)
   ② 견적 낼 곳을 누르면 번호 핀 → 아래에서 구역 → 품목(그 구역 방문견적 품목 전부) → 종류·길이(m는 0.5m 단위) 또는 수량
   ③ [넣기] = 방문견적에 그대로 체크·수량 (plan_quote.js 핀넣기). 핀을 빼면 그만큼 뺀다.
   핀은 state.도면핀 [{ n, x, y, 구역, item, id, 옵션, 수량 }] (x·y = 도면 위 % 자리). 저장함에 담으면 같이 간다.
   quote_pro.js 전역(MASTER, state, $, esc, toast, refresh, persist, syncRow, ROWS, 보이는가, 품목줄, 표시구역명, 현장ID확보, QuoteCalc)을 쓴다. */
(function () {
  const 바 = $('#draftBar');
  if (!바 || typeof PlanQuote === 'undefined') return;
  const P = PlanQuote;
  const 도면KEY = 'quote_pro_plan_v1';   // { 현장ID: dataURL } — 최근 3건만

  const 버튼 = document.createElement('button');
  버튼.type = 'button'; 버튼.id = 'plToggle'; 버튼.textContent = '📐 도면 견적';
  const 줄 = 바.querySelector('.pq-row');
  (줄 || 바).appendChild(버튼);
  const 고르기 = document.createElement('input');
  고르기.type = 'file'; 고르기.accept = 'image/*'; 고르기.hidden = true;
  바.appendChild(고르기);

  // 견적요청 화면(업체 단가)에는 도면 견적이 없다 — 방문견적(내 단가)에서 한다 (2026-11-30 사장님 (가)안). 거기로 가는 안내 버튼
  const 탭 = document.getElementById('reqTabs');
  if (탭) {
    const 안내 = document.createElement('button');
    안내.type = 'button'; 안내.className = 'pl-reqhint';
    안내.innerHTML = '📐 도면으로 견적하려면 <b>방문견적에서 →</b>';
    안내.onclick = () => { if (typeof 요청시트닫기 === 'function') 요청시트닫기(); 열기(); };
    탭.parentNode.insertBefore(안내, 탭);
  }

  const 판 = document.createElement('section'); 판.id = 'plSheet'; 판.hidden = true;
  판.innerHTML =
    '<div class="pl-head"><b>📐 도면 견적</b><span id="plSum"></span><button type="button" class="pl-x">닫기</button></div>' +
    '<div class="pl-view" id="plView"><div class="pl-paper" id="plPaper"><img id="plImg" alt="도면"><div id="plPins"></div></div></div>' +
    '<div class="pl-zoom"><button type="button" data-z="-1" aria-label="작게">－</button><span id="plZ">100%</span><button type="button" data-z="1" aria-label="크게">＋</button><button type="button" id="plRot" class="pl-tf" aria-label="오른쪽으로 돌리기" title="돌리기">↻</button><button type="button" id="plFlip" class="pl-tf" aria-label="좌우 뒤집기" title="뒤집기">⇋</button><button type="button" id="plNew" class="pl-new">도면 바꾸기</button></div>' +
    '<div class="pl-panel" id="plPanel"></div>';
  document.body.appendChild(판);

  let 배율 = 1, 새핀 = null, 고르는 = null;   // 고르는 = { 핀(새 것이면 새핀), 구역, item, 옵션, 수량, 고치는 }

  function 핀들() { state.도면핀 = state.도면핀 || []; return state.도면핀; }
  function 도면읽기() { try { const m = JSON.parse(localStorage.getItem(도면KEY) || '{}'); return m[현장ID확보()] || ''; } catch (e) { return ''; } }
  /* 저장함 견적에 도면 그림 주소(state.도면주소, 예 'plan_img/….jpg')가 실려 있으면 그 그림을 받아 폰에 넣는다 (12/23 사장님:
     평면도로 뽑아 저장함에 넣어 준 견적은 불러오기만 해도 도면과 번호가 나와야). 폰에 이미 도면이 있으면 그것을 쓴다 */
  function 도면받기() {
    const 주소 = state.도면주소;
    if (!주소 || 도면읽기()) return Promise.resolve(false);
    return fetch(주소).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(줄이기).then((d) => {
      if (state.도면주소 !== 주소) return false;   // 그새 다른 견적을 불러왔다
      if (!도면읽기()) 도면쓰기(d);
      return !!도면읽기();
    });
  }
  // 도면을 손으로 바꾸거나 돌리면 실려 온 그림은 더 쓰지 않는다 (핀 자리가 달라진다)
  function 도면고침(data) { delete state.도면주소; const ok = 도면쓰기(data); persist(); return ok; }
  function 도면쓰기(data) {
    try {
      const m = JSON.parse(localStorage.getItem(도면KEY) || '{}'), id = 현장ID확보();
      delete m[id]; m[id] = data;
      const ks = Object.keys(m); while (ks.length > 3) delete m[ks.shift()];
      localStorage.setItem(도면KEY, JSON.stringify(m));
      return true;
    } catch (e) { return false; }
  }
  // 도면은 긴 변 2000px 로 (작은 치수 글씨가 읽히게, 폰 저장 공간은 아끼게)
  function 줄이기(file) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('사진을 열지 못했어요')); };
      img.src = url;
    });
  }

  function 열기() {
    if (!MASTER || !MASTER.zones) { toast('방문견적 품목을 아직 못 받았어요. 잠시 뒤 다시 눌러 주세요.'); return; }
    const d = 도면읽기();
    if (!d && state.도면주소) {
      도면받기().then((ok) => { if (ok) 열기(); else toast('도면을 열지 못했어요'); }).catch(() => toast('도면을 받지 못했어요. 통신 상태를 확인하고 다시 눌러 주세요.'));
      return;
    }
    if (!d) { 고르기.value = ''; 고르기.click(); return; }
    $('#plImg').src = d;
    판.hidden = false; document.body.classList.add('pl-open');
    새핀 = null; 고르는 = null; 그리기(); 배율맞추기(1);
  }
  function 닫기() {
    판.hidden = true; document.body.classList.remove('pl-open');
    새핀 = null; 고르는 = null;
  }
  버튼.addEventListener('click', 열기);
  판.querySelector('.pl-x').onclick = 닫기;
  $('#plNew').onclick = () => {
    if (핀들().length && !confirm('도면을 바꿀까요?\n찍어 둔 핀 ' + 핀들().length + '개 자리는 그대로 남아요 (견적 품목은 그대로).')) return;
    고르기.value = ''; 고르기.click();
  };
  고르기.addEventListener('change', async () => {
    const f = 고르기.files && 고르기.files[0];
    if (!f) return;
    try {
      const d = await 줄이기(f);
      if (!도면고침(d)) toast('폰 저장 공간이 모자라 도면을 저장하지 못했어요 — 이번에만 보여요');
      $('#plImg').src = d;
      판.hidden = false; document.body.classList.add('pl-open');
      새핀 = null; 고르는 = null; 그리기(); 배율맞추기(1);
      if (!핀들().length) toast('견적 낼 곳을 눌러 보세요 (창문·문·싱크대 …)');
    } catch (e) { toast(e.message || '도면을 열지 못했어요'); }
  });

  // 확대: 손가락 두 개 확대는 화면 전체가 커져서 버튼이 밀려난다 → ＋／－ 로 도면만 키우고 밀어서 본다
  /* 100% = 도면이 보는 칸을 꽉 채우는 크기 (12/9 사장님: 돌려서 가로 도면이 되면 아래가 비었다).
     세로 도면은 폭에 맞추고 위아래로, 가로 도면은 높이에 맞추고 옆으로 밀어서 본다 */
  function 기본폭() {
    const v = $('#plView'), img = $('#plImg');
    const vw = v.clientWidth || window.innerWidth, vh = v.clientHeight;
    if (!img.naturalWidth || !img.naturalHeight || !vh) return vw;
    return Math.max(vw, vh * img.naturalWidth / img.naturalHeight);
  }
  function 배율맞추기(v) {
    배율 = Math.max(1, Math.min(4, v));
    $('#plPaper').style.width = Math.round(기본폭() * 배율) + 'px';
    $('#plZ').textContent = Math.round(배율 * 100) + '%';
  }
  // 도면이 바뀌거나 돌아가면(그림을 다시 읽으면) 크기를 다시 맞추고 가운데를 보여 준다
  $('#plImg').addEventListener('load', () => {
    if (판.hidden) return;
    배율맞추기(배율);
    const v = $('#plView');
    v.scrollLeft = (v.scrollWidth - v.clientWidth) / 2; v.scrollTop = 0;
  });
  window.addEventListener('resize', () => { if (!판.hidden) 배율맞추기(배율); });
  판.querySelectorAll('.pl-zoom [data-z]').forEach((b) => {
    b.onclick = () => {
      const v = $('#plView'), cx = (v.scrollLeft + v.clientWidth / 2) / v.scrollWidth, cy = (v.scrollTop + v.clientHeight / 2) / v.scrollHeight;
      배율맞추기(배율 + Number(b.dataset.z) * 0.5);
      v.scrollLeft = cx * v.scrollWidth - v.clientWidth / 2; v.scrollTop = cy * v.scrollHeight - v.clientHeight / 2;
    };
  });

  /* ↻ 돌리기 · ⇋ 뒤집기 (2026-12-09 사장님: 카톡으로 받은 도면이 옆으로 누워 있다).
     도면 그림 자체를 돌려서 저장한다 → 견적서에 나가는 도면도 돌린 대로. 찍어 둔 핀도 같이 옮긴다 (x·y 는 % 자리) */
  function 변형(종류) {
    const d = $('#plImg').src;
    if (!d) return;
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas');
      const g = c.getContext('2d');
      if (종류 === 'rot') { c.width = h; c.height = w; g.translate(h, 0); g.rotate(Math.PI / 2); }
      else { c.width = w; c.height = h; g.translate(w, 0); g.scale(-1, 1); }
      g.drawImage(img, 0, 0);
      const nd = c.toDataURL('image/jpeg', 0.9);
      핀들().forEach((p) => {
        if (종류 === 'rot') { const x = p.x; p.x = Math.round((100 - p.y) * 10) / 10; p.y = x; }
        else p.x = Math.round((100 - p.x) * 10) / 10;
      });
      if (새핀 && !핀들().includes(새핀)) {
        if (종류 === 'rot') { const x = 새핀.x; 새핀.x = Math.round((100 - 새핀.y) * 10) / 10; 새핀.y = x; }
        else 새핀.x = Math.round((100 - 새핀.x) * 10) / 10;
      }
      if (!도면고침(nd)) toast('폰 저장 공간이 모자라 돌린 도면을 저장하지 못했어요 — 이번에만 보여요');
      $('#plImg').src = nd;
      if (핀들().length) persist();
      그리기();
    };
    img.src = d;
  }
  $('#plRot').onclick = () => 변형('rot');
  $('#plFlip').onclick = () => 변형('flip');

  // 도면을 누르면 그 자리에 새 핀 → 구역 고르기
  /* 손가락으로 끌어서 옆·아래까지 보기 (12/9 사장님: 돌린 도면 옆이 잘려서 안 보였다).
     폰 브라우저 기본 스크롤에 맡기지 않고 직접 옮긴다 — 도면 그림이 끌려가거나 화면 전체가 밀리는 폰이 있다.
     조금만 움직이고 떼면 '누름' (그 자리에 핀), 많이 움직였으면 핀을 찍지 않는다 */
  let 끌기 = null, 끌었음 = false;
  const 보기칸 = $('#plView');
  보기칸.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    끌기 = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: 보기칸.scrollLeft, st: 보기칸.scrollTop, 움직임: 0 };
    끌었음 = false;
  });
  보기칸.addEventListener('pointermove', (e) => {
    if (!끌기 || e.pointerId !== 끌기.id) return;
    const dx = e.clientX - 끌기.x, dy = e.clientY - 끌기.y;
    끌기.움직임 = Math.max(끌기.움직임, Math.abs(dx) + Math.abs(dy));
    if (끌기.움직임 < 8) return;
    if (!끌었음) { 끌었음 = true; try { 보기칸.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ } }
    보기칸.scrollLeft = 끌기.sl - dx; 보기칸.scrollTop = 끌기.st - dy;
    e.preventDefault();
  });
  const 끌기끝 = (e) => { if (끌기 && e.pointerId === 끌기.id) 끌기 = null; };
  보기칸.addEventListener('pointerup', 끌기끝);
  보기칸.addEventListener('pointercancel', 끌기끝);
  $('#plImg').draggable = false;

  $('#plPaper').addEventListener('click', (e) => {
    if (끌었음) { 끌었음 = false; return; }   // 끌어서 본 것 — 핀 아님
    if (e.target.closest('.pl-pin')) return;
    const r = $('#plImg').getBoundingClientRect();
    if (!r.width) return;
    const x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
    if (x < 0 || y < 0 || x > 100 || y > 100) return;
    새핀 = { n: P.다음번호(핀들()), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    // 바로 앞 핀과 같은 구역이면 구역을 건너뛸 수 있게 미리 골라 둔다 (방 하나에 샤시·방문·붙박이장 …)
    const 앞 = 핀들()[핀들().length - 1];
    고르는 = { 핀: 새핀, 구역: null, item: null, 옵션: 0, 수량: 0, 고치는: false, 앞구역: 앞 ? 앞.구역 : '' };
    그리기();
  });

  function 구역들() { return MASTER.zones.filter((z) => z.구역 !== '전체공통' && z.구역 !== QuoteZones.미정구역 && z.items.some((it) => 보이는가(it) && !it.파생)); }
  function 구역(이름) { return MASTER.zones.find((z) => z.구역 === 이름); }
  /* 구역마다 모든 품목 (2026-11-30 사장님: 방1드레스룸에도 샤시가 있다) — 그 구역에 없는 품목을 다른 구역에서 하나씩 (샤시1·샤시2 → 샤시).
     고르면 그 구역에 새 줄(state.도면품목)을 만든다 — 단가·종류는 원래 품목 그대로 */
  function 다른품목(구역이름) {
    const z = 구역(구역이름); if (!z) return [];
    const 있음 = new Set(z.items.filter((it) => !it.파생).map((it) => P.뿌리(it.표시_품목명)));
    const 본 = new Set(), out = [];
    MASTER.zones.forEach((x) => {
      if (x.구역 === '전체공통' || x.구역 === 구역이름) return;
      x.items.forEach((it) => {
        if (it.파생 || it.도면추가 || !보이는가(it)) return;
        const r = P.뿌리(it.표시_품목명);
        if (있음.has(r) || 본.has(r)) return;
        본.add(r); out.push(it);
      });
    });
    return out;
  }
  // 고른 '다른 구역 품목' → 이 구역에 줄 만들기 (이미 같은 이름 줄이 있으면 2, 3 … 을 붙인다)
  function 줄만들기(구역이름, base) {
    state.도면품목 = state.도면품목 || [];
    const 뿌리 = P.뿌리(base.표시_품목명), z = 구역(구역이름);
    // 그 구역에 같은 품목이 없으면 '샤시', 있으면 다음 번호 (샤시1·샤시2 다음은 샤시3)
    const 같은 = z.items.filter((it) => P.뿌리(it.표시_품목명) === 뿌리).length;
    let k = 같은 ? 같은 + 1 : 1, 이름 = 같은 ? 뿌리 + k : 뿌리;
    while (z.items.some((it) => it.표시_품목명 === 이름)) { k++; 이름 = 뿌리 + k; }
    const id = 'plan_' + 구역이름 + '_' + 이름;
    state.도면품목.push({ id, 구역: 구역이름, 기준: base.체크_ID, 이름 });
    도면품목붙이기();
    buildAll(); 구역장수갱신();
    return z.items.find((it) => it.체크_ID === id);
  }
  // 핀을 빼서 아무도 안 쓰는 도면 줄은 지운다 (방문견적에 빈 줄이 남지 않게)
  function 줄정리() {
    const 쓰는 = new Set(핀들().map((p) => p.id));
    const 전 = (state.도면품목 || []).length;
    state.도면품목 = (state.도면품목 || []).filter((d) => 쓰는.has(d.id) || state.선택[d.id]);
    if (state.도면품목.length !== 전) { 도면품목붙이기(); buildAll(); 구역장수갱신(); }
  }
  function 품목찾기(id) { for (const z of MASTER.zones) for (const it of z.items) if (it.체크_ID === id) return { item: it, 구역: z.구역 }; return null; }
  function 금액(item, 구역이름, 옵션, 수량, 반창) {
    try { return QuoteCalc.lineAmount(품목줄(item, 구역이름, { 수량: 수량, 난이도: 1, 옵션: 옵션, 반창: !!반창 })); } catch (e) { return 0; }
  }
  function 원(n) { return Math.round(n || 0).toLocaleString('ko-KR') + '원'; }
  function 종류이름(item, i) { const l = item.옵션들 || []; return l.length > 1 ? (l[i] || l[0]).품목명 : ''; }
  function 단위(item, i) { return P.옵션(item, i).단위 || item.단위 || ''; }
  /* 🪟 반창 (2026-12-02 사장님: 도면 견적에도 — 높이 1.2m 반창은 같은 샤시 금액의 60%. quote_pro.js 품목줄 이 계산) */
  function 샤시인가(item) { try { return !!item && 샤시품목인가(item.__기준 || item); } catch (e) { return false; } }
  function 반창글(item, 반창) { return 반창 && 샤시인가(item) ? ' · 반창' : ''; }

  /* 🎨 구역마다 핀 색 (12/9 사장님: 거실·주방·방1… 구역별로 숫자 색을 다르게, 색은 알아서).
     핀 번호 순으로 처음 나온 구역부터 차례로 색을 준다. 주황은 '새 핀' 색이라 뺀다 */
  const 구역색판 = ['#2563eb', '#059669', '#7c3aed', '#dc2626', '#0891b2', '#db2777', '#4d7c0f', '#92400e', '#4338ca', '#475569'];
  // 방1드레스룸·방1베란다는 방1 색 (12/9 사장님) — 앞의 '방N·거실·주방…' 이 같으면 같은 색
  function 색묶음(z) {
    const m = /^(방\s*\d+|안방|거실|주방|현관|베란다|발코니|화장실|욕실|복도|드레스룸|다용도실)/.exec(String(z || '').trim());
    return m ? m[1].replace(/\s+/g, '') : String(z || '');
  }
  function 구역색표(목록) {
    const 표 = {};
    let i = 0;
    (목록 || 핀들()).slice().sort((a, b) => a.n - b.n).forEach((p) => {
      const z = 색묶음(p.구역);
      if (z && !(z in 표)) 표[z] = 구역색판[i++ % 구역색판.length];
    });
    return 표;
  }
  function 색(표, p) { const z = p && 색묶음(p.구역); return z && 표[z] ? 'background:' + 표[z] + ';' : ''; }

  function 그리기() {
    // 핀
    const 지금 = 고르는 && 고르는.핀;
    const 색표 = 구역색표();
    $('#plPins').innerHTML = 핀들().concat(새핀 && !핀들().includes(새핀) ? [새핀] : []).map((p) =>
      '<button type="button" class="pl-pin' + (p === 지금 ? ' now' : '') + (p.id ? '' : ' new') + '" style="' + (p.id ? 색(색표, p) : '') + 'left:' + p.x + '%;top:' + p.y + '%" data-n="' + p.n + '" aria-label="' + p.n + '번">' + p.n + '</button>').join('');
    $('#plPins').querySelectorAll('.pl-pin').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const p = 핀들().find((x) => x.n === Number(b.dataset.n));
        if (!p) return;
        새핀 = null;
        const f = 품목찾기(p.id);
        고르는 = { 핀: p, 구역: p.구역, item: f ? f.item : null, 옵션: p.옵션 || 0, 수량: p.수량, 반창: !!p.반창, 고치는: true, 보기: true };
        그리기();
      };
    });
    // 합계
    let 합 = 0;
    핀들().forEach((p) => { const f = 품목찾기(p.id); if (f) 합 += 금액(f.item, f.구역, p.옵션, p.수량, p.반창); });
    $('#plSum').textContent = 핀들().length ? '핀 ' + 핀들().length + '개 · ' + 원(합) : '';
    $('#plPanel').innerHTML = 고르는 ? 판고르기() : 판목록(합);
    판연결();
    /* 목록은 3줄까지만 보이고 나머지는 끌어서 (12/9 사장님: 품목이 많으면 도면이 너무 작아졌다).
       4번째 줄이 살짝 보이게 남겨 아래에 더 있다는 걸 알린다 */
    const 목록 = $('#plPanel').querySelector('.pl-list');
    if (목록) {
      목록.style.maxHeight = '';
      const 줄 = 목록.querySelectorAll('.pl-ln');
      if (줄.length > 3) {
        const 위 = 목록.getBoundingClientRect().top;
        목록.style.maxHeight = Math.round(줄[3].getBoundingClientRect().top - 위 + 16) + 'px';
        목록.classList.add('more');
      }
    }
  }

  function 판목록(합) {
    if (!핀들().length) return '<p class="pl-hint">도면에서 <b>견적 낼 곳</b>(창문·문·싱크대 …)을 누르세요. 누른 자리에 번호가 꽂히고, 구역 → 품목 → 길이·수량을 고르면 방문견적에 바로 들어가요.</p>';
    const 색표 = 구역색표();
    return '<div class="pl-list">' + 핀들().map((p) => {
      const f = 품목찾기(p.id);
      const 이름 = f ? f.item.표시_품목명 + (종류이름(f.item, p.옵션) ? ' · ' + 종류이름(f.item, p.옵션) : '') + 반창글(f.item, p.반창) : '(없는 품목)';
      return '<button type="button" class="pl-ln" data-n="' + p.n + '"><i style="' + 색(색표, p) + '">' + p.n + '</i><span><b>' + esc(표시구역명(p.구역)) + ' · ' + esc(이름) + '</b><small>' + p.수량 + esc(f ? 단위(f.item, p.옵션) : '') + '</small></span><em>' + (f ? 원(금액(f.item, f.구역, p.옵션, p.수량, p.반창)) : '') + '</em></button>';
    }).join('') + '</div>' +
      '<div class="pl-tot"><span>도면 핀 합계 <small>(난이도·조정 전)</small></span><b>' + 원(합) + '</b></div>' +
      '<button type="button" class="pl-go" id="plDone">방문견적으로 돌아가기</button>';
  }

  function 판고르기() {
    const g = 고르는;
    const 단계 = (on, done, t) => '<b class="' + (on ? 'now' : done ? 'done' : '') + '">' + t + '</b>';
    let h = '<div class="pl-steps">' + 단계(!g.구역, !!g.구역, g.구역 ? esc(표시구역명(g.구역)) + ' ✓' : '1 구역') +
      단계(g.구역 && !g.item, !!g.item, g.item ? esc(g.item.표시_품목명) + ' ✓' : '2 품목') +
      단계(!!g.item, false, '3 ' + (g.item && P.m단위(g.item, g.옵션) ? '종류·길이' : '수량')) + '</div>';
    if (g.보기) {
      const 금 = 금액(g.item, g.구역, g.옵션, g.수량, g.반창);
      h += '<h3>' + g.핀.n + '번 · ' + esc(표시구역명(g.구역)) + ' ' + esc(g.item ? g.item.표시_품목명 : '') + '</h3>' +
        '<p class="pl-hint">' + esc(g.item ? (종류이름(g.item, g.옵션) ? 종류이름(g.item, g.옵션) + ' · ' : '') + (반창글(g.item, g.반창) ? '반창 · ' : '') + g.수량 + 단위(g.item, g.옵션) : '') + ' — ' + 원(금) + '</p>' +
        '<div class="pl-btns"><button type="button" class="pl-b" id="plDel">이 핀 빼기</button><button type="button" class="pl-b" id="plEdit">고치기</button><button type="button" class="pl-b go" id="plBack">닫기</button></div>';
      return h;
    }
    if (!g.구역) {
      h += '<h3>' + g.핀.n + '번 · 어느 구역이에요?</h3><div class="pl-chips">' + 구역들().map((z) =>
        '<button type="button" class="pl-c' + (z.구역 === g.앞구역 ? ' hint' : '') + '" data-zone="' + esc(z.구역) + '">' + esc(표시구역명(z.구역)) + '</button>').join('') + '</div>';
    } else if (!g.item) {
      const its = 구역(g.구역).items.filter((it) => 보이는가(it) && !it.파생);
      const 다른 = 다른품목(g.구역);
      h += '<h3>' + g.핀.n + '번 · ' + esc(표시구역명(g.구역)) + ' — 어떤 품목?</h3><div class="pl-chips">' + its.map((it) =>
        '<button type="button" class="pl-c' + (state.선택[it.체크_ID] ? ' has' : '') + '" data-item="' + esc(it.체크_ID) + '">' + esc(it.표시_품목명) + '</button>').join('') + '</div>' +
        (다른.length ? '<div class="pl-lab">다른 구역 품목 <small>(누르면 이 구역에 줄이 생겨요)</small></div><div class="pl-chips">' + 다른.map((it) =>
          '<button type="button" class="pl-c other" data-other="' + esc(it.체크_ID) + '">' + esc(P.뿌리(it.표시_품목명)) + '</button>').join('') + '</div>' : '') +
        '<button type="button" class="pl-back" data-back="zone">← 구역 다시</button>';
    } else {
      const it = g.item, 옵션들 = it.옵션들 || [], m = P.m단위(it, g.옵션), 보일 = 옵션들.map((o, i) => [o, i]).filter((x) => !x[0].옛종류 || x[1] === g.옵션);
      if (옵션들.length > 1) h += '<div class="pl-lab">종류</div><div class="pl-seg" style="grid-template-columns:repeat(' + Math.min(보일.length, 4) + ',1fr)">' + 보일.map(([o, i]) =>
        '<button type="button" class="' + (i === g.옵션 ? 'on' : '') + '" data-opt="' + i + '">' + esc(o.품목명) + '</button>').join('') + '</div>';
      if (샤시인가(it)) h += '<label class="pl-half' + (g.반창 ? ' on' : '') + '"><input type="checkbox" id="plHalf"' + (g.반창 ? ' checked' : '') + '> 반창 <small>높이 1.2m · 금액 60%</small></label>';
      const 목록 = m ? P.길이목록(it.최대수량) : P.수량목록(it.최대수량);
      h += '<div class="pl-lab">' + (m ? '길이 (m)' : '수량 (' + esc(단위(it, g.옵션)) + ')') + '</div><div class="pl-len" id="plLen">' + 목록.map((v) =>
        '<button type="button" class="' + (v === g.수량 ? 'on' : '') + '" data-q="' + v + '">' + v + '</button>').join('') + '</div>';
      const 금 = g.수량 ? 금액(it, g.구역, g.옵션, g.수량, g.반창) : 0;
      h += '<div class="pl-calc"><small>' + (g.수량 ? g.수량 + esc(단위(it, g.옵션)) + ' · ' + esc(it.표시_품목명) + esc(반창글(it, g.반창)) : (m ? '길이를 고르세요' : '수량을 고르세요')) + '</small><b>' + (g.수량 ? 원(금) : '') + '</b></div>' +
        '<div class="pl-btns"><button type="button" class="pl-b" data-back="item">← 품목</button><button type="button" class="pl-b go" id="plPut"' + (g.수량 ? '' : ' disabled') + '>' + (g.고치는 ? '고치기' : '넣기 · 다음 곳 누르기') + '</button></div>';
    }
    if (!g.고치는) h += '<button type="button" class="pl-cancel" id="plCancel">이 핀 취소</button>';
    return h;
  }

  function 판연결() {
    const 패 = $('#plPanel');
    const on = (sel, fn) => 패.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    on('[data-zone]', (b) => { 고르는.구역 = b.dataset.zone; 고르는.item = null; 그리기(); });
    on('[data-item]', (b) => {
      const it = 구역(고르는.구역).items.find((x) => x.체크_ID === b.dataset.item);
      고르는.item = it; 고르는.옵션 = (state.선택[it.체크_ID] || {}).옵션 || 0; 고르는.반창 = false;
      고르는.수량 = P.m단위(it, 고르는.옵션) ? 0 : 1;
      그리기();
      const l = $('#plLen'); if (l) l.scrollLeft = 0;
    });
    on('[data-other]', (b) => {
      const base = 품목찾기(b.dataset.other); if (!base) return;
      // 줄은 [넣기] 때 만든다 — 고르다 그만두면 방문견적에 빈 줄이 남는다
      고르는.item = Object.assign({}, base.item, { 체크_ID: '', 표시_품목명: P.뿌리(base.item.표시_품목명), __기준: base.item });
      고르는.옵션 = 0; 고르는.반창 = false; 고르는.수량 = P.m단위(base.item, 0) ? 0 : 1;
      그리기();
    });
    on('[data-opt]', (b) => { 고르는.옵션 = Number(b.dataset.opt); 그리기(); });
    const half = $('#plHalf'); if (half) half.onchange = () => { const l = $('#plLen'), sl = l ? l.scrollLeft : 0; 고르는.반창 = half.checked; 그리기(); const l2 = $('#plLen'); if (l2) l2.scrollLeft = sl; };
    on('[data-q]', (b) => { const sl = $('#plLen').scrollLeft; 고르는.수량 = Number(b.dataset.q); 그리기(); $('#plLen').scrollLeft = sl; });
    on('[data-back]', (b) => { if (b.dataset.back === 'zone') 고르는.구역 = null; 고르는.item = null; 그리기(); });
    on('.pl-ln', (b) => {
      const p = 핀들().find((x) => x.n === Number(b.dataset.n)); if (!p) return;
      const f = 품목찾기(p.id);
      고르는 = { 핀: p, 구역: p.구역, item: f ? f.item : null, 옵션: p.옵션 || 0, 수량: p.수량, 반창: !!p.반창, 고치는: true, 보기: true };
      그리기();
      보이게(p);
    });
    const b = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
    b('plCancel', () => { 새핀 = null; 고르는 = null; 그리기(); });
    b('plDone', 닫기);
    b('plBack', () => { 고르는 = null; 그리기(); });
    b('plEdit', () => { 고르는.보기 = false; 그리기(); });
    b('plDel', () => {
      const p = 고르는.핀;
      if (!confirm(p.n + '번 핀을 뺄까요? 방문견적에서도 그만큼 빠져요.')) return;
      P.핀빼기(state.선택, p);
      state.도면핀 = 핀들().filter((x) => x !== p);
      줄정리(); 반영(p.id); 고르는 = null; 그리기();
    });
    b('plPut', 넣기);
  }

  function 반영(id) {
    const row = typeof ROWS !== 'undefined' && ROWS.get(id);
    if (row) syncRow(row);
    refresh(); persist();
  }
  function 넣기() {
    const g = 고르는; if (!g || !g.item || !g.수량) return;
    const 핀 = g.핀;
    if (g.고치는 && 핀.id) { P.핀빼기(state.선택, 핀); 반영(핀.id); }
    const 반창값 = !!(g.반창 && 샤시인가(g.item));
    if (g.item.__기준) g.item = 줄만들기(g.구역, g.item.__기준);
    if (!g.item) { toast('줄을 만들지 못했어요'); return; }
    const z = 구역(g.구역);
    let r = P.핀넣기(state.선택, z.items.filter(보이는가), g.item, { 옵션: g.옵션, 수량: g.수량, 반창: 반창값 });
    if (r.새줄) {
      // 핀 하나 = 줄 하나 — 같은 구역 샤시1·샤시2 가 다 쓰였으면 샤시3 줄을 만든다 (단가·종류는 원래 품목 그대로)
      const 기록 = g.item.도면추가 && (state.도면품목 || []).find((d) => d.id === g.item.체크_ID);
      const 원 = 기록 ? (품목찾기(기록.기준) || {}).item : g.item;
      const 새 = 원 && 줄만들기(g.구역, 원);
      if (!새) { toast('줄을 만들지 못했어요'); return; }
      r = P.핀넣기(state.선택, 구역(g.구역).items.filter(보이는가), 새, { 옵션: g.옵션, 수량: g.수량, 반창: 반창값 });
    }
    Object.assign(핀, { 구역: g.구역, item: g.item.체크_ID, id: r.id, 옵션: g.옵션, 수량: g.수량, 반창: 반창값 });
    if (!핀들().includes(핀)) 핀들().push(핀);
    줄정리(); 반영(r.id);
    const 넣은 = (품목찾기(r.id) || {}).item;
    toast(핀.n + '번 → ' + 표시구역명(g.구역) + ' ' + (넣은 ? 넣은.표시_품목명 : '') + ' ' + g.수량 + 단위(g.item, g.옵션) + (반창값 ? ' 반창' : ''));
    새핀 = null; 고르는 = null; 그리기();
  }
  /* 견적서에 나가는 도면 (2026-11-30 사장님: 발행한 견적서에도 도면과 번호가 보이게).
     발행 때 quote_pro.js 가 부른다 — 핀 번호를 도면에 구워 JPEG 로 돌려준다 (견적_사진 '__도면.jpg') */
  function 핀번호들(id) { return 핀들().filter((p) => p.id === id).map((p) => p.n); }
  function 도면구운것(견적에있음) {
    const 핀 = 핀들().filter((p) => p.id && (!견적에있음 || 견적에있음.has(p.id)));
    // 아직 못 받은 도면이면 받아서 굽는다
    if (핀.length && !도면읽기() && state.도면주소) return 도면받기().then((ok) => (ok ? 도면구운것(견적에있음) : null));
    const d = 도면읽기();
    if (!핀.length || !d) return Promise.resolve(null);
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const r = Math.max(14, Math.round(Math.min(c.width, c.height) * 0.028));
        const 색표 = 구역색표(핀);   // 편집 화면과 같은 구역 색 (견적서 목록과 같게 나가는 핀만으로 센다) (12/9 사장님: 발행한 견적서에도)
        핀.forEach((p) => {
          const x = p.x / 100 * c.width, y = p.y / 100 * c.height;
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
          g.fillStyle = 색표[색묶음(p.구역)] || '#2563eb'; g.fill();
          g.lineWidth = Math.max(3, r * 0.18); g.strokeStyle = '#fff'; g.stroke();
          g.fillStyle = '#fff'; g.font = '800 ' + Math.round(r * 1.1) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(p.n), x, y + r * 0.06);
        });
        c.toBlob((b) => ok(b), 'image/jpeg', 0.85);
      };
      img.onerror = () => ok(null);
      img.src = d;
    });
  }
  // 발행 때 '도면이 같이 나가요' 를 물을지 — 이 현장에 도면 그림이 있어야 나간다
  function 도면있음() { return !!(도면읽기() || state.도면주소); }
  window.PlanQuoteView = { 핀번호들, 도면구운것, 도면있음 };

  // 목록에서 고른 핀이 화면 밖이면 그쪽으로 민다
  function 보이게(p) {
    const v = $('#plView');
    v.scrollLeft = p.x / 100 * v.scrollWidth - v.clientWidth / 2;
    v.scrollTop = p.y / 100 * v.scrollHeight - v.clientHeight / 2;
  }
})();
