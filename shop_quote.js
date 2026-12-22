/* 🏢 상가 견적 작성 (2026-12-15 사장님)
   상가는 주택과 구조가 다르다 - 정해진 품목·단가가 없고, 같은 문이라도 업체마다 부르는 이름이 다르다.
   그래서 품목 이름·수량·단위·단가를 사장님이 직접 넣는다 (마진은 사장님이 정한다).
   - 구역: 현장사진 앱에서 사진 찍은 구역 이름 그대로 (quote_pro 상가 구역과 같은 규칙 QuoteScope.방문상가구역)
   - 품목마다 어디까지? ✅/❌ (QuoteScope 부위), 창이면 유리 테두리 실리콘 (안 고르면 발행 막힘)
   - 사진: 현장사진 앱 사진(같은 IndexedDB)을 품목에 넣고 네모 / ✕ 안 하는 곳 네모
   - 발행: 방문견적과 같은 pro-publish · pro-photo. 줄에 상가:true, 단가는 싣지 않는다 (견적서에는 수량·금액만)
   상태는 폰에만 (localStorage) - 현장마다 따로 */
'use strict';

const SQ = {
  publishUrl: 'https://primary-production-a6fa.up.railway.app/webhook/pro-publish',
  photoUrl:   'https://primary-production-a6fa.up.railway.app/webhook/pro-photo',
};
const SQ_KEY = 'shop_quote_v1';             // { 현재: 현장ID, 현장들: { [현장ID]: 상가견적 } }
const SQ_NAMES = 'shop_quote_names_v1';     // 전에 쓴 품목 이름 (최근 것부터)
const 사진앱방문KEY = 'site_photos_visits_v1';
const 단위들 = ['짝', '개', 'm', '㎡', '식', '세트'];
const 처음이름들 = ['철문', '방화문', '양개문', '유리문', '문틀', '창틀', '칸막이', '기둥', '벽', '몰딩', '걸레받이', '안내데스크'];
const PDB = QuotePhotos.PhotoDB;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원';
const 숫자 = (s) => Number(String(s == null ? '' : s).replace(/[^0-9.]/g, '')) || 0;
function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('폰 저장 공간이 부족합니다.'); } }
let 토스트타이머 = null;
function toast(글) {
  const t = $('#sqToast');
  t.textContent = 글;
  t.hidden = false;
  clearTimeout(토스트타이머);
  토스트타이머 = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------- 상태 ---------- */
const 전체 = load(SQ_KEY) || { 현재: '', 현장들: {} };
if (!전체.현장들) 전체.현장들 = {};
let S = null;        // 지금 상가 견적
let 사진들 = [];      // 이 현장 사진 (IndexedDB)
const 썸네일 = new Map();   // 사진 id → objectURL

function 새견적(현장ID, 이름) {
  return { 현장ID: 현장ID, 현장명: 이름 || '', 구역들: [], 줄들: [], 메모: '', 부가세별도: true, 마지막코드: '', 만든때: new Date().toISOString() };
}
function 저장() {
  전체.현재 = S.현장ID;
  전체.현장들[S.현장ID] = S;
  save(SQ_KEY, 전체);
}
function 새ID() { return 'sq' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function 줄금액(l) { return Math.round((Number(l.수량) || 0) * (Number(l.단가) || 0)); }
function 합계() { return S.줄들.reduce((s, l) => s + 줄금액(l), 0); }

function 이름목록() {
  const 저장된 = load(SQ_NAMES);
  return Array.isArray(저장된) && 저장된.length ? 저장된 : 처음이름들.slice();
}
function 이름기억(이름) {
  const 목록 = 이름목록().filter((x) => x !== 이름);
  목록.unshift(이름);
  save(SQ_NAMES, 목록.slice(0, 30));
}

/* ---------- 시작: ?photos=<현장ID> (현장사진 앱 [견적서로 보내기]) ---------- */
async function 시작() {
  const q = new URLSearchParams(location.search);
  const id = q.get('photos');
  const 수정코드 = (q.get('edit') || '').replace(/[^A-Za-z0-9]/g, '');
  if (수정코드) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }
    S = await 수정불러오기(수정코드, q.get('client') || '');
    if (!S) S = 전체.현장들[전체.현재] || 새견적(QuotePhotos.새현장ID(), '');
  } else if (q.get('new')) {
    // 거래처관리 [🏢 상가 견적 작성] → ?new=1&client=<거래처ID>&cname=<이름> (12/16): 빈 상가 견적, 업체는 잡아 둔다
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }
    S = 새견적(QuotePhotos.새현장ID(), '');
    const cid = q.get('client') || '';
    if (cid) S.업체 = 업체찾기(cid) || (q.get('cname') ? { id: cid, 이름: q.get('cname') } : null);
    setTimeout(() => { toast('새 상가 견적 · 현장 이름부터 적어 주세요'); $('#sqName').focus(); }, 300);
  } else if (id) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* 무시 */ }
    const 방문 = (load(사진앱방문KEY) || []).find((v) => v.현장ID === id);
    S = 전체.현장들[id] || 새견적(id, 방문 && 방문.이름);
    if (!S.현장명 && 방문) S.현장명 = 방문.이름 || '';
  } else {
    S = 전체.현장들[전체.현재] || 새견적(QuotePhotos.새현장ID(), '');
  }
  await 사진읽기();
  // 사진 있는 구역을 더한다 (있던 구역·직접 더한 구역은 그대로)
  const 방문 = (load(사진앱방문KEY) || []).find((v) => v.현장ID === S.현장ID);
  QuoteScope.방문상가구역(방문 || {}, 사진들.map((p) => p.구역), '').forEach((z) => { if (S.구역들.indexOf(z) < 0) S.구역들.push(z); });
  if (!S.구역들.length) S.구역들.push('1층');
  저장();
  $('#sqName').value = S.현장명;
  $('#sqMemo').value = S.메모 || '';
  $('#sqVat').checked = S.부가세별도 !== false;
  업체버튼();
  그리기();
}

