// 정산견적_백엔드 n8n 흐름 JSON: node n8n/settle_backend/build.js > n8n/settle_backend/workflow.json
// 살아 있는 Railway n8n 의 '정산견적_백엔드'(YslWWCM3GhXVpwUd, 2026-10-26 수정본)를 2026-12-12 그대로 옮겨 적은 것.
// 정산견적 화면(settle.js)·정산견적서(settle_view.js)가 부르는 웹훅 4개가 한 흐름에 있다:
//   GET  settle-master?site=rec…  → 현장·작업목록·시공품목·단가표·회사정보 (master.js)      [사장님 열쇠]
//   POST settle-publish           → 정산견적 테이블에 저장, { success, 견적코드 } (publish_prep.js · publish_result.js) [사장님 열쇠]
//   GET  settle-quote?id=<코드>    → 발행된 정산견적서 /s/<코드> 내용 (quote.js)             [열쇠 없음 — 손님이 연다]
//   POST settle-settings          → 단가표·품목 소모량 저장, Airtable REST 직접 호출 (settings_prep.js · settings_result.js) [사장님 열쇠]
// 서버를 고칠 때는 살아 있는 것을 먼저 읽고 이 파일과 맞춘다.
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\n$/, '');
const OWNER = {"httpHeaderAuth":{"id":"Tm4pgTszEk1zUiQ8","name":"사장님 열쇠"}};
const AIRTABLE = {"airtableTokenApi":{"id":"J5wefJCMalpjjm3Q","name":"Airtable Personal Access Token account 2"}};
const workflow = {
  name: "정산견적_백엔드",
  nodes: [
    { id: "m-wh", name: "settle-master", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,0], webhookId: "5e1c2a10-7d4b-4c7e-9a11-settlemaster1", credentials: OWNER,
      parameters: {"httpMethod":"GET","path":"settle-master","responseMode":"responseNode","options":{"allowedOrigins":"*"},"authentication":"headerAuth"} },
    { id: "m-site", name: "M 현장 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [220,0], onError: "continueRegularOutput", alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"get","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblJfAIVyaOUdhBio","mode":"id"},"id":"={{ /^rec[A-Za-z0-9]{14}$/.test(String($json.query && $json.query.site || '')) ? $json.query.site : 'recINVALID0000000' }}","options":{}} },
    { id: "m-tasks", name: "M 작업목록 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [440,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblj2GWegEvPHICsb","mode":"id"},"filterByFormula":"={{ (() => { const s = $('M 현장 조회').first().json || {}; const f = s.fields || s; const ids = Array.isArray(f.작업목록) ? f.작업목록 : []; return ids.length ? 'OR(' + ids.map(i => \"RECORD_ID()='\" + i + \"'\").join(',') + ')' : 'FALSE()'; })() }}","returnAll":true,"options":{"fields":["시공품목","밑작업완료","시공완료","작업우선순위","추가구분","원품목","청구","청구처","추가메모","추가금액","추가수량","추가일자"]}} },
    { id: "m-items", name: "M 시공품목 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [660,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblMtHcdFKtyWOhn3","mode":"id"},"returnAll":true,"options":{"fields":["품목명","구역","우선순위","자재소모량","길이입력","작업방식","카테고리"]}} },
    { id: "m-price", name: "M 단가표 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [880,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblK8iuAM1tx9pXut","mode":"id"},"returnAll":true,"options":{}} },
    { id: "m-co", name: "M 회사정보 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [1100,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblLVFq8PQvQfEebJ","mode":"id"},"returnAll":false,"limit":1,"options":{"fields":["업체명","대표전화","홈페이지주소"]}} },
    { id: "m-code", name: "M 응답조립", type: "n8n-nodes-base.code", typeVersion: 2, position: [1320,0],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('master.js') } },
    { id: "m-resp", name: "Respond (master)", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1, position: [1540,0],
      parameters: {"options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
    { id: "p-wh", name: "settle-publish", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,300], webhookId: "5e1c2a10-7d4b-4c7e-9a11-settlepublish", credentials: OWNER,
      parameters: {"httpMethod":"POST","path":"settle-publish","responseMode":"responseNode","options":{"allowedOrigins":"*"},"authentication":"headerAuth"} },
    { id: "p-prep", name: "P 저장준비", type: "n8n-nodes-base.code", typeVersion: 2, position: [220,300],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('publish_prep.js') } },
    { id: "p-save", name: "P 정산견적 저장", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [440,300], credentials: AIRTABLE,
      parameters: {"operation":"create","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblx0TAdgkepUdiTz","mode":"id"},"columns":{"mappingMode":"autoMapInputData","value":{},"matchingColumns":[],"schema":[]},"options":{}} },
    { id: "p-code", name: "P 응답", type: "n8n-nodes-base.code", typeVersion: 2, position: [660,300],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('publish_result.js') } },
    { id: "p-resp", name: "Respond (publish)", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1, position: [880,300],
      parameters: {"options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
    { id: "q-wh", name: "settle-quote", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,600], webhookId: "5e1c2a10-7d4b-4c7e-9a11-settlequote01",
      parameters: {"httpMethod":"GET","path":"settle-quote","responseMode":"responseNode","options":{"allowedOrigins":"*"}} },
    { id: "q-find", name: "Q 정산견적 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [220,600], alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblx0TAdgkepUdiTz","mode":"id"},"filterByFormula":"={{ \"{견적코드}='\" + String($json.query && $json.query.id || '').replace(/[^A-Za-z0-9]/g, '') + \"'\" }}","returnAll":false,"limit":1,"options":{}} },
    { id: "q-co", name: "Q 회사정보 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [440,600], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblLVFq8PQvQfEebJ","mode":"id"},"returnAll":false,"limit":1,"options":{"fields":["업체명","대표전화","홈페이지주소"]}} },
    { id: "q-code", name: "Q 응답조립", type: "n8n-nodes-base.code", typeVersion: 2, position: [660,600],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('quote.js') } },
    { id: "q-resp", name: "Respond (quote)", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1, position: [880,600],
      parameters: {"options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
    { id: "s-wh", name: "settle-settings", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,900], webhookId: "5e1c2a10-7d4b-4c7e-9a11-settlesetting", credentials: OWNER,
      parameters: {"httpMethod":"POST","path":"settle-settings","responseMode":"responseNode","options":{"allowedOrigins":"*"},"authentication":"headerAuth"} },
    { id: "s-prep", name: "S 요청 정리", type: "n8n-nodes-base.code", typeVersion: 2, position: [220,900],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('settings_prep.js') } },
    { id: "s-http", name: "S Airtable 호출", type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position: [440,900], onError: "continueRegularOutput", credentials: AIRTABLE,
      parameters: {"method":"={{ $json.method }}","url":"={{ $json.url }}","authentication":"predefinedCredentialType","nodeCredentialType":"airtableTokenApi","sendBody":true,"specifyBody":"json","jsonBody":"={{ $json.body || {} }}","options":{"batching":{"batch":{"batchSize":1,"batchInterval":250}}}} },
    { id: "s-code", name: "S 응답", type: "n8n-nodes-base.code", typeVersion: 2, position: [660,900],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('settings_result.js') } },
    { id: "s-resp", name: "Respond (settings)", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1, position: [880,900],
      parameters: {"options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
  ],
  connections: {"settle-master":{"main":[[{"node":"M 현장 조회","type":"main","index":0}]]},"M 현장 조회":{"main":[[{"node":"M 작업목록 조회","type":"main","index":0}]]},"M 작업목록 조회":{"main":[[{"node":"M 시공품목 조회","type":"main","index":0}]]},"M 시공품목 조회":{"main":[[{"node":"M 단가표 조회","type":"main","index":0}]]},"M 단가표 조회":{"main":[[{"node":"M 회사정보 조회","type":"main","index":0}]]},"M 회사정보 조회":{"main":[[{"node":"M 응답조립","type":"main","index":0}]]},"M 응답조립":{"main":[[{"node":"Respond (master)","type":"main","index":0}]]},"settle-publish":{"main":[[{"node":"P 저장준비","type":"main","index":0}]]},"P 저장준비":{"main":[[{"node":"P 정산견적 저장","type":"main","index":0}]]},"P 정산견적 저장":{"main":[[{"node":"P 응답","type":"main","index":0}]]},"P 응답":{"main":[[{"node":"Respond (publish)","type":"main","index":0}]]},"settle-quote":{"main":[[{"node":"Q 정산견적 조회","type":"main","index":0}]]},"Q 정산견적 조회":{"main":[[{"node":"Q 회사정보 조회","type":"main","index":0}]]},"Q 회사정보 조회":{"main":[[{"node":"Q 응답조립","type":"main","index":0}]]},"Q 응답조립":{"main":[[{"node":"Respond (quote)","type":"main","index":0}]]},"settle-settings":{"main":[[{"node":"S 요청 정리","type":"main","index":0}]]},"S 요청 정리":{"main":[[{"node":"S Airtable 호출","type":"main","index":0}]]},"S Airtable 호출":{"main":[[{"node":"S 응답","type":"main","index":0}]]},"S 응답":{"main":[[{"node":"Respond (settings)","type":"main","index":0}]]}},
  settings: {"executionOrder":"v1"},
};
process.stdout.write(JSON.stringify(workflow, null, 2));
