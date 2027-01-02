const test = require('node:test');
const assert = require('node:assert');
const S = require('../quote_shapes.js');

test('문 품목만 문 분류', () => {
  ['방문', '방1문+틀', '화장실문', '현관문', '중문', '세탁실문', '실외기실문', '방화문', '문+틀'].forEach((n) => assert.strictEqual(S.분류(n), '문', n));
  ['중문틀', '문틀', '문틀만 시공', '붙박이장틀', '신발장틀', '냉장고장틀', '세면대장', '침대 프레임'].forEach((n) => assert.strictEqual(S.분류(n), '기타', n));
  ['몰딩', '크라운몰딩', '걸레받이', '몰딩 (실측)'].forEach((n) => assert.strictEqual(S.분류(n), '몰딩', n));
  ['아트월', '가벽', '웨인스코팅', '중간알판', '등박스', '아치'].forEach((n) => assert.strictEqual(S.분류(n), '벽', n));
  assert.strictEqual(S.분류('터닝도어'), '문');
  // 관리자 앱 실제 품목 이름들 (test/fixtures/admin_items_sample.json)
  const 기대 = { '방2문+틀': '문', '현관중문': '문', '거실베란다문': '문', '2층 출입문': '문', '아치문': '문', '현관방화문': '문',
    '방1아치문틀': '기타', '2층 방1 문틀': '기타', '거실프레임': '기타', '방1침대프레임': '기타',
    '거실샤시1': '샤시', '거실화장실샤시': '샤시', '방1몰딩': '몰딩', '주방걸레받이': '몰딩',
    '신발장1': '가구', '방1드레스룸수납장': '가구', '냉장고장': '가구', '싱크대': '싱크대', '거실 세탁실 싱크대': '싱크대', '화장대': '화장대',
    '주방중간알판': '벽', '방1가벽': '벽', '방1파티션': '벽', '방1등박스': '벽', '방2웨인스코팅': '벽', '아트월': '벽', 'tv 박스': '벽' };
  Object.keys(기대).forEach((n) => assert.strictEqual(S.분류(n), 기대[n], n));
  assert.strictEqual(S.분류(''), '');
  assert.strictEqual(S.분류('방문+틀 (문짝만 시공)'), '문');
});

test('가구·싱크대·화장대·샤시 분류', () => {
  ['붙박이장', '신발장', '신발장문짝', '수납장', '냉장고장문짝', '붙박이장문짝'].forEach((n) => assert.strictEqual(S.분류(n), '가구', n));
  ['싱크대', '싱크대 상부장', '싱크대 하부장'].forEach((n) => assert.strictEqual(S.분류(n), '싱크대', n));
  assert.strictEqual(S.분류('화장대'), '화장대');
  ['샤시1 (샤시(단창))', '시스템샤시', '상가샤시(한쪽시공)', '샤시(2중창)'].forEach((n) => assert.strictEqual(S.분류(n), '샤시', n));
  assert.strictEqual(S.기본배율('싱크대', '테두리 음각'), 1.3);
  assert.strictEqual(S.기본배율('싱크대', '판넬'), 1.3);   // 옛 이름
  assert.strictEqual(S.기본배율('샤시', '일반 2중창 + 레일'), 1.2);
  assert.strictEqual(S.근거글('세로홈', 1.5, '싱크대', '민자'), '세로홈 싱크대 기준 · 민자보다 시공 시간 1.5배');
  assert.strictEqual(S.근거글('일반 2중창 + 레일', 1.2, '샤시', '일반 단창'), '일반 2중창 + 레일 샤시 기준 · 일반 단창보다 시공 시간 1.2배');
});

test('깔기는 같은 분류끼리만', () => {
  const 이름 = { a: '싱크대 상부장', b: '싱크대 하부장', c: '방문', d: '붙박이장' };
  const 선택 = { a: { 난이도: 1 }, b: { 난이도: 1 }, c: { 난이도: 1 }, d: { 난이도: 1 } };
  선택.a.모양 = '판넬'; 선택.a.난이도 = 1.3;
  assert.deepStrictEqual(S.같은분류에깔기(선택, (id) => 이름[id], 'a', '판넬'), ['b']);
  assert.strictEqual(선택.c.모양, undefined);
  assert.strictEqual(선택.d.모양, undefined);
});