/* ---------- 거래처관리 [이 견적 수정하기] → ?edit=<견적코드>&client=<거래처ID> (12/16) ----------
   이 폰에서 낸 상가 견적이면 그대로 연다 (사진·네모·단가 다 있다).
   없으면(다른 폰·지워짐) 발행된 견적서에서 되살린다 - 단가 = 금액 ÷ 수량, 사진은 견적서에 붙은 것(네모는 박힌 채) */
async function 수정불러오기(코드, 거래처ID) {
  const 내것 = Object.values(전체.현장들).find((x) => x && (x.마지막코드 === 코드 || (x.지난코드들 || []).indexOf(코드) >= 0));
  if (내것) {
    if (!내것.업체 && 거래처ID) 내것.업체 = 업체찾기(거래처ID);
    setTimeout(() => toast('‘' + (내것.현장명 || '상가 견적') + '’ 을 불러왔습니다 · 고친 뒤 다시 발행하세요'), 300);
    return 내것;
  }
  toast('견적서를 불러오는 중…');
  let d = null;
  try {
    const res = await fetch('https://primary-production-a6fa.up.railway.app/webhook/pro-quote?id=' + encodeURIComponent(코드));
    d = res.ok ? await res.json() : null;
  } catch (e) { d = null; }
  const 줄 = ((d && d.라인들) || []).filter((l) => l && l.상가);
  if (!줄.length) { toast('이 견적서를 불러오지 못했습니다. 인터넷 상태를 확인해 주세요.'); return null; }
  const 현장ID = 'sqe_' + 코드;
  const 새 = 새견적(현장ID, d.현장명 || '');
  새.마지막코드 = 코드;
  새.메모 = d.메모 || '';
  새.부가세별도 = d.부가세_별도표기 !== false;
  if (거래처ID) 새.업체 = 업체찾기(거래처ID);
  줄.forEach((l) => {
    const 수량 = Number(l.수량) || 0;
    const r = l.시공범위 || {};
    const 부위 = {};
    (r.함 || []).forEach((k) => { 부위[k] = '함'; });
    (r.안함 || []).forEach((k) => { 부위[k] = '안함'; });
    const 구역 = l.구역 || '1층';
    if (새.구역들.indexOf(구역) < 0) 새.구역들.push(구역);
    새.줄들.push({ id: l.체크_ID || 새ID(), 구역: 구역, 이름: l.품목명 || '', 수량: 수량, 단위: l.단위 || '개',
      단가: 수량 ? Math.round((Number(l.표시금액) || 0) / 수량) : (Number(l.표시금액) || 0),
      범위: { 부위: 부위, 실리콘: r.실리콘 || '' }, 설명: l.설명 || '' });
  });
  // 견적서에 붙은 사진을 이 폰 사진으로 (이미 들여온 현장이면 건너뛴다)
  let n = 0;
  try {
    if (!(await PDB.현장사진(현장ID)).length) {
      for (const 사진 of (d.사진들 || [])) {
        const id = String(사진.파일명 || '').replace(/(__\d+)?\.jpg$/i, '');
        const l = 새.줄들.find((x) => x.id === id);
        if (!사진.url || !l) continue;
        try {
          const blob = await (await fetch(사진.url)).blob();
          await PDB.들여오기(현장ID, l.구역, blob, { 태그: [id], 출처: '견적서' });
          n++;
        } catch (e) { /* 한 장 실패는 건너뛴다 */ }
      }
    }
  } catch (e) { /* 사진 없이 */ }
  setTimeout(() => toast('견적서에서 불러왔습니다' + (n ? ' · 사진 ' + n + '장' : '') + ' · 고친 뒤 다시 발행하세요'), 300);
  return 새;
}
function 업체찾기(id) {
  const c = ((load('quote_pro_vendors_v1') || {}).목록 || []).find((x) => x.id === id);
  return c ? { id: c.id, 이름: c.이름 } : null;
}

async function 사진읽기() {
  try { 사진들 = await PDB.현장사진(S.현장ID); } catch (e) { 사진들 = []; }
  사진들.sort((a, b) => a.id - b.id);
  사진들.forEach((p) => { if (!썸네일.has(p.id) && (p.thumb || p.blob)) 썸네일.set(p.id, URL.createObjectURL(p.thumb || p.blob)); });
}
const 구역사진 = (z) => 사진들.filter((p) => p.구역 === z);
const 줄사진 = (id) => 사진들.filter((p) => (p.태그 || []).indexOf(id) >= 0);
/* 사진을 따로 안 넣은 품목은 그 구역 사진이 저절로 나간다 (12/16 사장님: 안쪽계단·입구계단 사진이 견적서에 안 나옴).
   같은 구역 다른 품목에 넣은 사진은 빼고, 남는 게 없으면 구역 사진 전부 */
