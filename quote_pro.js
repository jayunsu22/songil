/* 현장견적 작성 화면.
   금액 계산은 quote_calc.js(QuoteCalc)가 하고, 이 파일은 화면과 상태만 다룬다. */

const CONFIG = {
  // 견적초안: 받은 요청 글 → 품목 (n8n 견적초안_읽기, 1분견적 프롬프트 복사, 사장님 열쇠)
  draftReadUrl: 'https://primary-production-a6fa.up.railway.app/webhook/quote-draft-read',
  masterUrl:  'https://primary-production-a6fa.up.railway.app/webhook/pro-master',
  publishUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-publish',
  photoUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-photo',
  // '거래처별 현장관리' 앱이 쓰는 백업 읽기 주소. 같은 백업키로 거래처를 읽어온다.
  vendorUrl:  'https://primary-production-a6fa.up.railway.app/webhook/sitenote-restore',
  // 필름현장관리자(admin) 가 쓰는 주소들. 저장함 견적의 품목을 현장에 체크해 보낼 때 쓴다.
  siteListUrl:   'https://primary-production-a6fa.up.railway.app/webhook/film-admin-get-v2',
  siteDetailUrl: 'https://primary-production-a6fa.up.railway.app/webhook/film-quality-get-v2',
  siteSaveUrl:   'https://primary-production-a6fa.up.railway.app/webhook/film-quality-save',
  rawPhotoUrl:   'https://primary-production-a6fa.up.railway.app/webhook/raw-photo-upload',   // 현장관리자 원본사진
  // 저장함 서버 백업 (2026-10-04). 백업키는 업체 선택과 같은 키(현장관리 앱 백업키)를 쓴다.
  boxSyncUrl:    'https://primary-production-a6fa.up.railway.app/webhook/pro-box-sync',
  boxRestoreUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-box-restore',
  // 발행한 견적 한 건 (견적서 화면이 읽는 주소). 저장함에 없던 견적을 되살릴 때 쓴다.
  quoteUrl:      'https://primary-production-a6fa.up.railway.app/webhook/pro-quote',
  // 저장함 사진 백업. 올리기는 키 없이, 목록 받기(되살리기)는 키가 있어야 한다
  boxPhotoUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-box-photo',
  boxPhotosUrl:  'https://primary-production-a6fa.up.railway.app/webhook/pro-box-photos',
  boxPhotoUsageUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-box-photo-usage',   // 서버 사진 사용량 (키)
  // 견적요청 입력 (2026-10-17/18): 관리자 품목·단가표·시공품목정보, 정한 단가 보관(단어장 웹훅), 시공사진 찾기
  requestMasterUrl: 'https://primary-production-a6fa.up.railway.app/webhook/request-master',
  wordbookUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-wordbook',
  workPhotosUrl: 'https://primary-production-a6fa.up.railway.app/webhook/work-photos-by-item',
};

/* 🏢 [이 견적 수정하기] 가 상가 견적서(shop_quote 로 낸 것)면 상가 견적 화면으로 (12/16 사장님: 주택 견적으로 열림).
   마스터 단가를 받기 전에 바로 본다 - 이 폰에서 낸 것이면 즉시, 아니면 견적서 줄에 상가:true 가 있는지 */
const 상가수정확인 = (async () => {
  const q = new URLSearchParams(location.search);
  const 키 = (q.get('edit') || '').trim();
  if (!키 || 키.indexOf('box:') === 0) return false;
  const 넘기기 = () => {
    const c = q.get('client');
    location.replace('/shop_quote.html?edit=' + encodeURIComponent(키) + (c ? '&client=' + encodeURIComponent(c) : ''));
    return true;
  };
  try {
    const 상가들 = Object.values((JSON.parse(localStorage.getItem('shop_quote_v1') || 'null') || {}).현장들 || {});
    if (상가들.some((x) => x && (x.마지막코드 === 키 || (x.지난코드들 || []).indexOf(키) >= 0))) return 넘기기();
  } catch (e) { /* 아래 서버로 */ }
  try {
    const res = await fetch(CONFIG.quoteUrl + '?id=' + encodeURIComponent(키));
    const d = res.ok ? await res.json() : null;
    const L = (d && d.라인들) || [];
    if (L.some((l) => l && l.상가)) return 넘기기();
  } catch (e) { /* 통신이 안 되면 방문견적으로 */ }
  return false;
})();

const STORAGE_KEY = 'quote_pro_state_v1';
const MASTER_KEY  = 'quote_pro_master_v1';
const VENDOR_KEY_LS   = 'quote_pro_vendor_key_v1';   // 현장관리 앱 백업키 (한 번만 넣는다)
const VENDOR_CACHE_LS = 'quote_pro_vendors_v1';      // 받아둔 업체 목록 { 받은시각, 목록 }
// 앱을 열 때 이만큼 지났으면 화면에 아무 표시 없이 최신 업체 정보로 맞춰둔다
const 업체조용히_MS = 10 * 60 * 1000;
// 1.4·1.6~2.0 은 모양별 난이도(quote_shapes.js, 2026-12-13)와 같이 더했다 - 세로홈 같은 손 많이 가는 문을 견적마다 조정
const 난이도목록  = QuoteShapes.배율목록;
// 전체조정 비율. 5% 단위는 너무 굵어서 1% 단위로 고를 수 있게 했다 (-15% ~ +15%).
// 정수 퍼센트에서 나눠서 만든다. 0.01 을 더해 가며 만들면 부동소수점 오차로
// -0.15000000000000002 같은 값이 나오고, 저장된 견적을 다시 열 때
// select.value 문자열이 안 맞아서 선택이 0% 로 풀려버린다.
const 비율목록    = Array.from({ length: 31 }, (_, i) => (i - 15) / 100);

// 사진 저장 계층과 상태. boot() 이 캐시 경로에서 동기로 돌면서 구역장수갱신() 을
// 부르므로, 이 선언들이 파일 끝에 있으면 그 시점에 TDZ 로 터진다. 위에 둔다.
const PDB = QuotePhotos.PhotoDB;
let 장수맵 = {};        // { 구역: 장수 } — 구역 줄 배지용
let 트레이구역 = null;   // 지금 열려 있는 트레이의 구역
let 트레이사진 = [];     // 그 구역 사진 (썸네일 URL 포함)
let 트레이남은 = [];     // 품목 [사진] 으로 열었을 때, 그 품목에 아직 안 넣은 같은 구역 사진 (12/15)
// 사진 기능을 못 쓰는 브라우저(시크릿 모드 등)에서는 카메라 버튼을 감춘다.
// 견적 기능 자체는 그대로 돌아가야 한다.
let 사진가능 = true;
// 품목 줄의 '사진' 버튼으로 트레이를 열었을 때의 대상 품목.
// 이게 있으면 사진 한 장을 고르는 순간 그 품목에 태그하고 네모 표시로 바로 넘어간다.
let 사진대상 = null;          // { 구역, 체크_ID, 품목명 }
let 표시된품목 = new Set();   // 네모를 그려둔 품목 id — 줄의 버튼을 '사진 있음'으로 바꾼다
let 품목썸네일 = new Map();   // 체크_ID → { url: 첫 장 썸네일 objectURL, n: 장수 } — 사진 버튼 안에 작게 보인다 (2026-10-31)
// 저장함 서버 백업 (boot() 이 부르므로 여기 둔다 — 아래에 두면 TDZ)
const BOX_KEY = 'quote_pro_box_v1';
const BOX_QUEUE_KEY = 'quote_pro_box_queue_v1';   // 서버에 아직 못 올린 저장함 변경
let 올리는중 = null;      // 올리는 요청이 겹치지 않게
let 백업오류 = '';
let 발행목록 = null;      // 서버에 있는 발행 견적 머리 정보 (가져오기 목록)
let 열며받는중 = false;
const BOX_SEEDED_KEY = 'quote_pro_box_seeded_v1';      // 이 폰 저장함을 서버에 처음 다 올렸는지
const PHOTO_KEEP_KEY = 'quote_pro_photo_keep_v1';      // 현장별로 서버에 '남길 사진' 을 보낸 기록
const 사진앱방문KEY = 'site_photos_visits_v1';          // 현장사진 앱(site_photos)의 방문 목록 — 그 앱과 같은 키
let 백업사진중 = false;
let 사진다시 = false;     // 올리는 동안 또 불렸으면 끝나고 한 번 더
let 사진올릴수 = 0;       // 남은 장수 (백업 줄에 보인다)
let 사진오류 = '';

let MASTER = null;
// 평형 기본값은 '확인안됨'. 모르는 채로 40평 몰딩 같은 게 잘못 들어가는 것보다
// 평형별 품목을 아예 안 보여주는 쪽이 안전하다.
//
// 구역명: { 원래이름: 바꾼이름 } — 평면도에 '서재', '다용도실' 처럼 적혀 오는
// 경우가 있어 이번 견적에서만 구역 이름을 바꿔 쓴다. 에어테이블 원본은 안 건드린다.
// 현장연결: '거래처별 현장관리' 앱의 현장과 묶은 표시 { id, 이름, 시공일 }.
// 이름으로 묶으면 안 된다 - 두 앱에 손으로 따로 치다 보면 '월곡래미안'/'월곡레미안'
// 처럼 한 글자가 갈린다. 현장관리 앱이 준 id 로 묶는다.
let state = { 현장ID: '', 현장코드: '', 현장명: '', 평형: '확인안됨', 자재비: null, 선택: {}, 직접품목: [], 설명: {}, 조정: [null, null, null], 구역명: {}, 메모: '', 전달사항: '', 안내문구: '', 내부메모: '', 방수: 3, 업체: null, 현장연결: null };

// 견적서에는 '구역 미정' 대신 '시공 품목' 으로 나간다 (어느 방인지 안 정한 품목, 2027-01-02)
function 견적서구역명(원래) { return 원래 === QuoteZones.미정구역 ? QuoteZones.미정표시 : 표시구역명(원래); }
// 화면에 보일 구역 이름
function 표시구역명(원래) {
  return (state.구역명 && state.구역명[원래]) || 원래;
}

/* 현장ID: 사진이 매달리는 키. 견적 하나(=현장 하나)에 대응한다.
   저장함에 담을 때 사진을 옮기지 않고 이 ID만 같이 기록한다 —
   그래야 저장을 깜빡해도 사진이 다른 현장으로 새지 않는다.
   이 기능 이전에 저장된 견적은 현장ID 가 없으므로 불러올 때 새로 발급한다. */
function 현장ID확보() {
  if (!state.현장ID) {
    state.현장ID = QuotePhotos.새현장ID();
    save(STORAGE_KEY, state);
  }
  return state.현장ID;
}

// 체크_ID -> { item, 행 DOM } 조회용. 매번 전체를 다시 그리지 않기 위해 들고 있는다.
const ROWS = new Map();

const $  = (s) => document.querySelector(s);
const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';

/* ---------- localStorage: 실패해도 화면은 계속 돌아가야 한다 ----------
   사파리 프라이빗 모드 등에서 setItem 이 예외를 던진다. 그때 체크가
   하나도 안 먹는 것처럼 보이면 안 되므로 전부 try/catch 로 감싼다. */
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 무시 */ }
}
function load(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
  catch (e) { return null; }
}

/* ---------- 마스터 로드 ----------
   캐시가 있으면 그걸로 먼저 그리고(즉시 사용 가능), 뒤에서 최신을 받아 갱신한다.
   현장에서 신호가 약해도 한 번 받아둔 걸로 계속 작업할 수 있게 하려는 것. */
async function loadMaster() {
  const cached = load(MASTER_KEY);
  if (cached && cached.zones) {
    MASTER = cached;
    boot();
    setStatus('저장된 단가로 표시 중 · 최신 확인하는 중…');
  }

  try {
    const res = await fetch(CONFIG.masterUrl);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const fresh = await res.json();
    if (!fresh || !Array.isArray(fresh.zones) || !fresh.zones.length) {
      throw new Error('빈 응답');
    }
    const 바뀜 = !cached || JSON.stringify(fresh) !== JSON.stringify(cached);
    MASTER = fresh;
    save(MASTER_KEY, fresh);     // 파생 품목을 붙이기 전에 저장한다. 캐시는 원본이어야 한다.
    if (!cached) boot();
    else if (바뀜) { 파생품목붙이기(); buildAll(); 구역장수갱신(); refresh(); }
    setStatus('');
  } catch (e) {
    if (MASTER) setStatus('최신 단가를 못 받았습니다. 저장된 단가로 계속 진행합니다.');
    else setStatus('마스터를 불러오지 못했습니다. 통신 상태를 확인하고 새로고침 해주세요.', true);
  }
}

// 머리줄 한 줄·접힌 품목 칸 (quote_simple.js). 캐시로 먼저 그릴 때는 그 파일이 아직 없어서, 그쪽 끝에서 한 번 부른다
function 간단히(이름, 값) { if (window.QuoteSimple) QuoteSimple[이름](값); }

function setStatus(msg, isErr) {
  const el = $('#status');
  el.textContent = msg || '';
  el.hidden = !msg;
  el.className = isErr ? 'err' : '';
}

/* ---------- 구역별 몰딩·걸레받이 · 도면 품목 · 시스템 2중창 · 반창 ----------
   계산은 quote_zones.js (QuoteZones) — 테스트 test/quote_zones.test.js.
   MASTER 에 붙이되 저장(캐시)하지는 않는다 - 다시 만들면 되고, 저장하면
   방 개수를 바꿨을 때 옛 길이가 남는다. */
const { 샤시품목인가, 시공면문인가 } = QuoteZones;
function 방개수() { return QuoteZones.방개수(state.방수); }
/* 난이도 설정 화면에서 고친 품목설명을 품목에 입힌다 (12/25 사장님, 저장은 quote_shapes.js 품목설명).
   여기서 만든 품목(구역별 몰딩·시스템 2중창)은 원래 품목 글로 다시 만들어지므로 건드리지 않는다. 바뀐 것이 있으면 true */
function 설명입히기() {
  let 바뀜 = false;
  MASTER.zones.forEach((z) => z.items.forEach((it) => {
    if (it.파생 || it.도면추가) return;
    (it.옵션들 || [it]).forEach((o) => {
      if (o.품목명 === '시스템 2중창') return;
      if (o.원래설명 == null) o.원래설명 = o.품목설명 || '';
      const 글 = QuoteShapes.품목설명(o.품목명 || it.표시_품목명, o.원래설명);
      if (글 !== (o.품목설명 || '')) { o.품목설명 = 글; 바뀜 = true; }
    });
    if (바뀜 && it.옵션들) it.옵션들 = it.옵션들.filter((o) => o.품목명 !== '시스템 2중창');
  }));
  return 바뀜;
}
// 난이도 설정 화면에 보여 줄 품목들 [{ 품목명, 단위, 원래 }] (에어테이블 시공품목정보에 있는 것만, 한 번씩)
function 설명품목들() {
  const 표 = new Map();
  ((MASTER && MASTER.zones) || []).forEach((z) => z.items.forEach((it) => {
    if (it.파생 || it.도면추가) return;
    (it.옵션들 || [it]).forEach((o) => { const 이름 = o.품목명 || it.표시_품목명; if (이름 !== '시스템 2중창' && !표.has(이름)) 표.set(이름, { 품목명: 이름, 단위: o.단위 || it.단위, 원래: o.원래설명 || '' }); });
  }));
  return [...표.values()];
}
document.addEventListener('shape-list', () => {
  if (MASTER && MASTER.zones && 설명입히기()) { 파생품목붙이기(); buildAll(); 구역장수갱신(); refresh(); }
});
function 파생품목붙이기() {
  if (!MASTER || !MASTER.zones) return;
  설명입히기();
  QuoteZones.파생품목붙이기(MASTER.zones, state);
  // 🏢 상가 구역 (2026-12-15): 현장사진 앱에서 만든 구역 이름 그대로 견적서 구역으로 (quote_scope.js)
  QuoteScope.상가구역붙이기(MASTER.zones, state.상가구역);
}
// 상가 견적 — 상가 구역이 하나라도 있으면 주택 구역(거실·안방…)은 감추고 상가 구역만 보인다
function 상가인가() { return Array.isArray(state.상가구역) && state.상가구역.length > 0; }
function 이중계산경고(item) {
  const 겹침 = QuoteZones.이중계산찾기(MASTER.zones, item, state);
  const 이름 = item.표시_품목명;
  if (겹침) toast('전체공통 ' + 이름 + ' 과 구역별 ' + 이름 + ' 이 같이 체크돼 있습니다. 이중 계산이 아닌지 확인하세요.');
}

/* ---------- 최초 구성 ---------- */
function boot() {
  const saved = load(STORAGE_KEY);
  if (saved) state = Object.assign(state, saved);
  현장ID확보();
  파생품목붙이기();

  $('#siteName').value = state.현장명 || '';
  $('#sizeSelect').value = state.평형 || '확인안됨';
  $('#memoText').value = state.메모 || '';
  $('#relayText').value = state.전달사항 || '';
  $('#noteText').value = state.안내문구 || '';
  $('#privText').value = state.내부메모 || '';

  buildAdjust();
  필름칸그리기();
  부가그리기();
  업체줄그리기();
  업체조용히맞추기();
  // 저장함을 서버와 맞춘다. 폰 저장함이 지워졌으면 여기서 되살아난다
  // 키가 없어도 이 폰 저장함은 서버에 한 번 다 올려 둔다 (이 기능 전에 담은 건들)
  if (!load(BOX_SEEDED_KEY)) {
    const 지금 = 저장함읽기();
    if (지금.length) save(BOX_QUEUE_KEY, QuoteBox.큐합치기(load(BOX_QUEUE_KEY) || [],
      지금.map((x) => ({ op: 'put', id: String(x.id), data: x }))));
    save(BOX_SEEDED_KEY, 1);
  }
  저장함올리기();
  저장함받기().then(async (r) => {
    const n = await 사진되살리기().catch(() => 0);
    if ((r && r.되살림) || n) {
      toast('서버에서 되살렸습니다 · 저장함 ' + ((r && r.되살림) || 0) + '건' + (n ? ' · 사진 ' + n + '장' : ''));
    }
  }).catch(() => { /* 통신이 안 되면 다음에 */ }).then(() => 사진올리기());
  buildAll();
  구역장수갱신();
  refresh();
  $('#adjWrap').hidden = false;
  $('#privWrap').hidden = false;
  // 현장관리 앱의 [견적요청 작성하기] 로 들어왔으면 입력 화면을 연다 (quote_request.js).
  // 캐시로 boot() 가 먼저 돌면 그 파일이 아직 안 읽혔으므로 그쪽 끝에서도 한 번 부른다.
  if (typeof 요청진입 === 'function') 요청진입();
  // 현장사진 앱의 [방문견적서로 보내기] 로 들어왔으면 그 현장 사진으로 시작한다.
  // 캐시 경로에서는 boot() 가 이 파일을 다 읽기 전에 돌아서, 아래쪽 let(toast 등)이
  // 아직 TDZ 다. 파일 실행이 끝난 뒤로 미룬다.
  setTimeout(사진진입, 0);
  setTimeout(수정진입, 0);   // 현장관리 앱 [이 견적 수정하기] (같은 이유로 미룬다)
}

/* ---------- 필름 자재비 ----------
   품목마다 자재비단가가 따로 있지만 실제로는 전부 같은 값(9,000)이다.
   비싼 필름을 쓰는 현장이 가끔 있어 견적 단위로 바꿀 수 있게 한다.

   기본값을 코드에 박지 않고 마스터에서 가장 많이 쓰이는 값을 읽는다.
   에어테이블에서 단가를 올리면 기본값도 따라 올라간다. */
function 기본자재비() {
  if (!MASTER) return 0;
  const 표 = {};
  MASTER.zones.forEach((z) => z.items.forEach((it) => {
    (it.옵션들 || []).forEach((o) => {
      const v = o.자재비단가 || 0;
      표[v] = (표[v] || 0) + 1;
    });
  }));
  let 최다 = 0, 값 = 0;
  Object.keys(표).forEach((k) => { if (표[k] > 최다) { 최다 = 표[k]; 값 = +k; } });
  return 값;
}

function 적용자재비() {
  return state.자재비 == null ? 기본자재비() : state.자재비;
}

function 필름칸그리기() {
  const 기본 = 기본자재비();
  const 지금 = 적용자재비();
  $('#filmPrice').value = 지금;
  // 기본값과 다를 때만 알린다. 바꿔놓고 잊으면 다음 현장 견적이 통째로 틀어진다.
  $('#filmNote').textContent = (지금 === 기본)
    ? ''
    : '기본 ' + won(기본) + ' 이 아닌 ' + won(지금) + ' 으로 계산 중입니다.';
}

/* ---------- 평형 필터 ---------- */
function 보이는가(item) {
  return item.적용평형 === '공통' || item.적용평형 === state.평형;
}

/* 평형을 바꾸면 이전 평형의 평형별 선택을 지운다.
   안 지우면 40평 몰딩과 50평 몰딩이 동시에 견적에 들어간다. */
function applySize(새평형) {
  // 고른 몰딩·싱크대는 새 평형의 같은 품목으로 따라간다 (고른 구역·난이도 그대로)
  QuoteZones.평형옮기기(MASTER.zones, state, 새평형).forEach((m) => 줄옮김(m.앞, m.뒤));
  Object.keys(state.선택).forEach((id) => {
    const r = ROWS.get(id);
    if (r && r.item.적용평형 !== '공통' && r.item.적용평형 !== 새평형) {
      delete state.선택[id];
    }
  });
  state.평형 = 새평형;
  buildAll();
  구역장수갱신();
  refresh();
  persist();
}

// 줄의 체크_ID 가 바뀌었다: 이 견적에서 고친 설명과 사진 태그·네모도 따라간다
function 줄옮김(앞, 뒤) {
  if (state.설명 && state.설명[앞]) { state.설명[뒤] = state.설명[앞]; delete state.설명[앞]; }
  if (!사진가능 || !품목썸네일.has(앞)) return;
  const 견적 = state.현장ID;
  (async () => {
    for (const p of await PDB.현장사진(견적)) {
      if ((p.태그 || []).indexOf(앞) < 0 && !(p.표시 || {})[앞]) continue;
      const 표시 = Object.assign({}, p.표시);
      if (표시[앞]) { 표시[뒤] = 표시[앞]; delete 표시[앞]; }
      await PDB.필드저장(p.id, { 태그: [...new Set((p.태그 || []).map((t) => (t === 앞 ? 뒤 : t)))], 표시 });
    }
    if (state.현장ID === 견적) await 구역장수갱신();
  })().catch((e) => console.warn('사진 따라 옮기기 실패', e));
}

/* ---------- 몰딩·걸레받이 구역 고르기 (2027-01-02 사장님) ----------
   전체공통의 몰딩·크라운몰딩·걸레받이 줄 안에: 평형 단추 + 구역 체크박스(전체 / 거실 / 방1…). 셈은 quote_zones.js 몰딩길이.
   평형을 누르면 견적 평형이 그것으로 바뀌고 '몰딩 (실측)' 줄이 '몰딩 (30평)' 줄로 바뀐다. [실측] 은 그 반대 */
function 몰딩칸만들기(item, 구역, row) {
  const 전체구역 = MASTER.zones.find((z) => z.구역 === 구역), 뿌리 = (it) => it.표시_품목명.split(' (')[0];
  const 형제 = 전체구역.items.filter((it) => QuoteZones.구역고르나(it, 구역) && 뿌리(it) === 뿌리(item));
  const el = document.createElement('div');
  el.className = 'mz';
  const 지금 = () => state.선택[item.체크_ID];

  const 평형줄 = document.createElement('div');
  평형줄.className = 'tseg';
  형제.slice().sort((a, b) => (a.적용평형 !== '공통') - (b.적용평형 !== '공통') || parseInt(a.적용평형, 10) - parseInt(b.적용평형, 10)).forEach((it) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = it.적용평형 === '공통' ? '실측' : it.적용평형;
    b.classList.toggle('on', it === item);
    b.setAttribute('aria-pressed', String(it === item));
    b.addEventListener('click', () => { if (it !== item && 지금()) 몰딩바꾸기(item, it); });
    평형줄.appendChild(b);
  });
  const 평형별 = item.적용평형 !== '공통', 기본수 = QuoteZones.기본방수(item.적용평형), 집 = QuoteZones.집방수(state, item.적용평형), 모두 = QuoteZones.몰딩구역들(집);
  // 집에 방이 몇 개인지 (몰딩·크라운몰딩·걸레받이가 같이 쓴다)
  const 방줄 = document.createElement('div');
  방줄.className = 'mz-rooms';
  방줄.innerHTML = '<span>방 개수</span><div class="tseg"></div>';
  [1, 2, 3, 4, 5].forEach((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = n + '개';
    b.classList.toggle('on', n === 집);
    b.setAttribute('aria-pressed', String(n === 집));
    b.addEventListener('click', () => { if (n !== 집) 방개수바꾸기(n); });
    방줄.lastChild.appendChild(b);
  });
  const 목록 = document.createElement('div');
  목록.className = 'mz-list';
  const 안내 = document.createElement('p');
  안내.className = 'mz-hint';
  el.append(평형줄, 방줄, 목록, 안내);

  const 칸들 = [null].concat(모두).map((z) => {
    const l = document.createElement('label');
    l.innerHTML = '<input type="checkbox" autocomplete="off"><span>' + (z ? esc(표시구역명(z)) + (z === '거실' ? ' <small>주방·현관 포함</small>' : '') : '전체') + '</span><em></em>';
    const cb = l.querySelector('input');
    cb.addEventListener('change', () => {
      const s = 지금();
      if (!s) return;
      const 고른 = new Set(s.구역들 || 모두);
      if (!z) { if (cb.checked) 모두.forEach((x) => 고른.add(x)); else 고른.clear(); }
      else if (cb.checked) 고른.add(z); else 고른.delete(z);
      if (평형별 && s.고정) delete s.고정;   // 손으로 맞춘 금액은 전 구역 것이다
      s.구역들 = [...고른];
      QuoteZones.몰딩맞춤(item, s, state);
      syncRow(row);
      refresh();
      persist();
      if (cb.checked) 이중계산경고(item);
    });
    목록.appendChild(l);
    return { z, l, cb };
  });

  row.몰딩새로 = (s) => {
    const 고른 = s.구역들 || 모두;
    칸들.forEach(({ z, l, cb }) => {
      cb.checked = z ? 고른.indexOf(z) >= 0 : !s.구역들;
      if (!z) cb.indeterminate = !cb.checked && 고른.length > 0;
      if (!평형별) return;
      const m = QuoteZones.몰딩길이(item.평형별_설정길이 || 0, z ? [z] : null, 기본수, 집);
      l.querySelector('em').textContent = m + 'm · ' + won(QuoteCalc.lineAmount(품목줄(item, 구역, Object.assign({}, s, { 수량: m, 고정: null }))));
    });
    const 빔 = s.구역들 && !s.구역들.length;
    안내.textContent = 빔 ? '시공할 구역을 골라 주세요.' : 평형별 ? '' : '평형을 고르면 구역마다 금액이 나와요. 실측은 잰 길이를 아래에 적어 주세요.';
    안내.classList.toggle('warn', !!빔);
    if (row.고정길이) row.고정길이.textContent = s.수량 + item.단위 + (s.구역들 ? ' (전체 ' + QuoteZones.몰딩길이(item.평형별_설정길이 || 0, null, 기본수, 집) + item.단위 + ')' : ' 기준');
  };
  return el;
}
function 방개수바꾸기(n) {
  state.방수 = n;
  state.방수고름 = true;
  state.방기준 = '평형';   // 방 개수를 고르면 새 기준으로
  // 길이가 달라지는 줄은 손으로 맞춘 금액을 푼다 (평형별 줄만. 실측은 적은 길이 그대로)
  MASTER.zones.forEach((z) => z.items.forEach((it) => { const s = state.선택[it.체크_ID]; if (s && s.고정 && it.적용평형 !== '공통' && QuoteZones.구역고르나(it, z.구역)) delete s.고정; }));
  파생품목붙이기();
  buildAll();
  구역장수갱신();
  refresh();
  persist();
}
function 몰딩바꾸기(앞, 뒤) {
  if (뒤.적용평형 !== '공통' && state.평형 !== 뒤.적용평형) {
    $('#sizeSelect').value = 뒤.적용평형;
    applySize(뒤.적용평형);   // 평형별 줄이었으면 여기서 이미 옮겨 갔다
  }
  const s = state.선택[앞.체크_ID];
  if (s) {
    if (state.선택[뒤.체크_ID]) { toast(뒤.표시_품목명 + ' 줄이 이미 있어요'); return; }
    const 새 = Object.assign({}, s, { 수량: Math.max(1, Math.round(s.수량)) });   // 실측으로 바꾸면 지금 길이에서 고쳐 적는다
    delete 새.고정;
    QuoteZones.몰딩맞춤(뒤, 새, state);
    delete state.선택[앞.체크_ID];
    state.선택[뒤.체크_ID] = 새;
    줄옮김(앞.체크_ID, 뒤.체크_ID);
    buildAll();
    구역장수갱신();
    refresh();
    persist();
  }
  if (state.선택[뒤.체크_ID]) 이중계산경고(뒤);
}
// 구역을 하나도 안 고른 몰딩 줄 (0원으로 나가지 않게 발행을 막는다)
function 구역안고른몰딩() {
  return MASTER.zones.flatMap((z) => z.items).find((it) => { const s = state.선택[it.체크_ID]; return s && s.구역들 && !s.구역들.length; });
}

/* ---------- 화면 그리기 ---------- */
function buildAll() {
  const wrap = $('#zones');
  // 이름을 바꾸거나 평형을 바꿀 때 화면을 다시 그리는데,
  // 그때 펼쳐둔 구역이 전부 접히면 하던 작업을 놓친다.
  const 이전 = [...wrap.querySelectorAll('.zone')];
  const 열린구역 = new Set(이전.filter((d) => d.open).map((d) => d._zone));
  const 첫빌드 = 이전.length === 0;

  wrap.textContent = '';
  ROWS.clear();

  const 상가 = 상가인가();
  let 첫상가 = true;
  MASTER.zones.forEach((z, zi) => {
    if (상가 !== !!z.상가) return;
    const items = z.items.filter(보이는가);
    if (!items.length && !(z.구역 === QuoteZones.미정구역 && 직접품목들(z.구역).length)) return;

    const det = document.createElement('details');
    det.className = 'zone';
    det._zone = z.구역;
    // 전체공통은 거의 매번 보게 되므로 처음엔 펼쳐둔다
    det.open = 첫빌드 ? (상가 ? 첫상가 : zi === 0) : 열린구역.has(z.구역);
    if (z.상가) 첫상가 = false;

    const 바뀜 = !!(state.구역명 && state.구역명[z.구역]);
    const sum = document.createElement('summary');
    sum.innerHTML =
      '<span class="z-name">' + esc(표시구역명(z.구역)) + '</span>' +
      (바뀜 ? '<span class="z-orig">' + esc(z.구역) + '</span>' : '') +
      '<button type="button" class="z-edit" aria-label="구역 이름 바꾸기">이름 바꾸기</button>' +
      '<button type="button" class="z-cam" aria-label="구역 사진">사진</button>' +
      '<span class="z-count"></span><span class="z-sum"></span>';
    det.appendChild(sum);
    // 구역 하나만 볼 때는 늘 펼쳐 둔다 ([전체] 에서만 접고 편다)
    sum.addEventListener('click', (e) => { if (wrap.classList.contains('one')) e.preventDefault(); });

    // summary 안의 버튼이라 기본 동작(구역 접기/펴기)을 막아야 한다
    sum.querySelector('.z-edit').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      구역이름바꾸기(z.구역);
    });

    // summary 안의 버튼이라 기본 동작(구역 접기/펴기)을 막아야 한다
    sum.querySelector('.z-cam').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      사진트레이열기(z.구역);
    });

    const 줄들 = items.map((item) => buildItem(item, z.구역));
    // 🏢 상가 구역은 품목이 40개가 넘어 분류 탭으로 나눠 보인다. 체크한 품목은 탭과 상관없이 늘 보인다
    if (z.상가) det.appendChild(상가탭만들기(det, items, 줄들));
    줄들.forEach((el) => det.appendChild(el));

    // 이 구역에 직접 적어 넣은 품목들
    직접품목들(z.구역).forEach((c) => det.appendChild(buildCustom(c)));

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add-custom';
    add.textContent = '+ 직접 입력';
    add.addEventListener('click', () => 직접입력열기(z.구역, null));
    det.appendChild(add);

    wrap.appendChild(det);

    if (z.상가) {
      const 빼기 = document.createElement('button');
      빼기.type = 'button';
      빼기.className = 'sg-del';
      빼기.textContent = '이 구역 빼기';
      빼기.addEventListener('click', () => 상가구역빼기(z.구역));
      det.appendChild(빼기);
    }

    det._items = items;
    det._count = sum.querySelector('.z-count');
    det._sum = sum.querySelector('.z-sum');
    det._cam = sum.querySelector('.z-cam');
  });
  wrap.classList.toggle('one', false);
  if (!상가) 구역탭만들기(wrap);
  if (상가) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'sg-add';
    add.textContent = '＋ 구역 (상가)';
    add.addEventListener('click', 상가구역더하기);
    wrap.appendChild(add);
  }
}

/* ---------- 구역 탭 (2026-12-16) ----------
   구역 탭 줄. 고른 구역만 펼쳐 보인다. 전체공통이 첫 탭, 맨 끝 [전체] 는 구역마다 접힌 줄로 다 (12/24 사장님이 고른 '가 · 정리').
   목록을 쭉 내리지 않고 바로 그 구역 품목으로 간다. 탭 줄은 위에 붙어 따라온다.
   구역마다 고른 품목은 맨 위로 모은다 - 탭을 누르거나 구역을 펼칠 때 정렬한다
   (체크하는 순간 줄이 튀어 오르면 손가락 밑 줄이 바뀌어 헷갈리니 그때는 안 옮긴다). */
const 전체탭 = '*';
const 고른탭 = '#';   // '고른 품목' — 처음 보이는 화면 (quote_pick_view.js, 2027-01-02 사장님 목업)
let 보는구역 = '';   // '' = 고른 품목
function 구역탭만들기(wrap) {
  const 구역들 = [...wrap.querySelectorAll(':scope > .zone')];
  if (!구역들.length) return;
  if (보는구역 !== 전체탭 && !구역들.some((d) => d._zone === 보는구역 && d._zone !== QuoteZones.미정구역)) 보는구역 = window.QuotePickView ? 고른탭 : 구역들[0]._zone;
  const bar = document.createElement('nav');
  bar.id = 'zoneTabs';
  bar.className = 'ztabs';
  const 탭 = (이름, 값, 색) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ztab zc' + (색 || 0);
    b.dataset.z = 값;
    b.innerHTML = '<span>' + esc(이름) + '</span><b hidden></b>';
    b.addEventListener('click', () => 구역탭고르기(값));
    bar.appendChild(b);
  };
  if (window.QuotePickView) 탭('고른 품목', 고른탭);
  // 탭마다 파스텔 색 (여덟 색을 차례로)
  구역들.filter((d) => d._zone !== QuoteZones.미정구역).forEach((d, i) => 탭(표시구역명(d._zone), d._zone, i % 8 + 1));
  탭('전체', 전체탭);
  wrap.prepend(bar);
  if (window.QuotePickView) QuotePickView.붙이기(bar);
  wrap.querySelectorAll(':scope > .zone').forEach((det) => {
    고른품목위로(det);
    det.addEventListener('toggle', () => { if (det.open) 고른품목위로(det); });
  });
  구역탭보이기(false);
  탭높이맞추기();
}

function 구역탭고르기(z) {
  보는구역 = z;
  구역탭보이기(true);
}

/* 이 구역들에 방금 품목이 들어갔다 — 보던 탭에 없으면 그중 첫 구역을 보여 준다 */
function 구역보기(구역들) {
  document.querySelectorAll('#zones > .zone').forEach((d) => { if (구역들.has(d._zone)) d.open = true; });
  if (!$('#zoneTabs') || !구역들.size || 보는구역 === 전체탭 || 보는구역 === 고른탭 || 구역들.has(보는구역)) return;
  if (구역들.has(QuoteZones.미정구역)) { 구역탭고르기(고른탭); return; }
  const 첫 = [...document.querySelectorAll('#zones > .zone')].find((d) => 구역들.has(d._zone));
  if (!첫) return;
  보는구역 = 첫._zone;
  구역탭보이기(false);
}

function 구역탭보이기(옮기기) {
  const bar = $('#zoneTabs');
  if (!bar) return;
  const 다 = 보는구역 === 전체탭;
  $('#zones').classList.toggle('one', !다);
  if (window.QuotePickView) QuotePickView.보이기(보는구역 === 고른탭);
  let 켜진 = null;
  bar.querySelectorAll('.ztab').forEach((b) => {
    const on = b.dataset.z === 보는구역;
    b.classList.toggle('on', on);
    if (on) 켜진 = b;
  });
  document.querySelectorAll('#zones > .zone').forEach((det) => {
    if (다) { det.hidden = false; if (옮기기) det.open = false; return; }
    det.hidden = det._zone !== 보는구역;
    if (!det.hidden) { det.open = true; 고른품목위로(det); }
  });
  // scrollIntoView 는 화면까지 위아래로 움직여서 탭 줄만 옆으로 민다
  if (켜진) bar.scrollLeft = 켜진.offsetLeft - (bar.clientWidth - 켜진.offsetWidth) / 2;
  if (옮기기) {
    // 내려가 있었으면 탭 줄이 위에 붙는 자리로 올려 그 구역 첫 줄부터 보이게
    const 위 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 0;
    const y = Math.max(0, $('#zones').getBoundingClientRect().top + window.scrollY - 위);
    if (window.scrollY > y) window.scrollTo({ top: y });
  }
  구역탭숫자();
}

/* 탭 숫자 = 그 구역에서 고른 품목 수 (직접 입력 포함) */
function 구역탭숫자() {
  const bar = $('#zoneTabs');
  if (!bar) return;
  const 수 = {};
  document.querySelectorAll('#zones > .zone').forEach((det) => {
    수[det._zone] = (det._items || []).filter((it) => state.선택[it.체크_ID]).length + 직접품목들(det._zone).length;
  });
  bar.querySelectorAll('.ztab').forEach((b) => {
    const n = 수[b.dataset.z] || 0;
    const el = b.querySelector('b');
    el.hidden = !n;
    el.textContent = n;
    b.classList.toggle('has', n > 0);
  });
  if (window.QuotePickView) QuotePickView.탭숫자(bar.querySelector('[data-z="#"]'));
}

