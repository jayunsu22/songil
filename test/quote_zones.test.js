// 방문견적 MASTER 구역 손질 (quote_zones.js): 구역별 몰딩·걸레받이, 도면 품목, 시스템 2중창, 반창
const test = require('node:test');
const assert = require('node:assert');
const Z = require('../quote_zones.js');
const RP = require('../request_price.js');

/* 30평 전체공통 몰딩 110m · 걸레받이 100m, 공통 품목 하나, 거실·방1~방3·주방 */
function 마스터() {
  const 품 = (id, 이름, 덧) => Object.assign({ 체크_ID: id, 표시_품목명: 이름, 적용평형: '공통', 옵션들: [{ 품목명: 이름, 인건비단가: 10000 }] }, 덧 || {});
  return [
    { 구역: '전체공통', items: [
      품('z01_전체공통_몰딩 (30평)', '몰딩 (30평)', { 적용평형: '30평', 평형별_설정길이: 110, 옵션들: [{ 품목명: '몰딩', 품목설명: '천장 몰딩' }] }),
      품('z01_전체공통_걸레받이 (30평)', '걸레받이 (30평)', { 적용평형: '30평', 평형별_설정길이: 100 }),
      품('z01_전체공통_도배', '도배'),
    ] },
    { 구역: '거실', items: [품('z02_거실_샤시', '거실샤시', { 옵션들: [{ 품목명: '샤시(2중창)' }, { 품목명: '샤시(단창)' }, { 품목명: '시스템샤시', 품목설명: '시스템' }] })] },
    { 구역: '방1', items: [품('z03_방1_문', '방1문')] },
    { 구역: '방2', items: [] },
    { 구역: '방3', items: [품('z05_방3_문', '방3문')] },
    { 구역: '주방', items: [품('z06_주방_싱크대', '싱크대')] },
  ];
}
const 구역 = (zones, 이름) => zones.find((z) => z.구역 === 이름);
const 파생들 = (zones, 이름) => 구역(zones, 이름).items.filter((it) => it.파생);

test('방개수: 1~5 그대로, 그 밖은 3', () => {
  assert.deepStrictEqual([1, 5, '2', 0, 6, '', undefined].map(Z.방개수), [1, 5, 2, 3, 3, 3, 3]);
});

test('나눈길이: 30평 110m 에 방 3개면 거실 55m, 방마다 18.3m', () => {
  assert.strictEqual(Z.나눈길이(110, true, 3), 55);
  assert.strictEqual(Z.나눈길이(110, false, 3), 18.3);
  assert.strictEqual(Z.나눈길이(110, false, 2), 27.5);
});

test('파생품목붙이기: 거실·방1~방3 에 몰딩·걸레받이가 붙고 주방·전체공통엔 안 붙는다', () => {
  const zones = 마스터();
  Z.파생품목붙이기(zones, { 방수: 3, 방수고름: true, 도면품목: [], 선택: {} });
  assert.deepStrictEqual(파생들(zones, '거실').map((it) => [it.표시_품목명, it.평형별_설정길이]), [['몰딩 (30평)', 55], ['걸레받이 (30평)', 50]]);
  assert.deepStrictEqual(파생들(zones, '방1').map((it) => it.평형별_설정길이), [18.3, 16.7]);
  assert.strictEqual(파생들(zones, '방2').length, 2);   // 품목이 없던 방도 붙는다 (z00)
  assert.strictEqual(파생들(zones, '방2')[0].체크_ID, 'z00_방2_몰딩 (30평)_30평');
  assert.strictEqual(파생들(zones, '주방').length, 0);
  assert.strictEqual(파생들(zones, '전체공통').length, 0);
  const m = 파생들(zones, '방1')[0];
  assert.strictEqual(m.체크_ID, 'z03_방1_몰딩 (30평)_30평');
  assert.strictEqual(m.파생기준, 'z01_전체공통_몰딩 (30평)');
  assert.strictEqual(m.품목_순서, 900);
  assert.strictEqual(m.견적기준, '방 하나 18.3m 기준입니다');
  assert.strictEqual(m.옵션들[0].품목설명, '천장 몰딩\n방 몫 18.3m (전체 110m 의 50% 를 방 3개로 나눔)');
});

test('파생품목붙이기: 방 개수를 바꾸면 옛 줄은 떼고, 체크해 둔 파생 품목 수량도 새 길이로', () => {
  const zones = 마스터();
  const 선택 = {};
  Z.파생품목붙이기(zones, { 방수: 3, 방수고름: true, 도면품목: [], 선택: 선택 });
  선택['z03_방1_몰딩 (30평)_30평'] = { 수량: 18.3 };
  Z.파생품목붙이기(zones, { 방수: 2, 방수고름: true, 도면품목: [], 선택: 선택 });
  assert.strictEqual(파생들(zones, '방1').length, 2);
  assert.strictEqual(선택['z03_방1_몰딩 (30평)_30평'].수량, 27.5);
});