function 자동사진(l) {
  if (줄사진(l.id).length) return [];
  const 구역것 = 구역사진(l.구역);
  const 다른줄 = S.줄들.filter((x) => x.구역 === l.구역 && x.id !== l.id).map((x) => x.id);
  const 남는 = 구역것.filter((p) => !(p.태그 || []).some((t) => 다른줄.indexOf(t) >= 0));
  return 남는.length ? 남는 : 구역것;
}

/* ---------- 어디까지? (상가 이름은 제각각이라 넓게 본다: '양개 철문'·'계단실 문' → 문, '창틀'·'복도 창' → 창) ---------- */
const 창이름 = /창(?!고)|샤시|창호/;
function 부위들(이름) {
  const t = String(이름 || '');
  if (창이름.test(t)) return ['창틀', '창문(창짝)', '유리'];
  if (/문/.test(t)) return ['문짝', '문틀', '문틀 안쪽면'];
  return QuoteScope.부위들(t);
}
// 유리 테두리 실리콘을 정해야 하는 품목 - 창·유리
function 실리콘필요(이름) { return 창이름.test(String(이름 || '')) || /유리/.test(String(이름 || '')); }
// 견적서 줄에 싣는 { 함, 안함, 실리콘, 기타 } (QuoteScope.줄범위와 같은 모양)
function 범위(l) {
  const r = l.범위 || {};
  const 순서 = 부위들(l.이름);
  const 부위 = r.부위 || {};
  const 키들 = Object.keys(부위).sort((a, b) => (순서.indexOf(a) + 1 || 99) - (순서.indexOf(b) + 1 || 99));
  const 함 = 키들.filter((k) => 부위[k] === '함');
  const 안함 = 키들.filter((k) => 부위[k] === '안함');
  const 실리콘 = 실리콘필요(l.이름) && QuoteScope.실리콘들.indexOf(r.실리콘) >= 0 ? r.실리콘 : '';
  if (!함.length && !안함.length && !실리콘) return null;
  const out = { 함: 함, 안함: 안함 };
  if (실리콘) out.실리콘 = 실리콘;
  return out;
}

/* ---------- 화면 ---------- */

function 줄태그(l) {
  const r = 범위(l) || {};
  const H = [];
  (r.함 || []).forEach((x) => H.push('<b class="y">✅ ' + esc(x) + '</b>'));
  (r.안함 || []).forEach((x) => H.push('<b class="n">❌ ' + esc(x) + '</b>'));
  if (실리콘필요(l.이름)) {
    H.push(r.실리콘 ? '<b class="s">🧴 실리콘 ' + esc(r.실리콘) + '</b>' : '<b class="s miss">🧴 실리콘 꼭 고르기</b>');
  }
  return H.length ? '<div class="sq-tags">' + H.join('') + '</div>' : '';
}

function 그리기() {
  const W = $('#sqZones');
  const H = [];
  S.구역들.forEach((z, zi) => {
    const 줄들 = S.줄들.filter((l) => l.구역 === z);
    const 합 = 줄들.reduce((s, l) => s + 줄금액(l), 0);
    const 사진 = 구역사진(z);
    H.push('<section class="sq-zone" data-z="' + zi + '"><div class="sq-zh"><h2>' + esc(z) + '</h2>' +
      (합 ? '<span class="sq-zsum">' + won(합) + '</span>' : '') +
      '<button type="button" data-act="ren">이름</button><button type="button" data-act="del">빼기</button></div>');
    if (사진.length) {
      H.push('<div class="sq-strip">' + 사진.map((p) => '<img src="' + 썸네일.get(p.id) + '" alt="" class="' +
        ((p.태그 || []).some((t) => 줄들.some((l) => l.id === t)) ? 'used' : '') + '">').join('') + '</div>');
    }
    줄들.forEach((l) => {
      const 자동 = 자동사진(l);
      const p = 줄사진(l.id)[0] || 자동[0];
      H.push('<button type="button" class="sq-it" data-id="' + esc(l.id) + '"><div class="sq-r1">' +
        (p ? '<img src="' + 썸네일.get(p.id) + '" alt="">' : '<span class="sq-noimg">📷</span>') +
        '<span class="sq-nm">' + esc(l.이름) + '</span><span class="sq-am">' + won(줄금액(l)) + '</span></div>' +
        '<div class="sq-r2">' + esc(l.수량) + esc(l.단위) + ' × ' + won(l.단가) + '</div>' +
        (l.설명 ? '<div class="sq-r2 sq-desc">' + esc(l.설명) + '</div>' : '') +
        (자동.length ? '<div class="sq-r2 sq-auto">📷 이 구역 사진 ' + 자동.length + '장이 견적서에 같이 나갑니다</div>' : '') + 줄태그(l) + '</button>');
    });
    H.push('<button type="button" class="sq-add" data-act="add">＋ 견적 품목 적기 <small>(이름·수량·단가)</small></button></section>');
  });
  W.innerHTML = H.join('');
  W.querySelectorAll('.sq-zone').forEach((sec) => {
    const z = S.구역들[+sec.dataset.z];
    sec.querySelector('[data-act=add]').addEventListener('click', () => 품목열기(z, null));
    sec.querySelector('[data-act=ren]').addEventListener('click', () => 구역이름바꾸기(z));
    sec.querySelector('[data-act=del]').addEventListener('click', () => 구역빼기(z));
    sec.querySelectorAll('.sq-it').forEach((b) => b.addEventListener('click', () => 품목열기(z, b.dataset.id)));
  });
  $('#sqTotal').textContent = won(합계());
}

