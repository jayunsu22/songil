/* 정산견적(품수 기반 사후 견적) 작성 화면.
   금액 계산은 settle_calc.js(SettleCalc)가 하고, 이 파일은 화면과 상태만 다룬다.

   데이터 흐름:
     settle-master?site=rec…  → MASTER { 현장, 작업목록, 시공품목, 단가표, 회사정보 }
     state (localStorage 'settle_state_<현장ID>')  → 사용자가 고친 것만 담는다
     발행 → settle-publish → /s/<코드>?n=<현장명 base64url> */

const CONFIG = {
  masterUrl:   'https://primary-production-a6fa.up.railway.app/webhook/settle-master',
  publishUrl:  'https://primary-production-a6fa.up.railway.app/webhook/settle-publish',
  settingsUrl: 'https://primary-production-a6fa.up.railway.app/webhook/settle-settings',
};

// admin.html 과 같은 PIN(SHA-256 해시로만 비교). 정산 화면은 단가가 다 보이는 관리자용이다.
const ADMIN_PIN_HASH = '96cae35ce8a9b0244178bf28e4966c2ce1b8385723a96a6b838858cdd6ca0a1e';
const UNLOCK_KEY = 'settleUnlocked';
// 열려 있다는 표시는 암호 해시에서 따온 값 — 암호를 바꾸면 이미 열려 있던 기기가 한 번 잠긴다(예전 값 '1' 도 무효)
const UNLOCK_VALUE = ADMIN_PIN_HASH.slice(0, 16);
const CUSTOM_WAGE = '__custom';
// 품단가 선택지(원/품). 사장님이 쓰는 단가는 이 넷이라 고정으로 둔다. 그 밖은 '직접 입력'.
const 품단가선택지 = [250000, 260000, 270000, 280000];
// 품수 선택지: 1 ~ 20품, 0.5 단위
const 품수선택지 = Array.from({ length: 39 }, (_, i) => (i + 2) / 2);
// 길이 품목(샤시·몰딩·수납장 등)의 길이 선택지: 1 ~ 10m, 0.5 단위. 그 밖은 '직접 입력'.
const 길이선택지 = Array.from({ length: 19 }, (_, i) => (i + 2) / 2);
const CUSTOM_LEN = '__custom';
// 개당 품목의 수량 선택지: 0.1 ~ 7.0, 0.1 단위 (한쪽면만 시공 등 부분 시공 시 0.5개처럼 고를 수 있게). 그 밖은 '직접 입력'.
const 수량선택지 = Array.from({ length: 70 }, (_, i) => (i + 1) / 10);
const CUSTOM_QTY = '__customqty';
// 문+틀 시공 범위. 기본은 양쪽면이고, 일부만 한 현장은 줄에서 골라 견적서에 그대로 적힌다.
// 표시만 바뀐다 - 소모량(m)은 사장님이 그 범위에 맞게 따로 고른다.
const { 시공범위들, 기본시공범위 } = SettleRows;
// 부가항목 금액 선택지. 항목명으로 종류를 고른다 - 부자재비 1~10만(1만), 식대 인건비포함/1~20만(1만), 퀵비·택배비 1~10만(5천).
// 그 밖에 설정에서 새로 만든 항목은 부자재비와 같은 선택지. 직접 추가한 줄은 숫자칸.
const 만 = 10000;
const INCLUDED = '__included';
function 부가선택지(항목명) {
  const n = String(항목명 || '');
  const range = (from, to, step) => { const a = []; for (let v = from; v <= to + 1e-9; v += step) a.push(Math.round(v)); return a; };
  if (n.includes('식대')) return { 포함: true, 값들: range(1 * 만, 20 * 만, 1 * 만) };
  if (n.includes('퀵') || n.includes('택배')) return { 포함: false, 값들: range(1 * 만, 10 * 만, 0.5 * 만) };
  return { 포함: false, 값들: range(1 * 만, 10 * 만, 1 * 만) };
}
const 만원표시 = (v) => (v % 만 === 0 ? (v / 만) + '만원' : (Math.floor(v / 만)) + '만' + ((v % 만) / 1000) + '천원');

const $ = (s) => document.querySelector(s);
const won = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원';
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 구역 묶기·줄 정렬·샤시 종류는 settle_rows.js (SettleRows) — 테스트 test/settle_rows.test.js
const { 구역정렬키, is문, is샤시, is이중창, 시공범위값, 샤시이름, 샤시종류목록, 샤시종류값 } = SettleRows;

const 현장ID = new URLSearchParams(location.search).get('site') || '';
const STORAGE_KEY = 'settle_state_' + 현장ID;

let MASTER = null;
let state = 빈상태();
let 자재표 = {};      // 자재ID -> { 항목명, 단가 }  (사용여부 켜진 것만)
let 발행결과 = null;
let toastTimer = null;
let keySeq = 1;
let 필름안내 = '';    // 일정 앱 필름을 못 불러왔을 때 이유 (필름 박스에 작게)

// 일정 앱(거래처별 현장관리)에 적어둔 이 현장의 필름 번호를 자재 선택지로 쓴다.
// 현장견적 화면이 저장해 둔 백업키로 같은 백업을 읽는다 (두 앱은 같은 주소라 키를 같이 쓴다).
const VENDOR_URL = 'https://primary-production-a6fa.up.railway.app/webhook/sitenote-restore';
const VENDOR_KEY_LS = 'quote_pro_vendor_key_v1';

function 빈상태() {
  return { 품수: '', 품단가ID: '', 품단가직접: '', 전체자재ID: '', 줄들: [], 부가: [], 미수금: [], 메모: '', 부가세별도: true, 만원절사: false,
    필름: [], 필름단가: {}, 방식: '품수' };   // 방식: '품수' | '품목' (2026-11-12, 현장마다 기억)   // 필름: 일정 앱에서 받아둔 번호 · 필름단가: 번호별로 고친 단가 (이 견적에만)
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 시크릿 모드 등 */ }
}
function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { return null; }
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}
function status(msg, isErr) {
  const el = $('#status');
  el.textContent = msg || '';
  el.hidden = !msg;
  el.className = isErr ? 'err' : '';
  $('#retryBtn').hidden = !isErr;
}

/* =========================================================================
   관리자 잠금
   ========================================================================= */
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function 잠금확인() {
  let ok = false;
  try { ok = localStorage.getItem(UNLOCK_KEY) === UNLOCK_VALUE; } catch (e) { ok = false; }
  if (ok) return Promise.resolve();
  $('#pinLockOverlay').hidden = false;
  $('#pinLockInput').focus();
  return new Promise((resolve) => {
    $('#pinLockForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const v = $('#pinLockInput').value.trim();
      if (await sha256Hex(v) === ADMIN_PIN_HASH) {
        try { localStorage.setItem(UNLOCK_KEY, UNLOCK_VALUE); } catch (e) { /* 무시 */ }
        $('#pinLockOverlay').hidden = true;
        resolve();
      } else {
        $('#pinLockError').hidden = false;
        $('#pinLockInput').value = '';
        $('#pinLockInput').focus();
      }
    });
  });
}

/* =========================================================================
   마스터 로드 · 상태 병합
   ========================================================================= */
async function loadMaster() {
  status('현장 정보를 불러오는 중…');
  $('#doc').hidden = true;
  $('#totalBar').hidden = true;
  try {
    const res = await fetch(CONFIG.masterUrl + '?site=' + encodeURIComponent(현장ID));
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) {
      status(j && j.error ? j.error : '현장 정보를 불러오지 못했습니다. 통신 상태를 확인해 주세요.', true);
      return false;
    }
    MASTER = j;
  } catch (e) {
    status('현장 정보를 불러오지 못했습니다. 통신 상태를 확인해 주세요.', true);
    return false;
  }
  // 필름 선택지는 저장해 둔 것으로 먼저 만든다 (통신이 안 돼도 쓰던 번호가 있어야 한다)
  const 저장 = loadSaved();
  state.필름 = 저장 && Array.isArray(저장.필름) ? 저장.필름 : [];
  state.필름단가 = 저장 && 저장.필름단가 && typeof 저장.필름단가 === 'object' ? 저장.필름단가 : {};
  단가표적용();
  mergeSaved();
  if (!발행결과 && state.마지막발행 && state.마지막발행.견적코드) 발행결과 = { 견적코드: state.마지막발행.견적코드, 현장명: state.마지막발행.현장명 };
  renderAll();
  status('');
  $('#doc').hidden = false;
  $('#totalBar').hidden = false;
  필름불러오기();   // 기다리지 않는다 - 늦어도 화면은 이미 쓸 수 있다
  단가표받기();     // 품목 견적 단가표 (기다리지 않는다)
  return true;
}

function 단가표적용() {
  자재표 = {};
  자재목록().forEach((r) => { 자재표[r.id] = { 항목명: r.항목명, 단가: r.단가 }; });
}
const 마스터자재 = () => (MASTER.단가표 || []).filter((r) => r.구분 === '자재단가' && r.사용여부);
const 필름자재 = () => SettleFilms.필름자재목록(state.필름, state.필름단가);
// 이 현장 필름을 선택지 맨 위에 둔다. 기본으로 골라지는 자재는 아니다 - 줄마다 사장님이 고른다.
const 자재목록 = () => 필름자재().concat(마스터자재());

function 백업키() {
  try {
    const v = localStorage.getItem(VENDOR_KEY_LS);
    if (!v) return '';
    try { const p = JSON.parse(v); return typeof p === 'string' ? p : ''; } catch (e) { return v; }
  } catch (e) { return ''; }
}

/* 일정 앱 백업에서 이 현장업무에 연결된 현장의 필름 번호를 받아 선택지를 갱신한다.
   실패해도 견적은 그대로 쓸 수 있어야 한다 - 받아둔 번호가 있으면 그대로 두고, 없을 때만 작게 알린다. */
async function 필름불러오기() {
  const 키 = 백업키();
  if (!키) {
    필름안내 = state.필름.length ? '' : '일정 앱 필름을 불러오지 못했습니다 — 현장견적 화면에서 백업키를 한 번 넣어주세요.';
    renderFilms();
    return;
  }
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10000);
    const res = await fetch(VENDOR_URL + '?key=' + encodeURIComponent(키), { signal: ctl.signal }).finally(() => clearTimeout(t));
    if (res.status === 401) throw new Error('키틀림');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const 새 = SettleFilms.필름코드들(j && j.sites, 현장ID);
    // 현장관리 앱에서 '업체가 필름을 가져옴' 을 켠 현장이면, 사장님이 아직 안 고른 견적은 저절로 켠다
    if (state.업체필름 == null && Array.isArray(j && j.sites) &&
        j.sites.some((x) => x && x.filmVendor && String(x.adminId || '').trim() === String(현장ID || '').trim())) {
      state.업체필름 = true; 업체필름자동 = true; save(); 업체필름그리기();
    }
    const 남길 = SettleFilms.남길코드들(새, state.필름, state.줄들);
    필름안내 = '';
    if (JSON.stringify(남길) !== JSON.stringify(state.필름)) { state.필름 = 남길; save(); }
    단가표적용();
    renderLines(); renderFilms(); renderTotals();
  } catch (e) {
    필름안내 = state.필름.length ? '' : (e.message === '키틀림'
      ? '백업키가 맞지 않아 일정 앱 필름을 불러오지 못했습니다.' : '일정 앱 필름을 불러오지 못했습니다 — 통신 상태를 확인해 주세요.');
    renderFilms();
  }
}
const 부가목록 = () => (MASTER.단가표 || []).filter((r) => r.구분 === '부가항목' && r.사용여부);

/* 작업목록 × 시공품목 마스터 → 줄. 저장된 상태가 있으면 사용자가 고친 값(체크·수량·길이·직접소모량·자재)을
   품목명 기준으로 이어받는다. 작업목록에 새로 생긴 품목은 줄로 추가되고, 사용자가 '+ 품목 추가'로
   넣은 줄은 그대로 남는다. */