test('시스템2중창붙이기: 시스템샤시 바로 뒤에 한 번만', () => {
  const zones = 마스터();
  Z.시스템2중창붙이기(zones);
  Z.시스템2중창붙이기(zones);
  const 옵션 = 구역(zones, '거실').items[0].옵션들;
  assert.deepStrictEqual(옵션.map((o) => o.품목명), ['샤시(2중창)', '샤시(단창)', '시스템샤시', '시스템 2중창']);
  assert.strictEqual(옵션[3].품목설명, '시스템\n시스템샤시 앞에 일반샤시(단창)를 더 시공합니다 (2중창)');
  assert.strictEqual(옵션[3].단창없음, undefined);
});

test('도면품목붙이기: 기준 품목을 그 구역에 붙이고, 다시 부르면 옛 것을 뗀다', () => {
  const zones = 마스터();
  const 도면 = [{ id: 'd1', 구역: '방1', 기준: 'z02_거실_샤시', 이름: '방1샤시' }, { id: 'd2', 구역: '없는방', 기준: 'z02_거실_샤시', 이름: 'x' }];
  Z.파생품목붙이기(zones, { 방수: 3, 방수고름: true, 도면품목: 도면, 선택: {} });
  const d = 구역(zones, '방1').items.find((it) => it.도면추가);
  assert.deepStrictEqual([d.체크_ID, d.표시_품목명, d.품목_순서, d.적용평형, d.옵션들.length], ['d1', '방1샤시', 950, '공통', 4]);
  Z.도면품목붙이기(zones, []);
  assert.strictEqual(구역(zones, '방1').items.some((it) => it.도면추가), false);
});

test('이중계산찾기: 전체공통 몰딩과 방1 몰딩을 같이 체크하면 겹침', () => {
  const zones = 마스터();
  Z.파생품목붙이기(zones, { 방수: 3, 방수고름: true, 도면품목: [], 선택: {} });
  const 전체 = 구역(zones, '전체공통').items[0], 방1 = 파생들(zones, '방1')[0];
  assert.strictEqual(Z.이중계산찾기(zones, 방1, { 방수: 3, 방수고름: true, 선택: {} }), null);
  assert.strictEqual(Z.이중계산찾기(zones, 방1, { 방수: 3, 방수고름: true, 선택: { [전체.체크_ID]: {} } }), 전체);
  assert.strictEqual(Z.이중계산찾기(zones, 전체, { 방수: 3, 방수고름: true, 선택: { [방1.체크_ID]: {} } }), 방1);
  assert.strictEqual(Z.이중계산찾기(zones, 구역(zones, '방1').items[0], { 방수: 3, 방수고름: true, 선택: { [전체.체크_ID]: {} } }), null);   // 몰딩이 아닌 품목
});

test('반창: 60% (request_price.js 한 곳), 샤시 품목만', () => {
  assert.strictEqual(RP.반창비율, 0.6);
  assert.strictEqual(Z.반창소모량(5.1, true), 3.06);
  assert.strictEqual(Z.반창소모량(5.1, false), 5.1);
  assert.strictEqual(Z.샤시품목인가({ 표시_품목명: '거실창', 옵션들: [{ 품목명: '시스템샤시' }] }), true);
  assert.strictEqual(Z.샤시품목인가({ 표시_품목명: '거실샤시1' }), true);
  assert.strictEqual(Z.샤시품목인가({ 표시_품목명: '방1문', 옵션들: [{ 품목명: '방문' }] }), false);
});

// 🪟 시스템 2중창 금액 = 시스템샤시 + 단창 (12/12 사장님). 단창이 없는 품목만 시스템 단가 그대로 (단창없음)
test('시스템2중창붙이기: 단창이 있으면 시스템샤시 + 단창 금액, 없으면 단창없음', () => {
  const C = require('../quote_calc.js');
  const zones = [{ 구역: '거실', items: [
    { 체크_ID: 'a', 표시_품목명: '거실샤시', 옵션들: [
      { 품목명: '샤시(단창)', 인건비단가: 58000, 자재비단가: 9000, 자재소모량: 1 },
      { 품목명: '시스템샤시', 인건비단가: 90000, 자재비단가: 9000, 자재소모량: 1 }] },
    { 체크_ID: 'b', 표시_품목명: '방샤시', 옵션들: [{ 품목명: '시스템샤시', 인건비단가: 90000, 자재비단가: 9000, 자재소모량: 1 }] },
  ] }];
  Z.시스템2중창붙이기(zones);
  const o = zones[0].items[0].옵션들[2];
  const 줄 = (x) => Object.assign({}, x, { 수량: 3 });
  assert.strictEqual(C.lineAmount(줄(o)), 498000);   // 297,000 + 201,000
  assert.strictEqual(C.lineWage(줄(o)), 444000);
  const b = zones[0].items[1].옵션들[1];
  assert.deepStrictEqual([b.품목명, b.단창없음, C.lineAmount(줄(b))], ['시스템 2중창', true, 297000]);
});

