/* 방문견적 '고른 품목' 화면의 셈 (2027-01-02 사장님 목업 확정). DOM/네트워크 없음. 화면은 quote_pick_view.js.
   견적요청 작성하기(① 품목 ② 사진별 견적 ③ 합산)와 방문견적을 한 목록으로 합쳤다 — 품목은 '종류 × 개수' 로 먼저 넣고, 어느 방인지는 나중에 나눈다.

   새 저장 칸을 만들지 않고 방문견적이 쓰던 것을 그대로 쓴다 (그래서 금액·발행·저장함·견적서가 전과 같다):
     · 구역을 안 정한 품목 = '구역 미정' 구역(quote_zones.js 가 늘 붙임)에 만든 줄. state.도면품목 [{ id, 구역, 기준, 이름 }] + state.선택[id]
       세트·개 품목은 한 줄에 수량으로(방문 5세트), m 품목은 하나에 한 줄(샤시1 3m, 샤시2 3m …)
     · 구역을 정하면 그 구역의 원래 품목 줄로 옮기고, 그 구역에 없던 품목이면 그 구역에 새 줄을 만든다
     · 목록에 없는 품목(직접 추가) = state.직접품목, 개수는 c.개수 (금액 = 모두 더한 금액)
   구역을 바꾸면 줄 id 가 바뀌므로, 사진을 따라 옮기라고 [{ 앞, 뒤, 구역, 모두 }] 를 돌려준다.
   state 를 그 자리에서 고친다. 부른 쪽이 파생품목붙이기 → buildAll → refresh → persist 한다.
   node 테스트: test/quote_pick.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./request_price.js'), require('./request_draft.js'), require('./quote_zones.js'), require('./quote_shapes.js'));
  else root.QuotePick = factory(root.RequestPrice, root.RequestDraft, root.QuoteZones, root.QuoteShapes);
})(typeof self !== 'undefined' ? self : this, function (RP, RD, QZ, QS) {
  'use strict';

  const 미정 = QZ.미정구역;
  const 붙임 = (s) => String(s == null ? '' : s).replace(/\s+/g, '');
  const 뿌리 = (s) => 붙임(s).replace(/\d+$/, '');
  const 묶음들 = ['문', '샤시', '가구', '기타'];
  // 자주 쓰는 것부터. 여기 없는 것은 그 뒤에 마스터 순서로
  const 앞순서 = ['방문', '화장실문', '중문', '현관문', '방화문', '터닝도어', '세탁실문', '실외기실문', '문짝', '문틀',
    '샤시(2중창)', '샤시(단창)', '시스템샤시', '싱크대', '붙박이장', '신발장', '냉장고장', '수납장', '화장대', '싱크대 상부장', '싱크대 하부장', '등박스', '아트월', '가벽', '웨인스코팅'];
  const 보일이름 = { 방문: '방문+틀', 화장실문: '화장실문+틀', '샤시(2중창)': '샤시 (2중창)', '샤시(단창)': '샤시 (단창)', 문틀: '방문 문틀만', 문짝: '방문 문짝만' };
  const 이름글 = (키) => 보일이름[키] || 키;

  function 묶음of(이름) {
    const n = 붙임(이름);
    if (/샤시|2중창/.test(n) || QS.분류(n) === '샤시') return '샤시';
    if (/장|싱크대|화장대|침대/.test(n) && !/화장실/.test(n)) return '가구';
    if (/문|터닝도어/.test(n) || QS.분류(n) === '문') return '문';
    return '기타';
  }
  let 번호 = 0;
  const 새ID = (앞) => 앞 + Date.now().toString(36) + (++번호).toString(36) + Math.random().toString(36).slice(2, 5);

  /* 고를 수 있는 종류 = 마스터의 공통 품목을 단가(옵션 품목명)마다 하나씩.
     [{ 키, 이름, 묶음, 단위, m, 기본(길이), 기준(체크_ID), 옵션, 단가(1개·1m 금액의 바탕) }] */
  function 종류들(zones) {
    const 표 = new Map();
    (zones || []).forEach((z) => {
      if (z.상가 || z.구역 === 미정) return;
      z.items.forEach((it) => {
        if (it.적용평형 !== '공통' || it.파생 || it.도면추가) return;
        (it.옵션들 || [it]).forEach((o, i) => {
          const 키 = o.품목명 || it.표시_품목명;
          if (/\(실측\)/.test(it.표시_품목명)) return;
          // 같은 단가를 '거실베란다 통로문' 같은 줄도 쓴다 → 이름이 품목명과 같은 줄('방문')을 바탕으로 삼는다
          const 이름 = 뿌리(it.표시_품목명), 맞음 = 이름 === 붙임(키) ? 2 : 붙임(키).indexOf(이름) >= 0 ? 1 : 0, 앞 = 표.get(키);
          if (앞) { if (맞음 > 앞.맞음) Object.assign(앞, { 기준: it.체크_ID, 옵션: i, 단가: o, 맞음 }); return; }
          const m = (o.단위 || it.단위) === 'm', 묶음 = 묶음of(키);
          표.set(키, { 키, 이름: 이름글(키), 옛: !!o.옛종류, 자주: 앞순서.indexOf(키) >= 0, 묶음, 단위: o.단위 || it.단위, m, 기준: it.체크_ID, 옵션: i, 단가: o, 맞음,
            기본: !m ? 1 : RP.보통길이[키] || (묶음 === '샤시' ? 3 : 묶음 === '가구' ? 2 : it.기본수량 || 1) });
        });
      });
    });
    const 차례 = (k) => { const i = 앞순서.indexOf(k.키); return i < 0 ? 99 : i; };
    return [...표.values()].map((k, i) => [k, i]).sort((a, b) => 차례(a[0]) - 차례(b[0]) || a[1] - b[1]).map((x) => x[0]);
  }
  const 종류찾기 = (zones, 키) => 종류들(zones).find((k) => 붙임(k.키) === 붙임(키)) || null;

  /* 고른 줄 전부 (마스터 품목 + 직접 적은 품목). 개수: 세트·개 품목은 수량, m 품목은 한 줄이 1개 */
  function 줄들(zones, state, 보이는가) {
    const out = [];
    (zones || []).forEach((z) => {
      z.items.forEach((it) => {
        const s = state.선택[it.체크_ID];
        if (!s || (보이는가 && !보이는가(it))) return;
        const o = (it.옵션들 || [])[s.옵션 || 0] || it;
        const m = (o.단위 || it.단위) === 'm', 묶음값 = it.적용평형 !== '공통';
        const 키 = it.따로 || 묶음값 ? '이름:' + it.표시_품목명 : o.품목명 || it.표시_품목명;
        out.push({ id: it.체크_ID, 구역: z.구역, 키, 이름: it.따로 || 묶음값 ? it.표시_품목명 : 이름글(키), 줄이름: it.표시_품목명, item: it, m, 묶음값, 개수: m || 묶음값 ? 1 : s.수량 || 1, 길이: m ? s.수량 : 0 });
      });
      (state.직접품목 || []).filter((c) => c.구역 === z.구역).forEach((c) => {
        out.push({ id: c.id, 구역: z.구역, 키: '직접:' + c.품목명, 이름: c.품목명, 줄이름: c.품목명, 직접: c, m: false, 개수: c.개수 || 1, 길이: 0 });
      });
    });
    return out;
  }
  /* 같은 종류끼리 한 칸. 순서는 처음 고른 차례(차례 = 앞에 그린 키 목록)를 지키고 새것은 뒤에 */
  function 묶기(줄, 차례) {
    const 표 = new Map();
    줄.forEach((l) => {
      if (!표.has(l.키)) 표.set(l.키, { 키: l.키, 이름: l.이름, 줄들: [], 개수: 0, 미정수: 0, m: l.m, 묶음값: l.묶음값, 직접: !!l.직접 });
      const g = 표.get(l.키);
      g.줄들.push(l); g.개수 += l.개수;
      if (l.구역 === 미정) g.미정수 += l.개수;
    });
    const 앞 = (차례 || []).filter((k) => 표.has(k));
    return 앞.concat([...표.keys()].filter((k) => 앞.indexOf(k) < 0)).map((k) => 표.get(k));
  }

  /* ---------- 줄 만들고 옮기기 ---------- */

  // 손으로 고친 금액(고정)은 개수를 바꾸면 그 비율로 따라간다 — 말없이 표 단가로 돌아가지 않게
  function 고정비율(s, 비) {
    if (!s.고정 || 비 === 1) return;
    const k = Object.assign({}, s.고정);
    k.금액 = Math.round(k.금액 * 비);
    if (k.인건비 != null) { k.인건비 = Math.round(k.인건비 * 비); k.자재비 = k.금액 - k.인건비; }
    if (k.원래 != null) k.원래 = Math.round(k.원래 * 비);
    s.고정 = k;
  }
  function 수량맞춤(s, n) { 고정비율(s, n / (s.수량 || 1)); s.수량 = n; }

  // 이 구역에서 이 품목을 받을 빈 원래 줄 ('화장실 샤시' 처럼 이름이 다른 자리는 쓰지 않는다)
  function 빈자리(zones, state, 구역, 기준이름, 키) {
    const z = zones.find((x) => x.구역 === 구역);
    if (!z || 구역 === 미정) return null;
    for (const it of z.items) {
      if (it.적용평형 !== '공통' || it.파생 || it.도면추가 || state.선택[it.체크_ID] || 뿌리(it.표시_품목명) !== 뿌리(기준이름)) continue;
      const i = (it.옵션들 || [it]).findIndex((o) => 붙임(o.품목명 || it.표시_품목명) === 붙임(키));
      if (i >= 0) return { id: it.체크_ID, 옵션: i };
    }
    return null;
  }
  const 종류원본 = (zones, id) => { for (const z of zones) for (const it of z.items) if (it.체크_ID === id) return it; return null; };
  // 그 구역에 새 줄 (도면 견적과 같은 길 — 단가·종류는 기준 품목 그대로)
  function 새줄(zones, state, 구역, 기준, 이름, 따로) {
    const z = zones.find((x) => x.구역 === 구역) || { items: [] };
    const 쓴 = new Set(z.items.map((it) => it.표시_품목명).concat((state.도면품목 || []).filter((d) => d.구역 === 구역).map((d) => d.이름)));
    const 바탕 = 이름.replace(/\d+$/, '');
    const 원 = 종류원본(zones, 기준), 번호붙음 = !따로 && 원 && /\d$/.test(원.표시_품목명);   // '샤시1' 처럼 번호로 부르는 품목은 1부터
    let n = 번호붙음 ? 0 : 1, 새 = 번호붙음 ? 바탕 + (++n) : 따로 ? 이름 : 바탕;
    while (쓴.has(새)) 새 = 바탕 + (++n);
    const d = { id: 새ID('pk'), 구역, 기준, 이름: 새 };
    if (따로) d.따로 = true;
    (state.도면품목 = state.도면품목 || []).push(d);
    return d.id;
  }
  // 뿌리 이름: 샤시(2중창)·시스템샤시는 '샤시' 줄에 종류로 들어간다
  const 줄바탕 = (zones, k) => { const it = 종류원본(zones, k.기준); return it ? it.표시_품목명.replace(/\d+$/, '') : k.키; };

  /* 종류 하나를 1개 더한다. 구역을 안 주면 '구역 미정'. 길이를 안 주면 같은 종류의 마지막 줄 길이·모양을 따라간다 */
  function 더하기(zones, state, 키, 구역, 길이) {
    const k = 종류찾기(zones, 키);
    if (!k) return null;
    const 곳 = 구역 || 미정;
    const 도 = state.도면품목 || [];
    const 같은 = (id) => { const d = 도.find((x) => x.id === id), s = state.선택[id]; return d && s && !d.따로 && d.종류 === k.키 && d.구역 === 곳; };
    if (!k.m && 곳 === 미정) {
      const 있 = 도.find((d) => 같은(d.id));
      if (있) { 수량맞춤(state.선택[있.id], state.선택[있.id].수량 + 1); return 있.id; }
    }
    const 본 = 줄들(zones, state).filter((l) => l.키 === k.키 && l.item).concat(도.filter((d) => d.종류 === k.키 && state.선택[d.id]).map((d) => ({ id: d.id }))).pop();
    const 앞 = 본 && state.선택[본.id];
    const s = { 수량: k.m ? 길이 || (앞 && 앞.수량) || k.기본 : 1, 난이도: (앞 && 앞.난이도) || 1, 옵션: k.옵션 };
    if (앞) ['모양', 'MDF', '손잡이', '반창', '양쪽면'].forEach((c) => { if (앞[c]) s[c] = 앞[c]; });
    const 바탕 = 줄바탕(zones, k);
    const 빈 = 빈자리(zones, state, 곳, 바탕, k.키);
    let id;
    if (빈) { id = 빈.id; s.옵션 = 빈.옵션; }
    else {
      id = 새줄(zones, state, 곳, k.기준, 바탕);
      state.도면품목.find((d) => d.id === id).종류 = k.키;
    }
    state.선택[id] = s;
    return id;
  }

  const 지우기 = (state, id) => {
    delete state.선택[id];
    if (state.설명) delete state.설명[id];
    state.도면품목 = (state.도면품목 || []).filter((d) => d.id !== id);
  };
  function 직접수량(c, n) {
    const 비 = n / (c.개수 || 1);
    c.금액 = Math.round(c.금액 * 비);
    if (c.인건비 != null) { c.인건비 = Math.round(c.인건비 * 비); c.자재비 = c.금액 - c.인건비; }
    c.개수 = n;
  }
  // 한 묶음에서 1개 더 / 1개 덜. 덜 때는 구역을 안 정한 것, 그중 사진 없는 것부터
  function 하나더(zones, state, g) {
    const l = g.줄들.find((x) => x.구역 === 미정) || g.줄들[g.줄들.length - 1];
    if (l.직접) {
      if (l.구역 === 미정) { 직접수량(l.직접, l.개수 + 1); return; }
      const c = Object.assign({}, l.직접, { id: 새ID('c') });
      직접수량(c, 1); c.구역 = 미정; state.직접품목.push(c);
      return;
    }
    if (!l.item.따로) { 더하기(zones, state, g.키); return; }
    const s = state.선택[l.id];
    if (!l.m) { 수량맞춤(s, s.수량 + 1); return; }
    const id = 새줄(zones, state, l.구역, 기준ID(state, l), l.줄이름, true);
    state.선택[id] = JSON.parse(JSON.stringify(s));
  }
  function 하나덜(state, g, 사진있는) {
    const 사 = 사진있는 || new Set();
    const 후보 = g.줄들.slice().reverse();
    const l = 후보.find((x) => x.구역 === 미정 && !사.has(x.id)) || 후보.find((x) => x.구역 === 미정) || 후보.find((x) => !사.has(x.id)) || 후보[0];
    if (l.직접) {
      if (l.개수 > 1) 직접수량(l.직접, l.개수 - 1);
      else state.직접품목 = state.직접품목.filter((c) => c !== l.직접);
    } else if (!l.m && !l.묶음값 && l.개수 > 1) 수량맞춤(state.선택[l.id], l.개수 - 1);
    else 지우기(state, l.id);
  }
  const 기준ID = (state, l) => { const d = (state.도면품목 || []).find((x) => x.id === l.id); return d ? d.기준 : l.id; };

  /* 줄 l 에서 1개를 다른 구역으로. 사진을 따라 옮길 정보를 돌려준다 */
  function 옮기기(zones, state, l, 구역, 자리) {
    const 모두 = l.개수 <= 1;
    if (l.직접) {
      const 본 = (state.직접품목 || []).find((c) => 구역 === 미정 && c !== l.직접 && c.구역 === 미정 && c.품목명 === l.직접.품목명);
      const 하나 = Object.assign({}, l.직접); 직접수량(하나, 1);
      if (본) { const n = (본.개수 || 1) + 1; 본.금액 += 하나.금액; if (본.인건비 != null) { 본.인건비 += 하나.인건비 || 0; 본.자재비 = 본.금액 - 본.인건비; } 본.개수 = n; }
      if (모두) {
        if (본) { state.직접품목 = state.직접품목.filter((c) => c !== l.직접); return { 앞: l.id, 뒤: 본.id, 구역, 모두 }; }
        l.직접.구역 = 구역;
        return { 앞: l.id, 뒤: l.id, 구역, 모두 };
      }
      직접수량(l.직접, l.개수 - 1);
      if (본) return { 앞: l.id, 뒤: 본.id, 구역, 모두 };
      하나.id = 새ID('c'); 하나.구역 = 구역; 하나.개수 = 1;
      state.직접품목.push(하나);
      return { 앞: l.id, 뒤: 하나.id, 구역, 모두 };
    }
    const s = state.선택[l.id], 기준 = 기준ID(state, l), 따로 = l.item.따로;
    const 새 = JSON.parse(JSON.stringify(s));
    if (!l.m) 수량맞춤(새, 1);
    const 설명 = (state.설명 || {})[l.id];
    // 세트·개 품목을 미정으로 돌릴 때는 미정 줄에 합친다
    const 미정줄 = 구역 === 미정 && !l.m && (state.도면품목 || []).find((d) => d.구역 === 미정 && state.선택[d.id] && (따로 ? d.이름 === l.줄이름 : d.종류 === l.키));
    let 뒤;
    if (미정줄) { 뒤 = 미정줄.id; 수량맞춤(state.선택[뒤], state.선택[뒤].수량 + 1); }
    else {
      const 빈 = 자리 || (따로 ? null : 빈자리(zones, state, 구역, l.줄이름, l.키));
      if (빈) { 뒤 = 빈.id; 새.옵션 = 빈.옵션; }
      else {
        뒤 = 새줄(zones, state, 구역, 기준, l.줄이름, 따로);
        if (!따로) state.도면품목.find((d) => d.id === 뒤).종류 = l.키;
      }
      state.선택[뒤] = 새;
      if (설명) (state.설명 = state.설명 || {})[뒤] = 설명;
    }
    if (모두 || l.m) 지우기(state, l.id);
    else 수량맞춤(s, s.수량 - 1);
    return { 앞: l.id, 뒤, 구역, 모두: 모두 || l.m };
  }
  // 구역을 눌렀다: 안 정한 것이 있으면 1개를 그 구역으로 (사진 붙은 것부터)
  function 구역넣기(zones, state, g, 구역, 사진있는) {
    const 사 = 사진있는 || new Set();
    const 남 = g.줄들.filter((l) => l.구역 === 미정);
    const l = 남.find((x) => 사.has(x.id)) || 남[0];
    return l ? 옮기기(zones, state, l, 구역) : null;
  }
  function 구역빼기(zones, state, g, 구역) {
    const l = g.줄들.filter((x) => x.구역 === 구역).pop();
    return l ? 옮기기(zones, state, l, 미정) : null;
  }

  /* 구역 화면에서 품목을 체크했다: 구역을 안 정한 같은 품목이 있으면 새로 더하지 않고 그중 1개를 그 자리로 (개수가 두 번 세지지 않게) */
  function 체크넘기기(zones, state, item, 구역) {
    if (구역 === 미정 || item.적용평형 !== '공통' || item.파생 || item.따로) return null;
    for (const l of 줄들(zones, state)) {
      if (l.구역 !== 미정 || l.직접 || l.item.따로 || 뿌리(l.줄이름) !== 뿌리(item.표시_품목명)) continue;
      const i = (item.옵션들 || [item]).findIndex((o) => 붙임(o.품목명 || item.표시_품목명) === 붙임(l.키));
      if (i >= 0) return Object.assign(옮기기(zones, state, l, 구역, { id: item.체크_ID, 옵션: i }), { 이름: l.이름 });
    }
    return null;
  }

  /* 묶음을 통째로 다른 종류로 (방문 문+틀 ↔ 문틀만 ↔ 문짝만). 구역·개수·모양은 그대로, 고정 금액은 풀린다 */
  function 종류바꾸기(zones, state, g, 새키) {
    const k = 종류찾기(zones, 새키);
    if (!k || g.키 === 새키) return [];
    return g.줄들.map((l) => {
      const s = JSON.parse(JSON.stringify(state.선택[l.id]));
      delete s.고정; delete s.범위; s.옵션 = k.옵션;
      지우기(state, l.id);
      const 바탕 = 줄바탕(zones, k);
      const 같은 = l.구역 === 미정 && (state.도면품목 || []).find((d) => d.구역 === 미정 && d.종류 === k.키 && state.선택[d.id]);
      if (같은) { 수량맞춤(state.선택[같은.id], state.선택[같은.id].수량 + s.수량); return { 앞: l.id, 뒤: 같은.id, 구역: l.구역, 모두: true }; }
      const 빈 = 빈자리(zones, state, l.구역, 바탕, k.키);
      const id = 빈 ? 빈.id : 새줄(zones, state, l.구역, k.기준, 바탕);
      if (빈) s.옵션 = 빈.옵션; else state.도면품목.find((d) => d.id === id).종류 = k.키;
      state.선택[id] = s;
      return { 앞: l.id, 뒤: id, 구역: l.구역, 모두: true };
    });
  }

  /* 한 줄의 설정(길이·모양·난이도·시공 범위·옆면)을 같은 묶음의 다른 줄에도 */
  function 똑같이(state, g, id) {
    const 본 = state.선택[id], 본줄 = g.줄들.find((l) => l.id === id);
    if (!본 || !본줄) return 0;
    const 칸 = ['난이도', '모양', 'MDF', '손잡이', '반창', '양쪽면', '범위', '옆면'];
    g.줄들.forEach((l) => {
      if (l.id === id || l.직접) return;
      const s = state.선택[l.id];
      delete s.고정;
      칸.forEach((c) => { if (본[c] === undefined) delete s[c]; else s[c] = JSON.parse(JSON.stringify(본[c])); });
      if (g.m) s.수량 = 본.수량;
    });
    return g.줄들.length - 1;
  }

  /* 구역 단추 차례: 그 품목이 원래 있는 구역 먼저, 나머지는 [다른 구역] 을 눌러야 보인다 */
  function 구역차례(zones, g) {
    const 방 = zones.filter((z) => z.구역 !== '전체공통' && z.구역 !== 미정 && !z.상가).map((z) => z.구역);
    const 쓴 = new Set(g.줄들.map((l) => l.구역));
    const 이름 = 뿌리(g.줄들[0].줄이름);
    const 원 = new Set(zones.filter((z) => z.items.some((it) => !it.도면추가 && !it.파생 && it.적용평형 === '공통' && 뿌리(it.표시_품목명) === 이름)).map((z) => z.구역));
    const 먼저 = 방.filter((z) => 쓴.has(z) || (원.size ? 원.has(z) : !/베란다|드레스룸|세탁실|실외기실/.test(z)));
    return { 먼저, 나머지: 방.filter((z) => 먼저.indexOf(z) < 0) };
  }

  /* ---------- 받은 글 ---------- */
  // 표에 없는 말: AI 가 비슷한 품목으로 읽어도 금액을 말없이 정하지 않고 사장님께 묻는다
  const 모르는말 = /미닫이|포켓|폴딩|슬라이딩|자동문|쌍여닫이|파티션|루버|회전문/;
  /* 업자마다 다르게 부르는 이름 (2027-01-02 사장님: 적힌 이름은 그대로 두고 안에서 단가와 3D 만 맞춘다).
     분합창·미닫이 샤시·샷시·창호 → 샤시 단가 (2중창·시스템·상가는 글에 적힌 대로, 아무 말 없으면 단창), 미닫이 중문 → 중문 단가. 모르면 ''.
     미닫이문(슬라이딩도어)은 표에 단가가 없어 전처럼 묻는다 */
  function 단가이름(글, 종류) {
    const t = 붙임(글), 있나 = (키) => (종류.some((k) => k.키 === 키) ? 키 : '');
    if (!t || /틀만|문틀/.test(t)) return '';
    if (/중문/.test(t) && !/포켓|폴딩|파티션|루버/.test(t)) return 있나('중문');
    if (QS.분류(t) !== '샤시' || /폴딩/.test(t)) return '';
    const 둘 = /[2이]중/.test(t);
    if (/상가|갈바/.test(t)) return 있나(/양쪽/.test(t) ? '상가샤시(양쪽시공)' : '상가샤시(한쪽시공)');
    if (/시스템/.test(t) && !둘) return 있나('시스템샤시');
    return 있나(둘 ? '샤시(2중창)' : '샤시(단창)');
  }
  /* 글로 담은 2중창 줄의 모양: '시스템 2중창' 이라고 했으면 그 모양과 배율, 아니면 앞줄에서 따라온 그 모양을 뺀다 (2027-01-02) */
  function 시스템둘맞춤(s, 글) {
    if (QS.시스템둘말(글)) { s.모양 = QS.시스템둘모양; s.난이도 = QS.기본배율('샤시', s.모양); }
    else if (s.모양 === QS.시스템둘모양) { delete s.모양; s.난이도 = 1; }
  }
  const 개수말 = /\s*\d+(\.\d+)?\s*(개|세트|짝|틀|조|m|미터|벌)?(씩|정도)?\s*$/i;

  function 확인거리(이름, 구역, 개수, 종류, 앞키) {
    const 키들 = [앞키].concat(/미닫이|폴딩|포켓|슬라이딩/.test(이름) ? (/베란다/.test(이름) ? ['터닝도어', '샤시(2중창)', '중문'] : ['중문', '방문']) : /창/.test(이름) ? ['샤시(2중창)', '샤시(단창)'] : /문/.test(이름) ? ['방문', '중문'] : []);
    const 있는 = [];
    키들.forEach((k) => { if (k && 있는.indexOf(k) < 0 && 종류.some((x) => x.키 === k)) 있는.push(k); });
    return { id: 새ID('q'), 이름, 구역: 구역 || '', 개수: Math.max(1, 개수 || 1), 단가들: 있는.slice(0, 3) };
  }

  /* AI 가 읽은 품목 → 견적에 담기. 구역을 말한 것은 그 구역, 안 말한 것은 '구역 미정' 에 개수로.
     '32평 전체 샤시' 는 전처럼 방마다 나눠 담는다 (RequestDraft.체크하기).
     돌려주는 것: { 담음: 개수, 확인: [확인거리], 보통길이, 평형샤시, 건너뜀 } */
  function 글담기(zones, state, items, 공통, 글, 보이는가) {
    const 종류 = 종류들(zones);
    const 구역들 = new Set(zones.map((z) => z.구역));
    // '거실베란다미닫이문' → 거실베란다 ('거실' 보다 긴 이름이 먼저)
    const 앞구역 = (이름) => [...구역들].filter((z) => z !== 미정 && 이름.indexOf(z) === 0 && 이름.length > z.length).sort((a, b) => b.length - a.length)[0] || '';
    const 확인 = [], 보통길이 = [], 평형샤시 = [], 건너뜀 = [];
    let 담음 = 0;
    (items || []).forEach((x) => {
      let 키 = String((x && x.품목명) || '').trim();
      if (!키) return;
      const 근거 = String(x.근거 || '');
      if (/^(시스템샤시|샤시\()/.test(키) && QS.시스템둘말(근거) && 종류.some((y) => y.키 === '샤시(2중창)')) 키 = '샤시(2중창)';   // AI 는 '시스템 2중창' 을 시스템샤시로 읽는다
      if (RD.전체샤시인가(x) && !x.구역) {
        const 보 = zones.map((z) => ({ 구역: z.구역, items: 보이는가 ? z.items.filter(보이는가) : z.items }));
        const r = RD.체크하기([x], 보, state.선택, 공통);
        if (r.평형샤시.length) {
          Object.assign(state.선택, r.선택); 담음 += Object.keys(r.선택).length;
          평형샤시.push(...r.평형샤시); 건너뜀.push(...r.건너뜀);
          return;
        }
      }
      const k = 종류.find((y) => 붙임(y.키) === 붙임(키));
      const 구역 = 구역들.has(x.구역) && x.구역 !== 미정 ? x.구역 : '';
      const 모름 = 모르는말.exec(근거);
      // 업체가 다르게 부른 샤시·중문: 이름은 받은 글 그대로, 단가만 그 품목 것으로
      const 부른 = 근거.trim().replace(개수말, '').trim(), 다른이름 = !k || 모름 || (k.묶음 === '샤시' && 부른 && !/샤시|샷시|샤씨|[2이]중창|시스템창|전체/.test(붙임(부른)) && QS.분류(부른) === '샤시');
      const 맞춘 = 다른이름 && (단가이름(부른 || 키, 종류) || (!k && 단가이름(키, 종류)));
      if (맞춘) {
        const j = 종류.find((y) => y.키 === 맞춘), 낱 = j.m && !/\d\s*(m|미터)/i.test(근거 + (x.표시수량 || ''));
        // 이름을 몰라 그대로 돌려준 것은 수량이 길이가 아니라 개수다
        const 몇 = RD.몇개(낱 && !(k && k.m) ? Object.assign({}, x, { 품목명: 맞춘, 수량: (Number(x.수량) || 1) * j.기본, 표시수량: (Number(x.수량) || 1) + '세트' }) : Object.assign({}, x, { 품목명: 맞춘 }), !!j.m);
        let 이름 = 부른 || 키;
        const 곳 = 앞구역(이름) || 구역;
        if (곳 && 이름.indexOf(곳) === 0) 이름 = 이름.slice(곳.length).trim();
        단가로넣기(zones, state, { 이름, 구역: 곳, 개수: 몇.개수, 길이: 몇.한자리 }, 맞춘);
        담음 += 몇.개수;
        if (몇.채움) 보통길이.push({ 품목명: 이름, 길이: 몇.한자리 });
        return;
      }
      const { 개수, 한자리, 채움 } = RD.몇개(x, !!(k && k.m));
      if (!k || (모름 && 키.indexOf(모름[0]) < 0)) {
        let 이름 = (모름 ? 근거 : 키).trim().replace(개수말, '').trim() || 키;
        const 곳 = 앞구역(이름) || 구역;
        if (이름.indexOf(곳) === 0) 이름 = 이름.slice(곳.length).trim();
        확인.push(확인거리(이름, 곳, 개수, 종류, k && k.키));
        return;
      }
      if (채움) 보통길이.push({ 품목명: 키, 길이: 한자리 });
      for (let i = 0; i < 개수; i++) { const id = 더하기(zones, state, k.키, 구역, k.m && 한자리 > 0 ? 한자리 : 0); if (k.키 === '샤시(2중창)') 시스템둘맞춤(state.선택[id], 근거); if (['현관문', '방화문', '실외기실문'].indexOf(k.키) >= 0 && /양쪽|양면|앞뒤/.test(근거)) state.선택[id].양쪽면 = true; 담음++; }
    });
    // 숫자가 붙은 글 조각인데 AI 가 어느 품목의 근거로도 쓰지 않았으면 빠뜨린 것이다 — 조용히 빠지지 않게 묻는다
    const 근거들 = (items || []).map((x) => 붙임(x && x.근거)).filter(Boolean);
    if (근거들.length) String(글 || '').split(/[,\n+/·]/).forEach((조각) => {
      const t = 붙임(조각);
      if (t.length < 3 || t.length > 25 || !/(문|창|샤시|샷시|장|대|월|몰딩|벽)\D{0,6}\d+(개|세트|짝|틀)/.test(t)) return;
      if (근거들.some((g) => g.indexOf(t) >= 0 || t.indexOf(g) >= 0)) return;
      const m = /(\d+)(개|세트|짝|틀)/.exec(t);
      let 이름 = 조각.trim().replace(개수말, '').trim();
      const 구역 = 앞구역(이름);
      이름 = 이름.slice(구역.length).trim();
      확인.push(확인거리(이름, 구역, Number(m[1]), 종류));
    });
    return { 담음, 확인, 보통길이, 평형샤시, 건너뜀 };
  }

  /* 확인거리에 단가를 골랐다 → 그 단가로 계산하는 줄 (이름은 받은 글 그대로) */
  function 단가로넣기(zones, state, q, 키) {
    const k = 종류찾기(zones, 키);
    if (!k) return false;
    const 곳 = q.구역 || 미정;
    for (let i = 0; i < (k.m ? q.개수 : 1); i++) {
      const id = 새줄(zones, state, 곳, k.기준, q.이름, true);
      state.선택[id] = { 수량: k.m ? q.길이 || k.기본 : q.개수, 난이도: 1, 옵션: k.옵션 };
      if (k.키 === '샤시(2중창)') 시스템둘맞춤(state.선택[id], q.이름);
    }
    return true;
  }
  // 하나 금액을 적어서 넣기. 금액 = 하나 금액 × 개수
  function 직접넣기(state, x) {
    const n = Math.max(1, Math.round(x.개수) || 1), 인 = Math.round(x.인건비 || 0), 자 = Math.round(x.자재비 || 0);
    state.직접품목 = state.직접품목 || [];
    if (x.금액 != null) {   // 인건비·자재비를 안 나눈 금액 (확인 카드) — 견적 화면에 '자재비 포함' 으로 나온다
      const c0 = { id: 새ID('c'), 구역: x.구역 || 미정, 품목명: x.이름, 금액: Math.round(x.금액) * n, 개수: n, 설명: '' };
      state.직접품목.push(c0);
      return c0;
    }
    const 본 = state.직접품목.find((c) => c.품목명 === x.이름 && c.구역 === (x.구역 || 미정) && (c.개수 || 1) * (인 + 자) === c.금액);
    if (본) { 직접수량(본, (본.개수 || 1) + n); return 본; }
    const c = { id: 새ID('c'), 구역: x.구역 || 미정, 품목명: x.이름, 인건비: 인 * n, 자재비: 자 * n, 금액: (인 + 자) * n, 개수: n, 설명: '' };
    state.직접품목.push(c);
    return c;
  }

  return { 미정, 묶음들, 이름글, 종류들, 종류찾기, 줄들, 묶기, 더하기, 하나더, 하나덜, 옮기기, 구역넣기, 구역빼기, 체크넘기기, 종류바꾸기, 똑같이, 구역차례, 글담기, 단가이름, 확인거리, 단가로넣기, 직접넣기, 직접수량 };
});