/* 고른 품목(체크·직접 입력)을 구역 맨 위로, 그 아래 '나머지 품목'. 원래 순서는 지킨다 */
function 고른품목위로(det) {
  if (!det) return;
  if ([...det.children].some((c) => c.classList && c.classList.contains('sg-tabs'))) return;   // 상가 구역은 분류 탭이 따로 있다
  det.querySelectorAll(':scope > .zsel-h').forEach((h) => h.remove());
  const 줄들 = [...det.querySelectorAll(':scope > .item')];
  if (!줄들.length) return;
  줄들.forEach((el, i) => { if (el._원순서 == null) el._원순서 = i + (el.classList.contains('custom') ? 1000 : 0); });
  const 고른 = 줄들.filter((el) => el.classList.contains('on')).sort((a, b) => a._원순서 - b._원순서);
  const 나머지 = 줄들.filter((el) => !el.classList.contains('on')).sort((a, b) => a._원순서 - b._원순서);
  const 기준 = det.querySelector(':scope > summary');
  let 끝 = 기준;
  const 붙이기 = (el) => { 끝.after(el); 끝 = el; };
  if (고른.length) {
    const h = document.createElement('div');
    h.className = 'zsel-h';
    h.textContent = '고른 품목 ' + 고른.length;
    붙이기(h);
    고른.forEach(붙이기);
    if (나머지.length) {
      const h2 = document.createElement('div');
      h2.className = 'zsel-h rest';
      h2.textContent = '나머지 품목';
      붙이기(h2);
    }
  }
  나머지.forEach(붙이기);
}

/* 위에 붙은 머리(현장명·업체 줄) 높이만큼 탭 줄을 내린다. 머리 높이는 업체 줄 따라 바뀐다 */
function 탭높이맞추기() {
  const h = document.querySelector('header');
  const 맞춤 = () => document.documentElement.style.setProperty('--hdr', (h ? h.offsetHeight : 0) + 'px');
  맞춤();
  if (h && window.ResizeObserver && !탭높이맞추기.관찰) {
    탭높이맞추기.관찰 = new ResizeObserver(맞춤);
    탭높이맞추기.관찰.observe(h);
  }
}

/* ---------- 🏢 상가 구역 (2026-12-15) ---------- */
function 상가탭만들기(det, items, 줄들) {
  const 있는 = QuoteScope.분류순서.filter((c) => items.some((it) => (QuoteScope.분류(it.표시_품목명) || '기타') === c));
  const bar = document.createElement('div');
  bar.className = 'sg-tabs';
  const 고르기 = (c) => {
    det._탭 = c;
    bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.c === c));
    items.forEach((it, k) => {
      const 분 = QuoteScope.분류(it.표시_품목명) || '기타';
      줄들[k].hidden = !(분 === c || state.선택[it.체크_ID]);
    });
  };
  있는.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.c = c;
    b.textContent = c === '샤시' ? '창·샤시' : c;
    b.addEventListener('click', () => 고르기(c));
    bar.appendChild(b);
  });
  고르기(det._탭 || 있는[0]);
  return bar;
}

function 상가구역더하기() {
  const 이름 = (prompt('새 구역 이름 (예: 2층 회의실)') || '').trim();
  if (!이름) return;
  if (MASTER.zones.some((z) => z.구역 === 이름)) { toast('이미 있는 구역입니다'); return; }
  state.상가구역 = (state.상가구역 || []).concat([이름]);
  파생품목붙이기();
  buildAll();
  구역장수갱신();
  refresh();
  persist();
  const det = [...document.querySelectorAll('.zone')].find((d) => d._zone === 이름);
  if (det) { det.open = true; det.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
}

function 상가구역빼기(이름) {
  const 체크 = Object.keys(state.선택).filter((id) => id.indexOf(QuoteScope.상가ID(이름, '')) === 0);
  if (!confirm('‘' + 이름 + '’ 구역을 견적에서 뺄까요?' + (체크.length ? '\n체크한 품목 ' + 체크.length + '개도 빠집니다.' : '') + '\n(사진은 그대로 남습니다)')) return;
  체크.forEach((id) => delete state.선택[id]);
  state.상가구역 = (state.상가구역 || []).filter((x) => x !== 이름);
  if (!state.상가구역.length) state.상가구역 = [이름];   // 마지막 구역은 못 뺀다 - 빼면 주택 견적으로 바뀐다
  파생품목붙이기();
  buildAll();
  구역장수갱신();
  refresh();
  persist();
}

/* 이번 견적에서만 쓰는 구역 이름. 평면도에 '서재' 처럼 적혀 오면 그대로 쓴다.
   에어테이블 마스터는 건드리지 않고, '새 견적' 하면 원래 이름으로 돌아간다. */
function 구역이름바꾸기(원래) {
  const 새이름 = prompt(
    '‘' + 원래 + '’ 을(를) 뭐라고 부를까요?\n이번 견적에서만 바뀝니다.',
    표시구역명(원래)
  );
  if (새이름 === null) return;            // 취소
  const t = 새이름.trim();
  if (!t || t === 원래) delete state.구역명[원래];
  else state.구역명[원래] = t;
  buildAll();
  구역장수갱신();
  refresh();
  persist();
}

function buildItem(item, 구역) {
  const 평형별 = item.적용평형 !== '공통';

  const box = document.createElement('div');
  box.className = 'item';

  const head = document.createElement('label');
  head.className = 'item-head';
  head.innerHTML =
    '<input type="checkbox" autocomplete="off">' +
    '<span class="i-name">' + esc(item.표시_품목명) + '</span>' +
    '<span class="i-req" hidden>견적요청</span>' +
    '<span class="i-amt"></span>';
  box.appendChild(head);

  const body = document.createElement('div');
  body.className = 'item-body';
  body.hidden = true;

  if (평형별) {
    // 평형별 품목은 길이가 정해진 묶음 상품이라 수량 개념이 없다.
    // ± 버튼을 띄우지 않고 기준 길이만 읽기 전용으로 보여준다.
    body.innerHTML = '<span class="fixed-qty">' +
      esc(String(item.평형별_설정길이 || '')) + esc(item.단위) + ' 기준</span>';
  } else {
    body.innerHTML =
      '<div class="qty">' +
        '<button type="button" class="minus" aria-label="줄이기">−</button>' +
        '<input type="number" class="qnum" inputmode="numeric" autocomplete="off" min="1" max="' + item.최대수량 + '">' +
        '<span class="q-unit">' + esc(item.단위) + '</span>' +
        '<button type="button" class="plus" aria-label="늘리기">+</button>' +
      '</div>';
  }

  // 종류가 여러 개인 품목(샤시: 단창/2중창/시스템)은 드롭다운으로 고른다.
  // 구역마다 6줄로 늘어놓는 대신 한 줄에서 고르게 하려는 것.
  // body.innerHTML 을 쓴 뒤에 넣어야 한다 — 먼저 넣으면 innerHTML 이 지워버린다.
  let 종류 = null;
  if ((item.옵션들 || []).length > 1) {
    종류 = document.createElement('select');
    종류.className = 'kind';
    item.옵션들.forEach((o, i) => {
      const op = document.createElement('option');
      op.value = String(i);
      op.textContent = o.품목명;
      if (o.옛종류) { op.hidden = true; op.dataset.old = '1'; }   // 없앤 '시스템 2중창' - 전에 고른 줄에서만 보인다
      종류.appendChild(op);
    });
    body.insertBefore(종류, body.firstChild);
  }
  // 🪟 반창 (높이 1.2m · 60%) — 샤시 품목만
  let 반창칸 = null;
  if (샤시품목인가(item)) {
    반창칸 = document.createElement('label');
    반창칸.className = 'half-cb';
    반창칸.innerHTML = '<input type="checkbox"> 반창 <small>1.2m · 60%</small>';
    body.insertBefore(반창칸, 종류 ? 종류.nextSibling : body.firstChild);
  }

  // 🚪 현관문·방화문·실외기실문은 안쪽면 / 양쪽면(+50%) (2027-01-02 사장님)
  let 양면칸 = null;
  if (시공면문인가(item)) {
    양면칸 = document.createElement('label');
    양면칸.className = 'half-cb';
    양면칸.innerHTML = '<input type="checkbox"> 양쪽면 <small>+50%</small>';
    body.insertBefore(양면칸, body.firstChild);
  }

  const diff = document.createElement('select');
  diff.className = 'diff';
  난이도목록.forEach((d) => {
    const o = document.createElement('option');
    o.value = String(d);
    o.textContent = '난이도 ' + d.toFixed(1);
    diff.appendChild(o);
  });
  // 🚪 모양 (2026-12-13 사장님): 문 품목은 민자/판넬문/세로홈을 고르면 그 모양 배율이 난이도로 들어간다.
  // 난이도를 손으로 바꾸면 모양은 그대로 두고 배율만 이 견적에서 바뀐다
  let 모양칸 = null;
  const 모양분류 = QuoteShapes.분류(item.표시_품목명);
  if (모양분류) {
    모양칸 = document.createElement('select');
    모양칸.className = 'shape';
    모양칸.innerHTML = 모양선택지(모양분류, item.표시_품목명);
    body.appendChild(모양칸);
  }
  // 🚪 문은 그림 12가지에서 고른다 (12/13 사장님: 사진은 각도가 달라 그림이 정확). 고르면 숨긴 모양칸을 바꿔 아래 change 가 그대로 돈다
  let 모양그림 = null;
  // 12/22 가구·싱크대·화장대·샤시도 그림으로
  if (QuoteShapes.그림분류(모양분류) && window.ShapePick) {
    모양칸.hidden = true;
    모양그림 = document.createElement('button');
    모양그림.type = 'button';
    모양그림.className = 'spk-btn';
    모양그림.addEventListener('click', () => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      ShapePick.열기({ 분류: 모양분류, 품목명: item.표시_품목명, 모양: s.모양, mdf: s.MDF, 고름: (m, x) => {
        if (x.mdf) s.MDF = true; else delete s.MDF;
        delete s.손잡이;   // 손잡이는 이제 고르지 않는다 (12/23 사장님). 전에 고른 줄은 모양을 다시 고를 때 빠진다
        모양칸.value = m;
        모양칸.dispatchEvent(new Event('change'));
      } });
    });
    body.insertBefore(모양그림, 모양칸);
  }
  // 🧊 옆면 (12/23 사장님): 앞면 폭(m)으로 재는 붙박이장류는 보이는 옆면을 고르면 그 넓이만큼 금액을 더한다
  // 길이·모양·난이도도 그 창에서 고르므로 품목 칸에서는 숨기고 요약 버튼 하나만 둔다 (12/23 사장님, quote_style.css .by3d)
  let 옆면버튼 = null;
  if (window.QuoteSidePick && QuoteSide.가능(item.표시_품목명, item.단위)) {
    옆면버튼 = document.createElement('button');
    옆면버튼.type = 'button';
    옆면버튼.className = 'qsd-btn';
    옆면버튼.addEventListener('click', () => 옆면고르기(item, 구역, row, 평형별));
    box.classList.add('by3d');
  }
  // 🧊 문·화장대는 고른 모양을 3D 로 돌려 본다 (12/23 사장님, 화장대는 12/25)
  let 문3D = null;
  if ((모양분류 === '문' || 모양분류 === '화장대' || 모양분류 === '샤시') && window.QuoteSide3D) {
    문3D = document.createElement('button');
    문3D.type = 'button';
    문3D.className = 'desc-btn';
    문3D.textContent = '🧊 3D 보기';
    문3D.addEventListener('click', () => {
      const s = state.선택[item.체크_ID];
      const 모양 = PlanQuote.기본모양(s, 모양분류, 종류이름of(item, s));
      if (!모양) return;
      const 이름 = QuoteShapes.지금이름(모양분류, 모양);
      QuoteSide3D.크게(item.표시_품목명 + ' · ' + 이름, QuoteSide.강조장({ 종류: 모양분류, 문짝: 이름, 문짝설계: QuoteShapes.새모양설계(모양분류, 이름), 꼴: QuoteShapes.품목종류(item.표시_품목명), 폭: 모양분류 === '샤시' ? s.수량 : undefined }, 모양분류 === '샤시' ? 1 : QuoteShapes.배율(모양분류, 이름)));
    });
    body.appendChild(문3D);
  }
  body.appendChild(diff);

  // 기본 설명이 이번 건과 안 맞을 때가 있다(방화문 '보이는면만' 같은 것).
  // 에어테이블 원본은 두고 이 견적서에서만 바꾼다.
  const 설명버튼 = document.createElement('button');
  설명버튼.type = 'button';
  설명버튼.className = 'desc-btn';
  설명버튼.textContent = '설명';
  설명버튼.addEventListener('click', () => 설명열기(item));
  body.appendChild(설명버튼);

  // 사진은 구역 📷 → 태그 화면을 거쳐도 붙일 수 있지만, 품목을 다시 찾아야 한다.
  // 여기서 열면 사진 한 장 고르는 것으로 이 품목의 네모 표시까지 바로 간다.
  const 범위칸 = 범위칸만들기(item);
  const 몸통사진 = 사진버튼만들기(구역, item.체크_ID, item.표시_품목명);
  if (옆면버튼) {   // 흰 판 하나에: 작은 3D + 요약 / 어디까지 / 설명 · 사진 · 안 하는 것 (12/23 사장님이 고른 '가' 디자인)
    const 판 = document.createElement('div'), 도구 = document.createElement('div'), 안함 = document.createElement('button');
    판.className = 'i-sheet';
    도구.className = 'i-tools';
    안함.type = 'button';
    안함.className = 'i-not';
    안함.textContent = '안 하는 것';
    안함.addEventListener('click', () => { const b = 범위칸.querySelector('.sc-more') || 범위칸.querySelector('.sc-etc'); if (b.className === 'sc-more') b.click(); else b.focus(); });
    범위칸.classList.add('flat');
    도구.append(설명버튼, 몸통사진, 안함);
    판.append(옆면버튼, 범위칸, 도구);
    body.appendChild(판);
  }
  else body.append(범위칸, 몸통사진);

  // 체크 안 한 품목에도 사진을 붙일 수 있어야 한다. 현장에서 견적에 안 넣은 것도
  // 일단 찍어두면, 나중에 "그것도 넣어주세요" 할 때 사진 보고 바로 넣는다.
  // 체크 전에는 몸통 줄이 안 보이므로 제목 줄에 작은 버튼을 하나 더 둔다.
  // 사진만 붙고 견적에는 안 들어간다 - 견적 여부는 체크박스가 정한다.
  const 머리사진버튼 = 사진버튼만들기(구역, item.체크_ID, item.표시_품목명);
  head.insertBefore(머리사진버튼, head.querySelector('.i-amt'));

  box.appendChild(body);
  // 세부설정은 표처럼 한 줄씩: 처음엔 종류·높이·길이만, 나머지는 눌러 편다 (12/25 '가 · 표', quote_simple.js 표만들기).
  // 3D 요약 판이 있는 붙박이장·싱크대류와 상가 구역은 그대로 둔다
  if (!옆면버튼 && !상가인가()) body.classList.add('fold');

  const row = { item: item, box: box, head: head, body: body, diff: diff, shape: 모양칸, shapePic: 모양그림, side: 옆면버튼, door3d: 문3D, kind: 종류, half: 반창칸 && 반창칸.querySelector('input'), both: 양면칸 && 양면칸.querySelector('input'),
                cb: head.querySelector('input'), amt: head.querySelector('.i-amt'),
                num: body.querySelector('.qnum'), descBtn: 설명버튼, photoHead: 머리사진버튼,
                req: head.querySelector('.i-req'), scope: 범위칸 };
  if (QuoteZones.구역고르나(item, 구역)) {
    row.고정길이 = body.querySelector('.fixed-qty');
    row.몰딩 = 몰딩칸만들기(item, 구역, row);
    body.insertBefore(row.몰딩, body.firstChild);
  }
  ROWS.set(item.체크_ID, row);

  // 견적요청 금액으로 고정된 품목을 여기서 고치면 그때부터 방문견적 단가로 다시 계산한다
  const 고정풀기 = (s) => { if (s && s.고정) { delete s.고정; syncRow(row); } };

  // 체크한 품목의 금액을 누르면 직접 고친다 (현장에서 말로 알려준 금액 맞추기, 2026-11-01).
  // 금액 칸은 label 안이라 그냥 두면 체크가 풀린다 - 체크된 줄이면 막고 고치기 창을 연다.
  row.amt.addEventListener('click', (e) => {
    if (!state.선택[item.체크_ID]) return;
    e.preventDefault();
    e.stopPropagation();
    금액고치기(item, 구역, row);
  });

  /* 이벤트 */
  row.cb.addEventListener('change', () => {
    if (row.cb.checked && window.QuotePickView && QuotePickView.체크넘기기(item, 구역)) return;
    if (row.cb.checked) {
      state.선택[item.체크_ID] = {
        수량: 평형별 ? (item.평형별_설정길이 || 1) : item.기본수량,
        난이도: 1,
        옵션: 0,          // 종류 드롭다운에서 고른 순번. 종류가 하나뿐이면 항상 0.
      };
    } else {
      delete state.선택[item.체크_ID];
    }
    syncRow(row);
    refresh();
    persist();
    if (row.cb.checked) 이중계산경고(item);
  });

  diff.addEventListener('change', () => {
    const s = state.선택[item.체크_ID];
    if (!s) return;
    고정풀기(s);
    s.난이도 = parseFloat(diff.value) || 1;
    refresh();
    persist();
  });

  if (모양칸) {
    모양칸.addEventListener('change', () => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      if (모양칸.value === 배율설정) { 모양칸.value = s.모양 || ''; ShapeSet.열기({ 품목명: item.표시_품목명 }); return; }
      고정풀기(s);
      if (모양칸.value) {
        s.모양 = 모양칸.value;
        s.난이도 = 모양난이도(item, s);
      } else {
        delete s.모양;
        delete s.손잡이;
        s.난이도 = 1;
      }
      if (!QuoteShapes.MDF가능(모양분류, s.모양)) delete s.MDF;
      // '2중창 · 시스템창 + 단창' 은 2중창 단가에 곱하는 배율이라 종류도 2중창으로
      if (s.모양 === QuoteShapes.시스템둘모양) {
        const 둘 = (item.옵션들 || []).findIndex((o) => o.품목명 === '샤시(2중창)');
        if (둘 >= 0 && 둘 !== (s.옵션 || 0)) { s.옵션 = 둘; toast('종류도 2중창으로 바꿨어요'); }
      }
      syncRow(row);
      // 처음 고른 문 모양을 아직 모양을 안 고른 다른 문 품목에도 기본으로 깐다 (판넬문 MDF 막기도 같이)
      const 따라 = QuoteShapes.같은분류에깔기(state.선택, (id) => (ROWS.get(id) ? ROWS.get(id).item.표시_품목명 : ''), item.체크_ID, s.모양, s.MDF, s.손잡이,
        (id) => 종류이름of(ROWS.get(id).item, state.선택[id]));
      따라.forEach((id) => syncRow(ROWS.get(id)));
      if (따라.length) toast('다른 ' + QuoteShapes.분류글(모양분류) + ' ' + 따라.length + '개에도 ' + s.모양 + ' 모양을 넣었어요');
      refresh();
      persist();
    });
  }

  if (row.half) {
    row.half.addEventListener('change', () => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      고정풀기(s);
      if (row.half.checked) s.반창 = true; else delete s.반창;
      반창칸.classList.toggle('on', row.half.checked);
      refresh();
      persist();
    });
  }

  if (row.both) {
    row.both.addEventListener('change', () => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      고정풀기(s);
      if (row.both.checked) s.양쪽면 = true; else delete s.양쪽면;
      syncRow(row);
      refresh();
      persist();
    });
  }

  if (종류) {
    종류.addEventListener('change', () => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      고정풀기(s);
      s.옵션 = parseInt(종류.value, 10) || 0;
      // 새 종류에 없는 모양이면 모양과 그 배율을 뺀다 (2중창 ×1.5 가 단창에 남지 않게). 손으로 고친 난이도는 그대로
      if (모양분류 === '샤시' && s.모양 && !QuoteShapes.샤시맞나(s.모양, 종류이름of(item, s))) {
        if (s.난이도 === 모양난이도(item, s)) s.난이도 = 1;
        delete s.모양;
      }
      syncRow(row);
      refresh();
      persist();
    });
  }

  if (!평형별) {
    const 한칸 = 옆면버튼 ? 0.5 : 1;
    if (옆면버튼) { row.num.step = '0.5'; row.num.inputMode = 'decimal'; }
    const 바꾸기 = (v) => {
      const s = state.선택[item.체크_ID];
      if (!s) return;
      고정풀기(s);
      // 1 미만이나 최대수량 초과로 못 가게 막는다. 붙박이장류 폭은 0.5m 씩 (12/23)
      s.수량 = Math.max(1, Math.min(item.최대수량, Math.round(v / 한칸) * 한칸 || 1));
      row.num.value = s.수량;
      refresh();
      persist();
    };
    body.querySelector('.minus').addEventListener('click', (e) => {
      e.preventDefault();
      바꾸기((state.선택[item.체크_ID] || {}).수량 - 한칸);
    });
    body.querySelector('.plus').addEventListener('click', (e) => {
      e.preventDefault();
      바꾸기((state.선택[item.체크_ID] || {}).수량 + 한칸);
    });
    row.num.addEventListener('change', () => 바꾸기(parseFloat(row.num.value)));
  }

  syncRow(row);
  return box;
}

function 모양선택지(분, 품목명) {
  return '<option value="">모양 고르기</option>' + QuoteShapes.모양들(분, 품목명).map((m) =>
    '<option value="' + esc(m.이름) + '">' + esc(m.이름) + ' ×' + QuoteShapes.배율글(m.배율) + '</option>').join('') +
    // 그림 없이 글로 고르는 품목(몰딩·벽·그 밖)은 고르기 창이 없어 여기서 배율 설정을 연다 (12/24 사장님)
    (window.ShapeSet && !QuoteShapes.그림분류(분) ? '<option value="' + 배율설정 + '">⚙ 배율 설정</option>' : '');
}
const 배율설정 = '__set';
// 새로 넣은 모양을 받으면(새 모양 추가에서 돌아왔을 때) 이미 그려진 줄의 고르기 칸에도 넣는다. 고른 값은 그대로 (12/23)
function 모양칸새로() {
  ROWS.forEach((row) => {
    if (!row.shape) return;
    const v = row.shape.value;
    row.shape.innerHTML = 모양선택지(QuoteShapes.분류(row.item.표시_품목명), row.item.표시_품목명);
    row.shape.value = v;
  });
}
document.addEventListener('shape-list', 모양칸새로);

/* 순서·배율 설정(quote_shape_set.js)을 저장하면, 지금 쓰던 견적에서 그 모양의 배율 그대로인 줄만 새 배율로 맞춘다.
   난이도를 손으로 고쳤거나 금액을 고정한 줄은 그대로 둔다 (12/23 사장님) */
document.addEventListener('shape-setting', (e) => {
  const 새 = QuoteShapes.숨김목록(), 맞출 = [];
  const 셈 = (id) => { const s = state.선택[id]; return 모양난이도(ROWS.get(id).item, s); };
  QuoteShapes.숨김넣기(e.detail.전);
  Object.keys(state.선택).forEach((id) => { const s = state.선택[id]; if (s.모양 && !s.고정 && ROWS.get(id) && 셈(id) === s.난이도) 맞출.push(id); });
  QuoteShapes.숨김넣기(새);
  모양칸새로();
  맞출.forEach((id) => { state.선택[id].난이도 = 셈(id); syncRow(ROWS.get(id)); });
  // 옆면 배율은 고른 줄에 바로 쓰인다 (12/25)
  if (맞출.length || Object.keys(state.선택).some((id) => state.선택[id].옆면)) { refresh(); persist(); }
});

// 고른 모양의 난이도. 붙박이장·신발장·수납장은 앞면 + 옆면 세트의 난이도 하나 (12/25 사장님, quote_side.js)
function 모양난이도(item, s) {
  const 분 = QuoteShapes.분류(item.표시_품목명);
  return s.옆면 && s.옆면.한배율 ? QuoteSide.세트배율(분, s.모양, s.옆면, s.손잡이) : QuoteShapes.배율(분, s.모양, s.손잡이);
}

/* 🧊 옆면 고르기 (12/23). 금액 규칙은 quote_side.js, 3D 창은 quote_side_pick.js */
function 옆면고르기(item, 구역, row, 평형별) {
  const s = state.선택[item.체크_ID];
  if (!s) return;
  const 분 = QuoteShapes.분류(item.표시_품목명);
  // 창에서 문짝을 바꿨으면 그 배율로 (안 바꿨으면 손으로 고친 난이도 그대로)
  const 문칸 = (문, 옆면) => (문 ? { 모양: 문.모양, 손잡이: undefined, 난이도: 모양난이도(item, { 모양: 문.모양, 옆면: 옆면 }) } : {});
  QuoteSidePick.열기({
    품목명: item.표시_품목명, 종류: QuoteSide.종류(item.표시_품목명, item.단위), 폭: s.수량, 최대폭: item.최대수량, 폭고정: 평형별, 옆면: s.옆면,
    분류: 분, 모양: s.모양, 손잡이: s.손잡이,
    // 고치면 고정 금액은 풀리므로 단가로 계산한 금액을 보여 준다
    금액: (폭, 옆면, 문) => {
      const 줄 = 품목줄(item, 구역, Object.assign({}, s, { 수량: 폭, 옆면: 옆면, 고정: null }, 문칸(문, 옆면)));
      const 몫 = QuoteCalc.옆면몫(줄);
      const 합 = QuoteCalc.lineAmount(줄);
      return { 앞면: 합 - (몫 ? 몫.금액 : 0), 옆면: 몫 ? 몫.금액 : 0 };
    },
    고름: (폭, 옆면, 문) => {
      // 창에 보이던 민자 그대로 [이대로 넣기] 하면 민자를 고른 것 (손으로 고친 난이도·고정 금액이 있으면 안 건드린다)
      if (!문 && !s.모양 && !s.고정 && (s.난이도 || 1) === 1) 문 = { 모양: '민자' };
      if (!문 && 폭 === s.수량 && !옆면 && !s.옆면) return;   // 바뀐 게 없으면 고정 금액을 풀지 않는다
      delete s.고정;
      s.수량 = 폭;
      if (옆면) s.옆면 = QuoteSide.고른값(옆면);
      else delete s.옆면;
      if (문) {   // '모양 고르기' 에서 고른 것과 똑같이 (난이도, 같은 분류에 깔기까지)
        delete s.손잡이;
        row.shape.value = 문.모양;
        row.shape.dispatchEvent(new Event('change'));
      }
      큰장같이체크(구역, 옆면 || {}, s);
      syncRow(row);
      refresh();
      persist();
    },
  });
}

/* 싱크대 모양에서 켠 냉장고장·키큰장은 자기 품목(냉장고장·수납장) 단가로 계산한다 (12/23) - 안 체크된 것만 체크해 준다.
   끌 때는 사장님이 따로 넣은 것일 수 있어 그대로 둔다 */
function 큰장같이체크(구역, 옆면, 싱크줄) {
  const 켠 = QuoteSide.큰장표.filter((k) => 옆면[k.이름]);
  if (!켠.length) return;
  const 품목들 = (MASTER.zones.find((z) => z.구역 === 구역) || { items: [] }).items, 넣음 = [], 없음 = [];
  켠.forEach((k) => {
    const it = 품목들.find((x) => x.표시_품목명 === k.품목), r = it && ROWS.get(it.체크_ID);
    if (!r) 없음.push(k.이름);
    else if (!state.선택[it.체크_ID]) { 
      r.cb.click();
      const 장 = state.선택[it.체크_ID];
      장.수량 = 1;
      // 3D 에 싱크대와 같은 문짝으로 그려지니 금액도 같은 모양으로 (오픈 선반은 큰 장엔 안 그린다)
      if (싱크줄.모양 && 싱크줄.모양 !== '오픈 선반' && !장.모양) {
        const 장분 = QuoteShapes.분류(it.표시_품목명);
        장.모양 = QuoteShapes.모양들(장분, it.표시_품목명).some((m) => m.이름 === 싱크줄.모양) ? 싱크줄.모양 : '민자';   // 싱크대에만 있는 모양이면 민자로
        if (싱크줄.손잡이) 장.손잡이 = 싱크줄.손잡이;
        장.난이도 = QuoteShapes.배율(장분, 장.모양, 장.손잡이);
      }
      syncRow(r); 넣음.push(k.이름 === k.품목 ? k.이름 : k.이름 + '(수납장)'); }
  });
  if (없음.length) toast(없음.join('·') + ' 품목이 이 구역에 없어요. 금액은 따로 넣어 주세요');
  else if (넣음.length) toast(넣음.join('·') + ' 품목도 체크했어요. 길이를 확인해 주세요');
}

/* 품목 금액 직접 고치기 (2026-11-09 사장님). 맨 위 합계를 고치면 인건비·자재비가 자동 계산 비율로 나뉘고,
   그 인건비·자재비를 다시 각각 고칠 수 있다(그러면 합계 = 둘의 합). 자재를 업자가 대는 건이 있어 둘이 따로 정해진다.
   적은 두 값을 더한 게 그 줄 금액이고 '고정' 금액으로 둔다 (견적요청 고정과 같은 칸 - 수량·난이도·종류를
   바꾸면 풀리고 단가 계산으로 돌아간다). 여러 번 고쳐도 '원래' 는 처음 금액을 남긴다.
   창: 처음엔 지금 인건비·자재비가 들어 있다. 치는 동안 천 단위 쉼표, ✕ 는 그 칸을 비운다(= 0원),
   [원래 금액으로] 는 고침을 푼다. */
let 금액창 = null;   // { item, 구역, row, 원래, 요청고정 }

function 금액고치기(item, 구역, row) {
  const s = state.선택[item.체크_ID];
  if (!s) return;
  const 지금줄 = 품목줄(item, 구역, s);
  const 지금 = QuoteCalc.lineAmount(지금줄);
  const 지금인건비 = QuoteCalc.lineWage(지금줄);
  const 요청고정 = s.고정 && !s.고정.고침 ? s.고정 : null;
  const 원래 = s.고정 && s.고정.원래 != null ? s.고정.원래 : 지금;
  금액창 = { item: item, 구역: 구역, row: row, 원래: 원래, 요청고정: 요청고정, 자동: null };
  $('#amtTitle').textContent = '‘' + 지금줄.품목명 + '’ 금액';
  // 자동 계산 값 (견적요청 금액이면 그 금액) — 고친 뒤에도 무엇이 자동값이었는지 보이게
  const 자동줄 = 요청고정 || (s.고정 && s.고정.요청) || null;
  const 자동 = 자동줄
    ? { 금액: 자동줄.금액, 인건비: 자동줄.인건비 }
    : (() => { const 줄 = 품목줄(item, 구역, Object.assign({}, s, { 고정: null }));
               return { 금액: QuoteCalc.lineAmount(줄), 인건비: QuoteCalc.lineWage(줄) }; })();
  금액창.자동 = 자동;
  $('#amtOrig').textContent = 자동.인건비 == null
    ? '자동 계산 ' + won(자동.금액)
    : '자동 계산 ' + won(자동.금액) + ' (인건비 ' + won(자동.인건비) + ' · 자재비 ' + won(자동.금액 - 자동.인건비) + ')';
  // 나뉘어 있지 않은 줄(예전 직접 입력)은 전액을 인건비 칸에 두고 자재비는 비운다
  const 인 = 지금인건비 == null ? 지금 : 지금인건비;
  $('#amtWage').value = QuoteCalc.금액포맷(String(인));
  $('#amtMat').value = 지금인건비 == null ? '' : QuoteCalc.금액포맷(String(지금 - 인));
  $('#amtReset').hidden = !(s.고정 && s.고정.고침);
  금액창합계();
  $('#amtBack').hidden = false;
  $('#amtSheet').hidden = false;
  const inp = $('#amtTotal');
  inp.focus();
  inp.setSelectionRange(inp.value.length, inp.value.length);
}

// 적은 인건비·자재비 (빈 칸은 0원)
function 금액창값() {
  const 칸 = (id) => { const v = QuoteCalc.금액파싱($(id).value); return isFinite(v) ? v : 0; };
  const 인건비 = 칸('#amtWage'), 자재비 = 칸('#amtMat');
  return { 금액: 인건비 + 자재비, 인건비: 인건비, 자재비: 자재비 };
}

// 인건비·자재비 중 하나를 고쳤을 때 (고친칸 '#amtWage' | '#amtMat' | 없음).
// [합계 고정] 이면 합계는 그대로, 다른 칸 = 합계 − 고친 칸. 아니면 합계 = 둘의 합.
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
  // 인건비가 합계보다 크면 자재비가 마이너스가 된다 - 빨갛게 보여준다
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.toggle('minus', 금액창값()[id === '#amtWage' ? '인건비' : '자재비'] < 0));
  $('#amtSplit').textContent = '합계를 고치면 인건비·자재비가 자동 계산 비율로 나뉩니다';
}

// 합계를 고치면 자동 계산 비율로 인건비·자재비를 나눈다 (나눌 수 없는 줄이면 전부 인건비)
function 금액창나눔() {
  if (!금액창) return;
  const 합 = QuoteCalc.금액파싱($('#amtTotal').value);
  const 자 = 금액창.자동;
  const 나눔 = QuoteCalc.금액나누기(isFinite(합) ? 합 : 0, 자.인건비, 자.금액);
  const 인 = 나눔.인건비 == null ? 나눔.금액 : 나눔.인건비;
  const 칸 = (v) => (isFinite(합) ? QuoteCalc.금액포맷(String(v)) : '');
  $('#amtWage').value = 칸(인);
  $('#amtMat').value = 칸(나눔.금액 - 인);
  ['#amtWage', '#amtMat'].forEach((id) => $(id).classList.remove('minus'));
}

function 금액창닫기() {
  $('#amtBack').hidden = true;
  $('#amtSheet').hidden = true;
  금액창 = null;
}

/* 확인(되돌리기=false) 또는 [원래 금액으로](되돌리기=true) */
function 금액창적용(되돌리기) {
  const c = 금액창;
  if (!c) return;
  const s = state.선택[c.item.체크_ID];
  if (!s) { 금액창닫기(); return; }
  if (되돌리기) {
    // 견적요청 금액을 고쳤던 거면 견적요청 금액으로, 아니면 단가 계산으로
    if (s.고정 && s.고정.고침) {
      if (s.고정.요청) s.고정 = s.고정.요청; else delete s.고정;
    }
  } else {
    s.고정 = Object.assign({}, 금액창값(), {
      고침: true, 원래: c.원래,
      범위: c.요청고정 ? c.요청고정.범위 : (s.고정 && s.고정.범위),
      요청: c.요청고정 || (s.고정 && s.고정.요청) || null,
    });
  }
  const row = c.row;
  금액창닫기();
  persist();
  syncRow(row);
  refresh();
}

['#amtTotal', '#amtWage', '#amtMat'].forEach((id) => {
  const el = $(id);
  el.addEventListener('input', () => {
    const 새값 = QuoteCalc.금액포맷(el.value);
    if (새값 !== el.value) el.value = 새값;
    if (id === '#amtTotal') 금액창나눔(); else 금액창합계(id);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    금액창적용(false);
  });
});
document.querySelectorAll('#amtSheet .amt-x').forEach((b) => b.addEventListener('click', () => {
  const el = document.getElementById(b.dataset.for);
  el.value = '';
  if (b.dataset.for === 'amtTotal') 금액창나눔(); else 금액창합계('#' + b.dataset.for);
  el.focus();
}));
// [합계 고정] 은 이 기기에 기억한다 (처음엔 켜짐)
try { $('#amtLock').checked = localStorage.getItem('amtLock') !== '0'; } catch (e) {}
$('#amtLock').addEventListener('change', () => {
  try { localStorage.setItem('amtLock', $('#amtLock').checked ? '1' : '0'); } catch (e) {}
});
$('#amtOk').addEventListener('click', () => 금액창적용(false));
$('#amtReset').addEventListener('click', () => 금액창적용(true));
$('#amtCancel').addEventListener('click', 금액창닫기);
$('#amtBack').addEventListener('click', 금액창닫기);

/* 저장된 상태를 한 행의 컨트롤에 반영한다 */
function syncRow(row) {
  const s = state.선택[row.item.체크_ID];
  row.cb.checked = !!s;
  row.body.hidden = !s;
  row.box.classList.toggle('on', !!s);
  if (s) {
    if (row.num) row.num.value = s.수량;
    row.diff.value = String(s.난이도 || 1);
    // 문짝 × 손잡이 배율(1.95 등)은 목록에 없을 수 있다 - 빈칸으로 보이지 않게 그 값을 넣는다
    if (row.diff.selectedIndex < 0) {
      row.diff.add(new Option('난이도 ' + s.난이도, String(s.난이도)));
      row.diff.value = String(s.난이도);
    }
    if (row.shape) row.shape.value = s.모양 ? QuoteShapes.지금이름(QuoteShapes.분류(row.item.표시_품목명), s.모양) : '';
    const 분 = QuoteShapes.분류(row.item.표시_품목명), 보일모양 = PlanQuote.기본모양(s, 분, 종류이름of(row.item, s));
    if (row.shapePic) { row.shapePic.innerHTML = ShapePick.버튼글(분, 보일모양, s.MDF, s.손잡이); row.shapePic.classList.toggle('empty', !보일모양); }
    if (row.door3d) row.door3d.hidden = !보일모양;
    if (row.kind) { row.kind.value = String(s.옵션 || 0); [...row.kind.options].forEach((o) => { if (o.dataset.old) o.hidden = !o.selected; }); }
    if (row.half) { row.half.checked = !!s.반창; row.half.parentNode.classList.toggle('on', !!s.반창); }
    if (row.both) { row.both.checked = !!s.양쪽면; row.both.parentNode.classList.toggle('on', !!s.양쪽면); }
    if (row.scope) 범위칸그리기(row.scope, row.item, s);
    if (row.몰딩새로) row.몰딩새로(s);
  }
  if (row.req) {
    row.req.hidden = !(s && s.고정);
    // 견적요청에서 넘어온 금액인지, 여기서 직접 고친 금액인지
    // 머리줄은 품목명·금액이 같이 있어 짧게. 원래 금액은 인건비·자재비 줄 아래에 (refresh)
    row.req.textContent = s && s.고정 && s.고정.고침 ? '고침' : '견적요청';
  }
  // 제목 줄 사진 버튼은 견적에 안 넣었는데 사진은 있는 품목에만 보인다 (12/24 '가 · 정리').
  // 안 넣은 품목의 사진은 구역 [사진] → 품목 태그로 붙인다
  if (row.photoHead) row.photoHead.hidden = !!s || !사진가능 || !표시된품목.has(row.item.체크_ID);
  간단히('줄', row);
  if (row.descBtn) {
    const 고침 = !!(state.설명 && state.설명[row.item.체크_ID]);
    row.descBtn.classList.toggle('on', 고침);
    row.descBtn.textContent = 고침 ? '설명 고침' : '설명';
  }
}

