/* 견적서 화면. 발행 시점 스냅샷을 그대로 보여준다.
   금액을 다시 계산하지 않는다 — 단가가 바뀌어도 이미 보낸 견적서는 변하면 안 된다. */

const VIEW = {
  quoteUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-quote',
  // 견적 메모 '나만' (2026-12-11, n8n 현장견적_메모) — 사장님 열쇠 전용
  memoUrl:    'https://primary-production-a6fa.up.railway.app/webhook/pro-quote-memo',
  // 1분견적 (12/03, n8n 1분견적_조회): 견적요청 표에 고객이 고른 그대로. 방문견적과 같은 꼴로 온다
  quickUrl:   'https://primary-production-a6fa.up.railway.app/webhook/quick-quote',
  inquiryUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-inquiry',
  // [＋ 추가 견적 받기] (2026-10-21, n8n 현장견적_추가견적)
  addonUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-addon',
  priceUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-addon-price',
  // ⚠️ 포함 안 된 것 확인 (2026-12-15, n8n 현장견적_제외확인)
  scopeOkUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-quote-scope-ok',
};

// /q/CODE 또는 /quote_view.html?id=CODE (개발용) 둘 다 받는다
const params = new URLSearchParams(location.search);
// 1분견적 번호(1130가172838, 12/03)도 /q/<번호> 로 연다 — 한글이 주소에 인코딩돼 오므로 풀어서 본다
const 코드 = (decodeURIComponent(location.pathname).match(/\/q\/([A-Za-z0-9가-힣]+)/) || [])[1] || params.get('id') || '';
const 일분 = /^\d{4}[가-힣]\d{6}$/.test(코드);
const 설명포함 = params.get('d') === '1';
/* w=1 : 자재는 업자가 대고 인건비만 받는 견적서.
   금액을 다시 계산하지 않는다 - 발행할 때 줄마다 인건비 몫을 같이 저장해 둔다.
   이 기능 이전에 발행한 견적서에는 그 값이 없다. 그때는 조용히 합산 견적서로
   보여준다 - 인건비를 모르는 채로 금액을 깎아 보여주면 사고다. */
const 인건비요청 = params.get('w') === '1';
/* 자재비·인건비 체크 (사장님 2026-11-02). 품목마다 인건비·자재비를 나눠 보여주고, 합계 칸의
   [✓자재비] [✓인건비] 체크로 체크한 몫만 합계에 넣는다. 기본은 둘 다 (w=1 이면 자재비를 끈 채로 연다).
   둘 다 끌 수는 없다. 자재비 = 표시금액 - 인건비 몫. 인건비 몫이 없는 줄(예전 견적서·직접 넣은 줄)은
   나눌 수 없어서 전액을 그대로 쓰고 딱지를 붙인다. */
const 기본몫 = { 자재: !인건비요청, 인건: true };
const 몫 = Object.assign({}, 기본몫);
let 나눔 = false;
let 상가 = false;   // 상가 견적서 (줄마다 상가:true) - render() 에서 정한다   // 이 견적서를 나눠 보여줄 수 있는지 (한 줄이라도 인건비 몫이 있으면). render() 에서 정한다
const 한쪽만 = () => 나눔 && !(몫.자재 && 몫.인건);
const 인건비만 = () => 한쪽만() && 몫.인건;
const 몫바뀜 = () => 나눔 && (몫.자재 !== 기본몫.자재 || 몫.인건 !== 기본몫.인건);
const 합계이름 = () => !한쪽만() ? '합계' : 몫.인건 ? '인건비 합계' : '자재비 합계';

/* 그 줄에 보여줄 금액. 인건비 견적서에서 나뉘어 있지 않은 줄은
   전액(자재비 포함)을 그대로 쓴다. */
/* 견적요청 제목 '부평 삼산동 미래타운 3단지 가견적 10월29일 오후8시(김정헌)' 은 (사장님 2026-10-29)
   첫 줄: [가견적] 표시 + 위치,  둘째 줄: 날짜 시 (업체).  이 모양이 아니면 예전처럼 한 줄로 쓴다.
   보여 줄 때만 나누므로 이미 발행한 견적서도 다시 발행하지 않고 바로 바뀐다. */
function 현장명그리기(이름) {
  const m = /^(.*?)\s*(가견적|실제견적)\s+(\d{1,2}월\s?\d{1,2}일\s*(?:오전|오후)\s?\d{1,2}시)\s*\((.+)\)\s*$/.exec(String(이름));
  if (!m) return '<div class="v-site">' + esc(이름) + '</div>';
  return '<div class="v-site"><span class="v-badge">' + esc(m[2]) + '</span>' + esc(m[1]) + '</div>' +
    '<div class="v-site2">' + esc(m[3]) + ' (' + esc(m[4]) + ')</div>';
}

// 종류(샤시 탭·문짝/문틀 체크)를 바꾼 줄의 이름·금액·설명을 다시 쓴다
function 줄다시그리기(i) {
  const l = 실제줄(i);
  const 줄 = document.querySelector('.v-line[data-i="' + i + '"]');
  줄.querySelector('.v-nm').textContent = 줄이름(l);
  // 문짝만·문틀만이면 '1세트' 가 아니라 '1개' (종류에 단위가 실려 온 줄만)
  const 수량칸 = 줄.querySelector('.v-qty');
  if (수량칸) 수량칸.textContent = String(l.수량 == null ? '' : l.수량) + String(l.단위 || '');
  줄.querySelector('.v-amt').innerHTML = 금액칸(l);
  줄.classList.toggle('kind-changed', 종류선택[i] != null || 모양선택[i] != null || 옆면선택[i] != null);
  const 근거 = document.querySelector('.v-shapewhy[data-i="' + i + '"] > div:last-child > span');
  if (근거) 근거.textContent = 모양근거(i);
  const 근거그림 = document.querySelector('.v-shapewhy[data-i="' + i + '"] .v-shapepic');
  if (근거그림 && 근거그림.dataset['3d'] == null) 근거그림.innerHTML = 모양그림(i);
  // 업체가 다른 모양 탭을 누르면 판넬 MDF 그림은 숨긴다
  const MDF칸 = document.querySelector('.v-mdf[data-i="' + i + '"]');
  if (MDF칸) MDF칸.hidden = !!모양선택[i];
  const 옆면돈 = document.querySelector('.v-side[data-i="' + i + '"] .v-sideamt');
  document.querySelectorAll('.v-pickb[data-i="' + i + '"]').forEach((b) => { b.querySelector('small').textContent = 고른글(i, b.dataset.w); });
  const 옆면글칸 = document.querySelector('.v-side[data-i="' + i + '"] ul');
  if (옆면글칸) 옆면글칸.innerHTML = 옆면글(l);
  document.querySelectorAll('.v-sideb[data-i="' + i + '"]').forEach((b) => { b.querySelector('small').textContent = 옆면더(i, b.dataset.s, b.dataset.v); });
  if (옆면돈) { 옆면돈.textContent = 옆면금액글(l); 옆면돈.previousElementSibling.textContent = QuoteSide.근거글(l.옆면); }
  const 쪼갬 = document.querySelector('.v-split[data-i="' + i + '"]');
  if (쪼갬) { 쪼갬.innerHTML = 쪼갬글(l); 쪼갬.hidden = !쪼갬.innerHTML; }
  const 다른 = document.querySelector('.v-was[data-i="' + i + '"]');
  if (다른) { 다른.textContent = 다른필름글(i); 다른.hidden = !다른.textContent; }
  const 설명 = document.querySelector('.v-desc[data-i="' + i + '"]');
  if (설명) { 설명.textContent = 설명글(l, i); 설명.hidden = !설명.textContent.trim(); }
}

// 지금 고른 모양과 안 맞는 '민자 기준' 줄은 뺀 품목설명
function 설명글(l, i) { return QuoteShapes.모양맞춘설명(l.품목설명, 모양선택[i] || DATA.라인들[i].모양); }
function 나뉨(l) { return l.인건비표시금액 != null; }
function 자재몫(l) { return l.표시금액 - l.인건비표시금액; }
/* 엠보·무광 두 금액 (12/30 사장님, quote_two_film.js). 발행할 때 줄에 엠보비를 실은 견적서에만 고르기 칸이 나온다 -
   그 전에 낸 견적서는 금액이 말없이 바뀌지 않게 그대로 둔다. 줄에 실린 금액은 늘 무광 민자 금액이고, 엠보는 인건비 몫만 줄여 보여준다 */
let 필름 = '무광', 필름고름 = false, 두필름 = 0;   // 두필름 = 실려 온 엠보비 (0 이면 이 기능 없음)
const 엠보중 = () => !!두필름 && 필름 === '엠보';
function 인건몫(l, f) { return TwoFilm.인건비(l.인건비표시금액, 두필름 ? f || 필름 : '무광', 두필름); }
function 필름총액(f) {
  const 전 = 필름;
  필름 = f;
  try { return 표시총액(); } finally { 필름 = 전; }
}
function 다른필름글(i) {
  const l = 실제줄(i), 다른 = 필름 === '엠보' ? '무광' : '엠보', n = 줄금액(l, 다른);
  return n === 줄금액(l) ? '' : (다른 === '엠보' ? '엠보로 하면 ' : '무광 민자로 하면 ') + won(n);
}
// 그 줄에 보여줄 금액 - 체크한 몫만. 나눌 수 없는 줄은 전액
function 줄금액(l, f) {
  if (!나뉨(l)) return l.표시금액;
  if (!한쪽만()) return 자재몫(l) + 인건몫(l, f);
  return 몫.인건 ? 인건몫(l, f) : 자재몫(l);
}
// 한쪽만 볼 때 나눌 수 없는 줄 - 금액에 다른 몫이 섞여 있다
function 자재섞임(l) {
  return 한쪽만() && !나뉨(l);
}
function 금액칸(l) {
  return won(줄금액(l)) + (자재섞임(l) ? '<small class="v-mixed">' + (몫.인건 ? '자재 포함' : '인건비 포함') + '</small>' : '');
}
// 품목 아래 '인건비 94,000원 · 자재비 18,000원'. 뺀 몫은 줄을 긋는다. 나눌 수 없는 줄은 ''
function 쪼갬글(l) {
  if (!나눔 || !나뉨(l)) return '';
  const 칸 = (이름, 금액, 켬) => '<span class="' + (켬 ? '' : 'off') + '">' + 이름 + ' ' + won(금액) + '</span>';
  return 칸('인건비', 인건몫(l), 몫.인건) + 칸('자재비', 자재몫(l), 몫.자재);
}

let DATA = null;
/* 실제견적서가 비교하는 가견적 (2026-10-21, 시안 C). DATA.비교견적코드 가 있으면 받아 둔다.
   못 받으면 null - 비교 표만 안 나오고 견적서는 그대로 보인다. 비교 = QuoteDiff.비교 결과 */
let BASE = null;
let 비교 = null;
const 해제 = new Set();   // 소비자가 체크 해제한 품목 (?d=1 에서만 쓴다)
/* 고객이 바꾼 종류 { 줄 순번: 종류 순번 } (2026-10-20). 발행할 때 종류가 여럿인 줄(샤시 단창/2중창/시스템)에는
   종류들: [{ 품목명, 표시금액, 인건비표시금액, 품목설명 }] 과 고른 순번(종류)이 같이 실려 온다.
   그 전에 발행한 견적서에는 없다 - 그때는 종류 고르기 칸을 안 띄운다. */
const 종류선택 = {};
/* 🚪 고객이 바꾼 문 모양 { 줄 순번: '민자' } (2026-12-13). 발행 때 문 줄에 모양·모양들(이름·배율)이 실려 온다.
   고르면 그 줄 금액이 배율 비만큼 이 화면에서만 바뀐다 - 보낸 견적은 그대로고, 문의하면 사장님께 간다 */
const 모양선택 = {};
/* 🧊 고객이 고른 옆면 { 줄 순번: { 왼, 오른 } } (2026-12-23 사장님). 모양처럼 이 화면에서만 금액이 바뀌고, 문의하면 사장님께 간다 */
const 옆면선택 = {};
const 바꾼수세기 = () => [종류선택, 모양선택, 옆면선택].reduce((s, x) => s + Object.keys(x).length, 0);
function 옆면곱(l, i, 고른) {
  const g = 고른 || 옆면선택[i];
  if (g && QuoteSide.세트줄인가(l)) return Object.assign({}, l, { 옆면: Object.assign({}, l.옆면, g) });   // 금액은 모양곱에서 한 번에
  return g ? QuoteSide.옆면바꾼줄(l, g) : l;
}
function 원래옆면(i) { const 옆 = DATA.라인들[i].옆면 || {}; return { 왼: 옆.왼 || '없음', 오른: 옆.오른 || '없음' }; }
function 지금옆면(i) { return 옆면선택[i] || 원래옆면(i); }
// 고객이 옆면을 고를 수 있는 줄 - 모양이나 옆면을 고르고 낸 줄만
function 옆면고르나(l) { return !일분 && !!(l.모양 || l.옆면) && QuoteSide.고를수있나(l); }
// 옆면 3D 칸이 나오는 줄
function 옆면칸있음(l) { return !!l.옆면 || 옆면고르나(l); }
// 그 옆면이면 얼마가 더 드나 (벽에 붙음과 견줘서)
function 옆면더(i, 쪽, 이름) {
  const 값 = (v) => 줄금액(모양곱(옆면곱(DATA.라인들[i], i, Object.assign({}, 지금옆면(i), { [쪽]: v })), i));
  const n = 값(이름) - 값('없음');
  return n ? '+' + won(n) : '추가 없음';
}
/* 🪟 샤시 모양은 종류(단창·2중창·시스템)를 따라간다 (2027-01-02). l = 그 종류의 이름·금액을 덮어쓴 줄.
   종류를 안 바꿨으면 낸 모양 그대로, 바꿨는데 그 종류에 없는 모양이면 그 종류의 기본 모양 */
