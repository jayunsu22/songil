// 모양_추가 › 결과정리: Gemini 답에서 이름·설명·묶음·배율·설계만 꺼낸다. 설계 숫자 범위는 폰(ShapeDesign.정리)이 다시 다듬는다.
const g = $input.first().json || {};
const 분류 = $('프롬프트').first().json.분류;
let t = '';
try { t = g.candidates[0].content.parts.map((p) => p.text || '').join(''); } catch (e) { t = ''; }
let d = null;
try { d = JSON.parse(t); } catch (e) {
  const m = t.match(/\{[\s\S]*\}/);
  if (m) { try { d = JSON.parse(m[0]); } catch (e2) { d = null; } }
}
if (!d || typeof d !== 'object' || !d.설계) return [{ json: { ok: false, error: g.error ? 'AI 응답 오류' : '그림을 못 만들었어요' } }];
const 글 = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').slice(0, n);
const 배율 = Math.max(1, Math.min(2, Math.round((Number(d.배율) || 1) * 10) / 10));
const 작업설명 = (Array.isArray(d.작업설명) ? d.작업설명 : []).map((x) => 글(x, 40).trim()).filter(Boolean).slice(0, 6);
return [{ json: { ok: true, 분류, 이름: 글(d.이름, 20), 설명: 글(d.설명, 24), 묶음: 글(d.묶음, 20), 배율, 작업설명, 설계: d.설계 } }];