/* ---------- 전체 조정 ---------- */
function buildAdjust() {
  document.querySelectorAll('.adj-name').forEach((sel) => {
    sel.innerHTML = '<option value="">선택 안 함</option>';
    MASTER.adjustments.forEach((a) => {
      const o = document.createElement('option');
      o.value = a.항목명;
      o.textContent = a.항목명;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      const slot = +sel.dataset.slot;
      if (!sel.value) { state.조정[slot] = null; }
      else {
        const found = MASTER.adjustments.find((a) => a.항목명 === sel.value);
        // 항목을 고르면 그 항목의 기본비율이 자동으로 채워진다. 이후 비율만 따로 바꿀 수 있다.
        state.조정[slot] = { 항목명: sel.value, 비율: found ? found.기본비율 : 0 };
      }
      syncAdjust();
      refresh();
      persist();
    });
  });

  document.querySelectorAll('.adj-pct').forEach((sel) => {
    비율목록.forEach((v) => {
      const o = document.createElement('option');
      o.value = String(v);
      o.textContent = (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
      sel.appendChild(o);
    });
    // 맨 끝 '직접입력' (2026-11-02): % 대신 금액을 적는다 - '-150,000원' 이면 총액에서 15만원을 뺀다
    const 직접 = document.createElement('option');
    직접.value = 'won';
    직접.textContent = '직접입력';
    sel.appendChild(직접);
    // 금액 칸은 그 줄 바로 아래. '직접입력' 일 때만 보인다
    const won칸 = document.createElement('input');
    won칸.type = 'text'; won칸.inputMode = 'numeric'; won칸.autocomplete = 'off';
    won칸.className = 'adj-won'; won칸.dataset.slot = sel.dataset.slot; won칸.hidden = true;
    won칸.placeholder = '-150,000원 (빼면 앞에 -)';
    sel.parentElement.after(won칸);
    won칸.addEventListener('input', () => {
      const a = state.조정[+sel.dataset.slot];
      if (!a) return;
      won칸.value = QuoteCalc.금액포맷(won칸.value);
      const n = QuoteCalc.금액파싱(won칸.value);
      a.금액 = isNaN(n) ? 0 : n;
      refresh();
      persist();
    });
    sel.addEventListener('change', () => {
      const slot = +sel.dataset.slot;
      const a = state.조정[slot];
      if (a) {
        if (sel.value === 'won') {
          // 할인이 대부분이라 '-' 를 먼저 넣어 둔다. 더하는 금액이면 지우고 쓴다
          a.금액 = 0; a.비율 = 0;
        } else {
          delete a.금액;
          a.비율 = parseFloat(sel.value) || 0;
        }
        syncAdjust();
        refresh();
        persist();
        if (sel.value === 'won') won칸.focus();
      }
    });
  });
  syncAdjust();
}

// '업자단가' 는 '업체조정가' 로 이름을 바꿨다 (2026-11-02, 에어테이블 전체조정항목). 저장함·다시 담은 견적의 예전 이름도 새 이름으로
function 조정이름맞추기() {
  state.조정.forEach((a) => { if (a && a.항목명 === '업자단가') a.항목명 = '업체조정가'; });
}

function syncAdjust() {
  조정이름맞추기();
  document.querySelectorAll('.adj-name').forEach((sel) => {
    const a = state.조정[+sel.dataset.slot];
    sel.value = a ? a.항목명 : '';
  });
  document.querySelectorAll('.adj-pct').forEach((sel) => {
    const a = state.조정[+sel.dataset.slot];
    const 금액 = a && QuoteCalc.금액조정(a);
    sel.value = 금액 ? 'won' : a ? String(a.비율) : '0';
    sel.disabled = !a;
    const won칸 = document.querySelector('.adj-won[data-slot="' + sel.dataset.slot + '"]');
    if (won칸) {
      won칸.hidden = !금액;
      // 지금 적고 있는 칸은 건드리지 않는다 (커서가 튄다)
      if (금액 && document.activeElement !== won칸) won칸.value = a.금액 ? QuoteCalc.금액포맷(String(a.금액)) : '-';
    }
  });
}

/* ---------- 계산 및 갱신 ---------- */
/* 종류 드롭다운에서 고른 옵션. 종류가 하나뿐이면 그 하나를 돌려준다. */
function 고른옵션(item, s) {
  const list = item.옵션들 || [];
  return list[(s && s.옵션) || 0] || list[0] || item;
}

// 샤시 기본 모양은 고른 종류(단창·2중창·시스템)를 따른다. '분합창' 처럼 업체가 부른 이름의 줄도 종류로 본다
function 종류이름of(item, s) { const o = 고른옵션(item, s); return (o && o.품목명) || item.표시_품목명; }

// 전체공통의 평형별 몰딩 줄인가
const 평형줄인가 = (item, 구역) => item.적용평형 !== '공통' && QuoteZones.구역고르나(item, 구역);

/* 체크한 마스터 품목 하나 → 계산·발행용 줄 */
function 품목줄(item, 구역, s) {
  // 종류를 고르는 품목이면 고른 종류의 단가·설명을 쓴다
  const o = 고른옵션(item, s);
  // 견적요청에서 넘어온 품목(quote_request.js 요청넣기)은 견적요청에서 계산한 금액을 그대로 쓴다.
  // 품목·설명은 이 품목 것이고 금액만 고정이다. 수량·난이도·종류를 여기서 고치면 고정이 풀린다.
  const 고정 = s.고정;
  const 덧 = [];
  // 종류가 여럿이면 견적서에 '샤시1 (시스템샤시)' 처럼 어느 종류인지 남긴다
  if ((item.옵션들 || []).length > 1) 덧.push(o.품목명);
  if (고정 && 고정.범위) 덧.push(고정.범위);     // '문틀만 시공' 처럼 기본과 다른 시공범위
  const 반창 = !!(s.반창 && 샤시품목인가(item));
  if (반창) 덧.push('반창');
  const 현관 = 시공면문인가(item), 양쪽면 = !!(s.양쪽면 && 현관);
  if (현관 && !(고정 && 고정.범위)) 덧.push(양쪽면 ? '양쪽면' : '안쪽면');
  const 설명 = (state.설명 && state.설명[item.체크_ID]) || o.품목설명;
  // 📐 도면 견적 핀 번호 (2026-11-30) — 견적서에서 도면 번호와 품목을 잇는다
  const 핀 = window.PlanQuoteView ? window.PlanQuoteView.핀번호들(item.체크_ID) : [];
  // 몰딩·걸레받이를 몇 구역만 하면 견적서에 어느 구역인지: '몰딩 (30평 · 거실·방1)'
  const 몰딩 = s.구역들 && QuoteZones.구역고르나(item, 구역) ? s.구역들 : null;
  const 몰딩류 = QuoteZones.파생대상인가(item.표시_품목명) && state.방기준 !== '옛', 집 = QuoteZones.집방수(state, item.적용평형);
  // 전체인데 방 수가 평형 기본과 다르면 '몰딩 (30평 · 방 4개)'
  const 방다름 = !몰딩 && 몰딩류 && 평형줄인가(item, 구역) && 집 !== QuoteZones.기본방수(item.적용평형);
  const 몰딩글 = 몰딩 ? 몰딩.map((z) => 표시구역명(z)).join('·') : 방다름 ? '방 ' + 집 + '개' : '';
  return 모양설명붙이기(Object.assign(핀.length ? { 도면핀: 핀 } : {}, {
    체크_ID: item.체크_ID,
    // 바꾼 이름으로 내보낸다. 발행 스냅샷·견적서·카톡 텍스트가 전부 이걸 쓴다.
    구역: 견적서구역명(구역),
    품목명: (몰딩글 ? item.표시_품목명.replace(/\)$/, ' · ' + 몰딩글 + ')') : item.표시_품목명) + (덧.length ? ' (' + 덧.join(' · ') + ')' : ''),
    단위: o.단위,
    수량: s.수량,
    난이도: s.난이도 || 1,
    인건비단가: o.인건비단가,
    // 필름 자재비는 견적 단위로 정한다. 품목에 저장된 값을 덮어쓴다.
    자재비단가: 적용자재비(),
    자재소모량: QuoteZones.시공면소모량(QuoteZones.반창소모량(o.자재소모량, 반창), 양쪽면),
    // 이 견적에서만 고친 설명이 있으면 그것을 쓴다
    품목설명: 현관 ? QuoteZones.시공면설명(설명, 양쪽면) : 설명,
    견적기준: 방다름 ? '방 ' + 집 + '개 전체길이 ' + s.수량 + (o.단위 || 'm') + ' 기준입니다' : 몰딩글 ? 몰딩.map((z) => 표시구역명(z) + (z === '거실' ? '(주방·현관 포함)' : '')).join('·') + ' ' + s.수량 + (o.단위 || 'm') + ' 기준입니다' : o.견적기준,
    공통설명: o.공통설명,
  }, 양쪽면 ? { 양쪽면: true } : {}, 몰딩 ? { 몰딩구역: { 고른: 몰딩 } } : {}, 몰딩류 && item.적용평형 !== '공통' ? { 몰딩방수: 집 } : {}, 모양줄(item, s), QuoteSide.가능(item.표시_품목명, o.단위) ? QuoteSide.줄칸(s.옆면, s.수량, QuoteSide.종류(item.표시_품목명, o.단위),
    s.옆면 && s.옆면.한배율 ? s.난이도 || 1 : QuoteSide.식탁문배율(s.모양, QuoteShapes.배율(QuoteShapes.분류(item.표시_품목명), s.모양, s.손잡이))) : {}, 옆면배율줄(item, o.단위), 범위줄(item, s), 고정 ? { 직접금액: 고정.금액, 인건비: 고정.인건비, 자재비: 고정.자재비 } : {}));
}

// 견적서에서 업체가 옆면을 바꿔 볼 때 쓸 배율 (난이도 설정에서 고친 것만, 12/25). 견적서는 설정을 안 받으니 줄에 싣는다
function 옆면배율줄(item, 단위) {
  const 정한 = {};
  Object.entries(QuoteShapes.옆면설정()).forEach(([k, v]) => { if (QuoteSide.옆면표.some((t) => t.이름 === k)) 정한[k] = v; });   // 세트 난이도는 모양들에 싣는다
  return QuoteSide.종류(item.표시_품목명, 단위) === '장' && Object.keys(정한).length ? { 옆면배율: 정한 } : {};
}

/* ✅/❌ 시공 범위 (2026-12-15) — 견적서에 '시공함 / 시공 안 함' 두 칸, 맨 아래 '포함 안 된 것' 으로 나간다 */
function 범위줄(item, s) {
  const r = s && QuoteScope.줄범위(s.범위, item.표시_품목명);
  return r ? { 시공범위: r } : {};
}

/* 체크한 품목 안의 시공 범위 칸: 부위 버튼(누를 때마다 안 정함 → ✅ 함 → ❌ 안 함), 창은 유리 테두리 실리콘 셋 중 하나,
   [＋ 안 하는 것 적기] (몰딩 윗면·콘센트 주변 같은 것). 견적서에 그대로 크게 나간다 */
function 범위칸만들기(item) {
  const el = document.createElement('div');
  el.className = 'scope';
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    const s = state.선택[item.체크_ID];
    if (!s) return;
    const r = s.범위 = s.범위 || {};
    if (b.dataset.part) {
      r.부위 = r.부위 || {};
      const 다음 = QuoteScope.다음상태(r.부위[b.dataset.part] || '');
      if (다음) r.부위[b.dataset.part] = 다음; else delete r.부위[b.dataset.part];
    } else if (b.dataset.sil) {
      r.실리콘 = r.실리콘 === b.dataset.sil ? '' : b.dataset.sil;
    } else if (b.classList.contains('sc-more')) {
      el._기타열림 = true;
    }
    범위칸그리기(el, item, s);
    if (b.classList.contains('sc-more')) { const i = el.querySelector('.sc-etc'); if (i) i.focus(); }
    persist();
  });
  el.addEventListener('change', (e) => {
    if (!e.target.classList.contains('sc-etc')) return;
    const s = state.선택[item.체크_ID];
    if (!s) return;
    s.범위 = s.범위 || {};
    s.범위.기타 = e.target.value.trim();
    persist();
  });
  return el;
}

function 범위칸그리기(el, item, s) {
  const 부위들 = QuoteScope.부위들(item.표시_품목명), 납작 = el.classList.contains('flat');
  const r = (s && s.범위) || {};
  const 부위 = r.부위 || {};
  const H = [];
  // 세부설정 '가 · 표' (12/25): 다른 줄과 같은 모양으로 한 줄씩 (quote_simple.js 표만들기)
  if (el.closest('.fold')) {
    const 줄 = (이름, 칸) => '<div class="tr"><em>' + 이름 + '</em>' + 칸 + '</div>';
    if (부위들.length) H.push(줄('어디까지', '<div class="tseg">' + 부위들.map((p) => {
      const v = 부위[p] || '';
      return '<button type="button" class="' + (v === '함' ? 'yes' : v === '안함' ? 'no' : '') + '" data-part="' + esc(p) + '">' + (v === '함' ? '✓ ' : v === '안함' ? '✕ ' : '') + esc(p.replace('(창짝)', '')) + '</button>';
    }).join('') + '</div>'));
    if (QuoteScope.실리콘필요(item.표시_품목명)) H.push(줄('실리콘', '<div class="tseg">' + QuoteScope.실리콘들.map((v) =>
      '<button type="button" data-sil="' + esc(v) + '"' + (r.실리콘 === v ? ' class="on"' : '') + '>' + esc(v.replace('떼고 ', '')) + '</button>').join('') + '</div>'));
    H.push(줄('안 함', '<input class="sc-etc" type="text" placeholder="그 밖에 안 하는 것" value="' + esc(r.기타 || '').replace(/"/g, '&quot;') + '">'));
    el.innerHTML = H.join('');
    return;
  }
  if (부위들.length) {
    H.push('<div class="sc-row"><span class="sc-lb">' + (납작 ? '어디까지 시공하나요?' : '어디까지?') + '</span>' + 부위들.map((p) => {
      const v = 부위[p] || '';
      return '<button type="button" class="sc-part' + (v === '함' ? ' yes' : v === '안함' ? ' no' : '') + '" data-part="' + esc(p) + '">' +
        (v === '함' ? (납작 ? '✓ ' : '✅ ') : v === '안함' ? (납작 ? '✕ ' : '❌ ') : '') + esc(p) + '</button>';
    }).join('') + '</div>');
  }
  if (QuoteScope.실리콘필요(item.표시_품목명)) {
    H.push('<div class="sc-row"><span class="sc-lb">유리 테두리 실리콘' + (상가인가() && !r.실리콘 ? ' <b class="sc-need">꼭 고르기</b>' : '') + '</span>' +
      '<div class="sc-seg">' + QuoteScope.실리콘들.map((v) =>
        '<button type="button" data-sil="' + esc(v) + '"' + (r.실리콘 === v ? ' class="on"' : '') + '>' + esc(v) + '</button>').join('') + '</div></div>');
  }
  if (r.기타 || el._기타열림) {
    H.push('<input class="sc-etc" type="text" placeholder="그 밖에 시공 안 하는 것 (예: 몰딩 윗면)" value="' + esc(r.기타 || '') + '">');
  } else {
    H.push('<button type="button" class="sc-more">＋ 안 하는 것 적기</button>');
  }
  el.innerHTML = H.join('');
}

/* 새로 넣은 모양(12/23)에 적어 둔 '같이 하는 작업'(실리콘 작업 필요·창살도 같이 작업)은 따로 칸을 두지 않고
   그 줄 품목설명 끝에 붙여 내보낸다 (사장님: 기존 품목설명 활용). 이미 적혀 있는 글은 또 붙이지 않는다 */
function 모양설명붙이기(줄) {
  if (!줄 || !줄.모양 || !줄.모양분류) return 줄;
  const 더할 = QuoteShapes.작업설명(줄.모양분류, 줄.모양).filter((t) => String(줄.품목설명 || '').indexOf(t) < 0);
  if (더할.length) 줄.품목설명 = [줄.품목설명 || ''].concat(더할.map((t) => '· ' + t)).filter(Boolean).join('\n');
  const 설 = QuoteShapes.새모양설계(줄.모양분류, 줄.모양);
  if (설) 줄.모양설계 = 설;   // 견적서는 새 모양 목록을 안 받으니 그림 설계를 줄에 싣는다
  const 손설 = 줄.손잡이 ? QuoteShapes.손잡이설계(줄.손잡이) : null;
  if (손설) 줄.손잡이설계 = 손설;
  return 줄;
}

/* 🚪 고른 모양과 모양별 기본 배율 (견적서에서 업체가 모양 탭으로 금액을 비교한다, 2026-12-13) */
function 모양줄(item, s) {
  const 분 = QuoteShapes.분류(item.표시_품목명);
  const 모양 = PlanQuote.기본모양(s, 분, 종류이름of(item, s));
  if (!분 || !모양) return {};
  // 가구는 손잡이 배율까지 곱한 배율로 싣는다 (견적서 모양 탭은 문짝만 바꾸고 손잡이는 그대로)
  const 손 = QuoteShapes.손잡이있음(분) && s.손잡이 ? s.손잡이 : '';
  return Object.assign({ 모양: QuoteShapes.지금이름(분, 모양), 모양분류: 분,
    모양들: 세트싣기(item, s, 분, 손, QuoteShapes.견적모양들(분, 모양, 손, item.표시_품목명)) },
    손 ? { 손잡이: 손 } : {},
    s.MDF && QuoteShapes.MDF가능(분, QuoteShapes.지금이름(분, 모양)) ? { MDF: true } : {});
}

// 견적서에서 업체가 앞면·옆면을 바꿔 볼 난이도 (12/25). 옆면을 옛 계산으로 넣어 둔 줄은 옛 계산 그대로 보낸다
function 세트싣기(item, s, 분, 손, 모양들) {
  if (!QuoteSide.세트품목(item.표시_품목명, 고른옵션(item, s).단위) || (QuoteSide.옆보임(s.옆면) && !s.옆면.한배율)) return 모양들;
  return 모양들.map((m) => Object.assign({}, m, { 옆배율: QuoteSide.세트표(분, m.이름, 손) }));
}

// 견적요청에서 직접 품목으로 들어온 줄의 모양 (견적요청 화면에서 고른 것)
function 직접모양줄(c) {
  if (!c) return {};
  if (!c.모양 || !c.모양분류) {   // 이름으로 기본 모양을 붙인다: '거실미닫이문' → 슬라이딩도어 민자 (2027-01-02 사장님)
    const 분 = QuoteShapes.분류(c.품목명), 모양 = QuoteShapes.기본모양(분, c.품목명);
    return 모양 ? { 모양, 모양분류: 분, 모양들: QuoteShapes.견적모양들(분, 모양, '', c.품목명) } : {};
  }
  const 손 = QuoteShapes.손잡이있음(c.모양분류) && c.손잡이 ? c.손잡이 : '';
  return Object.assign({ 모양: c.모양, 모양분류: c.모양분류,
    모양들: QuoteShapes.견적모양들(c.모양분류, c.모양, 손, c.품목명) },
    손 ? { 손잡이: 손 } : {}, c.MDF ? { MDF: true } : {});
}

/* 견적서에서 고객이 종류를 바꿔 볼 수 있게(샤시 단창/2중창/시스템), 발행할 때 종류가 여럿인 줄에
   종류마다의 이름·금액·설명을 같이 싣는다 (2026-10-20). 수량·난이도·전체조정은 그 줄 그대로다.
   지금 고른 종류는 그 줄과 똑같은 값(견적요청 고정 금액·고친 설명 포함)을 쓴다.
   { 체크_ID: { 종류: 고른 순번, 종류들: [{ 품목명, 표시금액, 인건비표시금액, 품목설명 }] } } */
function 종류후보(조정율) {
  const out = {};
  MASTER.zones.forEach((z) => z.items.forEach((item) => {
    const s = state.선택[item.체크_ID];
    if (!s || !보이는가(item) || (item.옵션들 || []).length < 2) return;
    const 고른 = s.옵션 || 0, 보낼 = item.옵션들.map((o, k) => k).filter((k) => k === 고른 || !item.옵션들[k].옛종류);
    out[item.체크_ID] = {
      종류: 보낼.indexOf(고른),
      종류들: 보낼.map((k) => {
        const o = item.옵션들[k];
        const 줄 = 품목줄(item, z.구역, k === 고른 ? s : Object.assign({}, s, { 옵션: k, 고정: null }));
        if (k !== 고른) 줄.품목설명 = o.품목설명;   // 이 견적에서 고친 설명은 고른 종류에만
        const 금액 = QuoteCalc.lineAmount(줄);
        const 인건비 = QuoteCalc.lineWage(줄);
        return {
          품목명: 줄.품목명,
          표시금액: Math.round(금액 * (1 + 조정율)),
          인건비표시금액: 인건비 == null ? null : Math.round(인건비 * (1 + 조정율)),
          품목설명: 줄.품목설명 || '',
        };
      }),
    };
  }));
  return out;
}

/* 방문·화장실문 줄에 문짝·문틀 금액을 따로 싣는다 (사장님 2026-10-29). 견적서에서 고객이
   [✓문짝] [✓문틀] 을 하나씩 빼 보면 금액이 바로 바뀐다 - '문틀까지 포함인가요?' 를 묻지 않아도 된다.
   둘 다 체크면 원래 세트 단가 그대로. 문짝·문틀은 같은 구역 품목, 없으면(거실 화장실문의 문틀) 다른 구역 것.
   수량·난이도·전체조정은 그 줄 그대로다. 견적요청 고정 금액 줄은 나눌 근거가 없어 싣지 않는다.
   { 체크_ID: { 부품: { 문짝: { 표시금액, 인건비표시금액, 품목설명 }, 문틀: {...} } } } */
const 문부품 = { 방문: { 문짝: '문짝', 문틀: '문틀' }, 화장실문: { 문짝: '화장실 문짝', 문틀: '문틀' } };
/* 문짝만·문틀만 고른 줄도 같은 [✓문짝] [✓문틀] 칸으로 (사장님 2026-11-01): '문짝 3개' 요청이면 견적서에
   방문(문+틀) 줄을 문짝만 체크된 채로 보여, 고객이 문틀을 켜 보면 세트 금액이 나온다. 금액은 그대로 문짝만.
   부품기본 = 처음 체크된 쪽, 부품.세트 = 문+틀 세트 금액. 문틀만은 방문 세트로 본다 */
const 부품만 = { 문짝: ['방문', '문짝'], '화장실 문짝': ['화장실문', '문짝'], 문틀: ['방문', '문틀'] };
function 부품후보(조정율) {
  const 찾기 = (구역, 이름) => {
    const z = MASTER.zones.find((x) => x.구역 === 구역);
    const 여기 = z && z.items.find((i) => i.표시_품목명 === 이름);
    if (여기) return 여기;
    for (const zz of MASTER.zones) {
      const 저기 = zz.items.find((i) => i.표시_품목명 === 이름);
      if (저기) return 저기;
    }
    return null;
  };
  const 금액들 = (it, 구역, s) => {
    const 줄 = 품목줄(it, 구역, { 수량: s.수량, 난이도: s.난이도, 옵션: 0 });
    const 금액 = QuoteCalc.lineAmount(줄);
    const 인건비 = QuoteCalc.lineWage(줄);
    return {
      표시금액: Math.round(금액 * (1 + 조정율)),
      인건비표시금액: 인건비 == null ? null : Math.round(인건비 * (1 + 조정율)),
      품목설명: 줄.품목설명 || '',
    };
  };
  const out = {};
  MASTER.zones.forEach((z) => z.items.forEach((item) => {
    const s = state.선택[item.체크_ID];
    if (!s || !보이는가(item) || s.고정) return;
    const 하나 = 부품만[item.표시_품목명];
    const 세트이름 = 하나 ? 하나[0] : item.표시_품목명;
    const 표 = 문부품[세트이름];
    if (!표) return;
    const 부품 = {};
    for (const k of ['문짝', '문틀']) {
      const it = 찾기(z.구역, 표[k]);
      if (!it) return;
      부품[k] = 금액들(it, z.구역, s);
    }
    if (!하나) { out[item.체크_ID] = { 부품 }; return; }
    const 세트 = 찾기(z.구역, 세트이름);
    if (!세트) return;
    부품.세트 = Object.assign(금액들(세트, z.구역, s), { 품목명: 세트이름 });
    out[item.체크_ID] = { 부품, 부품기본: 하나[1] };
  }));
  return out;
}

function 선택품목들() {
  const out = [];
  MASTER.zones.forEach((z) => {
    z.items.forEach((item) => {
      const s = state.선택[item.체크_ID];
      if (!s || !보이는가(item)) return;
      out.push(품목줄(item, z.구역, s));
    });

    // 이 구역에 직접 적어 넣은 품목. 구역 순서대로 그 구역 맨 아래에 붙는다.
    // 금액은 계산하지 않고 적은 그대로 쓴다(quote_calc 의 직접금액).
    직접품목들(z.구역).forEach((c) => {
      out.push(모양설명붙이기(Object.assign({
        체크_ID: c.id,
        구역: 견적서구역명(z.구역),
        품목명: c.품목명 + (c.개수 > 1 ? ' ' + c.개수 + '개' : ''),
        단위: '',
        수량: '',       // 견적서에 '1세트' 처럼 안 붙게 비워 보낸다
        난이도: c.모양 ? (Number(c.난이도) || 1) : 1,   // 직접금액이라 계산엔 안 쓰고 견적서 모양 탭 금액 비에만 쓴다
        직접금액: c.금액,
        // 인건비만 보내는 견적서에서 쓴다. 나눠 적기 전 항목은 안 실린다.
        인건비: c.인건비 != null ? c.인건비 : undefined,
        자재비: c.자재비 != null ? c.자재비 : undefined,
        품목설명: c.설명 || '',
        견적기준: '',
        공통설명: '',
      }, 직접모양줄(c))));
    });
  });
  // 부가 항목 (부자재비·퀵비·실리콘 시공비 …) — 맨 끝 '부가 항목' 구역. 금액을 안 고른 줄은 안 나간다
  (state.부가 || []).forEach((e) => {
    const 금액 = Math.round(Number(e.금액) || 0);
    if (!금액 || !String(e.항목명 || '').trim()) return;
    const 시공 = 부가시공인가(e.항목명);
    out.push({ 체크_ID: e.id, 구역: '부가 항목', 품목명: String(e.항목명).trim(), 단위: '', 수량: '', 난이도: 1,
      직접금액: 금액, 인건비: 시공 ? 금액 : 0, 자재비: 시공 ? 0 : 금액, 품목설명: '', 견적기준: '', 공통설명: '', 부가: true });
  });
  return out;
}

/* ---------- 부가 항목 (2026-11-30, 정산견적 부가항목과 같은 선택지) ----------
   부자재비·택배비·퀵비는 자재 몫, 실리콘 시공비·식대처럼 사람 손이 드는 것은 인건비 몫 (인건비만 견적서에서 갈린다) */
const 부가기본 = ['부자재비', '퀵비', '실리콘 시공비', '식대', '택배비', '주차비'];
function 부가시공인가(이름) { return /실리콘|시공|식대|인건/.test(String(이름 || '')); }
function 부가선택지(이름) {
  const n = String(이름 || ''), 만 = 10000, r = (a, b, st) => { const o = []; for (let v = a; v <= b + 1e-9; v += st) o.push(Math.round(v)); return o; };
  if (/퀵|택배|주차/.test(n)) return r(0.5 * 만, 10 * 만, 0.5 * 만);
  if (/식대|실리콘/.test(n)) return r(1 * 만, 30 * 만, 1 * 만);
  return r(1 * 만, 20 * 만, 1 * 만);
}
function 부가금액글(v) { const 만 = 10000; return v % 만 === 0 ? (v / 만) + '만원' : Math.floor(v / 만) + '만' + ((v % 만) / 1000) + '천원'; }
function 부가그리기() {
  state.부가 = state.부가 || [];
  const 목록 = $('#exList'), 추가 = $('#exAdd');
  if (!목록) return;
  목록.innerHTML = state.부가.map((e) => {
    const 값들 = 부가선택지(e.항목명), v = Math.round(Number(e.금액) || 0);
    if (v && 값들.indexOf(v) < 0) 값들.push(v);
    값들.sort((a, b) => a - b);
    return '<div class="ex-row" data-id="' + esc(e.id) + '"><input class="ex-name" type="text" value="' + esc(e.항목명) + '" placeholder="항목 이름" autocomplete="off">' +
      '<select class="ex-amt"><option value="">금액</option>' + 값들.map((x) => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + 부가금액글(x) + '</option>').join('') +
      '<option value="__type">직접 입력…</option></select><button type="button" class="ex-del" aria-label="빼기">✕</button></div>';
  }).join('');
  const 있는 = new Set(state.부가.map((e) => String(e.항목명).trim()));
  추가.innerHTML = 부가기본.filter((n) => !있는.has(n)).map((n) => '<button type="button" data-n="' + esc(n) + '">＋ ' + esc(n) + '</button>').join('') +
    '<button type="button" data-n="" class="pen">＋ 직접</button>';
  목록.querySelectorAll('.ex-row').forEach((row) => {
    const e = state.부가.find((x) => x.id === row.dataset.id);
    row.querySelector('.ex-name').addEventListener('change', (ev) => { e.항목명 = ev.target.value.trim(); 부가그리기(); refresh(); persist(); });
    row.querySelector('.ex-amt').addEventListener('change', (ev) => {
      let v = ev.target.value;
      if (v === '__type') {
        const t = prompt((e.항목명 || '부가 항목') + ' 금액 (원)', e.금액 || '');
        v = t == null ? e.금액 : String(t).replace(/[^0-9]/g, '');
      }
      e.금액 = Number(v) || ''; 부가그리기(); refresh(); persist();
    });
    row.querySelector('.ex-del').addEventListener('click', () => { state.부가 = state.부가.filter((x) => x !== e); 부가그리기(); refresh(); persist(); });
  });
  추가.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    let n = b.dataset.n;
    if (!n) { n = (prompt('부가 항목 이름 (예: 폐기물 처리비)', '') || '').trim(); if (!n) return; }
    state.부가.push({ id: 'extra_' + Date.now().toString(36), 항목명: n, 금액: '' });
    부가그리기(); persist();
    const s = 목록.querySelector('.ex-row:last-child .ex-amt'); if (s) s.focus();
  }));
}

function 조정목록() {
  return state.조정.filter(Boolean);
}

/* 품목 줄에 붙는 '인건비 125,000원 자재비 45,000원'.
   자재를 업자가 대는 건이 있어서, 견적을 짜면서 인건비가 얼마인지 바로
   보여야 한다. 조정 전 금액으로 적는다 - 이 화면은 단가를 확인하는 곳이라
   조정을 섞으면 단가표와 대조할 수 없다.

   나뉘어 있지 않은 줄(인건비/자재비를 나눠 적기 전에 넣은 직접 입력 품목)은
   나눈 척하지 않는다. 그 줄만 '자재비 포함' 이라고 적어 눈에 띄게 한다. */
function 인건비자재비글(라인) {
  if (라인.인건비금액 == null) {
    return 라인.직접금액 != null ? '자재비 포함' : '';
  }
  const 자재 = 라인.라인금액 - 라인.인건비금액;
  return '인건비 ' + won(라인.인건비금액) + '  자재비 ' + won(자재);
}

function refresh() {
  const items = 선택품목들();
  const r = QuoteCalc.calcQuote(items, 조정목록());

  // 작성 화면에서는 조정 전 금액(라인금액)을 보여준다. 단가를 확인하는 화면이라
  // 여기서 조정까지 섞으면 사장님이 단가표와 대조할 수 없다.
  const 금액맵 = {};
  const 나눔맵 = {};
  const 줄맵 = {};
  r.라인들.forEach((l) => {
    줄맵[l.체크_ID] = l;
    금액맵[l.체크_ID] = l.라인금액;
    나눔맵[l.체크_ID] = 인건비자재비글(l);
  });
  ROWS.forEach((row, id) => {
    // 금액을 고친 줄은 원래 금액을 인건비·자재비 줄 아래에 남긴다
    const 고정 = state.선택[id] && state.선택[id].고정;
    const 원래 = 고정 && 고정.고침 && 고정.원래 != null ? '<small class="i-split">원래 ' + esc(won(고정.원래)) + '</small>' : '';
    row.amt.innerHTML = 금액맵[id] != null
      ? esc(won(금액맵[id])) + (나눔맵[id] ? '<small class="i-split">' + esc(나눔맵[id]) + '</small>' : '') + 원래
      : '';
    // 🧊 고른 옆면과 더해지는 금액 (금액을 직접 고친 줄은 옆면 금액이 따로 없다)
    if (row.side && 줄맵[id]) {
      const s = state.선택[id];
      QuoteSidePick.버튼그리기(row.side, { 폭: s.수량, 분류: QuoteShapes.분류(row.item.표시_품목명), 모양: s.모양, 손잡이: s.손잡이, 난이도: s.난이도,
        옆면: 줄맵[id].옆면, 더한금액: 줄맵[id].옆면금액, 종류: QuoteSide.종류(row.item.표시_품목명, row.item.단위) });
    }
  });

  document.querySelectorAll('.zone').forEach((det) => {
    let n = 0, sum = 0;
    (det._items || []).forEach((item) => {
      if (금액맵[item.체크_ID] != null) { n++; sum += 금액맵[item.체크_ID]; }
    });
    // 직접 입력 품목도 그 구역 개수·합계에 넣는다. 빠뜨리면 구역 배지와
    // 아래 총액이 안 맞아서 어디가 틀렸는지 찾기 어렵다.
    직접품목들(det._zone).forEach((c) => {
      if (금액맵[c.id] != null) { n++; sum += 금액맵[c.id]; }
    });
    det._count.textContent = n;
    det._count.classList.toggle('on', n > 0);
    det._sum.textContent = n ? won(sum) : '';
  });
  구역탭숫자();

  // 조정은 총액에서 한 번에 (품목 금액에는 안 건다): '합계 조정 -10% · -150,000원 = -270,900원'
  const 퍼합 = r.조정율합;
  const 금액합 = r.조정들.filter(QuoteCalc.금액조정).reduce((s, a) => s + a.금액, 0);
  const 부호원 = (n) => (n > 0 ? '+' : '-') + won(Math.abs(n));
  const 조정글 = [퍼합 ? (퍼합 > 0 ? '+' : '') + Math.round(퍼합 * 1000) / 10 + '%' : '',
    금액합 ? 부호원(금액합) : ''].filter(Boolean).join(' · ');
  $('#adjSum').textContent = 조정목록().length
    ? '합계 조정 ' + (조정글 || '0%') + (r.조정액 ? ' = 총액에서 ' + 부호원(r.조정액) : ' (상쇄되어 그대로 나갑니다)')
    : '';

  $('#totalAmount').innerHTML = won(r.총액) +
    (r.조정액 !== 0 ? ' <small>조정 전 ' + won(r.소계) + '</small>' : '') +
    (r.절삭액 ? ' <small>절삭 -' + won(r.절삭액) + '</small>' : '');
  $('#publishBtn').disabled = items.length === 0;

  간단히('머리');
  ROWS.forEach((row) => 간단히('줄', row));
  window.__quote = { items: items, result: r };   // Task 6(발행)에서 읽는다
  if (window.QuotePickView) QuotePickView.새로();
}