function 샤시그림줄(l) { return l.모양분류 === '샤시' && !!l.모양 && !l.모양설계; }
function 샤시목록(l, i) {
  const 원 = DATA.라인들[i], 것 = QuoteShapes.샤시것(종류이름(l.품목명));
  return l.품목명 === 원.품목명 && 것.indexOf(원.모양) < 0 ? [원.모양].concat(것) : 것;
}
function 샤시모양(l, i) {
  const 것 = 샤시목록(l, i);
  return [모양선택[i], DATA.라인들[i].모양].find((m) => m && 것.indexOf(m) >= 0) || 것[0];
}
function 모양배율(l, 이름) { const m = (l.모양들 || []).find((x) => x.이름 === 이름); return m ? Number(m.배율) || 1 : 1; }
// 지금 보이는 모양 이름
function 지금모양(i) { const l = DATA.라인들[i]; return 샤시그림줄(l) ? 샤시모양(종류만줄(i), i) : 모양선택[i] || l.모양; }
// 고객이 고른 모양 비를 곱한 줄 (고르지 않았으면 그대로)
function 모양곱(l, i, 모양) {
  const 원 = DATA.라인들[i];
  if (샤시그림줄(원)) return QuoteShapes.비곱한줄(l, 모양배율(원, 모양 !== undefined ? 모양 : 샤시모양(l, i)) / 모양배율(원, 원.모양));
  const m = 모양 !== undefined ? 모양 : 모양선택[i];
  if (QuoteSide.세트줄인가(원)) return QuoteSide.세트바꾼줄(원, m, l.옆면);   // 앞면 + 옆면에 난이도 하나 (12/25)
  if (!m || m === 원.모양) return l;
  const 새 = (원.모양들 || []).find((x) => x.이름 === m);
  return QuoteShapes.비곱한줄(새 ? QuoteSide.문배율바꾼줄(l, QuoteSide.식탁문배율(m, 새.배율)) : l, QuoteShapes.금액비(원, m));
}

// 고객이 종류를 바꿨으면 그 종류의 이름·금액·설명을 덮어쓴 줄
function 실제줄(i) {
  const l = DATA.라인들[i];
  const k = 종류선택[i];
  const 종류줄 = k == null || !Array.isArray(l.종류들) || !l.종류들[k] ? l : Object.assign({}, l, l.종류들[k]);
  return 모양곱(옆면곱(종류줄, i), i);
}
// 모양만 빼고 종류·옆면까지 바꾼 줄 - 모양 탭마다 금액을 따로 낸다
function 종류만줄(i) {
  const l = DATA.라인들[i];
  const k = 종류선택[i];
  return 옆면곱(k == null || !Array.isArray(l.종류들) || !l.종류들[k] ? l : Object.assign({}, l, l.종류들[k]), i);
}
// 문 모양 근거 글: 고객이 바꾼 모양이면 그 모양의 기본 배율로
function 모양근거(i) {
  const l = DATA.라인들[i];
  const m = 지금모양(i);
  const 새 = (l.모양들 || []).find((x) => x.이름 === m);
  if (QuoteSide.세트줄인가(l)) {
    const 새줄 = 실제줄(i), 옆 = 새줄.옆면 || {}, 글 = QuoteSide.옆면표.filter((t) => t.넓이 && (옆.왼 === t.이름 || 옆.오른 === t.이름)).map((t) => t.글);
    return QuoteShapes.근거글([m].concat(글.length ? '옆면 ' + 글.join(' · ') : []).join(' + '), 새줄.난이도, l.모양분류);
  }
  if (샤시그림줄(l)) return QuoteShapes.근거글(m, m === l.모양 ? l.난이도 : 모양배율(l, m), '샤시', 샤시목록(종류만줄(i), i)[0]);
  // 모양분류가 없는 줄은 12/13 처음 낸 문 견적서다
  return QuoteShapes.근거글(m, 모양선택[i] && 새 ? 새.배율 : l.난이도, l.모양분류 || '문', (l.모양들 || []).some((x) => x.이름 === '민자') ? '민자' : ((l.모양들 || [])[0] || {}).이름,
    l.MDF && !모양선택[i]);   // 손잡이는 견적서에 안 보인다 (12/23 사장님). 전에 낸 견적서 금액은 그대로
}
// 🚪 문 모양 그림 (12/13 그림 고르기). 문이 아니거나 그림이 없는 모양은 ''
function 모양그림(i) {
  const l = DATA.라인들[i];
  const 분 = l.모양분류 || '문';
  const m = 지금모양(i);
  if (분 === '문') return QuoteShapes.문그림(m, { w: 40, h: 72, mdf: !!l.MDF && !모양선택[i], 강조: 보이는배율(i) > 1, 품목명: l.품목명 });
  // 12/22 가구(2짝 장)·샤시 그림
  if (분 === '샤시') return QuoteShapes.그림('샤시', m, { w: 84, h: 60 });
  return QuoteShapes.그림(분, m, { two: true, w: 80, h: 60, 강조: 보이는배율(i) > 1 });
}
/* 🧊 붙박이장 옆면 (12/23 사장님): 줄에 실린 옆면(왼·오른·거울칸·넓이·옆면금액)으로 3D 그림과 더 드는 까닭을 보여준다.
   그림은 화면에 들어올 때 한 장 찍고, 누르면 크게 열어 손가락으로 돌려 본다 */
// 새로 넣은 모양이면 줄에 실린 그림 설계
function 모양설계(l, 이름) { return ((l.모양들 || []).find((m) => m.이름 === 이름) || {}).설계 || null; }
// 지금 보이는 모양의 배율 (낸 모양은 그 줄의 난이도)
function 보이는배율(i) {
  const l = DATA.라인들[i], 이름 = 모양선택[i] || l.모양, m = (l.모양들 || []).find((x) => x.이름 === 이름);
  if (QuoteSide.세트줄인가(l) && (옆면선택[i] || QuoteSide.옆보임(l.옆면))) return (m && m.배율) || 1;   // 옆면 때문에 오른 난이도로 앞면까지 주황색이 되지 않게 (12/25)
  return (!모양선택[i] && l.난이도) || (m && m.배율) || 1;
}
function 옆면장(i) {
  const l = DATA.라인들[i], 바꿈 = 모양선택[i], 옆 = 실제줄(i).옆면;
  const 장 = QuoteSide.강조장({ 종류: (l.옆면 && l.옆면.종류) || QuoteSide.종류(l.품목명, l.단위) || '장', 폭: l.수량, 문짝: 바꿈 || l.모양 || '민자', 문짝설계: 바꿈 ? 모양설계(l, 바꿈) : l.모양설계, 옆면: 옆 }, 보이는배율(i));
  return 장;
}
function 옆면금액글(l) {
  if (!l.옆면금액) return '';
  const 자재 = l.옆면금액 - l.옆면인건비, 인건 = 두필름 ? TwoFilm.인건비(l.옆면인건비, 필름, 두필름) : l.옆면인건비;
  const 몫만 = !나뉨(l) ? l.옆면금액 : !한쪽만() ? 자재 + 인건 : 몫.인건 ? 인건 : 자재;
  return '위 금액에 ' + (l.옆면.식탁 && l.옆면.식탁 !== '다리' ? '식탁·옆판 ' : '옆면 ') + won(몫만) + ' 포함';
}
function 옆면칸(i) {
  const l = 실제줄(i);
  return '<div class="v-side" data-i="' + i + '"><div class="v-3d"><button type="button" class="v-side3d" data-i="' + i + '"><span>3D 그림을 불러오고 있어요…</span><b>돌려 보기</b></button>' + 고르기버튼칸(i) + '</div>' +
    '<ul>' + 옆면글(l) + '</ul>' +
    '<p>' + esc(QuoteSide.근거글(l.옆면)) + '</p><p class="v-sideamt">' + 옆면금액글(l) + '</p></div>';
}
function 옆면글(l) { return QuoteSide.글들(l.옆면).map((t) => '<li>' + esc(t) + '</li>').join(''); }
// 왼쪽·오른쪽 옆면을 고르는 단추 (고르기 창 안)
function 옆면고르기칸(i) {
  const 지금 = 지금옆면(i), 표 = ((DATA.라인들[i].모양들 || []).find((m) => m.이름 === (모양선택[i] || DATA.라인들[i].모양)) || {}).옆배율;
  const 되나 = (쪽, v) => !표 || v === 지금[쪽] || v === 원래옆면(i)[쪽] || QuoteSide.되는세트(표, Object.assign({}, 지금, { [쪽]: v }));   // 지운 모양은 안 보인다
  return QuoteSide.고를옆면(DATA.라인들[i]).map((k) => '<div class="v-sidepick" role="group" aria-label="' + k.글 + ' 고르기"><h4>' + k.글 + '</h4><div>' +
    k.표.filter((t) => 되나(k.쪽, t.이름)).map((t) => '<button type="button" class="v-sideb' + (지금[k.쪽] === t.이름 ? ' on' : '') + '" aria-pressed="' + (지금[k.쪽] === t.이름) + '" data-i="' + i + '" data-s="' + k.쪽 + '" data-v="' + t.이름 + '">' +
      esc(t.글) + (원래옆면(i)[k.쪽] === t.이름 ? '<em>처음 견적</em>' : '') + '<small>' + 옆면더(i, k.쪽, t.이름) + '</small></button>').join('') + '</div></div>').join('');
}
function 옆면고름(i, 쪽, 이름) {
  const 새 = Object.assign({}, 지금옆면(i), { [쪽]: 이름 }), 원 = 원래옆면(i);
  if (새.왼 === 원.왼 && 새.오른 === 원.오른) delete 옆면선택[i]; else 옆면선택[i] = 새;
  document.querySelectorAll('.v-sideb[data-i="' + i + '"]').forEach((b) => { const 켬 = 새[b.dataset.s] === b.dataset.v; b.classList.toggle('on', 켬); b.setAttribute('aria-pressed', 켬); });
  금액다시쓰기();
  renderSum();
}
const 그림칸 = { w: 360, h: 270 };   // 카드 3D 그림 크기
function 옆면찍기(i) {
  const b = document.querySelector('.v-side3d[data-i="' + i + '"]');
  if (!b) return;
  QuoteSide3D.사진(옆면장(i), 그림칸.w, 그림칸.h).then((src) => {
    b.querySelector('img, span').outerHTML = '<img src="' + src + '" alt="' + esc(줄이름(DATA.라인들[i])) + ' 3D 그림">';
  }).catch(() => { b.hidden = true; });   // 3D 를 못 여는 기기는 글만
}
function 옆면연결() {
  document.querySelectorAll('.v-pickb').forEach((b) => b.addEventListener('click', () => 고르기창(+b.dataset.i, b.dataset.w)));
  const 칸들 = [...document.querySelectorAll('.v-side3d')], 작은칸들 = [...document.querySelectorAll('.v-shapepic[data-3d]')];
  if (!칸들.length && !작은칸들.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { io.unobserve(e.target); if (e.target.dataset['3d']) 모양3D찍기(+e.target.dataset['3d']); else 옆면찍기(+e.target.dataset.i); }
  }), { rootMargin: '300px' });
  칸들.forEach((b) => { io.observe(b); b.addEventListener('click', () => 옆면크게(+b.dataset.i)); });
  작은칸들.forEach((b) => { io.observe(b); b.addEventListener('click', () => { const 장 = 모양장(+b.dataset['3d']); QuoteSide3D.크게(줄이름(DATA.라인들[+b.dataset['3d']]) + (그림만장(DATA.라인들[+b.dataset['3d']]) ? '' : ' · ' + 장.문짝), 장); }); });
}
function 옆면크게(i) { QuoteSide3D.크게(줄이름(DATA.라인들[i]), 옆면장(i)); }

/* 🧊 문·가구·싱크대 모양 그림도 3D 로 (12/23 사장님). 옆면을 고른 줄은 아래에 큰 3D 가 따로 있어 뺀다.
   납작한 그림을 먼저 보여 주고 화면에 들어오면 3D 로 바꾼다 (같은 모양은 한 번만 찍는다). 못 찍는 기기는 납작한 그림 그대로 */