/* ---------- 구역 ---------- */
$('#sqAddZone').addEventListener('click', () => {
  const 이름 = (prompt('구역 이름 (예: 2층 회의실)') || '').trim();
  if (!이름) return;
  if (S.구역들.indexOf(이름) >= 0) { toast('이미 있는 구역입니다.'); return; }
  S.구역들.push(이름);
  저장();
  그리기();
});
function 구역이름바꾸기(z) {
  const 새 = (prompt('구역 이름 바꾸기', z) || '').trim();
  if (!새 || 새 === z) return;
  if (S.구역들.indexOf(새) >= 0) { toast('이미 있는 구역입니다.'); return; }
  S.구역들[S.구역들.indexOf(z)] = 새;
  S.줄들.forEach((l) => { if (l.구역 === z) l.구역 = 새; });
  저장();
  그리기();
}
function 구역빼기(z) {
  const 수 = S.줄들.filter((l) => l.구역 === z).length;
  if (!confirm('‘' + z + '’ 구역을 뺄까요?' + (수 ? '\n품목 ' + 수 + '개도 같이 빠집니다.' : '') + '\n(사진은 현장사진 앱에 그대로 남습니다)')) return;
  S.구역들 = S.구역들.filter((x) => x !== z);
  S.줄들 = S.줄들.filter((l) => l.구역 !== z);
  저장();
  그리기();
}

/* ---------- 품목 넣기·고치기 ---------- */
let 편집 = null;      // { 구역, 줄(사본), 새것 }

function 품목열기(z, id) {
  const 있던 = id && S.줄들.find((l) => l.id === id);
  편집 = {
    구역: z,
    새것: !있던,
    줄: 있던 ? JSON.parse(JSON.stringify(있던)) : { id: 새ID(), 구역: z, 이름: '', 수량: 1, 단위: '짝', 단가: 0, 범위: { 부위: {} } },
    넣은사진: [],      // 새 품목에서 이번에 넣은 사진 (닫기로 취소하면 다시 뺀다)
  };
  if (!편집.줄.범위) 편집.줄.범위 = { 부위: {} };
  if (!편집.줄.범위.부위) 편집.줄.범위.부위 = {};
  $('#sqSheetTitle').textContent = z + ' · ' + (있던 ? '품목 고치기' : '품목 더하기');
  $('#sqItName').value = 편집.줄.이름;
  $('#sqItQty').value = 편집.줄.수량;
  $('#sqItPrice').value = 편집.줄.단가 ? Number(편집.줄.단가).toLocaleString('ko-KR') : '';
  $('#sqItDesc').value = 편집.줄.설명 || '';
  $('#sqItDel').hidden = !있던;
  $('#sqItSave').textContent = 있던 ? '고치기' : '넣기';
  시트그리기();
  $('#sqBack').hidden = false;
  $('#sqSheet').hidden = false;
  if (!있던) setTimeout(() => $('#sqItName').focus(), 50);
}

function 시트그리기() {
  const l = 편집.줄;
  // 전에 쓴 이름
  const N = $('#sqNames');
  N.innerHTML = 이름목록().slice(0, 18).map((n) => '<button type="button"' + (n === l.이름 ? ' class="on"' : '') + '>' + esc(n) + '</button>').join('');
  N.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    l.이름 = b.textContent;
    $('#sqItName').value = l.이름;
    시트그리기();
  }));
  // 단위
  const U = $('#sqUnits');
  U.innerHTML = 단위들.map((u) => '<button type="button"' + (u === l.단위 ? ' class="on"' : '') + '>' + u + '</button>').join('');
  U.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { l.단위 = b.textContent; 시트그리기(); }));
  금액글();
  부위그리기();
  실리콘그리기();
  시트사진그리기();
}

function 금액글() {
  const l = 편집.줄;
  l.수량 = Number($('#sqItQty').value) || 0;
  l.단가 = 숫자($('#sqItPrice').value);
  $('#sqItAmt').textContent = l.수량 && l.단가 ? l.수량 + l.단위 + ' × ' + won(l.단가) + ' = ' + won(줄금액(l)) : '';
}

function 부위그리기() {
  const l = 편집.줄;
  const 부위 = l.범위.부위;
  const 이름들 = 부위들(l.이름);
  Object.keys(부위).forEach((k) => { if (이름들.indexOf(k) < 0) 이름들.push(k); });
  const P = $('#sqParts');
  P.innerHTML = 이름들.map((k) => {
    const v = 부위[k] || '';
    return '<button type="button" data-k="' + esc(k) + '" class="' + (v === '함' ? 'y' : v === '안함' ? 'n' : '') + '">' +
      (v === '함' ? '✅ ' : v === '안함' ? '❌ ' : '') + esc(k) + '</button>';
  }).join('') + '<button type="button" class="more">＋ 직접 적기</button>';
  P.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k;
    const 다음 = QuoteScope.다음상태(부위[k] || '');
    // 직접 적은 부위는 '안 정함' 으로 돌아가면 지운다 (목록이 쌓이지 않게)
    if (!다음 && 부위들(l.이름).indexOf(k) < 0) delete 부위[k];
    else if (다음) 부위[k] = 다음; else delete 부위[k];
    부위그리기();
  }));
  P.querySelector('.more').addEventListener('click', () => {
    const k = (prompt('부위 / 안 하는 것 (예: 손잡이·도어락, 문틀 안쪽)') || '').trim();
    if (!k) return;
    부위[k] = 부위[k] || '안함';
    부위그리기();
  });
}

