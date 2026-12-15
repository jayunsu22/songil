// 현장견적_조회 (pro-quote) n8n 흐름 JSON: node n8n/quote_read/build.js > n8n/quote_read/workflow.json
// 살아 있는 Railway n8n 의 '현장견적_조회'(AVT3lKFcPrOOPaEJ) 를 2026-12-13 옮겨 적은 것 (앞견적코드 고친 뒤, 살아 있는 것과 같음).
// 2026-12-13: 고쳐서 다시 발행하면 앞견적코드를 남기고, 앞 견적서를 열면 다음견적코드·다음견적종류·다음견적일시로 '고친 견적이 있어요' 띠를 띄운다.
// 자격 증명은 id 만 적는다. 고치기 전에 살아 있는 흐름을 먼저 읽을 것.
const workflow = {
  "name": "현장견적_조회",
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
      "webhookId": "f197fff1-29b4-4936-a33c-6e9ea7c8a2e3",
      "parameters": {
        "path": "pro-quote",
        "responseMode": "responseNode",
        "options": {
          "allowedOrigins": "*"
        }
      }
    },
    {
      "id": "n1",
      "name": "견적_조회",
      "type": "n8n-nodes-base.airtable",
      "typeVersion": 2.1,
      "position": [
        220,
        0
      ],
      "credentials": {
        "airtableTokenApi": {
          "id": "J5wefJCMalpjjm3Q",
          "name": "Airtable Personal Access Token account 2"
        }
      },
      "parameters": {
        "operation": "search",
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
        "filterByFormula": "={견적코드} = '{{ $json.query.id }}'",
        "returnAll": false,
        "limit": 1,
        "options": {}
      },
      "alwaysOutputData": true
    },
    {
      "id": "n2",
      "name": "가맹점_조회",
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
        "operation": "search",
        "base": {
          "__rl": true,
          "value": "appAMNZv9V41mNjsY",
          "mode": "id"
        },
        "table": {
          "__rl": true,
          "value": "tblOu4laeXOR8Wmm5",
          "mode": "id"
        },
        "filterByFormula": "={업체코드} = 'p_001'",
        "returnAll": false,
        "limit": 1,
        "options": {}
      },
      "alwaysOutputData": true
    },
    {
      "id": "n3",
      "name": "응답조립",
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        660,
        0
      ],
      "parameters": {
        "mode": "runOnceForAllItems",
        "jsCode": "const F = (r) => r.fields || r;\n\n// alwaysOutputData 때문에 못 찾았어도 빈 item 하나가 내려온다.\n// 그래야 이 노드가 실행되어 not_found 응답을 만들 수 있다.\nconst rows = $('견적_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields));\nif (!rows.length) {\n  return [{ json: { error: 'not_found' } }];\n}\n\nconst q = F(rows[0]);\n\nconst 파싱 = (s, 기본) => {\n  try { const v = JSON.parse(s || ''); return v == null ? 기본 : v; }\n  catch (e) { return 기본; }\n};\n\nconst g들 = $('가맹점_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields));\nconst g = g들.length ? F(g들[0]) : {};\n\nreturn [{ json: {\n  견적코드: q['견적코드'],\n  현장명: q['현장명'] || '',\n  평형: q['평형'] || '',\n  발행일시: q['발행일시'] || '',\n  // 고객이 견적서에서 [＋ 추가 견적 받기] 로 넣은 품목(2026-10-21, 현장견적_추가견적)을 뒤에 붙인다.\n  // 원본 스냅샷은 그대로다. 총액·소계는 추가할 때 이미 고쳐 두었다.\n  라인들: 파싱(q['견적_스냅샷'], []).concat(((파싱(q['고객_추가품목'], null) || {}).줄들) || []),\n  소계: q['소계'] || 0,\n  조정_내역: 파싱(q['조정_내역'], []),\n  조정_합계율: q['조정_합계율'] || 0,\n  총액: q['총액'] || 0,\n  조정내역_표시: !!q['조정내역_표시'],\n  부가세_별도표기: !!q['부가세_별도표기'],\n  // 메모_나만(2026-12-11): 사장님만 보는 메모는 여기(누구나 여는 조회)서 뺀다. 사장님은 pro-quote-memo(열쇠)로 따로 받는다\n  메모: q['메모_나만'] ? '' : (q['메모'] || ''),\n  메모_나만: !!(q['메모_나만'] && q['메모']),\n  소비자_전달사항: q['소비자_전달사항'] || '',\n  // 업체가 '포함 안 된 것' 을 확인한 때 (2026-12-15, 현장견적_제외확인)\n  제외확인: q['제외확인'] || '',\n  안내문구_수정: q['안내문구_수정'] || '',\n  // 품목별 표시 사진. 파일명(체크_ID.jpg)으로 라인과 이어준다.\n  // 에어테이블 첨부 주소는 시간이 지나면 만료되지만, 이 조회가\n  // 견적서를 열 때마다 새로 받아오므로 문제없다.\n  사진들: (q['견적_사진'] || []).map(function (a) {\n    return { 파일명: a.filename || '', url: a.url || '' };\n  }),\n  업체명: g['업체명'] || '섬세한손길',\n  연락처: g['연락처'] || '',\n  // 머리말 카드에 같이 다는 주소들. 가맹점관리에 이미 있는 값을 그대로 쓴다.\n  // 1분견적_홍보주소는 수식 필드라 문자열로 내려온다.\n  블로그주소: g['블로그_주소'] || '',\n  홍보주소: g['1분견적_홍보주소'] || '',\n  안내문구: g['견적서_공통_안내문구'] || '',\n  // 가견적 / 실제견적 (2026-10-21). 실제견적은 비교할 가견적 코드를, 대신하는 실제견적이 있으면 그 코드를 같이 준다\n  견적종류: q['견적종류'] || '',\n  비교견적코드: q['비교견적코드'] || '',\n  // 고쳐서 다시 낸 견적이면 대신한 앞 견적코드 (2026-12-13) - 견적서에 '최신' 표시를 붙이는 데 쓴다\n  앞견적코드: q['앞견적코드'] || '',\n  // 다음 견적이 무엇인지 (2026-12-13): 실제견적이면 '실제견적으로 바뀌었어요', 아니면 '고친 견적이 있어요'\n  다음견적종류: (function () {\n    const n = $('다음견적_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields)).map(F)[0];\n    return n && n['견적코드'] && n['견적코드'] !== q['견적코드'] ? (n['견적종류'] || '') : '';\n  })(),\n  다음견적일시: (function () {\n    const n = $('다음견적_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields)).map(F)[0];\n    return n && n['견적코드'] && n['견적코드'] !== q['견적코드'] ? (n['발행일시'] || '') : '';\n  })(),\n  다음견적코드: (function () {\n    const n = $('다음견적_조회').all().map(i => i.json).filter(r => r && (r.id || r.fields)).map(F)[0];\n    return n && n['견적코드'] && n['견적코드'] !== q['견적코드'] ? n['견적코드'] : '';\n  })(),\n} }];"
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
          "responseCode": "={{ $json.error ? 404 : 200 }}",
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
    },
    {
      "id": "n5",
      "name": "다음견적_조회",
      "type": "n8n-nodes-base.airtable",
      "typeVersion": 2.1,
      "position": [
        550,
        200
      ],
      "credentials": {
        "airtableTokenApi": {
          "id": "J5wefJCMalpjjm3Q",
          "name": "Airtable Personal Access Token account 2"
        }
      },
      "parameters": {
        "operation": "search",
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
        "filterByFormula": "={{ (function () { const q = $('견적_조회').first().json || {}; const f = q.fields || q; const id = String($('Webhook').first().json.query.id || '').replace(/[^A-Za-z0-9]/g, ''); const 비교 = String(f['비교견적코드'] || '').replace(/[^A-Za-z0-9]/g, ''); const 때 = String(f['발행일시'] || '').replace(/[^0-9TZ:.\\-]/g, ''); const 나 = \"OR({비교견적코드} = '\" + (id || 'none') + \"', {앞견적코드} = '\" + (id || 'none') + \"')\"; return (비교 && 때) ? \"OR(\" + 나 + \", AND({비교견적코드} = '\" + 비교 + \"', IS_AFTER({발행일시}, DATETIME_PARSE('\" + 때 + \"'))))\" : 나; })() }}",
        "returnAll": false,
        "limit": 1,
        "options": {
          "sort": {
            "property": [
              {
                "field": "발행일시",
                "direction": "desc"
              }
            ]
          }
        }
      },
      "alwaysOutputData": true
    }
  ],
  "connections": {
    "Webhook": {
      "main": [
        [
          {
            "node": "견적_조회",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "견적_조회": {
      "main": [
        [
          {
            "node": "가맹점_조회",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "응답조립": {
      "main": [
        [
          {
            "node": "Respond to Webhook",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "가맹점_조회": {
      "main": [
        [
          {
            "node": "다음견적_조회",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "다음견적_조회": {
      "main": [
        [
          {
            "node": "응답조립",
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