const 모양3D찍음 = new Map();
function 모양그림탭(l) { const 분 = l.모양분류 || '문'; return 분 === '문' || 샤시그림줄(l) || QuoteShapes.손잡이있음(분); }
function 모양3D인가(l) { return !!l.모양 && !옆면칸있음(l) && (샤시그림줄(l) || ['문', '가구', '싱크대', '화장대'].indexOf(l.모양분류 || '문') >= 0); }
// 모양이 안 실린 줄(2027-01-02 전에 '고른 품목' 에서 낸 것, 몰딩·아트월 …)도 이름을 보고 3D 그림만. 난이도를 따로 정한 줄은 민자가 아닐 수 있어 뺀다
function 그림만장(l) { return 일분 || 상가 || l.상가 || l.모양 || l.구역 === '부가 항목' || (Number(l.난이도) || 1) !== 1 || 옆면칸있음(l) ? null : QuoteLine3D.장(l.품목명, l.단위, l.수량); }
function 모양장(i) {
  const 그림만 = 그림만장(DATA.라인들[i]);
  if (그림만) return 그림만;
  if (샤시그림줄(DATA.라인들[i])) return { 종류: '샤시', 문짝: 지금모양(i), 폭: DATA.라인들[i].단위 === 'm' ? DATA.라인들[i].수량 : 3 };
  const l = DATA.라인들[i], 장 = 옆면장(i), 분 = l.모양분류 || '문', n = Number(l.수량) || 1;
  장.문짝 = QuoteShapes.지금이름(분, 장.문짝);
  if (분 === '문' || 분 === '화장대') return { 종류: 분, 꼴: QuoteShapes.품목종류(l.품목명), 문짝: 장.문짝, 문짝설계: 장.문짝설계, 강조: 장.강조 };
  장.종류 = QuoteSide.종류(l.품목명, l.단위) || (분 === '싱크대' ? '하부장' : '장');
  // 문짝만 하는 품목(3개 …)은 그 수만큼 문짝이 달린 장으로
  if (l.단위 !== 'm') { 장.문수 = Math.max(1, Math.min(10, Math.round(n))); 장.폭 = Math.max(1, 장.문수 * 0.5); }
  return 장;
}
function 모양3D찍기(i) {
  const 칸 = document.querySelector('.v-shapepic[data-3d="' + i + '"]');
  if (!칸) return;
  const 장 = 모양장(i), 키 = JSON.stringify(장);
  if (!모양3D찍음.has(키)) 모양3D찍음.set(키, QuoteSide3D.사진(장, 그림칸.w, 그림칸.h));
  모양3D찍음.get(키).then((src) => {
    if (JSON.stringify(모양장(i)) !== 키) return;   // 그새 다른 모양을 눌렀다
    칸.classList.add('d3');
    칸.innerHTML = '<img src="' + src + '" alt="' + esc(줄이름(DATA.라인들[i])) + ' 3D 그림"><b>돌려 보기</b>';
  }).catch(() => { 모양3D찍음.delete(키); const 빈 = 칸.querySelector('span'); if (빈 && !칸.querySelector('svg, img')) 칸.closest('.v-shapewhy').hidden = true; });
}
/* 문짝 모양·옆면 모양은 카드에 버튼만 두고 창에서 고른다 (12/23 사장님: 한 화면에 다 펼치면 너무 길다).
   창 = 3D 그림 + 그림·금액 단추 + 이 품목 금액. 누르면 바로 바뀌고 [이대로 보기] 는 창만 닫는다 */
// 전에 낸 화장대 견적서에는 방문처럼 생긴 문짝이 실려 있다 - 고른 것과 기준만 남기고 안 보인다 (12/25 사장님)
function 고를모양들(l) {
  if (샤시그림줄(l)) { const i = DATA.라인들.indexOf(l), 것 = 샤시목록(종류만줄(i), i); return l.모양들.filter((m) => 것.indexOf(m.이름) >= 0); }
  if ((l.모양분류 || '문') === '문' && QuoteShapes.품목종류(l.품목명) === '슬라이딩도어') {   // 미닫이문은 미닫이 모양을 민자 바로 뒤에
    const 미닫이 = (m) => (m.이름 === '민자' ? 0 : QuoteShapes.더모양.슬라이딩도어.some((x) => x.이름 === m.이름) ? 1 : 2);
    return l.모양들.slice().sort((a, b) => 미닫이(a) - 미닫이(b));
  }
  const 표 = QuoteShapes.모양표.화장대;
  return l.모양분류 !== '화장대' ? l.모양들 : l.모양들.filter((m) => m.이름 === l.모양 || m.설계 || QuoteShapes.품목에맞나(표.find((x) => x.이름 === m.이름), '화장대'));
}
function 모양탭있음(l) { return !!l.모양 && Array.isArray(l.모양들) && 고를모양들(l).length > 1; }
function 모양단추(i, m) {
  const l = DATA.라인들[i], 켬 = m.이름 === 지금모양(i), 분 = l.모양분류 || '문', 그림 = 모양그림탭(l);
  return '<button type="button" class="v-shapeb' + (켬 ? ' on' : '') + '" aria-pressed="' + 켬 + '" data-i="' + i + '" data-m="' + esc(m.이름) + '">' +
    (그림 ? QuoteShapes.그림(분, m.이름, 분 === '샤시' ? { w: 84, h: 60 } : { w: 34, h: 분 === '문' ? 60 : 50, 강조: m.배율 > 1, 품목명: l.품목명 }) + '<span>' + esc(m.이름) + '</span>' + (m.이름 === l.모양 ? '<em>처음 견적</em>' : '') : esc(m.이름)) +
    '<small>' + won(줄금액(모양곱(종류만줄(i), i, m.이름))) + '</small></button>';
}
function 모양고름(i, m) {
  if (m === DATA.라인들[i].모양) delete 모양선택[i]; else 모양선택[i] = m;
  document.querySelectorAll('.v-shapeb[data-i="' + i + '"]').forEach((b) => { const 켬 = b.dataset.m === m; b.classList.toggle('on', 켬); b.setAttribute('aria-pressed', 켬); });
  금액다시쓰기();
  renderSum();
}
function 모양버튼이름(l) { const 분 = l.모양분류 || '문'; return 분 === '문' ? '문 모양' : 분 === '샤시' ? '샤시 모양' : 분 === '화장대' ? '화장대 모양' : '문짝 모양'; }
function 고른글(i, 무엇) {
  if (무엇 === '모양') return 지금모양(i);
  const g = 지금옆면(i), 왼 = g.왼 !== '없음', 오른 = g.오른 !== '없음';
  return 왼 && 오른 ? '양쪽 보임' : 왼 ? '왼쪽 보임' : 오른 ? '오른쪽 보임' : '벽에 붙음';
}
function 고르기버튼칸(i) {
  const l = DATA.라인들[i], 단추 = (무엇, 글) => '<button type="button" class="v-pickb" data-i="' + i + '" data-w="' + 무엇 + '">' + 글 + ' 바꾸기<small>' + esc(고른글(i, 무엇)) + '</small></button>';
  const 글 = (모양탭있음(l) && 모양그림탭(l) ? 단추('모양', 모양버튼이름(l)) : '') + (옆면고르나(l) ? 단추('옆면', '옆면 모양') : '');
  return 글 && '<div class="v-pick">' + 글 + '</div>';
}
// 지금 종류는 모양이 하나뿐이라도 다른 종류로 바꾸면 고를 모양이 생긴다 - 버튼을 숨겨 둔다
function 샤시빈버튼(i) { return '<div class="v-pick" hidden><button type="button" class="v-pickb" data-i="' + i + '" data-w="모양">샤시 모양 바꾸기<small>' + esc(지금모양(i)) + '</small></button></div>'; }
function 고르기창(i, 무엇) {
  const l = DATA.라인들[i], 삼디 = 옆면칸있음(l) || 모양3D인가(l), 장 = () => (옆면칸있음(l) ? 옆면장(i) : 모양장(i));
  const 제목 = 줄이름(l) + ' ' + (무엇 !== '모양' ? '옆면 모양' : ['문', '화장대', '샤시'].indexOf(l.모양분류 || '문') >= 0 ? '모양' : '문짝 모양');
  const 창 = document.createElement('div');
  창.className = 'v-sheet';
  창.innerHTML = '<div class="v-sheetin" role="dialog" aria-modal="true" aria-label="' + esc(제목) + ' 고르기"><div class="v-sheeth"><b>' + esc(제목) + '</b><button type="button" class="x" aria-label="닫기">✕</button></div>' +
    '<div class="v-sheetb">' + (삼디 ? '<div class="v-sheet3d">3D 그림을 불러오고 있어요…</div>' : '') +
    (무엇 === '모양' ? '<div class="v-shapegrid">' + 고를모양들(l).filter((m) => m.이름 === l.모양 || m.이름 === 지금모양(i) || !m.옆배율 || QuoteSide.되는세트(m.옆배율, 지금옆면(i))).map((m) => 모양단추(i, m)).join('') + '</div>' : 옆면고르기칸(i)) + '</div>' +
    '<div class="v-sheetf"><span>이 품목 금액<b></b></span><button type="button" class="ok">이대로 보기</button></div></div>';
  document.body.appendChild(창);
  const 연곳 = document.activeElement, 금액 = () => { 창.querySelector('.v-sheetf b').textContent = won(줄금액(실제줄(i))); };
  let 화면 = null, 닫힘 = false;
  const 닫기 = () => {
    if (닫힘) return;
    닫힘 = true;
    if (화면) 화면.끄기();
    창.remove();
    document.body.style.overflow = '';
    document.removeEventListener('keydown', 키);
    window.removeEventListener('popstate', 닫기);
    if (history.state && history.state.고르기창) history.back();
    if (연곳) 연곳.focus({ preventScroll: true });
    옆면찍기(i);
    모양3D찍기(i);
  };
  const 키 = (e) => { if (e.key === 'Escape') 닫기(); };
  창.addEventListener('click', (e) => {
    if (e.target === 창 || e.target.closest('.x, .ok')) { 닫기(); return; }
    const m = e.target.closest('.v-shapeb'), k = e.target.closest('.v-sideb');
    if (!m && !k) return;
    if (m) 모양고름(i, m.dataset.m); else 옆면고름(i, k.dataset.s, k.dataset.v);
    금액();
    if (!화면) return;
    화면.그리기(장());
    화면.시점(m || k.dataset.v === '없음' ? '비스듬히' : k.dataset.s === '왼' ? '왼쪽' : '오른쪽');
  });
  금액();
  document.body.style.overflow = 'hidden';
  const 고른 = 창.querySelector('.v-shapegrid .on');
  if (고른) 고른.scrollIntoView({ block: 'nearest' });   // 아래쪽 모양을 골라 둔 문도 보이게
  document.addEventListener('keydown', 키);
  // 폰의 뒤로 가기를 누르면 견적서가 아니라 이 창만 닫힌다
  history.pushState({ 고르기창: true }, '');
  window.addEventListener('popstate', 닫기);
  창.querySelector('.ok').focus({ preventScroll: true });
  const 칸 = 창.querySelector('.v-sheet3d');
  if (칸) QuoteSide3D.보기(칸, 장()).then((v) => { if (닫힘) { v.끄기(); return; } 화면 = v; v.그리기(장()); }).catch(() => { 칸.remove(); });
}
// 판넬문 → MDF 막기 → 필름 마감 3단계 그림
function MDF단계(모양) {
  const g = QuoteShapes.MDF단계그림(QuoteShapes.지금이름('문', 모양), 40, 72);
  if (!g.length) return '';
  const 칸 = (svg, t) => '<div>' + svg + '<span>' + t + '</span></div>';
  return '<div class="v-mdfsteps">' + 칸(g[0], '① 지금 문') + '<i>→</i>' + 칸(g[1], '② MDF로 막기') + '<i>→</i>' + 칸(g[2], '③ 필름 마감') + '</div>';
}

// '샤시1 (샤시(2중창))' → '샤시(2중창)'. 문의 알림에 쓴다
function 종류이름(품목명) {
  const t = String(품목명 || '');
  const i = t.indexOf(' (');
  return i >= 0 && /\)$/.test(t) ? t.slice(i + 2, -1) : t;
}
// 종류 탭이 있는 줄은 이름에 종류를 또 붙이지 않는다 ('샤시1 (샤시(2중창))' → '샤시1') - 탭이 보여준다
function 줄이름(l) {
  return Array.isArray(l.종류들) && l.종류들.length > 1 ? String(l.품목명 || '').split(' (')[0] : l.품목명;
}
// 종류 탭에 쓰는 더 짧은 이름: '샤시(2중창)' → '2중창', '시스템샤시' → '시스템'
function 탭이름(품목명) {
  const t = 종류이름(품목명);
  const m = t.match(/^[^(]*\((.+)\)$/);
  if (m) return m[1];
  const 뺀 = t.replace(/샤시$/, '');
  return 뺀 || t;
}

const $v = (s) => document.querySelector(s);
const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function status(msg, isErr) {
  const el = $v('#vStatus');
  el.textContent = msg || '';
  el.hidden = !msg;
  el.className = isErr ? 'err' : '';
}

/* 방문·화장실문 줄의 문짝·문틀 (2026-10-29). 발행할 때 부품: { 문짝, 문틀 } 금액이 실려 온다.
   종류 고르기(샤시)와 같은 틀을 쓴다 - 종류 0 = 세트(그대로), 1 = 문짝만, 2 = 문틀만.
   화면에는 탭 대신 [✓문짝] [✓문틀] 체크 두 개로 그린다. 둘 다 빼면 그 줄을 뺀 것과 같다. */
function 부품을종류로(l) {
  if (!l.부품 || !l.부품.문짝 || !l.부품.문틀 || Array.isArray(l.종류들)) return;
  /* 문짝만·문틀만 고른 줄 (2026-11-01): 부품기본 = 처음 체크된 쪽, 부품.세트 = 문+틀 세트 금액.
     줄 금액은 그대로(문짝만) 두고, 세트 이름의 줄로 보이며 [✓문짝] [ 문틀] 로 시작한다 */
  const 기본 = l.부품.세트 ? { 문짝: 1, 문틀: 2 }[l.부품기본] || 0 : 0;
  const 이름 = 기본 ? l.부품.세트.품목명 : String(l.품목명 || '').split(' (')[0];
  const 세트 = 기본 ? { 품목명: 이름, 단위: '세트', 표시금액: l.부품.세트.표시금액, 인건비표시금액: l.부품.세트.인건비표시금액, 품목설명: l.부품.세트.품목설명 || '' }
    : { 품목명: 이름, 단위: l.단위, 표시금액: l.표시금액, 인건비표시금액: l.인건비표시금액, 품목설명: l.품목설명 || '' };
  l.종류들 = [
    세트,
    Object.assign({ 품목명: 이름 + ' (문짝만)', 단위: '개' }, l.부품.문짝),
    Object.assign({ 품목명: 이름 + ' (문틀만)', 단위: '개' }, l.부품.문틀),
  ];
  l.종류 = 기본;
  if (기본) l.품목명 = l.종류들[기본].품목명;
  l.부품칸 = true;
}

// 문짝·문틀 칸이 지금 켜져 있어야 하나 — 고객이 고른 것, 없으면 발행한 기본 (0 세트 = 둘 다, 1 문짝만, 2 문틀만)
function 부품켬(i, p) {
  const k = 종류선택[i] != null ? 종류선택[i] : (DATA.라인들[i].종류 || 0);
  return k === 0 || (k === 1 && p === '문짝') || (k === 2 && p === '문틀');
}

// 견적서를 받아 DATA 에 둔다. 고객이 추가한 품목(고객추가)은 맨 위로 - 방금 넣은 게 바로 보이게
async function 받기() {
  const res = await fetch((일분 ? VIEW.quickUrl : VIEW.quoteUrl) + '?id=' + encodeURIComponent(코드));
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.error) return false;
  const 줄들 = j.라인들 || [];
  j.라인들 = 줄들.filter((l) => l.고객추가).concat(줄들.filter((l) => !l.고객추가)).map(QuoteShapes.옛시스템정리);   // 없앤 종류 '시스템 2중창' 탭 빼기 (2027-01-02)
  j.라인들.forEach(부품을종류로);
  // 12/23 새로 넣은 모양: 그림 설계가 줄에 실려 온다 (견적서는 모양 목록을 따로 안 받는다)
  QuoteShapes.새모양넣기(j.라인들.filter((l) => l.모양설계 && l.모양).map((l) => ({
    이름: l.모양, 분류: QuoteShapes.손잡이있음(l.모양분류) ? '가구' : l.모양분류, 배율: l.난이도, 설계: l.모양설계 })));
  j.라인들.forEach((l) => QuoteShapes.새모양넣기((l.모양들 || []).filter((m) => m.설계).map((m) => ({
    이름: m.이름, 분류: QuoteShapes.손잡이있음(l.모양분류) ? '가구' : l.모양분류, 배율: m.배율, 설계: m.설계 }))));
  DATA = j;
  두필름 = Number((j.라인들.find((l) => Number(l.엠보비) > 0) || {}).엠보비) || 0;
  if (!필름고름) 필름 = 두필름 ? '엠보' : '무광';   // 낮은 금액부터 (12/30 사장님이 본 목업)
  // 줄 순번이 바뀌므로 고객이 빼거나 바꾼 표시는 새로 시작한다
  해제.clear();
  Object.keys(종류선택).forEach((k) => delete 종류선택[k]);
  Object.keys(모양선택).forEach((k) => delete 모양선택[k]);
  Object.keys(옆면선택).forEach((k) => delete 옆면선택[k]);
  return true;
}

