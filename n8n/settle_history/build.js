// 현장관리_정산내역 n8n 흐름 JSON: node n8n/settle_history/build.js > n8n/settle_history/workflow.json
// 살아 있는 Railway n8n 의 '현장관리_정산내역'(kc5xcZ9dtNeWQ8io, 2026-11-15 수정본)을 2026-12-12 그대로 옮겨 적은 것.
// GET settle-history?site=rec… [사장님 열쇠] → { 현장ID, 현장명, 정산: [발행일시순 정산견적 요약] } (result.js)
// 거래처별 현장관리 › 메모·후기 › 정산 내역, 관리자 앱 견적서 고르기 창이 쓴다.
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\n$/, '');
const OWNER = {"httpHeaderAuth":{"id":"Tm4pgTszEk1zUiQ8","name":"사장님 열쇠"}};
const AIRTABLE = {"airtableTokenApi":{"id":"J5wefJCMalpjjm3Q","name":"Airtable Personal Access Token account 2"}};
const workflow = {
  name: "현장관리_정산내역",
  nodes: [
    { id: "w", name: "settle-history", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0,0], webhookId: "7c2e9a41-5d3b-4f8e-a1c6-2b9d0e7f3a58", credentials: OWNER,
      parameters: {"httpMethod":"GET","path":"settle-history","responseMode":"responseNode","authentication":"headerAuth","options":{"allowedOrigins":"*"}} },
    { id: "s", name: "현장 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [220,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblJfAIVyaOUdhBio","mode":"id"},"filterByFormula":"={{ (function () { const id = String($json.query.site || ''); return /^rec[A-Za-z0-9]{14}$/.test(id) ? \"RECORD_ID() = '\" + id + \"'\" : 'FALSE()'; })() }}","returnAll":true,"options":{"fields":["현장명","정산견적"]}} },
    { id: "q", name: "정산견적 조회", type: "n8n-nodes-base.airtable", typeVersion: 2.1, position: [440,0], executeOnce: true, alwaysOutputData: true, credentials: AIRTABLE,
      parameters: {"operation":"search","base":{"__rl":true,"value":"appV2Qy61YVhyRkZV","mode":"id"},"table":{"__rl":true,"value":"tblx0TAdgkepUdiTz","mode":"id"},"filterByFormula":"={{ (function () { const s = $('현장 조회').first().json || {}; const f = s.fields || s; const ids = (Array.isArray(f['정산견적']) ? f['정산견적'] : []).map(x => typeof x === 'object' ? x.id : x).filter(x => /^rec[A-Za-z0-9]+$/.test(x)); return ids.length ? 'OR(' + ids.map(i => \"RECORD_ID() = '\" + i + \"'\").join(', ') + ')' : 'FALSE()'; })() }}","returnAll":true,"options":{"fields":["견적코드","발행일시","총액","스냅샷","부가세_별도표기","메모"]}} },
    { id: "c", name: "정리", type: "n8n-nodes-base.code", typeVersion: 2, position: [660,0],
      parameters: {"mode":"runOnceForAllItems", jsCode: read('result.js') } },
    { id: "r", name: "응답", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.1, position: [880,0],
      parameters: {"respondWith":"json","responseBody":"={{ JSON.stringify($json) }}","options":{"responseHeaders":{"entries":[{"name":"Access-Control-Allow-Origin","value":"*"}]}}} },
  ],
  connections: {"settle-history":{"main":[[{"node":"현장 조회","type":"main","index":0}]]},"현장 조회":{"main":[[{"node":"정산견적 조회","type":"main","index":0}]]},"정산견적 조회":{"main":[[{"node":"정리","type":"main","index":0}]]},"정리":{"main":[[{"node":"응답","type":"main","index":0}]]}},
  settings: {"executionOrder":"v1"},
};
process.stdout.write(JSON.stringify(workflow, null, 2));
