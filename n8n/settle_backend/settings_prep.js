// 설정 저장 요청을 Airtable REST 호출 목록으로 바꾼다. 갈래(Switch)를 안 쓰고 한 줄로 흐르게
// 하려는 것 - 갈래마다 Respond를 두면 첫 갈래만 응답하고, 안 실행된 갈래를 $()로 참조하면 빈 값이 된다.
const b = $input.first().json.body || $input.first().json;
const BASE = 'appV2Qy61YVhyRkZV';
const A = 'https://api.airtable.com/v0/' + BASE + '/';
const T = { 단가표: 'tblK8iuAM1tx9pXut', 시공품목: 'tblMtHcdFKtyWOhn3', 회사정보: 'tblLVFq8PQvQfEebJ' };
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
const isRec = (id) => /^rec[A-Za-z0-9]{14}$/.test(String(id || ''));
const num = (v, d) => (v === '' || v == null || isNaN(Number(v))) ? d : Number(v);

const 단가필드 = (r) => {
  const f = {};
  if (r.항목명 != null) f.항목명 = String(r.항목명).trim();
  if (r.구분 != null) f.구분 = String(r.구분);
  if (r.단가 != null) f.단가 = Math.round(num(r.단가, 0));
  if (r.순서 != null) f.순서 = Math.round(num(r.순서, 999));
  if (r.사용여부 != null) f.사용여부 = !!r.사용여부;
  return f;
};

const reqs = [];
const p = b.단가표 || {};
const creates = (p.create || []).filter(r => r && String(r.항목명 || '').trim());
const updates = (p.update || []).filter(r => r && isRec(r.id));
const deletes = (p.delete || []).filter(isRec);
const items = (b.품목소모량 || []).filter(r => r && isRec(r.id));

chunk(creates, 10).forEach(c => reqs.push({ method: 'POST', url: A + T.단가표,
  body: { records: c.map(r => ({ fields: 단가필드(r) })), typecast: true } }));
chunk(updates, 10).forEach(c => reqs.push({ method: 'PATCH', url: A + T.단가표,
  body: { records: c.map(r => ({ id: r.id, fields: 단가필드(r) })), typecast: true } }));
chunk(deletes, 10).forEach(c => reqs.push({ method: 'DELETE',
  url: A + T.단가표 + '?' + c.map(id => 'records%5B%5D=' + id).join('&'), body: null }));
chunk(items, 10).forEach(c => reqs.push({ method: 'PATCH', url: A + T.시공품목,
  body: { records: c.map(r => ({ id: r.id, fields: {
    자재소모량: (r.자재소모량 === '' || r.자재소모량 == null) ? null : Math.round(num(r.자재소모량, 0) * 10) / 10,
    길이입력: !!r.길이입력 } })) } }));

// 바꿀 게 하나도 없으면 무해한 GET 하나를 흘려보내 응답 노드까지 도달하게 한다
// (Code가 0건을 내면 뒤 노드가 실행되지 않아 웹훅이 응답 없이 끝난다)
if (!reqs.length) reqs.push({ method: 'GET', url: A + T.회사정보 + '?maxRecords=1', body: null, noop: true });

return reqs.map(r => ({ json: r }));