test('기본 배율과 근거 글', () => {
  assert.strictEqual(S.기본배율('문', '세로홈'), 1.5);
  assert.strictEqual(S.기본배율('문', '없는모양'), 1);
  assert.strictEqual(S.근거글('세로홈', 1.7), '세로홈 문 기준 · 민자보다 시공 시간 1.7배');
  assert.strictEqual(S.근거글('민자', 1), '민자 문 기준');
});

test('처음 고른 문 모양을 모양 없는 다른 문에 깐다 (고정 금액·다른 분류·이미 고른 것은 그대로)', () => {
  const 이름 = { a: '방문', b: '화장실문', c: '현관문', d: '싱크대', e: '중문' };  // d 는 싱크대라 안 깔린다
  const 선택 = { a: { 모양: '세로홈', 난이도: 1.5 }, b: { 난이도: 1 }, c: { 난이도: 1, 고정: { 금액: 1 } }, d: { 난이도: 1 }, e: { 모양: '민자', 난이도: 1 } };
  const 바뀐 = S.같은분류에깔기(선택, (id) => 이름[id], 'a', '세로홈');
  assert.deepStrictEqual(바뀐, ['b']);
  assert.strictEqual(선택.b.모양, '세로홈');
  assert.strictEqual(선택.b.난이도, 1.5);
  assert.strictEqual(선택.c.모양, undefined);
  assert.strictEqual(선택.d.모양, undefined);
  assert.strictEqual(선택.e.모양, '민자');
});

test('근거 사진: 자기 사진 먼저, 없으면 같은 모양 문 사진', () => {
  const 줄들 = [
    { 체크_ID: 'a', 품목명: '방문', 모양: '세로홈' },
    { 체크_ID: 'b', 품목명: '화장실문', 모양: '세로홈' },
    { 체크_ID: 'c', 품목명: '현관문', 모양: '민자' },
  ];
  const 있음 = (id) => id === 'a';
  assert.strictEqual(S.근거사진ID(줄들, 줄들[0], 있음), 'a');
  assert.strictEqual(S.근거사진ID(줄들, 줄들[1], 있음), 'a');
  assert.strictEqual(S.근거사진ID(줄들, 줄들[2], 있음), '');
});

test('업체가 모양 탭을 누르면 금액이 배율 비로 바뀐다 (손 조정한 배율 기준)', () => {
  const 줄 = { 모양: '세로홈', 난이도: 1.5, 표시금액: 750000, 인건비표시금액: 600000,
    모양들: [{ 이름: '민자', 배율: 1 }, { 이름: '판넬문', 배율: 1.3 }, { 이름: '세로홈', 배율: 1.5 }] };
  assert.strictEqual(S.금액비(줄, '세로홈'), 1);
  assert.strictEqual(S.금액비(줄, undefined), 1);
  const 민자 = S.비곱한줄(줄, S.금액비(줄, '민자'));
  assert.strictEqual(민자.표시금액, 500000);
  assert.strictEqual(민자.인건비표시금액, 400000);
  const 손 = Object.assign({}, 줄, { 난이도: 1.7, 표시금액: 850000 });
  assert.strictEqual(S.비곱한줄(손, S.금액비(손, '민자')).표시금액, 500000);
});

