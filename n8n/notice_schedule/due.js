// 공지_예약 › 때됨: 1분마다 — 시각이 된 예약을 '보내는 중' 으로 바꾸고 받는 사람마다 한 줄 (다음 노드가 film-order sendTo 로 문자)
const sd = $getWorkflowStaticData('global');
const now = Date.now();
sd.items = sd.items || [];
// 보내는 중에 멈춘 것 (10분) — 다시 보내지 않고 실패로 적는다 (두 번 가는 것보다 낫다)
sd.items.forEach((x) => { if (x.state === 'sending' && now - (x.sendAt || 0) > 10 * 60e3) { x.state = 'done'; x.doneAt = now; x.res = x.to.map((t) => ({ name: t.name, ok: false, why: '보내다 멈춤 — 직접 확인해 주세요' })); } });
const out = [];
sd.items.filter((x) => x.state === 'wait' && x.at <= now).slice(0, 5).forEach((x) => {
  x.state = 'sending'; x.sendAt = now;
  x.to.forEach((t) => out.push({ json: { rid: x.id, who: t.name, siteId: x.siteId, name: x.title, text: x.text, sendTo: { label: t.name, phone: t.phone } } }));
});
return out;
