// 저장준비에서 만든 코드를 그대로 돌려준다 (Airtable 응답 모양은 노드 버전마다 달라 안 믿는다)
const p = $('P 저장준비').first().json;
return [{ json: { success: true, 견적코드: p.견적코드 } }];
