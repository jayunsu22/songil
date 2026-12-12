// 호출 결과를 모아 하나로 응답한다. 하나라도 실패했으면 success:false 와 사유를 돌려준다 -
// 조용히 성공으로 넘기면 화면은 저장됐다고 믿는데 에어테이블은 옛값 그대로인 사고가 난다.
const all = $input.all().map(i => i.json || {});
const errors = all.filter(r => r.error).map(r => {
  const e = r.error;
  return typeof e === 'string' ? e : [e.message, e.description].filter(Boolean).join(' - ') || JSON.stringify(e);
});
return [{ json: { success: errors.length === 0, count: all.length, errors } }];
