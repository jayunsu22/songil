// node n8n/notice_schedule/test.js — 코드 노드를 n8n 없이 돌려 본다 (번호는 지어낸 것)
const path = require('path');
const assert = require('assert');
const wf = JSON.parse(require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'build.js')]).toString());
const codeOf = (name) => wf.nodes.find((n) => n.name === name).parameters.jsCode;
const sd = {};
let NOW = Date.parse('2026-12-11T10:00:00Z');
function run(name, input, refs) {
  const $ = (n) => ({ all: () => refs[n] });
  const D = class extends Date { static now() { return NOW; } };
  return new Function('$', '$input', '$getWorkflowStaticData', 'Date', codeOf(name))($, { first: () => ({ json: input }), all: () => input }, () => sd, D);
}
const call = (body) => run('예약함', { body })[0].json;
const to = [{ name: '윤인재', phone: '010-1111-2222' }, { name: '안병군', phone: '01033334444' }, { name: '번호없음', phone: '' }];
let r = call({ action: 'add', siteId: 's1', title: '에듀포레', text: '[에듀포레 공지]\n내일 7시', at: NOW + 3600e3, scope: '3일차', to });
assert.ok(r.ok);
assert.deepStrictEqual(r.item.names, ['윤인재', '안병군']);
assert.strictEqual(call({ action: 'add', siteId: 's1', text: 'x', at: NOW - 3600e3, to }).ok, false, '지난 시각');
assert.strictEqual(call({ action: 'add', siteId: 's1', text: 'x', at: NOW + 60e3, to: [] }).ok, false, '받는 사람 없음');
const r2 = call({ action: 'add', siteId: 's1', text: '취소할 것', at: NOW + 3600e3, to });
assert.ok(call({ action: 'cancel', id: r2.item.id }).ok);
assert.strictEqual(call({ action: 'cancel', id: r2.item.id }).ok, false);
assert.deepStrictEqual(call({ action: 'list', siteId: 's1' }).items.map((x) => x.state), ['wait', 'cancel']);
assert.deepStrictEqual(call({ action: 'list', siteId: 's2' }).items, []);
// 아직 시각 전 → 안 보냄
assert.deepStrictEqual(run('때됨', {}, {}), []);
// 시각이 됨 → 한 사람씩, 두 번 돌아도 한 번만
NOW += 3600e3;
const due = run('때됨', {}, {});
assert.deepStrictEqual(due.map((d) => [d.json.who, d.json.sendTo.phone]), [['윤인재', '01011112222'], ['안병군', '01033334444']]);
assert.deepStrictEqual(run('때됨', {}, {}), []);
run('결과적기', [{ json: { ok: true, id: 'a' } }, { json: { error: '폰 꺼짐' } }], { 때됨: due });
const it = call({ action: 'list', siteId: 's1' }).items.find((x) => x.id === r.item.id);
assert.strictEqual(it.state, 'done');
assert.deepStrictEqual(it.res, [{ name: '윤인재', ok: true, why: '' }, { name: '안병군', ok: false, why: '폰 꺼짐' }]);
// 보내는 중에 멈춘 것은 10분 뒤 실패로 (다시 안 보냄)
const r3 = call({ action: 'add', siteId: 's1', text: '멈춤', at: NOW + 60e3, to });
NOW += 120e3; run('때됨', {}, {});
NOW += 11 * 60e3; assert.deepStrictEqual(run('때됨', {}, {}), []);
assert.ok(call({ action: 'list', siteId: 's1' }).items.find((x) => x.id === r3.item.id).res.every((x) => !x.ok));
assert.strictEqual(wf.nodes.find((n) => n.name === '예약요청').credentials.httpHeaderAuth.id, 'Tm4pgTszEk1zUiQ8');
console.log('notice_schedule ok');