// 실제견적이면 비교할 가견적을 받는다. 실패해도 견적서는 보여준다
async function 가견적받기() {
  BASE = null;
  if (!DATA.비교견적코드 || DATA.비교견적코드 === DATA.견적코드) return;
  try {
    const res = await fetch(VIEW.quoteUrl + '?id=' + encodeURIComponent(DATA.비교견적코드));
    const j = await res.json().catch(() => null);
    if (res.ok && j && !j.error && Array.isArray(j.라인들)) BASE = j;
  } catch (e) { /* 비교 없이 */ }
}

// 견적서 합계 (인건비 견적서면 인건비 몫의 합을 절삭) - 가견적·실제견적 비교 표에 쓴다
function 견적총액(d) {
  if (!한쪽만()) return Number(d.총액) || 0;
  const n0 = (d.라인들 || []).reduce((s, l) => s + 줄금액(l, '무광'), 0);
  const n = n0 + 조정합(d, n0);
  return Number(d.총액) % 10000 === 0 ? 절삭(n) : n;
}
/* 조정을 총액에서 거는 견적서 (2026-11-02, 조정_내역에 방식 '총액'). 품목 금액은 단가 그대로이고
   합계 위에 '조정 (업자단가 -5%) -60,450원' 처럼 빼거나 더한다. 그 전에 발행한 견적서는 조정이
   품목 금액에 이미 들어 있어서 예전처럼 보여준다 (조정합 = 0). */
const 총액조정 = (d) => QuoteCalc.총액조정((d || {}).조정_내역);
// 기준 금액(남은 품목 합)에 거는 조정 - % 는 그 합의 %, 직접입력 금액은 그대로
const 조정줄들 = (d, 기준) => 총액조정(d) ? QuoteCalc.조정계산(기준, d.조정_내역).줄들 : [];
const 조정합 = (d, 기준) => 조정줄들(d, 기준).reduce((s, a) => s + a.조정금액, 0);
// 조정 항목 이름. '업자단가' 는 '업체조정가' 로 바꿨다 (2026-11-02 사장님) - 그 전에 발행한 견적서도 새 이름으로
const 조정이름 = (n) => String(n || '') === '업자단가' ? '업체조정가' : String(n || '');
/* 깎아 주는 조정(업체조정가·할인)은 크게 (2026-11-02 사장님: 선심 쓰는 건데 잘 보여야 고마운 줄 안다).
   더하는 조정(거주중 +10%)은 보통 줄 그대로 */
