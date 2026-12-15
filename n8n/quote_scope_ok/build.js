// 현장견적_제외확인 (pro-quote-scope-ok, 2026-12-15): 견적서의 '⚠️ 이 견적에 포함 안 된 것' 을 업체가 확인 체크하면
// 발행 표 '제외확인' 칸에 그 시각을 남긴다 (처음 한 번만 - 나중에 다시 눌러도 처음 시각 그대로).
// 누구나 여는 견적서에서 부르므로 열쇠 없음. 바꾸는 것은 이 칸 하나뿐이다.
// node n8n/quote_scope_ok/build.js > n8n/quote_scope_ok/workflow.json
const BASE = 'appAMNZv9V41mNjsY', TABLE = 'tblD4My1lpMjK1p6w';
const AT = { airtableTokenApi: { id: 'J5wefJCMalpjjm3Q', name: 'Airtable Personal Access Token account 2' } };
const 결정 = `// body: { code }
const b = $('Webhook').first().json.body || {};
const rows = $('견적_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields));
if (!rows.length) return [{ json: { error: 'not_found', 저장: false } }];
const r = rows[0];
const f = r.fields || r;
const 있던 = String(f['제외확인'] || '');
return [{ json: { id: r.id, 견적코드: f['견적코드'] || '', 제외확인: 있던 || new Date().toISOString(), 저장: !있던 } }];`;
const wf = {
  name: '현장견적_제외확인 (pro-quote-scope-ok)',
  nodes: [
    { id: 'w', name: 'Webhook', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: '5e0c2f7a-3b1d-4c8e-9a62-7d4f1b0e3c15',
      parameters: { httpMethod: 'POST', path: 'pro-quote-scope-ok', responseMode: 'responseNode', options: { allowedOrigins: '*' } } },
    { id: 's', name: '견적_조회', type: 'n8n-nodes-base.airtable', typeVersion: 2.1, position: [220, 0], alwaysOutputData: true, credentials: AT,
      parameters: { operation: 'search', base: { __rl: true, value: BASE, mode: 'id' }, table: { __rl: true, value: TABLE, mode: 'id' },
        filterByFormula: "={견적코드} = '{{ String(($json.body || {}).code || '').replace(/[^A-Za-z0-9]/g, '') || 'none' }}'",
        returnAll: false, limit: 1, options: {} } },
    { id: 'c', name: '결정', type: 'n8n-nodes-base.code', typeVersion: 2, position: [440, 0],
      notes: 'Why Code: 못 찾음·이미 확인함·처음 확인을 한 번에 정한다.', parameters: { mode: 'runOnceForAllItems', jsCode: 결정 } },
    { id: 'i', name: '저장할까', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [660, 0],
      parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 },
        conditions: [{ id: 'k1', leftValue: '={{ $json.저장 }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and' }, options: {} } },
    { id: 'u', name: '확인_저장', type: 'n8n-nodes-base.airtable', typeVersion: 2.1, position: [880, -100], credentials: AT,
      parameters: { operation: 'update', base: { __rl: true, value: BASE, mode: 'id' }, table: { __rl: true, value: TABLE, mode: 'id' },
        columns: { mappingMode: 'defineBelow', value: { id: '={{ $json.id }}', 제외확인: '={{ $json.제외확인 }}' }, matchingColumns: ['id'],
          schema: [
            { id: 'id', displayName: 'id', required: false, defaultMatch: true, display: true, type: 'string', readOnly: true, removed: false },
            { id: '제외확인', displayName: '제외확인', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true, removed: false },
          ] },
        options: { typecast: true } } },
    { id: 'r', name: '응답', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [1100, 0],
      parameters: { respondWith: 'json',
        responseBody: "={{ JSON.stringify((function (d) { return d.error ? { error: d.error } : { ok: true, 견적코드: d.견적코드, 제외확인: d.제외확인 }; })($('결정').first().json)) }}",
        options: { responseCode: "={{ $('결정').first().json.error ? 404 : 200 }}",
          responseHeaders: { entries: [{ name: 'Access-Control-Allow-Origin', value: '*' }] } } } },
  ],
  connections: {
    Webhook: { main: [[{ node: '견적_조회', type: 'main', index: 0 }]] },
    견적_조회: { main: [[{ node: '결정', type: 'main', index: 0 }]] },
    결정: { main: [[{ node: '저장할까', type: 'main', index: 0 }]] },
    저장할까: { main: [[{ node: '확인_저장', type: 'main', index: 0 }], [{ node: '응답', type: 'main', index: 0 }]] },
    확인_저장: { main: [[{ node: '응답', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1' },
};
process.stdout.write(JSON.stringify(wf, null, 2) + '\n');