/* 전체공통 몰딩 줄에서 구역 고르기 (2027-01-02 사장님: 전체 / 거실만 / 방1·2만) */
test('몰딩길이: 30평 110m, 방 3개 집 (기본)', () => {
  const 해 = (구역들) => Z.몰딩길이(110, 구역들, 3, 3);
  assert.deepStrictEqual([해(undefined), 해(['거실']), 해(['방1', '방2']), 해([])], [110, 55, 36.6, 0]);
});
test('몰딩길이: 방이 늘면 방 1개 길이만큼 전체가 늘고 거실은 그대로', () => {
  assert.strictEqual(Z.몰딩길이(110, undefined, 3, 4), 128.3);
  assert.strictEqual(Z.몰딩길이(110, ['거실'], 3, 4), 55);
  assert.strictEqual(Z.몰딩길이(110, ['방4'], 3, 4), 18.3);
});
test('몰딩길이: 방이 줄면 전체는 그대로, 빠진 방 길이는 거실로', () => {
  assert.strictEqual(Z.몰딩길이(110, undefined, 3, 2), 110);
  assert.strictEqual(Z.몰딩길이(110, ['거실'], 3, 2), 73.4);
  assert.strictEqual(Z.몰딩길이(80, ['거실'], 3, 1), 66.7);
  assert.strictEqual(Z.몰딩길이(80, ['거실', '방1'], 3, 1), 80);
});
test('몰딩맞춤: 집에 없는 방은 빼고, 다 고르면 전체, 실측은 길이를 안 건드린다', () => {
  const 해 = (평형, 구역들, 방수) => { const s = { 수량: 7, 구역들 }; Z.몰딩맞춤({ 적용평형: 평형, 평형별_설정길이: 110 }, s, 방수 ? { 방수, 방수고름: true } : { 방수: 3 }); return s; };
  assert.deepStrictEqual(해('30평', ['거실', '방1', '방2', '방3']), { 수량: 110 });
  assert.deepStrictEqual(해('30평', ['방3', '방1']), { 수량: 36.6, 구역들: ['방1', '방3'] });
  assert.deepStrictEqual(해('30평', ['방3', '방1'], 2), { 수량: 18.3, 구역들: ['방1'] });
  assert.deepStrictEqual(해('공통', ['방1']), { 수량: 7, 구역들: ['방1'] });
});

test('이중계산찾기: 전체공통 줄에서 고른 구역만 겹친다', () => {
  const zones = 마스터();
  const 선택 = { 'z01_전체공통_몰딩 (30평)': { 수량: 55, 구역들: ['거실'] }, 'z03_방1_몰딩 (30평)_30평': { 수량: 18.3 } };
  Z.파생품목붙이기(zones, { 방수: 3, 방수고름: true, 도면품목: [], 선택: 선택 });
  const 전체 = 구역(zones, '전체공통').items[0], 방1 = 파생들(zones, '방1')[0];
  assert.strictEqual(Z.이중계산찾기(zones, 전체, { 방수: 3, 방수고름: true, 선택: 선택 }), null);
  assert.strictEqual(Z.이중계산찾기(zones, 방1, { 방수: 3, 방수고름: true, 선택: 선택 }), null);
  선택['z01_전체공통_몰딩 (30평)'].구역들 = ['방1'];
  assert.strictEqual(Z.이중계산찾기(zones, 전체, { 방수: 3, 방수고름: true, 선택: 선택 }), 방1);
  assert.strictEqual(Z.이중계산찾기(zones, 방1, { 방수: 3, 방수고름: true, 선택: 선택 }), 전체);
});

test('평형옮기기: 고른 몰딩은 구역 그대로 새 평형 줄로, 새 평형에 없는 품목은 그대로', () => {
  const zones = 마스터(), 앞 = 'z01_전체공통_몰딩 (30평)', 뒤 = 'z01_전체공통_몰딩 (40평)';
  zones[0].items.push({ 체크_ID: 뒤, 표시_품목명: '몰딩 (40평)', 적용평형: '40평', 평형별_설정길이: 140 });
  const 선택 = { [앞]: { 수량: 55, 난이도: 1.2, 구역들: ['거실'], 고정: { 금액: 1 } }, 'z01_전체공통_걸레받이 (30평)': { 수량: 100 } };
  assert.deepStrictEqual(Z.평형옮기기(zones, { 선택, 방수: 3, 방수고름: true }, '40평'), [{ 앞, 뒤 }]);
  assert.deepStrictEqual(선택, { 'z01_전체공통_걸레받이 (30평)': { 수량: 100 }, [뒤]: { 수량: 87.5, 난이도: 1.2, 구역들: ['거실'] } });
});

