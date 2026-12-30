/* 발행 기억 (2026-12-13 사장님: 폰에서 카톡을 보다 오면 발행 창이 처음 화면이라, 바뀐 게 없어도 다시 발행했다.
   12/9 자이하버뷰는 8번 중 7번이 같은 금액이었다).
   발행할 때 보낸 내용의 '지문' 을 state.마지막발행 에 남겨 두고, 발행 창을 다시 열 때 지금 내용의 지문과 비교한다.
     같으면  → 방금 낸 링크를 그대로 보여준다 (다시 발행할 필요 없음)
     다르면  → 무엇이 바뀌었는지 한 줄로 알려 주고 [다시 발행] 을 기다린다
   지문에서 현장명 끝의 발행 시각 '(12/9 19:48)' 은 뗀다 - 발행할 때마다 붙는 것이라 내용이 아니다.
   DOM/네트워크 없는 순수 모듈. node 테스트: test/publish_memo.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PublishMemo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // quote_pro.js 발행시각떼기 와 같은 규칙
  function 시각떼기(이름) {
    return String(이름 || '').replace(/\s*\((?:\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}|시각|발행시각)\)\s*$/, '').replace(/\s+\d{1,2}:\d{2}\s*$/, '').trim();
  }

  // 키 순서가 달라도 같은 글이 나오게 (저장함에서 불러오면 키 순서가 바뀔 수 있다)
  function 정렬(v) {
    if (Array.isArray(v)) return v.map(정렬);
    if (v && typeof v === 'object') {
      const out = {};
      Object.keys(v).sort().forEach((k) => { if (v[k] !== undefined) out[k] = 정렬(v[k]); });
      return out;
    }
    return v;
  }

  // 발행 내용(웹훅에 보내는 body) → 지문 글. 짧게 줄이지 않는다 - 비교만 하고 서버로 보내지 않는다
  function 지문(내용) {
    const d = Object.assign({}, 내용 || {});
    d.현장명 = 시각떼기(d.현장명);
    delete d.앞견적코드;   // 다시 발행할 때만 붙는 꼬리표라 내용이 아니다
    return JSON.stringify(정렬(d));
  }

  // 무엇이 바뀌었는지 사람 말로 (많으면 앞의 몇 개만)
  function 바뀐점(앞내용, 지금내용) {
    const a = 앞내용 || {}, b = 지금내용 || {};
    const out = [];
    const 같나 = (x, y) => JSON.stringify(정렬(x)) === JSON.stringify(정렬(y));
    if (Number(a.총액) !== Number(b.총액)) out.push('총액 ' + 원(a.총액) + ' → ' + 원(b.총액));
    const 줄 = (l) => (l || []).map((x) => (x.구역 ? x.구역 + ' ' : '') + (x.품목명 || x.체크_ID || ''));
    const 앞줄 = 줄(a.라인들), 지금줄 = 줄(b.라인들);
    const 더 = 지금줄.filter((n) => 앞줄.indexOf(n) < 0), 빠 = 앞줄.filter((n) => 지금줄.indexOf(n) < 0);
    if (더.length) out.push('추가: ' + 더.slice(0, 3).join(', ') + (더.length > 3 ? ' 외 ' + (더.length - 3) : ''));
    if (빠.length) out.push('뺌: ' + 빠.slice(0, 3).join(', ') + (빠.length > 3 ? ' 외 ' + (빠.length - 3) : ''));
    if (!더.length && !빠.length && !같나(a.라인들, b.라인들)) out.push('품목 금액·수량');
    if (시각떼기(a.현장명) !== 시각떼기(b.현장명)) out.push('현장명');
    if ((a.메모 || '') !== (b.메모 || '')) out.push('메모');
    if ((a.소비자_전달사항 || '') !== (b.소비자_전달사항 || '')) out.push('전달사항');
    if ((a.안내문구_수정 || '') !== (b.안내문구_수정 || '')) out.push('안내문구');
    if (!같나(a.조정_내역, b.조정_내역)) out.push('조정');
    if (!!a.두필름 !== !!b.두필름) out.push('엠보·무광 두 금액 ' + (b.두필름 ? '보여주기' : '빼기'));
    if (!!a.부가세_별도표기 !== !!b.부가세_별도표기) out.push('부가세 표기');
    if ((a.현장관리_거래처ID || '') !== (b.현장관리_거래처ID || '')) out.push('거래처');
    if ((a.견적종류 || '') !== (b.견적종류 || '')) out.push('견적 종류');
    if (!out.length) out.push('세부 내용');
    return out;
  }
  function 원(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원'; }

  /* 발행 창을 열 때 무엇을 보여줄지.
     마지막 = state.마지막발행 { 견적코드, 현장명, 지문, 내용, 시각 }, 지금코드 = state.현장코드
     돌려주는 값: { 상태: '처음' | '그대로' | '바뀜', 코드, 바뀐점 } */
  function 판단(마지막, 지금코드, 지금내용) {
    if (!마지막 || !마지막.견적코드) return { 상태: '처음', 코드: '', 바뀐점: [] };
    // 저장함에서 다른 견적을 불러왔거나, 다른 기기에서 고쳐 발행해 코드가 달라졌으면 기억을 쓰지 않는다
    if (지금코드 && 지금코드 !== 마지막.견적코드) return { 상태: '처음', 코드: '', 바뀐점: [] };
    if (마지막.지문 === 지문(지금내용)) return { 상태: '그대로', 코드: 마지막.견적코드, 바뀐점: [] };
    return { 상태: '바뀜', 코드: 마지막.견적코드, 바뀐점: 바뀐점(마지막.내용, 요약(지금내용)) };
  }

  // '무엇이 바뀌었나' 를 말하는 데 쓸 만큼만 줄인 내용 - 저장함·서버 백업에 같이 실리니 품목 설명 같은 긴 글은 뺀다
  function 요약(내용) {
    const d = 내용 || {};
    return {
      현장명: d.현장명 || '', 총액: d.총액 || 0, 메모: d.메모 || '', 소비자_전달사항: d.소비자_전달사항 || '',
      안내문구_수정: d.안내문구_수정 || '', 조정_내역: d.조정_내역 || [], 부가세_별도표기: !!d.부가세_별도표기,
      두필름: d.두필름 != null ? !!d.두필름 : (d.라인들 || []).some((l) => l.엠보비),   // 12/30
      현장관리_거래처ID: d.현장관리_거래처ID || '', 견적종류: d.견적종류 || '',
      라인들: (d.라인들 || []).map((l) => ({ 체크_ID: l.체크_ID, 구역: l.구역, 품목명: l.품목명, 수량: l.수량, 금액: l.라인금액 })),
    };
  }

  // 발행에 성공하면 남길 것
  function 기억(견적코드, 현장명, 내용, 때) {
    return { 견적코드: 견적코드, 현장명: 현장명 || '', 지문: 지문(내용), 내용: 요약(내용), 시각: (때 || new Date()).toISOString() };
  }

  return { 지문: 지문, 요약: 요약, 바뀐점: 바뀐점, 판단: 판단, 기억: 기억, 시각떼기: 시각떼기 };
});