function persist() {
  state.현장명 = $('#siteName').value.trim();
  state.메모 = $('#memoText').value.trim();
  state.전달사항 = $('#relayText').value.trim();
  state.내부메모 = $('#privText').value.trim();
  간단히('머리');
  // 안내문구는 여기서 건드리지 않는다. #noteText 는 발행 창 안에 있어서
  // 창을 안 열면 빈 칸이고, persist() 는 품목을 체크할 때마다 불린다.
  // 여기서 읽으면 발행 뒤 돌아와 품목 하나만 눌러도 문구가 지워진다.
  save(STORAGE_KEY, state);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------- 헤더 이벤트 ---------- */
$('#siteName').addEventListener('input', () => {
  state.현장명지움 = !$('#siteName').value.trim();   // 손으로 다 지웠으면 다시 저절로 채우지 않는다
  persist();
});
// ✕ 는 글이 있을 때만 📍 자리에 나온다 (quote_simple.js 머리). 지우면 📍 가 다시 보인다
// 커서는 넣지 않는다 - 키보드가 올라와 아래 단추들을 가린다
$('#siteClear').addEventListener('click', () => {
  state.지운현장명 = $('#siteName').value.trim();
  $('#siteName').value = '';
  state.현장명지움 = true;
  persist();
});
// 잘못 지웠을 때 (2027-01-02 사장님). 칸이 비어 있는 동안 계속 나와 있다
$('#siteUndo').addEventListener('click', () => {
  const 이름 = SiteName.되살릴이름(state, state.요청 && state.요청.접수일시);
  if (!이름) return;
  if (!state.지운현장명) state.현장명자동 = 이름;
  $('#siteName').value = 이름;
  state.현장명지움 = false;
  persist();
  업체줄그리기();   // 그사이 업체를 바꿨으면 저절로 넣은 이름은 새 업체 이름으로
});

// 업체를 고른 견적은 현장명을 '업체 27/01/02 am10:29' 로 먼저 채운다 (site_name.js). 시각은 견적을 시작한 때
function 현장명채우기() {
  const 이름 = SiteName.채울이름(state, state.요청 && state.요청.접수일시);
  if (이름 == null) return;
  state.현장명 = 이름;
  state.현장명자동 = 이름;
  $('#siteName').value = 이름;
  save(STORAGE_KEY, state);
}

/* ---------- 현재 위치로 현장명 채우기 ----------
   배민·카카오지도가 처음 열릴 때 현재 위치를 잡는 것과 같은 방식.
   폰 GPS 로 위도·경도를 받고, 카카오 지도 API 로 '동 + 건물명' 을 만든다.
   카카오가 한국 아파트 이름을 제일 잘 잡는다.

   JavaScript 키는 등록한 도메인(songil.netlify.app)에서만 동작하는 공개용 키다.
   지도 SDK 는 누를 때 처음 불러온다 - 매번 100KB 를 받을 이유가 없다. */
const KAKAO_JS_KEY = '94a9649452e414f730c16f5836839f74';
let 카카오로딩 = null;

function 카카오지도준비() {
  if (window.kakao && kakao.maps && kakao.maps.services) return Promise.resolve();
  if (카카오로딩) return 카카오로딩;
  카카오로딩 = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + KAKAO_JS_KEY +
      '&libraries=services&autoload=false';
    sc.onload = () => {
      // autoload=false 라 load() 를 불러야 kakao.maps 가 준비된다
      try { kakao.maps.load(resolve); } catch (e) { 카카오로딩 = null; reject(e); }
    };
    sc.onerror = () => { 카카오로딩 = null; reject(new Error('카카오 지도를 불러오지 못했습니다')); };
    document.head.appendChild(sc);
  });
  return 카카오로딩;
}

function 현재위치() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('nogeo')); return; }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,   // 아파트 단지 안에서는 동 하나 차이로 이름이 바뀐다
      timeout: 12000,
      maximumAge: 0,              // 아까 잡아둔 위치를 재활용하지 않는다. 현장을 옮겨 다닌다.
    });
  });
}

/* 위도·경도 → '도림동 벽산블루밍아파트'.
   동은 지번 주소에서, 건물명은 도로명 주소에서 가져온다. 도로명 주소의 동은
   행정동일 때가 있어 사장님이 부르는 이름(법정동)과 다를 수 있다.
   건물명이 없으면 근처 아파트 이름(단지명)을, 그것도 없으면 지번을 붙인다. */
function 주소글(결과, 단지명) {
  const r = (결과 && 결과[0]) || {};
  const 도로 = r.road_address || null;
  const 지번 = r.address || null;
  const 동 = (지번 && 지번.region_3depth_name) || (도로 && 도로.region_3depth_name) || '';
  const 건물 = (도로 && 도로.building_name) || 단지명 || '';
  if (건물) return (동 + ' ' + 건물).trim();
  if (지번 && 지번.main_address_no) {
    return (동 + ' ' + 지번.main_address_no +
      (지번.sub_address_no ? '-' + 지번.sub_address_no : '')).trim();
  }
  return 동 || (지번 && 지번.address_name) || '';
}

/* 아파트 단지는 땅이 넓어서 좌표가 건물 위에 정확히 떨어져야만 도로명 주소에
   건물명이 붙는다. 단지 안 길에 서 있으면 지번만 나온다. 그때는 근처 아파트를
   찾아 제일 가까운 단지 이름을 쓴다. 200m 안에 없으면 아파트가 아니라고 본다. */
function 근처단지명(위도, 경도) {
  return new Promise((resolve) => {
    let ps;
    try { ps = new kakao.maps.services.Places(); } catch (e) { resolve(''); return; }
    const 옵션 = {
      location: new kakao.maps.LatLng(위도, 경도),
      radius: 200,
      sort: kakao.maps.services.SortBy.DISTANCE,
    };
    ps.keywordSearch('아파트', (data, status) => {
      if (status !== kakao.maps.services.Status.OK || !data || !data.length) { resolve(''); return; }
      // '아파트 상가', '아파트 관리사무소' 같은 것은 뺀다. 주거시설로 분류된 것만.
      const 단지 = data.find((d) => /주거시설|아파트/.test(d.category_name || '') &&
        !/상가|관리사무소|경비|주차장/.test(d.place_name || ''));
      resolve(단지 ? 단지.place_name : '');
    }, 옵션);
  });
}

function 좌표를주소로(경도, 위도) {
  return new Promise((resolve, reject) => {
    const geocoder = new kakao.maps.services.Geocoder();
    geocoder.coord2Address(경도, 위도, (결과, 상태) => {
      if (상태 === kakao.maps.services.Status.OK) resolve(결과);
      else reject(new Error('geocode ' + 상태));
    });
  });
}

$('#geoBtn').addEventListener('click', async () => {
  const btn = $('#geoBtn');
  if (btn.classList.contains('busy')) return;
  btn.classList.add('busy');
  try {
    // 위치부터 잡는다. 권한 창이 뜨는 동안 SDK 를 같이 받아두면 체감이 빠르다.
    const [pos] = await Promise.all([현재위치(), 카카오지도준비()]);
    const 결과 = await 좌표를주소로(pos.coords.longitude, pos.coords.latitude);
    const 건물있음 = !!(결과 && 결과[0] && 결과[0].road_address && 결과[0].road_address.building_name);
    const 단지 = 건물있음 ? '' : await 근처단지명(pos.coords.latitude, pos.coords.longitude);
    const 글 = 주소글(결과, 단지);
    if (!글) { toast('주소를 알아내지 못했습니다.'); return; }

    const 지금 = $('#siteName').value.trim();
    if (지금 && 지금 !== 글 && !confirm('현장명을 ‘' + 글 + '’ 으로 바꿀까요?\n지금: ' + 지금)) return;
    $('#siteName').value = 글;
    persist();

    // GPS 오차가 크면 옆 동 이름이 나올 수 있다. 알려주고 고치게 한다.
    const 오차 = Math.round(pos.coords.accuracy || 0);
    toast(오차 > 60 ? '‘' + 글 + '’ (오차 ±' + 오차 + 'm — 이름을 확인해 주세요)' : '‘' + 글 + '’ 으로 채웠습니다');
  } catch (e) {
    console.warn(e);
    const 말 = e && e.code === 1 ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 허용해 주세요.'
      : e && e.code === 3 ? '위치를 잡는 데 시간이 너무 걸립니다. 창가나 밖에서 다시 눌러주세요.'
      : e && e.message === 'nogeo' ? '이 브라우저는 위치를 지원하지 않습니다.'
      : '위치를 가져오지 못했습니다. 잠시 후 다시 눌러주세요.';
    toast(말);
  } finally {
    btn.classList.remove('busy');
  }
});
$('#memoText').addEventListener('input', persist);
$('#privText').addEventListener('input', persist);
/* 안내문구는 적은 그 자리에서만 저장한다.
   기본 문구 그대로면 저장하지 않는다 - 저장해 버리면 나중에 품목을 바꿔도
   문구가 옛날 것으로 굳어버린다. */
$('#noteText').addEventListener('input', () => {
  const 적은글 = ($('#noteText').value || '').trim();
  state.안내문구 = (적은글 && 적은글 !== 기본안내문구().trim()) ? 적은글 : '';
  save(STORAGE_KEY, state);
});

$('#filmPrice').addEventListener('input', () => {
  const v = parseFloat($('#filmPrice').value);
  // 빈 칸이나 0 이하는 기본값으로 되돌린다. 자재비 0 원짜리 견적이 나가면 안 된다.
  state.자재비 = (isFinite(v) && v > 0) ? Math.round(v) : null;
  $('#filmNote').textContent = (적용자재비() === 기본자재비())
    ? '' : '기본 ' + won(기본자재비()) + ' 이 아닌 ' + won(적용자재비()) + ' 으로 계산 중입니다.';
  refresh();
  save(STORAGE_KEY, state);
});

$('#filmReset').addEventListener('click', () => {
  state.자재비 = null;
  필름칸그리기();
  refresh();
  save(STORAGE_KEY, state);
  toast('기본 자재비로 되돌렸습니다');
});
$('#noteReset').addEventListener('click', () => {
  state.안내문구 = '';
  $('#noteText').value = 기본안내문구();
  save(STORAGE_KEY, state);
  toast('기본 문구로 되돌렸습니다');
});
$('#relayText').addEventListener('input', persist);
$('#sizeSelect').addEventListener('change', (e) => applySize(e.target.value));
$('#resetBtn').addEventListener('click', () => { 새견적시작(); });

/* 지금 견적을 비우고 새로 시작한다. 그만두면 false.
   견적요청으로 들어올 때(quote_request.js)도 같은 확인을 거친다.
   조용히: 묻지 않고 비운다 — 비울 게 없을 때만 쓴다 (현장사진 앱에서 들어올 때). */
async function 새견적시작(조용히) {
  // 사진이 있는데 저장함에 안 담았다면 그냥 시작하면 안 된다.
  // 견적은 사라지고 사진만 남아 '소속 없는 사진' 이 된다.
  const 담김 = 저장함읽기().some((x) => x.현장ID === state.현장ID);
  let 사진들 = [];
  if (사진가능 && state.현장ID) {
    try { 사진들 = await PDB.현장사진(state.현장ID); } catch (e) { 사진들 = []; }
  }
  // 현장사진 앱(site_photos)에서 넘어온 현장이면 사진의 주인은 그 앱이다.
  // 여기서 지우면 그 앱의 방문 기록에서도 사진이 사라지므로 손대지 않는다.
  const 사진앱현장 = (load(사진앱방문KEY) || []).some((v) => v.현장ID === state.현장ID);
  if (조용히 === true) {
    // 비울 게 없을 때만 부른다
  } else if (사진들.length && !담김 && !사진앱현장) {
    const 답 = confirm(
      '사진 ' + 사진들.length + '장이 있습니다.\n' +
      '저장함에 담지 않으면 견적은 사라지고 사진만 남습니다.\n\n' +
      '확인 = 사진을 지우고 새로 시작\n취소 = 그만두기 (저장함에 먼저 담으세요)'
    );
    if (!답) return false;
    await PDB.현장삭제(state.현장ID);
  } else if (조용히 !== '확인함' && !confirm('지금 체크한 내용을 모두 지우고 새로 시작할까요?' +
      (사진앱현장 && 사진들.length ? '\n(사진 ' + 사진들.length + '장은 현장사진 앱에 그대로 남습니다)' : ''))) {
    return false;
  }
  // 평형도 같이 초기화한다. 앞 현장 평형이 남아 있으면 다음 현장에서
  // 그 평형의 몰딩/걸레받이가 그대로 보여 잘못 체크하기 쉽다.
  state = { 현장ID: '', 현장코드: '', 현장명: '', 평형: '확인안됨', 자재비: null, 선택: {}, 직접품목: [], 설명: {}, 조정: [null, null, null], 구역명: {}, 메모: '', 전달사항: '', 안내문구: '', 내부메모: '', 방수: 3, 업체: null, 도면핀: [], 도면품목: [], 부가: [] };
  보는구역 = '';
  현장ID확보();     // 새 현장이 시작됐다. 사진이 앞 현장에 섞이면 안 된다.
  $('#siteName').value = '';
  $('#sizeSelect').value = '확인안됨';
  파생품목붙이기();
  $('#memoText').value = '';
  $('#relayText').value = '';
  $('#noteText').value = '';
  $('#privText').value = '';
  필름칸그리기();
  부가그리기();
  업체줄그리기();     // 업체도 같이 비운다 - 앞 현장 업체의 주의사항이 남아 있으면 안 된다
  save(STORAGE_KEY, state);
  syncAdjust();
  buildAll();
  구역장수갱신();
  refresh();
  if (typeof 요청바그리기 === 'function') 요청바그리기();
  return true;
}

/* 발행은 Task 6에서 붙인다 */
$('#publishBtn').addEventListener('click', () => {
  const 빈몰딩 = 구역안고른몰딩();
  if (빈몰딩) { toast(빈몰딩.표시_품목명 + ' — 시공할 구역을 골라 주세요'); 구역탭고르기('전체공통'); return; }
  if (typeof openPublish === 'function') openPublish();
  else alert('발행 기능은 아직 연결 전입니다.');
});

loadMaster();

// 상태 유지: 브라우저가 화면을 접었다 펼 때 값이 사라지지 않게 마지막으로 한 번 더 저장
window.addEventListener('pagehide', persist);

/* =========================================================================
   발행
   ========================================================================= */

let 발행결과 = null;   // { 견적코드, opts }
// 사진을 올리는 중인지. 링크는 발행 즉시 나오지만 사진은 한 장씩 뒤따라 올라가므로,
// 다 올라가기 전에 링크를 보내면 받는 쪽에 사진이 빠진 채로 열린다.
let 사진올림 = null;   // { 끝난것, 전체 } — 올리는 중일 때만 값이 있다

/* 견적서에 평소 나가는 안내문구를 그대로 만들어 준다.
   1) 체크한 품목들의 공통설명(중복 제거) 2) 가맹점 공통 안내문구
   발행 창에서 이 글을 고치면 이 견적서에서만 그 둘을 대신한다. */
function 기본안내문구() {
  const q = window.__quote;
  const 덩어리 = [];
  if (q && q.result) {
    const 공통 = [...new Set(q.result.라인들.map((l) => l.공통설명).filter(Boolean))];
    if (공통.length) 덩어리.push(공통.join('\n'));
  }
  if (MASTER && MASTER.안내문구) {
    덩어리.push(MASTER.안내문구.replace(/<[^>]*>/g, '').trim());
  }
  return 덩어리.join('\n\n');
}

function openPublish() {
  // 🏢 상가 견적은 창마다 유리 테두리 실리콘(그대로 둠 / 떼고 새로 쏨 / 유리 없음)을 꼭 정해야 낸다 (2026-12-15 사장님)
  const 빠짐 = 상가인가() ? QuoteScope.실리콘빠짐(선택품목들()) : [];
  if (빠짐.length) {
    alert('창 품목의 유리 테두리 실리콘을 정해 주세요.\n(그대로 둠 / 떼고 새로 쏨 / 유리 없음)\n\n' + 빠짐.join('\n'));
    return;
  }
  발행결과 = null;
  // 손대지 않았으면 평소 나가는 문구를 그대로 보여준다. 빈 칸을 주면
  // 무엇을 고치는 건지 몰라서 아무도 안 쓴다.
  $('#noteText').value = state.안내문구 || 기본안내문구();
  $('#pubBefore').hidden = false;
  $('#pubAfter').hidden = true;
  $('#doPublish').disabled = false;
  $('#doPublish').textContent = '발행하기';
  // 늘 가견적이 기본 (사장님 2026-10-29). 다시 낼 때 실제견적이 먼저 골라져 있으면
  // 현장을 안 본 견적에 '현장 확인 후 고친 견적' 표가 나간다. 실제견적은 직접 고를 때만.
  견적종류 = '가견적';
  발행기억보이기();
  종류칸그리기();
  if (window.QuotePickView) QuotePickView.발행목록();
  $('#pubBack').hidden = false;
  $('#pubSheet').hidden = false;
}

/* 🔁 발행 창을 다시 열 때 (2026-12-13 사장님: 카톡 보다 오면 창이 처음 화면이라 같은 견적을 또 발행했다)
   - 앞 발행과 내용이 같으면 그 링크를 그대로 보여 준다 → 다시 발행할 일이 없다
   - 고친 게 있으면 무엇이 바뀌었는지 알려 주고 [발행하기] 를 기다린다 (새 링크가 생기고, 앞 링크엔 '고친 견적' 띠) */
function 발행기억보이기() {
  const 마지막 = state.마지막발행;
  $('#pubChanged').hidden = true;
  $('#optFilm').checked = true;   // 앞 현장에서 끈 것이 다음 현장까지 남지 않게
  const q = window.__quote;
  if (!q || !q.items.length) return;
  // 앞에 낸 그대로 비교한다 - 종류·부가세 표기는 그때 고른 것으로 되돌려 놓는다
  if (마지막 && 마지막.내용) {
    if (마지막.내용.견적종류 === '실제견적' && 비교할가견적()) 견적종류 = '실제견적';
    $('#optVat').checked = !!마지막.내용.부가세_별도표기;
    $('#optFilm').checked = !!마지막.내용.두필름;   // 12/30 전에 낸 견적서엔 없음 - 끈 채로 견주어 그대로면 그 링크를 보여준다
  }
  const 종류 = 견적종류;
  const 판 = PublishMemo.판단(마지막, state.현장코드, 발행내용(q, 종류, 종류 === '실제견적' ? 비교할가견적() : ''));
  if (판.상태 === '그대로') {
    발행결과 = { 견적코드: 판.코드, 현장명: 마지막.현장명 };
    링크표시();
    $('#photoUp').textContent = '앞에 발행한 견적서와 내용이 같아요. 이 링크를 그대로 보내면 됩니다.';
    $('#pubBefore').hidden = true;
    $('#pubAfter').hidden = false;
    return;
  }
  if (마지막 && 마지막.내용 && 마지막.내용.두필름 == null) $('#optFilm').checked = true;   // 옛 견적서를 고쳐 다시 내면 새 방식으로
  // 앞에 낸 견적서가 있으면 (이 화면에서 냈거나, 저장함·'이 견적 수정하기' 로 불러온 것) 고쳐 내는 것인지 묻는다
  if (state.현장코드) 앞견적안내(판.바뀐점);
}

/* 다시 발행할 때 앞 견적서 링크에 '고친 견적이 있어요' 띠를 띄울지 (앞견적코드를 같이 보낸다).
   같은 화면에서 '새 견적' 없이 다음 현장을 이어 쓰면 앞 현장 코드가 남아 있다 - 그때 남의 현장 링크에 띠가 뜨면 안 되니
   현장명이 앞 발행과 다르면 체크를 꺼 둔다. 사장님이 보고 고를 수 있다. */
function 앞견적안내(바뀐점) {
  const 코드 = state.현장코드;
  const 앞이름 = state.마지막발행 && state.마지막발행.견적코드 === 코드 ? state.마지막발행.현장명 : '';
  const 같은현장 = !앞이름 || PublishMemo.시각떼기(앞이름) === PublishMemo.시각떼기(state.현장명);
  const 안내 = $('#pubChanged');
  안내.innerHTML = '<b>앞에 낸 견적서(/q/' + esc(코드) + ')가 있어요</b>' +
    ((바뀐점 || []).length ? '<span>고친 것: ' + esc(바뀐점.join(' · ')) + '</span>' : '') +
    '<label><input type="checkbox" id="pubReplace"' + (같은현장 ? ' checked' : '') + '> 그 견적서를 고친 거예요' +
    '<em>다시 발행하면 새 링크가 생기고, 앞 링크를 열면 맨 위에 ‘고친 견적이 있어요’ 가 떠요</em></label>' +
    (같은현장 ? '' : '<small>현장명이 앞 견적서(' + esc(PublishMemo.시각떼기(앞이름)) + ')와 달라서 꺼 두었어요. 다른 현장이면 끈 채로 발행하세요.</small>');
  안내.hidden = false;
}

function closePublish() {
  $('#pubBack').hidden = true;
  $('#pubSheet').hidden = true;
}

function 링크() {
  if (!발행결과) return '';
  // '품목설명 포함'은 저장이 아니라 링크 뒤에 붙는 표시일 뿐이라,
  // 재발행 없이 같은 견적을 업자용/소비자용으로 각각 보낼 수 있다.
  //
  // n = 현장명(base64url). 카톡 미리보기 카드 제목에 쓴다. Edge Function 이
  // 이 값을 읽어 og:title 을 바꾸는데, 백엔드 조회 없이 문자열만 읽으므로 안전하다.
  //
  // 예전엔 t= 에 그냥 넣었는데, 한글 한 글자가 주소에서 %EC%9A%B0 처럼 9글자로
  // 부풀어 현장명 16자가 104자가 됐다. base64url 은 3바이트를 4글자로 담아
  // 같은 이름이 51자가 된다 (주소 전체 144자 -> 91자).
  const p = new URLSearchParams();
  if ($('#optDesc').checked) p.set('d', '1');
  // w=1 은 인건비만 보는 견적서. 발행 내용은 그대로 두고 보는 방식만 바꾸므로
  // 같은 견적을 재발행 없이 합산용·인건비용 두 가지로 보낼 수 있다.
  if ($('#optWage').checked) p.set('w', '1');
  if (발행결과.현장명) p.set('n', b64u(발행결과.현장명));
  const qs = p.toString();
  return location.origin + '/q/' + 발행결과.견적코드 + (qs ? '?' + qs : '');
}

/* 한글을 base64url 로. URLSearchParams 가 다시 % 로 감싸지 않도록
   +, /, = 를 빼고 -, _ 만 쓴다. */
function b64u(글) {
  const bytes = new TextEncoder().encode(글);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).split('+').join('-').split('/').join('_').split('=').join('');
}

/* 여러 줄짜리 설명의 둘째 줄부터 앞에 공백을 붙여 한 덩어리로 보이게 한다.
   (줄 안의 정렬이 아니라 줄머리 들여쓰기라 글꼴 폭과 무관하게 안정적이다) */
function 들여쓰기(s, pad) {
  return String(s).trim().replace(/\n/g, '\n' + pad);
}

/* 카톡은 고정폭 글꼴이 아니라 공백으로 맞춘 정렬이 폰마다 깨진다.
   그래서 공백 정렬을 아예 쓰지 않는 형태로 만든다. */
function buildText() {
  const q = window.__quote;
  if (!q) return '';
  const 설명포함 = $('#optDesc').checked;
  const 부가세 = $('#optVat').checked;
  const 인건비만 = $('#optWage').checked;

  const L = ['[' + (MASTER.업체명 || '섬세한손길') + '] 인테리어필름 견적'];
  if (state.현장명) L.push('현장: ' + state.현장명);
  L.push('');

  let 현재구역 = null;
  q.result.라인들.forEach((l) => {
    if (l.구역 !== 현재구역) {
      if (현재구역 !== null) L.push('');
      L.push('■ ' + l.구역);
      현재구역 = l.구역;
    }
    // 인건비만 보낼 때는 그 줄의 인건비를 적는다. 나뉘어 있지 않은 줄은
    // 전액을 적고 '자재 포함' 을 붙여 오해가 없게 한다.
    const 금 = 인건비만 && l.인건비표시금액 != null ? l.인건비표시금액 : l.표시금액;
    const 꼬리 = 인건비만 && l.인건비표시금액 == null ? ' (자재 포함)' : '';
    L.push('· ' + l.품목명 + ' ' + l.수량 + l.단위 + ' — ' + 금.toLocaleString('ko-KR') + '원' + 꼬리);
    // 품목설명이 여러 줄이면 둘째 줄부터 들여쓰기가 풀려 다음 품목처럼 보인다.
    if (설명포함 && l.품목설명) L.push('   ㄴ ' + 들여쓰기(l.품목설명, '     '));
    // ✅/❌ 시공 범위 — 글로 보낼 때도 빠지면 안 된다
    const r = l.시공범위;
    if (r) {
      if (r.함 && r.함.length) L.push('   ✅ 시공함: ' + r.함.join(', '));
      const 안 = (r.안함 || []).concat(r.기타 ? [r.기타] : []);
      if (안.length) L.push('   ❌ 시공 안 함: ' + 안.join(', '));
      if (r.실리콘) L.push('   🧴 ' + QuoteScope.실리콘글(r.실리콘));
    }
  });

  L.push('');
  // 조정은 총액에서 빼거나 더한다 - 품목 금액에 안 들어 있으니 소계·조정 줄을 늘 적는다 (그래야 합이 맞는다).
  // 인건비만 보낼 때는 인건비 소계에 같은 조정을 건다 (% 는 인건비 소계의 %, 금액은 그대로)
  const 조정줄 = (인건비만 ? q.result.인건비조정들 : q.result.조정들).filter((a) => a && a.조정금액);
  if (조정줄.length) {
    const 소계 = 인건비만 ? q.result.인건비절삭전총액 - q.result.인건비조정액 : q.result.소계;
    L.push((인건비만 ? '인건비 소계 ' : '소계 ') + 소계.toLocaleString('ko-KR') + '원');
    const 퍼 = (v) => (v > 0 ? '+' : '') + Math.round(v * 1000) / 10 + '%';
    const 원 = (n) => (n > 0 ? '+' : '-') + Math.abs(n).toLocaleString('ko-KR') + '원';
    // 깎아 주는 조정은 눈에 띄게 '🎁 업체조정가 (-10%) -110,200원'
    조정줄.forEach((a) => L.push((a.조정금액 < 0 ? '🎁 ' + a.항목명 : '조정 (' + a.항목명 + ')') +
      (QuoteCalc.금액조정(a) ? '' : ' (' + 퍼(a.비율) + ')') + ' ' + 원(a.조정금액)));
  }
  // 만원 미만 절삭 (견적서 화면과 같은 줄). 품목을 더한 값과 합계가 왜 다른지 보이게
  const 절삭액 = 인건비만 ? q.result.인건비절삭액 : q.result.절삭액;
  if (절삭액) L.push('만원 미만 절삭 -' + 절삭액.toLocaleString('ko-KR') + '원');
  if (인건비만) {
    L.push('인건비 합계 ' + q.result.인건비총액.toLocaleString('ko-KR') + '원' +
      (부가세 ? ' (부가세 별도)' : ''));
    L.push('※ 자재는 시공주가 지급하는 조건입니다. 자재비가 빠진 금액입니다.');
  } else {
    L.push('합계 ' + q.result.총액.toLocaleString('ko-KR') + '원' + (부가세 ? ' (부가세 별도)' : ''));
  }

  // 엠보·무광 두 금액 (12/30): 위 금액은 무광 민자, 엠보 합계는 한 줄로
  if ($('#optFilm').checked) {
    const 엠보 = TwoFilm.엠보총액(QuoteCalc, q.result.라인들, q.result.조정들, 인건비만);
    if (엠보 < (인건비만 ? q.result.인건비총액 : q.result.총액)) L.push('※ 위 금액은 무광 민자 솔리드 필름 기준입니다.', '엠보 솔리드 필름으로 하면 ' + 엠보.toLocaleString('ko-KR') + '원' + (부가세 ? ' (부가세 별도)' : ''));
  }

  // 메모는 업자용/소비자용 상관없이 항상 넣는다. '안방-앞방 연결문 포함' 같은
  // 내용은 받는 쪽이 꼭 알아야 할 것이라 설명 토글로 감추면 안 된다.
  if (state.메모) L.push('', '[메모] ' + 들여쓰기(state.메모, '       '));

  // 전달사항도 항상 넣는다. 업자가 자기 고객에게 그대로 옮겨 적을 문구라,
  // 품목설명을 끄고 업자에게 보낼 때야말로 꼭 붙어 있어야 한다.
  // 제목을 한 줄 위에 따로 두므로 들여쓰기()를 쓰면 안 된다.
  // 그 함수는 둘째 줄부터만 밀어서, 첫 줄만 왼쪽으로 튀어나온다.
  if (state.전달사항) L.push('', '[소비자 전달사항]', state.전달사항);

  // 이 견적에만 쓰는 안내문구를 적었으면 그것만 넣는다 (견적서 화면과 같다)
  if (state.안내문구) {
    L.push('', state.안내문구);
  } else if (설명포함) {
    // 공통설명은 품목마다 반복하지 않고 맨 아래 한 번만 모은다. 안 그러면 도배된다.
    const 공통 = [...new Set(q.result.라인들.map((l) => l.공통설명).filter(Boolean))];
    if (공통.length) { L.push(''); 공통.forEach((c) => L.push('※ ' + 들여쓰기(c, '   '))); }
    if (MASTER.안내문구) L.push('', MASTER.안내문구.replace(/<[^>]*>/g, '').trim());
  }
  return L.join('\n');
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    // HTTPS가 아니거나 오래된 안드로이드 웹뷰에는 clipboard API가 없다
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  const 글 = String(msg == null ? '' : msg);
  t.textContent = 글;
  // '왜 안 됐는지' 를 적은 문구는 길다. 2.2초면 현장에서 다 못 읽고 사라진다.
  // 글자 수에 맞춰 늘리되 7초를 넘기지 않는다 - 화면을 계속 가리면 거슬린다.
  const 시간 = Math.min(7000, Math.max(2200, 1200 + 글.length * 90));
  t.classList.toggle('long', 글.length > 30);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 시간);
}

/* ---------- 가견적 / 실제견적 (2026-10-21) ----------
   현장을 보기 전 낸 견적이 가견적, 현장을 보고 고쳐 낸 견적이 실제견적이다. 실제견적은 비교할 가견적의
   견적코드(비교견적코드)를 같이 싣고, 견적서가 그 가견적과 품목별로 달라진 금액을 맨 위 표로 보여준다.
   비교할 가견적: 처음 가견적으로 발행한 코드(가견적코드). 실제견적을 고쳐 다시 내도 처음 가견적과 비교한다.
   예전 건은 가견적코드가 없다 - 그때는 지금 발행돼 있는 견적(현장코드)을 가견적으로 본다. */
let 견적종류 = '가견적';
function 비교할가견적() { return state.가견적코드 || state.현장코드 || ''; }
function 종류칸그리기() {
  const 코드 = 비교할가견적();
  if (!코드) 견적종류 = '가견적';
  document.querySelectorAll('#kindRow [data-kind]').forEach((b) => {
    b.classList.toggle('on', b.dataset.kind === 견적종류);
    b.disabled = b.dataset.kind === '실제견적' && !코드;
  });
  $('#kindHint').textContent = 견적종류 === '실제견적'
    ? '가견적(/q/' + 코드 + ')과 품목별로 달라진 금액이 견적서 맨 위 표로 나갑니다.'
    : (코드 ? '새 가견적으로 냅니다. 가견적과 비교하는 표는 안 나갑니다.' : '처음 내는 견적입니다. 현장을 본 뒤 고쳐서 실제견적으로 다시 낼 수 있습니다.');
}
document.querySelectorAll('#kindRow [data-kind]').forEach((b) => b.addEventListener('click', () => {
  견적종류 = b.dataset.kind;
  종류칸그리기();
}));

/* 🕒 발행할 때마다 현장명 끝에 (발행 시각) — 12/9 사장님. 같은 현장을 고쳐서 여러 번 발행하면 어느 게 마지막인지 보이게.
   앞에 붙인 시각·'(시각)'·끝의 ' 14:31' 은 떼고 새로 붙인다 */
function 발행시각떼기(이름) {
  return String(이름 || '').replace(/\s*\((?:\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}|시각|발행시각)\)\s*$/, '').replace(/\s+\d{1,2}:\d{2}\s*$/, '').trim();
}
function 발행시각이름(이름, 때) {
  const d = 때 || new Date(), p2 = (n) => String(n).padStart(2, '0');
  const 뗀 = 발행시각떼기(이름);
  return (뗀 ? 뗀 : '견적') + '(' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ')';
}
function 발행시각붙이기() {
  state.현장명 = 발행시각이름(state.현장명);
  ['#siteName', '#reqSite'].forEach((id) => { const el = $(id); if (el) el.value = state.현장명; });
  persist();
}

/* 발행 웹훅에 보내는 내용. 발행 창을 열 때도 같은 걸 만들어 '앞 발행과 같은가' 를 본다 (PublishMemo) */
function 발행내용(q, 종류, 비교코드) {
  return {
    현장명: state.현장명,
    평형: state.평형,
    // 종류가 여럿인 줄에는 종류별 금액을 같이 싣는다 - 견적서에서 고객이 종류를 바꿔 볼 수 있다
    라인들: (() => {
      const 종류 = 종류후보(q.result.조정_합계율);
      const 부품 = 부품후보(q.result.조정_합계율);
      // 🚪 사진이 없는 문 줄은 같은 모양 문 사진을 근거 사진으로 (사진 한 장을 여러 번 올리지 않는다)
      const 사진있음 = (id) => 품목썸네일.has(id);
      return q.result.라인들.map((l) => {
        // 모양을 직접 고른 줄만 - 저절로 붙은 기본 모양(민자)에까지 남의 사진을 달지 않는다
        const 근거 = (state.선택[l.체크_ID] || {}).모양 ? QuoteShapes.근거사진ID(q.result.라인들, l, 사진있음) : '';
        return Object.assign({}, l, 종류[l.체크_ID] || {}, 부품[l.체크_ID] || {}, 근거 && 근거 !== l.체크_ID ? { 근거사진: 근거 } : {},
          // 엠보·무광 두 금액 (12/30): 인건비를 아는 줄에 엠보 인건비 배율을 싣는다. 줄 금액은 무광 그대로
          $('#optFilm').checked && l.인건비표시금액 != null ? { 엠보비: TwoFilm.엠보비 } : {});
      });
    })(),
    소계: q.result.소계,
    조정_합계율: q.result.조정_합계율,
    총액: q.result.총액,         // 만원 미만 절삭한 합계 (quote_calc 절삭)
    절삭단위: QuoteCalc.절삭단위,
    // 금액 조정은 비율을 채워 싣는다 (견적서·다시 담기가 비율로 계산한다). 금액도 같이 실린다
    조정_내역: q.result.조정들,
    // 조정은 총액에서 거는 것이라 견적서에 늘 소계·조정 줄을 보여준다 (예전 '조정내역 표시' 선택은 뺐다)
    조정내역_표시: true,
    부가세_별도표기: $('#optVat').checked,
    메모: state.메모,
    소비자_전달사항: state.전달사항,
    안내문구_수정: state.안내문구,
    // 현장관리 앱의 현장·거래처와 묶는 열쇠. 나중에 그 현장의 견적을 찾아오는 데 쓴다.
    // 이름이 아니라 id 로 보낸다 - 두 앱에 손으로 친 이름은 한 글자씩 갈린다.
    현장관리_현장ID: (state.현장연결 && state.현장연결.id) || '',
    현장관리_거래처ID: (state.업체 && state.업체.id) || '',
    // '업체명' 이 아니라 '거래처명' 이다 - 이 표의 업체명은 조회 때
    // 가맹점(섬세한손길)을 뜻해서 같은 이름을 쓰면 반드시 헷갈린다
    현장관리_거래처명: (state.업체 && state.업체.이름) || '',
    견적종류: 종류,
    비교견적코드: 비교코드,
  };
}

$('#doPublish').addEventListener('click', async () => {
  let q = window.__quote;
  if (!q || !q.items.length) { toast('선택한 품목이 없습니다.'); return; }
  /* 📐 도면이 같이 나가는지 먼저 묻는다 (12/04 사장님: 앞 견적의 평면도가 새 견적서에 계속 나옴).
     같은 화면에서 다음 현장을 이어 쓰면 앞 현장의 도면 핀이 남아 있다가, 같은 품목(현관 등)을 체크하면 그 도면이 붙었다 */
  const 핀줄 = q.items.filter((l) => (l.도면핀 || []).length);
  if (핀줄.length && window.PlanQuoteView && window.PlanQuoteView.도면있음()) {
    const 같이 = confirm('📐 이 견적서 맨 위에 도면 사진이 같이 나갑니다.\n' +
      '도면 번호가 붙은 품목: ' + 핀줄.map((l) => l.품목명).slice(0, 6).join(', ') + (핀줄.length > 6 ? ' 외 ' + (핀줄.length - 6) + '개' : '') +
      '\n\n확인 = 도면 같이 보내기\n취소 = 도면 빼고 발행 (앞 견적 도면이면 취소)');
    if (!같이) {
      state.도면핀 = [];
      persist();
      refresh();
      q = window.__quote;
      toast('도면을 빼고 발행합니다');
    }
  }
  const 종류 = 견적종류;
  const 비교코드 = 종류 === '실제견적' ? 비교할가견적() : '';

  const btn = $('#doPublish');
  btn.disabled = true;
  btn.textContent = '발행 중…';
  발행시각붙이기();

  try {
    const 내용 = 발행내용(q, 종류, 비교코드);
    // 고쳐서 다시 내는 것이면 앞 견적코드를 같이 보낸다 - 앞 견적서 링크에 '고친 견적이 있어요' 띠를 띄우는 데 쓴다
    const 고침칸 = $('#pubReplace');
    const 앞코드 = (state.현장코드 && !$('#pubChanged').hidden && 고침칸 && 고침칸.checked) ? state.현장코드 : '';
    const res = await fetch(CONFIG.publishUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({}, 내용, 앞코드 ? { 앞견적코드: 앞코드 } : {})),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (!j || !j.견적코드) throw new Error('견적코드 없음');

    발행결과 = { 견적코드: j.견적코드, 현장명: state.현장명 };
    // 저장함에서 '내역보기' 로 실제 발행된 견적서를 열려면 코드가 남아 있어야 한다.
    // 저장함에 이미 담긴 현장이면 그쪽 코드도 같이 갱신한다 - 담아둔 뒤에 발행하거나
    // 고쳐서 다시 발행하는 순서가 다 가능하기 때문이다.
    // 고쳐서 다시 발행했으면 앞 견적코드를 남긴다 (2026-10-21). 현장관리 앱 '견적요청 내역' 이
    // 이걸 보고 앞 견적서를 목록에서 뺀다 - 고칠 때마다 옛 견적이 줄줄이 쌓이지 않게. 링크는 그대로 열린다.
    if (state.현장코드 && state.현장코드 !== j.견적코드) {
      state.이전견적코드 = (state.이전견적코드 || []).filter((c) => c !== state.현장코드).concat(state.현장코드);
    }
    state.현장코드 = j.견적코드;
    // 발행 창을 다시 열 때 '그대로면 이 링크' 를 보여 주려고 보낸 내용을 기억한다 (publish_memo.js)
    state.마지막발행 = PublishMemo.기억(j.견적코드, state.현장명, 내용);
    // 가견적으로 냈으면 이것이 앞으로 비교할 가견적, 실제견적이면 비교한 가견적을 그대로 둔다
    state.가견적코드 = 종류 === '실제견적' ? 비교코드 : j.견적코드;
    save(STORAGE_KEY, state);
    const 목록 = 저장함읽기();
    const k = 목록.findIndex((x) => x.현장ID && x.현장ID === state.현장ID);
    if (k >= 0) {
      목록[k].현장코드 = j.견적코드;
      if (state.이전견적코드) 목록[k].이전견적코드 = state.이전견적코드.slice();
      if (목록[k].상태) {
        목록[k].상태.현장코드 = j.견적코드;
        목록[k].상태.마지막발행 = state.마지막발행;
        목록[k].상태.가견적코드 = state.가견적코드;
        if (state.이전견적코드) 목록[k].상태.이전견적코드 = state.이전견적코드.slice();
      }
      저장함쓰기(목록);
    }
    링크표시();
    $('#pubChanged').hidden = true;
    $('#pubBefore').hidden = true;
    $('#pubAfter').hidden = false;
    // 링크는 이미 완성됐다. 사진은 뒤에서 하나씩 올린다 -
    // 급하면 사진을 안 기다리고 링크부터 보낼 수 있어야 한다.
    표시사진올리기(j.견적코드);
  } catch (e) {
    btn.disabled = false;
    btn.textContent = '발행하기';
    toast('발행에 실패했습니다. 통신 상태를 확인해 주세요.');
  }
});