function 할인줄(이름, 작은글, 금액) {
  return '<div class="v-gift"><span class="v-gift-n">🎁 ' + esc(이름) + (작은글 ? '<small>' + esc(작은글) + '</small>' : '') +
    '</span><span class="v-gift-v">-' + won(Math.abs(금액)) + '</span></div>';
}
const 부호 = (n) => (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR');

// 다른 견적서 주소. 품목설명(d=1)·인건비(w=1) 표시는 그대로 넘긴다
// '12/9 19:48' (발행일시 ISO → 폰 시각)
function 짧은때(iso) {
  const t = new Date(iso || '');
  if (!iso || isNaN(t)) return '';
  return (t.getMonth() + 1) + '/' + t.getDate() + ' ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
}
function 견적주소(code) {
  const p = new URLSearchParams(location.search);
  p.delete('id');
  const q = p.toString();
  return '/q/' + encodeURIComponent(code) + (q ? '?' + q : '');
}

/* 견적 메모 '나만' (2026-12-11): 거래처관리 견적서 창에서 🔒 나만 으로 적은 메모는 공개 조회(pro-quote)에서 빠진다.
   사장님 폰(이 주소에 사장님 열쇠가 등록된 기기)에서만 열쇠 전용 pro-quote-memo 로 받아 '내 메모' 로 보여 준다 */
let 내메모 = '';
async function 내메모받기() {
  if (!DATA || !DATA.메모_나만 || 일분) return;
  let key = '';
  try { key = localStorage.getItem('ownerKey') || ''; } catch (e) { /* 없음 */ }
  if (!key) return;
  try {
    const res = await fetch(VIEW.memoUrl, { method: 'POST', cache: 'no-store',
      headers: { 'content-type': 'application/json', 'x-owner-key': key },
      body: JSON.stringify({ code: DATA.견적코드 || 코드 }) });
    const j = await res.json().catch(() => null);
    if (res.ok && j && j.메모 && j.나만 !== false) { 내메모 = String(j.메모); render(); }
  } catch (e) { /* 못 받으면 안 보여 줄 뿐 */ }
}

async function load() {
  if (!코드) {
    status('견적서 주소가 올바르지 않습니다.', true);
    return;
  }
  try {
    if (!(await 받기())) {
      // 빈 화면이나 JS 에러를 그대로 두면 받은 사람이 사장님한테 전화한다
      status('견적서를 찾을 수 없습니다. 링크를 다시 확인해 주세요.', true);
      return;
    }
    await 가견적받기();
    render();
    status('');
    $v('#vDoc').hidden = false;
    내메모받기();
  } catch (e) {
    status('견적서를 불러오지 못했습니다. 통신 상태를 확인해 주세요.', true);
  }
}

/* 0.05 -> '+5%'. 소수점 한 자리까지만 보여준다. */
function 퍼센트(v) {
  return (v > 0 ? '+' : '') + Math.round(v * 1000) / 10 + '%';
}

/* 링크에 보여줄 짧은 주소. 실제 이동은 원본 주소로 한다. */
function 짧게(url) {
  return String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function 날짜(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0')
    + '.' + String(d.getDate()).padStart(2, '0');
}

function render() {
  const d = DATA;
  const H = [];
  // 🏢 상가 견적 (2026-12-15, shop_quote.js): 품목 이름·단가를 사장님이 직접 넣은 견적. 집 전용 안내(사는 집·추가 견적 받기·빈 집 기준)는 뺀다
  상가 = (d.라인들 || []).length > 0 && d.라인들.every((l) => l.상가);

  // 한 줄이라도 인건비 몫이 저장돼 있어야 나눠 보여준다. 없으면(예전 견적서) 조용히 합산 견적서로
  나눔 = (d.라인들 || []).some(나뉨);

  // 머리말은 명함처럼 한 장의 카드로 묶는다. 업체명/연락처/블로그/1분견적 주소를
  // 한 덩어리로 보여주고, 그 아래 구분선 뒤에 이 견적서 자체의 정보를 둔다.
  const 연락 = [];
  if (d.연락처) {
    연락.push('<a href="tel:' + esc(d.연락처.replace(/[^0-9+]/g, '')) + '">' +
      '<span class="v-ico">전화</span><span>' + esc(d.연락처) + '</span></a>');
  }
  // 주소는 https:// 를 떼고 보여준다. 폰 화면이 좁아 줄이 넘어가면 카드가 흐트러진다.
  if (d.블로그주소) {
    연락.push('<a href="' + esc(d.블로그주소) + '" target="_blank" rel="noopener">' +
      '<span class="v-ico">블로그</span><span>' + esc(짧게(d.블로그주소)) + '</span></a>');
  }
  if (d.홍보주소) {
    연락.push('<a href="' + esc(d.홍보주소) + '" target="_blank" rel="noopener">' +
      '<span class="v-ico">1분견적</span><span>' + esc(짧게(d.홍보주소)) + '</span></a>');
  }

  // 이 견적서를 대신하는 견적이 나왔으면 맨 위에 알린다 - 옛 금액을 믿지 않게.
  //  가견적 → 실제견적: 현장을 보고 고친 견적 (2026-10-21)
  //  그 밖: 업체 요청이 바뀌었거나 계산을 고쳐 다시 낸 견적 (2026-12-13, 발행 때 앞견적코드를 남긴다)
  if (d.다음견적코드) {
    const 실제로 = d.견적종류 !== '실제견적' && (d.다음견적종류 === undefined || d.다음견적종류 === '실제견적');
    const 때 = 짧은때(d.다음견적일시);
    H.push('<div class="v-next"><div>' + (실제로
      ? '<b>현장 확인 후 실제견적으로 바뀌었어요</b><small>이 견적서 금액은 더 이상 유효하지 않습니다</small></div>' +
        '<a href="' + esc(견적주소(d.다음견적코드)) + '">실제견적 보기 ›</a></div>'
      : '<b>고친 견적이 있어요' + (때 ? ' <span class="v-next-t">(' + esc(때) + ')</span>' : '') + '</b>' +
        '<small>이 견적서는 예전 것이에요. 금액은 새 견적서로 봐 주세요</small></div>' +
        '<a href="' + esc(견적주소(d.다음견적코드)) + '">새 견적 보기 ›</a></div>'));
  }
  const 실제 = d.견적종류 === '실제견적';
  H.push('<div class="v-head' + (d.다음견적코드 ? ' stale' : '') + '">' +
    '<div class="v-shop">' + esc(d.업체명) + '</div>' +
    (연락.length ? '<div class="v-contact">' + 연락.join('') + '</div>' : '') +
    '<div class="v-headfoot">' +
      (실제 ? '<span class="v-kind">실제 견적서</span>' : '') +
      (d.현장명 ? 현장명그리기(d.현장명) : '') +
      '<div class="v-meta">인테리어필름 시공 견적서' + (상가 ? ' (상가)' : '') + ' · ' + 날짜(d.발행일시) +
        // ✨ 최신 (2026-12-13): 고쳐서 다시 낸 견적(앞견적코드·비교견적코드가 있음) 중 아직 다음 견적이 없는 것.
        // 더 새 견적이 나오면 이 표시는 빠지고 맨 위에 '고친 견적이 있어요' 가 뜬다
        (!d.다음견적코드 && (d.앞견적코드 || d.비교견적코드) ? '<span class="v-new">최신</span>' : '') +
        (d.평형 ? ' · ' + esc(d.평형) : '') + '</div>' +
      (실제 && d.비교견적코드 ? '<a class="v-from" href="' + esc(견적주소(d.비교견적코드)) + '">📋 ' +
        (BASE ? 날짜(BASE.발행일시).slice(5).replace('.', '/') + ' ' : '') + '가견적(/q/' + esc(d.비교견적코드) +
        ')을 현장 확인 후 고친 견적입니다</a>' : '') +
    '</div>' +
    '</div>');

  // 가견적과 달라진 품목 표 (실제견적서, 2026-10-21 시안 C)
  비교 = BASE ? QuoteDiff.비교(BASE.라인들, d.라인들, (l) => 줄금액(l, '무광')) : null;
  if (비교) {
    const 바뀐 = 비교.바뀐;
    const 가총 = 견적총액(BASE), 실총 = 견적총액(d);
    const 줄 = (r) => '<tr><td class="n">' + esc(r.이름) + '<small>' + esc(r.이유.join(' · ')) + '</small></td>' +
      '<td class="r">' + (r.종류 !== '신규' ? '<s>' + won(r.전).replace('원', '') + '</s>' : '') + won(r.후).replace('원', '') + '</td>' +
      '<td class="r ' + (r.차이 > 0 ? 'up' : 'down') + '">' + 부호(r.차이) + '</td></tr>';
    H.push('<div class="v-cmp"><h3>' + (바뀐.length ? '가견적과 달라진 품목 ' + 바뀐.length + '개' : '가견적과 달라진 품목이 없습니다') +
      '<small>현장 확인 후 바뀐 내용입니다' + (두필름 ? ' · 무광 민자 금액 기준' : '') + '</small></h3>' +
      '<table>' + 바뀐.map(줄).join('') +
      '<tr class="tot"><td>합계</td><td class="r"><s>' + won(가총).replace('원', '') + '</s>' + won(실총).replace('원', '') + '</td>' +
      '<td class="r ' + (실총 - 가총 > 0 ? 'up' : 'down') + '">' + 부호(실총 - 가총) + '</td></tr></table></div>');
  }

  if (두필름) H.push('<section class="fp" id="vFilm"></section>');   // renderSum 이 채운다

  // [＋ 추가 견적 받기] 상담 카드 (추가화면그리기 가 채운다). 실제견적으로 바뀐 옛 견적서에는 안 띄운다
  // 1분견적은 방문견적 기록이 없어 추가 견적·문의를 이 화면에서 받지 않는다 (1분견적 카드에서 한다)
  // 사장님만 보는 메모는 [＋ 추가 견적 받기] 위에 (12/11 사장님)
  if (!d.메모 && d.메모_나만 && 내메모) {
    H.push('<div class="v-memo v-memo-me"><b>🔒 내 메모 · 사장님만 보임</b>' + esc(내메모) + '</div>');
  }
  if (!d.다음견적코드 && !일분 && !상가) H.push('<div id="vAddon"></div>');

  // 📐 도면 견적으로 낸 견적이면 번호를 찍은 도면을 맨 위에 (2026-11-30). 품목 줄의 번호와 같다
  const 도면 = (d.사진들 || []).find((p) => p.url && (p.파일명 === '__도면.jpg' || p.파일명 === '__도면_색.jpg'));
  /* 🎨 도면 번호 색 = 구역 색 (12/9 사장님). 방문견적 도면 견적(plan_quote_view.js 구역색표)과 같은 규칙:
     핀 번호 순으로 처음 나온 구역부터 차례로 색, '방1드레스룸' 은 '방1' 색.
     그 전에 발행한 견적서('__도면.jpg')는 도면 그림에 파랑으로 구워져 있어 파랑 그대로 둔다 */
  const 핀색 = {};
  if (도면 && 도면.파일명 === '__도면_색.jpg') {
    const 판 = ['#2563eb', '#059669', '#7c3aed', '#dc2626', '#0891b2', '#db2777', '#4d7c0f', '#92400e', '#4338ca', '#475569'];
    const 묶음 = (z) => { const m = /^(방\s*\d+|안방|거실|주방|현관|베란다|발코니|화장실|욕실|복도|드레스룸|다용도실)/.exec(String(z || '').trim()); return m ? m[1].replace(/\s+/g, '') : String(z || ''); };
    const 쌍 = [];
    (d.라인들 || []).forEach((l) => (l.도면핀 || []).forEach((n) => 쌍.push([Number(n), 묶음(l.구역)])));
    const 표 = {}; let k = 0;
    쌍.sort((a, b) => a[0] - b[0]).forEach(([n, z]) => { if (z && !(z in 표)) 표[z] = 판[k++ % 판.length]; 핀색[n] = 표[z]; });
  }
  if (도면) {
    H.push('<div class="v-plan"><h3>📐 도면 <small>번호 = 아래 품목 번호</small></h3>' +
      '<a href="' + esc(도면.url) + '" target="_blank" rel="noopener"><img src="' + esc(도면.url) + '" alt="시공 위치 도면"></a>' +
      '<p>눌러서 크게 보기</p></div>');
  }

  // 구역별로 묶어서 표로 그린다. 고정폭 정렬을 쓰지 않으므로 폰마다 안 깨진다.
  let 현재구역 = null;
  d.라인들.forEach((l, i) => {
    if (l.구역 !== 현재구역) {
      if (현재구역 !== null) H.push('</div>');
      H.push('<div class="v-zone' + (l.고객추가 ? ' added' : '') + '"><h3>' + esc(l.구역) + '</h3>');
      if (l.고객추가) {
        H.push('<div class="v-addnote">⚠️ <span>고객님이 직접 추가한 품목입니다. ' +
          '실제 품목 상태에 따라 견적이 달라질 수 있습니다.</span></div>');
      }
      현재구역 = l.구역;
    }
    // 체크박스는 업자용·소비자용 모두 나온다. 업자도 견적을 낼 때
    // 품목을 빼고 넣어가며 금액을 맞춰봐야 하기 때문이다.
    // (품목설명 표시 여부와는 별개다 - 예전에는 둘이 묶여 있었다)
    // 품목 하나 = 카드 하나 (줄 + 종류 탭 + 설명 + 사진). 품목끼리 확실히 갈라 보이게 (2026-10-20 시안 A)
    H.push('<div class="v-item' + (l.고객추가 ? ' added' : '') + '" data-i="' + i + '">');
    H.push('<div class="v-line" data-i="' + i + '">' +
      '<input type="checkbox" class="v-chk" checked data-i="' + i + '">' +
      '<span class="v-nm">' + (도면 && (l.도면핀 || []).length ? '<span class="v-pins">' + l.도면핀.map((n) => '<i' + (핀색[Number(n)] ? ' style="background:' + 핀색[Number(n)] + '"' : '') + '>' + esc(n) + '</i>').join('') + '</span>' : '') +
        esc(줄이름(l)) + (l.고객추가 ? '<span class="v-addbadge">추가</span>' : '') +
        (비교 && 비교.키별[QuoteDiff.키(l)] ? '<span class="v-chgtag' + (비교.키별[QuoteDiff.키(l)].종류 === '신규' ? ' new' : '') + '">' +
          비교.키별[QuoteDiff.키(l)].종류 + '</span>' : '') + '</span>' +
      '<span class="v-qty">' + esc(l.수량) + esc(l.단위) + '</span>' +
      '<span class="v-amt">' + 금액칸(l) + '</span>' +
      '</div>');
    if (나눔 && 나뉨(l)) H.push('<div class="v-split" data-i="' + i + '">' + 쪼갬글(l) + '</div>');
    if (두필름) { const 글 = 다른필름글(i); H.push('<div class="v-was" data-i="' + i + '"' + (글 ? '' : ' hidden') + '>' + 글 + '</div>'); }
    // 🏢 상가 품목 설명 (사장님이 직접 쓴 글, 12/15) - 늘 보인다
    if (l.상가 && l.설명) H.push('<div class="v-sgdesc">' + esc(l.설명) + '</div>');
    // 종류를 고를 수 있는 줄(샤시 단창/2중창/시스템). 탭을 누르면 금액·설명·합계가 바로 바뀐다
    if (l.부품칸) {
      H.push('<div class="v-parts" data-i="' + i + '">' +
        ['문짝', '문틀'].map((p, pi) => '<label class="v-part"><input type="checkbox" class="v-partc"' + (부품켬(i, p) ? ' checked' : '') + ' data-i="' + i +
          '" data-p="' + p + '"><span>' + p + '</span><small>' + won(줄금액(모양곱(Object.assign({}, l, l.종류들[pi + 1]), i))) +
          '</small></label>').join('') +
        '</div>');
    } else if (Array.isArray(l.종류들) && l.종류들.length > 1) {
      H.push('<div class="v-seg" data-i="' + i + '">' +
        l.종류들.map((k, ki) => '<button type="button" class="v-segb' + (ki === (l.종류 || 0) ? ' on' : '') +
          '" data-i="' + i + '" data-k="' + ki + '">' + esc(탭이름(k.품목명)) +
          '<small>' + won(줄금액(모양곱(Object.assign({}, l, k), i))) + '</small></button>').join('') +
        '</div>');
    }
    // 🚪 문 모양 탭 (민자/판넬문/세로홈). 누르면 이 화면에서 그 모양 금액으로 바뀐다
    if (모양탭있음(l) && !모양그림탭(l)) {
      // 샤시 모양은 종류(단창·2중창·시스템)와 얽혀 있어 고른 모양과 기준만
      const 탭모양 = l.모양들.length > 4 ? l.모양들.filter((m, k) => m.이름 === l.모양 || k === 0) : l.모양들;
      if (탭모양.length > 1) H.push('<div class="v-seg v-shapes" role="group" aria-label="모양 고르기" data-i="' + i + '">' + 탭모양.map((m) => 모양단추(i, m)).join('') + '</div>');
    }
    if (!옆면칸있음(l) && !모양3D인가(l)) H.push(고르기버튼칸(i));   // 3D 가 있는 줄은 그림 바로 밑에 (12/23 사장님)
    // 카드 안 순서 (12/23 사장님): 모양 고르기 → 3D → 견적기준 → 품목설명 → 사진
    if (옆면칸있음(l)) H.push(옆면칸(i));
    else if (그림만장(l)) H.push('<div class="v-shapewhy wide only"><div class="v-3d"><button type="button" class="v-shapepic" data-3d="' + i + '" aria-label="3D로 돌려 보기">' + '<span>3D 그림을 불러오고 있어요…</span>' + '</button></div></div>');
    // 이 품목을 짚어주는 사진. 네모를 쳤으면 이미 사진에 박혀 있다.
    // 파일명이 체크_ID.jpg 라서 라인과 이어진다. 같은 품목 사진이 여럿이면
    // 체크_ID__2.jpg, __3.jpg 로 온다 - 전부 보여준다.
    const 품목사진 = (id) => (d.사진들 || []).filter((p) =>
      p.url && (p.파일명 === id + '.jpg' || String(p.파일명 || '').indexOf(id + '__') === 0));
    const 사진들 = 품목사진(l.체크_ID);
    // 🚪 문 모양 근거 (2026-12-13): 근거 글 + (자기 사진이 없으면) 같은 모양 문 사진 + [모양이 달라요 · 사진 보내기]
    if (l.모양) {
      const 근거줄 = !사진들.length && l.근거사진 ? d.라인들.find((x) => x.체크_ID === l.근거사진) : null;
      const 근거사진들 = 근거줄 ? 품목사진(근거줄.체크_ID).slice(0, 1) : [];
      const 그림 = 모양그림(i);
      H.push('<div class="v-shapewhy' + (그림 ? 모양3D인가(l) ? ' wide' : ' pic' : '') + '" data-i="' + i + '">' + (!그림 ? '' : 모양3D인가(l) ? '<div class="v-3d"><button type="button" class="v-shapepic" data-3d="' + i + '" aria-label="3D로 돌려 보기">' + 그림 + '</button>' + (고르기버튼칸(i) || (샤시그림줄(l) ? 샤시빈버튼(i) : '')) + '</div>' : '<div class="v-shapepic">' + 그림 + '</div>') +
        '<div><b>견적기준</b><span>' + esc(모양근거(i)) + '</span>' +
        (근거사진들.length ? '<small>' + '같은 모양 사진 · ' + esc(줄이름(근거줄)) + '</small>' : '') + '</div></div>');
      // 🚪 판넬문: MDF 로 막고 시공하는 모습 (12/13 사장님 - 금액은 같고 마감이 깔끔). 고른 줄은 펼쳐서, 아니면 접어서
      if (QuoteShapes.MDF가능('문', QuoteShapes.지금이름('문', l.모양)) && (l.모양분류 || '문') === '문') {
        H.push(l.MDF
          ? '<div class="v-mdf" data-i="' + i + '"><b>이렇게 작업해요</b>' + MDF단계(l.모양) + '</div>'
          : '<details class="v-mdf" data-i="' + i + '"><summary>MDF로 막고 시공하면? (같은 금액)</summary>' + MDF단계(l.모양) + '<p>' + esc(QuoteShapes.MDF글) + '</p></details>');
      }
      근거사진들.forEach((사진) => {
        H.push('<div class="v-shot v-shot-ref"><img src="' + esc(사진.url) +
          '" alt="' + esc(l.모양) + ' ' + esc(QuoteShapes.분류글(l.모양분류)) + ' 근거 사진" loading="lazy"></div>');
      });
    }
    if (설명포함 && (l.품목설명 || l.종류들)) {
      const 글 = 설명글(l, i);
      H.push('<div class="v-desc" data-i="' + i + '"' + (글.trim() ? '' : ' hidden') + '>' + esc(글) + '</div>');
    }
    사진들.forEach((사진) => {
      H.push('<div class="v-shot"><img src="' + esc(사진.url) +
        '" alt="' + esc(l.품목명) + ' 위치" loading="lazy"></div>');
    });
    // ✅/❌ 시공 범위 (2026-12-15): 하는 것 / 안 하는 것 두 칸 + 유리 테두리 실리콘
    if (l.시공범위) H.push(범위칸(l.시공범위));
    if (l.모양 && d.연락처 && !일분) {
      const 글 = '[견적서 ' + (d.견적코드 || 코드) + '] ' + l.구역 + ' ' + 줄이름(l) + ' 모양이 달라요. 사진 보냅니다.';
      H.push('<a class="v-shapeask" href="sms:' + esc(String(d.연락처).replace(/[^0-9+]/g, '')) + '?&body=' + encodeURIComponent(글) +
        '">모양이 달라요 · 사진 보내기</a>');
    }
    // 고객이 추가한 품목은 고객이 직접 뺄 수 있다
    if (l.고객추가) {
      H.push('<button type="button" class="v-adddel" data-id="' + esc(l.체크_ID) + '" data-nm="' + esc(l.품목명) + '">이 추가 품목 빼기</button>');
    }
    H.push('</div>');   // .v-item
  });
  if (현재구역 !== null) H.push('</div>');

  // 가견적에는 있었는데 실제견적에서 빠진 품목
  const 빠진 = 비교 ? 비교.바뀐.filter((r) => r.종류 === '빠짐') : [];
  if (빠진.length) {
    H.push('<div class="v-zone v-gone"><h3>가견적에서 빠진 품목</h3>' + 빠진.map((r) =>
      '<div class="v-item"><div class="v-line"><span class="v-nm"><s>' + esc((r.구역 ? r.구역 + ' ' : '') + r.이름) +
      (r.수량 ? ' ' + esc(r.수량) : '') + '</s></span><span class="v-amt"><s>' + won(r.전) + '</s> <b class="down">' + 부호(r.차이) +
      '</b></span></div></div>').join('') + '</div>');
  }

  H.push('<div class="v-sum" id="vSum"></div>');

  // 추가금액 안내 (사장님 2026-10-30, 시안 B): 모든 견적서 합계 바로 아래에 크게.
  // 메모의 '확인 필요: 사는 집인지·필름' 은 작아서 안 읽힌다 → 금액을 보는 자리에 둔다.
  if (!상가) H.push('<div class="v-extra"><div class="v-extra-band">아래 두 가지에 해당하면 추가금액 발생</div>' +
    '<div class="v-extra-grid">' +
    '<div class="v-extra-box"><b>사는 집</b><span>거주 중 시공</span></div>' +
    '<div class="v-extra-box"><b>한솔 · 매트필름</b><span>고급 필름 선택</span></div>' +
    '</div></div>');

  // ⚠️ 이 견적에 포함 안 된 것 + 확인 체크 (2026-12-15 사장님: 어정쩡하면 꼭 다툼이 나서 손해를 본다)
  const 안함들 = window.QuoteScope ? QuoteScope.안하는것모음(d.라인들) : [];
  if (안함들.length) H.push(안함상자(안함들, d));

  // 메모는 ?d=1 여부와 무관하게 항상 보여준다. '안방-앞방 연결문 포함' 같은
  // 내용은 업자도 알아야 하므로 설명 토글로 감추면 안 된다.
  if (d.메모) {
    H.push('<div class="v-memo"><b>메모</b>' + esc(d.메모) + '</div>');
  }

  // 소비자 전달사항도 ?d=1 여부와 무관하게 항상 보여준다.
  // 업자에게 보내는 견적서(품목설명 끔)에서야말로 꼭 보여야 하는 내용이다 —
  // 업자가 이걸 읽고 자기 고객에게 옮겨 적어야 나중에 시공범위 분쟁이 안 난다.
  if (d.소비자_전달사항) {
    H.push('<div class="v-relay"><b>소비자 전달사항</b>' + esc(d.소비자_전달사항) + '</div>');
  }

  // 이 견적서에만 쓰는 안내문구를 적어 보냈으면 그것만 보여준다.
  // 품목 공통설명과 가맹점 공통 안내문구를 둘 다 대신한다.
  if (d.안내문구_수정) {
    H.push('<div class="v-note"><b>시공 안내</b>' + esc(d.안내문구_수정) + '</div>');
  } else {
    if (설명포함) {
      // 공통설명은 품목마다 반복하면 도배되므로 맨 아래 한 번만 모은다
      const 공통 = [...new Set(d.라인들.map((l) => l.공통설명).filter(Boolean))];
      if (공통.length) {
        H.push('<div class="v-note"><b>시공 안내</b>' + esc(공통.join('\n')) + '</div>');
      }
    }
    if (d.안내문구) {
      H.push('<div class="v-note">' + esc(d.안내문구.replace(/<[^>]*>/g, '').trim()) + '</div>');
    }
  }

  // 견적서 맨 끝에 명함. 이미지는 2160px 원본을 1080px JPEG(42KB)로 줄여 넣었다 -
  // 원본 2.8MB 를 그대로 쓰면 현장에서 데이터로 열 때 한참 걸린다.
  H.push('<div class="v-card">' +
    '<img src="/quote_card.jpg" alt="' + esc(d.업체명) + ' 명함" loading="lazy" ' +
    'width="1080" height="600"></div>');

  $v('#vDoc').innerHTML = H.join('');
  확인칸연결();
  renderSum();
  추가화면그리기();
  document.querySelectorAll('.v-adddel').forEach((b) => b.addEventListener('click', () => 추가빼기(b.dataset.id, b.dataset.nm)));

  // 체크박스를 그리는 곳과 이벤트를 다는 곳이 따로 있다. 한쪽만 풀면
  // 네모는 보이는데 눌러도 금액이 안 바뀐다.
  옆면연결();
  document.querySelectorAll('.v-segb').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = +btn.dataset.i;
      const k = +btn.dataset.k;
      if (k === (DATA.라인들[i].종류 || 0)) delete 종류선택[i]; else 종류선택[i] = k;
      document.querySelectorAll('.v-segb[data-i="' + i + '"]').forEach((b) => b.classList.toggle('on', b === btn));
      const 원 = DATA.라인들[i];
      if (샤시그림줄(원)) {   // 단창 → 2중창이면 그림과 [샤시 모양 바꾸기] 도 그 종류로
        const 칸 = document.querySelector('.v-shapewhy[data-i="' + i + '"] .v-3d .v-pick');
        if (칸) 칸.hidden = !모양탭있음(원);
        모양3D찍기(i);
      }
      줄다시그리기(i);
      renderSum();
    });
  });
  document.querySelectorAll('.v-shapeb').forEach((btn) => btn.addEventListener('click', () => 모양고름(+btn.dataset.i, btn.dataset.m)));
  // 문짝·문틀 체크: 둘 다 = 세트, 하나만 = 그 부품만, 둘 다 뺌 = 그 줄을 뺀 것과 같다
  document.querySelectorAll('.v-partc').forEach((cb) => {
    cb.addEventListener('change', () => {
      const i = +cb.dataset.i;
      const 짝 = document.querySelector('.v-partc[data-i="' + i + '"][data-p="문짝"]').checked;
      const 틀 = document.querySelector('.v-partc[data-i="' + i + '"][data-p="문틀"]').checked;
      // 발행한 기본(세트·문짝만·문틀만)과 같으면 '바꾼 것' 이 아니다
      const k = 짝 && 틀 ? 0 : 짝 ? 1 : 틀 ? 2 : null;
      if (k === null || k === (DATA.라인들[i].종류 || 0)) delete 종류선택[i]; else 종류선택[i] = k;
      const 켬 = 짝 || 틀;
      if (켬) 해제.delete(i); else 해제.add(i);
      const 큰칸 = document.querySelector('.v-chk[data-i="' + i + '"]');
      if (큰칸) 큰칸.checked = 켬;
      document.querySelector('.v-item[data-i="' + i + '"]').classList.toggle('off', !켬);
      줄다시그리기(i);
      renderSum();
    });
  });
  document.querySelectorAll('.v-chk').forEach((cb) => {
    cb.addEventListener('change', () => {
      const i = +cb.dataset.i;
      if (cb.checked) 해제.delete(i); else 해제.add(i);
      document.querySelector('.v-item[data-i="' + i + '"]').classList.toggle('off', !cb.checked);
      // 문짝·문틀을 둘 다 뺀 줄을 다시 켜면 발행한 기본(보통 세트, 문짝만 요청이면 문짝만)으로 돌아간다
      const 부품칸들 = document.querySelectorAll('.v-partc[data-i="' + i + '"]');
      if (cb.checked && 부품칸들.length && ![...부품칸들].some((c) => c.checked)) {
        delete 종류선택[i];
        부품칸들.forEach((c) => { c.checked = 부품켬(i, c.dataset.p); });
        줄다시그리기(i);
      }
      renderSum();
    });
  });
}

