// 공지_예약 n8n 흐름 JSON 을 만든다: node n8n/notice_schedule/build.js > n8n/notice_schedule/workflow.json
// 앱 📢 공지 문자 [⏰ 예약] (사장님 12/11) — 예약을 저장해 두었다가 시각이 되면 film-order(sendTo) 로 사장님 폰 문자를 한 명씩. 시험 node n8n/notice_schedule/test.js
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const OWNER = { httpHeaderAuth: { id: 'Tm4pgTszEk1zUiQ8', name: '사장님 열쇠' } };
const code = (id, name, file, x, y) => ({ id, name, type: 'n8n-nodes-base.code', typeVersion: 2, position: [x, y], parameters: { mode: 'runOnceForAllItems', jsCode: read(file) } });
const workflow = {
  name: '공지_예약',
  nodes: [
    {
      id: 'w', name: '예약요청', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0],
      webhookId: '5b8e3c2d-7a1f-4e9b-9c6d-1a2b3c4d5e6f',
      parameters: { httpMethod: 'POST', path: 'notice-schedule', responseMode: 'responseNode', authentication: 'headerAuth', options: { allowedOrigins: '*' } },
      credentials: OWNER,
    },
    code('st', '예약함', 'store.js', 220, 0),
    { id: 'rp', name: '응답', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [440, 0], parameters: { respondWith: 'json', responseBody: '={{ JSON.stringify($json) }}', options: {} } },
    { id: 't', name: '1분마다', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 300], parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 1 }] } } },
    code('du', '때됨', 'due.js', 220, 300),
    {
      id: 'sm', name: '문자보내기', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [440, 300], continueOnFail: true, credentials: OWNER,
      parameters: {
        method: 'POST', url: 'https://primary-production-a6fa.up.railway.app/webhook/film-order', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify({ siteId: $json.siteId, name: $json.name, text: $json.text, sendTo: $json.sendTo }) }}',
        options: { timeout: 60000, batching: { batch: { batchSize: 1, batchInterval: 1500 } } },
      },
    },
    code('dn', '결과적기', 'done.js', 660, 300),
  ],
  connections: {
    예약요청: { main: [[{ node: '예약함', type: 'main', index: 0 }]] },
    예약함: { main: [[{ node: '응답', type: 'main', index: 0 }]] },
    '1분마다': { main: [[{ node: '때됨', type: 'main', index: 0 }]] },
    때됨: { main: [[{ node: '문자보내기', type: 'main', index: 0 }]] },
    문자보내기: { main: [[{ node: '결과적기', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', timezone: 'Asia/Seoul' },
};
process.stdout.write(JSON.stringify(workflow, null, 2));
