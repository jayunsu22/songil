/* 방문견적 첫 탭 '고른 품목' (2027-01-02 사장님 목업 확정: 견적요청 작성하기 ①②③ 과 방문견적을 한 화면으로).
   - 아무것도 없으면: 받은 내용 넣기 [품목 뽑기] / 사진 넣기 / 도면 넣기 / 직접 고르기
   - 품목이 있으면: 종류마다 카드 하나 (개수 · 구역 나누기 · 사진). 펼치면 길이·시공 범위·모양·난이도
   - 금액을 정할 수 없는 품목은 노란 카드, 어느 품목인지 모르는 사진은 사진 칸
   - [+ 품목 더 넣기] → 개수만 고르세요 + 맨 아래 [+ 품목추가] (목록에 없는 품목을 직접, 다음 견적에도 나온다)
   셈은 quote_pick.js, 글 읽기는 quote_draft_view.js. 펼친 카드 안의 세부설정은 구역 화면의 품목 칸(ROWS 의 box)을
   잠시 옮겨 와서 쓴다 — 3D·모양·범위·금액 고치기가 그대로 된다. 이 탭을 떠날 때 제자리에 돌려놓는다.
   quote_pro.js 보다 먼저 부른다(켜지자마자 그려야 해서). 그쪽 전역은 모두 부를 때 쓴다. */