function mergeSaved() {
  const saved = loadSaved();
  const 기본자재 = (마스터자재()[0] || {}).id || '';   // 필름 번호는 선택지일 뿐 기본값이 아니다

  // 추가작업(재시공·AS·추가요청)은 필름 소모량 줄이 아니라 금액이 정해진 '추가 작업' 칸으로 따로 간다 (2026-10-26)
  const 포함저장 = (saved && saved.추가포함) || {};
  const 추가작업 = (MASTER.작업목록 || []).filter((t) => t.추가구분).map((t) => ({
    id: t.id, 품목명: t.시공품목, 구분: t.추가구분, 원품목: t.원품목 || '', 청구: t.청구 || '고객청구', 청구처: t.청구처 || '',
    메모: t.추가메모 || '', 금액: Math.round(Number(t.추가금액) || 0), 수량: t.추가수량, 일자: t.추가일자 || '',
    포함: 포함저장[t.id] !== false,
  }));
  // 작업목록 → 줄 (저장해 둔 체크·수량·샤시종류 등 이어받기, 직접 추가 줄 유지, 구역 순 정렬)
  const fresh = SettleRows.줄들만들기(MASTER.작업목록, MASTER.시공품목, saved && saved.줄들, 기본자재, () => 'k' + (keySeq++));

  // 부가 항목: 단가표 줄 + 사용자가 추가한 줄
  const 부가 = 부가목록().map((r) => ({ key: 'e' + (keySeq++), 단가ID: r.id, 항목명: r.항목명, 금액: r.단가 || '', 출처: '단가표' }));
  if (saved && Array.isArray(saved.부가)) {
    const byId = {};
    saved.부가.forEach((e) => { if (e.단가ID) byId[e.단가ID] = e; });
    부가.forEach((e) => {
      const sv = byId[e.단가ID];
      if (!sv) return;
      e.금액 = sv.금액; e.금액직접 = !!sv.금액직접; e.인건비포함 = !!sv.인건비포함;
    });
    saved.부가.filter((e) => e.출처 === '추가').forEach((e) => 부가.push(Object.assign({}, e, { key: 'e' + (keySeq++) })));
  }

  state = Object.assign(빈상태(), saved || {}, { 줄들: fresh, 부가, 추가작업 });
  state.추가포함 = Object.assign({}, 포함저장);
  // 미수금은 마스터와 무관한 손입력이라 저장분을 그대로 쓴다. key 는 화면 전용이라 다시 매긴다.
  state.미수금 = (Array.isArray(state.미수금) ? state.미수금 : [])
    .map((d) => ({ key: 'd' + (keySeq++), 현장명: d.현장명 || '', 금액: d.금액 == null ? '' : d.금액 }));
  // 품단가ID 는 '250000' 같은 금액 문자열 또는 '__custom'. (예전 저장값에 에어테이블 레코드 ID가 있으면 기본값으로)
  if (state.품단가ID !== CUSTOM_WAGE && !품단가선택지.some((w) => String(w) === String(state.품단가ID))) {
    state.품단가ID = String(품단가선택지[0]);
  }
  // 품수는 드롭다운 값만. 예전에 숫자칸으로 넣은 값이 선택지에 없으면 비운다
  if (state.품수 !== '' && !품수선택지.some((n) => n === Number(state.품수))) state.품수 = '';
  if (!state.전체자재ID || !자재표[state.전체자재ID]) state.전체자재ID = 기본자재;
  save();
}

/* =========================================================================
   계산 입력 만들기
   ========================================================================= */
function 품단가값() {
  if (state.품단가ID === CUSTOM_WAGE) return SettleCalc.수(state.품단가직접);
  return SettleCalc.수(state.품단가ID);
}
function 계산() {
  // 품목 견적: 작업목록 줄은 품목별 금액(SettleItems)으로, 직접 추가 줄·부가·미수금·추가작업은 품수 견적과 똑같이.
  // 인건비 품수는 쓰지 않는다. 품목 금액의 인건비·자재비 몫은 합계의 인건비·자재비에 더한다 (견적서 합계 줄이 그대로 맞게)
  const 품목방식 = state.방식 === '품목';
  // 🚚 업체 필름 (12/16): 업체가 필름을 가져오면 자재 단가를 0 으로 보고 계산 — 자재비 0원, 필요한 m 은 따로 (필요필름())
  const 표 = 업체필름() ? 영자재표() : 자재표;
  let r = SettleCalc.합계({ 품수: 품목방식 ? 0 : state.품수, 품단가: 품단가값(),
    줄들: 품목방식 ? state.줄들.filter((l) => l.출처 !== '작업목록') : state.줄들,
    부가: state.부가, 미수금: state.미수금, 추가작업: state.추가작업 || [] }, 표);
  if (업체필름()) r = Object.assign({}, r, { 자재소계: [] });
  if (품목방식) {
    const h = SettleItems.합계(state.줄들, 품목표(), 품목고정(), 업체필름() ? () => 0 : 줄필름단가);
    r = Object.assign({}, r, { 인건비: r.인건비 + h.인건비, 자재비: r.자재비 + h.자재비,
      시공대금: r.시공대금 + h.금액, 총액: r.총액 + h.금액, 품목: h });
  }
  // "만원 단위 절사" 옵션 켜면 시공대금만 만원 단위로 내림한다(예: 351,300원 → 350,000원).
  // 미수금은 지난번에 못 받은 금액 그대로여야 하므로 절사하지 않는다 - 깎으면 받을 돈이 줄어든다.
  if (state.만원절사 && r.시공대금 > 0) {
    const 시공대금 = Math.floor(r.시공대금 / 10000) * 10000;
    return Object.assign({}, r, { 시공대금: 시공대금, 총액: 시공대금 + r.미수금 });
  }
  return r;
}

/* 🚚 업체 필름 (12/16 사장님) — 업체가 필름을 가져오는 현장. 켜면 자재비 0원, 줄의 m 는 그대로 세어 '필요 필름 ○○m' 로 보인다.
   state.업체필름: true/false = 사장님이 고름, 없으면 아직 안 고름 (현장관리 앱에서 '업체가 필름을 가져옴' 켠 현장이면 저절로 켬) */
const 업체필름 = () => state.업체필름 === true;
let 업체필름자동 = false;
function 영자재표() {
  const o = {};
  Object.keys(자재표).forEach((k) => { o[k] = Object.assign({}, 자재표[k], { 단가: 0 }); });
  return o;
}
// 품목마다 필요한 필름 m — 품수 견적은 줄 소모량, 품목 견적의 작업목록 줄은 품목 계산의 필름 m × 개수
function 필요필름() {
  const 목록 = [];
  state.줄들.forEach((l) => {
    if (!l.체크 || is금액줄(l)) return;
    let m = 0;
    if (state.방식 === '품목' && l.출처 === '작업목록') {
      const k = 품목금액(l);
      const 개수 = Math.max(0, Number((l.품목 || {}).개수) || 1);
      m = (Number(k.필름m) || 0) * 개수 * (l.반창 ? 0.6 : 1);
    } else m = SettleCalc.줄소모량(l);
    m = Math.round(m * 10) / 10;
    if (m > 0) 목록.push({ 구역: l.출처 === '추가' ? '직접 추가' : l.구역, 품목명: l.품목명, m: m });
  });
  return { 합: Math.round(목록.reduce((a, x) => a + x.m, 0) * 10) / 10, 목록: 목록 };
}
function 업체필름그리기() {
  const on = 업체필름();
  $('#vfToggle').checked = on;
  $('#vfBox').classList.toggle('on', on);
  $('#matCard').classList.toggle('vf-on', on);
  $('#vfSub').textContent = on && 업체필름자동 ? '현장관리 앱에서 켜 둔 현장이라 저절로 켜졌어요' : '자재비 0원 · 필요한 필름 m 만 계산해요';
}
$('#vfToggle').addEventListener('change', (ev) => {
  state.업체필름 = ev.target.checked; 업체필름자동 = false; save();
  업체필름그리기(); renderTotals();
  toast(state.업체필름 ? '🚚 업체 필름 — 자재비 0원으로 계산해요' : '자재비를 다시 계산해요');
});

/* =========================================================================
   렌더
   ========================================================================= */
// '2026-09-17' → '26/9/17'. 헤더 둘째 줄 오른쪽에 붙는 배지라 짧아야 한다.
function 짧은날짜(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1].slice(2) + '/' + Number(m[2]) + '/' + Number(m[3]) : String(iso || '');
}

function renderAll() {
  $('#siteTitle').textContent = MASTER.현장.현장명 || '현장 정산견적';
  document.title = (MASTER.현장.현장명 ? MASTER.현장.현장명 + ' 정산견적' : '현장 정산견적') + ' - 섬세한손길';
  const d = $('#siteDate');
  d.textContent = MASTER.현장.시공일자 ? '🗓 ' + 짧은날짜(MASTER.현장.시공일자) : '';
  d.hidden = !MASTER.현장.시공일자;
  renderLabor();
  renderLines();
  renderFilms();
  업체필름그리기();
  renderAddWork();
  renderExtras();
  renderDues();
  방식그리기();
  $('#memoText').value = state.메모 || '';
  $('#optVat').checked = state.부가세별도 !== false;
  $('#optRound').checked = !!state.만원절사;
  renderTotals();
}

function renderLabor() {
  const md = $('#manDays');
  md.innerHTML = '<option value="">품수</option>' + 품수선택지.map((n) => `<option value="${n}">${n}품</option>`).join('');
  md.value = state.품수 === '' ? '' : String(Number(state.품수));
  const sel = $('#wageSelect');
  const opts = 품단가선택지.map((w) => `<option value="${w}">${(w / 10000)}만원</option>`);
  opts.push(`<option value="${CUSTOM_WAGE}">직접 입력</option>`);
  sel.innerHTML = opts.join('');
  sel.value = state.품단가ID;
  const custom = $('#wageCustom');
  custom.hidden = state.품단가ID !== CUSTOM_WAGE;
  custom.value = state.품단가직접 === '' ? '' : state.품단가직접;
}

/* 이 현장 필름 번호별 단가 칸. 기본 9,000원이고 이 견적에서만 고친다(설정의 자재단가는 안 바뀐다).
   입력 중에는 이 박스를 다시 그리지 않는다 - 다시 그리면 키보드가 내려간다. 칸을 벗어날 때 다시 그린다. */
function renderFilms() {
  const box = $('#filmBox');
  if (!box) return;
  const 줄 = 필름자재();
  if (!줄.length && !필름안내) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML =
    (줄.length ? `<div class="ftitle">이 현장 필름 <em>일정 앱 · 단가는 이 견적에만 적용</em></div>` +
      줄.map((r) => `<div class="frow"><span class="fcode">${esc(r.항목명)}</span>` +
        `<button type="button" class="fdef${r.id === state.전체자재ID ? ' on' : ''}" data-id="${esc(r.id)}">${r.id === state.전체자재ID ? '⭐ 기본' : '☆ 기본'}</button>` +
        `<input class="fprice" type="number" inputmode="numeric" min="0" step="500" data-code="${esc(r.항목명)}" value="${esc(r.단가)}" autocomplete="off">` +
        `<span class="unit">원/m</span></div>`).join('') : '') +
    (필름안내 ? `<div class="fnote">${esc(필름안내)}</div>` : '');
  box.hidden = false;
  // ☆ 기본 (2026-10-24 사장님): 누르면 이 필름이 기본 필름 — 모든 항목이 이 필름으로 바뀐다 (위 '전체 자재' 와 같다)
  box.querySelectorAll('.fdef').forEach((b) => {
    b.addEventListener('click', () => {
      전체자재로(b.dataset.id);
      const 이름 = (자재표[b.dataset.id] || {}).항목명 || '';
      if (typeof toast === 'function') toast(`기본 필름 ${이름} — 모든 항목을 바꿨습니다`);
    });
  });
  box.querySelectorAll('.fprice').forEach((inp) => {
    inp.addEventListener('input', () => {
      const code = inp.dataset.code;
      const v = Math.round(Number(inp.value));
      // 비우거나 0 이하면 기본 단가로 되돌린다 - 자재비 0원 견적이 나가면 안 된다
      if (inp.value !== '' && isFinite(v) && v > 0) state.필름단가[code] = v; else delete state.필름단가[code];
      save(); 단가표적용(); renderLines(); renderTotals();
    });
    inp.addEventListener('change', () => renderFilms());
  });
}