test('옛나눔: 방마다 나눈 몰딩이 이미 있는 견적은 그때 셈 그대로', () => {
  const zones = 마스터(), 선택 = { 'z03_방1_몰딩 (30평)_30평': { 수량: 27.5 } };
  Z.파생품목붙이기(zones, { 방수: 2, 선택 });
  assert.strictEqual(선택['z03_방1_몰딩 (30평)_30평'].수량, 27.5);
  const s = { 방수: 3, 선택: {} };
  assert.strictEqual(Z.옛나눔(s), false);
  s.선택['z05_방1_몰딩 (30평)_30평'] = {};
  assert.strictEqual(Z.옛나눔(s), false);   // 새 기준으로 시작한 견적은 계속 새 기준
});

test('보낼방수: 고른 개수, 아니면 평형 기본', () => {
  assert.deepStrictEqual([{ 평형: '30평' }, { 평형: '40평' }, { 평형: '50평', 방수: 3 }, { 평형: '50평', 방수: 3, 방수고름: true }, { 평형: '30평', 방수: 4 }, { 평형: '확인안됨', 방수: 3 }].map(Z.보낼방수), [3, 4, 5, 3, 4, 3]);
});

test('현관문 양쪽면: 단가표(안쪽면)보다 인건비·자재비 모두 50% 더, 설명도 말이 맞게', () => {
  const QC = require('../quote_calc.js');
  const { 발행을상태로 } = require('../quote_box.js');
  const o = { 품목명: '현관문', 품목설명: '현관문 안쪽면만 시공금액입니다.\n외부면도 금액추가시 시공가능합니다.\n상태에 따라 금액이 변경됩니다.' };
  const it = { 체크_ID: 'z02_현관_현관문_공통', 표시_품목명: '현관문', 적용평형: '공통', 옵션들: [o] };
  assert.ok(Z.시공면문인가(it));
  ['방화문', '실외기실문'].forEach((n) => assert.ok(Z.시공면문인가({ 표시_품목명: n, 옵션들: [{ 품목명: n }] })));
  ['방문', '세탁실문', '화장실문'].forEach((n) => assert.ok(!Z.시공면문인가({ 표시_품목명: n, 옵션들: [{ 품목명: n }] })));   // 원래 양쪽면 금액
  const 줄 = (양) => ({ 인건비단가: 25000, 자재비단가: 9000, 자재소모량: Z.시공면소모량(5, 양), 수량: 1, 난이도: 1 });
  assert.deepStrictEqual([false, true].map((양) => [QC.lineAmount(줄(양)), QC.lineWage(줄(양))]), [[170000, 125000], [255000, 187500]]);
  const 양설명 = Z.시공면설명(o.품목설명, true);
  assert.strictEqual(양설명, '현관문 안쪽면·바깥쪽면 모두 시공금액입니다.\n상태에 따라 금액이 변경됩니다.');
  assert.strictEqual(Z.시공면설명(o.품목설명, false), o.품목설명);
  // 방화문·실외기실문: 102,000 → 153,000, 설명은 오갈 수 있게
  const 방화 = '보이는면만 시공하는 기준입니다.\n문과 문틀모두 시공합니다.', 방화양 = Z.시공면설명(방화, true);
  assert.strictEqual(QC.lineAmount({ 인건비단가: 25000, 자재비단가: 9000, 자재소모량: Z.시공면소모량(3, true), 수량: 1, 난이도: 1 }), 153000);
  assert.strictEqual(방화양, '보이는면·반대쪽면 모두 시공하는 기준입니다.\n문과 문틀모두 시공합니다.');
  assert.strictEqual(Z.시공면설명(방화양, false), 방화);
  // 낸 견적서를 다시 고칠 때
  const r = 발행을상태로({ 라인들: [Object.assign(줄(true), { 체크_ID: it.체크_ID, 구역: '현관', 품목명: '현관문 (양쪽면)', 양쪽면: true, 품목설명: 양설명 })] }, { zones: [{ 구역: '현관', items: [it] }] }).상태;
  assert.strictEqual(r.선택[it.체크_ID].양쪽면, true);
  assert.deepStrictEqual(r.설명, {});
});
