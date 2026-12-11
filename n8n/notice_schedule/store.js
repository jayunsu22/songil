// 공지_예약 › 예약함: 앱 📢 공지 문자 [⏰ 예약] (사장님 12/11) — POST notice-schedule (사장님 열쇠).
// add { siteId, title, text, at(ms), scope, to:[{name, phone}] } → 저장 / list { siteId } → 그 현장 예약(기다림·보냄 14일) / cancel { id }
// 정한 시각이 되면 '1분마다' 쪽이 film-order(sendTo) 로 사장님 폰 문자를 한 명씩 보낸다.
const body = $input.first().json.body || {};
const sd = $getWorkflowStaticData('global');
const now = Date.now();
const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
sd.items = (sd.items || []).filter((x) => x.state === 'wait' || x.state === 'sending' || now - (x.doneAt || x.at) < 14 * 864e5).slice(-300);
const view = (x) => ({ id: x.id, siteId: x.siteId, at: x.at, scope: x.scope, text: x.text, state: x.state, names: x.to.map((t) => t.name), res: x.res || [], doneAt: x.doneAt || 0 });
const act = s(body.action, 10);
if (act === 'add') {
  const at = Number(body.at);
  const to = (Array.isArray(body.to) ? body.to : []).map((t) => ({ name: s(t && t.name, 20), phone: s(t && t.phone, 20).replace(/[^0-9+]/g, '') }))
    .filter((t) => t.name && t.phone.length >= 9).slice(0, 30);
  const siteId = s(body.siteId, 40), text = s(body.text, 1500);
  if (!siteId || !text || !to.length) return [{ json: { ok: false, error: '현장·문구·받는 사람이 필요해요' } }];
  if (!(at > now - 60e3) || at > now + 60 * 864e5) return [{ json: { ok: false, error: '예약 시각이 지났거나 너무 멀어요' } }];
  const x = { id: 'ns' + now.toString(36) + Math.random().toString(36).slice(2, 5), siteId, title: s(body.title, 100), text, at, scope: s(body.scope, 30), to, state: 'wait', created: now };
  sd.items.push(x);
  return [{ json: { ok: true, item: view(x) } }];
}
if (act === 'cancel') {
  const x = sd.items.find((i) => i.id === s(body.id, 40));
  if (!x) return [{ json: { ok: false, error: '없는 예약' } }];
  if (x.state !== 'wait') return [{ json: { ok: false, error: '이미 보내는 중이거나 보냄' } }];
  x.state = 'cancel'; x.doneAt = now;
  return [{ json: { ok: true, item: view(x) } }];
}
const siteId = s(body.siteId, 40);
return [{ json: { ok: true, now, items: sd.items.filter((x) => !siteId || x.siteId === siteId).sort((a, b) => a.at - b.at).map(view) } }];
