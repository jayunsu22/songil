// 업무일정표 › 실행: 오후 5시(보고서 만들기, 11/5 저녁 7시에서 당김) · 낮 12시(내일 작업자 안내 문자) · 오전 9시(결재한 일 하기) · 시험용 make 요청. Airtable 백업을 읽은 뒤 온다.
let which = '';
for (const n of ['오후5시', '낮12시', '아침9시']) { try { if ($(n).isExecuted) which = n; } catch (e) { /* 없음 */ } }
const data = backup();
const today = todayKST();
let req = {};
try { req = $('보고서요청').first().json.body || {}; } catch (e) { req = {}; }
const sendNow = !which && req.action === 'decide';   // 오늘 ❓ 카드를 9시 뒤에 [진행해] (api.js askNow)
// 📨 앱에서 현장을 저장하면 (11/11): 낮 12시가 지났으면 그 현장 내일 작업자 중 아직 안내를 못 받은 사람에게 바로. 12시 전이면 12시에 같이 간다
const workerNow = !which && req.action === 'workerNow';
if (workerNow && new Date(now + 9 * 3600e3).getUTCHours() < 12) { out.resp = { ok: true, later: true, sent: [] }; return finish(); }
if (which === '낮12시' || workerNow) {
  // 내일 일하는 작업자에게 현장 안내 (사장님 11/5: 전날 낮 12시, 결재 없이). 같은 현장을 이어서 하는 날은 안 보낸다 (Share.workerNotices)
  sd.workerSent = sd.workerSent || {};
  Object.keys(sd.workerSent).forEach((k) => { if (now - sd.workerSent[k] > 14 * 864e5) delete sd.workerSent[k]; });
  const sent = [], noPhone = [], thin = {}, pickup = [];
  const onlySite = workerNow ? String(req.siteId || '') : '';
  for (const w of Share.workerNotices(data.sites, data.settings, today)) {
    if (onlySite && w.siteId !== onlySite) continue;
    const k = w.siteId + '|' + w.date + '|' + w.name;
    if (sd.workerSent[k]) continue;
    if (w.pickup) {   // 🚗 사장님 차로 같이 가는 사람 (11/8) — 문자 대신 사장님께 전화하라고만
      sd.workerSent[k] = now;
      pickup.push(w.name + ' · ' + w.title);
      out.fills.push({ siteId: w.siteId, kind: 'log', room: '작업자 안내', title: w.name + '님은 픽업 — 전화로 만날 시간·장소 정하세요', detail: w.title });
      continue;
    }
    if (!w.phone) { noPhone.push(w.name + ' · ' + w.title); continue; }
    sd.workerSent[k] = now;
    out.sms.push({ phone: e164(w.phone), text: w.text });
    out.watch.push({ phone: w.phone, name: w.name, siteId: w.siteId, siteName: w.title, fill: false, keys: [] });
    out.fills.push({ siteId: w.siteId, kind: 'log', room: '작업자 안내', title: w.name + '님께 내일 현장 안내 문자', detail: w.title });
    sent.push(w.name + ' · ' + w.title);
    if (w.missing.length) thin[w.title] = w.missing;
  }
  if (sent.length || noPhone.length || pickup.length) {
    const lines = ['📨 <b>내일 작업자 안내 문자' + (workerNow ? ' (저장하자마자)' : '') + '</b>'].concat(sent.map((x) => '✅ ' + esc(x)), noPhone.map((x) => '❗ 연락처 없어 못 보냄: ' + esc(x)),
      pickup.map((x) => '🚗 ' + esc(x) + ' — 픽업이라 문자 안 보냄. 전화로 만날 시간·장소 정하세요'),
      Object.keys(thin).map((t) => '❓ ' + esc(t) + ' — 빈 칸: ' + esc(thin[t].join(' · '))));
    out.notify.push({ html: true, text: lines.join('\n') });
  }
  if (workerNow) out.resp = { ok: true, sent: sent.map((x) => x.split(' · ')[0]), noPhone: noPhone.map((x) => x.split(' · ')[0]), pickup: pickup.map((x) => x.split(' · ')[0]) };
  // ⏰ 현장 앱에서 [낮 12시 자동 질문] 을 눌러 둔 현장 (2026-12-01)
  if (which === '낮12시') {
    sd.askQueue = sd.askQueue || {};
    Object.keys(sd.askQueue).forEach((id) => {
      const qd = sd.askQueue[id];
      if (!qd || qd.date > today) return;
      delete sd.askQueue[id];
      const site = data.sites.find((x) => x.id === id);
      if (!site || site.hide) return;
      const r = 질문보내기(site, null, true, '낮 12시 자동 질문');
      out.me.push({ text: (r.ok ? '📨 ' : '❗ ') + Share.titleLine(site) + '\n' + (r.ok ? '출입정보 질문 ' + r.via + ' 보냄 → ' + r.who : '자동 질문 못 보냄 — ' + r.why), url: APP_URL + '#site/' + site.id, button: '현장 열기' });
    });
  }
  return finish();
}
/* ❓ 출입정보 질문 보내기 (결재함 [진행해] · 현장 앱 [낮 12시 자동 질문] · [지금 바로]). 카톡방이 있으면 카톡(노트북), 없으면 문자.
   pick = 결재함에서 고른 사람 (없으면 정해 둔 질문 담당). force = 사장님이 직접 누른 것 — 이미 한 번 물었어도 보낸다.
   돌려주는 값 { ok, why, who, via } */