/* 화면에는 한글이 그대로 보이게 디코딩해서 띄운다. 퍼센트 인코딩된 주소를
   그대로 보여주면 알아볼 수가 없다. 복사·열기는 인코딩된 원본을 쓴다. */
function 링크표시() {
  const u = 링크();
  let 보기 = u;
  try { 보기 = decodeURIComponent(u).replace(/\+/g, ' '); } catch (e) { /* 원본 유지 */ }
  $('#pubLink').textContent = 보기;
}

// '품목설명 포함'·'인건비만'을 켜고 끄면 복사될 링크가 즉시 바뀐다 (재발행 불필요)
$('#optDesc').addEventListener('change', () => {
  if (발행결과) 링크표시();
});
$('#optWage').addEventListener('change', () => {
  if (발행결과) 링크표시();
  // 나눠 적기 전에 넣은 직접 입력 품목이 있으면 그 줄만 자재비가 섞인 채로 나간다.
  // 모르는 값을 0 으로 깎으면 받을 돈이 줄어들기 때문인데, 모르고 보내면 안 된다.
  if (!$('#optWage').checked) return;
  const q = window.__quote;
  if (!q) return;
  const 못나눔 = q.result.라인들.filter((l) => l.인건비표시금액 == null);
  if (못나눔.length) {
    alert('아래 품목은 인건비/자재비가 나뉘어 있지 않아 전액(자재비 포함)으로 나갑니다.\n\n' +
      못나눔.map((l) => '· ' + l.품목명).join('\n') +
      '\n\n그 품목 줄을 눌러 인건비와 자재비를 나눠 적어주세요.');
  }
});

/* 사진이 아직 올라가는 중이면 알려준다. 막지는 않는다 -
   급할 때 사진 없이 링크부터 보내는 것도 쓰는 길이다. */
function 사진기다림알림() {
  if (!사진올림) return false;
  toast('사진 ' + 사진올림.끝난것 + '/' + 사진올림.전체 + ' 올리는 중입니다. 다 올라간 뒤에 보내세요.');
  return true;
}

$('#copyLink').addEventListener('click', async () => {
  const ok = await copy(새주소(링크()));
  if (!ok) { toast('복사에 실패했습니다. 링크를 길게 눌러 복사해 주세요.'); return; }
  if (!사진기다림알림()) toast('링크를 복사했습니다');
});

$('#copyText').addEventListener('click', async () => {
  const ok = await copy(buildText());
  if (!ok) { toast('복사에 실패했습니다.'); return; }
  if (!사진기다림알림()) toast('견적 내용을 복사했습니다');
});

$('#pubClose').addEventListener('click', closePublish);
$('#pubBack').addEventListener('click', closePublish);

/* =========================================================================
   링크 열기 · 다시 발행 · 저장함
   ========================================================================= */

$('#openLink').addEventListener('click', () => {
  const u = 링크();
  if (u) window.open(u, '_blank', 'noopener');
  사진기다림알림();
});

/* 고쳐서 다시 발행: 새 견적코드로 새로 저장한다.
   이미 보낸 링크를 덮어쓰지 않는다 — 업자가 어제 받은 링크의 금액이
   말없이 바뀌면 사고다. 옛 링크는 그대로 살아 있고 새 링크가 하나 더 생긴다. */
$('#rePublish').addEventListener('click', () => {
  발행결과 = null;
  $('#pubAfter').hidden = true;
  $('#pubBefore').hidden = false;
  $('#doPublish').disabled = false;
  $('#doPublish').textContent = '발행하기';
  if (state.현장코드) 앞견적안내([]);
  $('#pubSheet').scrollTop = 0;
  toast('내용을 고친 뒤 발행하기를 누르세요');
});

/* ---------- 저장함 ----------
   작성 중인 내용은 자동저장되지만 한 건뿐이다. 현장을 여러 곳 도는 날에는
   앞 현장 견적이 덮여버리므로, 이름을 붙여 따로 담아둘 수 있게 한다. */

function 저장함읽기() {
  const v = load(BOX_KEY);
  return Array.isArray(v) ? v : [];
}

/* 저장함을 고칠 때마다 서버에도 올린다 (2026-10-04).
   폰 저장함은 브라우저 데이터를 지우면 통째로 사라진다 — 실제로 한 번 다 사라졌다.
   바로 못 올리면(통신·키 없음) 큐에 남겨 두고 다음에 올린다. */
function 저장함쓰기(list) {
  const 이전 = 저장함읽기();
  save(BOX_KEY, list);
  const ops = QuoteBox.바뀐것(이전, list);
  if (!ops.length) return;
  save(BOX_QUEUE_KEY, QuoteBox.큐합치기(load(BOX_QUEUE_KEY) || [], ops));
  저장함올리기();
  사진올리기();
}
function 올릴건수() { return (load(BOX_QUEUE_KEY) || []).length; }

// 올리는 건 백업키가 없어도 한다 — 저장은 무조건 (2026-10-04). 꺼내 올 때만 키를 묻는다
function 저장함올리기() {
  const 키 = 업체키();
  if (올리는중) return 올리는중;
  const 보낼 = (load(BOX_QUEUE_KEY) || []).slice(0, 30);
  if (!보낼.length) return Promise.resolve(true);
  올리는중 = fetch(CONFIG.boxSyncUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: 키 || '', ops: 보낼 }),
  }).then((res) => {
    if (res.status === 401) throw new Error('키틀림');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }).then((j) => {
    save(BOX_QUEUE_KEY, QuoteBox.보낸것빼기(load(BOX_QUEUE_KEY) || [], 보낼));
    백업오류 = (j && j.tooBig && j.tooBig.length) ? '너무 커서 못 올린 건이 있습니다' : '';
    return true;
  }).catch((e) => {
    백업오류 = '통신이 안 돼 아직 못 올렸습니다';
    return false;
  }).finally(() => {
    올리는중 = null;
    백업줄그리기();
  }).then((ok) => {
    // 30건씩 나눠 보낸다. 남았으면 이어서
    if (ok && 올릴건수()) return 저장함올리기();
    return ok;
  });
  return 올리는중;
}
window.addEventListener('online', () => { 저장함올리기(); 사진올리기(); });
// 앱을 내릴 때 — 저장함 견적을 불러와 사진 태그를 고쳤으면 그때 올린다
document.addEventListener('visibilitychange', () => { if (document.hidden) 사진올리기(); });

/* 저장함에 담긴 현장의 사진을 서버에도 올린다 (항상 자동, 2026-10-04).
   한 장씩 차례로 — 현장에서 신호가 약할 때 수십 장을 한꺼번에 밀면 다 실패한다.
   이미지가 그대로면 태그·네모만 보낸다. */
