// 현장견적_발행 (pro-publish) n8n 흐름 JSON: node n8n/quote_publish/build.js > n8n/quote_publish/workflow.json
// 살아 있는 Railway n8n 의 '현장견적_발행'(fJEsn9CAylqGwt66) 를 2026-12-13 옮겨 적은 것 (앞견적코드 고친 뒤, 살아 있는 것과 같음).
// 2026-12-13: 고쳐서 다시 발행하면 앞견적코드를 남기고, 앞 견적서를 열면 다음견적코드·다음견적종류·다음견적일시로 '고친 견적이 있어요' 띠를 띄운다.
// 자격 증명은 id 만 적는다. 고치기 전에 살아 있는 흐름을 먼저 읽을 것.
const workflow = {
  "name": "현장견적_발행",
  "nodes": [
    {
      "id": "wh",
      "name": "Webhook",
      "type": "n8n-nodes-base.webhook",
      "typeVersion": 2,
      "position": [
        0,
        0
      ],
      "webhookId": "0523562f-81d0-4718-ac79-f16594cd36f3",
      "credentials": {
        "httpHeaderAuth": {
          "id": "Tm4pgTszEk1zUiQ8",
          "name": "사장님 열쇠"
        }
      },
      "parameters": {
        "httpMethod": "POST",
        "path": "pro-publish",
        "responseMode": "responseNode",
        "options": {
          "allowedOrigins": "*"
        },
        "authentication": "headerAuth"
      }
    },
    {
      "id": "n1",
      "name": "저장준비",
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        220,
        0
      ],
      "parameters": {
        "mode": "runOnceForAllItems",
        "jsCode": "const b = $input.first().json.body || $input.first().json;\n\n// 견적코드는 추측 불가능해야 한다. 순번을 쓰면 남의 견적서가\n// 주소만 바꿔서 열린다. 혼동되는 글자(0/O, 1/I/l)를 뻐 32자에서 8자.\nconst AB = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';\nconst code = Array.from({ length: 8 }, () =>\n  AB[Math.floor(Math.random() * AB.length)]).join('');\n\n// 발행일시는 서버에서 찍는다. 폰 시계가 틀어져 있을 수 있다.\nconst out = {\n  견적코드: code,\n  현장명: b.현장명 || '',\n  평형: b.평형 || '',\n  발행일시: new Date().toISOString(),\n  견적_스냅샷: JSON.stringify(b.라인들 || []),\n  소계: Math.round(b.소계 || 0),\n  조정_내역: JSON.stringify(b.조정_내역 || []),\n  조정_합계율: b.조정_합계율 || 0,\n  총액: Math.round(b.총액 || 0),\n  조정내역_표시: !!b.조정내역_표시,\n  부가세_별도표기: b.부가세_별도표기 !== false,\n  메모: String(b.메모 || '').trim(),\n  // 업자가 자기 고객에게 꼭 전달해야 할 시공범위 안내.\n  // 마진을 붙여 새로 발행하는 방식은 원가가 털려서 접었고, 이 문구로 대신한다.\n  소비자_전달사항: String(b.소비자_전달사항 || '').trim(),\n  // 비어 있으면 평소대로 품목 공통설명 + 가맹점 안내문구를 보여준다.\n  안내문구_수정: String(b.안내문구_수정 || '').trim(),\n  // '거래처별 현장관리' 앱의 현장·거래처와 묶는 열쇠 (2026-09-23).\n  // 이름이 아니라 id 로 묶는다 - 두 앱에 손으로 친 이름은 한 글자씩 갈린다.\n  현장관리_현장ID: String(b.현장관리_현장ID || '').trim(),\n  현장관리_거래처ID: String(b.현장관리_거래처ID || '').trim(),\n  현장관리_거래처명: String(b.현장관리_거래처명 || '').trim(),\n  // 가견적 / 실제견적 (2026-10-21). 실제견적은 비교할 가견적 코드를 같이 남긴다\n  견적종류: b.견적종류 === '실제견적' ? '실제견적' : (b.견적종류 === '가견적' ? '가견적' : ''),\n  비교견적코드: b.견적종류 === '실제견적' ? String(b.비교견적코드 || '').replace(/[^A-Za-z0-9]/g, '') : '',\n  // 고쳐서 다시 낸 견적이면 대신한 앞 견적코드 (2026-12-13). 앞 견적서 링크에 '고친 견적이 있어요' 띠를 띄운다\n  앞견적코드: String(b.앞견적코드 || '').replace(/[^A-Za-z0-9]/g, ''),\n};\n\n// 안 고른 채로 발행할 수도 있다. 빈 값을 보내면 에어테이블에 빈 칸이\n// 덧씌워지니 아예 뺀다 (필드 자체를 안 보낸다).\n['현장관리_현장ID', '현장관리_거래처ID', '현장관리_거래처명', '견적종류', '비교견적코드', '앞견적코드'].forEach(function (k) {\n  if (!out[k]) delete out[k];\n});\n\n// 평형이 '확인안됨'이거나 비어있으면 필드 자체를 벅니다.\n// 빈 문자열을 보내면 Airtable이 '이름이 빈 새 선택지를 만들려는 시도'로\n// 보고 422 INVALID_MULTIPLE_CHOICE_OPTIONS 로 거부한다.\nif (!out.평형 || out.평형 === '확인안됨') delete out.평형;\n\nreturn [{ json: out }];"
      }
    },
    {
      "id": "n2",
      "name": "현장견적_저장",
      "type": "n8n-nodes-base.airtable",
      "typeVersion": 2.1,
      "position": [
        440,
        0
      ],
      "credentials": {
        "airtableTokenApi": {
          "id": "J5wefJCMalpjjm3Q",
          "name": "Airtable Personal Access Token account 2"
        }
      },
      "parameters": {
        "operation": "create",
        "base": {
          "__rl": true,
          "value": "appAMNZv9V41mNjsY",
          "mode": "id"
        },
        "table": {
          "__rl": true,
          "value": "tblD4My1lpMjK1p6w",
          "mode": "id"
        },
        "columns": {
          "mappingMode": "autoMapInputData",
          "value": {},
          "matchingColumns": [],
          "schema": []
        },
        "options": {}
      }
    },
    {
      "id": "n3",
      "name": "응답",
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        660,
        0
      ],
      "parameters": {
        "mode": "runOnceForAllItems",
        "jsCode": "// 저장준비에서 만든 코드를 그대로 돌려준다.\n// Airtable 응답에서 꺼내지 않는 이유: 노드 버전에 따라 fields 평탄화\n// 여부가 달라 깨질 수 있고, 우리가 생성한 값이 이미 있다.\nconst p = $('저장준비').first().json;\nreturn [{ json: { success: true, 견적코드: p.견적코드 } }];"
      }
    },
    {
      "id": "n4",
      "name": "Respond to Webhook",
      "type": "n8n-nodes-base.respondToWebhook",
      "typeVersion": 1,
      "position": [
        880,
        0
      ],
      "parameters": {
        "options": {
          "responseHeaders": {
            "entries": [
              {
                "name": "Access-Control-Allow-Origin",
                "value": "*"
              }
            ]
          }
        }
      }
    }
  ],
  "connections": {
    "Webhook": {
      "main": [
        [
          {
            "node": "저장준비",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "저장준비": {
      "main": [
        [
          {
            "node": "현장견적_저장",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "현장견적_저장": {
      "main": [
        [
          {
            "node": "응답",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "응답": {
      "main": [
        [
          {
            "node": "Respond to Webhook",
            "type": "main",
            "index": 0
          }
        ]
      ]
    }
  },
  "settings": {
    "executionOrder": "v1"
  }
};
process.stdout.write(JSON.stringify(workflow, null, 2));
