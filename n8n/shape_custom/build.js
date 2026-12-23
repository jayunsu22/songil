// 모양_추가 n8n 흐름 (2026-12-23 사장님: 현장마다 새 모양이 나오니 사진을 넣으면 맞는 그림이 만들어지는 입력폼).
//   shape-draw (POST, 사장님 열쇠): 사진 → Gemini → 그림 설계 (prompt.js · result.js)
//   shape-save (POST, 사장님 열쇠): Airtable 모양목록 에 넣기·고치기·숨기기 (save.js)
//   shape-list (GET, 누구나): 숨기지 않은 새 모양 목록 (list.js)
// node n8n/shape_custom/build.js > n8n/shape_custom/workflow.json
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const BASE = 'appAMNZv9V41mNjsY', TABLE = 'tblaxFUWBuIBa031t';
const AT_URL = 'https://api.airtable.com/v0/' + BASE + '/' + TABLE;
const KEY = { httpHeaderAuth: { id: 'Tm4pgTszEk1zUiQ8', name: '사장님 열쇠' } };
const AT = { airtableTokenApi: { id: 'J5wefJCMalpjjm3Q', name: 'Airtable Personal Access Token account 2' } };
const 응답 = (id, name, x, y, from) => ({
  id, name, type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [x, y],
  parameters: { respondWith: 'json', responseBody: '={{ JSON.stringify(' + from + ') }}',
    options: { responseHeaders: { entries: [{ name: 'Access-Control-Allow-Origin', value: '*' }] } } },
});
const 코드 = (id, name, x, y, f) => ({ id, name, type: 'n8n-nodes-base.code', typeVersion: 2, position: [x, y], parameters: { mode: 'runOnceForAllItems', jsCode: read(f) } });

const workflow = {
  name: '모양_추가 (shape-draw / shape-save / shape-list)',
  nodes: [
    // ① 사진 → 그림 설계
    { id: 'w1', name: '그림요청', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: '8d2f4a61-5c3e-4b7a-9e10-3f6a2c8d1b47',
      parameters: { httpMethod: 'POST', path: 'shape-draw', responseMode: 'responseNode', authentication: 'headerAuth', options: { allowedOrigins: '*' } }, credentials: KEY },
    코드('p', '프롬프트', 220, 0, 'prompt.js'),
    { id: 'g', name: 'Gemini', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [440, 0], continueOnFail: true,
      parameters: { method: 'POST', url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        authentication: 'predefinedCredentialType', nodeCredentialType: 'googlePalmApi', sendBody: true, specifyBody: 'json',
        jsonBody: '={{ JSON.stringify($json.gemini) }}', options: { timeout: 90000 } },
      credentials: { googlePalmApi: { id: 'DVT2g7GvXhSY4Y4b', name: 'Google Gemini(PaLM) Api account' } } },
    코드('c', '결과정리', 660, 0, 'result.js'),
    응답('r1', '그림응답', 880, 0, '$json'),
    // ② 저장
    { id: 'w2', name: '저장요청', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 240], webhookId: '2b7e9c15-6a4d-4f3b-8c21-9d5e0a7f3c68',
      parameters: { httpMethod: 'POST', path: 'shape-save', responseMode: 'responseNode', authentication: 'headerAuth', options: { allowedOrigins: '*' } }, credentials: KEY },
    코드('s', '저장준비', 220, 240, 'save.js'),
    { id: 'a2', name: '모양_저장', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [440, 240],
      parameters: { method: '={{ $json.method }}', url: '=' + AT_URL + '{{ $json.url ? "/" + $json.url : "" }}',
        authentication: 'predefinedCredentialType', nodeCredentialType: 'airtableTokenApi', sendBody: true, specifyBody: 'json',
        jsonBody: '={{ JSON.stringify($json.body) }}', options: {} }, credentials: AT },
    응답('r2', '저장응답', 660, 240, '{ ok: true, id: $json.id }'),
    // ③ 목록
    { id: 'w3', name: '목록요청', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 480], webhookId: '6f1a3d8e-9b2c-4e57-a0d4-1c7b5e9f2a36',
      parameters: { httpMethod: 'GET', path: 'shape-list', responseMode: 'responseNode', options: { allowedOrigins: '*' } } },
    { id: 'a3', name: '모양_목록', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [220, 480],
      parameters: { method: 'GET', url: AT_URL, authentication: 'predefinedCredentialType', nodeCredentialType: 'airtableTokenApi',
        sendQuery: true, queryParameters: { parameters: [{ name: 'filterByFormula', value: 'NOT({숨김})' }, { name: 'pageSize', value: '100' }] },
        options: { pagination: { pagination: { paginationMode: 'updateAParameterInEachRequest',
          parameters: { parameters: [{ type: 'qs', name: 'offset', value: '={{ $response.body.offset }}' }] },
          paginationCompleteWhen: 'other', completeExpression: '={{ !$response.body.offset }}', limitPagesFetched: true, maxRequests: 10 } } } },
      credentials: AT },
    코드('l', '목록정리', 440, 480, 'list.js'),
    응답('r3', '목록응답', 660, 480, '$json'),
  ],
  connections: {
    그림요청: { main: [[{ node: '프롬프트', type: 'main', index: 0 }]] },
    프롬프트: { main: [[{ node: 'Gemini', type: 'main', index: 0 }]] },
    Gemini: { main: [[{ node: '결과정리', type: 'main', index: 0 }]] },
    결과정리: { main: [[{ node: '그림응답', type: 'main', index: 0 }]] },
    저장요청: { main: [[{ node: '저장준비', type: 'main', index: 0 }]] },
    저장준비: { main: [[{ node: '모양_저장', type: 'main', index: 0 }]] },
    모양_저장: { main: [[{ node: '저장응답', type: 'main', index: 0 }]] },
    목록요청: { main: [[{ node: '모양_목록', type: 'main', index: 0 }]] },
    모양_목록: { main: [[{ node: '목록정리', type: 'main', index: 0 }]] },
    목록정리: { main: [[{ node: '목록응답', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1' },
};
process.stdout.write(JSON.stringify(workflow, null, 2) + '\n');