test('문 모양 12가지 그림 · 판넬문 MDF 막기 (12/13)', () => {
  const Q = require('../quote_shapes.js');
  const 문 = Q.모양들('문', '방1문');   // 중문·현관문 모양은 그 품목에만
  assert.strictEqual(문.length, 13);
  assert.strictEqual(문[0].이름, '민자');
  문.forEach((m) => assert.ok(Q.문그림(m.이름).indexOf('<svg') === 0, m.이름 + ' 그림'));
  assert.strictEqual(Q.기본배율('문', '사각 몰딩 판넬'), 2.0);
  assert.strictEqual(Q.기본배율('문', '6판 판넬'), 2.0);
  // 옛 견적의 '판넬문' 은 사각 몰딩 판넬로
  assert.strictEqual(Q.기본배율('문', '판넬문'), 2.0);
  assert.ok(Q.MDF가능('문', '6판 판넬'));
  assert.ok(!Q.MDF가능('문', '세로홈'));
  assert.ok(!Q.MDF가능('가구', '판넬'));
  assert.strictEqual(Q.MDF단계그림('사각 몰딩 판넬').length, 3);
  assert.strictEqual(Q.MDF단계그림('민자').length, 0);
  assert.ok(Q.근거글('6판 판넬', 2, '문', '민자', true).indexOf('MDF') > 0);
  assert.strictEqual(Q.근거글('세로홈', 1.5, '문', '민자', true), '세로홈 문 기준 · 민자보다 시공 시간 1.5배');
  // MDF 막기도 같은 문에 같이 깔린다
  const 선택 = { a: { 난이도: 2, 모양: '6판 판넬', MDF: true }, b: { 난이도: 1 } };
  Q.같은분류에깔기(선택, (id) => ({ a: '방1문', b: '욕실문' }[id]), 'a', '6판 판넬', true);
  assert.deepStrictEqual(선택.b, { 난이도: 2, 모양: '6판 판넬', MDF: true });
});

test('가구 문짝 × 손잡이, 샤시 그림 12가지 (12/22)', () => {
  const 원래 = S.모양들('가구').filter((m) => !m.그림);
  assert.strictEqual(원래.length, 8);
  assert.strictEqual(S.모양들('샤시').length, 12);
  assert.strictEqual(S.배율('가구', '테두리 음각', '바 손잡이'), 1.43);
  assert.strictEqual(S.배율('문', '세로홈', '바 손잡이'), 1.5);   // 문엔 손잡이 안 곱함
  assert.ok(S.그림분류('싱크대') && S.그림분류('샤시') && S.그림분류('문') && !S.그림분류('몰딩'));
  원래.forEach((m) => assert.ok(S.그림('가구', m.이름, { 손잡이: '노브' }).indexOf('<svg') === 0, m.이름));
  S.모양들('샤시').forEach((m) => assert.ok(S.그림('샤시', m.이름).indexOf('<svg') === 0, m.이름));
  S.손잡이표.forEach((h) => assert.ok(S.손잡이그림(h.이름).indexOf('<svg') === 0, h.이름));
  assert.ok(S.그림('가구', '민자', { two: true }).indexOf('scale(-1,1)') > 0);
  assert.strictEqual(S.근거글('루바', 1.98, '가구', '민자', false, '바 손잡이'), '루바 · 바 손잡이 가구 기준 · 민자보다 시공 시간 2.0배');
  const 선택 = { a: { 난이도: 1.43, 모양: '테두리 음각', 손잡이: '바 손잡이' }, b: { 난이도: 1 } };
  S.같은분류에깔기(선택, (id) => ({ a: '붙박이장', b: '신발장' }[id]), 'a', '테두리 음각', false, '바 손잡이');
  assert.deepStrictEqual(선택.b, { 난이도: 1.43, 모양: '테두리 음각', 손잡이: '바 손잡이' });
});

test('화장대에는 방문처럼 생긴 문짝이 안 나오고 화장대 모양만 (12/25)', () => {
  const 이름들 = S.모양들('화장대', '화장대').map((m) => m.이름);
  assert.deepStrictEqual(이름들, ['민자'].concat(S.더모양.화장대.map((m) => m.이름)));
  assert.deepStrictEqual(S.모양들('가구', '화장대').map((m) => m.이름), 이름들);   // 난이도 설정 화면
  assert.ok(S.그림('화장대', '민자').includes('/shape_img/vanity0.webp') && !S.그림('가구', '민자').includes('vanity'));
  assert.ok(S.모양들('가구', '붙박이장').some((m) => m.이름 === '루바') && !S.모양들('가구', '붙박이장').some((m) => m.이름 === '거울 옆 키큰장'));
  // 전에 고른 줄은 배율·그림 그대로, 견적서에도 고른 것은 남는다
  assert.strictEqual(S.배율('화장대', '루바'), 1.8);
  assert.ok(S.견적모양들('화장대', '루바', '', '화장대').some((m) => m.이름 === '루바'));
});

