const F = (r) => (r && r.fields) ? Object.assign({ id: r.id }, r.fields) : (r || {});
const q = F($('Q 정산견적 조회').first().json || {});
if (!q.견적코드) return [{ json: { error: 'not found' } }];

let 스냅샷 = {};
try { 스냅샷 = JSON.parse(q.스냅샷 || '{}'); } catch (e) { 스냅샷 = {}; }

const co = F(($('Q 회사정보 조회').first() || { json: {} }).json || {});

// 현장 링크 필드에서 현장 레코드ID 를 꺼낸다 - 견적서에 시공사진 갤러리(/g/<ID>) 버튼을 붙이기 위함.
// Airtable 링크 필드는 보통 ['rec…'] 이지만 [{id:'rec…'}] 로 오는 경로도 있어 둘 다 받는다.
const 링크 = Array.isArray(q.현장) ? q.현장[0] : null;
const 현장ID = (링크 && typeof 링크 === 'object') ? (링크.id || '') : String(링크 || '');

return [{ json: {
  견적코드: q.견적코드,
  현장ID: /^rec[A-Za-z0-9]{14}$/.test(현장ID) ? 현장ID : '',
  현장명: q.현장명 || '',
  발행일시: q.발행일시 || '',
  스냅샷,
  총액: q.총액 || 0,
  부가세_별도표기: !!q.부가세_별도표기,
  메모: q.메모 || '',
  회사정보: { 업체명: co.업체명 || '섬세한손길', 대표전화: co.대표전화 || '', 홈페이지주소: co.홈페이지주소 || '' },
} }];