function 자재옵션(선택) {
  const rows = 자재목록().map((r) => `<option value="${esc(r.id)}"${r.id === 선택 ? ' selected' : ''}>${esc(r.항목명)}</option>`);
  if (선택 && !자재표[선택]) rows.unshift(`<option value="${esc(선택)}" selected>자재 없음</option>`);
  return rows.join('');
}

function renderLines() {
  const all = $('#allMat');
  all.innerHTML = 자재목록().map((r) => `<option value="${esc(r.id)}">${esc(r.항목명)} · ${won(r.단가)}/m</option>`).join('');
  all.value = state.전체자재ID;

  const H = [];
  let 현재구역 = null;
  state.줄들.forEach((l) => {
    const 구역 = l.출처 === '추가' ? '직접 추가' : l.구역;
    if (구역 !== 현재구역) { H.push(`<div class="zh">${esc(구역)}</div>`); 현재구역 = 구역; }
    H.push(줄HTML(l));
  });
  $('#lines').innerHTML = H.join('');
  bindLineEvents();
}

const is금액줄 = (l) => SettleCalc.is금액줄(l);
function 금액값(l) { return Math.round(SettleCalc.수(l.금액)); }

function 줄HTML(l) {
  if (is금액줄(l)) return 금액줄HTML(l);
  if (state.방식 === '품목' && l.출처 === '작업목록') return 품목줄HTML(l);
  const 소모량 = SettleCalc.줄소모량(l);
  const 단위설명 = l.출처 === '추가' ? '' :
    (l.길이입력 ? `길이 · ${l.마스터소모량}m/m` : `${l.마스터소모량}m/개`);
  const 경고 = l.체크 && (소모량 === 0 || !자재표[l.자재ID]);
  const 직접 = l.직접소모량 !== null && l.직접소모량 !== undefined && l.직접소모량 !== '';
  const nm = l.출처 === '추가'
    ? `<div class="nm"><input type="text" data-f="품목명" value="${esc(l.품목명)}" placeholder="품목명" autocomplete="off"></div>`
    : `<div class="nm">${esc(l.품목명)}${is이중창(l) ? '<span class="dbl-badge">2중창</span>' : ''}<small>${esc(단위설명)}</small></div>`;
  
  let ctl;
  if (l.출처 === '추가') {
    ctl = 종류선택HTML(l);
  } else if (l.길이입력) {
    // 드롭다운(1~10m)이 기본. 목록에 없는 길이거나 '직접 입력'을 골랐으면 숫자칸이 옆에 뜬다
    const 값 = l.길이 == null || l.길이 === '' ? null : Number(l.길이);
    const 직접입력중 = l.길이직접 || (값 !== null && !길이선택지.includes(값));
    const opts = ['<option value="">길이</option>']
      .concat(길이선택지.map((n) => `<option value="${n}"${!직접입력중 && 값 === n ? ' selected' : ''}>${n}m</option>`))
      .concat([`<option value="${CUSTOM_LEN}"${직접입력중 ? ' selected' : ''}>직접 입력</option>`]);
    ctl = `<select class="len" data-f="길이sel">${opts.join('')}</select>` +
      (직접입력중 ? `<input class="len" type="number" inputmode="decimal" min="0" step="0.1" data-f="길이" value="${값 === null ? '' : esc(값)}" placeholder="m" autocomplete="off"><span class="q-unit">m</span>` : '');
  } else {
    // 드롭다운(0.1~7.0m, 0.1 단위)으로 실제 쓰는 자재 길이(m)를 바로 고른다 - "개수"가 아니라
    // "1개 2.5m"처럼 m 단위로 보여줘야 기사님이 한쪽면만 시공 같은 부분 작업량을 이해하기 쉬움.
    // 고른 값은 직접소모량으로 저장돼서(마스터소모량×수량 계산을 건너뛰고) 그 m × 단가로 바로 계산됨.
    // 소모량이 0(마스터에 값이 없는 새 품목 등)이면 숫자칸을 펼치지 않고 'm' 선택칸만 둔다
    const 직접입력중 = l.수량직접 || (소모량 !== 0 && !수량선택지.includes(소모량));
    const opts = ['<option value="">m</option>']
      .concat(수량선택지.map((n) => `<option value="${n}"${!직접입력중 && 소모량 === n ? ' selected' : ''}>1개 ${n}m</option>`))
      .concat([`<option value="${CUSTOM_QTY}"${직접입력중 ? ' selected' : ''}>직접 입력</option>`]);
    ctl = `<select class="len" data-f="소모량sel">${opts.join('')}</select>` +
      (직접입력중 ? `<input class="len" type="number" inputmode="decimal" min="0" step="0.1" data-f="소모량직접" value="${소모량 || ''}" placeholder="m" autocomplete="off"><span class="q-unit">m</span>` : '');
  }
  const del = l.출처 === '추가' ? `<button type="button" class="del" data-f="del" aria-label="줄 삭제">✕</button>` : '';
  return `<div class="row ${l.체크 ? 'on' : 'off'}${경고 ? ' warn' : ''}" data-key="${l.key}">
    <input type="checkbox" data-f="체크"${l.체크 ? ' checked' : ''}>
    ${nm}
    <button type="button" class="use${소모량 === 0 ? ' zero' : ''}" data-f="use" title="눌러서 소모량 직접 입력">${l.체크 ? 소모량 + 'm' : '—'}${직접 ? '<span class="tag">직접</span>' : ''}</button>
    ${l.체크 && is문(l) ? 시공범위HTML(l) : ''}
    ${l.체크 ? `<div class="ctl">${ctl}${is샤시(l) ? `<label class="dbl"><input type="checkbox" data-f="이중창"${l.이중창 ? ' checked' : ''}>2중창</label>` : ''}<select class="mat${자재표[l.자재ID] ? '' : ' none'}" data-f="자재ID">${자재옵션(l.자재ID)}</select><span class="vf-tag">🚚 업체 필름</span>${del}</div>` +
      (l.출처 === '추가' ? `<div class="hint">👆 소모량(m)은 오른쪽 위 숫자를 눌러 입력</div>` : '') : ''}
  </div>`;
}

