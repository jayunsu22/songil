// 모양_추가 › 목록정리: 숨기지 않은 새 모양 목록 (고르기 창이 기본 모양 뒤에 붙인다). 누구나 읽음 - 모양 이름·설계뿐.
const rows = $input.all().flatMap((i) => (i.json && i.json.records) || []);
const 다 = rows.map((r) => {
  const f = r.fields || {};
  let 설계 = null;
  try { 설계 = JSON.parse(f.설계 || 'null'); } catch (e) { 설계 = null; }
  return { id: r.id, 이름: f.이름 || '', 분류: f.분류 || '', 묶음: f.묶음 || '', 배율: Number(f.배율) || 1, 설명: f.설명 || '', 작업설명: String(f.작업설명 || '').split('\n').map((x) => x.trim()).filter(Boolean), 설계, 만든때: f.만든때 || '' };
}).filter((m) => m.이름 && m.분류 && m.설계);
다.sort((a, b) => String(a.만든때).localeCompare(String(b.만든때)));
const 모양들 = 다.filter((m) => m.분류 !== '설정');
// 고르기 창에서 숨긴 이름들 ('설정' 줄은 모양이 아니라 따로 준다)
const 설정 = 다.filter((m) => m.분류 === '설정')[0];
return [{ json: { ok: true, 모양들, 숨김: (설정 && 설정.설계.숨김) || {}, 설정id: 설정 ? 설정.id : '' } }];
