// 사장님열쇠_확인 n8n 흐름 JSON: node n8n/owner_check/build.js > n8n/owner_check/workflow.json
// 살아 있는 Railway n8n 의 '사장님열쇠_확인 (owner-check)'(m7AUE6VFpaYTMg17, 2026-10-10 수정본)을 2026-12-12 그대로 옮겨 적은 것.
// GET owner-check [사장님 열쇠 헤더] → { ok: true }. 열쇠가 틀리면 n8n 이 거절한다 — owner-key.js 가 이 기기가 등록됐는지 확인할 때 쓴다.
// 열쇠 값은 n8n 자격 증명('사장님 열쇠')에만 있고 여기엔 id 만 적는다.
const OWNER = {"httpHeaderAuth":{"id":"Tm4pgTszEk1zUiQ8","name":"사장님 열쇠"}};
const workflow = {
  name: "사장님열쇠_확인 (owner-check)",
  nodes: [
    { id: "w1", name: "Webhook", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,0], webhookId: "5a1d0c10-0c0e-4f1e-9a0b-0c0e0c0e0c01", credentials: OWNER,
      parameters: {"path":"owner-check","httpMethod":"GET","authentication":"headerAuth","responseMode":"responseNode","options":{}} },
    { id: "r1", name: "Respond to Webhook", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1, position: [300,0],
      parameters: {"respondWith":"json","responseBody":"={{ {ok:true} }}","options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
  ],
  connections: {"Webhook":{"main":[[{"node":"Respond to Webhook","type":"main","index":0}]]}},
  settings: {"executionOrder":"v1"},
};
process.stdout.write(JSON.stringify(workflow, null, 2));