/* 문+틀 줄의 시공 범위 고르기. 아래 m·자재 칸과 좌우 끝을 맞춘 한 줄. 기본(양쪽면)이 아니면 주황. */
function 시공범위HTML(l) {
  const v = 시공범위값(l);
  return `<div class="scope${v === 기본시공범위 ? '' : ' part'}">` +
    `<select data-f="시공범위" aria-label="시공 범위">${시공범위들.map((o) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>🚪 ${esc(o)}</option>`).join('')}</select></div>`;
}

/* 🪟 샤시 종류 고르기 (종류 목록·기본값·견적서 글자는 SettleRows) */
function 샤시종류HTML(l) {
  const v = 샤시종류값(l);
  return `<div class="scope sash"><select data-f="샤시종류" aria-label="샤시 종류">${샤시종류목록().map((o) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>🪟 ${esc(샤시이름[o] || o)}</option>`).join('')}</select>` +
    `<label class="half${l.반창 ? ' on' : ''}"><input type="checkbox" data-f="반창"${l.반창 ? ' checked' : ''}>반창 <small>1.2m · 60%</small></label></div>`;
}

/* 직접 추가 줄의 종류: '금액'(실리콘 시공처럼 금액을 바로 적는 품목) / '필름'(소모량 m 로 계산) */
function 종류선택HTML(l) {
  const 금액 = is금액줄(l);
  return `<select class="kind" data-f="종류"><option value="금액"${금액 ? ' selected' : ''}>💰 금액 입력</option>` +
    `<option value="필름"${금액 ? '' : ' selected'}>🎞 필름 소모량</option></select>`;
}

/* 직접 추가 '금액' 줄: 품목명 + 금액(원). 필름이 아니라 소모량은 '없음' 으로 둔다. */
function 금액줄HTML(l) {
  const 값 = 금액값(l);
  const 경고 = l.체크 && 값 === 0;
  return `<div class="row money ${l.체크 ? 'on' : 'off'}${경고 ? ' warn' : ''}" data-key="${l.key}">
    <input type="checkbox" data-f="체크"${l.체크 ? ' checked' : ''}>
    <div class="nm"><input type="text" data-f="품목명" value="${esc(l.품목명)}" placeholder="품목명 (예: 실리콘 시공)" autocomplete="off"></div>
    <span class="use none-use" title="필름이 아니라 소모량이 없습니다">소모량<br>없음</span>
    ${l.체크 ? `<div class="ctl">${종류선택HTML(l)}<input class="amt" type="number" inputmode="numeric" min="0" step="1000" data-f="금액" value="${값 ? 값 : ''}" placeholder="금액" autocomplete="off"><span class="q-unit">원</span>` +
      `<button type="button" class="del" data-f="del" aria-label="줄 삭제">✕</button></div>` : ''}
  </div>`;
}

function 줄찾기(key) { return state.줄들.find((l) => l.key === key); }

// rows 를 주면 그 줄만 묶는다. 한 줄 다시 그릴 때 전체를 다시 묶으면 다른 줄에 같은 동작이 겹겹이 붙어
// 고칠수록 느려지다 멈췄다 (12/16 광교호수마을 — 소모량 몇 번 바꾸니 한 번에 6초)
function bindLineEvents(rows) {
  (rows || $('#lines').querySelectorAll('.row')).forEach((row) => {
    const l = 줄찾기(row.dataset.key);
    if (!l) return;
    row.querySelectorAll('[data-f]').forEach((el) => {
      const f = el.dataset.f;
      if (f === '체크') el.addEventListener('change', () => { l.체크 = el.checked; save(); 줄다시그리기(l); renderTotals(); });
      else if (f === '소모량직접') el.addEventListener('input', () => { l.직접소모량 = el.value === '' ? null : el.value; save(); 줄갱신(l); });
      else if (f === '소모량sel') el.addEventListener('change', () => {
        if (el.value === CUSTOM_QTY) { l.수량직접 = true; }
        else { l.수량직접 = false; l.직접소모량 = el.value === '' ? null : el.value; }
        save(); 줄다시그리기(l); renderTotals();
        if (l.수량직접) { const inp = $('#lines').querySelector(`.row[data-key="${l.key}"] input[data-f="소모량직접"]`); if (inp) inp.focus(); }
      });
      else if (f === '길이') el.addEventListener('input', () => { l.길이 = el.value === '' ? null : el.value; save(); 줄갱신(l); });
      else if (f === '길이sel') el.addEventListener('change', () => {
        if (el.value === CUSTOM_LEN) { l.길이직접 = true; }
        else { l.길이직접 = false; l.길이 = el.value === '' ? null : el.value; }
        save(); 줄다시그리기(l); renderTotals();
        if (l.길이직접) { const inp = $('#lines').querySelector(`.row[data-key="${l.key}"] input[data-f="길이"]`); if (inp) inp.focus(); }
      });
      else if (f === '이중창') el.addEventListener('change', () => { l.이중창 = el.checked; save(); 줄다시그리기(l); });
      // 시공범위는 품수·품목 견적이 같이 쓴다. 품목 견적에선 금액이 바뀌므로 고친 금액·문선만 m 는 푼다
      else if (f === '반창') el.addEventListener('change', () => {
        SettleRows.반창바꾸기(l, el.checked);
        save(); 줄다시그리기(l); renderTotals();
      });
      else if (f === '샤시종류') el.addEventListener('change', () => {
        // 종류가 바뀌면 단가표 줄이 달라진다 — 고친 금액은 풀고 새 종류로 다시 계산
        SettleRows.샤시종류바꾸기(l, el.value);
        save(); 줄다시그리기(l); renderTotals();
        if (el.value === '시스템 2중창') toast('시스템 2중창 — 시스템샤시 + 단창 금액으로 나와요');
      });
      else if (f === '시공범위') el.addEventListener('change', () => {
        l.시공범위 = el.value;
        if (l.품목) { delete l.품목.고침; delete l.품목.m; }
        save(); 줄다시그리기(l); renderTotals();
      });
      else if (f === '개수') el.addEventListener('change', () => 품목값(l, { 개수: Math.max(1, Math.round(Number(el.value) || 1)) }));
      else if (f === 'q-' || f === 'q+') el.addEventListener('click', () => {
        const n = Math.max(1, (Number((l.품목 || {}).개수) || 1) + (f === 'q+' ? 1 : -1));
        품목값(l, { 개수: n });
      });
      else if (f === '난이도') el.addEventListener('change', () => 품목값(l, { 난이도: Number(el.value) || 1 }));
      else if (f === 'pm') el.addEventListener('change', () => 품목값(l, { m: el.value === '' ? null : Number(el.value) }));
      else if (f === 'plen') el.addEventListener('change', () => 품목값(l, { 길이: el.value === '' ? null : Number(el.value) }));
      else if (f === 'amt') el.addEventListener('click', () => 금액창열기(l));
      else if (f === '종류') el.addEventListener('change', () => {
        l.종류 = el.value; save(); 줄다시그리기(l); renderTotals();
        const inp = $('#lines').querySelector(`.row[data-key="${l.key}"] input[data-f="${l.종류 === '금액' ? '금액' : '품목명'}"]`);
        if (inp && l.종류 === '금액') inp.focus();
      });
      else if (f === '금액') el.addEventListener('input', () => {
        l.금액 = el.value; save();
        row.classList.toggle('warn', l.체크 && 금액값(l) === 0);
        renderTotals();
      });
      else if (f === '품목명') el.addEventListener('input', () => { l.품목명 = el.value; save(); });
      else if (f === '자재ID') el.addEventListener('change', () => {
        필름바꾸기(l, el.value);
        save(); 줄다시그리기(l); renderTotals();
      });
      else if (f === 'del') el.addEventListener('click', () => {
        state.줄들 = state.줄들.filter((x) => x !== l); save(); renderLines(); renderTotals();
      });
      else if (f === 'use') el.addEventListener('click', () => 소모량직접입력(l, el));
    });
  });
}

/* 소모량 숫자를 누르면 그 자리가 입력칸으로 바뀐다. 비우면 마스터 계산으로 돌아간다. */
function 소모량직접입력(l, btn) {
  if (!l.체크) return;
  const cur = SettleCalc.줄소모량(l);
  btn.innerHTML = `<input type="number" inputmode="decimal" min="0" step="0.1" value="${cur}" autocomplete="off"> m`;
  const inp = btn.querySelector('input');
  inp.focus(); inp.select();
  const done = () => {
    const v = inp.value.trim();
    l.직접소모량 = v === '' ? null : v;
    save(); 줄다시그리기(l); renderTotals();
  };
  inp.addEventListener('blur', done);
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
  inp.addEventListener('click', (ev) => ev.stopPropagation());
}

// 입력 중(포커스 유지)에는 소모량 표시만 갱신하고 줄 전체를 다시 그리지 않는다
function 줄갱신(l) {
  const row = $('#lines').querySelector(`.row[data-key="${l.key}"]`);
  if (row && !is금액줄(l)) {
    const 소모량 = SettleCalc.줄소모량(l);
    const use = row.querySelector('.use');
    use.className = 'use' + (소모량 === 0 ? ' zero' : '');
    use.textContent = 소모량 + 'm';
    row.classList.toggle('warn', l.체크 && (소모량 === 0 || !자재표[l.자재ID]));
  }
  renderTotals();
}
function 줄다시그리기(l) {
  const row = $('#lines').querySelector(`.row[data-key="${l.key}"]`);
  if (!row) return renderLines();
  const tmp = document.createElement('div');
  tmp.innerHTML = 줄HTML(l);
  const 새 = tmp.firstElementChild;
  row.replaceWith(새);
  bindLineEvents([새]);
}

function 부가금액HTML(e) {
  const 값 = e.금액 === '' || e.금액 == null ? null : Number(e.금액);
  const 숫자칸 = `<input class="amt" type="number" inputmode="numeric" min="0" step="1000" data-f="금액" value="${값 === null || 값 === 0 ? '' : esc(값)}" placeholder="0" autocomplete="off"><span class="won">원</span>`;
  if (e.출처 === '추가') return 숫자칸;
  const { 포함, 값들 } = 부가선택지(e.항목명);
  const 직접 = e.금액직접 || (값 !== null && 값 !== 0 && !값들.includes(값));
  const opts = ['<option value="">선택</option>'];
  if (포함) opts.push(`<option value="${INCLUDED}"${e.인건비포함 ? ' selected' : ''}>인건비 포함</option>`);
  값들.forEach((v) => opts.push(`<option value="${v}"${!직접 && !e.인건비포함 && 값 === v ? ' selected' : ''}>${만원표시(v)}</option>`));
  opts.push(`<option value="${CUSTOM_WAGE}"${직접 ? ' selected' : ''}>직접 입력</option>`);
  return `<select class="amtsel" data-f="금액sel">${opts.join('')}</select>` + (직접 ? 숫자칸 : '');
}

function renderExtras() {
  $('#extras').innerHTML = state.부가.map((e) => `<div class="extra" data-key="${e.key}">
    ${e.출처 === '추가'
      ? `<div class="nm"><input type="text" data-f="항목명" value="${esc(e.항목명)}" placeholder="항목명" autocomplete="off"></div>`
      : `<span class="nm">${esc(e.항목명)}</span>`}
    ${부가금액HTML(e)}
    ${e.출처 === '추가' ? `<button type="button" class="del" data-f="del" aria-label="삭제">✕</button>` : ''}
  </div>`).join('');
  $('#extras').querySelectorAll('.extra').forEach((div) => {
    const e = state.부가.find((x) => x.key === div.dataset.key);
    div.querySelectorAll('[data-f]').forEach((el) => {
      const f = el.dataset.f;
      if (f === '금액') el.addEventListener('input', () => { e.금액 = el.value; save(); renderTotals(); });
      else if (f === '금액sel') el.addEventListener('change', () => {
        e.인건비포함 = false; e.금액직접 = false;
        if (el.value === CUSTOM_WAGE) { e.금액직접 = true; }
        else if (el.value === INCLUDED) { e.인건비포함 = true; e.금액 = 0; }
        else { e.금액 = el.value === '' ? '' : Number(el.value); }
        save(); renderExtras(); renderTotals();
        if (e.금액직접) { const inp = $('#extras').querySelector(`.extra[data-key="${e.key}"] input[data-f="금액"]`); if (inp) inp.focus(); }
      });
      else if (f === '항목명') el.addEventListener('input', () => { e.항목명 = el.value; save(); });
      else if (f === 'del') el.addEventListener('click', () => { state.부가 = state.부가.filter((x) => x !== e); save(); renderExtras(); renderTotals(); });
    });
  });
}

const 추가구분글 = { 재시공: '🔁 재시공', AS: '🛠 AS', 추가요청: '➕ 추가' };
function 추가금액글(a) {
  if (a.청구 === '무상') return (a.구분 === 'AS' ? '무상 AS ' : '무상 ') + '0원';
  if (a.청구 === '업체청구') return '업체 청구 ' + won(a.금액);
  return won(a.금액);
}
function renderAddWork() {
  const list = state.추가작업 || [];
  $('#addWorkCard').hidden = !list.length;
  if (!list.length) return;
  $('#addWorkList').innerHTML = list.map((a) => `<label class="aw${a.포함 ? '' : ' off'}${a.청구 === '고객청구' ? '' : ' sub'}" data-id="${esc(a.id)}">
    <input type="checkbox" ${a.포함 ? 'checked' : ''}>
    <span class="aw-nm"><b><span class="aw-tag aw-${a.구분 === 'AS' ? 'as' : a.구분 === '재시공' ? 're' : 'add'}">${추가구분글[a.구분] || a.구분}</span> ${esc(a.품목명)}</b>
      <small>${[a.청구처, a.일자 ? 짧은날짜(a.일자) : '', a.메모].filter(Boolean).map(esc).join(' · ')}</small></span>
    <span class="aw-amt">${추가금액글(a)}</span></label>`).join('') +
    '<p class="aw-hint">기사앱 사장님 보기의 ＋ 추가작업에서 적은 일. 금액·청구는 거기서 고칩니다. 체크를 풀면 이 견적서에서만 빠져요</p>';
  $('#addWorkList').querySelectorAll('.aw input').forEach((cb) => cb.addEventListener('change', () => {
    const id = cb.closest('.aw').dataset.id;
    const a = list.find((x) => x.id === id);
    a.포함 = cb.checked; state.추가포함[id] = cb.checked;
    save(); renderAddWork(); renderTotals();
  }));
}

function renderDues() {
  const box = $('#dues');
  if (!state.미수금.length) {
    box.innerHTML = '<div class="due-empty">못 받은 돈이 있으면 아래 “+ 줄 추가”를 눌러 현장명과 금액을 적어 주세요.</div>';
    return;
  }
  box.innerHTML = state.미수금.map((d) => `<div class="due" data-key="${d.key}">
    <input class="site" type="text" data-f="현장명" value="${esc(d.현장명)}" placeholder="현장명" autocomplete="off">
    <input class="amt" type="number" inputmode="numeric" min="0" step="10000" data-f="금액" value="${d.금액 === '' || d.금액 == null || Number(d.금액) === 0 ? '' : esc(d.금액)}" placeholder="0" autocomplete="off">
    <span class="won">원</span>
    <button type="button" class="del" data-f="del" aria-label="줄 삭제">✕</button>
  </div>`).join('');
  box.querySelectorAll('.due').forEach((div) => {
    const d = state.미수금.find((x) => x.key === div.dataset.key);
    div.querySelectorAll('[data-f]').forEach((el) => {
      const f = el.dataset.f;
      if (f === '현장명') el.addEventListener('input', () => { d.현장명 = el.value; save(); });
      else if (f === '금액') el.addEventListener('input', () => { d.금액 = el.value; save(); renderTotals(); });
      else if (f === 'del') el.addEventListener('click', () => {
        state.미수금 = state.미수금.filter((x) => x !== d); save(); renderDues(); renderTotals();
      });
    });
  });
}

function renderTotals() {
  const r = 계산();
  $('#laborSum').textContent = won(r.인건비);
  // 반품이 끼면 어떻게 계산됐는지 옆에 적는다 (25만 × 8.5품 = 200만 + 13만)
  const 품 = SettleCalc.수(state.품수), 단가 = 품단가값();
  const 반품설명 = (품 - Math.floor(품)) >= 0.5 && 단가 > 0
    ? ` <small>(${Math.floor(품)}품 ${won(Math.floor(품) * 단가)} + 반품 ${won(Math.round(단가 / 2 / 10000) * 10000)})</small>` : '';
  $('#laborAmt').innerHTML = '= ' + won(r.인건비) + 반품설명;
  // 품목 견적이면 품목 금액 전부(인건비 몫 포함) + 직접 추가 줄
  const 시공합 = r.품목 ? r.품목.금액 + (r.자재비 - r.품목.자재비) + r.직접비 : r.자재비 + r.직접비;
  // 품목 견적은 인건비 칸이 없어서 합친 금액만 보였다 (2026-12-01 사장님: 예전처럼 인건비·자재비를 나눠 보이게)
  $('#matSum').innerHTML = won(시공합) + (r.품목 ? '<small class="sum-split">인건비 ' + won(r.인건비) + ' · 자재비 ' + won(시공합 - r.인건비) + '</small>' : '');
  // 부가항목을 하나도 안 골랐으면 금액 대신 '부가항목 없음' 이라고 적는다 (번호 ③④ 는 그대로 둔다)
  $('#extraSum').textContent = r.부가 > 0 || state.부가.some((e) => e.인건비포함) ? won(r.부가) : '부가항목 없음';
  $('#dueSum').textContent = r.미수금 > 0 ? won(r.미수금) : '없음';
  $('#addWorkSum').textContent = '+' + won(r.추가) + (r.업체청구 ? ' · 업체 ' + won(r.업체청구) : '');
  const 필요 = 업체필름() ? 필요필름() : null;
  $('#matSubtotals').innerHTML = (필요 ? `<div class="vf-need"><span>🚚 필요 필름 합계 (업체 제공)</span><b>${필요.합}m</b></div>` : '') +
    r.자재소계.map((s) =>
    `<div><span>${esc(s.자재명)} · ${won(s.단가)}/m × ${s.소모량합}m</span><b>${won(s.금액)}</b></div>`).join('') +
    금액줄들().map((l) => `<div class="add"><span>➕ ${esc(l.품목명 || '이름 없는 품목')}</span><b>${won(금액값(l))}</b></div>`).join('');
  // 합계 아래에 인건비·자재비 (부가·미수금·추가작업은 자재비 쪽이 아니라 따로라 '시공' 몫만 나눠 보인다)
  const 인 = r.인건비, 자 = r.품목 ? 시공합 - r.인건비 : r.자재비 + r.직접비;
  $('#totalAmount').innerHTML = won(r.총액) + (state.부가세별도 !== false ? '<small>부가세 별도</small>' : '') +
    (인 > 0 || 자 > 0 ? '<small class="tot-split">인건비 ' + won(인).replace('원', '') + ' · 자재비 ' + won(자).replace('원', '') + (업체필름() ? ' (업체 필름)' : '') + '</small>' : '');
  $('#publishBtn').disabled = r.총액 <= 0;
}

/* =========================================================================
   입력 이벤트 (인건비 · 전체 자재 · 메모 · 추가 버튼)
   ========================================================================= */
$('#manDays').addEventListener('change', (ev) => { state.품수 = ev.target.value; save(); renderTotals(); });
$('#wageSelect').addEventListener('change', (ev) => {
  state.품단가ID = ev.target.value; save();
  $('#wageCustom').hidden = state.품단가ID !== CUSTOM_WAGE;
  if (state.품단가ID === CUSTOM_WAGE) $('#wageCustom').focus();
  renderTotals();
});
$('#wageCustom').addEventListener('input', (ev) => { state.품단가직접 = ev.target.value; save(); renderTotals(); });
const 금액줄들 = () => state.줄들.filter((l) => l.체크 && is금액줄(l));
// 전체 자재(= 기본 필름)를 바꾸면 모든 항목의 자재가 따라 바뀐다. 줄마다 따로 고친 것도 덮는다
// 🎞 줄의 필름 바꾸기 (11/17 사장님) — m당 단가가 같으면 손으로 고친 견적 금액은 그대로 두고, 단가가 다를 때만 풀어 새 단가로 다시 계산
function 필름바꾸기(l, id) {
  const 전 = 줄필름단가(l);
  l.자재ID = id;
  const 후 = 줄필름단가(l);
  if (l.품목 && l.품목.고침 && 전 !== 후) { l.품목 = Object.assign({}, l.품목); delete l.품목.고침; }
}
function 전체자재로(id) {
  if (!id) return;
  state.전체자재ID = id;
  state.줄들.forEach((l) => 필름바꾸기(l, state.전체자재ID));
  save(); renderLines(); renderFilms(); renderTotals();
}
$('#allMat').addEventListener('change', (ev) => 전체자재로(ev.target.value));
$('#addLineBtn').addEventListener('click', () => {
  // 직접 추가는 대개 실리콘 시공처럼 금액으로 치는 일이라 '금액' 이 기본. 필름이면 줄에서 바꾼다.
  state.줄들.push({ key: 'k' + (keySeq++), 품목명: '', 구역: '직접 추가', 우선순위: 999, 출처: '추가', 종류: '금액', 금액: '', 체크: true,
    길이입력: false, 마스터소모량: 0, 소모량없음: true, 수량: 1, 길이: null, 직접소모량: null, 자재ID: state.전체자재ID });
  save(); renderLines(); renderTotals();
  const last = $('#lines').querySelector('.row:last-child input[data-f="품목명"]');
  if (last) last.focus();
});
$('#addExtraBtn').addEventListener('click', () => {
  state.부가.push({ key: 'e' + (keySeq++), 항목명: '', 금액: '', 출처: '추가' });
  save(); renderExtras();
  const last = $('#extras').querySelector('.extra:last-child input[data-f="항목명"]');
  if (last) last.focus();
});
$('#addDueBtn').addEventListener('click', () => {
  state.미수금.push({ key: 'd' + (keySeq++), 현장명: '', 금액: '' });
  save(); renderDues(); renderTotals();
  const last = $('#dues').querySelector('.due:last-child input[data-f="현장명"]');
  if (last) last.focus();
});
$('#memoText').addEventListener('input', (ev) => { state.메모 = ev.target.value; save(); });
$('#optVat').addEventListener('change', (ev) => { state.부가세별도 = ev.target.checked; save(); renderTotals(); });
$('#optRound').addEventListener('change', (ev) => { state.만원절사 = ev.target.checked; save(); renderTotals(); });
$('#resetBtn').addEventListener('click', () => {
  if (!confirm('입력한 품수·길이·부가 항목을 모두 지우고 처음부터 다시 시작할까요?')) return;
  const 필름 = state.필름 || [];   // 일정 앱에서 받아온 번호는 입력이 아니라 지우지 않는다 (단가는 입력이라 지운다)
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* 무시 */ }
  발행결과 = null;
  mergeSaved();
  state.필름 = 필름; state.필름단가 = {};
  단가표적용(); save(); renderAll();
});
$('#retryBtn').addEventListener('click', loadMaster);
// 입력은 매번 자동 저장되지만, 눌러서 저장한 게 아니면 안심이 안 된다고 하셔서 둔 버튼.
// 발행 코드가 있으면 같이 남겨서 나중에 이 폰에서 다시 열었을 때 마지막 링크를 알 수 있게 한다.
function 명시저장() {
  // 일시는 발행한 시각이다 - 같은 견적서를 다시 저장해도 발행 시각은 그대로 둔다
  if (발행결과) {
    const 전 = state.마지막발행;
    state.마지막발행 = { 견적코드: 발행결과.견적코드, 현장명: 발행결과.현장명,
      일시: 전 && 전.견적코드 === 발행결과.견적코드 && 전.일시 ? 전.일시 : new Date().toISOString() };
  }
  save();
  toast('저장했습니다');
}
$('#saveBtn').addEventListener('click', 명시저장);
$('#pubSave').addEventListener('click', () => { 명시저장(); closePublish(); });