test('더 넣은 모양 60가지: 그 품목에만, 그림 파일, 지우기 (12/23)', () => {
  const fs = require('fs'), path = require('path');
  const 새 = (분, 품목) => S.모양들(분, 품목).filter((m) => m.그림).length;
  assert.deepStrictEqual([새('가구', '붙박이장'), 새('가구', '신발장'), 새('가구', '냉장고장'), 새('싱크대', '싱크대'), 새('화장대', '화장대')], [10, 10, 10, 21, 10]);
  assert.deepStrictEqual([새('문', '중문'), 새('문', '현관문'), 새('문', '방1문'), 새('문', '욕실문')], [10, 9, 0, 0]);
  // 상부장만 하는 품목에 '하부장' 모양이 나오지 않는다
  assert.ok(!S.모양들('가구', '싱크대 상부장').some((m) => m.이름 === '서랍 많은 하부장'));
  assert.ok(!S.모양들('가구', '싱크대 하부장').some((m) => m.이름 === '가로로 긴 상부장 2단'));
  const 모두 = Object.values(S.더모양).flat(), 이름들 = 모두.map((m) => m.이름);
  assert.strictEqual(모두.length, 76);
  assert.strictEqual(new Set(이름들).size, 76);
  모두.forEach((m) => assert.ok(fs.existsSync(path.join(__dirname, '..', 'shape_img', m.그림 + '.webp')), m.이름 + ' 그림 파일'));
  assert.ok(S.그림('문', '간살문', { w: 40, h: 72 }).startsWith('<img src="/shape_img/mid7.webp'));
  // 중문에 고른 모양이 방문·현관문에 깔리지 않는다
  const 선택 = { a: { 난이도: 1.8, 모양: '간살문' }, b: { 난이도: 1 }, c: { 난이도: 1 } };
  assert.deepStrictEqual(S.같은분류에깔기(선택, (id) => ({ a: '중문', b: '방1문', c: '현관문' }[id]), 'a', '간살문'), []);
  // 지우면 견적서에 안 실리고, 고른 것은 남는다. 배율 설정은 문에도
  const 전 = S.숨김목록();
  S.숨김넣기({ 문: ['간살문', '3연동 통유리'], 아일랜드: ['의자 놓는 홈바'], 배율: { 문: { '3단 몰딩': 1.7 } } });
  const 실린 = S.견적모양들('문', '간살문', '', '중문').map((m) => m.이름);
  assert.ok(실린.includes('간살문') && !실린.includes('3연동 통유리'));
  assert.ok(S.숨겼나('싱크대', '의자 놓는 홈바'));
  assert.strictEqual(S.배율('문', '3단 몰딩'), 1.7);
  S.숨김넣기(전);
});

test('새 모양 추가: 설계로 그림·배율·작업설명 (12/23)', () => {
  const Q = require('../quote_shapes.js');
  const D = require('../quote_shape_design.js');
  // 이상한 값은 정해진 범위·종류로
  const d = D.정리('문', { 칸들: [{ 높이: 99, 종류: '<script>', 가로살: 500 }] });
  assert.deepStrictEqual(d.칸들[0], { 높이: 10, 종류: '민자', 가로살: 20, 세로살: 0 });
  assert.ok(!D.문그림({ 칸들: [{ 종류: '"><img onerror=1>' }] }).includes('onerror'));
  Q.새모양넣기([{ 이름: '시험 새 문', 분류: '문', 배율: 1.7, 작업설명: ['실리콘 작업 필요'], 설계: { 칸들: [{ 종류: '블라인드' }] } },
    { 이름: '민자', 분류: '문', 배율: 1.9, 설계: { 칸들: [] } },
    { 이름: '시험 새 장', 분류: '가구', 배율: 1.4, 설계: { 칸들: [{ 종류: '유리' }] } }]);
  assert.strictEqual(Q.배율('문', '시험 새 문'), 1.7);
  assert.strictEqual(Q.배율('문', '민자'), 1, '기본 모양은 덮지 않는다');
  assert.deepStrictEqual(Q.작업설명('문', '시험 새 문'), ['실리콘 작업 필요']);
  assert.ok(Q.그림('문', '시험 새 문').startsWith('<svg'));
  assert.strictEqual(Q.배율('싱크대', '시험 새 장', '바 손잡이'), 1.54);
  assert.ok(Q.그림('화장대', '시험 새 장', { two: true }).includes('scale(-1,1)'));
});