/* 조정 후 총액은 남은 표시금액의 합이다.
   QuoteCalc 로 다시 계산하지 않는다 — 스냅샷 금액을 그대로 써야
   발행 시점 금액과 어긋나지 않는다. */
function 현재총액() {
  return DATA.라인들.reduce((s, l, i) => 해제.has(i) ? s : s + 줄금액(실제줄(i)), 0);
}

/* 합계 절삭 (2026-10-20, quote_calc.js 의 절삭과 같은 규칙): 만원 아래를 버린다.
   그 전에 발행한 견적서는 저장된 총액이 품목 합과 같다 - 그런 견적서는 절삭하지 않는다
   (이미 보낸 견적서 금액이 바뀌면 안 된다). 절삭해서 발행한 견적서는 저장된 총액이
   만원 단위이고 품목 합보다 만원 미만으로 작다. 발행 때 절삭단위를 같이 보내지만
   서버가 안 남길 수도 있어서 금액으로도 알아본다. */
function 절삭견적() {
  if (Number(DATA.절삭단위) > 0) return true;
  const 전체0 = DATA.라인들.reduce((s, l) => s + l.표시금액, 0);
  const 전체 = 전체0 + 조정합(DATA, 전체0);
  const 총 = Number(DATA.총액);
  return 총 % 10000 === 0 && 전체 - 총 > 0 && 전체 - 총 < 10000;
}
function 절삭(n) {
  return n >= 0 ? Math.floor(n / 10000) * 10000 : -Math.floor(-n / 10000) * 10000;
}
// 화면에 보일 합계 (절삭 반영)
function 표시총액() {
  const n0 = 현재총액();
  const n = n0 + 조정합(DATA, n0);
  return 절삭견적() ? 절삭(n) : n;
}

function renderSum() {
  const d = DATA;
  const 품목합 = 현재총액();
  const 총 = 표시총액();
  const 조정됨 = 해제.size > 0 || 바꾼수세기() > 0 || 몫바뀜() || 필름고름;
  const R = [];

  if (나눔) R.push(구성칸());

  // 총액에서 조정하는 견적서: 소계(남은 품목 합) → 조정 줄들 → (절삭) → 합계. 늘 보여준다 - 품목 금액에
  // 조정이 안 들어 있어서 이 줄이 없으면 품목을 더한 값과 합계가 안 맞는다.
  // 고객이 품목을 빼면 % 조정은 남은 소계로 다시 계산하고, 직접입력 금액은 그대로 둔다.
  const 총조정 = 총액조정(d);
  const 조정후 = 품목합 + 조정합(d, 품목합);
  if (총조정) {
    const 퍼 = (v) => (v > 0 ? '+' : '') + Math.round(v * 1000) / 10 + '%';
    R.push('<div class="v-row"><span>' + (인건비만() ? '인건비 소계' : 한쪽만() ? '자재비 소계' : '소계') + '</span><span>' + won(품목합) + '</span></div>');
    조정줄들(d, 품목합).filter((a) => a.조정금액).forEach((a) => {
      const 퍼글 = typeof a.금액 === 'number' ? '' : 퍼(a.비율);
      if (a.조정금액 < 0) { R.push(할인줄(조정이름(a.항목명), 퍼글 ? 퍼글 + ' 할인' : '', a.조정금액)); return; }
      R.push('<div class="v-row"><span>조정 <span class="v-why">(' + esc(조정이름(a.항목명)) +
        (퍼글 ? ' ' + 퍼글 : '') + ')</span></span><span>+' + won(a.조정금액) + '</span></div>');
    });
  }

  // 한쪽 몫만 볼 때는 소계·조정 줄을 안 쓴다. 그 소계는 두 몫이 다 든
  // 금액이라 합계와 안 맞아서, 받는 쪽이 계산기를 두드리면 어긋난다.
  if (!총조정 && !한쪽만() && d.조정내역_표시 && d.조정_합계율 !== 0 && !조정됨) {
    R.push('<div class="v-row"><span>소계</span><span>' + won(d.소계) + '</span></div>');

    // 조정 이유를 항목명까지 같이 보여준다. '조정 +5%' 만 있으면 받는 쪽이
    // 왜 붙었는지 몰라서 전화가 온다. 항목명은 발행할 때 조정_내역에 같이 저장된다.
    // 비율 0인 항목은 뺀다 - 금액에 영향이 없는데 줄만 늘어난다.
    const 내역 = (d.조정_내역 || []).filter((a) => a && a.항목명 && a.비율);
    if (내역.length) {
      내역.forEach((a) => {
        // 금액으로 적은 조정은 금액으로 (-150,000원), 나머지는 % 로
        const 값 = typeof a.금액 === 'number' ? (a.금액 > 0 ? '+' : '-') + won(Math.abs(a.금액)) : 퍼센트(a.비율);
        R.push('<div class="v-row"><span>조정 <span class="v-why">(' +
          esc(조정이름(a.항목명)) + ')</span></span><span>' + 값 + '</span></div>');
      });
    } else {
      // 항목명 없이 발행된 예전 견적서. 합계율만 보여준다.
      R.push('<div class="v-row"><span>조정</span><span>' +
        퍼센트(d.조정_합계율) + '</span></div>');
    }
  }
  // 품목을 더한 값과 합계가 왜 다른지 보이게 버린 금액을 적는다
  if (조정후 !== 총) {
    R.push('<div class="v-row"><span>만원 미만 절삭</span><span>-' + won(조정후 - 총) + '</span></div>');
  }
  // 실제견적서: 가견적 합계 / 실제견적 합계 / 차이
  const 비교줄 = BASE && !엠보중();   // 가견적은 무광 금액이라 엠보를 고른 동안에는 견주지 않는다
  if (비교줄) R.push('<div class="v-row cmp"><span>가견적 합계</span><span>' + won(견적총액(BASE)) + '</span></div>');
  R.push('<div class="v-row total"><span>' + (BASE ? '실제견적 합계' : 합계이름()) +
    '</span><span>' + won(총) +
    (d.부가세_별도표기 ? ' <small>부가세 별도</small>' : '') + '</span></div>');
  if (!상가) R.push('<div class="v-basis">빈 집 · ' + (두필름 ? TwoFilm.필름[필름].이름 + ' 필름' : 일분 && d.라인들.some((l) => / · 엠보$/.test(l.품목명)) ? '엠보 솔리드 필름' : '기본 솔리드필름') + ' 기준</div>');
  if (비교줄) {
    const 차 = 총 - 견적총액(BASE);
    R.push('<div class="v-row cmp diff"><span>차이</span><span class="' + (차 > 0 ? 'up' : 'down') + '">' + 부호(차) + '원</span></div>');
  }
  if (인건비만()) {
    R.push('<div class="v-wagenote">자재는 시공주가 지급하는 조건입니다. ' +
      '자재비가 빠진 인건비만의 금액입니다.</div>');
  } else if (한쪽만()) {
    R.push('<div class="v-wagenote">시공은 따로 하는 조건입니다. 인건비가 빠진 자재비만의 금액입니다.</div>');
  }

  $v('#vSum').innerHTML = R.join('');
  필름칸그리기();
  document.querySelectorAll('.v-mixc').forEach((cb) => cb.addEventListener('change', () => 몫바꾸기(cb)));
  renderBar(총, 조정됨);
  renderInquiry(조정됨);
}

