/* 엠보·무광 두 금액 (2026-12-30 사장님).
   무광 민자 솔리드는 작은 흠도 비쳐 밑작업이 오래 걸린다. 엠보 솔리드로 하면 시간이 약 20% 줄어서 인건비만 20% 낮춘다
   (자재비는 그대로). 단가표 금액 = 무광 민자 기준.
   방문견적 견적서(quote_view)와 1분견적 카드(quick_card)가 같이 쓴다. 앞은 계산(node 테스트: test/quote_two_film.test.js), 뒤는 고르기 칸 HTML. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TwoFilm = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const 엠보비 = 0.8;   // 엠보일 때 인건비 배율. 발행할 때 줄에 같이 실어서, 나중에 이 값을 바꿔도 낸 견적서는 그대로다
  // 필름 넘버는 모두 영림 (엠보는 영림 누리집 '솔리드엠보' 분류, 무광은 사장님이 정한 여섯 가지). 그림은 필름찾기 것
  const 필름 = {
    엠보: { 이름: '엠보 솔리드', 그림: 'PS103', 글: '오돌토돌한 무늬가 잔 흠을 덜 보이게 해서 밑작업이 줄어듭니다',
      넘버: [['PS100', '퓨어화이트'], ['PS101', '크림화이트'], ['PS098', '내추럴 화이트'], ['PS099', '내추럴 아이보리'], ['PS102', '회벽화이트'], ['PS103', '']] },
    무광: { 이름: '무광 민자 솔리드', 그림: 'PS120', 글: '매끈해서 작은 흠도 비칩니다. 퍼티와 샌딩을 더 합니다',
      넘버: [['PS010', '중백색'], ['PS130', '크림백색'], ['PS120', '도장백색'], ['PS160', '주백색'], ['PS170', '회벽백색'], ['PS035', '오트베이지']] },
  };
  const 원 = (n) => Math.round(n).toLocaleString('ko-KR') + '원';

  // 그 필름일 때의 인건비 (모르면 null 그대로)
  function 인건비(값, 고른, 비) { return 값 == null || 고른 !== '엠보' ? 값 : Math.round(값 * (비 || 엠보비)); }
  // 그 필름일 때의 금액. 인건비를 모르는 줄은 줄이지 않는다
  function 금액(전체, 인건, 고른, 비) { return 인건 == null ? 전체 : 전체 - 인건 + 인건비(인건, 고른, 비); }

  // 발행 전 견적(quote_calc 라인들)의 엠보 합계 - 조정(%)도 줄어든 소계에 다시 건다. Calc = QuoteCalc
  function 엠보총액(Calc, 라인들, 조정, 인건비만) {
    const 소계 = (라인들 || []).reduce((s, l) => s + (인건비만 && l.인건비표시금액 != null ? 인건비(l.인건비표시금액, '엠보') : 금액(l.표시금액, l.인건비표시금액, '엠보')), 0);
    return Calc.절삭(소계 + Calc.조정계산(소계, 조정).합);
  }

  // 고르기 칸. 값 = { 엠보: 합계, 무광: 합계 }
  function 칸(고른, 값) {
    const 그림 = (n) => 'style="background-image:url(\'/film/img/card/' + encodeURIComponent('영림_' + n) + '.webp\')"';
    const 차 = 값.무광 - 값.엠보;
    return '<h2>필름을 고르면 금액이 바뀝니다</h2><p>같은 품목, 같은 범위입니다. 필름에 따라 밑작업 시간이 달라서 금액이 다릅니다.</p>' +
      '<div class="fp-two" role="group" aria-label="필름 고르기">' + Object.keys(필름).map((k) =>
        '<button type="button" class="fp-b" data-act="film" data-f="' + k + '" aria-pressed="' + (k === 고른) + '"><i ' + 그림(필름[k].그림) + '></i><span><b>' + 필름[k].이름 +
        '</b><strong>' + 원(값[k]) + '</strong><small>' + 필름[k].글 + '</small><em>' + (k === 고른 ? '✓ 고른 필름' : '이걸로 보기') + '</em></span></button>').join('') + '</div>' +
      (차 > 0 ? '<div class="fp-d"><b>' + 원(차) + ' 차이</b>는 밑작업(퍼티·샌딩)과 시공 시간 차이입니다. 엠보로 하면 시간이 약 20% 줄어듭니다.</div>' : '') +
      '<div class="fp-n"><h3>' + 필름[고른].이름 + ' 필름 넘버 (영림)</h3><ul>' + 필름[고른].넘버.map(([n, 이]) =>
        '<li><i ' + 그림(n) + '></i><b>' + n + '</b>' + 이 + '</li>').join('') + '</ul><p>화면 색은 실제와 다를 수 있으니 샘플로 확인해 주세요.</p></div>';
  }
  return { 엠보비, 필름, 인건비, 금액, 엠보총액, 칸 };
});