test('손잡이 새로 넣기 · 숨기기 (12/23)', () => {
  const Q = require('../quote_shapes.js');
  const D = require('../quote_shape_design.js');
  assert.deepStrictEqual(D.정리('손잡이', { 종류: '<b>', 길이: 999 }), { 종류: '막대', 방향: '세로', 자리: '가운데', 쪽: '옆', 길이: 220 });
  D.손잡이종류.forEach((k) => assert.ok(/^<(rect|circle|path)/.test(D.손잡이짝({ 종류: k })), k));
  Q.새모양넣기([{ 이름: '긴 가로 막대', 분류: '손잡이', 배율: 1.2, 설계: { 종류: '막대', 방향: '가로' } },
    { 이름: '노브', 분류: '손잡이', 배율: 1.9, 설계: { 종류: '홈' } }]);
  assert.strictEqual(Q.손잡이배율('가구', '노브'), 1, '기본 손잡이는 덮지 않는다');
  assert.strictEqual(Q.배율('싱크대', '테두리 음각', '긴 가로 막대'), 1.56);
  assert.ok(Q.손잡이그림('긴 가로 막대').startsWith('<svg'));
  assert.ok(Q.그림('가구', '민자', { 손잡이: '긴 가로 막대' }).length > Q.그림('가구', '민자').length);
  // 숨겨도 그림·배율은 그대로 (이미 낸 견적서), 민자는 못 숨긴다, 가구·싱크대·화장대는 같이 숨는다
  Q.숨김넣기({ 가구: ['루바', '민자'], 손잡이: ['노브'] });
  assert.ok(Q.숨겼나('싱크대', '루바') && Q.숨겼나('손잡이', '노브') && !Q.숨겼나('가구', '민자') && !Q.숨겼나('문', '루바'));
  assert.strictEqual(Q.배율('가구', '루바', '노브'), 1.8);
  assert.ok(Q.그림('가구', '루바').startsWith('<svg'));
  Q.숨김넣기({});
});

test('모양_추가 n8n: 숨긴 이름 줄은 모양 목록과 따로 준다 (12/23)', () => {
  const fs = require('fs'), path = require('path');
  const 돌리기 = (f, $input) => new Function('$input', fs.readFileSync(path.join(__dirname, '../n8n/shape_custom', f), 'utf8'))($input);
  const rec = (id, f) => ({ id, fields: Object.assign({}, f, { 설계: JSON.stringify(f.설계) }) });
  const j = 돌리기('list.js', { all: () => [{ json: { records: [rec('recA', { 이름: '새', 분류: '손잡이', 설계: { 종류: '홈' } }), rec('recB', { 이름: '고르기 숨김', 분류: '설정', 설계: { 숨김: { 가구: ['루바'] } } })] } }] })[0].json;
  assert.strictEqual(j.모양들.length, 1);
  assert.deepStrictEqual(j.숨김, { 가구: ['루바'] });
  assert.strictEqual(j.설정id, 'recB');
  const s = 돌리기('save.js', { first: () => ({ json: { body: { 이름: '고르기 숨김', 분류: '설정', 설계: { 숨김: { 문: ['통유리'] } } } } }) })[0].json;
  assert.strictEqual(s.method, 'POST');
  assert.strictEqual(s.body.fields.분류, '설정');
});

