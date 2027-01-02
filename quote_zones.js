// 방문견적(quote_pro) MASTER 구역 손질 (2026-12-12 quote_pro.js 에서 떼어냄). DOM/네트워크 없음.
// node 테스트: test/quote_zones.test.js
//
// 에어테이블 '시공품목정보' 를 받은 뒤 이 견적에서만 붙이는 품목들 — 에어테이블은 안 건드린다:
//   · 구역별 몰딩·걸레받이 (파생 품목): 전체공통 길이를 거실 50% · 나머지 50% 를 방 개수로 나눔
//   · 도면 견적에서 다른 구역에 넣은 품목
//   · 샤시 종류 '시스템 2중창'
// MASTER.zones = [{ 구역, items: [{ 체크_ID, 표시_품목명, 적용평형, 옵션들: [...], ... }] }] 를 그 자리에서 고친다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./request_price.js'), require('./quote_calc.js'));
  else root.QuoteZones = factory(root.RequestPrice, root.QuoteCalc);
})(typeof self !== 'undefined' ? self : this, function (RP, QC) {
  'use strict';

  /* ---------- 샤시 ---------- */
  // 🪟 반창 샤시 (높이 1.2m 정도) — 같은 샤시 금액의 60% (12/1, 정산·방문·1분견적 모두). 값은 request_price.js 한 곳
  const 반창비율 = RP.반창비율;
  function 샤시품목인가(item) {
    return (item.옵션들 || [item]).some((o) => /샤시/.test(o.품목명 || '')) || /샤시/.test(item.표시_품목명 || '');
  }
  /* 반창이면 필름 소모량을 60% 로 (소수 셋째 자리) — 금액은 소모량을 따라간다 */
  function 반창소모량(소모량, 반창) {
    return 반창 ? Math.round((소모량 || 0) * 반창비율 * 1000) / 1000 : 소모량;
  }

  /* 🪟 시스템 2중창 (2026-12-01 사장님: 시스템샤시가 추워 앞에 일반샤시를 더 시공) — 방문견적에서만 (1분견적은 소비자가 보는 금액이 커져 안 넣는다).
     샤시 종류에 '시스템 2중창' 을 시스템샤시 바로 뒤에 더한다. 금액은 시스템샤시 + 단창 (12/12 사장님, QuoteCalc.시스템2중창옵션).
     단창 종류가 없는 품목만 시스템샤시 단가 그대로(단창없음) — 사장님이 금액을 눌러 고친다.
     이미 있으면 다시 넣지 않는다 (여러 번 불러도 한 번) */
  function 시스템2중창붙이기(zones) {
    (zones || []).forEach((z) => z.items.forEach((it) => {
      const l = it.옵션들 || [];
      const k = l.findIndex((o) => o.품목명 === '시스템샤시');
      if (k < 0 || l.some((o) => o.품목명 === '시스템 2중창')) return;
      const 단창 = l.find((o) => o.품목명 === '샤시(단창)');
      l.splice(k + 1, 0, 단창 ? QC.시스템2중창옵션(l[k], 단창)
        : Object.assign({}, l[k], { 품목명: '시스템 2중창', 단창없음: true, 품목설명: (l[k].품목설명 || '') + '\n시스템샤시 앞에 일반샤시를 더 시공합니다 (2중창)' }));
    }));
  }

  /* ---------- 도면 견적 ---------- */
  /* 📐 도면 견적에서 그 구역에 없던 품목을 넣은 것 (2026-11-30 사장님: 방1드레스룸에도 샤시가 있다 — 구역마다 모든 품목).
     도면품목 = [{ id, 구역, 기준(다른 구역의 같은 품목 체크_ID), 이름 }]. 기준 품목의 단가·종류를 그대로 쓰는 줄을 그 구역에 붙인다.
     지난번에 붙인 것은 먼저 뗀다 */
  function 도면품목붙이기(zones, 도면품목) {
    zones.forEach((z) => { z.items = z.items.filter((it) => !it.도면추가); });
    const 찾기 = {};
    zones.forEach((z) => z.items.forEach((it) => { 찾기[it.체크_ID] = it; }));
    (도면품목 || []).forEach((d) => {
      const z = zones.find((x) => x.구역 === d.구역), base = 찾기[d.기준];
      if (!z || !base) return;
      z.items.push(Object.assign({}, base, { 체크_ID: d.id, 표시_품목명: d.이름, 품목_순서: 950, 적용평형: '공통', 도면추가: true, 파생: false, 파생기준: undefined },
        d.구역 === 미정구역 ? { 최대수량: Math.max(200, base.최대수량 || 1) } : {}, d.따로 ? { 따로: true } : {}));
    });
  }

  /* ---------- 구역별 몰딩·걸레받이 (파생 품목) ----------
     전체공통의 평형별 몰딩·크라운몰딩·걸레받이는 집 전체 길이(30평 110m)다.
     "안방만 걸레받이" 처럼 방 하나만 요구하는 경우가 있어 거실·방1~방5 에
     같은 품목을 나눠 넣는다. 거실이 전체의 50%, 나머지 50% 를 방 개수로 나눈다.
     단가는 전체공통 것을 그대로 쓰므로 에어테이블에서 단가를 바꾸면 같이 바뀌고, 나누는 비율만 코드다. */
  /* ❔ 구역 미정 (2027-01-02 사장님: 고객은 '방문 5세트' 라고만 한다) — 어느 방인지 안 정한 품목이 머무는 구역. 전체공통 바로 뒤.
     품목 줄은 도면품목(quote_pick.js 가 만든다)으로 붙고, 비어 있으면 화면·견적서 어디에도 안 나온다 */
  const 미정구역 = '구역 미정', 미정표시 = '시공 품목';   // 미정표시 = 견적서에 찍히는 이름
  function 미정구역붙이기(zones) {
    if (zones.some((z) => z.구역 === 미정구역)) return;
    const i = zones.findIndex((z) => z.구역 === '전체공통');
    zones.splice(i + 1, 0, { 구역: 미정구역, items: [] });
  }
  const 파생구역 = ['거실', '방1', '방2', '방3', '방4', '방5'];
  const 파생대상 = ['몰딩', '크라운몰딩', '걸레받이'];
  const 파생대상인가 = (이름) => 파생대상.some((name) => String(이름 || '').indexOf(name + ' (') === 0);

  /* 방 개수 1~5, 그 밖은 3 */
  function 방개수(방수) {
    const n = parseInt(방수, 10);
    return (n >= 1 && n <= 5) ? n : 3;
  }
  /* 몰딩·걸레받이 길이의 기준 (2027-01-02 사장님): 방 1개 길이는 평형마다 고정 = 평형 전체 길이의 50% ÷ 기본 방 수.
     집에 방이 기본보다 많으면 방 1개 길이만큼 전체가 늘고, 적으면 전체는 그대로이고 빠진 방 길이가 거실로 간다 */
  const 기본방수표 = { '20평': 3, '30평': 3, '40평': 4, '50평': 5 };
  const 기본방수 = (평형) => 기본방수표[평형] || 5;
  // 고른 방 개수 (state.방수고름). 안 골랐으면 평형 기본
  const 집방수 = (state, 평형) => (state && state.방수고름 ? 방개수(state.방수) : 기본방수(평형));
  /* 이 기준 전에 방마다 나눈 몰딩 줄(거실·방 탭)을 넣어 둔 견적('옛')은 그 줄만 그때 셈으로 둬서 금액이 말없이 안 바뀐다 */
  function 옛나눔(state) {
    if (!state.방기준) state.방기준 = Object.keys(state.선택 || {}).some((id) => /^z\d+_(거실|방\d)_(크라운몰딩|몰딩|걸레받이) \(/.test(id)) ? '옛' : '평형';
    return state.방기준 === '옛';
  }
  // 현장업무로 보낼 때의 방 수: 전에 직접 고른 개수가 있으면 그것, 아니면 평형 기본 (평형을 모르면 3)
  const 보낼방수 = (state) => (state.방수고름 || [1, 2, 4].indexOf(Number(state.방수)) >= 0 ? 방개수(state.방수) : 기본방수표[state.평형] || 3);
  /* 거실 몫 = 전체 × 50%, 방 하나 몫 = 전체 × 50% ÷ 방 개수 (소수 첫째 자리) */
  function 나눈길이(전체길이, 거실인가, 방수) {
    const n = 방개수(방수);
    return Math.round((거실인가 ? 전체길이 * 0.5 : 전체길이 * 0.5 / n) * 10) / 10;
  }

  /* ---------- 전체공통 몰딩 줄에서 구역 고르기 (2027-01-02 사장님: 전체 / 거실만 / 방1·2만) ----------
     선택[id].구역들 = 고른 구역 이름들 (없으면 전체, 빈 목록이면 아직 안 고름).
     평형별 줄은 길이(수량)가 고른 구역 몫의 합이 된다. 실측 줄은 잰 길이를 적으므로 구역은 견적서에 적히기만 한다 */
  const 몰딩구역들 = (방수) => 파생구역.slice(0, 방수 + 1);   // 거실 + 방1~방N
  const 한자리 = (n) => Math.round(n * 10) / 10;
  // 구역 하나의 길이. 기본 = 평형 기본 방 수, 집 = 이 집의 방 개수
  function 구역몫(전체길이, 구역, 기본, 집) {
    const 방 = 나눈길이(전체길이, false, 기본);
    return 구역 !== '거실' ? 방 : 집 < 기본 ? 한자리(전체길이 - 방 * 집) : 나눈길이(전체길이, true, 기본);
  }
  function 몰딩길이(전체길이, 구역들, 기본, 집) {
    if (!구역들) return 한자리(전체길이 + Math.max(0, 집 - 기본) * 나눈길이(전체길이, false, 기본));
    return 한자리(구역들.reduce((a, z) => a + 구역몫(전체길이, z, 기본, 집), 0));   // 구역마다 보이는 길이의 합과 같게
  }
  // 이 품목이 구역을 고르는 줄인가 (전체공통의 몰딩·크라운몰딩·걸레받이. 거실·방 탭에 나눠 둔 줄은 이미 한 구역이다)
  const 구역고르나 = (item, 구역) => 구역 === '전체공통' && !item.파생 && !item.도면추가 && 파생대상인가(item.표시_품목명);
  // 집에 없는 방은 빼고, 다 골랐으면 '전체' 로. 평형별 줄은 길이도 새로
  function 몰딩맞춤(item, s, state) {
    const 집 = 집방수(state, item.적용평형), 모두 = 몰딩구역들(집);
    if (s.구역들) {
      s.구역들 = 모두.filter((z) => s.구역들.indexOf(z) >= 0);
      if (s.구역들.length === 모두.length) delete s.구역들;
    }
    if (item.적용평형 !== '공통') s.수량 = 몰딩길이(item.평형별_설정길이 || 0, s.구역들, 기본방수(item.적용평형), 집);
  }
  /* 평형을 바꾸면 고른 평형별 품목을 새 평형의 같은 품목으로 옮긴다 ('몰딩 (20평)' → '몰딩 (30평)'). 새 평형에 없으면 그대로 두고 부른 쪽이 지운다.
     옮긴 것들 [{ 앞, 뒤 }] 을 돌려준다 */
  function 평형옮기기(zones, state, 새평형) {
    const 선택 = state.선택, 옮긴 = [], 뿌리 = (it) => String(it.표시_품목명).split(' (')[0];
    zones.forEach((z) => z.items.forEach((it) => {
      if (!선택[it.체크_ID] || it.적용평형 === '공통' || it.적용평형 === 새평형) return;
      const 새 = z.items.find((x) => x.적용평형 === 새평형 && 뿌리(x) === 뿌리(it));
      if (!새 || 선택[새.체크_ID]) return;
      const s = Object.assign({}, 선택[it.체크_ID], { 수량: 새.평형별_설정길이 || 1 });
      delete s.고정;   // 손으로 맞춘 금액은 옛 평형 것이다
      if (구역고르나(새, z.구역)) 몰딩맞춤(새, s, state);
      delete 선택[it.체크_ID];
      선택[새.체크_ID] = s;
      옮긴.push({ 앞: it.체크_ID, 뒤: 새.체크_ID });
    }));
    return 옮긴;
  }

  /* 시스템 2중창·도면 품목을 붙이고, 거실·방마다 몰딩·걸레받이를 새 길이로 다시 붙인다.
     state.선택 에서 이미 체크해 둔 파생 품목은 새 길이로 맞춘다 (안 그러면 방 개수를 바꿔도 옛 길이로 남는다) */
  function 파생품목붙이기(zones, state) {
    if (!zones) return;
    const 선택 = state.선택, 옛 = 옛나눔(state);
    시스템2중창붙이기(zones);
    미정구역붙이기(zones);
    도면품목붙이기(zones, state.도면품목);
    const 전체 = zones.find((z) => z.구역 === '전체공통');
    if (!전체) return;
    // 기준: 전체공통의 평형별 몰딩/크라운몰딩/걸레받이
    const 기준들 = 전체.items.filter((it) => it.적용평형 !== '공통' && 파생대상인가(it.표시_품목명));

    zones.forEach((z) => {
      // 먼저 지난번에 붙인 것을 뗀다 (방 개수를 바꾸면 길이가 달라진다)
      z.items = z.items.filter((it) => !it.파생);
      if (파생구역.indexOf(z.구역) < 0) return;
      const zid = z.items.length ? z.items[0].체크_ID.split('_')[0] : 'z00';
      const 거실인가 = z.구역 === '거실';
      기준들.forEach((base) => {
        const o = (base.옵션들 && base.옵션들[0]) || base;
        const 전체길이 = base.평형별_설정길이 || 0, n = 옛 ? 방개수(state.방수) : 기본방수(base.적용평형), 집 = 옛 ? n : 집방수(state, base.적용평형);
        const 길이 = 구역몫(전체길이, z.구역, n, 집);
        const 이유 = 거실인가
          ? '거실 몫 ' + 길이 + 'm (전체 ' + 전체길이 + (집 < n ? 'm, 방 ' + 집 + '개 집)' : 'm 의 50%)')
          : '방 몫 ' + 길이 + 'm (전체 ' + 전체길이 + 'm 의 50% 를 방 ' + n + '개로 나눔)';
        const 옵션 = Object.assign({}, o, {
          평형별_설정길이: 길이,
          품목설명: (o.품목설명 || '') + '\n' + 이유,
          견적기준: (거실인가 ? '거실 ' : '방 하나 ') + 길이 + 'm 기준입니다',
        });
        z.items.push(Object.assign({}, base, 옵션, {
          체크_ID: zid + '_' + z.구역 + '_' + base.표시_품목명 + '_' + base.적용평형,
          품목_순서: 900 + 파생대상.indexOf(base.표시_품목명.split(' (')[0]),
          옵션들: [옵션],
          파생: true,
          파생기준: base.체크_ID,
        }));
      });
    });

    zones.forEach((z) => z.items.forEach((it) => {
      const s = 선택 && 선택[it.체크_ID];
      if (!s) return;
      if (it.파생) s.수량 = it.평형별_설정길이;
      else if (구역고르나(it, z.구역)) 몰딩맞춤(it, s, state);
    }));
  }

  /* 전체공통 몰딩과 구역별 몰딩을 같이 체크하면 이중 계산이다. 막지는 않고 알려준다 -
     전체를 하고 안방만 크라운으로 올리는 식의 조합도 있을 수 있다. 겹치는 품목을 돌려준다 (없으면 null) */
  function 이중계산찾기(zones, item, state) {
    const 선택 = state.선택, 이름 = item.표시_품목명;
    if (!파생대상인가(이름)) return null;
    let 겹침 = null;
    zones.forEach((z) => z.items.forEach((it) => {
      if (it.체크_ID === item.체크_ID || !선택[it.체크_ID]) return;
      if (it.표시_품목명 !== 이름) return;
      if (!(item.파생 ? it.체크_ID === item.파생기준 : it.파생기준 === item.체크_ID)) return;
      // 전체공통 줄에서 구역을 골랐으면 그 구역과만 겹친다
      const 고른 = (선택[item.파생 ? it.체크_ID : item.체크_ID] || {}).구역들 || 몰딩구역들(집방수(state, item.적용평형));
      const 방 = item.파생 ? (zones.find((x) => x.items.indexOf(item) >= 0) || {}).구역 : z.구역;
      if (고른.indexOf(방) >= 0) 겹침 = it;
    }));
    return 겹침;
  }

  return {
    반창비율, 샤시품목인가, 반창소모량, 시스템2중창붙이기, 도면품목붙이기,
    미정구역, 미정표시, 파생구역, 파생대상, 방개수, 기본방수, 집방수, 옛나눔, 구역몫, 파생대상인가, 보낼방수, 나눈길이, 몰딩구역들, 몰딩길이, 구역고르나, 몰딩맞춤, 평형옮기기, 파생품목붙이기, 이중계산찾기,
  };
});
