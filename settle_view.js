/* 정산 견적서 화면. 발행 시점 스냅샷을 그대로 보여준다.
   금액을 다시 계산하지 않는다 — 단가가 바뀌어도 이미 보낸 견적서는 변하면 안 된다. */

const VIEW = {
  quoteUrl: 'https://primary-production-a6fa.up.railway.app/webhook/settle-quote',
};

// 견적서 합계 아래에 보이는 입금계좌. 복사 버튼은 은행 앱에 붙여넣기 좋게 '은행 번호' 만 복사한다.
const 입금계좌 = { 은행: '기업은행', 예금주: '김정헌', 번호: '062-128950-01-018' };

// /s/CODE 또는 /settle_view.html?id=CODE (개발용) 둘 다 받는다
const params = new URLSearchParams(location.search);
const 코드 = (location.pathname.match(/\/s\/([A-Za-z0-9]+)/) || [])[1] || params.get('id') || '';

const $v = (s) => document.querySelector(s);
const won = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const 짧게 = (url) => String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

function status(msg, isErr) {
  const el = $v('#vStatus');
  el.textContent = msg || '';
  el.hidden = !msg;
  el.className = isErr ? 'err' : '';
}
function 날짜(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
}
// 소모량 표시: 6.5 → '6.5m', 3 → '3m'
const m = (v) => (Math.round(Number(v || 0) * 10) / 10) + 'm';

/* 한글을 base64url 로. 갤러리 링크의 ?n= (현장명) 에 쓴다 - 갤러리 페이지가 제목을 바로
   띄우고, 그 링크를 카톡에 붙여도 카드 제목에 현장명이 나온다. 관리자 앱과 같은 방식. */
function b64u(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).split('+').join('-').split('/').join('_').split('=').join('');
}

async function load() {
  if (!코드) { status('견적서 주소가 올바르지 않습니다.', true); return; }
  try {
    const res = await fetch(VIEW.quoteUrl + '?id=' + encodeURIComponent(코드));
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) {
      // 빈 화면이나 JS 에러를 그대로 두면 받은 사람이 사장님한테 전화한다
      status('견적서를 찾을 수 없습니다. 링크를 다시 확인해 주세요.', true);
      return;
    }
    render(j);
    status('');
    $v('#vDoc').hidden = false;
    $v('#vBar').hidden = false;
  } catch (e) {
    status('견적서를 불러오지 못했습니다. 통신 상태를 확인해 주세요.', true);
  }
}

/* 클립보드 복사. 카톡 인앱 브라우저처럼 navigator.clipboard 가 막힌 곳이 있어 예전 방식으로도 한 번 더 시도한다.
   성공하면 버튼 글자를 잠깐 바꿔 눌렀다는 걸 보여준다 - 아무 반응이 없으면 받은 사람이 몇 번이고 누른다. */
async function 클립보드복사(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}
async function 계좌복사(btn) {
  const ok = await 클립보드복사(입금계좌.은행 + ' ' + 입금계좌.번호);
  btn.textContent = ok ? '복사됨 ✓' : '길게 눌러 복사하세요';
  btn.classList.toggle('done', ok);
  clearTimeout(btn._t);
  btn._t = setTimeout(() => { btn.textContent = '복사하기'; btn.classList.remove('done'); }, 2000);
}