// 이미 올리는 중이면 그 일이 (다시 한 바퀴까지) 끝날 때 함께 끝나는 약속을 돌려준다
let 사진진행 = Promise.resolve();
function 사진올리기() {
  if (!사진가능) return Promise.resolve();
  if (백업사진중) { 사진다시 = true; return 사진진행; }
  사진진행 = 사진올리기한바퀴();
  return 사진진행;
}
async function 사진올리기한바퀴() {
  백업사진중 = true;
  사진오류 = '';
  try {
    const 박스현장 = [...new Set(저장함읽기().map((x) => x.현장ID).filter(Boolean))];
    const 할일 = [];
    const 현장별키 = {};
    for (const sid of 박스현장) {
      const list = await PDB.현장사진(sid);
      현장별키[sid] = [];
      list.forEach((p) => {
        if (!p.서버키 || p.올린서명 !== QuoteBox.사진서명(p)) 할일.push(p);
        else 현장별키[sid].push(p.서버키);
      });
    }
    사진올릴수 = 할일.length;
    백업줄그리기();
    for (const p of 할일) {
      const 키 = p.서버키 || (p.현장ID + '-' + p.id + '-' + Math.random().toString(36).slice(2, 6));
      const body = { op: 'put', 사진키: 키, 현장ID: p.현장ID, 구역: p.구역, 태그: p.태그 || [], 표시: p.표시 || {}, 촬영일시: p.촬영일시 || '' };
      if (!p.서버키 || p.올린이미지 !== QuoteBox.이미지서명(p)) body.이미지 = await QuotePhotos.base64로(p.blob);
      const res = await fetch(CONFIG.boxPhotoUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      // 올린 그 모습을 적어 둔다. 그 사이 또 고쳤으면 서명이 달라 다음에 다시 올라간다
      await PDB.필드저장(p.id, { 서버키: 키, 올린서명: QuoteBox.사진서명(p), 올린이미지: QuoteBox.이미지서명(p) });
      현장별키[p.현장ID].push(키);
      사진올릴수--;
      백업줄그리기();
    }
    // 폰에서 지운 사진은 서버에서도 '삭제' 표시
    const 정리 = QuoteBox.정리할현장(박스현장, 현장별키, load(PHOTO_KEEP_KEY) || {});
    for (const 일 of 정리.일) {
      const res = await fetch(CONFIG.boxPhotoUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'keep', 현장ID: 일.현장ID, 키들: 일.키들 }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    }
    save(PHOTO_KEEP_KEY, 정리.맵);
  } catch (e) {
    사진오류 = '사진을 다 못 올렸습니다';
  } finally {
    백업사진중 = false;
    백업줄그리기();
  }
  if (사진다시) { 사진다시 = false; return 사진올리기한바퀴(); }
}

/* 서버에 백업해 둔 사진을 받아 폰에 넣는다. 폰에 사진이 한 장도 없는 현장만 —
   있는 현장은 폰 쪽이 최신이다. 꺼내 오는 것이라 백업키가 있어야 한다. */
async function 사진되살리기() {
  const 키 = 업체키();
  if (!키 || !사진가능) return 0;
  const 빈현장 = [];
  for (const sid of new Set(저장함읽기().map((x) => x.현장ID).filter(Boolean))) {
    if (!(await PDB.현장사진(sid)).length) 빈현장.push(sid);
  }
  if (!빈현장.length) return 0;
  const res = await fetch(CONFIG.boxPhotosUrl + '?key=' + encodeURIComponent(키) + '&ids=' + encodeURIComponent(빈현장.join(',')));
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  const 받은 = (j && j.photos) || [];
  let n = 0;
  const 맵 = load(PHOTO_KEEP_KEY) || {};
  const 현장별키 = {};
  for (const s of 받은) {
    try {
      const blob = await (await fetch(s.url)).blob();
      const p = await PDB.들여오기(s.현장ID, s.구역, blob, {
        태그: s.태그 || [], 표시: s.표시 || {}, 촬영일시: s.촬영일시 || new Date().toISOString(), 서버키: s.사진키,
      });
      await PDB.필드저장(p.id, { 올린서명: QuoteBox.사진서명(p), 올린이미지: QuoteBox.이미지서명(p) });
      (현장별키[s.현장ID] = 현장별키[s.현장ID] || []).push(s.사진키);
      n++;
    } catch (e) { /* 한 장 실패는 건너뛴다 — 다음에 다시 (그 현장은 아직 0장이 아닐 수 있다) */ }
  }
  // 받은 사진 그대로가 서버와 같은 상태다 — 정리 기록을 맞춰 두어 엉뚱하게 지우지 않게
  Object.keys(현장별키).forEach((sid) => { 맵[sid] = 현장별키[sid].slice().sort().join(','); });
  save(PHOTO_KEEP_KEY, 맵);
  if (n) 구역장수갱신();
  return n;
}

/* 서버 저장함을 받아 폰 저장함과 합친다. 폰에 없는 건 되살리고,
   서버에 없는 건(이 기능 전에 담은 것) 올린다. 키를 주면 그 키로 해 본다(처음 넣을 때). */
async function 저장함받기(키) {
  키 = 키 || 업체키();
  if (!키) return null;
  const res = await fetch(CONFIG.boxRestoreUrl + '?key=' + encodeURIComponent(키));
  if (res.status === 401) throw new Error('키틀림');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  발행목록 = Array.isArray(j && j.published) ? j.published : [];
  const r = QuoteBox.서버와합치기(저장함읽기(), (j && j.items) || [], load(BOX_QUEUE_KEY) || []);
  if (r.되살림) save(BOX_KEY, r.목록);      // 서버에서 온 것이라 다시 올리지 않는다
  if (r.올릴것.length) save(BOX_QUEUE_KEY, QuoteBox.큐합치기(load(BOX_QUEUE_KEY) || [], r.올릴것));
  백업오류 = '';
  저장함올리기();
  return r;
}

/* 저장함 맨 위 '☁' 줄 — 서버에 잘 올라가 있는지, 아니면 왜 아닌지 */
function 백업줄그리기() {
  const el = $('#boxCloud');
  if (!el) return;
  const 키 = 업체키();
  const 남음 = 올릴건수();
  let 글, 버튼 = '';
  const 사진남음 = 사진올릴수;
  if (남음) {
    글 = '☁ 서버에 아직 못 올린 것 ' + 남음 + '건' + (백업오류 ? ' · ' + 백업오류 : '');
    버튼 = '<button type="button" id="boxRetry">다시 올리기</button>';
  } else {
    글 = '☁ 저장함이 서버에도 저장돼 있습니다' + (백업오류 ? ' · ' + 백업오류 : '');
  }
  if (사진남음) 글 += ' · 사진 ' + 사진남음 + '장 올리는 중';
  else if (사진오류) 글 += ' · ' + 사진오류 + ' (다음에 다시 올립니다)';
  // 꺼내 오기(되살리기·발행 견적 가져오기)만 키가 있어야 한다
  if (!키) {
    글 += '\n폰 기록이 지워졌을 때 서버에서 되살리려면 백업키를 한 번 넣어주세요.';
    버튼 += '<button type="button" id="boxKeyBtn">🔑 백업키 넣고 되살리기</button>';
  } else {
    버튼 += '<button type="button" id="pubImportBtn">📄 발행한 견적 가져오기</button>';
  }
  el.className = 'box-cloud' + (남음 ? ' warn' : '');
  el.innerHTML = '<p>' + esc(글) + '</p>' + (버튼 ? '<div class="box-cloud-acts">' + 버튼 + '</div>' : '');
}

/* 작성 중인 견적을 저장함에 담는다. 머리줄 '저장' 과 발행 창 '저장함에 담기' 가
   같이 쓴다. 작성 내용은 자동으로도 저장되지만(STORAGE_KEY) 그건 한 건뿐이라
   '새 견적' 을 누르면 덮인다. 저장함에 담아야 이름이 붙은 사본이 남는다. */
// 견적요청 제목: '위치 가견적 10월29일 오후8시(거래처)'. 견적초안이 읽은 위치를 쓴다. 견적초안 화면도 부른다.
function 요청제목만들기() {
  // 위치 뒤에 요청 요약 '30평 아파트 샤시' (2026-11-02) - 위치를 몰라도 무슨 견적인지 제목에 보이게
  const 초안 = state.요청초안 || {};
  // 견적초안이 읽은 위치가 없으면 사장님이 적은 현장명을 쓴다 (2026-11-30: '김포현장 가견적' 을 적었는데 제목이 '가견적 11월30일…' 만 나왔다).
  // 현장명 끝의 '가견적'·'견적' 은 떼고 붙인다 — 제목에 '가견적' 이 두 번 나오지 않게
  // 발행 때 붙인 '(12/9 19:32)' 도 뗀다 (12/9 사장님: 제목이 '…가견적(12/9 19:32) 가견적 12월9일…' 로 두 번 나왔다)
  const 적은현장 = 발행시각떼기(SiteName.적은이름(state)).replace(/\s*(가견적|견적서?|실제견적)\s*$/, '').trim();
  const 위치 = [(초안.공통 && 초안.공통.위치) || 적은현장, 초안.요약 || ''].filter(Boolean).join(' ');
  return RequestDraft.요청제목(state.요청, (state.업체 && state.업체.이름) || 요청거래처명(state.요청), 위치);
}

// 업체를 고르지 않았어도 현장관리에서 거래처ID 를 넘겨 왔으면 업체 목록에서 이름을 찾는다
function 요청거래처명(요청) {
  if (!요청) return '';   // 견적요청 없이 새 견적에 바로 붙여넣은 경우 (2026-11-02: 여기서 멈춰 초안이 안 그려졌다)
  if (요청.거래처명) return 요청.거래처명;
  if (!요청.거래처ID || typeof 업체캐시 !== 'function') return '';
  const 찾음 = (업체캐시().목록 || []).find((c) => c.id === 요청.거래처ID);
  return (찾음 && 찾음.이름) || '';
}

function 저장함에담기() {
  persist();
  const 건수 = Object.keys(state.선택).length + (state.직접품목 || []).length;
  // 견적요청은 품목을 고르기 전(답장 전)에도 담는다 - 받아 둔 요청이 빠지면 안 된다
  if (!건수 && !state.요청) { toast('체크한 품목이 없습니다.'); return false; }

  // 기본 이름: 업체명 · 날짜 · 현장주소 순 (주소가 없으면 빼고). 주소가 있으면 묻지 않고 그 이름으로,
  // 없으면 이름 창에 미리 채워 둔다. 현장명에 이미 날짜·업체명이 있으면 또 붙이지 않는다('11/1 11/1 …' 방지).
  // 이미 담긴 현장은 현장명이 그대로일 때만 처음 이름을 둔다 - 담을 때마다 날짜가 바뀌면 같은 현장을 못 알아본다.
  // 현장명을 바꿨으면 새 이름으로 (2026-11-01: 이름을 바꿔 저장해도 안 바뀐다는 사장님 말씀).
  const 있던 = 저장함읽기().find((x) => x.현장ID && x.현장ID === state.현장ID);
  const 오늘 = new Date();
  const 현장주소 = (state.현장명 || '').trim();
  const 날짜 = (오늘.getMonth() + 1) + '/' + 오늘.getDate();
  const 업체이름 = (state.업체 && state.업체.이름) || '';
  const 기본이름 = SiteName.자동인가(state) ? 현장주소 : [업체이름 && 현장주소.indexOf(업체이름) < 0 ? 업체이름 : '',
    현장주소.indexOf(날짜) < 0 ? 날짜 : '', 현장주소].filter(Boolean).join(' ');
  const 있던현장명 = 있던 && 있던.상태 ? String(있던.상태.현장명 || '').trim() : null;
  const 이름그대로 = 있던 && (!현장주소 || 있던현장명 === 현장주소);
  // 견적요청으로 시작한 견적은 '부평 삼산동 미래타운 3단지 가견적 10월29일 오후8시(김정헌)' (사장님 2026-10-29).
  // 접수일시로 만들어 담을 때마다 같은 제목이라, 이미 담긴 것도 이 제목으로 맞춘다.
  const 요청제목 = state.요청 ? 요청제목만들기() : '';
  const 이름 = 요청제목 || (이름그대로 ? 있던.이름 : (현장주소 ? 기본이름 : (prompt('저장할 이름을 적어주세요.', 기본이름) || '')));
  if (!이름.trim()) { toast('이름이 없어 저장하지 않았습니다.'); return false; }

  const list = 저장함읽기();
  const 항목 = {
    id: Date.now(),
    이름: 이름.trim(),
    저장일시: new Date().toISOString(),
    건수: 건수,
    총액: (window.__quote && window.__quote.result.총액) || 0,
    현장ID: 현장ID확보(),   // 목록에서 사진 장수를 세려면 여기서 바로 읽혀야 한다
    현장코드: state.현장코드 || '',   // 발행했으면 '내역보기' 로 그 견적서를 연다
    // 견적요청으로 시작한 견적. 현장관리 앱 거래처 화면의 '견적요청 내역' 이 이걸 읽는다
    요청: state.요청 ? { 접수일시: state.요청.접수일시, 원문: state.요청.원문 || '', 거래처ID: state.요청.거래처ID || '', 거래처명: state.요청.거래처명 || '' } : null,
    상태: JSON.parse(JSON.stringify(state)),
  };
  // 같은 현장(현장ID)이면 덮어쓴다. 현장명을 고쳐도 새 건이 생기지 않는다.
  // 예전 건은 현장ID 가 없을 수 있어 이름으로도 찾는다 - 현장ID 가 없는 건만.
  // 견적요청 제목은 '거래처업체 날짜 시' 라 같은 시간대에 두 건이 오면 이름이 같다.
  // 현장ID 가 있는 건까지 이름으로 찾으면 앞 견적을 덮어쓴다 (2026-10-29).
  let i = list.findIndex((x) => x.현장ID && x.현장ID === 항목.현장ID);
  if (i < 0) i = list.findIndex((x) => !x.현장ID && x.이름 === 항목.이름);
  if (i >= 0) { 항목.id = list[i].id; list[i] = 항목; } else list.unshift(항목);

  // 예전에는 slice(0,30) 으로 31번째에서 가장 오래된 걸 말없이 버렸다.
  // 사진이 붙은 뒤로는 두 달 뒤 시공하려던 현장이 소리 없이 사라지는 셈이라
  // 자동으로 버리지 않고 사용자가 고르게 한다.
  if (i < 0 && list.length > 30) {
    list.shift();      // 방금 unshift 한 것을 되돌린다
    alert('저장함이 30건으로 꽉 찼습니다.\n저장함에서 필요 없는 현장을 지운 뒤 다시 담아주세요.');
    openBox();
    return false;
  }
  저장함쓰기(list);
  const 시각 = new Date();
  const 시 = String(시각.getHours()).padStart(2, '0') + ':' + String(시각.getMinutes()).padStart(2, '0');
  if (list.length >= 25) toast('저장했습니다 · 저장함이 ' + list.length + '건입니다 (30건까지)');
  else toast('‘' + 항목.이름 + '’ 저장했습니다 · ' + 시);
  return true;
}

$('#saveDraft').addEventListener('click', 저장함에담기);
$('#saveBtn').addEventListener('click', 저장함에담기);

function MB(바이트) {
  if (!바이트) return '0MB';
  return (바이트 / 1048576).toFixed(1) + 'MB';
}

/* 현장ID -> { 장수, 용량 }. 저장함 목록과 '소속 없는 사진' 계산에 함께 쓴다. */
async function 현장별사진통계() {
  const out = {};
  if (!사진가능) return out;
  let ids = [];
  try { ids = await PDB.모든현장ID(); } catch (e) { return out; }
  for (const id of ids) {
    const list = await PDB.현장사진(id);
    out[id] = { 장수: list.length, 용량: QuotePhotos.사진용량합(list) };
  }
  return out;
}

async function openBox() {
  const list = 저장함읽기();
  const 통계 = await 현장별사진통계();
  const L = $('#boxList');

  // 시트 맨 위에 전체 사용량. 얼마나 쌓였는지 여기서만 알 수 있다.
  const 총장수 = Object.values(통계).reduce((s, v) => s + v.장수, 0);
  const 총용량 = Object.values(통계).reduce((s, v) => s + v.용량, 0);
  const 합계줄 = $('#boxTotal');
  합계줄.textContent = 총장수 ? '사진 ' + 총장수 + '장 · ' + MB(총용량) + ' 사용 중' : '';
  합계줄.hidden = !총장수;

  if (!list.length) {
    L.innerHTML = '<p class="hint">아직 저장한 견적이 없습니다.</p>';
  } else {
    L.innerHTML = list.map((x) => {
      const st = 통계[x.현장ID] || { 장수: 0, 용량: 0 };
      const 사진줄 = st.장수 ? ' · 사진 ' + st.장수 + '장 (' + MB(st.용량) + ')' : '';
      // 버튼이 넷이라 한 줄에 안 들어간다. 정보 줄과 버튼 줄을 위아래로 나눈다.
      return '<div class="box-row" data-id="' + x.id + '">' +
        '<div class="box-info">' +
          '<b>' + esc(x.이름) + '</b>' +
          '<span>' + 짧은날짜(x.저장일시) + (x.상태 && x.상태.문의출처 ? ' · ' + esc(x.상태.문의출처) : '') + ' · ' + x.건수 + '개 · ' + won(x.총액) + 사진줄 +
            (x.현장코드 ? '' : ' · 미발행') + '</span>' +
          // 내 메모 첫 줄. 저장함에서 어느 건인지 고를 때 이름만으로는 부족하다.
          (x.상태 && x.상태.내부메모
            ? '<span class="box-priv">' + esc(String(x.상태.내부메모).split('\n')[0]) + '</span>'
            : '') +
          (x.보낸기록
            ? '<span class="box-sent">→ ' + esc(x.보낸기록.현장명) + ' (' + 짧은날짜(x.보낸기록.일시).split(' ')[0] + ' 보냄)</span>'
            : '') +
        '</div>' +
        '<div class="box-acts">' +
          '<button type="button" class="box-load">불러오기</button>' +
          '<button type="button" class="box-site">🏗 현장으로</button>' +
          // 발행한 적이 없으면 열 견적서가 없다. 버튼을 아예 안 만든다.
          (x.현장코드
            ? '<button type="button" class="box-view">내역보기</button>' +
              // 며칠 뒤 다시 보내달라는 연락이 온다. 그때 이 화면에서 바로 복사해 보낸다.
              '<button type="button" class="box-link">링크복사</button>'
            // 이 기능 이전에 발행한 건은 코드가 안 남아 있다. 직접 넣을 길을 둔다.
            : '<button type="button" class="box-code">코드 넣기</button>') +
          (st.장수 ? '<button type="button" class="box-photodel">사진만 삭제</button>' : '') +
          '<button type="button" class="box-del" aria-label="삭제">✕</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  // 저장함에 없는 현장의 사진. 안 보이는 곳에서 용량만 먹는 사진이
  // 생기지 않게 하는 안전장치다.
  const 담긴ID = new Set(list.map((x) => x.현장ID).filter(Boolean));
  담긴ID.add(state.현장ID);          // 지금 작성 중인 건은 고아가 아니다
  const 고아 = Object.keys(통계).filter((id) => !담긴ID.has(id));
  if (고아.length) {
    const 장수 = 고아.reduce((s, id) => s + 통계[id].장수, 0);
    const 용량 = 고아.reduce((s, id) => s + 통계[id].용량, 0);
    L.insertAdjacentHTML('beforeend',
      '<div class="box-orphan">소속 없는 사진 ' + 장수 + '장 (' + MB(용량) + ')' +
      '<button type="button" id="orphanDel">전부 삭제</button></div>');
    $('#orphanDel').addEventListener('click', async () => {
      if (!confirm('소속 없는 사진 ' + 장수 + '장을 지울까요?\n되돌릴 수 없습니다.')) return;
      for (const id of 고아) await PDB.현장삭제(id);
      toast('사진 ' + 장수 + '장을 지웠습니다');
      openBox();
    });
  }

  백업줄그리기();
  // 사진이 붙은 건이 있을 때만 정리 버튼을 보인다. 정리 창은 열 때마다 닫아 둔다
  $('#cleanBtn').hidden = !list.some((x) => x.현장ID && 통계[x.현장ID] && 통계[x.현장ID].장수);
  $('#cleanPanel').hidden = true;
  $('#boxBack').hidden = false;
  $('#boxSheet').hidden = false;
  // 열 때마다 서버와 맞춘다. 서버에서 되살린 건이 있으면 다시 그린다
  if (!열며받는중 && 업체키()) {
    열며받는중 = true;
    저장함받기().then(async (r) => {
      const n = await 사진되살리기().catch(() => 0);
      열며받는중 = false;
      if (((r && r.되살림) || n) && !$('#boxSheet').hidden) {
        toast('서버에서 되살렸습니다 · 저장함 ' + ((r && r.되살림) || 0) + '건' + (n ? ' · 사진 ' + n + '장' : ''));
        openBox();
      } else 백업줄그리기();
      사진올리기();
    }).catch((e) => {
      열며받는중 = false;
      백업오류 = e.message === '키틀림' ? '백업키가 맞지 않습니다' : '서버에 연결하지 못했습니다';
      백업줄그리기();
    });
  }
}

/* 백업키 넣기 · 다시 올리기 · 발행한 견적 가져오기 */
$('#boxCloud').addEventListener('click', async (e) => {
  if (e.target.id === 'boxKeyBtn') {
    const k = (prompt('현장관리 앱 ⚙ 설정에 적어둔 백업키를 넣어주세요.', '') || '').trim();
    if (!k) return;
    try {
      const r = await 저장함받기(k);
      save(VENDOR_KEY_LS, k);      // 통한 키만 저장한다 (업체 선택도 같은 키를 쓴다)
      toast('서버에서 받는 중…');
      const n = await 사진되살리기().catch(() => 0);
      저장함올리기();
      사진올리기();
      toast((r && r.되살림) || n
        ? '서버에서 되살렸습니다 · 저장함 ' + ((r && r.되살림) || 0) + '건' + (n ? ' · 사진 ' + n + '장' : '')
        : '백업키를 넣었습니다. 서버에 되살릴 것은 없었습니다');
      openBox();
    } catch (err) {
      alert(err.message === '키틀림' ? '백업키가 맞지 않습니다. 현장관리 앱 ⚙ 설정의 백업키를 확인해 주세요.' : '서버에 연결하지 못했습니다. 잠시 뒤 다시 해 주세요.');
    }
    return;
  }
  if (e.target.id === 'boxRetry') {
    e.target.disabled = true;
    const ok = await 저장함올리기();
    toast(ok ? '서버에 올렸습니다' : '아직 못 올렸습니다. 통신 상태를 확인해 주세요.');
    백업줄그리기();
    return;
  }
  if (e.target.id === 'pubImportBtn') { 발행목록열기(); return; }
  const 가져오기 = e.target.closest('.pub-get');
  if (가져오기) { 발행견적가져오기(가져오기.dataset.code, 가져오기); return; }
});

/* 발행한 견적 목록 — 저장함에 없는 것만. 발행만 하고 저장함에 안 담았거나,
   저장함이 지워졌는데 서버 백업이 없던 견적을 여기서 되살린다. */
async function 발행목록열기() {
  const box = $('#boxCloud');
  let 목록 = 발행목록;
  if (!목록) {
    try { await 저장함받기(); 목록 = 발행목록 || []; }
    catch (err) { toast('발행한 견적 목록을 못 받았습니다'); return; }
  }
  const 있는코드 = new Set(저장함읽기().map((x) => x.현장코드).filter(Boolean));
  const 남은 = 목록.filter((p) => !있는코드.has(p.견적코드));
  const old = $('#pubImport');
  if (old) old.remove();
  box.insertAdjacentHTML('beforeend',
    '<div id="pubImport" class="pub-import">' +
      '<p class="hint">발행한 견적을 저장함에 다시 담습니다. 견적서에 찍힌 품목·수량·조정·문구를 되살리고, 사진은 오지 않습니다.' +
      (목록.length - 남은.length ? ' (이미 저장함에 있는 ' + (목록.length - 남은.length) + '건은 뺐습니다)' : '') + '</p>' +
      (남은.length
        ? 남은.map((p) => '<div class="pub-row"><div><b>' + esc(p.현장명 || '(이름 없음)') + '</b>' +
            '<span>' + 짧은날짜(p.발행일시).split(' ')[0] + ' 발행 · ' + won(p.총액 || 0) + ' · ' + esc(p.견적코드) + '</span></div>' +
            '<button type="button" class="pub-get" data-code="' + esc(p.견적코드) + '">가져오기</button></div>').join('')
        : '<p class="hint">가져올 견적이 없습니다.</p>') +
    '</div>');
}

// 조용히: 현장관리 앱 '수정하기' 로 들어올 때(수정진입) - 저장함 창을 안 열고 담은 항목을 돌려준다
async function 발행견적가져오기(코드, 버튼, 조용히) {
  if (!MASTER) { toast('단가를 아직 못 받았습니다. 잠시 뒤 다시 해 주세요.'); return null; }
  if (버튼) { 버튼.disabled = true; 버튼.textContent = '가져오는 중…'; }
  try {
    const res = await fetch(CONFIG.quoteUrl + '?id=' + encodeURIComponent(코드));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const d = await res.json();
    if (!d || !d.견적코드) throw new Error('견적 없음');
    const r = QuoteBox.발행을상태로(d, MASTER, 기본자재비());
    const st = r.상태;
    st.현장ID = QuotePhotos.새현장ID();
    // 거래처는 견적서에 id·이름만 남아 있다. 업체 목록에서 찾아 되붙인다 - 다시 발행해도 같은 거래처에 묶이게
    if (d.현장관리_거래처ID) st.업체 = 업체캐시().목록.find((c) => c.id === d.현장관리_거래처ID) || null;
    const 항목 = {
      id: Date.now(),
      이름: st.현장명 || 코드,
      저장일시: new Date().toISOString(),
      건수: r.줄수,
      총액: d.총액 || 0,
      현장ID: st.현장ID,
      현장코드: 코드,
      상태: st,
    };
    const list = 저장함읽기();
    list.unshift(항목);
    저장함쓰기(list);
    if (!조용히) {
      toast('‘' + (st.현장명 || 코드) + '’ 저장함에 담았습니다' +
        (r.직접으로 ? ' · 지금 단가표에 없는 ' + r.직접으로 + '개는 직접 입력으로 넣었습니다' : ''));
      openBox();
    }
    return 항목;
  } catch (err) {
    if (버튼) { 버튼.disabled = false; 버튼.textContent = '가져오기'; }
    toast('견적을 못 가져왔습니다. 통신 상태를 확인해 주세요.');
    return null;
  }
}

function closeBox() {
  $('#boxBack').hidden = true;
  $('#boxSheet').hidden = true;
}

/* 저장함 줄에서 쓰는 견적서 주소. '내역보기' 와 '링크복사' 가 같은 주소를 쓴다 -
   눈으로 본 것과 남에게 보낸 것이 다르면 안 된다.

   d=1 (품목설명 포함) 로 고정한다. 저장함에서 다시 꺼내 보내는 건 대개
   며칠 뒤 소비자에게 가는 것이라 설명이 붙어 있어야 한다. 업자용(설명 없이)이
   필요하면 발행 화면에서 '품목설명 포함' 을 끄고 복사하면 된다.

   n = 현장명(base64url). 카톡 미리보기 제목에 쓴다. 한글을 그대로 넣으면
   주소가 세 배로 길어진다. */
/* 복사하는 주소 끝에 매번 다른 k= 를 붙인다 (12/16, sitenote 링크 복사와 같은 꼴).
   카톡은 한 번 읽은 주소의 미리보기를 오래 기억해서, 처음 읽다 실패하면 같은 주소는 제목 없이 주소만 나왔다. */
function 새주소(u) {
  return u ? u + (u.includes('?') ? '&' : '?') + 'k=' + Date.now().toString(36).slice(-5) : u;
}
function 저장링크(항목) {
  if (!항목 || !항목.현장코드) return '';
  const p = new URLSearchParams();
  p.set('d', '1');
  if (항목.이름) p.set('n', b64u(항목.이름));
  return location.origin + '/q/' + 항목.현장코드 + '?' + p.toString();
}

function 짧은날짜(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

$('#boxList').addEventListener('click', async (e) => {
  const row = e.target.closest('.box-row');
  if (!row) return;
  const id = +row.dataset.id;
  const list = 저장함읽기();
  const 항목 = list.find((x) => x.id === id);
  if (!항목) return;

  if (e.target.classList.contains('box-code')) {
    const 입력 = prompt(
      '‘' + 항목.이름 + '’ 의 견적서 코드를 넣어주세요.\n' +
      '견적서 링크 주소의 /q/ 뒤에 붙은 8글자입니다.\n' +
      '(예: songil.netlify.app/q/ABCD1234 → ABCD1234)', '');
    if (입력 === null) return;
    // 혼동되는 글자(0/O, 1/I/l)를 뺀 32자 알파벳에서 8자다.
    const 뒤 = 입력.trim().toUpperCase().split('/Q/').pop();   // 주소를 통째로 붙여넣어도 코드만 뽑는다
    const 코드 = 뒤.split('?')[0].trim();
    if (!/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/.test(코드)) {
      alert('코드는 8글자입니다. 다시 확인해 주세요.');
      return;
    }
    const 목록 = 저장함읽기();
    const k = 목록.findIndex((x) => x.id === 항목.id);
    if (k >= 0) {
      목록[k].현장코드 = 코드;
      if (목록[k].상태) 목록[k].상태.현장코드 = 코드;
      저장함쓰기(목록);
    }
    toast('코드를 넣었습니다');
    openBox();
    return;
  }

  if (e.target.classList.contains('box-site')) {
    현장보내기열기(항목);
    return;
  }

  if (e.target.classList.contains('box-view')) {
    if (!항목.현장코드) return;
    // 발행 시점 그대로의 견적서를 새 탭에서 연다. 작성 화면은 건드리지 않는다.
    window.open(저장링크(항목), '_blank');
    return;
  }

  if (e.target.classList.contains('box-link')) {
    const u = 새주소(저장링크(항목));
    if (!u) return;
    toast(await copy(u)
      ? '링크를 복사했습니다 (품목설명 포함)'
      : '복사에 실패했습니다. 내역보기로 열어 주소를 복사해 주세요.');
    return;
  }

  if (e.target.classList.contains('box-photodel')) {
    const ph = await PDB.현장사진(항목.현장ID || '');
    if (!ph.length) return;
    if (!confirm('‘' + 항목.이름 + '’ 의 사진 ' + ph.length + '장을 지울까요?\n견적은 남습니다.')) return;
    await PDB.현장삭제(항목.현장ID);
    사진올리기();      // 서버 백업에서도 지운다
    toast('사진 ' + ph.length + '장을 지웠습니다');
    openBox();
    return;
  }

  if (e.target.classList.contains('box-del')) {
    const ph = 항목.현장ID ? await PDB.현장사진(항목.현장ID) : [];
    const 말 = ph.length
      ? '‘' + 항목.이름 + '’ 을(를) 지울까요?\n사진 ' + ph.length + '장도 같이 지워집니다.'
      : '‘' + 항목.이름 + '’ 을(를) 지울까요?';
    if (!confirm(말)) return;
    if (항목.현장ID) await PDB.현장삭제(항목.현장ID);
    저장함쓰기(저장함읽기().filter((x) => x.id !== 항목.id));
    openBox();
    return;
  }


  if (e.target.classList.contains('box-load')) {
    if (!confirm('‘' + 항목.이름 + '’ 을(를) 불러옵니다.\n지금 작성 중인 내용은 사라집니다.')) return;
    저장함불러오기(항목);
    closeBox();
    toast('‘' + 항목.이름 + '’ 불러왔습니다');
  }
});

// 저장함 한 건을 작성 화면으로. 저장함 [불러오기] 와 현장관리 앱의 '수정하기'(수정진입) 가 같이 쓴다
function 저장함불러오기(항목) {
  state = Object.assign(
    { 현장ID: '', 현장코드: '', 현장명: '', 평형: '확인안됨', 자재비: null, 선택: {}, 직접품목: [], 설명: {}, 조정: [null, null, null], 구역명: {}, 메모: '', 전달사항: '', 안내문구: '', 내부메모: '', 방수: 3, 업체: null, 현장연결: null },
    항목.상태
  );
  if (!state.현장ID) state.현장ID = 항목.현장ID || '';
  if (!state.현장코드) state.현장코드 = 항목.현장코드 || '';
  현장ID확보();     // 예전에 저장한 건은 현장ID 가 없다. 새로 발급해도 사진이 없어 문제없다.
  $('#siteName').value = state.현장명 || '';
  $('#sizeSelect').value = state.평형 || '확인안됨';
  파생품목붙이기();
  $('#memoText').value = state.메모 || '';
  $('#relayText').value = state.전달사항 || '';
  $('#noteText').value = state.안내문구 || '';
  $('#privText').value = state.내부메모 || '';
  필름칸그리기();
  부가그리기();
  업체줄그리기();
  syncAdjust();
  buildAll();
  구역장수갱신();
  refresh();
  save(STORAGE_KEY, state);
}

/* ---------- 오래된 현장 사진 정리 (2026-10-05) ----------
   저장함에 담아 둔 지 오래된(마지막으로 담거나 고친 때 기준) 현장의 사진을 지운다.
   견적은 남는다. 폰에서 지우면 서버 백업에서도 '삭제' 표시가 되고, 서버는 30일 뒤
   (매주 일요일 새벽) 완전히 비운다 — 그 사이에는 잘못 지운 걸 되돌릴 수 있다. */
let 정리개월 = 3;
async function 정리창그리기() {
  const 판 = $('#cleanPanel');
  const 통계 = await 현장별사진통계();
  const 후보 = QuoteBox.정리후보(저장함읽기(), 통계, 정리개월);
  const 고른 = new Set(후보.map((x) => String(x.id)));
  const 기간 = [1, 3, 6, 12].map((m) => '<button type="button" class="clean-m' + (m === 정리개월 ? ' on' : '') +
    '" data-m="' + m + '">' + m + '개월</button>').join('');
  판.innerHTML =
    '<p class="clean-q">마지막으로 저장한 지 <span class="clean-ms">' + 기간 + '</span> 넘은 현장</p>' +
    '<p class="hint" id="cleanUsage"></p>' +
    (후보.length
      ? 후보.map((x) => '<label class="clean-row"><input type="checkbox" data-id="' + x.id + '" checked>' +
          '<span><b>' + esc(x.이름) + '</b><small>' + 짧은날짜(x.저장일시).split(' ')[0] + ' 저장 · 사진 ' + x.장수 + '장 (' + MB(x.용량) + ')</small></span></label>').join('') +
        '<p class="hint">견적은 남고 사진만 지워집니다. 서버 백업에서도 지워지고, 30일 뒤 서버 공간이 비워집니다.</p>' +
        '<button type="button" id="cleanGo" class="clean-go"></button>'
      : '<p class="hint">' + 정리개월 + '개월 넘은 현장 중 사진이 있는 곳이 없습니다.</p>');
  판.hidden = false;
  const 합계글 = () => {
    const 고름 = 후보.filter((x) => 고른.has(String(x.id)));
    const b = $('#cleanGo');
    if (!b) return;
    b.disabled = !고름.length;
    b.textContent = 고름.length
      ? '선택한 ' + 고름.length + '곳 사진 ' + 고름.reduce((s, x) => s + x.장수, 0) + '장 지우기 (' + MB(고름.reduce((s, x) => s + x.용량, 0)) + ')'
      : '지울 현장을 고르세요';
  };
  합계글();
  판.querySelectorAll('.clean-m').forEach((b) => b.addEventListener('click', () => { 정리개월 = +b.dataset.m; 정리창그리기(); }));
  판.querySelectorAll('.clean-row input').forEach((cb) => cb.addEventListener('change', () => {
    if (cb.checked) 고른.add(cb.dataset.id); else 고른.delete(cb.dataset.id);
    합계글();
  }));
  const go = $('#cleanGo');
  if (go) go.addEventListener('click', async () => {
    const 고름 = 후보.filter((x) => 고른.has(String(x.id)));
    if (!고름.length) return;
    const 장수 = 고름.reduce((s, x) => s + x.장수, 0);
    if (!confirm(고름.length + '곳의 사진 ' + 장수 + '장을 지울까요?\n견적은 남습니다. 폰과 서버 백업에서 모두 지워집니다.')) return;
    go.disabled = true; go.textContent = '지우는 중…';
    for (const x of 고름) await PDB.현장삭제(x.현장ID);
    사진올리기();
    toast('사진 ' + 장수 + '장을 지웠습니다');
    openBox();
  });
  // 서버 사용량 — 꺼내 보는 것이라 백업키가 있을 때만
  const 키 = 업체키();
  if (키) {
    fetch(CONFIG.boxPhotoUsageUrl + '?key=' + encodeURIComponent(키)).then((r) => r.ok ? r.json() : null).then((u) => {
      const el = $('#cleanUsage');
      if (!u || !el) return;
      el.textContent = '서버에 사진 ' + u.장수 + '장 · ' + MB(u.바이트) + ' 저장 중' +
        (u.비울장수 ? ' (지운 ' + u.비울장수 + '장 · ' + MB(u.비울바이트) + '는 30일 안에 비워집니다)' : '');
    }).catch(() => { /* 사용량은 못 받아도 정리는 된다 */ });
  }
}
$('#cleanBtn').addEventListener('click', () => {
  if (!$('#cleanPanel').hidden) { $('#cleanPanel').hidden = true; return; }
  정리창그리기();
});

$('#boxBtn').addEventListener('click', openBox);
$('#boxClose').addEventListener('click', closeBox);
$('#boxBack').addEventListener('click', closeBox);

/* ---------- 현장으로 보내기 ----------
   저장함 견적의 품목을 필름현장관리자의 (이미 개설된) 현장에 체크해 준다.
   관리자 앱 품목 표에서 하나씩 누르던 것과 같은 요청(toggle_item_create)을 보낸다.
   체크를 추가만 하고 해제는 절대 하지 않는다. 짝짓기 규칙은 quote_to_site.js. */
let 보낼견적 = null;     // 저장함 항목
let 고른현장 = null;     // { id, 현장명 }
let 보내는중 = false;

function 현장시트열기() { $('#siteBack').hidden = false; $('#siteSheet').hidden = false; }
function 현장시트닫기() {
  if (보내는중) { toast('보내는 중입니다. 끝날 때까지 기다려 주세요.'); return; }
  $('#siteBack').hidden = true; $('#siteSheet').hidden = true;
}

function 현장오류(말, 다시) {
  $('#siteGo').hidden = true;
  $('#siteBody').innerHTML = '<p class="hint">' + esc(말) + '</p>' +
    '<button type="button" class="site-retry">다시 시도</button>';
  $('#siteBody .site-retry').addEventListener('click', 다시);
}

/* 현장 목록은 불러오지 않는다 - 현장이 쌓이면 목록 조회가 오래 걸린다.
   처음 보내는 견적은 새 현장을 만들고, 이미 이 견적으로 만든(보낸) 현장이 있으면
   그 현장으로 바로 간다 (나중에 찍은 사진·빠진 품목을 같은 현장에 더 보낼 수 있게).
   현장관리자에 같은 현장이 이미 있었다면 사장님이 현장관리자에서 정리한다. */
async function 현장보내기열기(항목) {
  보낼견적 = 항목;
  고른현장 = null;
  closeBox();
  현장시트열기();
  const 기록 = 저장함읽기().find((x) => x.id === 항목.id);
  if (기록 && 기록.보낸기록 && 기록.보낸기록.현장ID) {
    고른현장 = { id: 기록.보낸기록.현장ID, 현장명: 기록.보낸기록.현장명 };
    미리보기그리기();
    return;
  }
  /* 견적이 일정 앱 현장에 묶여 있고 그 현장이 이미 현장업무와 연결돼 있으면, 새 현장을 만들지 않고
     그 현장업무로 바로 보낸다. 일정 앱에서 방금 연결했을 수 있어서, 캐시가 오래됐으면 먼저 한 번 새로 받는다
     (통신이 안 되면 저장해 둔 목록으로 계속한다). */
  const 연결 = 항목.상태 && 항목.상태.현장연결;
  if (연결) {
    if (업체키() && Date.now() - (업체캐시().받은시각 || 0) > 업체조용히_MS) {
      $('#siteBody').innerHTML = '<p class="hint">일정 앱 연결 정보를 확인하는 중…</p>';
      try { await 업체받기(업체키()); } catch (e) { /* 저장해 둔 목록 그대로 */ }
    }
    const 현장업무 = QuoteToSite.연결된현장업무(연결, 업체캐시().현장);
    if (현장업무 && 보낼견적 === 항목) {
      고른현장 = { id: 현장업무.id, 현장명: 현장업무.이름 };
      보낸현장적기();
      미리보기그리기('일정 앱에 연결된 현장업무로 보냅니다.');
      return;
    }
  }
  if (보낼견적 === 항목) 새현장폼그리기();
}

function 새현장폼그리기() {
  고른현장 = null;
  $('#siteTitle').textContent = '‘' + 보낼견적.이름 + '’ 새 현장 만들기';
  $('#siteHint').textContent = '현장관리자에 새 현장을 만들고, 이 견적의 품목과 사진을 보냅니다. 주소·기사·공지는 현장관리자에서 채우세요.';
  $('#siteGo').hidden = true;
  $('#siteBody').innerHTML =
    '<div class="site-newform">' +
    '<label for="siteNewName">현장명</label><input id="siteNewName" type="text">' +
    '<label for="siteNewDate">시공일자 (모르면 비워두세요)</label><input id="siteNewDate" type="date">' +
    '<div class="row"><button type="button" class="cancel">취소</button>' +
    '<button type="button" class="go">현장 만들기</button></div></div>';
  $('#siteNewName').value = 보낼견적.이름 || '';
  $('#siteBody .site-newform .cancel').addEventListener('click', 현장시트닫기);
  $('#siteBody .site-newform .go').addEventListener('click', 새현장만들기);
}

// 이 견적이 어느 현장으로 갔는지 적는다. 품목을 아직 안 보냈어도 현장을 만든 순간 적어야
// 다시 눌렀을 때 현장이 또 생기지 않는다.
function 보낸현장적기(extra) {
  const 목록 = 저장함읽기();
  const k = 목록.findIndex((x) => x.id === 보낼견적.id);
  if (k < 0) return;
  const 전 = 목록[k].보낸기록 || {};
  목록[k].보낸기록 = Object.assign({ 건수: 0, 사진: 0 }, 전.현장ID === 고른현장.id ? 전 : {},
    { 현장ID: 고른현장.id, 현장명: 고른현장.현장명, 일시: new Date().toISOString() }, extra || {});
  저장함쓰기(목록);
}

async function 새현장만들기() {
  const 이름 = ($('#siteNewName').value || '').trim();
  const 날짜 = $('#siteNewDate').value || '';
  if (!이름) { alert('현장명을 적어주세요.'); return; }
  const go = $('#siteBody .site-newform .go');
  go.disabled = true; go.textContent = '만드는 중…';
  try {
    // 현장관리자 '새 현장 개설' 과 같은 요청
    const res = await fetch(CONFIG.siteSaveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'create_project', projectName: 이름, projectDate: 날짜, address: '', notice: '', workersText: '' }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    let d = await res.json().catch(() => null);
    if (Array.isArray(d)) d = d[0];
    let id = d && (d.id || (d.fields && d.fields.id));
    // 응답에 id 가 없으면 목록을 다시 받아 방금 만든 이름으로 찾는다
    if (!id) {
      const r2 = await fetch(CONFIG.siteListUrl + '?_t=' + Date.now(), { cache: 'no-store' });
      let l = await r2.json();
      if (Array.isArray(l)) l = l[0] || {};
      const 같은 = (l.projects || []).filter((p) => ((p.fields || p).현장명 || '') === 이름)
        .sort((a, b) => String((b.fields || b).createdTime || '').localeCompare(String((a.fields || a).createdTime || '')));
      id = 같은.length ? 같은[0].id : '';
    }
    if (!id) throw new Error('새 현장 id 를 못 찾음');
    toast('현장을 만들었습니다');
    고른현장 = { id: id, 현장명: 이름 };
    보낸현장적기();
    미리보기그리기('‘' + 이름 + '’ 현장을 만들었습니다. 체크될 품목을 확인하고 보내세요.');
  } catch (e) {
    console.warn('새 현장 만들기 실패', e);
    alert('현장을 만들지 못했습니다. 현장관리자에서 이미 생겼는지 확인한 뒤 다시 시도해 주세요.');
    새현장폼그리기();
  }
}

async function 미리보기그리기(결과말) {
  $('#siteTitle').textContent = '‘' + 보낼견적.이름 + '’ → ' + 고른현장.현장명;
  $('#siteHint').textContent = 결과말 || '체크될 품목을 확인하고 보내세요. 빼고 싶은 품목은 체크를 끄세요.';
  $('#siteGo').hidden = true;
  $('#siteBody').innerHTML = '<p class="hint">현장 품목을 확인하는 중…</p>';
  let 상세;
  try {
    const res = await fetch(CONFIG.siteDetailUrl + '?code=' + encodeURIComponent(고른현장.id) + '&_t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    상세 = await res.json();
    if (Array.isArray(상세)) 상세 = 상세[0] || {};
  } catch (e) {
    console.warn('현장 상세 실패', e);
    현장오류('현장 정보를 불러오지 못했습니다.', () => 미리보기그리기());
    return;
  }

  const 현장품목명 = (상세.masterItems || []).map((m) => m.품목명).filter(Boolean);
  const 이미 = new Set(상세.activeItems || []);
  const 상태 = 보낼견적.상태 || {};
  const r = QuoteToSite.짝짓기(QuoteToSite.견적품목들(상태), QuoteZones.보낼방수(상태), 현장품목명);
  const 새것 = r.짝.filter((x) => !이미.has(x.현장품목));
  const 있던것 = r.짝.filter((x) => 이미.has(x.현장품목));

  // 견적 구역별로 묶어 보여준다. 사장님이 견적을 낼 때 본 순서가 그게 익숙하다.
  const 묶기 = (arr) => {
    const m = new Map();
    arr.forEach((x) => { if (!m.has(x.구역)) m.set(x.구역, []); m.get(x.구역).push(x); });
    return m;
  };
  // 이 견적으로 이미 만든 현장이 잘못됐을 때만 쓰는 탈출구. 현장이 하나 더 생긴다.
  // 일정 앱 현장에 묶인 견적인데 그 현장이 아직 현장업무와 안 이어졌으면, 이 현장업무를 거기에 이어 붙이는 링크
  const 연결링크 = QuoteToSite.일정앱연결링크(보낼견적.상태 && 보낼견적.상태.현장연결, 고른현장.id, 업체캐시().현장);
  let html = (연결링크
    ? '<a class="site-link" href="' + esc(연결링크) + '">🔗 일정 앱에서 연결 완료</a>' +
      '<p class="hint">누르면 일정 앱이 열리며, 이 현장업무가 일정 앱의 현장에 이어집니다. 이어 두면 다음부터 새 현장이 또 생기지 않습니다.</p>'
    : '') +
    '<button type="button" class="site-back">➕ 다른 새 현장으로 따로 만들기</button>';
  if (새것.length) {
    묶기(새것).forEach((arr, 구역) => {
      html += '<div class="site-group">' + esc(구역) + '</div>';
      arr.forEach((x) => {
        html += '<label class="site-item"><input type="checkbox" checked data-name="' + esc(x.현장품목) + '">' +
          esc(x.현장품목) + '<small>견적: ' + esc(x.견적품목) + '</small></label>';
      });
    });
  } else {
    html += '<p class="hint">새로 체크할 품목이 없습니다.</p>';
  }
  if (있던것.length) {
    html += '<div class="site-group">이미 체크돼 있음 (건너뜀)</div>';
    있던것.forEach((x) => {
      html += '<div class="site-item done">☑️ ' + esc(x.현장품목) + '</div>';
    });
  }
  if (r.짝없음.length) {
    html += '<div class="site-miss">⚠️ 현장관리자에 짝이 없는 품목입니다. 필요하면 현장관리자에서 직접 골라주세요.<br>' +
      r.짝없음.map((x) => esc(x.구역 + ' ' + x.견적품목)).join(', ') + '</div>';
  }

  // 사진: 이 폰에 있는 이 견적의 사진 중 견적에 넣은 품목에 붙은 것만,
  // 그리고 이 현장에 아직 안 보낸 것만. 품목과 함께 원본사진으로 간다.
  // 사진은 찍은 폰에만 있다 - 다른 폰에서 열면 0장으로 나온다.
  안보낸사진 = [];
  let 보낸장수 = 0, 뺀장수 = 0;
  if (사진가능 && 보낼견적.현장ID) {
    let 전부 = [];
    try { 전부 = await PDB.현장사진(보낼견적.현장ID); } catch (e) { 전부 = []; }
    const 견적것 = QuoteToSite.견적사진만(전부, 상태);
    뺀장수 = 전부.length - 견적것.length;
    const 보낸 = new Set(보낸사진ID들(보낼견적.id, 고른현장.id));
    안보낸사진 = 견적것.filter((p) => !보낸.has(p.id));
    보낸장수 = 견적것.length - 안보낸사진.length;
  }
  if (안보낸사진.length) {
    html += '<div class="site-item">📸 견적 품목 사진 ' + 안보낸사진.length + '장 함께 보냄 (원본사진)</div>';
  }
  if (보낸장수) {
    html += '<div class="site-item done">📸 사진 ' + 보낸장수 + '장은 이미 보냄 (건너뜀)</div>';
  }
  if (뺀장수) {
    html += '<div class="site-item done">📷 견적에 안 넣은 품목·구역 사진 ' + 뺀장수 + '장은 안 보냄</div>';
  }

  $('#siteBody').innerHTML = html;
  $('#siteBody .site-back').addEventListener('click', 새현장폼그리기);

  const 버튼갱신 = () => {
    const n = $('#siteBody').querySelectorAll('.site-item input[data-name]:checked').length;
    const 사진 = 안보낸사진.length;
    $('#siteGo').hidden = !새것.length && !안보낸사진.length;
    $('#siteGo').disabled = !n && !사진;
    $('#siteGo').textContent = [n ? '품목 ' + n + '개' : '', 사진 ? '사진 ' + 사진 + '장' : ''].filter(Boolean).join(' + ') + ' 보내기';
    if (!n && !사진) $('#siteGo').textContent = '보낼 것이 없습니다';
  };
  $('#siteBody').querySelectorAll('.site-item input').forEach((c) => c.addEventListener('change', 버튼갱신));
  버튼갱신();
}

let 안보낸사진 = [];   // 미리보기에서 계산한, 이 현장에 아직 안 보낸 사진들

// 저장함 항목.보낸사진 = { 현장관리자현장ID: [사진id, ...] }
function 보낸사진ID들(항목id, 현장id) {
  const x = 저장함읽기().find((v) => v.id === 항목id);
  return (x && x.보낸사진 && x.보낸사진[현장id]) || [];
}

// 한 장 보낼 때마다 바로 적는다. 중간에 끊겨도 보낸 사진을 다시 보내지 않게.
function 보낸사진적기(항목id, 현장id, 사진id) {
  const 목록 = 저장함읽기();
  const x = 목록.find((v) => v.id === 항목id);
  if (!x) return;
  x.보낸사진 = x.보낸사진 || {};
  const arr = x.보낸사진[현장id] || [];
  if (arr.indexOf(사진id) < 0) arr.push(사진id);
  x.보낸사진[현장id] = arr;
  저장함쓰기(목록);
}

// 현장관리자 📸 원본 버튼과 같은 곳(raw-photo-upload)으로 올린다.
async function 원본사진올리기(사진) {
  const fd = new FormData();
  fd.append('projectCode', 고른현장.id);
  fd.append('구역', QuoteToSite.사진구역(사진.구역));
  fd.append('image', 사진.blob, 'quote_' + 사진.id + '.jpg');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(CONFIG.rawPhotoUrl, { method: 'POST', body: fd, signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
  } finally {
    clearTimeout(t);
  }
}

async function 현장으로보내기() {
  if (보내는중 || !고른현장) return;
  const 이름들 = [...$('#siteBody').querySelectorAll('.site-item input[data-name]:checked')].map((c) => c.dataset.name);
  const 사진들 = 안보낸사진.slice();
  if (!이름들.length && !사진들.length) return;
  보내는중 = true;
  const 버튼 = $('#siteGo');
  버튼.disabled = true;
  let 성공 = 0, 실패 = 0, 사진성공 = 0, 사진실패 = 0;
  for (let i = 0; i < 이름들.length; i++) {
    버튼.textContent = '품목 보내는 중… ' + (i + 1) + '/' + 이름들.length;
    try {
      const res = await fetch(CONFIG.siteSaveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'toggle_item_create', projectCode: 고른현장.id, itemName: 이름들[i] }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      성공 += 1;
    } catch (e) {
      실패 += 1;
      console.warn('품목 체크 실패', 이름들[i], e);
    }
  }
  for (let i = 0; i < 사진들.length; i++) {
    버튼.textContent = '사진 보내는 중… ' + (i + 1) + '/' + 사진들.length;
    try {
      await 원본사진올리기(사진들[i]);
      보낸사진적기(보낼견적.id, 고른현장.id, 사진들[i].id);
      사진성공 += 1;
    } catch (e) {
      사진실패 += 1;
      console.warn('사진 보내기 실패', 사진들[i].id, e);
    }
  }
  보내는중 = false;

  if (성공 || 사진성공) 보낸현장적기({ 건수: 성공, 사진: 사진성공 });
  const 조각 = [];
  if (이름들.length) 조각.push('품목 ' + 성공 + '개 체크' + (실패 ? ' · ' + 실패 + '개 실패' : ''));
  if (사진들.length) 조각.push('사진 ' + 사진성공 + '장 보냄' + (사진실패 ? ' · ' + 사진실패 + '장 실패' : ''));
  const 말 = 조각.join(', ') + '. ' + ((실패 || 사진실패)
    ? '다시 보내면 실패한 것만 보냅니다.'
    : '현장관리자에서 확인해 보세요.');
  toast((실패 || 사진실패) ? '일부 실패했습니다' : '현장에 보냈습니다');
  미리보기그리기(말);     // 다시 조회해서 방금 보낸 것은 '이미 체크됨·이미 보냄' 으로 보인다
}

$('#siteGo').addEventListener('click', 현장으로보내기);
$('#siteClose').addEventListener('click', 현장시트닫기);
$('#siteX').addEventListener('click', 현장시트닫기);
$('#boxX').addEventListener('click', closeBox);
$('#siteBack').addEventListener('click', 현장시트닫기);

/* ---------- 업체(거래처) ----------
   업체마다 견적시 주의사항이 다르다 (예: 문틀 안쪽면은 안 한다, 몰딩은 따로 받는다).
   그걸 모르고 견적을 내면 나중에 금액을 다시 맞춰야 하므로, 품목을 체크하기 전에
   머리줄 바로 밑에 띄워준다.

   업체 정보는 '거래처별 현장관리' 앱에 이미 적어둔 것을 그대로 쓴다. 두 앱은
   인터넷 주소가 서로 달라 폰 안의 데이터를 직접 못 읽으므로, 현장관리 앱이
   Airtable 로 해 두는 백업을 같은 백업키로 읽어온다.

   목록은 폰에도 저장해 둔다. 저장해 둔 것으로 먼저 보여주고 뒤에서 최신을 받아
   갱신한다(마스터 단가와 같은 방식) - 통신이 안 되는 현장에서도 고르던 업체는
   고를 수 있어야 하고, 현장관리 앱에서 방금 고친 주의사항은 바로 따라와야 한다. */

function 업체키() { return load(VENDOR_KEY_LS) || ''; }

function 업체캐시() {
  const v = load(VENDOR_CACHE_LS);
  if (!v || !Array.isArray(v.목록)) return { 받은시각: 0, 목록: [], 현장: [] };
  if (!Array.isArray(v.현장)) v.현장 = [];   // 현장을 담기 전에 저장된 캐시
  return v;
}

/* 백업 응답(거래처·현장·사진·설정)에서 견적에 필요한 것만 추린다.
   이름이 없는 거래처는 목록에서 고를 수가 없으니 뺀다. */
function 업체추리기(clients) {
  return (clients || [])
    .filter((c) => c && c.id && String(c.name || '').trim())
    .map((c) => ({
      id: c.id,
      이름: String(c.name).trim(),
      주의사항: String(c.quoteNote || '').trim(),
      필름단가: String(c.filmPrice || '').trim(),
      인건비단가: String(c.laborPrice || '').trim(),
      순서: Number(c.order) || 0,
    }))
    .sort((a, b) => a.순서 - b.순서 || a.이름.localeCompare(b.이름, 'ko'));
}

/* 같은 응답에 현장(sites)도 들어 있다. 여기서 추려두면 견적을 그 현장에 묶을 수 있다.
   시공날짜는 현장을 고를 때 어느 건인지 가리는 데 쓴다(같은 이름이 여러 번 나온다). */
function 현장추리기(sites) {
  return (sites || [])
    .filter((s) => s && s.id && s.clientId)
    .map((s) => {
      // 현장관리 앱의 제목 줄과 같은 규칙: 이름에 이미 든 동·호수는 또 안 붙인다
      const 뭉침 = (v) => String(v || '').replace(/\s+/g, '');
      const 이름 = String(s.name || '').trim();
      const 조각 = [이름];
      [s.unit, s.size].forEach((v) => {
        const t = String(v || '').trim();
        if (t && 뭉침(이름).indexOf(뭉침(t)) === -1) 조각.push(t);
      });
      const 날들 = (Array.isArray(s.days) ? s.days : [])
        .map((d) => String((d && d.date) || '')).filter(Boolean);
      return {
        id: s.id,
        업체ID: s.clientId,
        이름: 조각.filter(Boolean).join(' ') || '(이름없음)',
        주소: String(s.address || '').trim(),
        시공일: 날들.length ? 날들 : (s.date ? [String(s.date)] : []),
        만든때: Number(s.createdAt) || 0,
        // 일정 앱이 이 현장에 이어 붙인 현장업무(현장관리자) id. 비어 있으면 아직 연결 전
        adminId: String(s.adminId || '').trim(),
      };
    })
    .filter((s) => s.이름 !== '(이름없음)' || s.주소)
    // 시공일이 늦은 것부터. 최근에 잡은 현장을 먼저 고르는 일이 많다
    .sort((a, b) => String(b.시공일[0] || '').localeCompare(String(a.시공일[0] || '')) || b.만든때 - a.만든때);
}

async function 업체받기(키) {
  const res = await fetch(CONFIG.vendorUrl + '?key=' + encodeURIComponent(키));
  if (res.status === 401) throw new Error('키틀림');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  const 목록 = 업체추리기(j && j.clients);
  save(VENDOR_CACHE_LS, { 받은시각: Date.now(), 목록: 목록, 현장: 현장추리기(j && j.sites) });
  save(VENDOR_KEY_LS, 키);          // 한 번 통한 키만 저장한다
  업체정보맞추기();
  return 목록;
}

// 그 업체의 현장 목록
function 업체현장들(업체ID) {
  const c = 업체캐시();
  return (Array.isArray(c.현장) ? c.현장 : []).filter((s) => s.업체ID === 업체ID);
}

/* 이 견적에 적어둔 업체 정보를 방금 받은 목록 기준으로 맞춘다.
   현장관리 앱에서 주의사항을 고쳤으면 여기서 따라 바뀐다.
   목록에서 사라진 업체(삭제된 거래처)면 적혀 있던 내용을 그대로 둔다 -
   이미 낸 견적의 근거가 말없이 사라지면 안 된다. */
function 업체정보맞추기() {
  if (!state.업체 || !state.업체.id) return;
  const 찾음 = 업체캐시().목록.find((c) => c.id === state.업체.id);
  if (!찾음) return;
  state.업체 = 찾음;
  save(STORAGE_KEY, state);
  업체줄그리기();
}

function 업체줄그리기() {
  현장명채우기();
  const v = state.업체;
  const btn = $('#vendorBtn');
  const 현 = state.현장연결;
  // 현장까지 묶었으면 버튼에 현장명을 띄운다. 업체명만 보이면 어느 현장 건지 모른다
  btn.textContent = 현 && 현.이름 ? '🏢 ' + (v && v.이름 ? v.이름 + ' · ' : '') + 현.이름
    : ((v && v.이름) ? '🏢 ' + v.이름 : '🏢 업체 선택');
  btn.classList.toggle('on', !!(v && v.이름));
  간단히('머리');

  const 칸 = $('#vendorNote');
  const 단가 = v ? [
    v.필름단가 ? '필름단가 · ' + v.필름단가 : '',
    v.인건비단가 ? '인건비단가 · ' + v.인건비단가 : '',
  ].filter(Boolean) : [];

  // 적어둔 게 아무것도 없는 업체면 빈 칸을 띄우지 않는다
  if (!v || (!v.주의사항 && !단가.length)) { 칸.hidden = true; return; }
  칸.hidden = false;
  $('#vnHead').textContent = '⚠️ ' + v.이름 + (v.주의사항 ? ' · 견적시 주의사항' : ' · 업체 단가');
  $('#vnText').textContent = v.주의사항;
  $('#vnText').hidden = !v.주의사항;
  $('#vnPrice').hidden = !단가.length;
  $('#vnPriceBody').textContent = 단가.join('\n');
}

function 업체알림(말, 나쁨) {
  const el = $('#vendorStatus');
  el.textContent = 말 || '';
  el.hidden = !말;
  el.className = 나쁨 ? 'hint err' : 'hint';
}

function 업체키칸(보이기) {
  $('#vendorKeyWrap').hidden = !보이기;
  if (보이기) $('#vendorKey').value = 업체키();
}

function 업체목록그리기() {
  const 목록 = 업체캐시().목록;
  const 지금 = (state.업체 && state.업체.id) || '';
  $('#vendorList').innerHTML = 목록.map((c) =>
    '<button type="button" class="vendor-row' + (c.id === 지금 ? ' on' : '') + '" data-id="' + esc(c.id) + '">' +
      '<b>' + esc(c.이름) + '</b>' +
      (c.주의사항 ? '<span>' + esc(c.주의사항.split('\n')[0]) + '</span>' : '') +
    '</button>').join('');
}

/* ---------- 현장 고르기 ----------
   업체를 고른 다음 그 업체의 현장을 고른다. 현장관리 앱에 이미 적어둔 현장이라
   이름을 다시 칠 일이 없다 - 두 앱에 따로 치면 한 글자씩 갈려서 나중에 못 묶는다. */
let 현장고를업체 = null;

function 시공일표시(날들) {
  const ds = (날들 || []).map((d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
    return m ? parseInt(m[2], 10) + '/' + parseInt(m[3], 10) : '';
  }).filter(Boolean);
  if (!ds.length) return '시공날짜 없음';
  return ds.join(', ') + (ds.length > 1 ? ' (' + ds.length + '일)' : '');
}

function 현장단계열기(업체) {
  현장고를업체 = 업체;
  const 현장들 = 업체현장들(업체.id);
  $('#vendorList').hidden = true;
  $('#vendorNone').hidden = true;
  $('#vendorReload').hidden = true;
  $('#vendorKeyEdit').hidden = true;
  $('#siteStep').hidden = false;
  $('#siteHead').textContent = 현장들.length
    ? '‘' + 업체.이름 + '’ 의 현장입니다. 견적을 낼 현장을 고르세요.'
    : '‘' + 업체.이름 + '’ 에 등록된 현장이 없습니다. 현장관리 앱에서 현장을 먼저 넣거나, 아래에서 업체만 잡고 진행하세요.';
  const 지금 = (state.현장연결 && state.현장연결.id) || '';
  $('#siteList').innerHTML = 현장들.map((s) =>
    '<button type="button" class="vendor-row' + (s.id === 지금 ? ' on' : '') + '" data-id="' + esc(s.id) + '">' +
      '<b>' + esc(s.이름) + '</b>' +
      '<span>' + esc(시공일표시(s.시공일)) + (s.주소 ? ' · ' + esc(s.주소) : '') + '</span>' +
    '</button>').join('');
}

function 현장단계닫기() {
  현장고를업체 = null;
  $('#siteStep').hidden = true;
  $('#vendorList').hidden = false;
  $('#vendorNone').hidden = false;
  $('#vendorReload').hidden = false;
  $('#vendorKeyEdit').hidden = false;
}

// 현장을 묶으면 현장명 칸도 그 이름으로 맞춘다. 두 앱이 같은 이름을 쓰게 하는 게 요점이다
function 현장묶기(s) {
  state.현장연결 = s ? { id: s.id, 이름: s.이름, 시공일: s.시공일 } : null;
  if (s) {
    state.현장명 = s.이름;
    $('#siteName').value = s.이름;
  }
  save(STORAGE_KEY, state);
  업체줄그리기();
}

$('#siteList').addEventListener('click', (e) => {
  const 줄 = e.target.closest('.vendor-row');
  if (!줄 || !현장고를업체) return;
  const 찾음 = 업체현장들(현장고를업체.id).find((s) => s.id === 줄.dataset.id);
  if (!찾음) return;
  현장묶기(찾음);
  현장단계닫기();
  closeVendor();
  toast('‘' + 찾음.이름 + '’ 현장에 묶었습니다');
});

$('#siteNone').addEventListener('click', () => {
  현장묶기(null);
  현장단계닫기();
  closeVendor();
});

$('#siteBack').addEventListener('click', 현장단계닫기);

async function 업체목록받기(키) {
  업체알림('업체 목록을 받는 중…');
  try {
    const 목록 = await 업체받기(키);
    업체키칸(false);
    업체목록그리기();
    const 때 = new Date();
    const 시각 = String(때.getHours()).padStart(2, '0') + ':' + String(때.getMinutes()).padStart(2, '0');
    업체알림(목록.length
      ? '업체 ' + 목록.length + '곳 · ' + 시각 + ' 기준'
      : '현장관리 앱에 등록된 거래처가 없습니다. 현장관리 앱에서 먼저 거래처를 넣어주세요.');
  } catch (e) {
    const 캐시 = 업체캐시();
    if (e && e.message === '키틀림') {
      업체키칸(true);
      업체알림('백업키가 맞지 않습니다. 현장관리 앱 ⚙ 설정의 백업키와 같은지 확인해 주세요.', true);
    } else if (캐시.목록.length) {
      // 지하 주차장·엘리베이터 안에서도 고르던 업체는 고를 수 있어야 한다
      업체알림('지금은 연결이 안 돼 저장해 둔 목록으로 보여줍니다.', true);
    } else {
      업체키칸(true);
      업체알림('업체 목록을 받지 못했습니다. 인터넷 상태를 보고 다시 눌러주세요.', true);
    }
  }
}

function openVendor() {
  $('#vendorBack').hidden = false;
  $('#vendorSheet').hidden = false;
  현장단계닫기();     // 늘 업체 목록부터 보여준다
  업체목록그리기();
  const 키 = 업체키();
  if (!키) {
    업체키칸(true);
    업체알림('현장관리 앱 ⚙ 설정에 적어둔 백업키를 한 번만 넣어주세요. 그 뒤로는 자동으로 가져옵니다.');
    return;
  }
  업체키칸(false);
  // 저장해 둔 목록을 먼저 보여주고(위에서 이미 그렸다) 뒤에서 최신을 받는다.
  // 현장관리 앱에서 주의사항을 고치고 바로 넘어와도 옛날 문구가 뜨지 않게 한다.
  업체목록받기(키);
}

/* 앱을 열 때 한 번, 화면에 아무 표시 없이 업체 정보를 최신으로 맞춘다.
   견적을 쓰는 중에 머리줄 밑 주의사항이 옛날 문구로 남아 있으면 안 된다.
   안 되면 저장해 둔 것을 그대로 쓴다 - 조용히 실패해야 한다. */
function 업체조용히맞추기() {
  const 키 = 업체키();
  if (!키) return;
  if (Date.now() - (업체캐시().받은시각 || 0) < 업체조용히_MS) return;
  업체받기(키).catch(() => { /* 통신이 안 되면 저장해 둔 목록 그대로 */ });
}

function closeVendor() {
  $('#vendorSheet').hidden = true;
  $('#vendorBack').hidden = true;
}

$('#vendorBtn').addEventListener('click', openVendor);
$('#vendorClose').addEventListener('click', closeVendor);
$('#vendorBack').addEventListener('click', closeVendor);

$('#vendorList').addEventListener('click', (e) => {
  const 줄 = e.target.closest('.vendor-row');
  if (!줄) return;
  const 찾음 = 업체캐시().목록.find((c) => c.id === 줄.dataset.id);
  if (!찾음) return;
  // 업체가 바뀌면 앞 업체의 현장에 묶여 있던 것은 푼다
  if (!state.업체 || state.업체.id !== 찾음.id) state.현장연결 = null;
  state.업체 = 찾음;
  save(STORAGE_KEY, state);
  업체줄그리기();
  현장단계열기(찾음);   // 업체만 고르고 끝나는 일은 거의 없다. 바로 현장까지 고른다
});

$('#vendorNone').addEventListener('click', () => {
  state.업체 = null;
  state.현장연결 = null;
  save(STORAGE_KEY, state);
  업체줄그리기();
  closeVendor();
});

$('#vendorReload').addEventListener('click', () => {
  const 키 = 업체키() || $('#vendorKey').value.trim();
  if (!키) { 업체키칸(true); 업체알림('백업키를 먼저 넣어주세요.', true); return; }
  업체목록받기(키);
});

$('#vendorKeyEdit').addEventListener('click', () => {
  업체키칸(true);
  $('#vendorKey').focus();
});

$('#vendorKeySave').addEventListener('click', () => {
  const 키 = $('#vendorKey').value.trim();
  if (!키) { 업체알림('백업키를 넣어주세요.', true); return; }
  업체목록받기(키);
});

/* ---------- 현장 사진 ----------
   사진은 폰 브라우저(IndexedDB)에만 있다. 서버로 안 나간다.
   구역 안에서 찍고 품목을 태그하면 그 자리에서 견적이 만들어진다. */
function 사진못씀(e) {
  사진가능 = false;
  document.querySelectorAll('.z-cam, .photo-btn').forEach((b) => { b.hidden = true; });
  console.warn('사진 기능을 쓸 수 없습니다:', e);
}

async function 구역장수갱신() {
  if (!사진가능) return;
  // 구역 장수와 '네모 그려둔 품목' 을 한 번에 만든다. 사진을 두 번 읽으면
  // 사진이 많은 현장에서 화면을 그릴 때마다 눈에 띄게 느려진다.
  let 전체 = [];
  try {
    전체 = await PDB.현장사진(현장ID확보());
  } catch (e) {
    사진못씀(e);
    return;
  }
  장수맵 = {};
  표시된품목 = new Set();
  // 태그한 사진은 네모가 없어도 견적서에 나간다. 그래서 '사진 있음' 은
  // 태그 기준이다. 네모만 남은 예전 데이터도 같이 센다.
  // 품목별 첫 장 썸네일. 다시 그릴 때마다 앞 objectURL 은 풀어준다 (안 풀면 폰 메모리가 쌓인다)
  품목썸네일.forEach((v) => URL.revokeObjectURL(v.url));
  품목썸네일 = new Map();
  QuotePhotos.올릴사진목록(전체).forEach((it) => {
    표시된품목.add(it.체크_ID);
    const 앞 = 품목썸네일.get(it.체크_ID);
    if (앞) 앞.n++;
    else if (it.사진.thumb || it.사진.blob) 품목썸네일.set(it.체크_ID, { url: URL.createObjectURL(it.사진.thumb || it.사진.blob), n: 1 });
  });
  전체.forEach((p) => { 장수맵[p.구역] = (장수맵[p.구역] || 0) + 1; });
  document.querySelectorAll('.zone').forEach((det) => {
    if (!det._cam) return;
    const n = 장수맵[det._zone] || 0;
    det._cam.textContent = n ? '사진 ' + n : '사진';
    det._cam.classList.toggle('has', n > 0);
  });
  document.querySelectorAll('.photo-btn').forEach((b) => 사진버튼칠하기(b, b.dataset.id));
  if (window.QuotePickView) QuotePickView.사진새로(전체);
}

/* ---------- 현장사진 앱에서 들어올 때 ----------
   site_photos.html 에서 사진만 찍어 두고 집에서 구역을 정한 뒤 넘어온다.
   quote_pro.html?photos=<현장ID>. 사진은 같은 IndexedDB 에 그 현장ID·구역으로 이미 들어 있으므로
   옮길 것 없이 이 견적의 현장ID 만 그걸로 바꾸면 구역마다 📷 에 사진이 붙는다.
   주소의 photos 는 바로 지운다 - 새로고침할 때마다 새 견적이 시작되면 안 된다. */
async function 사진진입() {
  const q = new URLSearchParams(location.search);
  const id = q.get('photos');
  if (!id) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }
  const 방문들 = load(사진앱방문KEY) || [];
  const 방문 = 방문들.find((v) => v.현장ID === id);

  if (state.현장ID !== id) {
    let 지금사진 = 0;
    try { 지금사진 = (await PDB.현장사진(state.현장ID)).length; } catch (e) { /* 사진 못 쓰는 브라우저 */ }
    const 하던것 = Object.keys(state.선택 || {}).length || (state.직접품목 || []).length ||
      SiteName.적은이름(state) || state.요청 || 지금사진;
    if (!(await 새견적시작(!하던것))) return;
    state.현장ID = id;
    state.현장명 = (방문 && 방문.이름) || '';
    $('#siteName').value = state.현장명;
    if (방문 && 방문.평형) {
      state.평형 = 방문.평형;
      $('#sizeSelect').value = state.평형;
      buildAll();      // 평형별 품목 줄이 있어야 아래에서 체크할 수 있다
    }
    persist();
  }
  let 사진들 = [];
  try { 사진들 = await PDB.현장사진(id); } catch (e) { 사진못씀(e); return; }
  // 🏢 상가 현장 (2026-12-15 사장님): 현장사진 앱에서 만든 구역 이름(1층 입구, 2층 클린룸 …) 그대로 견적서 구역으로.
  // 사진이 있는 구역을 더한다 (이미 있는 구역·직접 더한 구역은 그대로)
  if (방문 && 방문.유형 === '상가') {
    const 새것 = QuoteScope.방문상가구역(방문, 사진들.map((p) => p.구역), '');
    const 합 = (state.상가구역 || []).slice();
    새것.forEach((z) => { if (합.indexOf(z) < 0) 합.push(z); });
    if (!합.length) 합.push('1층');
    state.상가구역 = 합;
    파생품목붙이기();
    buildAll();
    persist();
  }
  // 현장사진 앱에서 고른 품목을 체크한다. 이미 체크한 건 수량 등을 그대로 둔다.
  // 빼는 일은 하지 않는다 - 견적서에서 직접 체크한 품목까지 빠지면 안 된다.
  let 체크수 = 0;
  사진들.forEach((p) => (p.태그 || []).forEach((tid) => {
    const row = ROWS.get(tid);
    if (!row || state.선택[tid]) return;
    state.선택[tid] = 태그기본선택(row.item);
    syncRow(row);
    체크수++;
  }));
  refresh();
  persist();
  await 구역장수갱신();
  // 사진이 있는 구역을 펼쳐 둔다. 어느 구역에 사진이 있는지 바로 보이게
  구역보기(new Set(Object.keys(장수맵).filter((z) => 장수맵[z])));
  // 구역 미정이거나 현장사진 앱에서 임의로 추가한 구역(마스터에 없음)은 어느 구역에도 안 나온다
  const 안보임 = 사진들.filter((p) => !p.구역 || !MASTER.zones.some((z) => z.구역 === p.구역)).length;
  toast('사진 ' + 사진들.length + '장' + (체크수 ? ' · 품목 ' + 체크수 + '개 체크' : '') + '를 불러왔습니다' +
    (안보임 ? ' · 구역을 안 정한 ' + 안보임 + '장은 안 보입니다' : ''));
  if (방문) {
    방문.견적연결 = new Date().toISOString();
    save(사진앱방문KEY, 방문들);
  }
}

/* ---------- 현장관리 앱의 [이 견적 수정하기] 로 들어올 때 (2026-10-21) ----------
   quote_pro.html?edit=<견적코드 | box:<저장함 id>>&client=<거래처ID>.
   폰 저장함 → 서버 저장함 → 발행된 견적서(가져오기) 순으로 찾아 작성 화면에 불러온다.
   고친 뒤 발행하면 새 견적코드가 나오고, 앞 코드는 이전견적코드로 남는다(발행 쪽).
   주소의 edit 는 바로 지운다 - 새로고침할 때마다 다시 불러오면 고친 게 날아간다. */
async function 수정진입() {
  const q = new URLSearchParams(location.search);
  const 키 = (q.get('edit') || '').trim();
  if (!키) return;
  if (await 상가수정확인) return;   // 상가 견적서면 상가 견적 화면으로 넘어간다
  const 거래처ID = q.get('client') || '';
  try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }

  const 상자 = 키.indexOf('box:') === 0 ? 키.slice(4) : '';
  const 찾기 = () => 저장함읽기().find((x) => 상자 ? String(x.id) === 상자 : x.현장코드 === 키);
  let 항목 = 찾기();
  if (!항목) {
    toast('견적을 찾는 중…');
    try { await 저장함받기(); } catch (e) { /* 아래에서 견적서로 가져온다 */ }
    항목 = 찾기();
  }
  if (!항목 && !상자) 항목 = await 발행견적가져오기(키, null, true);
  if (!항목) { toast('이 견적을 찾지 못했습니다. 저장함을 확인해 주세요.'); return; }

  // 이미 그 견적을 쓰고 있으면 그대로 둔다 - 저장함 것보다 지금 화면이 더 새것일 수 있다
  if (!(state.현장ID && state.현장ID === 항목.현장ID)) {
    const 하던것 = Object.keys(state.선택 || {}).length || (state.직접품목 || []).length || SiteName.적은이름(state) || state.요청;
    if (하던것 && !confirm('‘' + 항목.이름 + '’ 을(를) 고치려고 불러옵니다.\n지금 작성 중인 내용은 사라집니다.\n(저장함에 담아 둔 견적은 남아 있습니다)')) return;
    저장함불러오기(항목);
  }
  if (!state.업체 && 거래처ID) {
    const 찾음 = 업체캐시().목록.find((c) => c.id === 거래처ID);
    if (찾음) { state.업체 = 찾음; persist(); 업체줄그리기(); }
  }
  // 고객이 견적서에서 추가한 품목은 서버에만 있다 - 저장함 것으로 고치면 빠지므로 붙여 둔다 (2026-10-21)
  let 붙인 = 0;
  if (state.현장코드) {
    try {
      const res = await fetch(CONFIG.quoteUrl + '?id=' + encodeURIComponent(state.현장코드));
      const d = res.ok ? await res.json() : null;
      if (d && Array.isArray(d.라인들)) {
        붙인 = QuoteBox.고객추가합치기(state, d.라인들, MASTER.zones.map((z) => z.구역));
        if (!state.가견적코드) state.가견적코드 = (d.견적종류 === '실제견적' && d.비교견적코드) || d.견적코드 || '';
        if (붙인) { buildAll(); refresh(); }
        persist();
      }
    } catch (e) { /* 통신이 안 되면 저장함 것만으로 */ }
  }
  const 사진n = await 수정사진챙기기().catch(() => 0);
  toast('‘' + 항목.이름 + '’ 불러왔습니다' + (붙인 ? ' · 고객이 추가한 품목 ' + 붙인 + '개를 직접 입력으로 넣었습니다' : '') +
    (사진n ? ' · 사진 ' + 사진n + '장' : '') + ' · 고친 뒤 실제견적으로 발행하세요');
}

/* 다른 기기(카톡 읽기 노트북 등)에서 만든 견적을 고치러 오면 사진이 이 폰에 없다 (사장님 2026-10-31).
   1) 서버 저장함 사진 백업 (태그·네모 그대로)  2) 없으면 발행된 견적서에 붙은 사진 (네모는 이미 박혀 있다)
   이 현장에 사진이 한 장이라도 있으면 손대지 않는다 - 폰 쪽이 최신이다. */
async function 수정사진챙기기() {
  if (!사진가능) return 0;
  if ((await PDB.현장사진(현장ID확보())).length) return 0;
  let n = 0;
  try { n = await 사진되살리기(); } catch (e) { n = 0; }
  if (!n && state.현장코드) n = await 견적서사진들여오기(state.현장코드);
  if (n) { await 구역장수갱신(); }
  return n;
}

/* 발행된 견적서의 사진(파일명 = 체크_ID.jpg / 체크_ID__2.jpg)을 그 품목 사진으로 넣는다 */
async function 견적서사진들여오기(코드) {
  let d = null;
  try {
    const res = await fetch(CONFIG.quoteUrl + '?id=' + encodeURIComponent(코드));
    d = res.ok ? await res.json() : null;
  } catch (e) { d = null; }
  const 사진들 = (d && d.사진들) || [];
  let n = 0;
  for (const 사진 of 사진들) {
    const id = String(사진.파일명 || '').replace(/(__\d+)?\.jpg$/i, '');
    if (!사진.url || !id) continue;
    if (id.indexOf('__도면') === 0) continue;   // 번호를 구운 도면 그림 — 품목 사진이 아니다
    const 구역 = (MASTER.zones.find((z) => z.items.some((it) => it.체크_ID === id)) || {}).구역 ||
      ((state.직접품목 || []).find((c) => c.id === id) || {}).구역 || '전체공통';
    try {
      const blob = await (await fetch(사진.url)).blob();
      await PDB.들여오기(state.현장ID, 구역, blob, { 태그: [id], 출처: '견적서' });
      n++;
    } catch (e) { /* 한 장 실패는 건너뛴다 */ }
  }
  return n;
}

/* 품목 줄에 붙는 '사진' 버튼 */
function 사진버튼만들기(구역, 체크_ID, 품목명) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'photo-btn';
  b.dataset.id = 체크_ID;
  b.addEventListener('click', (e) => {
    // 직접 입력 품목은 줄 전체가 '고치기' 버튼이고, 마스터 품목은 label 안이다.
    // 둘 다 막지 않으면 엉뚱한 화면이 같이 열린다.
    e.preventDefault();
    e.stopPropagation();
    if (!사진가능) { toast('이 브라우저에서는 사진을 쓸 수 없습니다.'); return; }
    사진트레이열기(구역, { 구역: 구역, 체크_ID: 체크_ID, 품목명: 품목명 });
  });
  사진버튼칠하기(b, 체크_ID);
  return b;
}

function 사진버튼칠하기(b, 체크_ID) {
  const 있음 = 표시된품목.has(체크_ID);
  b.classList.toggle('on', 있음);
  // 사진이 있으면 버튼 안에 첫 장을 작게 보여 준다 - '사진 있음' 글만으로는 무슨 사진인지 몰라 열어 봐야 했다 (사장님 2026-10-31)
  const 작은 = 있음 && 품목썸네일.get(체크_ID);
  if (작은) {
    b.textContent = '';
    const img = document.createElement('img');
    img.className = 'pb-thumb';
    img.alt = '';
    img.src = 작은.url;
    b.appendChild(img);
    b.appendChild(document.createTextNode(작은.n > 1 ? '사진 ' + 작은.n : '사진'));
  } else {
    b.textContent = 있음 ? '사진 있음' : '사진';
  }
  // 제목 줄 버튼은 체크 여부로도 감추므로(syncRow) 여기서는 못 쓰는 경우만 감춘다
  if (!사진가능) b.hidden = true;
  else if (b.closest('.item-head')) b.hidden = !!state.선택[체크_ID] || !있음;
  else b.hidden = false;
}

/* 썸네일 objectURL 은 다 쓰면 반드시 풀어준다.
   안 풀면 사진을 열 때마다 메모리가 쌓여서 폰에서 화면이 느려진다. */
function 트레이비우기() {
  트레이사진.forEach((p) => { if (p._url) URL.revokeObjectURL(p._url); });
  트레이사진 = [];
  트레이남은.forEach((p) => { if (p._url) URL.revokeObjectURL(p._url); });
  트레이남은 = [];
}

async function 사진트레이열기(구역, 대상) {
  사진대상 = 대상 || null;
  트레이구역 = 구역;
  $('#trayTitle').textContent = 사진대상 ? 사진대상.품목명 + ' 사진' : 표시구역명(구역) + ' 사진';
  const 안내 = $('#trayAim');
  안내.hidden = !사진대상;
  if (사진대상) {
    // 견적에 안 넣은 품목의 사진은 보관용이다. 발행해도 안 올라간다는 것을 알려준다.
    const 직접 = (state.직접품목 || []).some((c) => c.id === 사진대상.체크_ID);
    const 견적에 = 직접 || !!state.선택[사진대상.체크_ID];
    안내.textContent = 견적에
      ? '사진을 누르면 ‘' + 사진대상.품목명 + '’ 위치를 네모로 표시합니다.'
      : '‘' + 사진대상.품목명 + '’ 은 아직 견적에 없습니다. 사진은 폰에 보관되고, 나중에 체크하면 견적서에 같이 나갑니다.';
  }
  $('#trayBack').hidden = false;
  $('#traySheet').hidden = false;
  await 트레이그리기();
}

async function 트레이그리기() {
  트레이비우기();
  let 목록 = [];
  try {
    목록 = await PDB.구역사진(현장ID확보(), 트레이구역);
  } catch (e) {
    사진못씀(e);
    닫기_트레이();
    return;
  }
  // 품목 줄에서 열었으면 그 품목에 걸어둔 사진만 보여준다.
  // 구역 사진을 통째로 보여주면 싱크대에 올린 사진이 냉장고장에도 나타나서
  // 이게 이 품목 사진인지 저 품목 사진인지 알 수가 없다.
  트레이사진 = 사진대상
    ? 목록.filter((p) => (p.태그 || []).indexOf(사진대상.체크_ID) >= 0)
    : 목록;
  // 상가처럼 현장사진 앱에서 구역에만 넣어 온 사진도 품목 [사진] 에서 바로 고를 수 있게 (2026-12-15 사장님)
  트레이남은 = 사진대상
    ? 목록.filter((p) => (p.태그 || []).indexOf(사진대상.체크_ID) < 0)
    : [];

  const g = $('#trayGrid');
  $('#trayEmpty').textContent = 사진대상
    ? (트레이남은.length
      ? '‘' + 사진대상.품목명 + '’ 에 넣은 사진이 아직 없습니다. 아래 이 구역 사진을 누르면 들어갑니다.'
      : '‘' + 사진대상.품목명 + '’ 에 올린 사진이 없습니다. 아래에서 촬영하거나 앨범에서 가져오세요.')
    : '아직 찍은 사진이 없습니다. 아래 촬영을 누르세요.';
  $('#trayEmpty').hidden = 트레이사진.length > 0;
  g.textContent = '';
  트레이사진.forEach((p, i) => {
    p._url = URL.createObjectURL(p.thumb);
    const d = document.createElement('div');
    // 초록 점: 구역 화면에서는 '태그한 사진', 품목 화면에서는 '네모까지 친 사진'
    const 점 = 사진대상
      ? QuotePhotos.사각목록(p.표시 && p.표시[사진대상.체크_ID]).length > 0
      : (p.태그 || []).length > 0;
    d.className = 'ph' + (점 ? ' tagged' : '');
    d.innerHTML = '<img alt="사진 ' + (i + 1) + '" src="' + p._url + '">' +
      '<button type="button" class="del" aria-label="사진 삭제">✕</button>';
    d.addEventListener('click', () => (사진대상 ? 대상표시열기(p) : 태그화면열기(i)));
    // 삭제는 사진 열기보다 먼저 잡아야 한다. 안 그러면 태그 화면이 같이 열린다.
    d.querySelector('.del').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (사진대상) {
        // 이 품목에서만 뗀다. 다른 품목도 같은 사진을 쓰고 있으면 사진은 남긴다 -
        // 한 품목에서 지웠다고 남의 사진까지 없애면 안 된다.
        const 남은 = (p.태그 || []).filter((id) => id !== 사진대상.체크_ID);
        const 말 = 남은.length
          ? '‘' + 사진대상.품목명 + '’ 에서 이 사진을 뺄까요?\n다른 품목 ' + 남은.length + '개에는 그대로 남습니다.'
          : '‘' + 사진대상.품목명 + '’ 의 이 사진을 지울까요?';
        if (!confirm(말)) return;
        try {
          if (남은.length) {
            await PDB.표시저장(p.id, 사진대상.체크_ID, null);
            await PDB.태그저장(p.id, 남은);
          } else {
            await PDB.삭제(p.id);
          }
        } catch (err) {
          toast('사진을 지우지 못했습니다.');
          console.warn(err);
          return;
        }
      } else {
        const 건 = (p.태그 || []).length;
        const 말 = 건
          ? '이 사진을 지울까요?\n품목 ' + 건 + '개가 태그돼 있습니다.\n(견적 체크는 그대로 남습니다)'
          : '이 사진을 지울까요?';
        if (!confirm(말)) return;
        await PDB.삭제(p.id);
      }
      await 트레이그리기();
      구역장수갱신();
    });
    g.appendChild(d);
  });
  if (트레이남은.length) {
    const h = document.createElement('p');
    h.className = 'tray-more';
    h.textContent = '📷 이 구역 사진 ' + 트레이남은.length + '장 — 누르면 ‘' + 사진대상.품목명 + '’ 에 들어갑니다';
    g.appendChild(h);
    트레이남은.forEach((p, i) => {
      p._url = URL.createObjectURL(p.thumb);
      const d = document.createElement('div');
      d.className = 'ph other';
      d.innerHTML = '<img alt="구역 사진 ' + (i + 1) + '" src="' + p._url + '"><span class="add">＋ 넣기</span>';
      d.addEventListener('click', () => 대상표시열기(p));
      g.appendChild(d);
    });
  }
}

/* 품목 줄의 '사진' 버튼으로 들어온 길.
   고른 사진에 그 품목을 태그해 두고(견적서에 사진을 실을 때 짝을 찾는 열쇠다)
   바로 네모 표시 화면을 연다. */
async function 대상표시열기(p) {
  const 대상 = 사진대상;
  if (!대상) return;
  const 태그 = (p.태그 || []).slice();
  if (태그.indexOf(대상.체크_ID) < 0) {
    태그.push(대상.체크_ID);
    try {
      await PDB.태그저장(p.id, 태그);
    } catch (e) {
      toast('태그를 저장하지 못했습니다.');
      console.warn(e);
      return;
    }
    p.태그 = 태그;
  }
  표시열기(p, 대상.체크_ID, 대상.품목명);
}

function 닫기_트레이() {
  사진대상 = null;
  $('#trayAim').hidden = true;
  트레이비우기();
  $('#trayBack').hidden = true;
  $('#traySheet').hidden = true;
  구역장수갱신();
}

/* 인앱 카메라. 셔터를 눌러도 화면이 유지돼 연달아 찍을 수 있다.
   권한이 없거나 카메라가 없으면 폰 기본 카메라(<input capture>)로 떨어진다. */
let 스트림 = null;
let 이번촬영 = 0;

$('#trayShoot').addEventListener('click', 카메라열기);

async function 카메라열기() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('#trayFile').click();
    return;
  }
  try {
    스트림 = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
  } catch (e) {
    // 권한 거부·카메라 없음. 느리지만 동작은 하는 길로 보낸다.
    toast('카메라를 열 수 없어 폰 카메라로 넘어갑니다.');
    console.warn(e);
    $('#trayFile').click();
    return;
  }
  이번촬영 = 0;
  $('#camCount').textContent = '0장';
  const v = $('#camVideo');
  v.srcObject = 스트림;
  await v.play().catch(() => {});
  $('#camBack').hidden = false;
  $('#camSheet').hidden = false;
}