(function () {
  const P = QuotePick, 미정 = P.미정;
  const 미분류사진 = '__요청__';                 // 어느 품목인지 안 정한 사진이 머무는 구역 (quote_request.js 요청구역 과 같다)
  const 내품목KEY = 'quote_pick_own_v1';        // 직접 추가한 품목 { 이름: { 묶음, 인건비, 자재비 } }
  const 범위키 = ['방문', '문틀', '문짝'];

  const 판 = document.createElement('section');
  판.id = 'pick';
  const 파일 = document.createElement('input');
  파일.type = 'file'; 파일.accept = 'image/*'; 파일.multiple = true; 파일.hidden = true;
  document.body ? document.body.appendChild(파일) : document.addEventListener('DOMContentLoaded', () => document.body.appendChild(파일));

  const 처음 = () => ({ 고르기: false, 묶음: '문', 더: false, 폼: false, 폼개수: 1, 글넣기: false, 글보기: false, 읽는중: false, 오류: '',
    열린: new Set(), 나눔: new Set(), 다른: new Set(), 줄: {}, 고른사진: new Set(), 차례: [], 적은: {} });
  let V = 처음(), 현장 = '', 보임 = false, 묶들 = [], 서명 = '', 사진들 = [], 사진주소 = [], 옮긴 = [], 줄서기 = Promise.resolve();

  const 구역글 = (z) => (z === 미정 ? '안 정함' : 표시구역명(z));
  const 내품목 = () => load(내품목KEY) || {};
  const 확인들 = () => state.확인품목 || [];
  const 묶음읽기 = () => P.묶기(P.줄들(MASTER.zones, state, 보이는가), V.차례);
  const 줄금액 = (l) => (l.직접 ? l.직접.금액 : QuoteCalc.lineAmount(품목줄(l.item, l.구역, state.선택[l.id])));
  const 묶금액 = (g) => g.줄들.reduce((a, l) => a + 줄금액(l), 0);
  const 하나금액 = (k) => QuoteCalc.lineAmount({ 수량: k.기본, 난이도: 1, 인건비단가: k.단가.인건비단가, 자재비단가: 적용자재비(), 자재소모량: k.단가.자재소모량 });
  const 사진수 = (id) => { const x = 품목썸네일.get(id); return x ? x.n : 0; };
  const 사진있는 = () => new Set([...품목썸네일.keys()]);
  const 숫자 = (v) => QuoteCalc.금액파싱(v);

  /* ---------- 그리기 ---------- */

  const 눈금 = (a, 값, 글, 못줄임, 이름) => '<div class="tst"><button type="button" data-a="' + a + '" data-v="' + esc(값) + '" data-d="-1"' + (못줄임 ? ' disabled' : '') + ' aria-label="' + esc(이름) + ' 줄이기">−</button><span>' + 글 +
    '</span><button type="button" data-a="' + a + '" data-v="' + esc(값) + '" data-d="1" aria-label="' + esc(이름) + ' 늘리기">+</button></div>';
  const 적은값 = (k) => esc(V.적은[k] || '').replace(/"/g, '&quot;');
  const 아이콘 = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';

  function 글칸(첫) {
    return '<textarea data-k="글" aria-label="받은 내용" placeholder="예: 방문 5세트, 샤시 2중창 4세트, 현관 중문 1개"' + (V.읽는중 ? ' disabled' : '') + '>' + esc(V.적은.글 || '') + '</textarea>' +
      (V.오류 ? '<p class="pk-err" role="alert">' + esc(V.오류) + '</p>' : '') +
      '<button type="button" class="pk-pri" data-a="read"' + (V.읽는중 ? ' disabled' : '') + '>' + (V.읽는중 ? '품목을 뽑는 중… 잠시만요' : '품목 뽑기') + '</button>' +
      (첫 ? '' : '<button type="button" class="pk-txt" data-a="text">닫기</button>');
  }
  function 시작() {
    return '<div class="pk-start"><h1>받은 내용을 넣어 주세요</h1><p>전화로 들은 것은 그대로 적고, 카톡은 붙여넣으세요.</p>' + 글칸(true) +
      '<div class="pk-or">다른 방법으로 시작</div><div class="pk-ways">' +
      '<button type="button" data-a="pics">' + 아이콘('<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/>') + '<span>사진 넣기<small>사진을 보고 품목을 골라요</small></span></button>' +
      '<button type="button" data-a="plan">' + 아이콘('<path d="M4 4h16v16H4zM4 12h8V4M12 12v3M12 18v2"/>') + '<span>도면 넣기<small>도면 위에 품목을 찍어요</small></span></button>' +
      '<button type="button" data-a="add">' + 아이콘('<path d="M4 6.5l1.5 1.5L8 5M4 16.5L5.5 18 8 15M12 7h8M12 17h8"/>') + '<span>직접 고르기<small>품목과 개수만 골라요</small></span></button></div></div>';
  }

  function 받은글() {
    const 초 = state.요청초안;
    if (V.글넣기) return '<div class="pk-more-text"><h2>받은 글 더 넣기</h2>' + 글칸(false) + '</div>';
    if (!초 || !(초.붙여넣기 || []).length) return '';
    const 글 = 초.붙여넣기.map((x) => x.글).join('\n');
    if (!V.글보기) return '<div class="pk-raw"><span>받은 글: ' + esc(글) + '</span><button type="button" data-a="raw">보기</button></div>';
    const 공 = 초.공통 || {}, 빠짐 = RequestDraft.빠진것(공);
    const 아는 = [['거주', '사는 집'], ['위치', '위치'], ['다른공정', '다른 공정'], ['날짜', '날짜'], ['필름', '필름']].filter(([k]) => String(공[k] || '').trim()).map(([k, t]) => t + ': ' + 공[k]);
    return '<div class="pk-raw open"><p>' + esc(글).replace(/\n/g, '<br>') + '</p>' +
      (아는.length ? '<p>' + 아는.map(esc).join('<br>') + '</p>' : '') +
      (빠짐.length ? '<p>아직 모르는 것: <b>' + 빠짐.join(' · ') + '</b></p>' : '') +
      ((초.보통길이 || []).length ? '<p>길이를 몰라 보통 길이로 넣음: ' + 초.보통길이.map((x) => esc(x.품목명) + ' ' + x.길이 + 'm').join(' · ') + '</p>' : '') +
      '<div><button type="button" data-a="text">글 더 넣기</button><button type="button" data-a="raw">접기</button></div></div>';
  }

  function 사진칸() {
    if (!사진주소.length) return '';
    const n = V.고른사진.size;
    const 있는 = 묶들.filter((g) => !g.묶음값).map((g) => [g.이름, 'g:' + g.키]);
    const 쓴 = new Set(묶들.map((g) => g.키));
    const 새 = ['방문', '화장실문', '중문', '샤시(2중창)', '붙박이장', '싱크대'].filter((k) => !쓴.has(k) && P.종류찾기(MASTER.zones, k)).map((k) => [P.이름글(k), 'k:' + k]);
    const 칩 = (목록) => '<div class="pk-chips">' + 목록.map(([t, v]) => '<button type="button" data-a="put" data-v="' + esc(v) + '">' + esc(t) + '</button>').join('') + '</div>';
    return '<section class="pk-loose"><h2>어느 품목 사진인가요?</h2><div class="pk-pics">' +
      사진주소.map((x, i) => '<button type="button" data-a="pick" data-v="' + esc(x.id) + '" class="' + (V.고른사진.has(String(x.id)) ? 'on' : '') + '" aria-pressed="' + V.고른사진.has(String(x.id)) + '" aria-label="사진 ' + (i + 1) + '"><img src="' + x.url + '" alt=""></button>').join('') + '</div>' +
      '<p>' + (n ? n + '장을 어디에 붙일까요?' : '사진을 누르면 품목이 나와요') + '</p>' +
      (n ? (있는.length ? 칩(있는) + (새.length ? '<p class="sub">새 품목으로 (사진 1장에 1개)</p>' : '') : '') + 칩(새) + '<button type="button" class="pk-txt" data-a="drop">고른 사진 지우기</button>' : '') + '</section>';
  }

  // 전에 직접 넣어 둔 같은 품목의 금액 (미닫이문·슬라이딩도어처럼 이름이 달라도 같은 품목이면)
  function 전금액들(q) {
    const 종류 = QuoteShapes.품목종류(q.이름), 같나 = (n) => n === q.이름 || (종류 === '슬라이딩도어' && QuoteShapes.품목종류(n) === 종류);
    return Object.entries(내품목()).filter(([n, v]) => v && !v.지움 && 같나(n) && (v.인건비 || 0) + (v.자재비 || 0) > 0).slice(-2);
  }
  function 확인카드(q) {
    const 이름 = (q.구역 ? 표시구역명(q.구역) + ' ' : '') + q.이름;
    return '<section class="pk-ask" data-q="' + esc(q.id) + '"><div class="pk-askh"><b>' + esc(이름) + ' ' + q.개수 + '개</b><button type="button" data-a="askdel" data-v="' + esc(q.id) + '">빼기</button></div>' +
      '<p>목록에 없는 품목이에요. 어느 단가로 할까요?</p><div class="pk-opts">' +
      전금액들(q).map(([n, v]) => '<button type="button" data-a="ansown" data-v="' + esc(q.id) + '" data-x="' + esc(n) + '">전에 넣은 ' + esc(n) + '<span>' + won((v.인건비 || 0) + (v.자재비 || 0)) + '</span></button>').join('') +
      q.단가들.map((키) => { const k = P.종류찾기(MASTER.zones, 키); return k ? '<button type="button" data-a="ans" data-v="' + esc(q.id) + '" data-x="' + esc(키) + '">' + esc(P.이름글(키)) + ' 단가<span>' + won(하나금액(k)) + (k.m ? ' · ' + k.기본 + 'm' : '') + '</span></button>' : ''; }).join('') +
      '<div class="pk-won"><input inputmode="numeric" autocomplete="off" data-k="q' + esc(q.id) + '" data-won value="' + 적은값('q' + q.id) + '" placeholder="' + (q.개수 > 1 ? '1개 금액 직접 적기' : '금액 직접 적기') + '" aria-label="' + esc(이름) + ' 1개 금액"><button type="button" class="pk-pri" data-a="own" data-v="' + esc(q.id) + '">넣기</button></div></div></section>';
  }

  function 접힌글(g) {
    if (g.직접) return '이름 · 금액 고치기';
    const s = state.선택[g.줄들[0].id], 몰딩 = s.구역들 && (s.구역들.map(표시구역명).join('·') || '구역 고르기'), 길이들 = [...new Set(g.줄들.map((l) => l.길이))];
    const 모양 = s.모양 ? QuoteShapes.지금이름(QuoteShapes.분류(g.줄들[0].item.표시_품목명), s.모양) + ((s.난이도 || 1) !== 1 ? ' ×' + s.난이도 : '') : '모양';
    const 시공면 = QuoteZones.시공면문인가(g.줄들[0].item) ? [...new Set(g.줄들.map((l) => (state.선택[l.id].양쪽면 ? '양쪽면' : '안쪽면')))].join('/') : '';
    return [몰딩, 시공면, g.m ? (길이들.length === 1 ? '1개 ' + 길이들[0] + 'm' : 길이들.map((n) => n + 'm').join('/')) : '시공 범위', 모양, s.모양 ? '' : (s.난이도 || 1) !== 1 ? '난이도 ' + s.난이도 : '난이도'].filter(Boolean).join(' · ');
  }
  function 구역요약(g) {
    const 수 = new Map();
    g.줄들.forEach((l) => { if (l.구역 !== 미정) 수.set(l.구역, (수.get(l.구역) || 0) + l.개수); });
    if (!수.size) return '';
    return [...수].map(([z, n]) => 표시구역명(z) + (n > 1 ? ' ' + n + '개' : '')).join(' · ') + (g.미정수 ? ' · ' + g.미정수 + '개 남음' : '');
  }

  function 카드(g) {
    const 키 = esc(g.키), 공통만 = g.줄들.every((l) => l.구역 === '전체공통'), 열 = V.열린.has(g.키) && !g.직접, 나 = V.나눔.has(g.키);
    const 사 = g.줄들.reduce((a, l) => a + 사진수(l.id), 0);
    let h = '<section class="pk-it" data-g="' + 키 + '"><div class="pk-hd"><b>' + esc(g.이름) + '</b><button type="button" class="pk-amt" data-a="amt" data-v="' + 키 + '" aria-label="' + esc(g.이름) + ' 금액 고치기"></button></div><div class="pk-bar' + (공통만 || g.묶음값 ? ' two' : '') + '">';
    h += g.묶음값 ? '<button type="button" data-a="del" data-v="' + 키 + '">빼기</button>' : 눈금('qty', g.키, g.개수 + '개', false, g.이름);
    if (!공통만 && !g.묶음값) h += '<button type="button" class="' + (나 ? 'on' : '') + (g.미정수 ? ' un' : '') + '" data-a="split" data-v="' + 키 + '" aria-expanded="' + 나 + '">' + (g.미정수 ? '구역 나누기' : '구역 ✓') + '</button>';
    h += '<button type="button" data-a="photo" data-v="' + 키 + '">사진' + (사 ? ' ' + 사 : ' +') + '</button></div>';
    const 요 = 공통만 || g.묶음값 ? '' : 구역요약(g);
    if (요) h += '<p class="pk-zt">' + esc(요) + '</p>';
    if (나 && !g.묶음값) {
      const z = P.구역차례(MASTER.zones, g), 보일 = V.다른.has(g.키) ? z.먼저.concat(z.나머지) : z.먼저;
      h += '<div class="pk-zs"><p>' + (g.미정수 ? '방을 누르면 1개씩 들어가요. <b>' + g.미정수 + '개 남음</b>' : '다 나눴어요. 다시 누르면 빠져요.') + '</p><div class="pk-zg">' +
        보일.map((이름) => { const c = g.줄들.filter((l) => l.구역 === 이름).reduce((a, l) => a + l.개수, 0); return '<button type="button" data-a="zone" data-v="' + 키 + '" data-x="' + esc(이름) + '" class="' + (c ? 'on' : '') + '"' + (!c && !g.미정수 ? ' disabled' : '') + ' aria-pressed="' + !!c + '">' + esc(표시구역명(이름)) + (c > 1 ? ' ' + c + '개' : '') + '</button>'; }).join('') +
        (z.나머지.length && !V.다른.has(g.키) ? '<button type="button" class="more" data-a="other" data-v="' + 키 + '">다른 구역</button>' : '') + '</div></div>';
    }
    const 그림 = g.줄들.filter((l) => 사진수(l.id));
    if (그림.length) h += '<div class="pk-ph">' + 그림.map((l) => '<button type="button" data-a="photo" data-v="' + 키 + '" data-x="' + esc(l.id) + '" aria-label="' + esc(g.이름) + ' 사진 ' + 사진수(l.id) + '장"><img src="' + 품목썸네일.get(l.id).url + '" alt="">' + (사진수(l.id) > 1 ? '<i>' + 사진수(l.id) + '</i>' : '') + '</button>').join('') + '</div>';
    if (열) {
      const 지금 = 고른줄(g);
      if (범위키.indexOf(g.키) >= 0) h += '<div class="pk-tr"><em>범위</em><div class="tseg">' + [['방문', '문+틀'], ['문틀', '문틀만'], ['문짝', '문짝만']].filter(([k]) => P.종류찾기(MASTER.zones, k)).map(([k, t]) => '<button type="button" data-a="sc" data-v="' + 키 + '" data-x="' + k + '" class="' + (g.키 === k ? 'on' : '') + '" aria-pressed="' + (g.키 === k) + '">' + t + '</button>').join('') + '</div></div>';
      if (g.줄들.length > 1) h += '<div class="pk-lines">' + g.줄들.map((l, i) => '<button type="button" data-a="line" data-v="' + 키 + '" data-x="' + esc(l.id) + '" class="' + (l === 지금 ? 'on' : '') + '" aria-pressed="' + (l === 지금) + '">' + (g.m ? (i + 1) + '번' + (l.구역 === 미정 ? '' : ' ' + esc(표시구역명(l.구역))) : esc(구역글(l.구역))) + (l.개수 > 1 ? ' ' + l.개수 + '개' : '') + '</button>').join('') + '</div>';
      h += '<div class="pk-box' + (g.m ? '' : ' cnt') + (g.줄들.length > 1 ? ' multi' : '') + (범위키.indexOf(g.키) >= 0 ? ' door' : '') + '" data-box="' + esc(지금.id) + '"></div>';
      if (g.줄들.length > 1) h += '<button type="button" class="pk-same" data-a="same" data-v="' + 키 + '">' + (g.줄들.length > 2 ? '나머지 ' + (g.줄들.length - 1) + '곳도' : '다른 한 곳도') + ' 똑같이</button>';
    }
    return h + '<button type="button" class="pk-fold" data-a="open" data-v="' + 키 + '" aria-expanded="' + 열 + '">' + (열 ? '접기' : esc(접힌글(g))) + '</button></section>';
  }
  const 고른줄 = (g) => g.줄들.find((l) => l.id === V.줄[g.키]) || g.줄들[0];

  function 고르기칸() {
    if (!V.고르기) return '<div class="pk-more"><button type="button" data-a="add">+ 품목 더 넣기</button></div>';
    const 종 = P.종류들(MASTER.zones).filter((k) => k.묶음 === V.묶음 && !k.옛), 내 = 내품목();
    const 개 = (키) => { const g = 묶들.find((x) => x.키 === 키); return g ? g.개수 : 0; };
    const 줄 = (k) => '<div class="pk-pk"><div>' + esc(k.이름) + '<small>' + won(하나금액(k)) + (k.m ? ' · ' + k.기본 + 'm' : '') + '</small></div>' + 눈금('kq', k.키, 개(k.키), !개(k.키), k.이름) + '</div>';
    const 숨은 = 종.filter((k) => !k.자주 && !개(k.키)), 보일 = V.더 ? 종 : 종.filter((k) => 숨은.indexOf(k) < 0);
    let h = '<div class="pk-more"><div class="pk-card"><h2>개수만 고르세요</h2><div class="tseg">' + P.묶음들.map((m) => '<button type="button" data-a="cat" data-v="' + m + '" class="' + (V.묶음 === m ? 'on' : '') + '" aria-pressed="' + (V.묶음 === m) + '">' + m + '</button>').join('') + '</div>' + 보일.map(줄).join('');
    if (숨은.length && !V.더) h += '<button type="button" class="pk-txt" data-a="rest">' + esc(숨은.slice(0, 2).map((k) => k.이름).join(', ')) + ' 등 ' + 숨은.length + '가지 더 보기</button>';
    Object.keys(내).filter((n) => !내[n].지움 && 내[n].묶음 === V.묶음).forEach((n) => {
      const c = 개('직접:' + n), v = 내[n];
      h += '<div class="pk-pk mine"><div>' + esc(n) + '<small>' + won((v.인건비 || 0) + (v.자재비 || 0)) + (c ? '' : '<button type="button" data-a="ownfor" data-v="' + esc(n) + '" aria-label="' + esc(n) + ' 목록에서 지우기">지우기</button>') + '</small></div>' + 눈금('oq', n, c, !c, n) + '</div>';
    });
    if (V.폼) {
      const 칸 = (k, t, ph, 돈) => '<label>' + t + '<input autocomplete="off" data-k="' + k + '"' + (돈 ? ' data-won inputmode="numeric"' : '') + ' value="' + 적은값(k) + '" placeholder="' + ph + '"></label>';
      h += '<div class="pk-form"><h3>품목 직접 추가</h3>' + 칸('폼이름', '품목 이름', '예: 간살문') + '<div class="two">' + 칸('폼인', '1개 인건비', '0원', 1) + 칸('폼자', '1개 자재비', '0원', 1) + '</div>' +
        '<div class="pk-cnt"><span>개수</span>' + 눈금('fq', '', V.폼개수 + '개', V.폼개수 <= 1, '개수') + '</div>' + (V.오류 ? '<p class="pk-err" role="alert">' + esc(V.오류) + '</p>' : '') +
        '<button type="button" class="pk-pri" data-a="formok">넣기</button><button type="button" class="pk-txt" data-a="form">취소</button></div>';
    } else h += '<button type="button" class="pk-new" data-a="form">+ 품목추가<small>목록에 없는 품목을 직접 적어요</small></button>';
    return h + '<button type="button" class="pk-pri" data-a="add">다 골랐어요</button></div></div>';
  }

  const 비었나 = () => !묶들.length && !확인들().length && !사진주소.length;
  const 줄서명 = () => 묶들.map((g) => g.키 + ':' + g.줄들.map((l) => l.id + '@' + l.구역 + '×' + l.개수).join(',')).join('|') + '#' + 확인들().map((q) => q.id).join();

  function 그리기() {
    if (!보임 || !MASTER) return;
    if (현장 !== state.현장ID) { 현장 = state.현장ID; V = 처음(); }   // 다른 견적이면 펼친 것·적던 것을 잊는다
    const 앞 = document.activeElement, 자리 = 앞 && 판.contains(앞) ? ['a', 'v', 'x', 'd', 'k'].map((k) => 앞.dataset[k]) : null;
    const 커서 = 자리 && 앞.selectionStart != null ? 앞.selectionStart : null;
    돌려놓기();
    const 펼친줄 = new Set(묶들.filter((g) => V.열린.has(g.키) && !g.직접).map((g) => 고른줄(g).id));
    묶들 = 묶음읽기();
    // 펼쳐 놓고 종류(단창 → 시스템)를 바꾸면 그 줄이 다른 카드로 간다 → 그 카드를 펼쳐 이어서 고치게
    묶들.forEach((g) => { const l = g.줄들.find((x) => 펼친줄.has(x.id)); if (l && !V.열린.has(g.키)) { V.열린.add(g.키); V.줄[g.키] = l.id; } });
    V.차례 = 묶들.map((g) => g.키);
    서명 = 줄서명();
    판.innerHTML = V.고르기 ? 고르기칸() : 비었나() && !V.글넣기 ? 시작() : 받은글() + 사진칸() + 확인들().map(확인카드).join('') + 묶들.map(카드).join('') + 고르기칸();
    판.querySelectorAll('[data-box]').forEach((칸) => {
      const row = ROWS.get(칸.dataset.box);
      if (!row) return;
      const 표 = document.createComment('');
      row.box.before(표);
      옮긴.push([표, row.box]);
      칸.appendChild(row.box);
      if (window.QuoteSimple) QuoteSimple.펴기(row.item.체크_ID);
    });
    금액쓰기();
    if (자리) {
      const el = [...판.querySelectorAll('button,input,textarea')].find((b) => ['a', 'v', 'x', 'd', 'k'].every((k, i) => b.dataset[k] === 자리[i]));
      if (el && !el.disabled) { el.focus({ preventScroll: true }); if (커서 != null) try { el.setSelectionRange(커서, 커서); } catch (e) { /* 버튼 */ } }
    }
  }
  function 금액쓰기() {
    판.querySelectorAll('.pk-it').forEach((el) => {
      const g = 묶들.find((x) => x.키 === el.dataset.g);
      if (!g) return;
      el.querySelector('.pk-amt').textContent = won(묶금액(g));
      if (!V.열린.has(g.키) || g.직접) el.querySelector('.pk-fold').textContent = 접힌글(g);
    });
  }
  function 돌려놓기() {
    옮긴.forEach(([표, box]) => { if (표.parentNode) 표.replaceWith(box); });
    옮긴 = [];
  }

  /* ---------- 바꾸기 ---------- */

  /* state 를 고치고(fn) 화면을 맞춘다. fn 이 돌려준 사진 옮기기 목록은 그 뒤에 차례로.
     줄이 새로 생기거나 없어진 게 아니면(개수만) 구역 화면을 통째로 다시 만들지 않는다 */
  function 적용(fn) {
    const 줄모양 = () => Object.keys(state.선택).sort().join() + '|' + (state.도면품목 || []).map((d) => d.id + d.구역).join() + '|' + (state.직접품목 || []).map((c) => c.id + c.구역 + c.개수).join();
    const 전 = 줄모양(), 전선택 = new Set(Object.keys(state.선택).concat((state.직접품목 || []).map((c) => c.id))), y = window.scrollY;
    const 결과 = fn();
    const 옮길 = (Array.isArray(결과) ? 결과 : 결과 && 결과.앞 ? [결과] : []).filter((m) => m && (m.앞 !== m.뒤 || m.구역));
    // 만들어 둔 줄 중에 더 안 쓰는 것은 치운다 (도면 견적이 만든 plan_ 줄은 그쪽이 치운다)
    state.도면품목 = (state.도면품목 || []).filter((d) => state.선택[d.id] || String(d.id).indexOf('pk') !== 0);
    if (전 !== 줄모양()) { 파생품목붙이기(); buildAll(); } else ROWS.forEach((row, id) => { if (state.선택[id]) syncRow(row); });
    refresh();
    persist();
    그리기();
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    const 간 = new Set(옮길.map((m) => m.앞));
    const 없어진 = [...전선택].filter((id) => /^(pk|c)/.test(id) && !간.has(id) && !state.선택[id] && !(state.직접품목 || []).some((c) => c.id === id));
    사진따라가기(옮길, 없어진);
    return 결과;
  }
  /* 구역을 나누면 사진도 1장씩 따라가고, 마지막 1개가 갈 때 남은 사진이 모두 간다. 없앤 품목의 사진은 '어느 품목 사진인가요?' 로 */
  function 사진따라가기(옮길, 없어진) {
    if (!사진가능) return;
    const id = state.현장ID;
    줄서기 = 줄서기.then(async () => {
      if (옮길.length || 없어진.length) {
        let 목록 = await PDB.현장사진(id);
        for (const m of 옮길) {
          const 내것 = 목록.filter((p) => (p.태그 || []).indexOf(m.앞) >= 0);
          for (const p of (m.모두 ? 내것 : 내것.slice(0, 1))) {
            const 표시 = Object.assign({}, p.표시);
            if (m.앞 !== m.뒤 && 표시[m.앞]) { 표시[m.뒤] = 표시[m.앞]; delete 표시[m.앞]; }
            await PDB.필드저장(p.id, Object.assign({ 태그: [...new Set(p.태그.map((t) => (t === m.앞 ? m.뒤 : t)))], 표시 }, p.태그.length === 1 ? { 구역: m.구역 } : {}));
          }
          목록 = await PDB.현장사진(id);
        }
        for (const p of 목록) {
          const 남 = (p.태그 || []).filter((t) => 없어진.indexOf(t) < 0);
          if (남.length !== (p.태그 || []).length) await PDB.필드저장(p.id, Object.assign({ 태그: 남 }, 남.length ? {} : { 구역: 미분류사진 }));
        }
      }
      if (state.현장ID === id) await 구역장수갱신();
    }).catch((e) => console.warn('사진 따라 옮기기 실패', e));
  }
  const 사진붙이기 = (ids, 뒤들) => {   // ids[i] → 뒤들[i] { id, 구역 }
    const 견적 = state.현장ID;
    줄서기 = 줄서기.then(async () => {
      for (let i = 0; i < ids.length; i++) await PDB.필드저장(ids[i], { 태그: [뒤들[i].id], 구역: 뒤들[i].구역 });
      if (state.현장ID === 견적) await 구역장수갱신();
    }).catch((e) => 사진못씀(e));
  };

  async function 사진넣기(파일들) {
    if (!파일들.length) return;
    const 견적 = 현장ID확보();
    toast('사진 ' + 파일들.length + '장 넣는 중…');
    const 안됨 = [];
    for (const f of 파일들) {
      try { await PDB.추가(견적, 미분류사진, f); } catch (e) { 안됨.push(await 사진실패이유(e, f)); }
    }
    if (state.현장ID !== 견적) return;
    await 구역장수갱신();
    toast(안됨.length ? 안됨.length + '장은 못 넣었어요 · ' + 안됨[0] : '사진 ' + 파일들.length + '장 넣었어요');
  }

  async function 글읽기() {
    const 글 = (V.적은.글 || '').trim();
    if (V.읽는중) return;
    if (!글) { V.오류 = '받은 내용을 적어 주세요.'; 그리기(); return; }
    const 본 = V;
    V.읽는중 = true; V.오류 = ''; 그리기();
    const r = await QuoteDraft.읽기(글);
    본.읽는중 = false;
    if (r.오류) { if (V === 본) { V.오류 = r.오류; 그리기(); } else toast(r.오류); return; }
    V.적은.글 = ''; V.글넣기 = false;
    파생품목붙이기(); buildAll(); refresh(); persist();
    toast('품목 ' + r.담음 + '개를 넣었어요' + (r.확인.length ? ' · 금액 정할 것 ' + r.확인.length + '개' : ''));
    window.scrollTo({ top: 0 });
  }

  // 직접 추가한 품목은 다음 견적에도 나오게 폰과 서버(단어장 웹훅, '품목:이름' 열쇠)에 둔다 — 단가('단가:이름')와 같은 길
  function 내품목저장(이름, 값) {
    save(내품목KEY, Object.assign(내품목(), { [이름]: 값 }));
    const 키 = 업체키();
    if (!키) return;
    fetch(CONFIG.wordbookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 키, 단어장: { ['품목:' + 이름]: JSON.stringify(값) } }) }).catch(() => { /* 폰에는 저장됐다 */ });
  }
  let 받았나 = false;
  function 내품목받기() {
    const 키 = 업체키();
    if (받았나 || !키) return;
    받았나 = true;
    fetch(CONFIG.wordbookUrl + '?key=' + encodeURIComponent(키)).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const 받은 = {};
      Object.entries((j && j.단어장) || {}).forEach(([k, v]) => { if (k.indexOf('품목:') === 0) try { const x = JSON.parse(v); if (x && 묶음맞나(x.묶음)) 받은[k.slice(3)] = x; } catch (e) { /* 깨진 값은 건너뛴다 */ } });
      if (!Object.keys(받은).length) return;
      save(내품목KEY, Object.assign(내품목(), 받은));
      if (V.고르기 && !V.폼) 그리기();
    }).catch(() => { 받았나 = false; });
  }
  const 묶음맞나 = (m) => P.묶음들.indexOf(m) >= 0;

  const 토글 = (집, 값) => { if (집.has(값)) 집.delete(값); else 집.add(값); };
  const 묶 = (b) => 묶들.find((g) => g.키 === b.dataset.v);
  const 일 = {
    read: 글읽기,
    text: () => { V.글넣기 = !V.글넣기; V.글보기 = false; V.오류 = ''; 그리기(); },
    raw: () => { V.글보기 = !V.글보기; 그리기(); },
    pics: () => 파일.click(),
    plan: () => $('#plToggle').click(),
    add: () => { V.고르기 = !V.고르기; V.폼 = false; V.오류 = ''; 그리기(); 위로(); if (V.고르기) 내품목받기(); },
    rest: () => { V.더 = true; 그리기(); },
    cat: (b) => { V.묶음 = b.dataset.v; V.더 = false; 그리기(); },
    kq: (b) => { const 키 = b.dataset.v; if (b.dataset.d === '1') 적용(() => { P.더하기(MASTER.zones, state, 키); }); else 덜기(묶들.find((g) => g.키 === 키)); },
    oq: (b) => {
      const n = b.dataset.v, v = 내품목()[n];
      if (b.dataset.d === '1') 적용(() => { P.직접넣기(state, { 이름: n, 인건비: v.인건비, 자재비: v.자재비, 개수: 1 }); });
      else 덜기(묶들.find((g) => g.키 === '직접:' + n));
    },
    ownfor: (b) => { 내품목저장(b.dataset.v, Object.assign({}, 내품목()[b.dataset.v], { 지움: true })); 그리기(); toast('‘' + b.dataset.v + '’ 을(를) 목록에서 지웠어요'); },
    form: () => { V.폼 = !V.폼; V.오류 = ''; V.폼개수 = 1; 그리기(); const i = 판.querySelector('[data-k="폼이름"]'); if (i) { i.focus({ preventScroll: true }); i.closest('.pk-form').scrollIntoView({ block: 'center' }); } },
    fq: (b) => { V.폼개수 = Math.max(1, V.폼개수 + Number(b.dataset.d)); 그리기(); },
    formok: () => {
      const 이름 = (V.적은.폼이름 || '').trim(), 인 = 숫자(V.적은.폼인), 자 = 숫자(V.적은.폼자);
      V.오류 = !이름 ? '품목 이름을 적어 주세요.' : !isFinite(인) && !isFinite(자) ? '인건비나 자재비 중 하나는 적어 주세요.' : '';
      if (V.오류) { 그리기(); return; }
      const 값 = { 묶음: V.묶음, 인건비: isFinite(인) ? Math.round(인) : 0, 자재비: isFinite(자) ? Math.round(자) : 0 }, n = V.폼개수;
      내품목저장(이름, 값);
      V.폼 = false; V.적은.폼이름 = V.적은.폼인 = V.적은.폼자 = '';
      적용(() => { P.직접넣기(state, { 이름, 인건비: 값.인건비, 자재비: 값.자재비, 개수: n }); });
      toast('‘' + 이름 + '’ ' + n + '개 넣었어요 · 다음 견적에도 나와요');
    },
    qty: (b) => { const g = 묶(b); if (b.dataset.d === '1') 적용(() => { P.하나더(MASTER.zones, state, g); }); else 덜기(g); },
    del: (b) => { const g = 묶(b); 적용(() => { g.줄들.forEach((l) => { delete state.선택[l.id]; }); }); toast(g.이름 + ' 뺐어요'); },
    split: (b) => { 토글(V.나눔, b.dataset.v); 그리기(); },
    other: (b) => { V.다른.add(b.dataset.v); 그리기(); },
    open: (b) => { const g = 묶(b); if (g.직접) { 직접입력열기(g.줄들[0].구역, g.줄들[0].id); return; } 토글(V.열린, g.키); 그리기(); },
    amt: (b) => {
      const g = 묶(b);
      if (g.직접) { 직접입력열기(g.줄들[0].구역, g.줄들[0].id); return; }
      if (g.줄들.length === 1) { ROWS.get(g.줄들[0].id).amt.click(); return; }
      V.열린.add(g.키); 그리기();
      toast('여러 곳이라 한 곳씩 고쳐요. 곳을 고르고 금액을 누르세요');
    },
    line: (b) => { V.줄[b.dataset.v] = b.dataset.x; 그리기(); },
    same: (b) => { const g = 묶(b), id = 고른줄(g).id; let n = 0; 적용(() => { n = P.똑같이(state, g, id); }); toast(n + '곳에도 똑같이 넣었어요'); },
    sc: (b) => {
      const g = 묶(b), 새 = b.dataset.x;
      if (g.키 === 새) return;
      V.열린.add(새); if (V.나눔.has(g.키)) V.나눔.add(새);
      V.차례 = V.차례.map((k) => (k === g.키 && V.차례.indexOf(새) < 0 ? 새 : k));
      적용(() => P.종류바꾸기(MASTER.zones, state, g, 새));
    },
    zone: (b) => {
      const g = 묶(b), z = b.dataset.x, 있 = g.줄들.some((l) => l.구역 === z);
      적용(() => (있 && (!g.m || !g.미정수) ? P.구역빼기(MASTER.zones, state, g, z) : P.구역넣기(MASTER.zones, state, g, z, 사진있는())));
    },
    photo: (b) => {
      const g = 묶(b);
      const l = g.줄들.find((x) => x.id === b.dataset.x) || (V.열린.has(g.키) && !g.직접 ? 고른줄(g) : g.줄들.find((x) => !사진수(x.id)) || g.줄들[0]);
      사진트레이열기(l.구역, { 구역: l.구역, 체크_ID: l.id, 품목명: g.이름 + (g.줄들.length > 1 && l.구역 !== 미정 ? ' · ' + 표시구역명(l.구역) : '') });
    },
    pick: (b) => { 토글(V.고른사진, b.dataset.v); 그리기(); },
    drop: () => {
      const ids = 사진주소.filter((x) => V.고른사진.has(String(x.id))).map((x) => x.id);
      if (!confirm('고른 사진 ' + ids.length + '장을 지울까요?')) return;
      V.고른사진.clear();
      줄서기 = 줄서기.then(async () => { for (const id of ids) await PDB.삭제(id); await 구역장수갱신(); }).catch((e) => 사진못씀(e));
    },
    put: (b) => {
      const ids = 사진주소.filter((x) => V.고른사진.has(String(x.id))).map((x) => x.id), 값 = b.dataset.v.slice(2), 새로 = b.dataset.v[0] === 'k';
      if (!ids.length) return;
      V.고른사진.clear();
      if (새로) 적용(() => { ids.forEach(() => P.더하기(MASTER.zones, state, 값)); });
      const g = 묶들.find((x) => x.키 === 값);
      // 사진이 없는 줄부터 1장씩, 남으면 처음 줄부터
      const 빈 = g.줄들.filter((l) => !사진수(l.id)), 줄 = 빈.length ? 빈 : g.줄들;
      사진붙이기(ids, ids.map((x, i) => { const l = 줄[i % 줄.length]; return { id: l.id, 구역: l.구역 }; }));
      toast(g.이름 + '에 사진 ' + ids.length + '장 붙였어요');
    },
    ans: (b) => 답하기(b.dataset.v, (q) => P.단가로넣기(MASTER.zones, state, q, b.dataset.x), '이름:'),
    ansown: (b) => { const v = 내품목()[b.dataset.x]; 답하기(b.dataset.v, (q) => P.직접넣기(state, { 이름: q.이름, 구역: q.구역, 인건비: v.인건비, 자재비: v.자재비, 개수: q.개수 }), '직접:'); },
    own: (b) => {
      const v = 숫자(V.적은['q' + b.dataset.v]);
      if (!(v > 0)) { const i = 판.querySelector('[data-k="q' + b.dataset.v + '"]'); i.focus(); toast('금액을 적어 주세요'); return; }
      답하기(b.dataset.v, (q) => P.직접넣기(state, { 이름: q.이름, 구역: q.구역, 금액: v, 개수: q.개수 }), '직접:');
    },
    askdel: (b) => { 적용(() => { state.확인품목 = 확인들().filter((q) => q.id !== b.dataset.v); }); toast('뺐어요'); },
  };
  function 덜기(g) {
    if (!g) return;
    적용(() => { P.하나덜(state, g, 사진있는()); });
    if (g.개수 <= 1) toast(g.이름 + ' 뺐어요');
  }
  function 답하기(id, 넣기, 앞글) {
    const q = 확인들().find((x) => x.id === id);
    if (!q) return;
    V.차례 = [앞글 + q.이름].concat(V.차례.filter((k) => k !== 앞글 + q.이름));
    적용(() => { if (넣기(q)) state.확인품목 = 확인들().filter((x) => x !== q); });
  }
  const 위로 = () => { if (판.getBoundingClientRect().top < 0) 판.scrollIntoView(); };

  판.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b && !b.disabled && 판.contains(b)) 일[b.dataset.a](b);
  });
  판.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (e.target.hasAttribute('data-won')) 금액칸맞춤(e.target);
    V.적은[k] = e.target.value;
  });
  판.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT' || !e.target.dataset.k) return;
    const b = e.target.closest('.pk-won, .pk-form');
    if (b) { e.preventDefault(); b.querySelector('.pk-pri').click(); }
  });
  파일.addEventListener('change', () => { const 들 = [...파일.files]; 파일.value = ''; 사진넣기(들); });

  /* ---------- quote_pro.js 가 부르는 것 ---------- */
  function 탭으로() {
    if (상가인가()) return false;
    구역탭고르기(고른탭);
    return true;
  }
  window.QuotePickView = {
    붙이기(bar) { 돌려놓기(); bar.after(판); },
    보이기(on) {
      if (!on) 돌려놓기();
      보임 = on;
      판.hidden = !on;
      if (on) 그리기();
    },
    새로() {   // refresh 끝. 카드 안에서 길이·모양을 고치는 중이면 금액 글자만 바꾼다
      if (!보임 || !판.isConnected) return;
      묶들 = 묶음읽기();
      if (줄서명() !== 서명 || 현장 !== state.현장ID) { const y = window.scrollY; 그리기(); if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y); } else 금액쓰기();
    },
    사진새로(전체) {
      const 옛요청 = ((state.요청 || {}).줄 || []).length;   // 전에 쓰던 입력 화면의 미분류 사진은 그 화면 것
      사진들 = 옛요청 ? [] : 전체.filter((p) => p.구역 === 미분류사진 && !(p.태그 || []).length);
      사진주소.forEach((x) => URL.revokeObjectURL(x.url));
      사진주소 = 사진들.map((p) => ({ id: p.id, url: URL.createObjectURL(p.thumb || p.blob) }));
      const 있는 = new Set(사진주소.map((x) => String(x.id)));
      [...V.고른사진].forEach((id) => { if (!있는.has(id)) V.고른사진.delete(id); });
      그리기();
    },
    탭숫자(b) {
      if (!b) return;
      const n = 묶음읽기().reduce((a, g) => a + g.개수, 0) + 확인들().reduce((a, q) => a + q.개수, 0), el = b.querySelector('b');
      el.hidden = !n; el.textContent = n; b.classList.toggle('has', n > 0);
    },
    체크넘기기(item, 구역) {   // 구역 탭에서 체크: 구역을 안 정한 같은 품목이 있으면 그중 1개를 여기로
      let m = null;
      const 미리 = JSON.parse(JSON.stringify(state));
      const 본 = P.체크넘기기(MASTER.zones, 미리, item, 구역);
      if (!본) return false;
      적용(() => (m = P.체크넘기기(MASTER.zones, state, item, 구역)));
      toast('구역을 안 정한 ' + m.이름 + ' 중 1개를 ' + 표시구역명(구역) + '에 넣었어요');
      return true;
    },
    글열기() {   // ⋮ [요청 붙여넣기]
      if (!탭으로()) { toast('상가 견적에서는 쓸 수 없어요'); return; }
      V.고르기 = false; V.글보기 = false; V.오류 = ''; V.글넣기 = !비었나();
      그리기();
      const t = 판.querySelector('textarea'); if (t) t.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    },
    첫화면() { if (탭으로()) window.scrollTo({ top: 0 }); },
    발행목록() {
      const el = $('#pubList'), 막기 = 확인들();
      el.hidden = 상가인가();
      $('#doPublish').hidden = !el.hidden && 막기.length > 0;
      if (el.hidden) return;
      const g들 = 묶음읽기(), 미 = g들.reduce((a, g) => a + g.미정수, 0);
      el.innerHTML = (막기.length ? '<p class="warn">금액을 안 정한 품목이 있어요: ' + 막기.map((q) => esc((q.구역 ? 표시구역명(q.구역) + ' ' : '') + q.이름)).join(', ') + '</p><button type="button" class="pk-pri">금액 정하러 가기</button>' : '') +
        '<details' + (g들.length <= 8 ? ' open' : '') + '><summary>보내는 품목 ' + g들.reduce((a, g) => a + g.개수, 0) + '개</summary>' +
        g들.map((g) => '<div><span>' + esc(g.이름) + (g.묶음값 ? '' : ' ' + g.개수 + '개') + '<small>' + esc(g.미정수 === g.개수 ? '구역 안 정함' : 구역요약(g) || '전체공통') + '</small></span><b>' + won(묶금액(g)) + '</b></div>').join('') + '</details>' +
        (미 ? '<p class="hint">구역을 안 정한 품목은 개수로 나가요. 안 나눠도 발행할 수 있어요.</p>' : '');
      const b = el.querySelector('.pk-pri');
      if (b) b.onclick = () => { closePublish(); V.고르기 = false; 탭으로(); 그리기(); const c = 판.querySelector('.pk-ask'); if (c) c.scrollIntoView({ block: 'center' }); };
    },
  };
  document.addEventListener('click', (e) => { if (e.target.closest('#draftToggle')) window.QuotePickView.글열기(); });
})();