function 실리콘그리기() {
  const l = 편집.줄;
  const 필요 = 실리콘필요(l.이름);
  $('#sqSilWrap').hidden = !필요;
  if (!필요) return;
  const G = $('#sqSil');
  G.innerHTML = QuoteScope.실리콘들.map((v) => '<button type="button"' + (l.범위.실리콘 === v ? ' class="on"' : '') + '>' + v + '</button>').join('');
  G.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { l.범위.실리콘 = b.textContent; 실리콘그리기(); }));
}

function 시트사진그리기() {
  const l = 편집.줄;
  const 목록 = 구역사진(편집.구역);
  const G = $('#sqPhotos');
  if (!목록.length) {
    G.innerHTML = '<p class="sq-nophoto">이 구역 사진이 없습니다. 현장사진 앱에서 이 구역으로 찍으면 여기 나옵니다.</p>';
    return;
  }
  G.innerHTML = 목록.map((p) => {
    const 들어감 = (p.태그 || []).indexOf(l.id) >= 0;
    const 네모 = QuotePhotos.사각목록(p.표시 && p.표시[l.id]).length;
    return '<button type="button" class="ph' + (들어감 ? ' on' : '') + '" data-p="' + p.id + '"><img src="' + 썸네일.get(p.id) + '" alt="">' +
      '<i>' + (들어감 ? (네모 ? '네모 ' + 네모 : '넣음') : '＋') + '</i></button>';
  }).join('');
  G.querySelectorAll('.ph').forEach((b) => b.addEventListener('click', () => 표시열기(사진들.find((p) => p.id === +b.dataset.p))));
}

$('#sqItName').addEventListener('input', () => {
  편집.줄.이름 = $('#sqItName').value.trim();
  부위그리기();
  실리콘그리기();
  $('#sqNames').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent === 편집.줄.이름));
});
$('#sqItQty').addEventListener('input', 금액글);
$('#sqItPrice').addEventListener('input', () => {
  const n = 숫자($('#sqItPrice').value);
  $('#sqItPrice').value = n ? n.toLocaleString('ko-KR') : '';
  금액글();
});

async function 사진에서빼기(p, id) {
  const 남은 = (p.태그 || []).filter((t) => t !== id);
  try {
    await PDB.표시저장(p.id, id, null);
    await PDB.태그저장(p.id, 남은);
  } catch (e) { /* 다음에 다시 */ }
  p.태그 = 남은;
  if (p.표시) delete p.표시[id];
}

function 시트닫기() {
  $('#sqBack').hidden = true;
  $('#sqSheet').hidden = true;
  편집 = null;
}
$('#sqItCancel').addEventListener('click', async () => {
  // 새 품목을 안 넣고 닫으면 이번에 넣은 사진도 뺀다 - 없는 품목에 사진이 붙어 남지 않게
  if (편집 && 편집.새것) for (const p of 편집.넣은사진) await 사진에서빼기(p, 편집.줄.id);
  시트닫기();
  그리기();
});
$('#sqBack').addEventListener('click', () => { if (!$('#sqDone').hidden) $('#sqDoneClose').click(); else if (!$('#sqVSheet').hidden) 업체창닫기(); else $('#sqItCancel').click(); });

$('#sqItSave').addEventListener('click', () => {
  const l = 편집.줄;
  l.이름 = $('#sqItName').value.trim();
  l.설명 = $('#sqItDesc').value.trim();
  금액글();
  if (!l.이름) { toast('품목 이름을 적어 주세요.'); $('#sqItName').focus(); return; }
  if (!l.수량) { toast('수량을 넣어 주세요.'); $('#sqItQty').focus(); return; }
  if (!l.단가 && !confirm('단가가 0원입니다. 이대로 넣을까요?')) return;
  l.구역 = 편집.구역;
  const i = S.줄들.findIndex((x) => x.id === l.id);
  if (i >= 0) S.줄들[i] = l; else S.줄들.push(l);
  이름기억(l.이름);
  저장();
  시트닫기();
  그리기();
});

$('#sqItDel').addEventListener('click', async () => {
  const l = 편집.줄;
  if (!confirm('‘' + (l.이름 || '이 품목') + '’ 을 뺄까요?')) return;
  for (const p of 줄사진(l.id)) await 사진에서빼기(p, l.id);
  S.줄들 = S.줄들.filter((x) => x.id !== l.id);
  저장();
  시트닫기();
  그리기();
});

/* ---------- 사진 네모 ---------- */
let 표시 = null;   // { 사진, id, 네모들, 안함, 그림url }

async function 표시열기(p) {
  if (!p || !편집) return;
  const id = 편집.줄.id;
  // 누르면 바로 이 품목에 넣는다 (네모 없이 사진만 보여 줘도 된다)
  if ((p.태그 || []).indexOf(id) < 0) {
    const 태그 = (p.태그 || []).concat(id);
    try { await PDB.태그저장(p.id, 태그); } catch (e) { toast('사진을 넣지 못했습니다.'); return; }
    p.태그 = 태그;
    if (편집.새것) 편집.넣은사진.push(p);
  }
  표시 = { 사진: p, id: id, 네모들: QuotePhotos.사각목록(p.표시 && p.표시[id]).map((b) => Object.assign({}, b)), 안함: false, 그림url: URL.createObjectURL(p.blob || p.thumb) };
  $('#sqMarkTitle').textContent = (편집.줄.이름 || '이 품목') + ' 표시하기';
  $('#sqMarkNo').classList.remove('on');
  const img = $('#sqMarkImg');
  img.onload = 네모그리기;
  img.src = 표시.그림url;
  $('#sqMark').hidden = false;
}