/* =========================================================================
   발행
   ========================================================================= */
function 스냅샷만들기() {
  const 기본 = 품수스냅샷();
  if (state.방식 !== '품목') return 기본;
  // 품목 견적: 작업목록 줄은 품목별 금액(시공품목)으로, 품목(자재 내역)에는 직접 추가 줄만 남긴다
  const r = 계산();
  const 시공품목 = state.줄들.filter((l) => l.체크 && l.출처 === '작업목록').map((l) => {
    const k = 품목금액(l);
    const p = l.품목 || {};
    // 자재명: 품목마다 고른 자재 (11/16 — 기사 앱 품목 옆 필름 번호가 이걸 읽는다)
    return Object.assign({ 구역: l.구역, 품목명: l.품목명, 개수: Number(p.개수) || 1, 금액: k.금액, 인건비: k.인건비, 자재비: k.자재비,
      자재명: 업체필름() ? '' : 자재표[l.자재ID] ? 자재표[l.자재ID].항목명 : '' },
      업체필름() ? { 필름m: (필요필름().목록.find((x) => x.품목명 === l.품목명 && x.구역 === l.구역) || {}).m || 0 } : {},
      is문(l) ? { 시공범위: 시공범위값(l) } : {}, is샤시(l) ? { 샤시종류: SettleRows.샤시표시(l) } : {}, (Number(p.난이도) || 1) !== 1 ? { 난이도: Number(p.난이도) } : {},
      k.단위 === 'm' && k.길이 ? { 길이: k.길이 } : {}, k.고침 ? { 고침: true } : {});
  });
  return Object.assign(기본, {
    방식: '품목',
    인건비: { 방식: '품목', 금액: r.인건비 },
    시공품목: 시공품목,
    품목: 기본.품목.filter((x) => x.구역 === '직접 추가'),
  });
}
function 품수스냅샷() {
  const r = 계산();
  return {
    인건비: { 품수: SettleCalc.수(state.품수), 품단가: 품단가값(), 금액: r.인건비 },
    품목: state.줄들.filter((l) => l.체크).map((l) => is금액줄(l) ? ({
      품목명: String(l.품목명 || '').trim() || '추가 시공', 구역: '직접 추가', 종류: '금액', 금액: 금액값(l), 소모량: 0,
    }) : ({
      품목명: l.품목명, 구역: l.출처 === '추가' ? '직접 추가' : l.구역,
      수량: l.길이입력 ? null : SettleCalc.수(l.수량),
      길이: l.길이입력 ? SettleCalc.수(l.길이) : null,
      소모량: SettleCalc.줄소모량(l),
      자재명: 업체필름() ? '업체 제공' : 자재표[l.자재ID] ? 자재표[l.자재ID].항목명 : '자재 없음',
      ...(is이중창(l) ? { 이중창: true } : {}),
      ...(is문(l) ? { 시공범위: 시공범위값(l) } : {}),
    })),
    자재소계: r.자재소계.map((s) => ({ 자재명: s.자재명, 단가: s.단가, 소모량합: s.소모량합, 금액: s.금액 })),
    부가: state.부가.filter((e) => e.인건비포함 || Math.round(SettleCalc.수(e.금액)) !== 0)
      .map((e) => Object.assign({ 항목명: e.항목명 || '기타', 금액: e.인건비포함 ? 0 : Math.round(SettleCalc.수(e.금액)) }, e.인건비포함 ? { 비고: '인건비 포함' } : {})),
    미수금: state.미수금.filter((d) => Math.round(SettleCalc.수(d.금액)) !== 0)
      .map((d) => ({ 현장명: String(d.현장명 || '').trim() || '현장 미기재', 금액: Math.round(SettleCalc.수(d.금액)) })),
    추가작업: (state.추가작업 || []).filter((a) => a.포함).map((a) => ({ 품목명: a.품목명, 구분: a.구분, 청구: a.청구, 청구처: a.청구처, 메모: a.메모, 금액: a.금액, 일자: a.일자 })),
    ...(업체필름() ? { 업체필름: true, 필요필름: 필요필름() } : {}),
    합계: { 인건비: r.인건비, 자재비: r.자재비, 직접비: r.직접비, 부가: r.부가, 추가: r.추가, 업체청구: r.업체청구, 미수금: r.미수금, 시공대금: r.시공대금, 총액: r.총액 },
  };
}