function 카메라닫기() {
  // 트랙을 안 끄면 카메라 표시등이 계속 켜져 있고 배터리를 먹는다.
  if (스트림) { 스트림.getTracks().forEach((t) => t.stop()); 스트림 = null; }
  $('#camVideo').srcObject = null;
  $('#camBack').hidden = true;
  $('#camSheet').hidden = true;
  트레이그리기();
}

let 오디오 = null;
function 셔터소리() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!오디오) 오디오 = new AC();
    if (오디오.state === 'suspended') 오디오.resume();
    const t = 오디오.currentTime;
    // 짧고 높은 '틱' 두 번. 진짜 셔터음처럼 딱딱 끊기게 만든다.
    [0, 0.055].forEach((지연, i) => {
      const osc = 오디오.createOscillator();
      const g = 오디오.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i ? 1500 : 2200, t + 지연);
      g.gain.setValueAtTime(0.0001, t + 지연);
      g.gain.exponentialRampToValueAtTime(0.25, t + 지연 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 지연 + 0.035);
      osc.connect(g); g.connect(오디오.destination);
      osc.start(t + 지연); osc.stop(t + 지연 + 0.04);
    });
  } catch (e) { /* 소리는 부가 기능이다. 안 나도 촬영은 되어야 한다. */ }
}

$('#camShot').addEventListener('click', async () => {
  const v = $('#camVideo');
  if (!v.videoWidth) return;            // 아직 첫 프레임이 안 왔다
  const cv = document.createElement('canvas');
  cv.width = v.videoWidth;
  cv.height = v.videoHeight;
  cv.getContext('2d').drawImage(v, 0, 0);
  셔터소리();
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
  if (!blob) { toast('사진을 만들지 못했습니다.'); return; }
  const 이유 = await 사진추가(blob);     // 여기서 다시 1600px 로 줄여 저장한다
  if (이유) { toast(이유); return; }     // 안 들어갔는데 장수만 오르면 안 된다
  이번촬영 += 1;
  $('#camCount').textContent = 이번촬영 + '장';
});

$('#camClose').addEventListener('click', 카메라닫기);

$('#trayAlbum').addEventListener('click', () => { $('#trayPick').click(); });

$('#trayPick').addEventListener('change', async (e) => {
  const files = [...(e.target.files || [])];
  e.target.value = '';
  await 사진들넣기(files);
});

/* 사진 트레이가 열려 있을 때 붙여넣기(Ctrl+V)로도 넣는다 (2026-10-29).
   PC 카톡 사진을 '복사' 해서 바로 붙일 수 있게 - 파일로 저장했다가 고르는 단계를 없앤다. */
document.addEventListener('paste', async (e) => {
  if ($('#trayBack').hidden) return;
  const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
  if (!files.length) return;
  e.preventDefault();
  await 사진들넣기(files);
});

async function 사진들넣기(files) {
  if (!files.length) return;
  const 이유들 = [];
  for (const f of files) {
    const 이유 = await 사진추가(f);
    if (이유) 이유들.push(이유);
  }
  await 트레이그리기();
  구역장수갱신();
  if (!이유들.length) { toast(files.length + '장 넣었습니다'); return; }
  // 여러 장이 같은 이유로 막히는 게 보통이다(전부 HEIC 등). 이유를 보여줘야
  // 사장님이 다음에 뭘 다르게 할지 안다 - 장수만 알려주면 또 똑같이 한다.
  const 첫이유 = 이유들[0];
  const 성공 = files.length - 이유들.length;
  toast((성공 ? 성공 + '장 넣음 · ' : '') + 이유들.length + '장 실패 — ' + 첫이유);
}

$('#trayFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';           // 같은 파일을 연속으로 고를 수 있게 비운다
  if (!f) return;
  const 이유 = await 사진추가(f);
  await 트레이그리기();
  구역장수갱신();
  if (이유) toast(이유);
});

/* 왜 못 넣었는지 사장님 말로 바꾼다. '사진을 저장하지 못했습니다' 만 뜨면
   다시 고르면 되는 건지, 폰을 정리해야 하는 건지, 아예 못 쓰는 사진인지
   알 수가 없어서 전화가 온다. */
async function 사진실패이유(err, file) {
  if (err && err.name === 'QuotaExceededError') {
    return '저장공간이 부족합니다. 저장함에서 오래된 현장을 지워주세요.';
  }
  // 갤럭시·아이폰 '고효율' 사진(HEIC)은 이 브라우저가 못 연다.
  // 촬영 버튼은 캔버스에서 JPEG 로 만들므로 이 문제가 안 난다.
  try {
    if (file && await QuotePhotos.HEIC인가(file)) {
      return '고효율(HEIC) 사진이라 열 수 없습니다. ‘촬영’ 으로 찍거나,' +
        ' 갤러리에서 그 사진을 편집·저장해 JPG 로 바꾼 뒤 가져오세요.';
    }
  } catch (e) { /* 판정 실패는 아래 일반 문구로 간다 */ }
  const m = String((err && err.message) || '');
  if (m.indexOf('비어 있') >= 0) {
    return '파일을 읽지 못했습니다. 폰에 안 내려받은 사진(클라우드)일 수 있습니다.';
  }
  if (m.indexOf('열지 못') >= 0 || m.indexOf('크기를 읽지') >= 0) {
    return '이 사진 형식을 열지 못했습니다. ‘촬영’ 으로 찍어보세요.';
  }
  if (m.indexOf('줄이지 못') >= 0) {
    return '사진이 너무 커서 처리하지 못했습니다. 다른 앱을 닫고 다시 해보세요.';
  }
  return '사진을 저장하지 못했습니다.' + (err && err.name ? ' (' + err.name + ')' : '');
}

/* 성공하면 null, 실패하면 사장님에게 보여줄 이유를 돌려준다.
   토스트를 여기서 띄우면 여러 장을 고를 때 마지막 것만 남아서
   "몇 장이 왜 안 됐는지" 가 사라진다 - 부르는 쪽이 모아서 띄운다. */
async function 사진추가(file) {
  try {
    const 사진 = await PDB.추가(현장ID확보(), 트레이구역, file);
    // 품목 줄에서 열었으면 이건 그 품목의 사진이다. 여기서 태그해 두지 않으면
    // 목록 거르기에 걸려서 방금 넣은 사진이 화면에 안 보인다.
    if (사진대상) await PDB.태그저장(사진.id, [사진대상.체크_ID]);
    return null;
  } catch (err) {
    console.warn('사진 넣기 실패', (file && file.name) || '', (file && file.type) || '', err);
    return await 사진실패이유(err, file);
  }
}

$('#trayClose').addEventListener('click', 닫기_트레이);
$('#trayBack').addEventListener('click', 닫기_트레이);

/* 사진 화면들의 '저장'. 사진은 이미 폰에 저장돼 있으므로 실제로 하는 일은
   저장함에 담기(이름 붙은 사본) + 그 화면 닫기. 눌러야 안심이 된다고 하셔서 둔다. */
$('#traySave').addEventListener('click', () => {
  저장함에담기();
  닫기_트레이();
});
$('#tagSave').addEventListener('click', () => {
  저장함에담기();
  태그닫기();
});
$('#camSave').addEventListener('click', () => {
  카메라닫기();
  저장함에담기();
});


// 폰 저장공간이 부족할 때 크롬이 사진을 임의로 지우지 않게 한다.
PDB.영구요청();

/* 크롬은 새로고침·뒤로가기·탭 복원 때 체크박스와 select 값을 제 마음대로 되살린다.
   그러면 화면에는 체크돼 있는데 state 에는 없어서, 수량 줄도 안 나오고
   총액이 0원인 채로 발행 버튼이 꺼져 있는 이상한 상태가 된다.
   autocomplete=off 로 막고, 복원이 끝나는 pageshow 시점에 한 번 더 맞춘다. */
window.addEventListener('pageshow', () => {
  if (!MASTER) return;
  $('#sizeSelect').value = state.평형 || '확인안됨';
  $('#siteName').value = state.현장명 || '';
  // 조정 줄이 특히 위험하다. 옵션을 자바스크립트로 채우는 칸이라, 크롬이
  // 옵션이 아직 없을 때 복원해 버리면 '선택 안 함' 으로 되돌아간다.
  // 그래도 state.조정 은 남아 있어서 총액에는 조정이 그대로 반영된다 -
  // 화면과 금액이 어긋나 보이는 제일 헷갈리는 상태다.
  syncAdjust();
  필름칸그리기();
  $('#memoText').value = state.메모 || '';
  $('#relayText').value = state.전달사항 || '';
  $('#noteText').value = state.안내문구 || '';
  $('#privText').value = state.내부메모 || '';
  ROWS.forEach((row) => syncRow(row));
  refresh();
});

/* ---------- 태그 화면 ----------
   사진을 크게 띄우고 그 구역 품목을 체크박스로 놓는다.
   품목 목록은 마스터를 그대로 쓰므로, 에어테이블에 품목을 추가하면
   여기에도 자동으로 나온다. 두 군데 관리할 일이 없다. */
let 태그index = 0;
let 태그URL = null;
let 태그구역 = null;   // 태그 화면에서 지금 고른 구역. 사진의 구역과 다를 수 있다.

async function 태그화면열기(i) {
  태그index = i;
  태그구역 = 트레이구역;      // 사진을 찍은 구역부터 보여준다
  $('#tagBack').hidden = false;
  $('#tagSheet').hidden = false;
  태그그리기();
}

function 태그그리기() {
  const p = 트레이사진[태그index];
  if (!p) { 태그닫기(); return; }

  // 큰 사진은 원본 blob 을 쓴다. 격자와 달리 한 장뿐이라 부담이 없다.
  if (태그URL) URL.revokeObjectURL(태그URL);
  태그URL = URL.createObjectURL(p.blob);
  $('#tagImg').src = 태그URL;

  $('#tagTitle').textContent = 표시구역명(트레이구역) + ' 품목 태그';
  $('#tagPos').textContent = (태그index + 1) + '/' + 트레이사진.length;
  $('#tagPrev').disabled = 태그index === 0;
  $('#tagNext').disabled = 태그index >= 트레이사진.length - 1;

  태그목록그리기();
}

/* 태그 화면 구역 탭: 상가 견적이면 상가 구역만, 아니면 주택 구역만 (2026-12-15) - 화면에 안 보이는 구역 품목을 태그하면 헷갈린다 */
function 태그탭구역들() {
  const 상가 = 상가인가();
  return MASTER.zones.filter((z) => (상가 ? !!z.상가 : !z.상가) && (z.구역 !== QuoteZones.미정구역 || z.items.length));
}

/* 구역 탭과 품목 목록만 다시 그린다. 탭을 눌렀을 때 사진까지 다시 만들면
   objectURL 이 새로 생기면서 화면이 한 번 깜빡인다. */
function 태그목록그리기() {
  const p = 트레이사진[태그index];
  if (!p) return;
  const 태그 = p.태그 || [];

  // 현관에서 찍어도 거실 문이 같이 나온다. 사진의 구역에만 묶어두면
  // 태그할 수 없는 품목이 생겨서, 구역을 탭으로 골라 쓰게 한다.
  const T = $('#tagZones');
  T.textContent = '';
  let 켜진탭 = null;
  태그탭구역들().forEach((z) => {
    const 걸린수 = 탭걸린수(z, 태그);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tz' + (z.구역 === 태그구역 ? ' on' : '') + (걸린수 ? ' has' : '');
    b.textContent = 표시구역명(z.구역) + (걸린수 ? ' ' + 걸린수 : '');
    b.addEventListener('click', () => { 태그구역 = z.구역; 태그목록그리기(); });
    if (z.구역 === 태그구역) 켜진탭 = b;
    T.appendChild(b);
  });
  // 사진의 구역이 목록 뒤쪽이면 탭이 화면 밖에 있다. 보이게 끌어온다.
  if (켜진탭) 켜진탭.scrollIntoView({ block: 'nearest', inline: 'center' });

  // 평형 필터를 견적 화면과 똑같이 건다. 여기서만 보여주면 태그는 되는데
  // 견적에는 안 나타나는 품목이 생긴다.
  const zone = MASTER.zones.find((z) => z.구역 === 태그구역);
  const items = zone ? zone.items.filter(보이는가) : [];

  const L = $('#tagList');
  L.textContent = '';
  const 표시맵 = p.표시 || {};
  items.forEach((item) => {
    const 걸림 = 태그.indexOf(item.체크_ID) >= 0;
    const lb = document.createElement('label');
    lb.innerHTML =
      '<input type="checkbox" data-id="' + esc(item.체크_ID) + '"' +
      (걸림 ? ' checked' : '') + '>' +
      '<span>' + esc(item.표시_품목명) + '</span>';
    // 태그한 품목에만 '표시' 버튼을 붙인다. 안 고른 품목까지 붙으면
    // 목록이 버튼 밭이 되어 체크하기가 어려워진다.
    if (걸림) lb.appendChild(표시버튼만들기(p, item));
    L.appendChild(lb);
  });

  // 직접 입력한 품목도 사진을 붙일 수 있어야 한다. 이게 빠져 있으면
  // '방화문 쌍여닫이' 같은 걸 직접 입력으로 넣고 나서 사진을 못 붙인다.
  //
  // 마스터 품목과 달리 체크를 풀어도 견적에서 빠지지 않는다. 여기 체크는
  // '이 사진에 이게 나온다' 는 표시일 뿐이고, 빼려면 그 품목 줄에서 지운다.
  직접품목들(태그구역).forEach((c) => {
    const 걸림 = 태그.indexOf(c.id) >= 0;
    const lb = document.createElement('label');
    lb.className = 'direct';
    lb.innerHTML =
      '<input type="checkbox" data-id="' + esc(c.id) + '"' +
      (걸림 ? ' checked' : '') + '>' +
      '<span>' + esc(c.품목명) + '</span>';
    if (걸림) lb.appendChild(표시버튼만들기(p, { 체크_ID: c.id, 표시_품목명: c.품목명 }));
    L.appendChild(lb);
  });

  // 견적에 이미 넣은 다른 구역 품목 (2026-12-16). 견적요청에서 넣은 직접 품목은 구역을 몰라
  // 전체공통에 들어가는 일이 많고, 거실에서 찍은 사진에 세탁실문·실외기실문이 같이 나와도
  // 탭을 옮겨 다녀야 찾을 수 있었다. 체크한(또는 이 사진에 태그한) 다른 구역 품목은 아래에 모아 보인다.
  const 다른 = 다른구역품목들(태그구역, 태그);
  if (다른.length) {
    const h = document.createElement('div');
    h.className = 'tag-other-h';
    h.textContent = '견적에 넣은 다른 구역 품목';
    L.appendChild(h);
    다른.forEach((o) => {
      const 걸림 = 태그.indexOf(o.id) >= 0;
      const lb = document.createElement('label');
      lb.className = 'other' + (o.직접 ? ' direct' : '');
      lb.innerHTML =
        '<input type="checkbox" data-id="' + esc(o.id) + '"' + (걸림 ? ' checked' : '') + '>' +
        '<span><small>' + esc(표시구역명(o.구역)) + '</small> ' + esc(o.이름) + '</span>';
      if (걸림) lb.appendChild(표시버튼만들기(p, { 체크_ID: o.id, 표시_품목명: o.이름 }));
      L.appendChild(lb);
    });
  }

  // 어느 구역에도 없는 품목을 태그해 둔 경우(품목명을 바꿨거나 지웠을 때).
  // 견적에는 안 넣지만 화면에서 숨기면 사용자가 영문을 모른다.
  // 사진의 원래 구역 탭에서만 보여준다 - 모든 탭에 뜨면 지저분하다.
  if (태그구역 === 트레이구역) {
    const 모든ID = new Set();
    MASTER.zones.forEach((z) => z.items.forEach((it) => 모든ID.add(it.체크_ID)));
    (state.직접품목 || []).forEach((c) => 모든ID.add(c.id));
    태그.filter((id) => !모든ID.has(id)).forEach((id) => {
      const lb = document.createElement('label');
      lb.className = 'gone';
      lb.innerHTML = '<input type="checkbox" data-id="' + esc(id) + '" checked>' +
        '<span>(없어진 품목)</span>';
      L.appendChild(lb);
    });
  }

  L.querySelectorAll('input').forEach((cb) => {
    cb.addEventListener('change', () => 태그바꿈(cb.dataset.id, cb.checked));
  });
}