function 그림칸() {
  const img = $('#sqMarkImg'), wrap = $('#sqMarkWrap');
  const a = img.getBoundingClientRect(), b = wrap.getBoundingClientRect();
  return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height, 화면x: a.left, 화면y: a.top };
}
function 네모그리기(임시) {
  if (!표시) return;
  const c = 그림칸();
  const B = $('#sqMarkBoxes');
  B.style.left = c.x + 'px'; B.style.top = c.y + 'px'; B.style.width = c.w + 'px'; B.style.height = c.h + 'px';
  B.innerHTML = 표시.네모들.concat(임시 && 임시.w ? [임시] : []).map((s) =>
    '<div class="sq-box' + (s.안함 ? ' no' : '') + '" style="left:' + s.x * 100 + '%;top:' + s.y * 100 + '%;width:' + s.w * 100 + '%;height:' + s.h * 100 + '%"></div>').join('');
}
(function 끌기() {
  const wrap = $('#sqMarkWrap');
  let 시작 = null;
  const 점 = (e) => {
    const c = 그림칸();
    return { x: Math.min(1, Math.max(0, (e.clientX - c.화면x) / c.w)), y: Math.min(1, Math.max(0, (e.clientY - c.화면y) / c.h)) };
  };
  const 네모 = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y), 안함: 표시.안함 || undefined });
  wrap.addEventListener('pointerdown', (e) => {
    if (!표시) return;
    시작 = 점(e);
    try { wrap.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
  });
  wrap.addEventListener('pointermove', (e) => { if (시작) 네모그리기(네모(시작, 점(e))); });
  const 끝 = (e) => {
    if (!시작) return;
    const s = 네모(시작, 점(e));
    시작 = null;
    if (s.w > 0.02 && s.h > 0.02) {
      if (!s.안함) delete s.안함;
      표시.네모들.push(s);
    }
    네모그리기();
  };
  wrap.addEventListener('pointerup', 끝);
  wrap.addEventListener('pointercancel', () => { 시작 = null; 네모그리기(); });
})();
window.addEventListener('resize', () => 네모그리기());

$('#sqMarkNo').addEventListener('click', () => {
  표시.안함 = !표시.안함;
  $('#sqMarkNo').classList.toggle('on', 표시.안함);
  toast(표시.안함 ? '이제 끄는 네모는 ✕ 안 하는 곳입니다' : '보통 네모로 돌아왔습니다');
});
$('#sqMarkUndo').addEventListener('click', () => { 표시.네모들.pop(); 네모그리기(); });
function 표시닫기() {
  if (표시 && 표시.그림url) URL.revokeObjectURL(표시.그림url);
  표시 = null;
  $('#sqMark').hidden = true;
  if (편집) 시트사진그리기();
}
$('#sqMarkClose').addEventListener('click', 표시닫기);
$('#sqMarkSave').addEventListener('click', async () => {
  const p = 표시.사진, id = 표시.id, 네모들 = 표시.네모들.slice();
  try { await PDB.표시저장(p.id, id, 네모들.length ? 네모들 : null); } catch (e) { toast('표시를 저장하지 못했습니다.'); return; }
  p.표시 = p.표시 || {};
  if (네모들.length) p.표시[id] = 네모들; else delete p.표시[id];
  표시닫기();
  toast(네모들.length ? '표시했습니다' : '사진만 넣었습니다');
});
$('#sqMarkOff').addEventListener('click', async () => {
  const p = 표시.사진;
  await 사진에서빼기(p, 표시.id);
  if (편집) 편집.넣은사진 = 편집.넣은사진.filter((x) => x !== p);
  표시닫기();
  toast('이 품목에서 사진을 뺐습니다');
});

/* ---------- 메모·이름 ---------- */
$('#sqName').addEventListener('input', () => { S.현장명 = $('#sqName').value; 저장(); });
$('#sqMemo').addEventListener('input', () => { S.메모 = $('#sqMemo').value; 저장(); });
$('#sqVat').addEventListener('change', () => { S.부가세별도 = $('#sqVat').checked; 저장(); });
$('#sqReset').addEventListener('click', () => {
  if (!S.줄들.length) { toast('비울 품목이 없습니다.'); return; }
  if (!confirm('이 상가 견적의 품목 ' + S.줄들.length + '개를 다 지울까요?\n(사진은 현장사진 앱에 남습니다)')) return;
  S.줄들 = [];
  S.마지막코드 = '';
  저장();
  그리기();
});

/* ---------- 발행 ---------- */
// 견적서 줄: 단가는 싣지 않는다 (견적서엔 수량·금액만 - 사장님 12/15)
function 라인들() {
  const out = [];
  S.구역들.forEach((z) => S.줄들.filter((l) => l.구역 === z).forEach((l) => {
    const r = 범위(l);
    const 줄 = { 체크_ID: l.id, 구역: z, 품목명: l.이름, 수량: l.수량, 단위: l.단위, 표시금액: 줄금액(l), 상가: true };
    if (r) 줄.시공범위 = r;
    if (l.설명) 줄.설명 = l.설명;   // 사장님이 쓴 설명 - 견적서 품목 아래 (12/15)
    out.push(줄);
  }));
  return out;
}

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
function 링크(코드) {
  const p = new URLSearchParams();
  if (S.현장명) p.set('n', b64u(S.현장명));
  const a = 코드 === S.마지막코드 && S.발행시각 ? 발행a(S.발행시각) : '';
  if (a) p.set('a', a);
  const qs = p.toString();
  return location.origin + '/q/' + 코드 + (qs ? '?' + qs : '');
}