function openPublish() {
  const r = 계산();
  // 품목 견적이면 작업목록 줄은 품목 금액으로 보고, 자재·소모량 검사는 직접 추가 줄만
  const 검사줄 = state.방식 === '품목' ? state.줄들.filter((l) => l.출처 !== '작업목록') : state.줄들;
  if (state.방식 === '품목' && r.품목 && r.품목.문제줄.length) {
    alert('금액이 정해지지 않은 품목이 있습니다:\n\n' + r.품목.문제줄.map((n) => '· ' + n).join('\n') +
      '\n\n줄의 [금액 넣기] 를 눌러 금액을 적거나, 길이·필름 m 를 골라 주세요. (넣지 않을 품목은 체크를 빼세요)');
    return;
  }
  const 자재없음 = 업체필름() ? [] : SettleCalc.자재없음줄(검사줄, 자재표);
  if (자재없음.length) {
    alert('자재가 정해지지 않은 품목이 있습니다:\n\n' + 자재없음.map((l) => '· ' + l.품목명).join('\n') + '\n\n줄의 자재를 골라 주세요.');
    return;
  }
  const 이름없음 = 금액줄들().filter((l) => !String(l.품목명 || '').trim());
  if (이름없음.length) { alert('직접 추가한 품목 중 품목명이 비어 있는 줄이 있습니다.\n품목명(예: 실리콘 시공)을 적어 주세요.'); return; }
  const 영원 = 금액줄들().filter((l) => 금액값(l) === 0);
  if (영원.length && !confirm('금액이 0원인 추가 품목이 있습니다 (' + 영원.map((l) => l.품목명).join(', ') + ').\n그래도 발행할까요?')) return;
  const 영 = 검사줄.filter((l) => l.체크 && !is금액줄(l) && SettleCalc.줄소모량(l) === 0);
  if (영.length && !confirm('소모량이 0m 인 품목이 ' + 영.length + '개 있습니다 (' +
      영.slice(0, 5).map((l) => l.품목명).join(', ') + (영.length > 5 ? ' …' : '') +
      ').\n' + (업체필름() ? '필요 필름 m 에 안 들어갑니다.' : '자재비 0원으로 견적서에 나갑니다.') + ' 그래도 발행할까요?')) return;
  $('#pubSummary').innerHTML =
    `<div><span>인건비</span><span>${won(r.인건비)}</span></div>` +
    `<div><span>자재비${업체필름() ? ' (🚚 업체 필름 ' + 필요필름().합 + 'm)' : ''}</span><span>${won(r.자재비)}</span></div>` +
    금액줄들().map((l) => `<div><span>${esc(l.품목명)}</span><span>${won(금액값(l))}</span></div>`).join('') +
    `<div><span>부가 항목</span><span>${r.부가 > 0 ? won(r.부가) : '없음'}</span></div>` +
    (r.미수금 > 0 ? `<div><span>미수금</span><span>${won(r.미수금)}</span></div>` : '') +
    `<div class="tot"><span>합계${state.부가세별도 !== false ? ' (부가세 별도)' : ''}</span><span>${won(r.총액)}</span></div>`;
  // 머리: 현장명 · 지금 발행하면 찍힐 날짜·시각 · 이 폰에서 지난번에 발행한 것
  $('#pubSite').textContent = (MASTER && MASTER.현장 && MASTER.현장.현장명) || '';
  $('#pubWhen').innerHTML = '발행 <b>' + esc(발행시각글(new Date())) + '</b>';
  const 지난 = state.마지막발행;
  const 지난시각 = 지난 && 지난.일시 ? new Date(지난.일시) : null;
  $('#pubLast').hidden = !(지난 && 지난.견적코드 && 지난시각 && !isNaN(지난시각));
  if (!$('#pubLast').hidden) $('#pubLast').textContent = '지난번 발행 ' + 발행시각글(지난시각, true) + ' · /s/' + 지난.견적코드;
  $('#pubBefore').hidden = false;
  $('#pubAfter').hidden = true;
  $('#doPublish').disabled = false;
  $('#doPublish').textContent = '발행하기';
  $('#pubBack').hidden = false;
  $('#pubSheet').hidden = false;
}
// '2026.11.16 (월) 오후 3:24' · 짧게(짧음=true) '11/14 (금) 오전 10:02'
function 발행시각글(d, 짧음) {
  const 요일 = '일월화수목금토'[d.getDay()];
  const h = d.getHours(), m = d.getMinutes();
  const 때 = (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + String(m).padStart(2, '0');
  const 날 = 짧음 ? (d.getMonth() + 1) + '/' + d.getDate() : d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  return 날 + ' (' + 요일 + ') ' + 때;
}
function closePublish() { $('#pubBack').hidden = true; $('#pubSheet').hidden = true; }
$('#publishBtn').addEventListener('click', openPublish);
$('#pubClose').addEventListener('click', closePublish);
$('#pubBack').addEventListener('click', closePublish);

$('#doPublish').addEventListener('click', async () => {
  const btn = $('#doPublish');
  btn.disabled = true; btn.textContent = '발행 중…';
  const 스냅샷 = 스냅샷만들기();
  try {
    const res = await fetch(CONFIG.publishUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        현장ID, 현장명: MASTER.현장.현장명, 스냅샷, 총액: 스냅샷.합계.총액,
        부가세_별도표기: state.부가세별도 !== false, 메모: state.메모 || '',
      }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (!j || !j.견적코드) throw new Error('견적코드 없음');
    발행결과 = { 견적코드: j.견적코드, 현장명: MASTER.현장.현장명 };
    // 실제 발행 시각을 남긴다 (다음에 시트를 열면 '지난번 발행' 으로 보인다)
    const 지금 = new Date();
    state.마지막발행 = { 견적코드: j.견적코드, 현장명: MASTER.현장.현장명, 일시: 지금.toISOString() };
    save();
    $('#pubWhen').innerHTML = '발행됨 <b>' + esc(발행시각글(지금)) + '</b>';
    $('#pubLast').hidden = true;
    $('#pubLink').textContent = 링크();
    $('#pubBefore').hidden = true;
    $('#pubAfter').hidden = false;
  } catch (e) {
    btn.disabled = false; btn.textContent = '발행하기';
    toast('발행에 실패했습니다. 통신 상태를 확인해 주세요.');
  }
});

/* 한글을 base64url 로 (quote_pro.js 와 같은 방식). Edge Function 이 ?n= 을 읽어 카톡 카드 제목을 만든다. */
function b64u(글) {
  const bytes = new TextEncoder().encode(글);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).split('+').join('-').split('/').join('_').split('=').join('');
}
/* 복사하는 주소 끝에 매번 다른 k= 를 붙인다 (12/16, sitenote 링크 복사와 같은 꼴).
   카톡은 한 번 읽은 주소의 미리보기를 오래 기억해서, 처음 읽다 실패하면 같은 주소는 제목 없이 주소만 나왔다. */