test('모양 순서 · 배율 설정 (12/23)', () => {
  const Q = require('../quote_shapes.js');
  Q.숨김넣기({ 가구: ['루바'], 순서: { 가구: ['세로홈', '민자'], 손잡이: ['노브'] }, 배율: { 가구: { 세로홈: 2.4, 민자: 3, '테두리 음각': 9 }, 손잡이: { 노브: 1.2 } } });
  assert.deepStrictEqual(Q.모양들('싱크대').slice(0, 3).map((m) => m.이름), ['세로홈', '민자', '오픈 선반']);
  assert.strictEqual(Q.손잡이들()[0].이름, '노브');
  assert.strictEqual(Q.배율('가구', '세로홈', '노브'), 2.88);
  assert.strictEqual(Q.배율('가구', '민자'), 1, '민자는 기준이라 늘 1.0');
  assert.strictEqual(Q.배율('가구', '테두리 음각'), 3, '3.0 까지만');
  assert.strictEqual(Q.배율('문', '세로홈'), 1.5, '문은 따로');
  assert.deepStrictEqual([Q.처음배율('가구', '세로홈'), Q.처음순서('가구')[0]], [1.5, '민자']);
  // 저장했다가 다시 읽어도 같다 (숨긴 이름도 같이)
  const 담은 = JSON.parse(JSON.stringify(Q.숨김목록()));
  assert.deepStrictEqual(Q.숨김넣기(담은), 담은);
  assert.ok(Q.숨겼나('가구', '루바'));
  // 견적서에 싣는 모양들: 숨긴 것은 빼고, 고른 것은 숨겼어도 둔다. 오픈 선반엔 손잡이를 안 곱한다
  const 이름들 = (고른) => Q.견적모양들('가구', 고른, '노브').map((m) => m.이름);
  assert.ok(!이름들('민자').includes('루바') && 이름들('루바').includes('루바'));
  assert.strictEqual(Q.견적모양들('가구', '민자', '노브').find((m) => m.이름 === '오픈 선반').배율, 1.3);
  Q.숨김넣기({});
  assert.strictEqual(Q.배율('가구', '세로홈'), 1.5);
});

test('새 모양은 모든 품목에: 몰딩·벽·기타는 설계.품목 으로 읽는다 (12/23)', () => {
  const 새 = { 이름: '시험 이중 몰딩', 분류: '가구', 묶음: '몰딩 · 걸레받이', 배율: 1.6, 작업설명: ['코킹 작업 필요'], 설계: { 품목: '몰딩' } };
  assert.equal(S.새모양분류(새), '몰딩');
  assert.equal(S.새모양분류({ 분류: '가구', 설계: { 칸들: [] } }), '가구');
  assert.equal(S.새모양넣기([새]), 1);
  assert.equal(S.배율('몰딩', '시험 이중 몰딩'), 1.6);
  assert.ok(!S.모양들('가구').some((m) => m.이름 === '시험 이중 몰딩'), '가구 문짝에는 안 섞인다');
  assert.deepEqual(S.작업설명('몰딩', '시험 이중 몰딩'), ['코킹 작업 필요']);
  assert.equal(S.새모양설계('몰딩', '시험 이중 몰딩'), null);
  const 견적 = S.견적모양들('몰딩', '시험 이중 몰딩', '').find((m) => m.이름 === '시험 이중 몰딩');
  assert.deepEqual(견적, { 이름: '시험 이중 몰딩', 배율: 1.6 });
});