$('#sqPublish').addEventListener('click', async () => {
  const L = 라인들();
  if (!L.length) { toast('품목이 없습니다. ＋ 견적 품목 적기 로 넣어 주세요.'); return; }
  if (!S.현장명.trim()) { toast('현장 이름을 적어 주세요.'); $('#sqName').focus(); return; }
  const 빠짐 = S.줄들.filter((l) => 실리콘필요(l.이름) && !(l.범위 && l.범위.실리콘)).map((l) => l.구역 + ' ' + l.이름);
  if (빠짐.length) { alert('창 품목의 유리 테두리 실리콘을 정해 주세요.\n(그대로 둠 / 떼고 새로 쏨 / 유리 없음)\n\n' + 빠짐.join('\n')); return; }
  const 영 = L.filter((l) => !l.표시금액);
  if (영.length && !confirm('금액이 0원인 품목이 ' + 영.length + '개 있습니다: ' + 영.map((l) => l.품목명).join(', ') + '\n이대로 발행할까요?')) return;
  const 앞 = S.마지막코드 && confirm('앞에 낸 견적서(/q/' + S.마지막코드 + ')를 고친 것인가요?\n\n확인 = 앞 견적서에 ‘고친 견적이 있어요’ 표시\n취소 = 따로 새 견적')
    ? S.마지막코드 : '';
  const btn = $('#sqPublish');
  btn.disabled = true;
  btn.textContent = '발행 중…';
  const 총 = L.reduce((s, l) => s + l.표시금액, 0);
  try {
    const res = await fetch(SQ.publishUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({
        현장명: S.현장명.trim(),
        라인들: L,
        소계: 총, 총액: 총, 절삭단위: 0,
        조정_내역: [], 조정_합계율: 0, 조정내역_표시: false,
        부가세_별도표기: S.부가세별도 !== false,
        메모: S.메모 || '',
      }, S.업체 && S.업체.id ? { 현장관리_거래처ID: S.업체.id, 현장관리_거래처명: S.업체.이름 } : {}, 앞 ? { 앞견적코드: 앞 } : {})),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if (!j || !j.견적코드) throw new Error('견적코드 없음');
    if (S.마지막코드 && S.마지막코드 !== j.견적코드) S.지난코드들 = (S.지난코드들 || []).concat(S.마지막코드).slice(-20);
    S.마지막코드 = j.견적코드;
    S.발행시각 = Date.now();
    저장();
    발행됨(j.견적코드, L);
  } catch (e) {
    toast('발행하지 못했습니다. 통신 상태를 확인해 주세요.');
  } finally {
    btn.disabled = false;
    btn.textContent = '견적서 발행';
  }
});

let 지금코드 = '';
let 실패목록 = [];
function 발행됨(코드, L) {
  지금코드 = 코드;
  $('#sqDoneMsg').textContent = '발행했습니다. 사진이 다 올라간 뒤에 링크를 보내세요.';
  $('#sqLink').textContent = 링크(코드).replace(/\?.*/, '');
  $('#sqBack').hidden = false;
  $('#sqDone').hidden = false;
  const ids = new Set(L.map((l) => l.체크_ID));
  const 목록 = QuotePhotos.올릴사진목록(사진들).filter((it) => ids.has(it.체크_ID));
  S.줄들.filter((l) => ids.has(l.id)).forEach((l) => {
    자동사진(l).forEach((p, i) => 목록.push({ 사진: p, 체크_ID: l.id, 사각들: [], 파일명: l.id + (i ? '__' + (i + 1) : '') + '.jpg' }));
  });
  사진올리기(목록);
}

async function 한장올리기(it) {
  let 마지막 = null;
  for (let 시도 = 1; 시도 <= 3; 시도++) {
    try {
      const 구운것 = await QuotePhotos.표시박은사진(it.사진.blob, it.사각들);
      if (!구운것) throw new Error('사진을 만들지 못했습니다');
      const res = await fetch(SQ.photoUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 견적코드: 지금코드, 체크_ID: it.체크_ID, 파일명: it.파일명, 이미지: await QuotePhotos.base64로(구운것) }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return;
    } catch (e) {
      마지막 = e;
      if (시도 < 3) await new Promise((r) => setTimeout(r, 시도 * 1500));
    }
  }
  throw 마지막;
}

async function 사진올리기(목록) {
  const U = $('#sqUp');
  실패목록 = [];
  if (!목록.length) { U.className = 'sq-up ok'; U.textContent = '올릴 사진이 없습니다. 바로 보내도 됩니다.'; return; }
  for (let i = 0; i < 목록.length; i++) {
    U.className = 'sq-up';
    U.textContent = '사진 올리는 중… ' + (i + 1) + '/' + 목록.length;
    try { await 한장올리기(목록[i]); } catch (e) { 실패목록.push(목록[i]); }
  }
  if (!실패목록.length) {
    U.className = 'sq-up ok';
    U.textContent = '사진 ' + 목록.length + '장 다 올라갔습니다. 이제 보내세요.';
    return;
  }
  U.className = 'sq-up fail';
  U.innerHTML = '사진 ' + 실패목록.length + '장 못 올림 (전파 확인)<br><button type="button" id="sqRetry" class="sq-pub">사진 다시 올리기</button>';
  $('#sqRetry').addEventListener('click', () => 사진올리기(실패목록.slice()));
}