function render(d) {
  const s = d.스냅샷 || {};
  const 합계 = s.합계 || {};
  const co = d.회사정보 || {};
  const H = [];

  // 머리말: 업체 명함 카드 (quote_view 와 같은 모양)
  const 연락 = [];
  if (co.대표전화) {
    연락.push('<a href="tel:' + esc(String(co.대표전화).replace(/[^0-9+]/g, '')) + '">' +
      '<span class="v-ico">전화</span><span>' + esc(co.대표전화) + '</span></a>');
  }
  if (co.홈페이지주소) {
    연락.push('<a href="' + esc(co.홈페이지주소) + '" target="_blank" rel="noopener">' +
      '<span class="v-ico">홈페이지</span><span>' + esc(짧게(co.홈페이지주소)) + '</span></a>');
  }
  H.push('<div class="v-head">' +
    '<div class="v-shop">' + esc(co.업체명 || '섬세한손길') + '</div>' +
    (연락.length ? '<div class="v-contact">' + 연락.join('') + '</div>' : '') +
    '<div class="v-headfoot">' +
      (d.현장명 ? '<div class="v-site">' + esc(d.현장명) + '</div>' : '') +
      '<div class="v-meta">인테리어필름 시공 정산 견적서 · ' + 날짜(d.발행일시) + '</div>' +
    '</div></div>');

  /* 시공사진 갤러리 버튼. 정산 견적서를 받은 쪽이 금액만 보고 "이만큼 했다고?" 하는 일이
     없게, 금액 표 바로 위에서 그 현장 시공사진으로 바로 넘어갈 수 있게 둔다.
     현장ID 는 settle-quote 응답에 담겨 온다(정산견적 레코드의 현장 링크 필드).
     예전 발행분에도 그 링크는 들어 있어서 따로 다시 발행할 필요가 없다.
     ID 가 없으면(형식이 깨졌거나 현장 연결이 안 된 견적서) 버튼 자체를 안 그린다. */
  if (d.현장ID) {
    const g = '/g/' + encodeURIComponent(d.현장ID) + (d.현장명 ? '?n=' + b64u(d.현장명) : '');
    H.push('<a class="v-gallery" href="' + esc(g) + '" target="_blank" rel="noopener">' +
      '<span class="v-gallery-nm">📷 시공사진 갤러리</span>' +
      '<span class="v-gallery-go">보기 ›</span></a>');
  }

  // 품목 견적 (2026-11-12): 품목마다 금액 (방문견적처럼). 인건비 품수 표 대신 이 표가 나간다
  const 품목방식 = s.방식 === '품목';
  if (품목방식) {
    const 시공 = s.시공품목 || [];
    H.push('<div class="v-tbl"><h3>시공 품목</h3>');
    if (!시공.length) H.push('<div class="v-empty">시공 품목 없음</div>');
    // 구역별로 묶는다 (2026-12-01 사장님) — 구역 제목 줄에 개수·소계, 품목 이름 앞의 '방1 · ' 은 뺀다
    const 구역순 = [], 구역합 = {};
    시공.forEach((p) => { const z = p.구역 || '기타'; if (!구역합[z]) { 구역합[z] = { n: 0, 금액: 0 }; 구역순.push(z); } 구역합[z].n++; 구역합[z].금액 += Number(p.금액) || 0; });
    const 묶음 = [];
    구역순.forEach((z) => 시공.filter((p) => (p.구역 || '기타') === z).forEach((p) => 묶음.push(p)));
    let 앞구역 = null;
    묶음.forEach((p) => {
      const z = p.구역 || '기타';
      if (z !== 앞구역) {
        H.push('<div class="v-zh"><span>' + esc(z) + '</span><span>' + 구역합[z].n + '개 · ' + won(구역합[z].금액) + '</span></div>');
        앞구역 = z;
      }
      const 덧 = [];
      if (p.개수 && p.개수 !== 1) 덧.push(p.개수 + '개');
      if (p.길이) 덧.push('길이 ' + p.길이 + 'm');
      if (p.난이도 && p.난이도 !== 1) 덧.push('난이도 ' + Number(p.난이도).toFixed(1));
      if (p.자재명) 덧.push('필름 ' + p.자재명);
      if (s.업체필름 && p.필름m) 덧.push('필름 ' + p.필름m + 'm');   // 🚚 업체 필름 (12/16) — 품목마다 필요한 m   // 🎞 품목마다 고른 필름 (11/17)
      H.push('<div class="v-line"><span class="v-nm">' + esc(p.품목명) +
        (p.시공범위 ? ' <span class="v-scope' + (p.시공범위 === '문+틀 양쪽면 시공' ? '' : ' part') + '">' + esc(p.시공범위) + '</span>' : '') +
        (p.샤시종류 ? ' <span class="v-scope sash">' + esc(p.샤시종류) + '</span>' : '') +   // 🪟 샤시 종류 (12/1)
        (덧.length ? '<small>' + esc(덧.join(' · ')) + '</small>' : '') + '</span>' +
        '<span class="v-amt">' + won(p.금액) +
          // 품목마다 인건비·자재비 (2026-12-01 사장님: 예전처럼 나눠 보이게) — 발행할 때 품목별로 같이 실린다
          (p.인건비 != null && p.자재비 != null ? '<small class="v-split">인건비 ' + won(p.인건비) + '<br>' + (s.업체필름 && !p.자재비 ? '필름 업체 제공' : '자재비 ' + won(p.자재비)) + '</small>' : '') +
          '</span></div>');
    });
    H.push('</div>');
  } else {
    // 인건비
    const 인 = s.인건비 || {};
    H.push('<div class="v-tbl"><h3>인건비</h3>' +
      '<div class="v-line"><span class="v-nm">시공 인건비<small>' + esc(인.품수) + '품 × ' + won(인.품단가) + '</small></span>' +
      '<span class="v-amt">' + won(인.금액) + '</span></div></div>');
  }

  // 자재비: 자재별 한 줄 + 품목 내역 접기
  const 자재 = s.자재소계 || [];
  // 직접 추가 '금액' 줄(실리콘 시공 등)은 필름이 아니라 자재비 내역에서 빼고 따로 표로 보여준다
  const 품목 = (s.품목 || []).filter((p) => p.종류 !== '금액');
  const 추가금액 = (s.품목 || []).filter((p) => p.종류 === '금액');
  // 품목 견적은 자재비가 품목 금액에 들어 있다 - 직접 추가한 필름 줄이 있을 때만 자재비 표를 낸다
  if (!(품목방식 && !자재.length && !품목.length && !s.업체필름)) {
  H.push('<div class="v-tbl"><h3>' + (품목방식 && !s.업체필름 ? '추가 자재비' : '자재비') + '</h3>');
  if (s.업체필름) {
    // 🚚 업체 필름 (12/16 사장님): 필름은 업체가 가져와서 자재비 0원 — 필요한 필름 m 는 보여 준다
    const 필요 = s.필요필름 || {};
    H.push('<div class="v-vf"><b>🚚 필름은 업체에서 준비해 주셨어요</b>' +
      '<div class="v-vf-row"><span>필름 · 업체 제공</span><span>0원</span></div>' +
      (필요.합 ? '<div class="v-vf-row big"><span>필요 필름 (약)</span><span>' + m(필요.합) + '</span></div>' +
        '<small>' + (품목방식 ? '품목마다 필요한 m 는 위 시공 품목에 적어 두었어요' : '품목마다 필요한 m 는 아래 품목 내역에 있어요') + '</small>' : '') +
      '</div>');
  } else if (자재.length) {
    자재.forEach((r) => {
      H.push('<div class="v-line"><span class="v-nm">필름 ' + esc(r.자재명) + '<small>' + won(r.단가) + '/m × ' + m(r.소모량합) + '</small></span>' +
        '<span class="v-amt">' + won(r.금액) + '</span></div>');
    });
  } else {
    H.push('<div class="v-empty">자재비 없음</div>');
  }
  // 2중창 샤시는 자재가 두 배 가까이 든다. 품목 내역을 펼치지 않아도 보이게 자재비 바로 아래에 적는다
  const 이중창 = 품목.filter((p) => p.이중창);
  if (이중창.length) {
    H.push('<div class="v-dbl">🪟 2중창 샤시 ' + 이중창.length + '곳 포함 <small>' +
      이중창.map((p) => esc((p.구역 ? p.구역 + ' ' : '') + p.품목명)).join(' · ') + '</small></div>');
  }
  if (품목.length) {
    // 처음부터 펼쳐 둔다 - 받는 쪽이 '보기' 를 눌러야 나오면 품목을 안 보고 넘어간다 (2026-10-10)
    H.push('<details open><summary>품목 내역 (' + 품목.length + ')</summary>');
    품목.forEach((p) => {
      // 수량/길이(개·m)는 안 적는다 - 실제 자재소모량(오른쪽 칸)과 다른 숫자라 시공 치수로 오해할 수 있다
      // 직접 추가한 줄은 견적 기본 품목 밖에서 더 한 일이라 크게·굵게·파랗게 눈에 띄게 한다
      const 추가 = p.구역 === '직접 추가';
      H.push('<div class="sub' + (추가 ? ' add' : '') + (Number(p.소모량) ? '' : ' zero') + '"><span>' +
        (p.구역 ? esc(p.구역) + ' · ' : '') + esc(p.품목명) + (p.이중창 ? ' <b class="v-dbl-tag">2중창</b>' : '') +
        // 문+틀 시공 범위. 기본(양쪽면)이 아니면 주황으로 눈에 띄게
        (p.시공범위 ? ' <span class="v-scope' + (p.시공범위 === '문+틀 양쪽면 시공' ? '' : ' part') + '">' + esc(p.시공범위) + '</span>' : '') + '</span>' +
        // 🎞 필름 번호를 눈에 띄게 (11/17 사장님: 품수 견적서에도 필름 번호)
        '<span>' + (p.자재명 ? '<b class="v-film">필름 ' + esc(p.자재명) + '</b> ' : '') + m(p.소모량) + '</span></div>');
    });
    H.push('</details>');
  }
  H.push('</div>');
  }

  // 추가 시공: 사장님이 금액을 직접 적은 품목 (실리콘 시공 등). 크게·굵게·파랗게
  if (추가금액.length) {
    H.push('<div class="v-tbl addwork"><h3>추가 시공</h3>');
    추가금액.forEach((p) => {
      H.push('<div class="v-line"><span class="v-nm">' + esc(p.품목명) + '<small>소모량 없음</small></span>' +
        '<span class="v-amt">' + won(p.금액) + '</span></div>');
    });
    H.push('</div>');
  }

  // 추가 작업 (2026-10-26): 계획에 없던 재시공·AS·추가요청. 사유를 같이 적어 "왜 늘었냐"에 바로 답한다.
  // 무상 AS 는 0원으로 남겨 서비스로 해 드린 것도 보이게, 업체 청구는 합계와 별도라고 적는다
  const 추가작업 = s.추가작업 || [];
  const 구분글 = { 재시공: '설계변경 재시공', AS: 'AS', 추가요청: '추가 요청' };
  if (추가작업.length) {
    H.push('<div class="v-tbl addwork extra"><h3>추가 작업</h3>');
    추가작업.forEach((a) => {
      const 금 = a.청구 === '무상' ? (a.구분 === 'AS' ? '무상 AS 0원' : '무상 0원')
        : a.청구 === '업체청구' ? '<span class="v-ext">업체 청구 ' + won(a.금액) + '</span>' : won(a.금액);
      const 설명 = [구분글[a.구분] || a.구분, a.청구처, a.일자 ? 날짜(a.일자) : '', a.메모].filter(Boolean).map(esc).join(' · ');
      H.push('<div class="v-line"><span class="v-nm">' + esc(a.품목명) + '<small>' + 설명 + '</small></span><span class="v-amt">' + 금 + '</span></div>');
    });
    if (합계.업체청구) H.push('<div class="v-note">※ 업체 청구 ' + won(합계.업체청구) + '은 아래 합계에 들어 있지 않습니다</div>');
    H.push('</div>');
  }

  // 부가 항목 (금액 있는 줄만 발행 시 담겨 온다)
  const 부가 = s.부가 || [];
  const 미수금 = s.미수금 || [];
  // 미수금이 있을 때는 부가 항목이 비어도 '부가항목 없음' 으로 자리를 지킨다 -
  // 표가 통째로 빠지면 받는 쪽이 미수금을 시공비의 일부로 오해한다.
  if (!부가.length && 미수금.length) {
    H.push('<div class="v-tbl"><h3>부가 항목</h3><div class="v-empty">부가항목 없음</div></div>');
  }
  if (부가.length) {
    H.push('<div class="v-tbl"><h3>부가 항목</h3>');
    부가.forEach((e) => {
      // 식대 '인건비 포함' 처럼 금액 대신 글자로 나가는 줄이 있다
      H.push('<div class="v-line"><span class="v-nm">' + esc(e.항목명) + '</span><span class="v-amt">' + (e.비고 ? esc(e.비고) : won(e.금액)) + '</span></div>');
    });
    H.push('</div>');
  }

  // 미수금: 지난 현장에서 못 받은 돈. 이번 시공과 섞이지 않게 따로 표로 둔다.
  if (미수금.length) {
    H.push('<div class="v-tbl due"><h3>미수금</h3>');
    미수금.forEach((d) => {
      H.push('<div class="v-line"><span class="v-nm">' + esc(d.현장명) + '</span><span class="v-amt">' + won(d.금액) + '</span></div>');
    });
    H.push('</div>');
  }

  // 합계
  const 미수금합 = 합계.미수금 || 0;
  const 시공대금 = 합계.시공대금 != null ? 합계.시공대금 : (합계.총액 || 0) - 미수금합;
  H.push('<div class="v-sum">' +
    '<div class="v-row"><span>인건비</span><span>' + won(합계.인건비) + '</span></div>' +
    '<div class="v-row"><span>자재비' + (s.업체필름 ? ' <span class="v-why">(🚚 업체 필름' + (s.필요필름 && s.필요필름.합 ? ' ' + m(s.필요필름.합) : '') + ')</span>' : '') + '</span><span>' + won(합계.자재비) + '</span></div>' +
    추가금액.map((p) => '<div class="v-row add"><span>' + esc(p.품목명) + '</span><span>' + won(p.금액) + '</span></div>').join('') +
    (합계.추가 ? '<div class="v-row add"><span>추가 작업</span><span>' + won(합계.추가) + '</span></div>' : '') +
    // 부가 항목은 합계에서도 한 줄로 뭉치지 않고 항목별로 적는다 (부자재비 6만 / 식대 인건비 포함 / 퀵비 없으면 안 나옴)
    부가.map((e) => '<div class="v-row"><span>' + esc(e.항목명) + '</span><span>' + (e.비고 ? esc(e.비고) : won(e.금액)) + '</span></div>').join('') +
    (미수금합 ? '<div class="v-row sub"><span>시공대금</span><span>' + won(시공대금) + '</span></div>' +
      미수금.map((d) => '<div class="v-row"><span>미수금 <span class="v-why">(' + esc(d.현장명) + ')</span></span><span>' + won(d.금액) + '</span></div>').join('') : '') +
    '<div class="v-row total"><span>합계</span><span>' + won(합계.총액) +
      (d.부가세_별도표기 ? ' <small>부가세 별도</small>' : '') + '</span></div>' +
    '</div>');

  // 입금계좌: 합계 바로 아래. 받는 쪽이 금액을 보고 바로 이체할 수 있게 복사 버튼을 둔다
  H.push('<div class="v-pay"><h3>입금계좌</h3><div class="v-pay-row">' +
    '<div class="v-pay-info"><div class="v-pay-bank">' + esc(입금계좌.은행) + ' <small>예금주 ' + esc(입금계좌.예금주) + '</small></div>' +
    '<div class="v-pay-no">' + esc(입금계좌.번호) + '</div></div>' +
    '<button type="button" class="v-pay-copy" id="vPayCopy">복사하기</button></div></div>');

  if (d.메모) H.push('<div class="v-memo"><b>메모</b>' + esc(d.메모) + '</div>');

  H.push('<div class="v-card"><img src="/quote_card.jpg" alt="' + esc(co.업체명 || '섬세한손길') + ' 명함" loading="lazy" width="1080" height="600"></div>');

  $v('#vDoc').innerHTML = H.join('');
  const 복사버튼 = $v('#vPayCopy');
  if (복사버튼) 복사버튼.addEventListener('click', () => 계좌복사(복사버튼));
  $v('#vBarAmt').innerHTML = won(합계.총액) + (d.부가세_별도표기 ? ' <small>부가세 별도</small>' : '');
}

load();
