// 모양_추가 › 저장준비: 새 모양을 Airtable 모양목록 에 넣거나(새로) 고치거나(id) 숨긴다(숨김:true).
// 분류 '설정' = 고르기 창에서 숨긴 이름들 한 줄 (설계 = { 숨김: { 문: [], 샤시: [], 가구: [], 손잡이: [] } })
// 받는 것: { id?, 이름, 분류, 묶음, 배율, 설명, 작업설명: [글], 설계, 숨김? }
const b = $input.first().json.body || {};
const 글 = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
const id = /^rec[A-Za-z0-9]{14}$/.test(String(b.id || '')) ? b.id : '';
if (b.숨김 && id) return [{ json: { method: 'PATCH', url: id, body: { fields: { 숨김: true } } } }];
const 이름 = 글(b.이름, 20);
const 분류 = ['문', '샤시', '가구', '손잡이', '설정'].includes(b.분류) ? b.분류 : '';
if (!이름 || !분류 || !b.설계 || typeof b.설계 !== 'object') throw new Error('이름·분류·설계 가 필요합니다');
const 설계 = JSON.stringify(b.설계);
if (설계.length > 4000) throw new Error('설계가 너무 깁니다');
const fields = {
  이름, 분류, 묶음: 글(b.묶음, 20), 설명: 글(b.설명, 24), 설계,
  작업설명: (Array.isArray(b.작업설명) ? b.작업설명 : []).map((x) => 글(x, 40)).filter(Boolean).slice(0, 6).join('\n'),
  배율: Math.max(1, Math.min(2, Math.round((Number(b.배율) || 1) * 100) / 100)),
};
if (!id) fields.만든때 = new Date().toISOString();
return [{ json: { method: id ? 'PATCH' : 'POST', url: id, body: { fields, typecast: true } } }];