function 표시버튼만들기(사진, item) {
  const b = document.createElement('button');
  b.type = 'button';
  const 개수 = QuotePhotos.사각목록(사진.표시 && 사진.표시[item.체크_ID]).length;
  b.className = 'mk' + (개수 ? ' on' : '');
  b.textContent = 개수 > 1 ? '표시됨 ' + 개수 : (개수 ? '표시됨' : '표시');
  b.addEventListener('click', (e) => {
    // label 안의 버튼이라 막지 않으면 체크박스가 같이 눌린다
    e.preventDefault();
    e.stopPropagation();
    표시열기(사진, item.체크_ID, item.표시_품목명);
  });
  return b;
}

/* 체크를 켜고 끌 때 그 줄의 '표시' 버튼만 붙였다 뗀다.
   목록을 통째로 다시 그리면 탭 스크롤이 원위치로 튄다. */
function 표시버튼갱신(체크_ID, 켜짐) {
  const cb = $('#tagList input[data-id="' + 체크_ID + '"]');
  if (!cb) return;
  const lb = cb.closest('label');
  const 기존 = lb.querySelector('.mk');
  if (기존) 기존.remove();
  if (!켜짐) return;
  const p = 트레이사진[태그index];
  const zone = MASTER.zones.find((z) => z.구역 === 태그구역);
  let item = zone && zone.items.find((x) => x.체크_ID === 체크_ID);
  // 아래 '다른 구역 품목' 줄이면 다른 구역에서 찾는다
  if (!item) MASTER.zones.some((z) => (item = z.items.find((x) => x.체크_ID === 체크_ID)));
  if (!item) {
    const c = (state.직접품목 || []).find((x) => x.id === 체크_ID);
    if (c) item = { 체크_ID: c.id, 표시_품목명: c.품목명 };
  }
  if (p && item) lb.appendChild(표시버튼만들기(p, item));
}

/* 태그 화면: 지금 탭이 아닌 구역에서 견적에 넣은(체크·직접 입력) 품목, 또는 이 사진에 태그된 품목 */
function 다른구역품목들(구역, 태그) {
  const out = [];
  태그탭구역들().forEach((z) => {
    if (z.구역 === 구역) return;
    z.items.filter(보이는가).forEach((it) => {
      if (state.선택[it.체크_ID] || 태그.indexOf(it.체크_ID) >= 0) {
        out.push({ id: it.체크_ID, 구역: z.구역, 이름: it.표시_품목명 });
      }
    });
    직접품목들(z.구역).forEach((c) => out.push({ id: c.id, 구역: z.구역, 이름: c.품목명, 직접: true }));
  });
  return out;
}

/* 탭 숫자: 그 구역 품목(직접 입력 포함) 중 이 사진에 태그된 개수 */
function 탭걸린수(z, 태그) {
  return z.items.filter((it) => 태그.indexOf(it.체크_ID) >= 0).length +
    직접품목들(z.구역).filter((c) => 태그.indexOf(c.id) >= 0).length;
}

/* 탭에 붙는 개수 표시만 고친다. 목록을 다시 그리면 체크할 때마다
   탭 스크롤이 원위치로 튀어서 쓰기 불편하다. */
function 탭숫자갱신() {
  const p = 트레이사진[태그index];
  if (!p) return;
  const 태그 = p.태그 || [];
  const 버튼들 = $('#tagZones').children;
  태그탭구역들().forEach((z, i) => {
    const b = 버튼들[i];
    if (!b) return;
    const 걸린수 = 탭걸린수(z, 태그);
    b.textContent = 표시구역명(z.구역) + (걸린수 ? ' ' + 걸린수 : '');
    b.classList.toggle('has', 걸린수 > 0);
  });
}

/* 태그 ↔ 견적 체크 연동.
   - 태그하면 그 품목이 수량 1로 체크된다. 이미 체크돼 있으면 수량을 안 건드린다.
   - 태그를 풀면, 그 현장의 어느 사진에도 그 품목이 안 남았을 때만 체크가 풀린다.
   - 태그는 "그 순간에만" 견적에 쓴다. 화면을 다시 그릴 때마다 반영하지 않는다.
     그래야 견적 화면에서 뺀 품목이 자꾸 되살아나지 않는다. */
/* 사진에 태그해서 견적에 넣을 때의 기본값 (태그 화면, 현장사진 앱에서 들어올 때) */
function 태그기본선택(item) {
  const 평형별 = item.적용평형 !== '공통';
  return {
    수량: 평형별 ? (item.평형별_설정길이 || 1) : item.기본수량,
    난이도: 1,
    옵션: 0,   // 종류(샤시 단창/2중창/시스템)는 견적 화면에서 고른다
  };
}

async function 태그바꿈(체크_ID, 켜짐) {
  const p = 트레이사진[태그index];
  if (!p) return;

  const 태그 = (p.태그 || []).slice();
  const at = 태그.indexOf(체크_ID);
  if (켜짐 && at < 0) 태그.push(체크_ID);
  if (!켜짐 && at >= 0) 태그.splice(at, 1);
  p.태그 = 태그;

  try {
    await PDB.태그저장(p.id, 태그);
  } catch (e) {
    toast('태그를 저장하지 못했습니다.');
    console.warn(e);
    return;
  }
  탭숫자갱신();
  표시버튼갱신(체크_ID, 켜짐);

  // 직접 입력 품목은 이미 견적에 들어 있다. 여기 체크는 사진 표시일 뿐이라
  // 견적에서 넣거나 빼면 안 된다.
  if ((state.직접품목 || []).some((c) => c.id === 체크_ID)) return;

  const row = ROWS.get(체크_ID);
  if (!row) return;      // 마스터에 없는 품목. 견적에는 넣지 않는다.

  if (켜짐) {
    if (!state.선택[체크_ID]) state.선택[체크_ID] = 태그기본선택(row.item);
  } else {
    // 현장 전체를 다시 읽는다. 다른 구역 사진이 같은 품목을 태그했을 수 있다.
    let 전체 = [];
    try { 전체 = await PDB.현장사진(현장ID확보()); } catch (e) { 전체 = 트레이사진; }
    if (QuotePhotos.태그해제후_체크뺄까(체크_ID, 전체)) {
      delete state.선택[체크_ID];
    }
  }

  syncRow(row);
  refresh();
  persist();
}

function 태그닫기() {
  if (태그URL) { URL.revokeObjectURL(태그URL); 태그URL = null; }
  $('#tagImg').removeAttribute('src');
  $('#tagBack').hidden = true;
  $('#tagSheet').hidden = true;
  트레이그리기();     // 태그 점 표시를 갱신한다
}

$('#tagPrev').addEventListener('click', () => { if (태그index > 0) { 태그index--; 태그그리기(); } });
$('#tagNext').addEventListener('click', () => {
  if (태그index < 트레이사진.length - 1) { 태그index++; 태그그리기(); }
});

$('#tagDel').addEventListener('click', async () => {
  const p = 트레이사진[태그index];
  if (!p) return;
  if (!confirm('이 사진을 지울까요?\n되돌릴 수 없습니다.')) return;
  await PDB.삭제(p.id);
  // 사진이 지워져도 견적 체크는 그대로 둔다. 사진을 지운 것과
  // 그 품목을 시공 안 하는 것은 다른 얘기다.
  트레이사진.splice(태그index, 1);
  if (태그index >= 트레이사진.length) 태그index = 트레이사진.length - 1;
  if (!트레이사진.length) { 태그닫기(); return; }
  태그그리기();
});

$('#tagClose').addEventListener('click', 태그닫기);
$('#tagBack').addEventListener('click', 태그닫기);

/* ---------- 직접 입력 품목 ----------
   방화문 앞뒤면·쌍여닫이처럼 기준 단가로 안 잡히는 건이 있다.
   품목을 종류마다 늘리는 대신, 품목명과 금액을 그때그때 적어 넣게 한다.
   적은 금액이 그대로 들어간다 - 난이도나 수량을 또 곱하지 않는다.
   금액에 마이너스를 넣으면 빼는 항목이 된다. */
let 직접편집중 = null;   // 고치는 중인 항목 id. 새로 넣는 중이면 null

/* 예전에 넣은 항목은 금액 하나만 있다. 그때는 적어둔 금액을 인건비로 보고
   자재비를 0 으로 둔다 - 합계는 그대로라 금액이 안 틀리고, 사장님이 열어서
   나눠 적으면 그때부터 인건비만 견적에 제대로 쓰인다. */
function 직접인건비(c) {
  if (!c) return 0;
  return c.인건비 != null ? c.인건비 : (c.금액 || 0);
}
function 직접자재비(c) {
  if (!c) return 0;
  return c.자재비 != null ? c.자재비 : 0;
}

function 직접합계표시() {
  const 인 = QuoteCalc.금액파싱($('#customWage').value);
  const 자 = QuoteCalc.금액파싱($('#customMat').value);
  const 있음 = isFinite(인) || isFinite(자);
  const 합 = (isFinite(인) ? 인 : 0) + (isFinite(자) ? 자 : 0);
  $('#customSum').textContent = 있음 ? '합계 ' + won(합) : '합계 —';
}

function 직접품목들(구역) {
  return (state.직접품목 || []).filter((c) => c.구역 === 구역);
}

function buildCustom(c) {
  const box = document.createElement('div');
  box.className = 'item custom on';
  const head = document.createElement('label');
  head.className = 'item-head';
  head.innerHTML =
    '<input type="checkbox" checked disabled autocomplete="off">' +
    '<span class="i-name">' + esc(c.품목명) + (c.개수 > 1 ? ' ' + c.개수 + '개' : '') + '</span>' +
    '<span class="i-amt">' + won(c.금액) + '</span>';
  head.insertBefore(사진버튼만들기(c.구역, c.id, c.품목명), head.querySelector('.i-amt'));
  box.appendChild(head);

  // 인건비/자재비 내역. 직접 입력 줄은 품목명이 길고 '사진' 버튼까지 붙어서
  // 금액 옆에 두면 이름이 네 줄로 찌그러진다. 줄 아래에 따로 깐다.
  const 내역 = document.createElement('div');
  내역.className = 'custom-split';
  내역.textContent = c.인건비 != null
    ? '인건비 ' + won(c.인건비) + '  자재비 ' + won(c.자재비 || 0)
    : '자재비 포함';
  box.appendChild(내역);

  // 줄을 누르면 고치기. 체크박스는 끄지 않는다 - 뺄 거면 삭제하면 된다.
  head.addEventListener('click', (e) => {
    e.preventDefault();
    직접입력열기(c.구역, c.id);
  });
  return box;
}

function 직접입력열기(구역, id) {
  직접편집중 = id;
  const c = id ? (state.직접품목 || []).find((x) => x.id === id) : null;

  // 구역 목록. 어느 구역인지 알아야 견적서에서 제자리에 들어간다.
  const sel = $('#customZone');
  sel.textContent = '';
  MASTER.zones.forEach((z) => {
    const o = document.createElement('option');
    o.value = z.구역;
    o.textContent = 표시구역명(z.구역);
    sel.appendChild(o);
  });
  sel.value = (c ? c.구역 : 구역) || MASTER.zones[0].구역;

  $('#customTitle').textContent = c ? '직접 입력 고치기' + (c.개수 > 1 ? ' (' + c.개수 + '개 합친 금액)' : '') : '직접 입력';
  $('#customName').value = c ? c.품목명 : '';
  // 나누기 전에 넣은 항목은 인건비/자재비가 없다. 적어둔 금액을 인건비 칸에
  // 넣어두고 사장님이 나눠 적게 한다 - 자재비를 멋대로 지어내면 안 된다.
  $('#customWage').value = c ? QuoteCalc.금액포맷(String(직접인건비(c))) : '';
  $('#customMat').value = c ? QuoteCalc.금액포맷(String(직접자재비(c))) : '';
  직접합계표시();
  $('#customDesc').value = c ? (c.설명 || '') : '';
  $('#customDel').hidden = !c;
  $('#customBack').hidden = false;
  $('#customSheet').hidden = false;
}

function 직접입력닫기() {
  직접편집중 = null;
  $('#customBack').hidden = true;
  $('#customSheet').hidden = true;
}

/* 금액 칸을 '250,000원' 으로 맞춘다. 매 글자마다 다시 쓰므로 커서가
   맨 끝으로 튀지 않게, 커서 앞의 숫자 개수를 세어 같은 자리로 되돌린다. */
function 금액칸맞춤(inp) {
  const 이전값 = inp.value;
  const 이전커서 = inp.selectionStart == null ? 이전값.length : inp.selectionStart;
  const 앞숫자 = 이전값.slice(0, 이전커서).replace(/[^0-9]/g, '').length;

  const 새값 = QuoteCalc.금액포맷(이전값);
  if (새값 === 이전값) return;
  inp.value = 새값;

  let 위치 = 새값.length, 센것 = 0;
  if (앞숫자 === 0) {
    위치 = 새값.charAt(0) === '-' ? 1 : 0;
  } else {
    for (let i = 0; i < 새값.length; i++) {
      if (새값.charCodeAt(i) >= 48 && 새값.charCodeAt(i) <= 57) 센것 += 1;
      if (센것 === 앞숫자) { 위치 = i + 1; break; }
    }
  }
  try { inp.setSelectionRange(위치, 위치); } catch (e) { /* 일부 브라우저에서 막힘 */ }
}

['#customWage', '#customMat'].forEach((sel) => {
  $(sel).addEventListener('input', () => {
    금액칸맞춤($(sel));
    직접합계표시();
  });
});

$('#customSave').addEventListener('click', () => {
  const 이름 = ($('#customName').value || '').trim();
  const 인건비 = QuoteCalc.금액파싱($('#customWage').value);
  const 자재비 = QuoteCalc.금액파싱($('#customMat').value);
  if (!이름) { alert('품목명을 적어주세요.'); return; }
  // 둘 다 비면 막는다. 한쪽만 적은 건 정상이다 - 자재를 안 대면 자재비가 없고,
  // 자재만 대주는 건도 있다. 0 도 허용한다(0 과 안 적은 것은 다르다).
  if (!isFinite(인건비) && !isFinite(자재비)) {
    alert('인건비나 자재비 중 하나는 적어주세요.');
    return;
  }
  const 인 = isFinite(인건비) ? Math.round(인건비) : 0;
  const 자 = isFinite(자재비) ? Math.round(자재비) : 0;

  const 고치던것 = (state.직접품목 || []).find((x) => x.id === 직접편집중);
  const 값 = {
    id: 직접편집중 || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)),
    구역: $('#customZone').value,
    품목명: 이름,
    개수: 고치던것 && 고치던것.개수 > 1 ? 고치던것.개수 : undefined,   // 개수는 '고른 품목' 에서 바꾼다. 금액은 모두 더한 값
    인건비: 인,
    자재비: 자,
    금액: 인 + 자,        // 화면·견적에 쓰는 합계. 두 칸에서 만든 값이다.
    설명: ($('#customDesc').value || '').trim(),
  };
  if (!Array.isArray(state.직접품목)) state.직접품목 = [];
  const i = state.직접품목.findIndex((x) => x.id === 값.id);
  if (i >= 0) state.직접품목[i] = 값; else state.직접품목.push(값);

  직접입력닫기();
  buildAll();
  구역장수갱신();
  refresh();
  persist();
  toast(i >= 0 ? '고쳤습니다' : '‘' + 이름 + '’ 넣었습니다');
});

$('#customDel').addEventListener('click', () => {
  if (!직접편집중) return;
  if (!confirm('이 항목을 지울까요?')) return;
  state.직접품목 = (state.직접품목 || []).filter((x) => x.id !== 직접편집중);
  직접입력닫기();
  buildAll();
  구역장수갱신();
  refresh();
  persist();
  toast('지웠습니다');
});

$('#customClose').addEventListener('click', 직접입력닫기);
$('#customBack').addEventListener('click', 직접입력닫기);

/* ---------- 사진에 네모 표시 ----------
   업자가 보내준 사진에 문이 여럿 나온다. "이 견적이 이 문이다" 를
   네모로 짚어줘야 오해가 없다. 좌표는 0~1 비율로 저장한다 -
   폰마다 화면 크기가 달라 픽셀로 두면 엉뚱한 데 찍힌다. */
let 표시대상 = null;   // { 사진id, 체크_ID, 품목명 }
let 표시목록 = [];     // 이 품목의 네모들. 한 장에 여러 개 그릴 수 있다(방문 두 짝 등)
let 표시URL = null;
// 새로 그릴 네모 색. 업자가 빨간 펜으로 표시한 평면도에는 파랑으로 친다.
// 한 번 고르면 다음 사진에서도 그대로다 - 평면도는 보통 여러 장이 이어서 온다.
let 네모색이름 = (load('quote_pro_mkcolor') || '빨강');
// ✕ 안 하는 곳 네모 (2026-12-15): 켜고 그리면 빗금 + ✕ 로 '여기는 시공 안 함' 을 짚는다. 창을 열 때마다 꺼진다
let 안함네모 = false;
function 안함네모표시() {
  const b = $('#markNo');
  if (!b) return;
  b.classList.toggle('on', 안함네모);
  b.textContent = 안함네모 ? '✕ 안 하는 곳 그리는 중 (누르면 보통 네모)' : '✕ 안 하는 곳 네모';
}
if ($('#markNo')) $('#markNo').addEventListener('click', () => { 안함네모 = !안함네모; 안함네모표시(); });

function 표시열기(사진, 체크_ID, 품목명) {
  표시대상 = { 사진id: 사진.id, 체크_ID: 체크_ID, 품목명: 품목명 };
  표시목록 = QuotePhotos.사각목록(사진.표시 && 사진.표시[체크_ID]).slice();
  // 이미 그린 네모가 있으면 그 색을 따른다. 없으면 마지막에 고른 색.
  if (표시목록.length && 표시목록[0].색) 네모색이름 = 표시목록[0].색;
  네모색표시();
  안함네모 = false;
  안함네모표시();

  if (표시URL) URL.revokeObjectURL(표시URL);
  표시URL = URL.createObjectURL(사진.blob);
  $('#markImg').src = 표시URL;
  $('#markTitle').textContent = 품목명 + ' 표시하기';
  표시그리기();
  $('#markBack').hidden = false;
  $('#markSheet').hidden = false;
}

function 표시그리기() {
  const wrap = $('#markWrap');
  wrap.querySelectorAll('.mk-box').forEach((b) => b.remove());
  표시목록.forEach((사각) => {
    const box = document.createElement('div');
    box.className = 'mk-box' + (사각.색 === '파랑' ? ' blue' : '') + (사각.안함 ? ' no' : '');
    box.style.left   = (사각.x * 100) + '%';
    box.style.top    = (사각.y * 100) + '%';
    box.style.width  = (사각.w * 100) + '%';
    box.style.height = (사각.h * 100) + '%';
    wrap.appendChild(box);
  });
  $('#markUndo').hidden = 표시목록.length === 0;
  $('#markUndo').textContent = 표시목록.length > 1
    ? '마지막 네모 지우기 (' + 표시목록.length + '개)'
    : '네모 지우기';
}

/* 손가락으로 끌어서 네모를 그린다. pointer 이벤트는 터치·마우스를 함께 받는다. */
(function () {
  const wrap = $('#markWrap');
  let 시작 = null;

  const 좌표 = (e) => {
    const r = wrap.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };

  // 끌 때마다 네모가 하나씩 늘어난다. 방문이 두 짝이거나 문틀과 문짝을 따로
  // 짚어야 할 때 한 장으로 끝낸다. 잘못 그리면 '마지막 네모 지우기'.
  // 마우스 왼쪽 버튼만. 오른쪽 클릭이나 휠 클릭으로 네모가 생기면 안 된다.
  wrap.addEventListener('dragstart', (e) => e.preventDefault());
  wrap.addEventListener('pointerdown', (e) => {
    if (!표시대상) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    시작 = 좌표(e);
    const 새것 = QuotePhotos.정규화사각(시작.x, 시작.y, 시작.x, 시작.y, 시작.w, 시작.h);
    새것.색 = 네모색이름;
    if (안함네모) 새것.안함 = true;
    표시목록.push(새것);
    표시그리기();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (!시작) return;
    const p = 좌표(e);
    const 고침 = QuotePhotos.정규화사각(시작.x, 시작.y, p.x, p.y, p.w, p.h);
    고침.색 = 네모색이름;
    if (안함네모) 고침.안함 = true;
    표시목록[표시목록.length - 1] = 고침;
    표시그리기();
  });

  const 끝내기 = () => { 시작 = null; };
  wrap.addEventListener('pointerup', 끝내기);
  wrap.addEventListener('pointercancel', 끝내기);
})();

function 표시닫기() {
  // 빨간 표시를 지웠으면 썸네일도 바뀌었다. 트레이가 열려 있으면 다시 그린다.
  if (!$('#traySheet').hidden && $('#tagSheet').hidden) 트레이그리기();
  if (표시URL) { URL.revokeObjectURL(표시URL); 표시URL = null; }
  $('#markImg').removeAttribute('src');
  표시대상 = null;
  $('#markBack').hidden = true;
  $('#markSheet').hidden = true;
}

$('#markUndo').addEventListener('click', () => {
  표시목록.pop();
  표시그리기();
});

/* 네모 색 고르기. 이미 그린 네모도 같이 바꾼다 - 한 사진에 두 색이 섞이면
   받는 쪽이 무슨 뜻인지 모른다. */
function 네모색표시() {
  document.querySelectorAll('#markSheet .mk-color button').forEach((b) => {
    b.classList.toggle('on', b.dataset.color === 네모색이름);
  });
}
document.querySelectorAll('#markSheet .mk-color button').forEach((b) => {
  b.addEventListener('click', () => {
    네모색이름 = b.dataset.color;
    save('quote_pro_mkcolor', 네모색이름);
    표시목록.forEach((사각) => { 사각.색 = 네모색이름; });
    네모색표시();
    표시그리기();
  });
});

/* 사진의 빨간 표시 지우기. 원본을 갈아끼우므로 되돌릴 수 없다 - 묻고 한다.
   태그·네모는 그대로 남는다. */
$('#markRed').addEventListener('click', async () => {
  if (!표시대상) return;
  const btn = $('#markRed');
  if (btn.classList.contains('busy')) return;
  const p = 트레이사진.find((x) => x.id === 표시대상.사진id);
  if (!p) return;
  if (!confirm('이 사진의 빨간 표시(펜 자국)를 지웁니다.\n되돌릴 수 없습니다. 지울까요?')) return;
  btn.classList.add('busy');
  btn.textContent = '지우는 중…';
  try {
    const 새blob = await QuotePhotos.빨강지우기(p.blob);
    if (!새blob) { toast('빨간 표시가 없습니다.'); return; }
    const 갱신 = await PDB.사진바꾸기(p.id, 새blob);
    if (!갱신) { toast('사진을 바꾸지 못했습니다.'); return; }
    // 화면에 들고 있는 사진과 큰 그림도 갈아끼운다
    p.blob = 갱신.blob;
    p.thumb = 갱신.thumb;
    if (p._url) { URL.revokeObjectURL(p._url); p._url = null; }
    if (표시URL) URL.revokeObjectURL(표시URL);
    표시URL = URL.createObjectURL(p.blob);
    $('#markImg').src = 표시URL;
    toast('빨간 표시를 지웠습니다');
  } catch (e) {
    console.warn(e);
    toast('지우지 못했습니다.');
  } finally {
    btn.classList.remove('busy');
    btn.textContent = '사진의 빨간 표시 지우기';
  }
});

$('#markSave').addEventListener('click', async () => {
  if (!표시대상 || !표시목록.length) { toast('사진에서 해당 부분을 끌어주세요.'); return; }
  try {
    await PDB.표시저장(표시대상.사진id, 표시대상.체크_ID, 표시목록.slice());
  } catch (e) {
    toast('표시를 저장하지 못했습니다.');
    console.warn(e);
    return;
  }
  // 화면에 들고 있는 사진에도 반영해야 태그 화면의 표시 버튼이 바로 바뀐다
  const p = 트레이사진.find((x) => x.id === 표시대상.사진id);
  if (p) { p.표시 = p.표시 || {}; p.표시[표시대상.체크_ID] = 표시목록.slice(); }
  표시닫기();
  // 태그 화면을 거치지 않고 품목 줄에서 바로 들어온 경우가 있다.
  // 그때 태그 목록을 그리면 안 보이는 화면을 헛되이 만든다.
  if (!$('#tagSheet').hidden) 태그목록그리기(); else 트레이그리기();
  구역장수갱신();
  toast('표시했습니다');
});

$('#markClear').addEventListener('click', async () => {
  if (!표시대상) return;
  try {
    await PDB.표시저장(표시대상.사진id, 표시대상.체크_ID, null);
  } catch (e) {
    toast('지우지 못했습니다.');
    return;
  }
  const p = 트레이사진.find((x) => x.id === 표시대상.사진id);
  if (p && p.표시) delete p.표시[표시대상.체크_ID];
  표시닫기();
  if (!$('#tagSheet').hidden) 태그목록그리기(); else 트레이그리기();
  구역장수갱신();
  toast('표시를 지웠습니다');
});

$('#markClose').addEventListener('click', 표시닫기);
$('#markBack').addEventListener('click', 표시닫기);

/* ---------- 표시 사진 올리기 ----------
   발행이 끝난 뒤에 시작한다. 링크는 이미 완성되어 있으므로 급하면
   사진을 안 기다리고 먼저 보낼 수 있다. 한 장씩 순서대로 올린다 -
   한꺼번에 보내면 요청이 커져서 신호 약한 현장에서 통째로 실패한다.

   현장은 전파가 약하다. 한 장이 한 번 삐끗했다고 그 사진을 영영 포기하면
   안 된다 - 못 올라간 것만 따로 들고 있다가 자동으로 몇 번 더 시도하고,
   그래도 안 되면 '사진 다시 올리기' 버튼으로 같은 견적코드에 마저 올린다.
   '다시 발행'으로는 안 된다: 새 견적코드가 생겨서 이미 보낸 링크는
   사진이 없는 채로 굳는다. */

// 한 장이 이만큼 안 끝나면 끊는다. 끊지 않으면 '사진 올리는 중…' 에서
// 영원히 멈춰 있어, 사장님이 사진이 다 올라간 줄 알고 링크를 보낸다.
// 한 장이 60KB 안팎이라 정상이면 2~3초다. 20초면 전파가 죽은 것으로 본다.
const 사진타임아웃_MS = 20000;
// 한 장당 시도 횟수. 지하·엘리베이터에서 잠깐 끊기는 정도는 이걸로 넘어간다.
const 사진시도횟수 = 3;

let 사진실패목록 = [];   // 못 올라간 것들. '사진 다시 올리기' 가 이것만 다시 보낸다.
let 사진올리는중 = false; // 발행 직후 자동 올리기와 재시도 버튼이 겹치지 않게 한다
// 이번 견적코드에 지금까지 올라간 장수. 사진올림 은 끝나면 null 이 되므로
// 재시도에서 '3/5 부터 이어서' 를 보여주려면 따로 들고 있어야 한다.
let 사진올린수 = 0;

function 잠깐(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

/* 실패 사유를 사장님 말로 바꾼다. 'TypeError: Failed to fetch' 를 그대로
   보여주면 통신 문제인지 우리 잘못인지 알 수가 없어 전화가 온다. */
function 사진실패사유(e) {
  if (!e) return '알 수 없는 문제';
  if (e.name === 'AbortError') return '시간 초과 (전파가 약합니다)';
  if (e.name === 'TypeError') return '통신이 끊겼습니다';
  const m = String(e.message || '');
  if (m.indexOf('HTTP') === 0) return '서버가 거절했습니다 (' + m + ')';
  return m || '알 수 없는 문제';
}

/* 한 장 보내기. 성공하면 조용히 끝나고, 실패하면 마지막 오류를 던진다. */
async function 사진한장올리기(견적코드, it) {
  let 마지막 = null;
  for (let 시도 = 1; 시도 <= 사진시도횟수; 시도++) {
    // AbortController 가 없는 오래된 웹뷰에서도 올리기는 돼야 한다.
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const 타이머 = ac ? setTimeout(function () { ac.abort(); }, 사진타임아웃_MS) : null;
    try {
      const 구운것 = await QuotePhotos.표시박은사진(it.사진.blob, it.사각들);
      // 캔버스가 메모리 부족으로 null 을 돌려줄 때가 있다. 그대로 두면
      // FileReader 에서 엉뚱한 오류가 나서 원인을 못 찾는다.
      if (!구운것) throw new Error('사진을 만들지 못했습니다');
      const b64 = await QuotePhotos.base64로(구운것);
      const res = await fetch(CONFIG.photoUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          견적코드: 견적코드,
          체크_ID: it.체크_ID,
          파일명: it.파일명,
          이미지: b64,
        }),
        signal: ac ? ac.signal : undefined,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return;
    } catch (e) {
      마지막 = e;
      console.warn('사진 올리기 실패(시도 ' + 시도 + ')', it.체크_ID, e);
      // 서버가 '그런 견적 없다' 고 답하면 몇 번을 더 보내도 똑같다.
      if (String(e.message || '').indexOf('HTTP 4') === 0) break;
      if (시도 < 사진시도횟수) await 잠깐(시도 * 1500);
    } finally {
      if (타이머) clearTimeout(타이머);
    }
  }
  throw 마지막 || new Error('알 수 없는 문제');
}

/* 올릴 목록을 받아 한 장씩 보낸다. 자동 올리기와 재시도가 같이 쓴다. */
async function 사진목록올리기(견적코드, 올릴것, 이미올린수) {
  const 상태 = $('#photoUp');
  const 재시도버튼 = $('#photoRetry');
  const 먼저 = 이미올린수 || 0;

  사진올리는중 = true;
  재시도버튼.hidden = true;
  사진실패목록 = [];
  let 성공 = 0;
  const 실패 = [];
  사진올림 = { 끝난것: 먼저, 전체: 먼저 + 올릴것.length };

  for (let i = 0; i < 올릴것.length; i++) {
    상태.className = 'hint up-busy';
    상태.textContent = '사진 올리는 중… ' + (먼저 + i + 1) + '/' + (먼저 + 올릴것.length) +
      ' · 다 올라간 뒤에 보내세요';
    const it = 올릴것[i];
    try {
      await 사진한장올리기(견적코드, it);
      성공 += 1;
      사진올림.끝난것 = 먼저 + 성공;
      사진올린수 = 먼저 + 성공;
    } catch (e) {
      실패.push({ it: it, 사유: 사진실패사유(e) });
    }
  }

  사진올림 = null;
  사진올리는중 = false;
  사진실패목록 = 실패.map(function (x) { return x.it; });

  if (!실패.length) {
    상태.className = 'hint up-done';
    상태.textContent = '사진 ' + (먼저 + 성공) + '장까지 다 올라갔습니다. 이제 보내세요.';
    재시도버튼.hidden = true;
    return;
  }

  // 어느 품목이 빠졌는지 알아야 다시 찍을지 그냥 보낼지 정한다.
  const 이름들 = 실패.map(function (x) { return 품목이름(x.it.체크_ID); });
  상태.className = 'hint up-fail';
  상태.textContent = '사진 ' + (먼저 + 성공) + '장 올림 · ' + 실패.length + '장 실패 — ' +
    실패[0].사유 +
    '\n못 올라간 품목: ' + 이름들.join(', ') +
    '\n아래 ‘사진 다시 올리기’ 를 누르세요. 링크는 그대로 씁니다.';
  재시도버튼.hidden = false;
  재시도버튼.textContent = '사진 다시 올리기 (' + 실패.length + '장)';
}

/* 체크_ID 로 사람이 읽는 품목명을 찾는다. 직접 입력 품목도 같이 본다. */
function 품목이름(체크_ID) {
  if (체크_ID === '__도면') return '도면';
  const row = ROWS.get(체크_ID);
  if (row) return row.item.표시_품목명;
  const c = (state.직접품목 || []).find(function (x) { return x.id === 체크_ID; });
  return c ? c.품목명 : 체크_ID;
}

async function 표시사진올리기(견적코드) {
  const 상태 = $('#photoUp');
  사진올림 = null;
  사진실패목록 = [];
  사진올린수 = 0;
  상태.className = 'hint';
  $('#photoRetry').hidden = true;
  if (!사진가능 || !견적코드) { 상태.textContent = ''; return; }

  let 사진들 = [];
  try { 사진들 = await PDB.현장사진(현장ID확보()); } catch (e) { 사진들 = []; }

  // 품목에 태그한 사진은 네모가 없어도 올린다. "이 문입니다" 를 사진만으로
  // 보여주고 싶은 경우가 있다 - 네모 친 것만 올렸더니 안 나온다고 물어왔다.
  // 견적에 안 들어간 품목의 사진은 뺀다. 견적서에 짝이 없는 사진이
  // 올라가면 에어테이블에 쓸모없는 사진만 쌓인다.
  const 라인들 = ((window.__quote || {}).result || {}).라인들 || [];
  const 견적에있음 = new Set(라인들.map((l) => l.체크_ID));
  const 올릴것 = QuotePhotos.올릴사진목록(사진들).filter((it) => 견적에있음.has(it.체크_ID));
  // 📐 도면 견적으로 낸 견적이면 번호를 구운 도면도 맨 앞에 (견적서 맨 위에 나온다, 2026-11-30)
  if (window.PlanQuoteView) {
    try {
      const 도면 = await window.PlanQuoteView.도면구운것(견적에있음);
      // '__도면_색.jpg' = 번호를 구역 색으로 구운 도면 (12/9~). 견적서가 이 이름을 보고 품목 번호도 같은 색으로 칠한다
      if (도면) 올릴것.unshift({ 체크_ID: '__도면', 파일명: '__도면_색.jpg', 사진: { blob: 도면 }, 사각들: [] });
    } catch (e) { console.warn('도면 굽기 실패', e); }
  }

  if (!올릴것.length) { 상태.textContent = ''; 상태.className = 'hint'; return; }

  await 사진목록올리기(견적코드, 올릴것, 0);
}

/* 못 올라간 것만 같은 견적코드로 다시 보낸다. 성공한 사진을 또 보내면
   에어테이블에 같은 사진이 두 장 붙어서 견적서에 중복으로 나온다. */
$('#photoRetry').addEventListener('click', async () => {
  if (사진올리는중) { toast('아직 올리는 중입니다.'); return; }
  if (!발행결과 || !발행결과.견적코드) { toast('먼저 발행해 주세요.'); return; }
  if (!사진실패목록.length) { $('#photoRetry').hidden = true; return; }
  // 이미 올라간 장수를 진행 표시에 반영한다. 3/5 에서 다시 시작해야
  // 사장님이 앞의 것까지 또 올리는 줄 알고 기다리지 않는다.
  await 사진목록올리기(발행결과.견적코드, 사진실패목록.slice(), 사진올린수);
});

/* ---------- 품목설명 고치기 ----------
   "방화문은 보이는면만 시공" 같은 기본 설명이 이번 건과 안 맞을 때가 있다.
   에어테이블 원본은 그대로 두고 이 견적서에서만 바꾼다.
   기본 설명과 같으면 저장하지 않는다 - 저장해 버리면 나중에 에어테이블에서
   설명을 고쳐도 이 견적만 옛날 글로 굳는다. */
let 설명대상 = null;

function 기본품목설명(item) {
  const s = state.선택[item.체크_ID];
  const o = 고른옵션(item, s);
  const 글 = (o && o.품목설명) || '';
  return 시공면문인가(item) ? QuoteZones.시공면설명(글, !!(s && s.양쪽면)) : 글;
}

function 설명열기(item) {
  설명대상 = item;
  $('#descTitle').textContent = item.표시_품목명 + ' 설명';
  const 고친 = state.설명 && state.설명[item.체크_ID], s = state.선택[item.체크_ID];
  $('#descText').value = 고친 ? (시공면문인가(item) ? QuoteZones.시공면설명(고친, !!(s && s.양쪽면)) : 고친) : 기본품목설명(item);
  $('#descBack').hidden = false;
  $('#descSheet').hidden = false;
}

function 설명닫기() {
  설명대상 = null;
  $('#descBack').hidden = true;
  $('#descSheet').hidden = true;
}

function 설명적용(글) {
  const item = 설명대상;
  if (!item) return;
  if (!state.설명) state.설명 = {};
  const 적은글 = (글 || '').trim();
  if (!적은글 || 적은글 === 기본품목설명(item).trim()) delete state.설명[item.체크_ID];
  else state.설명[item.체크_ID] = 적은글;
  설명닫기();
  const row = ROWS.get(item.체크_ID);
  if (row) syncRow(row);
  // refresh() 를 빼면 안 된다. 발행은 window.__quote 에 담긴 라인을 보내는데,
  // 다시 계산하지 않으면 고치기 전 설명이 그대로 발행된다.
  refresh();
  persist();
}

$('#descSave').addEventListener('click', () => {
  // 설명적용() 안에서 시트를 닫으며 설명대상을 비우므로 미리 잡아둔다
  const id = 설명대상 && 설명대상.체크_ID;
  설명적용($('#descText').value);
  toast(state.설명 && state.설명[id] ? '이 견적서에만 적용했습니다' : '원래 설명 그대로입니다');
});

$('#descReset').addEventListener('click', () => {
  설명적용('');
  toast('원래 설명으로 되돌렸습니다');
});

$('#descClose').addEventListener('click', 설명닫기);
$('#descBack').addEventListener('click', 설명닫기);