$('#sqCopy').addEventListener('click', async () => {
  const u = 새주소(링크(지금코드));
  try { await navigator.clipboard.writeText(u); toast('링크를 복사했습니다'); }
  catch (e) { prompt('이 링크를 복사하세요', u); }
});
$('#sqOpen').addEventListener('click', () => window.open(링크(지금코드), '_blank'));
$('#sqDoneClose').addEventListener('click', () => { $('#sqDone').hidden = true; $('#sqBack').hidden = true; });

시작();

/* ---------- 🏢 업체 선택 (12/16 사장님) ----------
   고른 업체 id 를 발행 때 현장관리_거래처ID 로 보낸다 → 거래처관리 앱(sitenote) 그 업체의 '견적요청 내역' 에 저절로 뜬다.
   업체 목록·백업키는 방문견적(quote_pro)과 같은 폰 저장 칸을 같이 쓴다 (한 번 넣은 키를 또 묻지 않는다) */
const 업체주소 = 'https://primary-production-a6fa.up.railway.app/webhook/sitenote-restore';
const 업체키LS = 'quote_pro_vendor_key_v1';
const 업체목록LS = 'quote_pro_vendors_v1';
function 업체목록() { const c = load(업체목록LS); return (c && Array.isArray(c.목록)) ? c.목록 : []; }
function 업체버튼() {
  const v = S.업체;
  const b = $('#sqVendor');
  b.textContent = v && v.이름 ? '🏢 ' + v.이름 : '🏢 업체 선택';
  b.classList.toggle('on', !!(v && v.이름));
  $('#sqVendorHint').textContent = v && v.이름 ? '발행하면 이 업체의 ‘견적요청 내역’에 들어갑니다' : '고르면 거래처관리 앱 그 업체의 ‘견적요청 내역’에 들어갑니다';
}
function 업체목록그리기() {
  const 지금 = (S.업체 && S.업체.id) || '';
  $('#sqVList').innerHTML = 업체목록().map((c) =>
    '<button type="button" data-id="' + esc(c.id) + '" class="' + (c.id === 지금 ? 'on' : '') + '">' + esc(c.이름) + '</button>').join('');
}
async function 업체받기(키) {
  $('#sqVStatus').textContent = '업체 목록을 받는 중…';
  try {
    const res = await fetch(업체주소 + '?key=' + encodeURIComponent(키));
    if (res.status === 401) throw new Error('키틀림');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const 목록 = ((j && j.clients) || []).filter((c) => c && c.id && String(c.name || '').trim()).map((c) => ({
      id: c.id, 이름: String(c.name).trim(), 주의사항: String(c.quoteNote || '').trim(),
      필름단가: String(c.filmPrice || '').trim(), 인건비단가: String(c.laborPrice || '').trim(), 순서: Number(c.order) || 0,
    })).sort((a, b) => a.순서 - b.순서 || a.이름.localeCompare(b.이름, 'ko'));
    const 옛 = load(업체목록LS) || {};
    save(업체목록LS, { 받은시각: Date.now(), 목록: 목록, 현장: Array.isArray(옛.현장) ? 옛.현장 : [] });
    save(업체키LS, 키);
    $('#sqVKeyWrap').hidden = true;
    $('#sqVStatus').textContent = 목록.length ? '업체 ' + 목록.length + '곳' : '거래처관리 앱에 등록된 업체가 없습니다.';
    업체목록그리기();
  } catch (e) {
    if (e && e.message === '키틀림') {
      $('#sqVKeyWrap').hidden = false;
      $('#sqVStatus').textContent = '백업키가 맞지 않습니다. 거래처관리 앱 ⚙ 설정의 백업키를 넣어 주세요.';
    } else {
      $('#sqVStatus').textContent = 업체목록().length ? '지금은 연결이 안 돼 저장해 둔 목록으로 보여줍니다.' : '업체 목록을 받지 못했습니다. 인터넷 상태를 보고 다시 열어 주세요.';
    }
  }
}
function 업체창닫기() { $('#sqVSheet').hidden = true; $('#sqBack').hidden = true; }
$('#sqVendor').addEventListener('click', () => {
  $('#sqBack').hidden = false;
  $('#sqVSheet').hidden = false;
  업체목록그리기();
  const 키 = load(업체키LS) || '';
  if (!키) {
    $('#sqVKeyWrap').hidden = false;
    $('#sqVStatus').textContent = '거래처관리 앱 ⚙ 설정에 적어 둔 백업키를 한 번만 넣어 주세요.';
    return;
  }
  $('#sqVKeyWrap').hidden = true;
  업체받기(키);
});
$('#sqVKeyGo').addEventListener('click', () => { const k = $('#sqVKey').value.trim(); if (k) 업체받기(k); });
$('#sqVList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  const c = 업체목록().find((x) => x.id === b.dataset.id);
  if (!c) return;
  S.업체 = { id: c.id, 이름: c.이름 };
  저장();
  업체버튼();
  업체창닫기();
  toast('‘' + c.이름 + '’ 업체로 잡았습니다');
});
$('#sqVNone').addEventListener('click', () => { S.업체 = null; 저장(); 업체버튼(); 업체창닫기(); });
$('#sqVClose').addEventListener('click', 업체창닫기);