// 엠보·무광 고르기 칸. 합계가 바뀔 때마다(품목 빼기·종류 바꾸기) 두 금액도 같이 바뀐다
function 필름칸그리기() {
  const box = $v('#vFilm');
  if (!box) return;
  const 누른 = box.contains(document.activeElement) ? document.activeElement.dataset.f : '';
  box.innerHTML = TwoFilm.칸(필름, { 엠보: 필름총액('엠보'), 무광: 필름총액('무광') });
  box.querySelectorAll('.fp-b').forEach((b) => b.addEventListener('click', () => {
    필름 = b.dataset.f; 필름고름 = true;
    금액다시쓰기();
    renderSum();
    추가화면그리기();
  }));
  if (누른) box.querySelector('.fp-b[data-f="' + 누른 + '"]').focus({ preventScroll: true });
}

/* 합계 칸 위의 '💰 금액 구성' - 남은 품목(뺀 것 빼고, 바꾼 종류로)의 자재비·인건비 합.
   나눌 수 없는 줄은 따로 한 줄로 적는다 (어느 쪽을 골라도 전액이 들어간다) */
function 구성칸() {
  let 자재 = 0, 인건 = 0, 섞임 = 0, 섞임수 = 0;
  DATA.라인들.forEach((x, i) => {
    if (해제.has(i)) return;
    const l = 실제줄(i);
    if (나뉨(l)) { 자재 += 자재몫(l); 인건 += 인건몫(l); } else { 섞임 += l.표시금액; 섞임수++; }
  });
  const 줄 = (k, 이름, 작은, 금액) => '<label class="v-mixl' + (몫[k] ? '' : ' off') + '">' +
    '<input type="checkbox" class="v-mixc" data-k="' + k + '"' + (몫[k] ? ' checked' : '') + '>' +
    '<span class="v-mixn">' + 이름 + '<small>' + 작은 + '</small></span><b>' + won(금액) + '</b></label>';
  return '<div class="v-mix"><div class="v-mixh">💰 금액 구성<small>체크한 것만 합계에 들어갑니다</small></div>' +
    줄('자재', '자재비', '필름·부자재', 자재) + 줄('인건', '인건비', '시공', 인건) +
    (섞임수 ? '<div class="v-mixl fixed"><span class="v-mixn">나뉘지 않은 품목 ' + 섞임수 + '개<small>자재비·인건비 함께 (늘 포함)</small></span><b>' + won(섞임) + '</b></div>' : '') +
    '<div class="v-mixwarn" hidden>자재비·인건비 중 하나는 들어가야 합니다</div></div>';
}

// 자재비·인건비 체크를 바꾼다. 둘 다 끄려고 하면 막는다
function 몫바꾸기(cb) {
  const k = cb.dataset.k, 다른 = k === '자재' ? '인건' : '자재';
  if (!cb.checked && !몫[다른]) {
    cb.checked = true;
    const w = $v('.v-mixwarn'); if (w) w.hidden = false;
    return;
  }
  몫[k] = cb.checked;
  금액다시쓰기();
  renderSum();
}

// 몫이 바뀌면 모든 품목의 금액·쪼갬 줄과 종류 탭·문짝문틀 칸의 작은 금액을 다시 쓴다
function 금액다시쓰기() {
  DATA.라인들.forEach((x, i) => 줄다시그리기(i));
  document.querySelectorAll('.v-segb').forEach((b) => {
    const l = DATA.라인들[+b.dataset.i];
    b.querySelector('small').textContent = won(줄금액(모양곱(Object.assign({}, l, l.종류들[+b.dataset.k]), +b.dataset.i)));
  });
  document.querySelectorAll('.v-shapeb').forEach((b) => {
    const i = +b.dataset.i;
    b.querySelector('small').textContent = won(줄금액(모양곱(종류만줄(i), i, b.dataset.m)));
  });
  document.querySelectorAll('.v-part').forEach((lab) => {
    const c = lab.querySelector('.v-partc'), l = DATA.라인들[+c.dataset.i];
    lab.querySelector('small').textContent = won(줄금액(모양곱(Object.assign({}, l, l.종류들[c.dataset.p === '문짝' ? 1 : 2]), +c.dataset.i)));
  });
}

/* 화면 아래에 붙어 다니는 합계. 합계 줄이 견적서 맨 아래에 있어서
   품목을 빼도 금액이 바뀌는 게 안 보인다 - 그래서 합계만 따로 고정한다.
   명함·안내문은 원래 자리에 그대로 둔다. 여기 붙이면 화면을 다 가린다. */
function renderBar(총, 조정됨) {
  let bar = $v('#vBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'vBar';
    document.body.appendChild(bar);
  }
  const 뺀수 = 해제.size;
  const 바꾼수 = 바꾼수세기();
  // 깎아 준 금액을 아래 고정 합계에도 (총액에서 조정하는 견적서)
  const 깎음 = 총액조정(DATA) ? 조정줄들(DATA, 현재총액()).reduce((s, a) => s + (a.조정금액 < 0 ? a.조정금액 : 0), 0) : 0;
  bar.innerHTML =
    '<span class="v-bar-label">' + 합계이름() + (두필름 ? ' <small>' + TwoFilm.필름[필름].이름 + '</small>' : '') +
      (깎음 ? '<small class="v-bar-gift">🎁 ' + won(-깎음) + ' 할인</small>' : '') +
      (뺀수 ? ' <small>' + 뺀수 + '개 뺌</small>' : '') +
      (바꾼수 ? ' <small>종류 ' + 바꾼수 + '개 바꿈</small>' : '') + '</span>' +
    '<span class="v-bar-amt">' +
      (BASE && !엠보중() ? '<small class="v-bar-base">가견적 ' + won(견적총액(BASE)) + ' · ' + 부호(총 - 견적총액(BASE)) + '원</small>' : '') +
      won(총) +
      (DATA.부가세_별도표기 ? ' <small>부가세 별도</small>' : '') + '</span>';
  bar.classList.toggle('changed', 조정됨);
}

/* 품목을 빼면 그 아래에 문의 버튼이 나타난다. 업자용·소비자용 모두 나온다.
   업자가 '이렇게 빼고 얼마' 를 물어오는 것도 정상적인 흐름이라 막지 않는다. */
function renderInquiry(조정됨) {
  let box = $v('#vAdj');
  if (!조정됨 || 일분) { if (box) box.remove(); return; }
  if (box) { const b = box.querySelector('b'); if (!box.classList.contains('done') && b) b.textContent = won(표시총액()); return; }

  box = document.createElement('div');
  box.className = 'v-adjbox';
  box.id = 'vAdj';
  box.innerHTML =
    '<p>선택하신 ' + (두필름 ? '필름과 품목으로' : '품목만으로') + ' <b>' + won(표시총액()) + '</b> 입니다.<br>' +
    '이 내용으로 문의하시면 담당자가 연락드립니다.</p>' +
    '<input type="tel" id="vPhone" placeholder="연락처 (예: 010-1234-5678)" inputmode="tel">' +
    '<button type="button" id="vSend">이 내용으로 문의하기</button>';
  $v('#vSum').after(box);

  $v('#vSend').addEventListener('click', 문의보내기);
}

async function 문의보내기() {
  const tel = ($v('#vPhone').value || '').trim();
  if (tel.replace(/[^0-9]/g, '').length < 9) {
    alert('연락처를 정확히 입력해 주세요.');
    return;
  }
  const btn = $v('#vSend');
  btn.disabled = true;
  btn.textContent = '보내는 중…';

  try {
    const res = await fetch(VIEW.inquiryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        견적코드: DATA.견적코드,
        연락처: tel,
        해제품목: [...해제].map((i) => DATA.라인들[i].구역 + ' ' + DATA.라인들[i].품목명),
        // 고객이 바꾼 종류 '거실 샤시1: 샤시(단창) → 샤시(2중창)'
        종류변경: (두필름 ? ['필름: ' + TwoFilm.필름[필름].이름 + (엠보중() ? ' (인건비 20% 낮춘 금액)' : '')] : []).concat(Object.keys(종류선택).filter((i) => !해제.has(+i)).map((i) => {
          const l = DATA.라인들[i];
          return l.구역 + ' ' + String(l.품목명).split(' (')[0] + ': ' +
            종류이름(l.품목명) + ' → ' + 종류이름(실제줄(+i).품목명);
        }).concat(Object.keys(모양선택).filter((i) => !해제.has(+i) && 지금모양(+i) === 모양선택[i]).map((i) => {
          // 🚪 '현관 방문: 모양 세로홈 → 민자'
          const l = DATA.라인들[i];
          return l.구역 + ' ' + 줄이름(l) + ': 모양 ' + l.모양 + ' → ' + 지금모양(+i);
        })).concat(Object.keys(옆면선택).filter((i) => !해제.has(+i)).flatMap((i) => {
          // 🧊 '안방 붙박이장: 왼쪽 옆면 벽에 붙음 → 평평한 옆면'
          const l = DATA.라인들[i], 전 = 원래옆면(i), 후 = 옆면선택[i];
          return QuoteSide.고를옆면(l).filter((k) => 전[k.쪽] !== 후[k.쪽]).map((k) => {
            const 글 = (v) => (k.표.find((t) => t.이름 === v) || {}).글;
            return l.구역 + ' ' + 줄이름(l) + ': ' + k.글 + ' ' + 글(전[k.쪽]) + ' → ' + 글(후[k.쪽]);
          });
        }))),
        남은품목: DATA.라인들.map((l, i) => ({ l: 실제줄(i), i: i })).filter((x) => !해제.has(x.i))
          .map(({ l }) => ({ 구역: l.구역, 품목명: l.품목명, 수량: l.수량, 단위: l.단위, 금액: 나뉨(l) ? 자재몫(l) + 인건몫(l) : l.표시금액 })),
        // 고객이 자재비·인건비 중 하나만 고른 경우 '인건비만' / '자재비만'
        금액구성: !나눔 ? '' : 몫.자재 && 몫.인건 ? '자재비+인건비' : 몫.인건 ? '인건비만' : '자재비만',
        원래_총액: DATA.총액,
        조정후_총액: 표시총액(),
      }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const box = $v('#vAdj');
    box.className = 'v-adjbox done';
    box.innerHTML = '<p><b>문의가 접수되었습니다.</b><br>담당자가 확인 후 연락드리겠습니다.</p>';
  } catch (e) {
    btn.disabled = false;
    btn.textContent = '이 내용으로 문의하기';
    alert('전송에 실패했습니다. 잠시 후 다시 시도해 주세요.');
  }
}

/* ---------- [＋ 추가 견적 받기] (2026-10-21) ----------
   상담원이 한 단계씩 묻고(품목 → 종류 → 한쪽/양쪽 → 길이) 금액을 보여준다. [견적서에 추가하기] 를 누르면
   서버가 같은 식으로 다시 계산해 견적서에 바로 넣는다(사장님 확인 없이 - 사장님 결정). 묻는 순서와 금액
   계산은 quote_addon.js. 단가는 처음 열 때 한 번 받는다. */
const 추가 = { 열림: false, 표: null, 받는중: false, 오류: '', 품목: null, 고른: {}, 직접: false, 보내는중: false, 완료: null };

function 추가처음() {
  추가.품목 = null; 추가.고른 = {}; 추가.직접 = false; 추가.완료 = null; 추가.오류 = '';
}

async function 단가받기() {
  if (추가.표 || 추가.받는중) return;
  추가.받는중 = true; 추가.오류 = '';
  추가화면그리기();
  try {
    const res = await fetch(VIEW.priceUrl);
    const j = await res.json();
    if (!res.ok || !j || !Array.isArray(j.품목정보) || !j.품목정보.length) throw new Error('단가 없음');
    추가.표 = QuoteAddon.표맵(j.품목정보);
  } catch (e) {
    추가.오류 = '단가를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.';
  }
  추가.받는중 = false;
  추가화면그리기();
}

