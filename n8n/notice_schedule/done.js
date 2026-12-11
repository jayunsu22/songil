// 공지_예약 › 결과적기: film-order 답을 예약에 적는다 (받는 사람마다 ok/why) → 보냄
const sd = $getWorkflowStaticData('global');
const now = Date.now();
const asked = $('때됨').all();
const got = $input.all();
const byId = {};
asked.forEach((a, i) => {
  const r = (got[i] && got[i].json) || {};
  const ok = !!r.ok;
  (byId[a.json.rid] = byId[a.json.rid] || []).push({ name: a.json.who, ok, why: ok ? '' : String((typeof r.error === 'string' ? r.error : r.error && r.error.message) || '못 보냄').slice(0, 80) });
});
(sd.items || []).forEach((x) => { if (byId[x.id]) { x.res = byId[x.id]; x.state = 'done'; x.doneAt = now; } });
return [{ json: { ok: true, n: Object.keys(byId).length } }];