function 질문보내기(site, pick, force, 어디서) {
  const log = sd.log[today] = sd.log[today] || [];
  const title = Share.titleLine(site) + ' 출입정보 질문';
  const q = Share.askQuestion(site, data.settings);
  const to = pick || Share.askTarget(site, data.clients.find((c) => c.id === site.clientId)) || {};
  const was = sd.asked[site.id];
  if (!force && was && now - was.at < ASK_FRESH) {   // 🙋 한 번만 묻기 (11/13)
    out.fills.push({ siteId: site.id, kind: 'log', room: 어디서, title: '출입정보 질문 안 함 — 이미 한 번 물음', detail: Share.titleLine(site) + (was.who ? ' · ' + was.who : '') });
    return { ok: false, why: '이미 한 번 물었어요' };
  }
  if (!q) {
    out.fills.push({ siteId: site.id, kind: 'log', room: 어디서, title: '출입정보 질문 안 함 — 이미 다 받음', detail: Share.titleLine(site) });
    return { ok: false, why: '물을 게 없어요 (다 받았거나 묻기를 안 켬)' };
  }
  if (!to.via) {
    out.notify.push({ html: true, text: '❗ <b>출입정보 질문 못 보냄</b> · ' + esc(title) + '\n물어볼 담당자가 없습니다 — 거래처 담당자를 적어 주세요' });
    out.fills.push({ siteId: site.id, kind: 'log', room: 어디서, title: '출입정보 질문 못 보냄', detail: '담당자 없음', state: 'need' });
    return { ok: false, why: '거래처 담당자가 없어요' };
  }
  const items = Share.siteAskItems(site, data.settings);
  if (to.via === 'sms') {
    const phone = Share.phoneDigits(to.phone);
    if (phone.length < 9) {
      out.notify.push({ html: true, text: '❗ <b>출입정보 질문 못 보냄</b> · ' + esc(title) + '\n' + esc(to.name || '담당자') + ' 번호가 없습니다' });
      out.fills.push({ siteId: site.id, kind: 'log', room: 어디서, title: '출입정보 질문 못 보냄', detail: (to.name || '담당자') + ' 번호 없음', state: 'need' });
      return { ok: false, why: (to.name || '담당자') + ' 번호가 없어요' };
    }
    out.sms.push({ phone: e164(phone), text: q });
    // 답 문자가 오면 AI 가 읽어 비번·화장실·필름 칸에 (문자_답장, fill)
    out.watch.push({ phone, name: to.name || '담당자', siteId: site.id, siteName: Share.titleLine(site), client: to.client || '', fill: true, keys: items.missing,
      ask: { q, date: site.date, checks: items.checks.map((c) => ({ id: c.id, text: Share.checkText(c, site), ok: !!c.ok })) } });
  } else {
    // 카톡: 노트북(카톡 읽기)이 그 방에 보내고 답을 7일 기다린다. 방 = 담당자 카톡방 → 노트북의 거래처 방
    out.kakao.push({ action: 'add', id: 'ask' + site.id.replace(/[^A-Za-z0-9]/g, '') + today.replace(/-/g, '') + (force ? 'm' + String(now).slice(-5) : ''), room: to.kakaoRoom || '', client: to.client || '', text: q, ttl: 600,
      ask: { id: site.id, name: Share.titleLine(site), client: to.client || '', date: site.date, missing: items.missing, checks: items.checks.map((c) => ({ id: c.id, text: c.text, ok: !!c.ok })) } });
  }
  sd.asked[site.id] = { at: now, by: 어디서, via: to.via === 'sms' ? 'sms' : 'kakao', who: to.name || '' };   // 노트북이 [시작해] 를 또 안 띄우게
  out.fills.push({ siteId: site.id, kind: 'log', room: 어디서, title: '출입정보 질문 ' + (to.via === 'sms' ? '문자 보냄' : '카톡 맡김'), detail: Share.titleLine(site) + ' → ' + (to.name || '담당자') });
  log.push({ kind: 'ask', title, res: (to.name || '담당자') + ' · ' + (to.via === 'sms' ? '문자' : '카톡') });
  return { ok: true, who: to.name || '담당자', via: to.via === 'sms' ? '문자' : '카톡' };
}
// 📨 현장 앱 [지금 바로 자동 질문] (askQueue now) — 백업에서 그 현장을 읽어 바로 보낸다
if (!which && req.action === 'askQueue') {
  const site = data.sites.find((x) => x.id === String(req.siteId || ''));
  if (!site) { out.resp = { ok: false, error: '현장을 백업에서 못 찾았어요 — 앱에서 [저장] 후 다시 눌러 주세요' }; return finish(); }
  const r = 질문보내기(site, null, true, '현장 앱');
  if (sd.askQueue) delete sd.askQueue[site.id];
  out.resp = r.ok ? { ok: true, sent: true, who: r.who, via: r.via } : { ok: false, error: r.why };
  if (r.ok) out.me.push({ text: '📨 ' + Share.titleLine(site) + '\n출입정보 질문 ' + r.via + ' 보냄 → ' + r.who, url: APP_URL + '#site/' + site.id, button: '현장 열기' });
  return finish();
}
if (which === '아침9시' || sendNow) {
  // 오늘 날짜 보고서의 결재 — [진행해] 필름은 고른 담당자에게 주문 문자, 인원 모집은 여러 날 모집 시작, [내가할께]는 앱 할 일로
  const box = sd.reports[sendNow ? req.date : today];
  if (!box) return finish();
  const log = sd.log[today] = sd.log[today] || [];
  box.decisions = box.decisions || {};
  for (const it of box.rep.next) {
    if (sendNow && it.id !== req.id) continue;
    // ❓ 출입정보 질문은 9시에 혼자 나가지 않는다 (2026-12-01 사장님: 카톡으로 알려 주면 확인하고 [낮 12시 자동 질문]을 누르겠다).
    // 결재함에서 [진행해] 한 것만 여기서 나가고, 나머지는 아래에서 사장님 카톡으로 알린다
    const d = box.decisions[it.id];
    if (!d || d.doneAt) continue;
    const site = data.sites.find((s) => s.id === it.siteId);
    // 결재 뒤에 앱에서 이미 끝낸 일은 다시 하지 않는다 (11/5, 결재함에 CLEAR 로 보이는 일)
    if (d.act === 'go' && site && ((it.act === 'film' && Share.filmStageOf(site) >= 2) || (it.act === 'crew' && Share.recruitShort(site) <= 0))) { d.doneAt = now; continue; }
    if (d.act === 'go' && it.act === 'film' && site && d.to && d.to.phone) {
      const text = Share.filmOrderSms(site, !!data.settings.smsSiteName);
      if (!text) {
        out.notify.push({ html: true, text: '❗ <b>필름 주문 못 보냄</b> · ' + esc(it.title) + '\n적힌 필름 번호가 없습니다' });
        out.fills.push({ siteId: site.id, kind: 'log', room: '결재함', title: '필름 주문 못 보냄', detail: '적힌 필름 번호가 없음', state: 'need' });
        continue;
      }
      const items = Share.filmOrderText(site).split('\n').join(' · ');
      out.sms.push({ phone: e164(d.to.phone), text });
      out.fills.push({ siteId: site.id, kind: 'filmOrdered', value: items, room: d.to.label, at: today });
      out.notify.push({ html: true, text: '📨 <b>필름 주문 문자 보냄</b> (결재함)\n' + esc(Share.titleLine(site)) + '\n→ ' + esc(d.to.label) + '\n' + esc(items) });
      log.push({ kind: 'film', title: Share.titleLine(site) + ' 필름 발주 완료', res: d.to.label + ' — ' + items });
      d.doneAt = now;
    } else if (d.act === 'go' && it.act === 'crew' && site) {
      const isos = (site.days || []).map((x) => String(x.date || '')).filter(Share.isIsoDate).filter((x) => x >= today);
      const m = Share.recruitMulti(site, isos, data.sites, data.settings);
      if (!m.first.length) {
        out.notify.push({ html: true, text: '❗ <b>인원 모집 못 함</b> · ' + esc(Share.titleLine(site)) + '\n문자 보낼 사람을 아직 안 골랐거나 자리가 다 찼습니다 — 설정 › 팀원에서 고르거나 직접 구해 주세요' });
        out.fills.push({ siteId: site.id, kind: 'log', room: '결재함', title: '인원 모집 못 함', detail: '문자 보낼 사람이 없거나 자리가 다 참', state: 'need' });
      } else {
        out.crew.push({ action: 'start', siteId: site.id, siteName: Share.titleLine(site), queue: m.queue,
          days: m.days.map((x) => ({ date: x.iso, label: x.label, slots: x.slots, budget: 0, band: Share.buildRecruitText(site) })) });
        out.fills.push({ siteId: site.id, kind: 'log', room: '결재함', title: '인원 모집 시작', detail: m.days.map((x) => x.label + ' ' + x.slots + '자리').join(', ') });
        log.push({ kind: 'crew', title: Share.titleLine(site) + ' 인원 모집 시작', res: m.days.map((x) => x.label + ' ' + x.slots + '자리').join(', ') });
      }
      d.doneAt = now;
    } else if (d.act === 'go' && it.kind === 'ask' && site) {
      // ❓ 출입정보 질문 (사장님 11/5): 결재함에서 [진행해] — 고른 사람에게 카톡/문자로 질문폼 링크
      d.doneAt = now;
      질문보내기(site, d.to, false, '결재함');
      if (sd.askQueue) delete sd.askQueue[site.id];
    } else if (d.act === 'go' && it.act === 'review' && site) {
      // 👤 개인고객 시공 후 안부·후기 문자 (사장님 11/5, 결재함에서 [진행해] 한 것만)
      const cust = Share.privateCustomer(site), phone = Share.phoneDigits(cust.phone);
      d.doneAt = now;
      if (phone.length < 9) {
        out.notify.push({ html: true, text: '❗ <b>후기 문자 못 보냄</b> · ' + esc(it.title) + '\n고객 연락처가 없습니다' });
        continue;
      }
      out.sms.push({ phone: e164(phone), text: Share.reviewSms(site, data.settings) });
      out.watch.push({ phone, name: cust.name || '고객', siteId: site.id, siteName: Share.titleLine(site), fill: false, keys: [] });
      out.fills.push({ siteId: site.id, kind: 'log', room: '결재함', title: '고객 후기 문자 보냄', detail: Share.titleLine(site) });
      log.push({ kind: 'review', title: Share.titleLine(site) + ' 고객 후기 문자', res: cust.name || '고객' });
    }
  }
  // 📱 오늘 업체에 물어볼 현장 → 사장님 카톡 (현장마다 한 통, [현장 열기] → 확인하고 [⏰ 낮 12시 자동 질문])
  if (which === '아침9시') {
    box.rep.next.filter((it) => it.kind === 'ask' && !box.decisions[it.id] && !(sd.askQueue || {})[it.siteId]).slice(0, 5).forEach((it) => {
      const site = data.sites.find((x) => x.id === it.siteId);
      if (!site || site.hide) return;
      let t = '📞 오늘 업체에 물어볼 현장\n' + Share.titleLine(site) + ' (' + String(site.date || '').slice(5).replace('-', '/') + ' 시공)\n물을 것: ' + (it.res || '');
      const tail = '\n\n👉 현장을 열어 확인하고 [⏰ 낮 12시 자동 질문]';
      if (t.length + tail.length > 200) t = t.slice(0, 200 - tail.length - 1) + '…';
      out.me.push({ text: t + tail, url: APP_URL + '#site/' + site.id, button: '현장 열기' });
    });
  }
  if (sendNow) {
    out.resp = { ok: true, date: req.date, rep: box.rep, decisions: box.decisions, reports: Object.keys(sd.reports).sort().reverse(),
      inbox: (sd.inbox || []).map((x) => ({ id: x.id, kind: x.kind, room: x.room, title: x.title, quote: x.quote, cands: x.cands || [], siteId: x.siteId || '', name: x.name || '' })), asked: sd.asked };
  }
  return finish();
}
// 오후 5시 (또는 make) — 내일 업무일정표. make { base: 'YYYY-MM-DD' } 면 그날 결과 + 다음 날 예정 (샘플 '어제 결과·오늘 할 일', 11/3)
const base = /^\d{4}-\d{2}-\d{2}$/.test(req.base || '') ? req.base : today;
const rep = Share.dailyReport(data.sites, data.settings, data.tasks, base);
rep.done = rep.done.concat(sd.log[base] || []).filter((x, i, a) => a.findIndex((y) => y.title === x.title && y.res === x.res) === i);
// [완료표시] 한 일은 빼고, 오늘 보고서에서 [내가할께] 했는데 아직 남은 일은 '어제 내가할께 — 아직 안 됨' (사장님 11/3)
const prev = (sd.reports[base] || {}).decisions || {};
rep.next = rep.next.filter((n) => !sd.marks[n.id]).map((n) => ((prev[n.id] || {}).act === 'mine' ? Object.assign({}, n, { again: true }) : n));
const old = sd.reports[rep.date];
// ⏸ 멈춘 ❓ 출입정보 카드 (사장님 11/6): 다 받거나 완료·진행해 할 때까지 날마다 다시 올린다. 멈춘 채로 올라와 9시에 나가지 않는다
const carried = {}, lastAsk = {};
Object.keys(sd.reports).filter((k) => k < rep.date).sort().forEach((k) => {
  const x = sd.reports[k];
  (x.rep.next || []).forEach((n) => { if (n.kind === 'ask' && n.siteId) lastAsk[n.siteId] = (x.decisions || {})[n.id] || null; });
});
const ASK_SHORT = { pwLobby: '공동현관', pwUnit: '세대 비번', toilet: '화장실', films: '필름 번호' };
Object.keys(lastAsk).forEach((siteId) => {
  const was = lastAsk[siteId], id = 'ask:' + siteId;
  if (!was || was.act !== 'later' || sd.marks[id]) return;
  const site = data.sites.find((s) => s.id === siteId);
  if (!site || site.hide || !site.date || site.date < rep.date) return;
  const items = Share.siteAskItems(site, data.settings);
  if (!items.missing.length && !items.checks.length) return;
  carried[id] = { act: 'later', at: was.at, to: null, carried: true };
  if (!rep.next.some((n) => n.id === id)) rep.next.push({ id, kind: 'ask', title: Share.titleLine(site) + ' 출입정보 질문', siteId, act: 'ask',
    res: items.missing.map((k) => ASK_SHORT[k]).concat(items.checks.length ? ['확인 질문 ' + items.checks.length + '개'] : []).join('·') });
});
// 🙋 한 번만 묻기 (사장님 11/13: 계속 물으면 실례) — 이미 물었는데 못 받은 게 남은 현장은 9시에 또 묻지 않고
// '업체 답 없음 — 직접 물어보세요' 카드로. 사장님이 [질문 링크 복사] 로 카톡에 직접 붙여 넣는다
rep.next = rep.next.map((n) => {
  if (n.kind !== 'ask' || !n.siteId || !sd.asked[n.siteId]) return n;
  const site = data.sites.find((s) => s.id === n.siteId);
  delete carried[n.id];
  return Object.assign({}, n, { id: 'askself:' + n.siteId, kind: 'askSelf', act: '', title: n.title.replace(/ 출입정보 질문$/, '') + ' 업체 답 없음 — 직접 물어보세요',
    link: site && Share.askLink ? Share.askLink(site) : '', copy: site ? Share.askQuestion(site, data.settings) : '' });
}).filter((n, i, a) => a.findIndex((y) => y.id === n.id) === i && !sd.marks[n.id]);
// 물은 지 6시간이 지났는데 아직 못 받은 게 남은 현장 — 시공날까지 날마다 올린다 ([보냈어요] 를 누르면 14일 안 올림)
Object.keys(sd.asked).forEach((siteId) => {
  const was = sd.asked[siteId], id = 'askself:' + siteId;
  if (!was || now - (was.at || 0) < 6 * 3600e3 || sd.marks[id] || rep.next.some((n) => n.id === id)) return;
  const site = data.sites.find((s) => s.id === siteId);
  if (!site || site.hide || !site.date || site.date < rep.date) return;
  const items = Share.siteAskItems(site, data.settings);
  if (!items.missing.length && !items.checks.length) return;
  rep.next.push({ id, kind: 'askSelf', act: '', siteId, title: Share.titleLine(site) + ' 업체 답 없음 — 직접 물어보세요',
    res: items.missing.map((k) => ASK_SHORT[k] || (Share.ASK_LABEL || {})[k] || k).concat(items.checks.length ? ['확인 질문 ' + items.checks.length + '개'] : []).join('·'),
    link: Share.askLink ? Share.askLink(site) : '', copy: Share.askQuestion(site, data.settings) });
});
sd.reports[rep.date] = { rep, decisions: Object.assign(carried, (old && old.decisions) || {}), at: now };
keepRecent();
let text = Share.dailyReportKakao(rep, APP_URL + '#approve/' + rep.date);
// 🔋 서비스 사용량 (11/12) — 오후 5시에만 읽는다 (사용량볼때). 걱정할 일이 있으면 텔레그램에 따로
let ran = false;
try { ran = $('레일웨이사용량').isExecuted; } catch (e) { ran = false; }
if (ran) {
  const one = (n) => { try { return $(n).first().json; } catch (e) { return null; } };
  const tables = (() => { try { return $('에어테이블표목록').all().map((x) => x.json); } catch (e) { return []; } })();
  const rows = tables.map(() => 0), seen = tables.map(() => false);
  try {
    $('에어테이블세기').all().forEach((it) => {
      const i = it.pairedItem && it.pairedItem.item != null ? it.pairedItem.item : -1;
      if (i < 0 || !tables[i] || it.json.error || !Array.isArray(it.json.records)) return;
      rows[i] += it.json.records.length; seen[i] = true;
    });
  } catch (e) { /* 못 셈 */ }
  const u = usageReport({ railway: one('레일웨이사용량'), netlify: one('넷틀리파이사용량'), github: one('깃허브배포'),
    airtable: tables.map((t, i) => ({ base: t.base, rows: seen[i] ? rows[i] : null })) }, now);
  text += '\n\n🔋 서비스 사용량\n' + u.lines.join('\n');
  if (u.alerts.length) out.notify.push({ html: true, text: '🔋 <b>서비스 확인 필요</b>\n' + u.alerts.map((a) => '❗ ' + esc(a)).join('\n') });
  out.resp.usage = u;
}
sd.outbox.push({ id: 'r' + now.toString(36), t: now, text });
// 📱 사장님 카톡(나와의 채팅)에 내일 할 일 전부 (11/29 · 12/1 사장님: 결재함을 잘 안 본다 — 모든 할 일을 카톡으로 보고 거기서 진행).
// 결재가 필요한 것(필름 주문·인원 모집·후기 문자·출입정보 질문)은 '· 결재' 표시. 잔금은 사장님이 직접 — 뺀다.
// 카톡 한 통은 200자까지라 넘으면 나눠 보낸다 (1/2, 2/2). 버튼 = 그날 결재함
if (which === '오후5시') {
  const ICON = { film: '🎞', crew: '👷', as: '🔧', ask: '❓', askSelf: '📞', task: '📝', review: '💬', hello: '👋' };
  const todo = rep.next.filter((n) => n.kind !== 'pay');
  const pick = (sd.inbox || []).filter((x) => x.kind === 'pick').length;   // 🤖 비서가 어느 현장인지 못 정한 정보
  const lines = todo.map((n) => (ICON[n.kind] || '•') + ' ' + n.title + (n.act ? ' · 결재' : '') + (n.again ? ' (어제 내가할께)' : ''));
  if (pick) lines.push('🤖 어느 현장인지 골라 줄 정보 ' + pick + '개');
  if (lines.length) {
    const md = rep.date.slice(5).replace('-', '/');
    const tail = todo.some((n) => n.act) ? '\n\n👉 결재 = [진행해] 누르면 9시에 자동' : '';
    const 통 = [];
    let cur = [];
    const 머리 = (k, all) => '📋 내일(' + md + ') 할 일 ' + (todo.length + (pick ? 1 : 0)) + '개' + (all > 1 ? ' (' + k + '/' + all + ')' : '');
    lines.forEach((l) => {
      const 길이 = 머리(9, 9).length + 1 + cur.concat(l).join('\n').length + tail.length;
      if (cur.length && 길이 > 200) { 통.push(cur); cur = []; }
      cur.push(l.length > 150 ? l.slice(0, 149) + '…' : l);
    });
    if (cur.length) 통.push(cur);
    통.slice(0, 5).forEach((c, i) => {
      out.me.push({ text: 머리(i + 1, Math.min(통.length, 5)) + '\n' + c.join('\n') + (i === Math.min(통.length, 5) - 1 ? tail : ''), url: APP_URL + '#approve/' + rep.date, button: '결재함 열기' });
    });
  }
}
out.resp = Object.assign({ ok: true, date: rep.date, done: rep.done.length, next: rep.next.length }, out.resp.usage ? { usage: out.resp.usage } : {});
return finish();