// 고른 대로의 금액 (아직 다 안 골랐으면 양쪽·1m 로 쳐서 'm당' 으로)
function 추가금액(p, 고른) {
  const 표 = 추가.표;
  const g = Object.assign({}, 고른);
  let q = QuoteAddon.다음질문(p, g, 표);
  if (q && q.키 === '면') { g.면 = '양쪽'; q = QuoteAddon.다음질문(p, g, 표); }
  let m당 = false;
  if (q && q.키 === '길이') { g.길이 = 1; m당 = true; }
  const s = QuoteAddon.선택(p, g, 표);
  if (!s) return null;
  const l = QuoteAddon.줄만들기(표[s.표이름], s, QuoteAddon.추가율(DATA.조정_내역, DATA.조정_합계율), QuoteAddon.자재비찾기(DATA.라인들));
  return l ? { 금액: 줄금액(l), m당: m당, 줄: l } : null;
}
function 금액글(r) {
  if (!r) return '';
  return (r.m당 ? 'm당 약 ' : '약 ') + won(r.금액);
}

function 추가화면그리기() {
  const box = $v('#vAddon');
  if (!box) return;
  const 아바타 = '<img class="va-av" src="/addon_agent.jpg" alt="" width="40" height="40">';
  if (!추가.열림) {
    box.innerHTML = '<button type="button" class="va-open">' + 아바타 +
      '<span><b>＋ 추가 견적 받기</b><small>더 하고 싶은 품목을 고르면 바로 금액이 나와요</small></span></button>';
    box.querySelector('.va-open').onclick = () => { 추가.열림 = true; 추가처음(); 단가받기(); 추가화면그리기(); };
    return;
  }
  const H = [];
  const 머리 = (질문, 작은) => '<div class="va-head">' + 아바타 + '<div class="va-q">' + esc(질문) +
    '<small>' + esc(작은) + '</small></div><button type="button" class="va-x" aria-label="닫기">✕</button></div>';
  const 표 = 추가.표;
  const p = 추가.품목;

  if (추가.완료) {
    H.push(머리('견적서에 추가했어요 ✅', '추가 견적 상담'));
    H.push('<div class="va-result"><div class="va-rname">' + esc(추가.완료.이름) + '</div>' +
      '<div class="va-ramt">' + won(추가.완료.금액) + '</div>' +
      '<p class="va-rsub">합계가 <b>' + won(표시총액()) + '</b>으로 바뀌었어요.</p>' +
      '<div class="va-warn">⚠️ 실제 품목 상태에 따라 견적이 달라질 수 있습니다.</div></div>');
    H.push('<div class="va-acts"><button type="button" class="va-go" data-act="again">＋ 다른 품목 추가</button>' +
      '<button type="button" class="va-sub" data-act="close">닫기</button></div>');
  } else if (!표) {
    H.push(머리('잠시만요', '추가 견적 상담'));
    H.push('<p class="va-help">' + esc(추가.오류 || '단가를 불러오는 중…') + '</p>');
    if (추가.오류) H.push('<div class="va-acts"><button type="button" class="va-go" data-act="retry">다시 불러오기</button></div>');
  } else if (!p) {
    H.push(머리('어떤 품목을 추가하고 싶으세요?', '추가 견적 상담 · 1단계'));
    H.push('<div class="va-opts items">' + QuoteAddon.쓸품목(표).map((x, i) =>
      '<button type="button" class="va-o" data-p="' + i + '"><span class="va-ico">' + x.아이콘 + '</span>' + esc(x.이름) + '</button>').join('') + '</div>');
  } else {
    const q = QuoteAddon.다음질문(p, 추가.고른, 표);
    const 단계 = 2 + Object.keys(추가.고른).length;
    const 고른글 = [p.이름].concat(QuoteAddon.고른글(p, 추가.고른, 표));
    if (q) {
      H.push(머리(q.질문, '추가 견적 상담 · ' + 단계 + '단계'));
      H.push('<div class="va-crumb">' + 고른글.map((t) => '<span>' + esc(t) + ' ✓</span>').join('') + '</div>');
      if (q.도움) H.push('<p class="va-help">' + esc(q.도움) + '</p>');
      H.push('<div class="va-opts">' + q.보기.map((b, i) => {
        const g = Object.assign({}, 추가.고른); g[q.키] = b.값;
        const 힌트 = b.면표 ? '한쪽 / 양쪽' : 금액글(추가금액(p, g));
        return '<button type="button" class="va-o" data-q="' + i + '">' + esc(b.글) + (힌트 ? '<small>' + 힌트 + '</small>' : '') + '</button>';
      }).join('') + (q.키 === '길이' ? '<button type="button" class="va-o' + (추가.직접 ? ' on' : '') + '" data-act="direct">직접 입력<small>m 숫자</small></button>' : '') + '</div>');
      if (q.키 === '길이' && 추가.직접) {
        H.push('<div class="va-direct"><input type="number" id="vaLen" inputmode="decimal" step="0.1" min="0.5" max="30" placeholder="예: 3.5">' +
          '<span>m</span><button type="button" class="va-go" data-act="len">확인</button></div>');
      }
    } else {
      // 다 골랐다 - 금액 보여주고 추가할지 묻는다
      const s = QuoteAddon.선택(p, 추가.고른, 표);
      const r = 추가금액(p, 추가.고른);
      H.push(머리('이렇게 추가할까요?', '추가 견적 상담 · 마지막 단계'));
      H.push('<div class="va-crumb">' + 고른글.map((t) => '<span>' + esc(t) + ' ✓</span>').join('') + '</div>');
      H.push('<div class="va-result"><div class="va-rname">' + esc(s.이름) +
        (r && r.줄.단위 === 'm' ? ' · ' + r.줄.수량 + 'm' : '') + '</div>' +
        '<div class="va-ramt">' + (r ? won(r.금액) : '') + '</div>' +
        '<div class="va-warn">⚠️ 실제 품목 상태에 따라 견적이 달라질 수 있습니다.</div></div>');
      if (추가.오류) H.push('<p class="va-help err">' + esc(추가.오류) + '</p>');
      H.push('<div class="va-acts"><button type="button" class="va-go" data-act="add"' + (추가.보내는중 ? ' disabled' : '') + '>' +
        (추가.보내는중 ? '추가하는 중…' : '견적서에 추가하기') + '</button>' +
        '<button type="button" class="va-sub" data-act="restart">처음부터</button></div>');
    }
    H.push('<div class="va-foot"><button type="button" class="va-back" data-act="back">‹ 이전</button></div>');
  }
  box.innerHTML = '<div class="va-card">' + H.join('') + '</div>';

  box.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.classList.contains('va-x')) { 추가.열림 = false; 추가화면그리기(); return; }
    const act = t.dataset.act;
    if (act === 'close') { 추가.열림 = false; 추가처음(); 추가화면그리기(); return; }
    if (act === 'again' || act === 'restart') { 추가처음(); 추가화면그리기(); return; }
    if (act === 'retry') { 단가받기(); return; }
    if (act === 'add') { 추가보내기(); return; }
    if (act === 'direct') { 추가.직접 = !추가.직접; 추가화면그리기(); const i = $v('#vaLen'); if (i) i.focus(); return; }
    if (act === 'len') {
      const n = QuoteAddon.길이다듬기(($v('#vaLen') || {}).value);
      if (n == null) { alert('0.5m ~ 30m 사이로 적어 주세요.'); return; }
      추가.고른.길이 = n; 추가.직접 = false; 추가화면그리기(); return;
    }
    if (act === 'back') {
      추가.오류 = '';
      const 키들 = ['길이', '면', '종류'].filter((k) => 추가.고른[k] != null);
      if (키들.length) delete 추가.고른[키들[0]]; else 추가.품목 = null;
      추가화면그리기(); return;
    }
    if (t.dataset.p != null) { 추가.품목 = QuoteAddon.쓸품목(표)[+t.dataset.p]; 추가.고른 = {}; 추가화면그리기(); return; }
    if (t.dataset.q != null) {
      const q = QuoteAddon.다음질문(추가.품목, 추가.고른, 표);
      if (q) { 추가.고른[q.키] = q.보기[+t.dataset.q].값; 추가.직접 = false; 추가화면그리기(); }
    }
  };
  // 단계가 바뀌어도 카드가 화면 안에 있게
  const card = box.querySelector('.va-card');
  if (card && card.scrollIntoView && 추가.열림) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function 추가보내기() {
  const s = QuoteAddon.선택(추가.품목, 추가.고른, 추가.표);
  if (!s || 추가.보내는중) return;
  const r = 추가금액(추가.품목, 추가.고른);
  추가.보내는중 = true; 추가.오류 = '';
  추가화면그리기();
  try {
    const res = await fetch(VIEW.addonUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 견적코드: DATA.견적코드, 추가: s }),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.ok) throw new Error((j && j.error) || 'HTTP ' + res.status);
    if (!(await 받기())) throw new Error('다시 받기 실패');
    추가.완료 = { 이름: s.이름 + (r && r.줄.단위 === 'm' ? ' ' + r.줄.수량 + 'm' : ''), 금액: r ? r.금액 : 0 };
    추가.보내는중 = false;
    render();
  } catch (e) {
    추가.보내는중 = false;
    추가.오류 = String(e.message) === 'too_many' ? '추가 품목은 20개까지 넣을 수 있습니다.' : '추가하지 못했습니다. 통신 상태를 확인하고 다시 눌러 주세요.';
    추가화면그리기();
  }
}

async function 추가빼기(id, 이름) {
  if (!confirm('‘' + 이름 + '’ 을(를) 견적서에서 뺄까요?')) return;
  try {
    const res = await fetch(VIEW.addonUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 견적코드: DATA.견적코드, 삭제: id }),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.ok) throw new Error('fail');
    await 받기();
    render();
  } catch (e) {
    alert('빼지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
}

load();


/* ---------- ✅/❌ 시공 범위 · ⚠️ 포함 안 된 것 (2026-12-15) ---------- */
function 범위칸(r) {
  const 안 = (r.안함 || []).concat(r.기타 ? [r.기타] : []);
  const H = [];
  if ((r.함 || []).length || 안.length) {
    H.push('<div class="v-scope">' +
      '<div class="v-sc-y"><b>✅ 시공함</b>' + ((r.함 || []).length ? esc(r.함.join(' · ')) : '<i>위 품목</i>') + '</div>' +
      '<div class="v-sc-n"><b>❌ 시공 안 함</b>' + (안.length ? esc(안.join(' · ')) : '<i>없음</i>') + '</div></div>');
  }
  if (r.실리콘) H.push('<div class="v-sil">🧴 ' + esc(QuoteScope.실리콘글(r.실리콘)) + '</div>');
  return H.join('');
}

function 확인때글(v) {
  const t = Date.parse(v);
  if (!t) return String(v || '');
  const k = new Date(t + 9 * 3600 * 1000);
  return (k.getUTCMonth() + 1) + '/' + k.getUTCDate() + ' ' + k.getUTCHours() + ':' + String(k.getUTCMinutes()).padStart(2, '0');
}

function 안함상자(안함들, d) {
  const 사진 = (id) => (d.사진들 || []).find((p) => p.url && (p.파일명 === id + '.jpg' || String(p.파일명 || '').indexOf(id + '__') === 0));
  const H = ['<div class="v-noinc-wrap"><div class="v-noinc" id="vNoinc"><h3>⚠️ 이 견적에 포함 안 된 것</h3><ul>'];
  안함들.forEach((x) => {
    const p = 사진(d.라인들[x.i].체크_ID);
    H.push('<li>' + (p ? '<img src="' + esc(p.url) + '" alt="" loading="lazy">' : '') +
      '<span><b>' + esc((x.구역 ? x.구역 + ' ' : '') + x.품목명) + ' — ' + esc(x.것들.join(' · ')) + '</b>' +
      (x.함.length ? '<small>' + esc(x.함.join(' · ')) + '만 시공합니다</small>' : '') + '</span></li>');
  });
  H.push('</ul><p class="v-noinc-note">· 사진에 ✕ 표시한 곳·위에 적은 것은 시공하지 않습니다<br>· 빠진 부분을 더하면 따로 견적이며 금액이 달라집니다</p></div>');
  if (!일분) {
    H.push(d.제외확인
      ? '<div class="v-ok done">✅ 위 <u>시공 안 하는 것</u>을 확인했습니다 <small>' + esc(확인때글(d.제외확인)) + ' 확인</small></div>'
      : '<label class="v-ok" id="vOk"><input type="checkbox" id="vOkChk"><span>위의 <u>시공 안 하는 것</u>을 확인했습니다</span></label>' +
        '<button type="button" class="v-okgo" id="vOkGo" disabled>확인했다고 알리기</button>' +
        '<p class="v-okwhen">누르면 확인한 날짜·시간이 이 견적서에 남습니다</p>');
  }
  H.push('</div>');
  return H.join('');
}

function 확인칸연결() {
  const chk = $v('#vOkChk'), go = $v('#vOkGo');
  if (!chk || !go) return;
  chk.addEventListener('change', () => { go.disabled = !chk.checked; });
  go.addEventListener('click', async () => {
    go.disabled = true;
    go.textContent = '보내는 중…';
    try {
      const res = await fetch(VIEW.scopeOkUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: DATA.견적코드 || 코드 }) });
      const j = res.ok ? await res.json().catch(() => null) : null;
      if (!j || !j.ok) throw new Error('fail');
      DATA.제외확인 = j.제외확인 || new Date().toISOString();
      const box = $v('#vOk');
      box.outerHTML = '<div class="v-ok done">✅ 위 <u>시공 안 하는 것</u>을 확인했습니다 <small>' + esc(확인때글(DATA.제외확인)) + ' 확인</small></div>';
      go.remove();
      const w = document.querySelector('.v-okwhen');
      if (w) w.remove();
    } catch (e) {
      go.disabled = false;
      go.textContent = '확인했다고 알리기';
      alert('보내지 못했습니다. 잠시 후 다시 눌러 주세요.');
    }
  });
}