test('새 가구 문짝은 고른 품목에만 나온다 (12/23)', () => {
  const Q = S, 이름 = '시험 품목 문짝';
  Q.새모양넣기([{ 이름, 분류: '가구', 배율: 1.4, 설계: { 칸들: [{ 종류: '민자' }], 품목들: ['신발장', '수납장', '붙박이장'] } }]);
  const 있나 = (분, 품목) => Q.모양들(분, 품목).some((m) => m.이름 === 이름);
  assert.ok(있나('가구', '신발장') && 있나('가구', '안방 붙박이장') && 있나('가구', '주방 수납장'));
  assert.ok(!있나('가구', '냉장고장') && !있나('싱크대', '싱크대 상부장') && !있나('화장대', '화장대'));
  assert.ok(있나('가구'), '품목을 안 주면(설정 화면) 다 보인다');
  // 견적서 탭: 안 맞는 품목엔 없고, 이미 고른 줄에는 남는다
  assert.ok(!Q.견적모양들('싱크대', '민자', '', '싱크대').some((m) => m.이름 === 이름));
  assert.ok(Q.견적모양들('싱크대', 이름, '', '싱크대').some((m) => m.이름 === 이름));
  // 같은 분류에 깔 때도 안 맞는 품목은 건너뛴다
  const 선택 = { a: { 모양: 이름 }, b: {}, c: {} }, 명 = { a: '신발장', b: '수납장', c: '냉장고장' };
  assert.deepEqual(Q.같은분류에깔기(선택, (id) => 명[id], 'a', 이름), ['b']);
});

test('민자가 아니면 품목설명의 민자 기준 줄만 뺀다 (12/23)', () => {
  const 글 = '문짝은 앞면만 시공하는 기준입니다.\n민자 문짝 시공 기준입니다.\n문짝 상태에따라 금액이 조정됩니다.';
  assert.equal(S.모양맞춘설명(글, '민자'), 글);
  assert.equal(S.모양맞춘설명(글, ''), 글);
  assert.equal(S.모양맞춘설명(글, '오픈 선반'), '문짝은 앞면만 시공하는 기준입니다.\n문짝 상태에따라 금액이 조정됩니다.');
  assert.equal(S.모양맞춘설명('민자문짝 시공 기준입니다.', '루바'), '');
  assert.equal(S.모양맞춘설명('민자문 기준 금액입니다.\n문 상태', '가로홈'), '문 상태');
  assert.equal(S.모양맞춘설명('민자보다 금액이 올라가는 기준입니다.', '루바'), '민자보다 금액이 올라가는 기준입니다.');
});

test('품목설명 고친 줄: 에어테이블 글이 그대로일 때만 쓰고, 모양 목록에는 안 섞인다', () => {
  const 줄 = { id: 'r1', 이름: '설명 방문', 분류: '손잡이', 배율: 1, 설계: { 품목: '품목설명', 대상: '방문', 글: '새 글', 원래: '옛 글\n' } };
  S.품목설명넣기([줄]);
  assert.strictEqual(S.새모양넣기([줄]), 0);
  assert.strictEqual(S.품목설명('방문', '옛 글'), '새 글');
  assert.strictEqual(S.품목설명('방문', '에어테이블에서 고친 글'), '에어테이블에서 고친 글');
  assert.strictEqual(S.품목설명('문짝', '옛 글'), '옛 글');
  S.품목설명넣기([]);
  assert.strictEqual(S.품목설명('방문', '옛 글'), '옛 글');
});

test('아일랜드는 싱크대 모양으로 통합 (12/25 사장님)', () => {
  const 섬들 = (품목) => S.모양들(S.분류(품목), 품목).filter((m) => m.아일랜드).length;
  assert.deepStrictEqual(['싱크대', '20평 싱크대 전체', '싱크대 하부장', '싱크대 상부장', '신발장', '냉장고장', '화장대'].map(섬들), [11, 11, 11, 0, 0, 0, 0]);
  assert.ok(S.더모양.아일랜드.every((m) => m.배율 > 1));
  // 견적서: 아일랜드 줄에는 아일랜드끼리만, 다른 줄에는 안 나온다
  assert.ok(S.견적모양들('싱크대', '의자 놓는 홈바', '', '싱크대').every((m) => S.섬모양(m.이름)));
  assert.ok(!S.견적모양들('싱크대', '민자', '', '싱크대').some((m) => S.섬모양(m.이름)));
  assert.strictEqual(S.근거글('의자 놓는 홈바', 1.5, '싱크대', '앞으로 나온 아일랜드'), '의자 놓는 홈바 싱크대 기준 · 아일랜드 없는 싱크대보다 시공 시간 1.5배');
  assert.deepStrictEqual(S.같은분류에깔기({ a: { 모양: '의자 놓는 홈바' }, b: { 난이도: 1 } }, () => '싱크대', 'a', '의자 놓는 홈바'), []);
  // 아일랜드 칸에 저장해 둔 순서도 살아 있다. 문짝은 처음 순서 그대로 앞에
  const 전 = S.숨김목록();
  S.숨김넣기({ 순서: { 아일랜드: ['거실 쪽도 문짝'] } });
  assert.strictEqual(S.모양들('싱크대', '싱크대')[0].이름, '민자');
  assert.strictEqual(S.모양들('싱크대', '싱크대').filter((m) => m.아일랜드)[0].이름, '거실 쪽도 문짝');
  S.숨김넣기(전);
});

