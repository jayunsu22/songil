const b = $input.first().json.body || $input.first().json;

// 견적코드는 추측 불가능해야 한다. 순번을 쓰면 남의 견적서가 주소만 바꿔서 열린다.
// 혼동되는 글자(0/O, 1/I/l)를 뺀 31자에서 8자 (현장견적_발행과 같은 방식).
const AB = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const code = Array.from({ length: 8 }, () => AB[Math.floor(Math.random() * AB.length)]).join('');

const 현장ID = String(b.현장ID || '');
const out = {
  견적코드: code,
  현장명: String(b.현장명 || '').trim(),
  발행일시: new Date().toISOString(),   // 서버 시각. 폰 시계가 틀어져 있을 수 있다
  스냅샷: JSON.stringify(b.스냅샷 || {}),
  총액: Math.round(Number(b.총액) || 0),
  부가세_별도표기: b.부가세_별도표기 !== false,
  메모: String(b.메모 || '').trim(),
};
// 링크 필드는 배열이어야 한다. 형식이 아니면 아예 빼서 저장 자체는 되게 한다.
if (/^rec[A-Za-z0-9]{14}$/.test(현장ID)) out.현장 = [현장ID];

return [{ json: out }];