function 새주소(u) {
  return u ? u + (u.includes('?') ? '&' : '?') + 'k=' + Date.now().toString(36).slice(-5) : u;
}
/* 발행 시각 → 링크 ?a=MMDDHHmm. 카톡 카드 둘째 줄 '12/15 20:38 발행' 에 쓴다 (partner-og.js, 12/16) */
function 발행a(때) {
  const d = new Date(때);
  if (isNaN(d)) return '';
  const p2 = (n) => String(n).padStart(2, '0');
  return p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes());
}
function 링크() {
  if (!발행결과) return '';
  const p = new URLSearchParams();
  if (발행결과.현장명) p.set('n', b64u(발행결과.현장명));
  const 지난 = state.마지막발행;
  const a = 지난 && 지난.견적코드 === 발행결과.견적코드 && 지난.일시 ? 발행a(지난.일시) : '';
  if (a) p.set('a', a);
  const qs = p.toString();
  return location.origin + '/s/' + 발행결과.견적코드 + (qs ? '?' + qs : '');
}
async function copy(text) {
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
// 📄 [현장관리자 앱에 적용]·[일정 앱에 적용] (11/17) — 두 앱은 다른 주소(github.io)라 그 앱을 열면서 주소에 견적코드를 실어 보낸다.
// 관리자 앱: #site=<현장업무 id>&quote=s:<코드> (일정 앱의 [현장업무 열기] 와 같은 꼴) · 일정 앱: #applyquote=<현장업무 id>:s:<코드>
const ADMIN_APP = 'https://jayunsu22.github.io/autoblog/admin.html';
const SITE_APP = 'https://jayunsu22.github.io/sitenote/';
function 적용열기(앱) {
  if (!발행결과 || !발행결과.견적코드) { toast('먼저 발행해 주세요'); return; }
  if (!/^rec[A-Za-z0-9]+$/.test(현장ID)) { toast('이 견적은 현장업무와 이어져 있지 않아 적용할 수 없습니다'); return; }
  const code = 's:' + 발행결과.견적코드;
  const u = 앱 === 'admin' ? ADMIN_APP + '#site=' + 현장ID + '&quote=' + code : SITE_APP + '#applyquote=' + 현장ID + ':' + code;
  const w = window.open(u, '_blank');
  if (!w) location.href = u;
}
$('#copyLink').addEventListener('click', async () => {
  toast((await copy(새주소(링크()))) ? '링크를 복사했습니다' : '복사에 실패했습니다. 링크를 길게 눌러 복사해 주세요.');
});
$('#shareLink').addEventListener('click', async () => {
  const u = 새주소(링크());
  if (navigator.share) {
    try { await navigator.share({ title: 발행결과.현장명 + ' 정산 견적서', url: u }); } catch (e) { /* 취소 */ }
  } else {
    toast((await copy(u)) ? '이 브라우저는 공유창이 없어 링크를 복사했습니다' : '복사에 실패했습니다.');
  }
});
$('#openLink').addEventListener('click', () => { const u = 링크(); if (u) window.open(u, '_blank', 'noopener'); });

/* =========================================================================
   ⚙ 단가 설정 모달
   ========================================================================= */
let setTab = '자재단가';
let setRows = [];     // 단가표 편집 사본: { id|null, 항목명, 구분, 단가, 순서, 사용여부, _del, _orig }
let setItems = [];    // 시공품목 소모량 편집 사본: { id, 품목명, 구역, 자재소모량, 길이입력, _orig }

function openSettings() {
  setRows = (MASTER.단가표 || []).map((r) => Object.assign({ _del: false, _orig: JSON.stringify([r.항목명, r.구분, r.단가, r.순서, r.사용여부]) }, r));
  setItems = (MASTER.시공품목 || []).map((m) => Object.assign({ _orig: JSON.stringify([m.자재소모량, m.길이입력]) }, m))
    .sort((a, b) => {
      const ea = a.자재소모량 == null ? 0 : 1, eb = b.자재소모량 == null ? 0 : 1;   // 값 없는 품목이 위로
      if (ea !== eb) return ea - eb;
      const za = 구역정렬키(a.구역), zb = 구역정렬키(b.구역);
      if (za !== zb) return za - zb;
      return (a.우선순위 ?? 999) - (b.우선순위 ?? 999);
    });
  renderSettingsTab();
  $('#setBack').hidden = false;
  $('#setSheet').hidden = false;
}
function closeSettings() { $('#setBack').hidden = true; $('#setSheet').hidden = true; }

function renderSettingsTab() {
  document.querySelectorAll('#setSheet .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === setTab));
  const body = $('#setBody');
  $('#setAddBtn').hidden = setTab === '소모량';
  if (setTab === '소모량') {
    $('#setHint').textContent = '품목 1개당(세트/개) 필름 소모량. "길이 입력"을 켜면 견적 화면에서 길이(m)를 받아 1m당 소모량으로 계산합니다. 값이 없는 품목이 위에 옵니다.';
    body.innerHTML = setItems.map((m, i) => `<div class="srow${m.자재소모량 == null ? ' empty' : ''}" data-i="${i}">
      <span class="lbl">${esc(m.품목명)}<small>${esc(m.구역)}</small></span>
      <input class="price" type="number" inputmode="decimal" min="0" step="0.1" data-f="자재소모량" value="${m.자재소모량 == null ? '' : esc(m.자재소모량)}" placeholder="m">
      <span class="unit">${m.길이입력 ? 'm/m' : 'm/개'}</span>
      <input class="chk" type="checkbox" data-f="길이입력"${m.길이입력 ? ' checked' : ''}><span class="chklbl">길이</span>
    </div>`).join('');
    body.querySelectorAll('.srow').forEach((div) => {
      const m = setItems[+div.dataset.i];
      div.querySelector('[data-f="자재소모량"]').addEventListener('input', (ev) => { m.자재소모량 = ev.target.value === '' ? null : ev.target.value; div.classList.toggle('empty', m.자재소모량 == null); });
      div.querySelector('[data-f="길이입력"]').addEventListener('change', (ev) => { m.길이입력 = ev.target.checked; div.querySelector('.unit').textContent = m.길이입력 ? 'm/m' : 'm/개'; });
    });
    return;
  }
  const 구분들 = setTab === '자재단가' ? ['자재단가'] : ['부가항목'];
  $('#setHint').textContent = setTab === '자재단가'
    ? '필름 자재별 m당 단가. 견적 화면에서 줄마다 골라 씁니다. 사용을 끄면 목록에서 숨겨집니다.'
    : '부가항목의 단가는 견적 화면에 미리 채워지는 기본 금액(0이면 빈칸).';
  const H = [];
  구분들.forEach((g) => {
    // 품단가·부가항목 탭은 종류가 둘이라 그룹마다 자기 '+ 추가' 를 둔다 (prompt 로 종류를 묻지 않는다)
    if (구분들.length > 1) H.push(`<div class="sgroup">${esc(g)}<button type="button" class="sadd" data-add="${esc(g)}">+ ${esc(g)} 추가</button></div>`);
    setRows.forEach((r, i) => {
      if (r.구분 !== g) return;
      H.push(`<div class="srow${r._del ? ' gone' : ''}" data-i="${i}">
        <input class="name" type="text" data-f="항목명" value="${esc(r.항목명)}" placeholder="항목명" autocomplete="off">
        <input class="price" type="number" inputmode="numeric" min="0" step="${g === '자재단가' ? 500 : 1000}" data-f="단가" value="${esc(r.단가)}" autocomplete="off">
        <span class="unit">${g === '자재단가' ? '원/m' : '원'}</span>
        <button type="button" class="sw${r.사용여부 ? '' : ' off'}" data-f="사용여부" aria-label="사용 여부"></button>
        <button type="button" class="del" data-f="del" aria-label="삭제">✕</button>
      </div>`);
    });
  });
  body.innerHTML = H.join('');
  body.querySelectorAll('.sadd').forEach((b) => b.addEventListener('click', () => 설정줄추가(b.dataset.add)));
  body.querySelectorAll('.srow').forEach((div) => {
    const r = setRows[+div.dataset.i];
    div.querySelector('[data-f="항목명"]').addEventListener('input', (ev) => { r.항목명 = ev.target.value; });
    div.querySelector('[data-f="단가"]').addEventListener('input', (ev) => { r.단가 = ev.target.value; });
    div.querySelector('[data-f="사용여부"]').addEventListener('click', (ev) => { r.사용여부 = !r.사용여부; ev.target.classList.toggle('off', !r.사용여부); });
    div.querySelector('[data-f="del"]').addEventListener('click', () => {
      if (r.구분 === '자재단가' && state.줄들.some((l) => l.체크 && l.자재ID === r.id) &&
          !confirm('지금 견적에서 쓰고 있는 자재입니다. 지우면 그 줄들이 "자재 없음"으로 바뀝니다. 지울까요?')) return;
      r._del = true; div.classList.add('gone');
    });
  });
}
document.querySelectorAll('#setSheet .tabs button').forEach((b) => b.addEventListener('click', () => { setTab = b.dataset.tab; renderSettingsTab(); }));
function 설정줄추가(구분) {
  const 순서 = setRows.filter((r) => r.구분 === 구분 && !r._del).length + 1;
  setRows.push({ id: null, 항목명: '', 구분, 단가: 0, 순서, 사용여부: true, _del: false, _orig: '' });
  renderSettingsTab();
  // 방금 넣은 줄(그 종류의 마지막 줄)에 포커스
  const rows = [...$('#setBody').querySelectorAll('.srow')].filter((d) => setRows[+d.dataset.i].구분 === 구분);
  const last = rows[rows.length - 1] && rows[rows.length - 1].querySelector('input.name');
  if (last) last.focus();
}
$('#setAddBtn').addEventListener('click', () => 설정줄추가(setTab === '자재단가' ? '자재단가' : '부가항목'));
$('#settingsBtn').addEventListener('click', openSettings);
$('#setClose').addEventListener('click', closeSettings);
$('#setBack').addEventListener('click', closeSettings);

$('#setSave').addEventListener('click', async () => {
  const norm = (r) => ({ 항목명: String(r.항목명 || '').trim(), 구분: r.구분, 단가: Math.round(SettleCalc.수(r.단가)), 순서: SettleCalc.수(r.순서) || 999, 사용여부: !!r.사용여부 });
  const body = { 단가표: { create: [], update: [], delete: [] }, 품목소모량: [] };
  setRows.forEach((r) => {
    if (r._del) { if (r.id) body.단가표.delete.push(r.id); return; }
    const n = norm(r);
    if (!n.항목명) return;   // 이름 없는 새 줄은 무시
    if (!r.id) body.단가표.create.push(n);
    else if (JSON.stringify([n.항목명, n.구분, n.단가, n.순서, n.사용여부]) !== r._orig) body.단가표.update.push(Object.assign({ id: r.id }, n));
  });
  setItems.forEach((m) => {
    const v = m.자재소모량 == null || m.자재소모량 === '' ? null : Math.round(SettleCalc.수(m.자재소모량) * 10) / 10;
    if (JSON.stringify([v, !!m.길이입력]) !== m._orig) body.품목소모량.push({ id: m.id, 자재소모량: v === null ? '' : v, 길이입력: !!m.길이입력 });
  });
  const n = body.단가표.create.length + body.단가표.update.length + body.단가표.delete.length + body.품목소모량.length;
  if (!n) { toast('바뀐 내용이 없습니다'); closeSettings(); return; }

  const btn = $('#setSave');
  btn.disabled = true; btn.textContent = '저장 중…';
  try {
    const res = await fetch(CONFIG.settingsUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.success) throw new Error((j && j.errors && j.errors.join(' / ')) || ('HTTP ' + res.status));
    closeSettings();
    toast('저장했습니다. 다시 불러오는 중…');
    await loadMaster();
  } catch (e) {
    toast('저장에 실패했습니다: ' + (e.message || '통신 오류'));
  } finally {
    btn.disabled = false; btn.textContent = '저장';
  }
});

/* =========================================================================
   시작
   ========================================================================= */
(async function boot() {
  if (!현장ID) {
    status('관리자 앱의 현장 카드에서 [💰 현장견적] 버튼으로 열어 주세요.', false);
    return;
  }
  await 잠금확인();
  await loadMaster();
})();

/* =========================================================================
   품목 견적 (2026-11-12)
   사장님: 품수 견적처럼 문틀·문짝(시공범위)을 고르고, 금액은 방문견적처럼 품목마다 나오게.
   - 줄 = 정산 작업목록 줄 그대로 (체크·시공범위는 품수 견적과 같이 쓴다). 품목 견적에만 있는 값은 l.품목.
   - 금액 = 견적요청·방문견적과 같은 표(request-master 의 품목정보) 계산 × 개수 (settle_items.js).
     필름 단가는 그 줄 자재(없으면 전체 자재) 단가.
   - 초록 금액을 누르면 방문견적과 같은 금액 창(합계 · 합계 고정 · 인건비/자재비 · 원래 금액으로).
   ========================================================================= */
const REQ_MASTER_URL = 'https://primary-production-a6fa.up.railway.app/webhook/request-master';
const REQ_MASTER_LS = 'quote_req_master_v1';    // 견적요청 화면과 같은 캐시 (같은 주소라 같이 쓴다)
const REQ_FIXED_LS = 'quote_req_fixed_v1';      // 견적요청에서 표에 없는 품목에 정해 둔 단가
let 단가M = null;
const 난이도선택지 = [1.0, 1.1, 1.2, 1.3, 1.5];
// 길이 (11/15 사장님): 1~10m 는 0.5m 간격, 11~25m 는 1m 간격 — 목록 줄과 금액 창이 같이 쓴다
const 품목길이선택지 = Array.from({ length: 19 }, (_, i) => 1 + i / 2).concat(Array.from({ length: 15 }, (_, i) => 11 + i));
const 품목m선택지 = Array.from({ length: 14 }, (_, i) => (i + 1) / 2);      // 0.5 ~ 7m

function 품목표() { return (단가M && 단가M.품목정보) || []; }
function 품목고정() { try { return JSON.parse(localStorage.getItem(REQ_FIXED_LS) || '{}') || {}; } catch (e) { return {}; } }
function 줄필름단가(l) {
  if (업체필름()) return 0;   // 🚚 업체 필름 — 품목 금액에 필름값 안 넣음 (화면 줄·견적서 품목 금액 모두)
  const z = 자재표[l.자재ID] || 자재표[state.전체자재ID];
  return z ? SettleCalc.수(z.단가) : null;
}
function 길이목록(v) { return v != null && !품목길이선택지.includes(v) ? 품목길이선택지.concat([v]).sort((a, b) => a - b) : 품목길이선택지; }
function 품목금액(l) { return SettleItems.줄금액(l, 품목표(), 품목고정(), 줄필름단가(l)); }

// 개수·난이도·m·길이를 바꾸면 고친 금액은 풀린다 (방문견적과 같다 - 새 조건의 자동 금액부터 다시)
function 품목값(l, 바꿀) {
  l.품목 = Object.assign({}, l.품목 || {}, 바꿀);
  delete l.품목.고침;
  save(); 줄다시그리기(l); renderTotals();
}

function 품목줄HTML(l) {
  const p = l.품목 || {};
  const r = l.체크 ? 품목금액(l) : null;
  let 금액칸;
  if (!l.체크) 금액칸 = '<span class="iamt off">—</span>';
  else if (r.문제 === '단가없음') 금액칸 = '<button type="button" class="iamt none" data-f="amt">금액 넣기</button>';
  else if (r.문제) 금액칸 = `<span class="iamt none">${r.문제 === 'm없음' ? '필름 m 고르기' : '길이 고르기'}</span>`;
  else 금액칸 = `<button type="button" class="iamt" data-f="amt">${r.고침 ? '<span class="fixed">고침</span>' : ''}${won(r.금액)}` +
    `<small>인건비 ${won(r.인건비)} 자재비 ${won(r.자재비)}</small></button>`;
  let ctl = '';
  // 단가표에 없어 금액을 적은 품목은 개수·난이도·m 가 금액에 안 들어가므로 칸을 두지 않는다
  if (l.체크 && r.문제 !== '단가없음' && !(r.고침 && !r.자동)) {
    const 개수 = Number(p.개수) || 1, 난 = Number(p.난이도) || 1;
    let 길이칸;
    if (r.단위 === 'm') {
      const v = r.길이 == null ? null : Number(r.길이);
      const 목록 = 길이목록(v);
      길이칸 = `<select class="plen${v == null ? ' need' : ''}" data-f="plen" aria-label="길이"><option value="">길이</option>` +
        목록.map((n) => `<option value="${n}"${n === v ? ' selected' : ''}>길이 ${n}m</option>`).join('') + '</select>';
    } else if (r.문제 === 'm없음' || 시공범위값(l) === '문선만 시공') {
      const v = p.m == null ? null : Number(p.m);
      길이칸 = `<select class="plen${v == null ? ' need' : ''}" data-f="pm" aria-label="필름 m"><option value="">필름 m</option>` +
        품목m선택지.map((n) => `<option value="${n}"${n === v ? ' selected' : ''}>필름 ${n}m</option>`).join('') + '</select>';
    } else {
      길이칸 = `<span class="fm">필름 ${r.필름m}m</span>`;
    }
    ctl = `<div class="ctl">` +
      `<div class="qty"><button type="button" data-f="q-" aria-label="줄이기">−</button>` +
      `<input type="number" inputmode="numeric" min="1" data-f="개수" value="${개수}" aria-label="개수" autocomplete="off">` +
      `<button type="button" data-f="q+" aria-label="늘리기">+</button></div>` +
      `<select class="diff${난 > 1 ? ' up' : ''}" data-f="난이도" aria-label="난이도">` +
        난이도선택지.map((d) => `<option value="${d}"${d === 난 ? ' selected' : ''}>난이도 ${d.toFixed(1)}</option>`).join('') + '</select>' +
      길이칸 + `</div>` +
      // 🎞 품목마다 필름 번호 (11/17 사장님) — 고르면 그 필름 단가로 자재비가 다시 계산되고, 견적서에 필름 번호가 나온다
      (자재목록().length ? `<div class="ctl pfilm"><span class="pfilm-l">필름</span><select class="mat${자재표[l.자재ID] ? '' : ' none'}" data-f="자재ID" aria-label="필름">${자재옵션(l.자재ID)}</select>` +
        `<span class="pfilm-p">${자재표[l.자재ID] ? won(줄필름단가(l)) + '/m' : ''}</span></div>` : '');
  }
  const 문제 = l.체크 && r.문제;
  return `<div class="row item ${l.체크 ? 'on' : 'off'}${문제 ? ' warn' : ''}" data-key="${l.key}">
    <input type="checkbox" data-f="체크"${l.체크 ? ' checked' : ''}>
    <div class="nm">${esc(l.품목명)}</div>
    ${금액칸}
    ${l.체크 && is문(l) ? 시공범위HTML(l) : ''}
    ${l.체크 && is샤시(l) ? 샤시종류HTML(l) : ''}
    ${ctl}
    ${l.체크 && r.문제 === '단가없음' ? '<div class="hint warn-t">단가표에 없는 품목 — [금액 넣기] 를 눌러 적어 주세요</div>' : ''}
  </div>`;
}

/* 품수 견적 / 품목 견적 전환. 인건비 칸은 품목 견적에서 숨기고, 자재비 칸 제목·번호를 바꾼다 */
function 방식그리기() {
  const 품목방식 = state.방식 === '품목';
  document.querySelectorAll('#settleMode button').forEach((b) => {
    const on = b.dataset.m === (품목방식 ? '품목' : '품수');
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $('#laborCard').hidden = 품목방식;
  $('#matTitle').textContent = 품목방식 ? '① 시공 품목' : '② 자재비';
  document.querySelectorAll('h2 .no').forEach((n, k) => { n.textContent = 품목방식 ? ['②', '③'][k] : ['③', '④'][k]; });
  const rule = $('#itemRule');
  if (rule) rule.hidden = !품목방식;
}
document.querySelectorAll('#settleMode button').forEach((b) => b.addEventListener('click', () => {
  const m = b.dataset.m === '품목' ? '품목' : '품수';
  if (state.방식 === m) return;
  state.방식 = m;
  save();
  방식그리기(); renderLines(); renderTotals();
  if (m === '품목' && !품목표().length) toast('품목 단가표를 불러오는 중입니다…');
}));

async function 단가표받기() {
  try { const c = JSON.parse(localStorage.getItem(REQ_MASTER_LS) || 'null'); if (c && Array.isArray(c.품목정보)) 단가M = c; } catch (e) { /* 없으면 받는다 */ }
  if (단가M && state.방식 === '품목') { renderLines(); renderTotals(); }
  try {
    const res = await fetch(REQ_MASTER_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (!j || !Array.isArray(j.품목정보) || !j.품목정보.length) throw new Error('빈 응답');
    const 바뀜 = JSON.stringify(j.품목정보) !== JSON.stringify(품목표());
    단가M = j;
    try { localStorage.setItem(REQ_MASTER_LS, JSON.stringify(j)); } catch (e) { /* 저장 못 해도 이번엔 쓴다 */ }
    if (바뀜 && state.방식 === '품목') { renderLines(); renderTotals(); }
  } catch (e) {
    if (!단가M && state.방식 === '품목') toast('품목 단가표를 못 받았습니다. 통신 상태를 확인해 주세요.');
  }
}

/* ---------- 금액 고치기 창 (quote_pro.js 금액고치기 와 같은 동작) ---------- */
let 금액창 = null;   // { l, 자동: {금액, 인건비} | null }

function 금액창열기(l) {
  const r = 품목금액(l);
  금액창 = { l: l, 자동: r.자동, 길이: r.단위 === 'm' && r.길이 != null ? Number(r.길이) : null };
  $('#amtTitle').textContent = '‘' + l.품목명 + '’ 금액';
  금액창안내(r.자동);
  // 📏 m 로 견적 내는 품목 (신발장·싱크대 등, 11/15) — 합계 위에서 길이를 고르면 m당 단가로 다시 계산
  const 길이줄 = $('#amtLenRow');
  if (길이줄) {
    길이줄.hidden = 금액창.길이 == null;
    if (금액창.길이 != null) {
      $('#amtLen').innerHTML = 길이목록(금액창.길이).map((n) => `<option value="${n}"${n === 금액창.길이 ? ' selected' : ''}>${n}m</option>`).join('');
      금액창m당(r.자동, 금액창.길이);
    }
  }
  const 빈 = !!r.문제;
  $('#amtWage').value = 빈 ? '' : QuoteCalc.금액포맷(String(r.인건비));
  $('#amtMat').value = 빈 ? '' : QuoteCalc.금액포맷(String(r.자재비));
  $('#amtTotal').value = 빈 ? '' : QuoteCalc.금액포맷(String(r.금액));
  $('#amtReset').hidden = !r.고침 || !r.자동;
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.remove('minus'));
  $('#amtBack').hidden = false;
  $('#amtSheet').hidden = false;
  $('#amtSheet').scrollTop = 0;
  금액창맞추기();
  // 📏 길이로 견적 내는 품목은 길이만 고르고 [확인] 하는 일이 많아 자판을 바로 띄우지 않는다 (11/17 — 자판이 [확인]을 가렸다)
  if (금액창.길이 != null) return;
  const inp = $('#amtTotal');
  inp.focus();
  inp.setSelectionRange(inp.value.length, inp.value.length);
}
// 📱 자판이 올라오면 창을 자판 위에 맞추고 넘치면 창 안에서 밀어 보게 — [취소]·[확인] 줄은 창 아래에 붙어 있다 (11/17)
function 금액창맞추기() {
  const sh = $('#amtSheet');
  if (!sh || sh.hidden) return;
  const vv = window.visualViewport;
  if (!vv) return;
  const 가림 = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  sh.style.bottom = 가림 + 'px';
  sh.style.maxHeight = Math.max(240, vv.height - 12) + 'px';
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', 금액창맞추기);
  window.visualViewport.addEventListener('scroll', 금액창맞추기);
}
function 금액창안내(자동) {
  const 길 = 금액창 && 금액창.길이 != null ? '길이 ' + 금액창.길이 + 'm · ' : '';
  $('#amtOrig').textContent = 자동
    ? '자동 계산 ' + won(자동.금액) + ' (' + 길 + '인건비 ' + won(자동.인건비) + ' · 자재비 ' + won(자동.금액 - 자동.인건비) + ')'
    : '단가표에 없는 품목입니다 — 금액을 적어 주세요';
}
function 만글(n) { return String(Math.round(n / 100) / 100) + '만'; }
function 금액창m당(자동, 길이) {
  const el = $('#amtPerM');
  if (!el) return;
  if (!자동 || !길이) { el.innerHTML = ''; return; }
  const 금 = 자동.금액 / 길이, 인 = 자동.인건비 / 길이;
  el.innerHTML = '1m당 <b>' + won(Math.round(금)) + '</b><br>인건비 ' + 만글(인) + ' · 자재비 ' + 만글(금 - 인);
}
// 길이를 바꾸면 고친 금액은 버리고 새 길이의 자동 금액으로 다시 채운다 (확인을 눌러야 저장)
function 금액창길이(n) {
  const c = 금액창;
  if (!c) return;
  c.길이 = n;
  const r = SettleItems.줄금액(Object.assign({}, c.l, { 품목: Object.assign({}, c.l.품목 || {}, { 길이: n, 고침: undefined }) }), 품목표(), 품목고정(), 줄필름단가(c.l));
  c.자동 = r.자동;
  금액창안내(r.자동);
  금액창m당(r.자동, n);
  if (!r.문제) {
    $('#amtWage').value = QuoteCalc.금액포맷(String(r.인건비));
    $('#amtMat').value = QuoteCalc.금액포맷(String(r.자재비));
    $('#amtTotal').value = QuoteCalc.금액포맷(String(r.금액));
  }
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.remove('minus'));
  ['#amtTotal', '#amtWage', '#amtMat'].forEach((id) => { const e = $(id); e.classList.remove('amt-flash'); void e.offsetWidth; e.classList.add('amt-flash'); });
}
function 금액창값() {
  const 칸 = (id) => { const v = QuoteCalc.금액파싱($(id).value); return isFinite(v) ? v : 0; };
  const 인건비 = 칸('#amtWage'), 자재비 = 칸('#amtMat');
  return { 금액: 인건비 + 자재비, 인건비: 인건비, 자재비: 자재비 };
}
// 인건비·자재비 중 하나를 고쳤을 때. [합계 고정] 이면 합계는 그대로, 다른 칸 = 합계 − 고친 칸. 아니면 합계 = 둘의 합
function 금액창합계(고친칸) {
  if (!금액창) return;
  const 다른칸 = 고친칸 === '#amtWage' ? '#amtMat' : 고친칸 === '#amtMat' ? '#amtWage' : null;
  if (다른칸 && $('#amtLock').checked) {
    const 합 = QuoteCalc.금액파싱($('#amtTotal').value);
    const 고 = QuoteCalc.금액파싱($(고친칸).value);
    $(다른칸).value = QuoteCalc.금액포맷(String((isFinite(합) ? 합 : 0) - (isFinite(고) ? 고 : 0)));
  } else {
    $('#amtTotal').value = QuoteCalc.금액포맷(String(금액창값().금액));
  }
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.toggle('minus', 금액창값()[id === '#amtWage' ? '인건비' : '자재비'] < 0));
}
// 합계를 고치면 자동 계산 비율로 인건비·자재비를 나눈다 (단가표에 없는 품목이면 전부 인건비)
function 금액창나눔() {
  if (!금액창) return;
  const 합 = QuoteCalc.금액파싱($('#amtTotal').value);
  const 자 = 금액창.자동;
  const 나눔 = QuoteCalc.금액나누기(isFinite(합) ? 합 : 0, 자 ? 자.인건비 : null, 자 ? 자.금액 : 0);
  const 인 = 나눔.인건비 == null ? 나눔.금액 : 나눔.인건비;
  const 칸 = (v) => (isFinite(합) ? QuoteCalc.금액포맷(String(v)) : '');
  $('#amtWage').value = 칸(인);
  $('#amtMat').value = 칸(나눔.금액 - 인);
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.remove('minus'));
}
function 금액창닫기() { $('#amtBack').hidden = true; $('#amtSheet').hidden = true; 금액창 = null; }
function 금액창적용(되돌리기) {
  const c = 금액창;
  if (!c) return;
  const l = c.l;
  l.품목 = Object.assign({}, l.품목 || {});
  if (c.길이 != null && Number(l.품목.길이) !== c.길이) l.품목.길이 = c.길이;
  if (되돌리기) delete l.품목.고침;
  else {
    const v = 금액창값();
    // 새 길이의 자동 금액 그대로면 '고침' 이 아니다 (목록 줄의 개수·난이도 칸이 그대로 살아 있게)
    if (c.자동 && v.금액 === c.자동.금액 && v.인건비 === c.자동.인건비) { delete l.품목.고침; 금액창닫기(); save(); 줄다시그리기(l); renderTotals(); return; }
    // 다 비우고 확인하면 고침 없음 (단가표 금액으로)
    if (!isFinite(QuoteCalc.금액파싱($('#amtTotal').value)) && !v.금액) delete l.품목.고침;
    else l.품목.고침 = { 금액: v.금액, 인건비: v.인건비 };
  }
  금액창닫기();
  save(); 줄다시그리기(l); renderTotals();
}
['#amtTotal', '#amtWage', '#amtMat'].forEach((id) => {
  const el = $(id);
  el.addEventListener('input', () => {
    const 새값 = QuoteCalc.금액포맷(el.value);
    if (새값 !== el.value) el.value = 새값;
    if (id === '#amtTotal') 금액창나눔(); else 금액창합계(id);
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); 금액창적용(false); } });
});
document.querySelectorAll('#amtSheet .amt-x').forEach((b) => b.addEventListener('click', () => {
  const el = document.getElementById(b.dataset.for);
  el.value = '';
  if (b.dataset.for === 'amtTotal') 금액창나눔(); else 금액창합계('#' + b.dataset.for);
  el.focus();
}));
// [합계 고정] 은 이 기기에 기억한다 - 방문견적과 같은 열쇠라 두 화면이 같이 따라간다 (처음엔 켜짐)
try { $('#amtLock').checked = localStorage.getItem('amtLock') !== '0'; } catch (e) { /* 기본 켬 */ }
$('#amtLock').addEventListener('change', () => { try { localStorage.setItem('amtLock', $('#amtLock').checked ? '1' : '0'); } catch (e) { /* 무시 */ } });
if ($('#amtLen')) $('#amtLen').addEventListener('change', () => 금액창길이(Number($('#amtLen').value)));
$('#amtOk').addEventListener('click', () => 금액창적용(false));
$('#amtReset').addEventListener('click', () => 금액창적용(true));
$('#amtCancel').addEventListener('click', 금액창닫기);
$('#amtBack').addEventListener('click', 금액창닫기);