// 🪟 종류 '시스템 2중창' 을 없애고 2중창의 모양으로 (2027-01-02 사장님)
test('시스템 2중창: 새로 고르는 목록엔 없고, 2중창 모양 ×1.5 로 있다', () => {
  const 이름 = S.모양들('샤시').map((m) => m.이름), 둘 = S.시스템둘모양;
  assert.ok(!이름.includes('시스템 2중창') && 이름.includes(둘));
  assert.strictEqual(S.기본배율('샤시', 둘), 1.5);
  assert.ok(S.샤시것('샤시(2중창)').includes(둘));
  assert.ok(S.샤시맞나(둘, '샤시(2중창)') && !S.샤시맞나(둘, '샤시(단창)') && !S.샤시맞나(둘, '시스템샤시'));
  assert.ok(S.그림('샤시', 둘).includes('<svg') && S.그림('샤시', '시스템 2중창').includes('<svg'));
  // 전에 고른 줄: 배율 1 그대로, 견적서에도 실린다
  assert.strictEqual(S.기본배율('샤시', '시스템 2중창'), 1);
  assert.ok(S.견적모양들('샤시', '시스템 2중창').some((m) => m.이름 === '시스템 2중창'));
  assert.ok(!S.견적모양들('샤시', '일반 2중창').some((m) => m.이름 === '시스템 2중창'));
});
test('옛시스템정리: 탭을 빼고 순번을 맞춘다, 그 종류로 낸 줄은 그대로', () => {
  const 들 = ['샤시(단창)', '샤시(2중창)', '시스템샤시', '시스템 2중창', '상가샤시(한쪽시공)'].map((n, i) => ({ 품목명: '샤시1 (' + n + ')', 표시금액: i }));
  const 줄 = (종류) => ({ 종류, 종류들: 들, 모양들: [{ 이름: '일반 2중창', 배율: 1 }] });
  const a = S.옛시스템정리(줄(2)), b = S.옛시스템정리(줄(4)), c = S.옛시스템정리(줄(3));
  assert.deepStrictEqual([a.종류, a.종류들.length, a.종류들[a.종류].표시금액], [2, 4, 2]);
  assert.strictEqual(b.종류들[b.종류].표시금액, 4);
  assert.deepStrictEqual([c.종류, c.종류들.length], [3, 5]);
  assert.deepStrictEqual(a.모양들[1], { 이름: S.시스템둘모양, 배율: 1.5 });
  const 문 = { 품목명: '방문' }; assert.strictEqual(S.옛시스템정리(문), 문);
});
test('깔기: 2중창 모양은 단창·시스템 줄에 안 깔린다', () => {
  const 선택 = { a: {}, b: {}, c: {} }, 종 = { a: '샤시(2중창)', b: '샤시(단창)', c: '샤시(2중창)' };
  assert.deepStrictEqual(S.같은분류에깔기(선택, () => '샤시1', 'a', S.시스템둘모양, false, '', (id) => 종[id]), ['c']);
  assert.strictEqual(선택.c.난이도, 1.5);
});
