const CONFIG = {
            estimateUrl: "https://primary-production-a6fa.up.railway.app/webhook/image-test", // 견적 요청용 (실서비스용)
            partnerUrl: "https://primary-production-a6fa.up.railway.app/webhook/partner-info", // 가맹점 정보 조회용 (실서비스용)
            secretToken: "songil_secret_2025",
            managerName: "김정헌 실장" // 기본값
        };

        let currentPartner = null; // 가맹점 정보 저장용
        let currentPartnerCode = ''; // 가맹점 코드 저장용 (200 Rewrite 대응)
        let chatHistory = []; // 채팅 기록 메모리 저장

        // [수정] 채팅기록을 가맹점별로 분리해서 불러오려면(아래 loadChatHistory), URL 기반
        // 가맹점 코드가 네트워크 조회(loadPartnerInfo) 전에 먼저 확정돼 있어야 함 - resolvePartnerCodeFromUrl은
        // 파일 하단에 정의되어 있지만 function 선언이라 호이스팅되어 여기서도 바로 호출 가능함.
        currentPartnerCode = resolvePartnerCodeFromUrl();

        /* ==========================================================================
           [New: 2026-06-14] 2단계/3단계 평면도 핀 꽂기 & 아파트 검색용 글로벌 데이터 및 상태 변수
           ========================================================================== */
        let flatplanPins = []; // 사용자 배치 핀 목록: { x, y, name, label, option }
        let selectedComplex = null; // 선택된 아파트: { complexNo, complexName }
        let pyeongList = []; // 선택된 아파트의 평형 목록
        let selectedPyeong = null; // 선택된 평형 정보: { pyeongName, exclusivePyeong, supplyPyeong, imageFlat }
        let activeTempPin = null; // 핀 생성 중인 임시 좌표: { x, y }
        let activeEditPinIndex = -1; // 수정 중인 핀 인덱스 (-1이면 새 핀 생성)

        const MOCK_COMPLEXES = [
            {
                complexNo: "3075",
                complexName: "마포래미안푸르지오",
                pyeongList: [
                    { pyeongName: "82A", exclusivePyeong: "59.9㎡", supplyPyeong: "24평", imageFlat: "./샘플사진/floorplan_24.png" },
                    { pyeongName: "113B", exclusivePyeong: "84.9㎡", supplyPyeong: "34평", imageFlat: "./샘플사진/floorplan_34.png" },
                    { pyeongName: "148A", exclusivePyeong: "114.9㎡", supplyPyeong: "45평", imageFlat: "./샘플사진/floorplan_45.png" }
                ]
            },
            {
                complexNo: "111520",
                complexName: "송파 헬리오시티",
                pyeongList: [
                    { pyeongName: "84A", exclusivePyeong: "59.9㎡", supplyPyeong: "25평", imageFlat: "./샘플사진/floorplan_24.png" },
                    { pyeongName: "109C", exclusivePyeong: "84.9㎡", supplyPyeong: "33평", imageFlat: "./샘플사진/floorplan_34.png" }
                ]
            },
            {
                complexNo: "18888",
                complexName: "반포자이",
                pyeongList: [
                    { pyeongName: "116A", exclusivePyeong: "84.9㎡", supplyPyeong: "35평", imageFlat: "./샘플사진/floorplan_34.png" },
                    { pyeongName: "165B", exclusivePyeong: "130.5㎡", supplyPyeong: "50평", imageFlat: "./샘플사진/floorplan_45.png" }
                ]
            }
        ];

        // [New] URL(쿼리스트링 또는 경로)에서 가맹점 코드만 동기적으로 뽑아내는 함수.
        // [수정] 채팅기록(v2_chat_history)이 가맹점 구분 없이 하나의 localStorage 키를 공유해서,
        // 같은 브라우저로 A가맹점 테스트 후 B가맹점 페이지를 열면 A의 대화가 B 페이지에도 섞여
        // 나오던 버그가 있었음(예: 섬세한손길 페이지에 유니아 담당자 정보가 뜸). 채팅기록을 가맹점별로
        // 분리해서 저장하려면 이 코드값이 "채팅기록을 불러오기 전"에 먼저 확정돼 있어야 해서,
        // 원래 loadPartnerInfo() 안에서 fetch 직전에 계산하던 로직을 동기 함수로 분리함.
        function resolvePartnerCodeFromUrl() {
            const urlParams = new URLSearchParams(window.location.search);
            let code = urlParams.get('code');

            // [New] URL 경로(Pathname)를 기반으로 가맹점 코드 매핑 (200 Rewrite 대응)
            if (!code) {
                const path = window.location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
                if (path) {
                    // 외부 partners.js 파일에 정의된 PARTNER_MAPPING 객체를 우선 참조합니다.
                    if (typeof PARTNER_MAPPING !== 'undefined' && PARTNER_MAPPING[path]) {
                        code = PARTNER_MAPPING[path];
                    } else {
                        // [New] 매핑에 없는 경로는 경로 자체를 코드로 사용 (무료체험 등 홍보ID 신청 가맹점).
                        // 존재하지 않는 코드라면 아래 partner-info 조회가 success:"false"를 반환해 접속이 차단됨.
                        code = path;
                    }
                }
            }
            return code || '';
        }

        // [New] URL에서 code 파라미터 읽어서 가맹점 정보 가져오기
        async function loadPartnerInfo() {
            const code = currentPartnerCode; // resolvePartnerCodeFromUrl()로 이미 전역에 세팅되어 있음

            if (!code) {
                return;
            }

            try {
                const res = await fetch(`${CONFIG.partnerUrl}?code=${code}`);
                const data = await res.json();

                if (data.success === "true") {
                    currentPartner = data; // 데이터 저장

                    // 1. 헤더 텍스트 변경 ("1분"만 포인트 컬러로 강조)
                    const pName = data.partner_name || '';
                    const titleText = pName ? `${pName} 1분견적` : '인테리어필름 1분견적';
                    document.getElementById('header-title').innerHTML = pName
                        ? `${pName} <span class="accent-num">1분</span>견적`
                        : `인테리어필름 <span class="accent-num">1분</span>견적`;
                    document.title = titleText; // 브라우저 타이틀 태그도 동기화

                    // [New] 헤더 타이틀 아래에 가맹점 연락처 표시 (탭하면 바로 전화걸기)
                    const linksEl = document.getElementById('partner-links');
                    const phoneDigits = (data.phone || '').replace(/[^0-9]/g, '');
                    linksEl.innerHTML = phoneDigits
                        ? `<a href="tel:${phoneDigits}" class="header-phone-link">📞 ${data.phone}</a>`
                        : '';

                    // 웰컴 카드가 이미 렌더링되어 있다면 실시간 가맹점 정보 업데이트
                    updateWelcomeCardWithPartner(data);

                    // 하단 고정 CTA 배너는 상단 영업 미리보기 배너(addYearlySalesPreviewIfDemoPartner)와
                    // 중복이라 제거함 - 상단 배너 하나에 CTA를 통합.

                    // 연회원 전환 할인 공지는 원래 고객이 아닌 가맹점 담당자에게만 보여야 하므로
                    // com_film_dashboard.html(관리자페이지)로 옮겼음. 단, 정성필름(p_999)은 예외 —
                    // 사장님이 잠재 파트너 모집용으로 밴드/카페에 직접 홍보하는 데모 계정이라,
                    // "실제 파트너가 되면 이런 혜택도 있다"는 영업 미리보기 용도로 여기서도 노출.
                    addYearlySalesPreviewIfDemoPartner(code, data);

                    // 무료회원(광고형) 가맹점의 제휴 광고 배너는 더 이상 초기화면에 바로 안 띄움 -
                    // 견적산출 로딩광고(showFullscreenLoading)가 끝난 뒤 hideFullscreenLoading()에서
                    // 같은 광고를 하단 배너로 정착시키는 방식으로 바뀜 (초기 화면은 항상 광고 없이 깨끗하게 시작)
                } else {
                    // 💡 만약 가맹점 정보 조회가 실패(만료/비활성화)했다면 접속 완전 차단!
                    document.body.innerHTML = `
                        <div style="display:flex; flex-direction:column; justify-content:center; align-items:center; height:100vh; text-align:center; padding:20px; font-family:sans-serif; background:#f7fafc; box-sizing:border-box;">
                            <h2 style="color:#e53e3e; margin:0 0 12px 0; font-weight:700; font-size:1.6rem; line-height:1.4;">접속이 제한되었습니다</h2>
                            <p style="color:#4a5568; font-size:1.1rem; line-height:1.8; margin:0 0 12px 0; font-weight:500;">
                                접속 권한이 없습니다!<br>
                                또는 이용 기간이 만료되었습니다.<br>
                                관리자에게 문의해 주세요.
                            </p>
                            <a href="tel:010-6657-1222" style="color:#e53e3e; font-size:1.6rem; font-weight:700; text-decoration:none; display:inline-block; margin:0; line-height:1.4;">
                                연락처 : 010-6657-1222
                            </a>
                        </div>
                    `;
                    return;
                }
            } catch (e) {
                console.error("가맹점 정보 로딩 실패:", e);
            }
        }

        // 페이지 로드 시 실행 (변수 초기화 완료 후 하단에서 실행됨)

        // [수정] 채팅기록 localStorage 키를 가맹점 코드별로 분리 - 같은 브라우저에서 여러 가맹점
        // 페이지를 오가며 테스트/이용할 때 다른 가맹점의 대화(및 그 안의 담당자 이름 등)가 섞여
        // 보이던 버그 수정. currentPartnerCode는 파일 상단에서 URL 기준으로 이미 동기적으로 세팅됨.
        function getChatHistoryStorageKey() {
            return 'v2_chat_history_' + (currentPartnerCode || 'default');
        }

        // [New] 채팅 기록 불러오기 (v2_chat_history)
        function loadChatHistory() {
            const saved = localStorage.getItem(getChatHistoryStorageKey());
            if (saved) {
                try {
                    chatHistory = JSON.parse(saved);
                    // 간혹 배열이 아닌 경우 (null 등) 예외처리
                    if (!Array.isArray(chatHistory)) chatHistory = [];

                    chatHistory.forEach(item => {
                        if (item.qkCard) { showQuickCardBubble(false); return; }   // 1분견적 결과 카드 (2026-10-24)
                        addBubble(item.message, item.sender, item.isQuote, false); // false = 저장 안 함 (이미 했으니)
                    });
                    // 마지막으로 스크롤 이동
                    setTimeout(() => { chatContainer.scrollTop = chatContainer.scrollHeight; }, 100);
                } catch (e) {
                    console.error("History parse error", e);
                }
            }
        }

        // [New] 채팅 초기화 버튼 기능
        function resetChat() {
            if (!confirm("모든 대화 내용을 삭제하고 새로 시작하시겠습니까?")) return;
            localStorage.removeItem(getChatHistoryStorageKey());
            localStorage.removeItem(quickCardStorageKey());
            location.reload();
        }

        /* ---------- 1분견적 결과 카드 (2026-10-24, 1단계 — 섬세한손길 먼저) ----------
           채팅으로 받은 견적을 카드 하나에 모은다 (quick_card.js). 카트는 가맹점별로 폰에 기억하고,
           채팅 기록에는 { qkCard: true } 한 줄만 남겨 다시 열면 같은 자리에 카드를 그린다 */
        const QUICK_CARD_PARTNERS = ['p_001'];   // 섬세한손길. 다른 가맹점은 나중에
        function useQuickCard() {
            if (typeof QuickCard === 'undefined') return false;
            if (new URLSearchParams(location.search).get('qk') === '1') return true;   // 시험용
            return QUICK_CARD_PARTNERS.indexOf(currentPartnerCode) >= 0;
        }
        // 단가표 (2단계: 종류 탭·추가 견적) — 방문견적 추가견적과 같은 공개 단가(pro-addon-price). 한 번 받아 둔다
        let quickPriceTable = null, quickPricePending = null;
        function getQuickPriceTable() {
            if (quickPriceTable) return Promise.resolve(quickPriceTable);
            if (quickPricePending) return quickPricePending;
            quickPricePending = fetch(CONFIG.estimateUrl.replace('image-test', 'pro-addon-price'))
                .then(res => res.ok ? res.json() : null)
                .then(j => {
                    const d = Array.isArray(j) ? j[0] : j;
                    const rows = d && Array.isArray(d.품목정보) ? d.품목정보 : [];
                    if (!rows.length) throw new Error('단가 없음');
                    quickPriceTable = (typeof QuoteAddon !== 'undefined') ? QuoteAddon.표맵(rows)
                        : rows.reduce((m, r) => { if (r && r.시공_품목명) m[r.시공_품목명] = r; return m; }, {});
                    return quickPriceTable;
                })
                .catch(() => null)
                .finally(() => { quickPricePending = null; });
            return quickPricePending;
        }
        function quickCardStorageKey() { return 'v2_quick_card_' + (currentPartnerCode || 'default'); }
        function readQuickCardState() {
            let raw = null;
            try { raw = JSON.parse(localStorage.getItem(quickCardStorageKey()) || 'null'); } catch (e) { raw = null; }
            return { cart: QuickCard.카트읽기(raw && raw.cart), partner: (raw && raw.partner) || null };
        }
        function writeQuickCardState(st) {
            try { localStorage.setItem(quickCardStorageKey(), JSON.stringify(st)); } catch (e) { console.warn('카드 저장 실패', e); }
        }
        /* [2026-10-25] 채팅으로 새로 물으면 새 카드. 예전 카드에 합치는 건 카드의 [＋ 추가 견적 받기]에서 시작했을 때만.
           예전 카드는 한 줄 요약으로 바꿔 그 자리에 남긴다 (채팅 기록에도 요약 글로 저장) */
        let quickMergeNext = false;
        function archiveQuickCard() {
            const st = readQuickCardState();
            const old = document.querySelector('.chat-bubble.qk-bubble');
            if (!st.cart.items.length) return;
            const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            const on = st.cart.items.filter(it => it.on);
            const names = on.map(it => QuickCard.보이는이름(it) + (it.label ? ' ' + it.label : '')).join(', ');
            // '견적'·'금액' 낱말을 넣으면 addBubble 이 다시 열 때 명함을 붙이므로 피한다
            const html = '<div class="qk-old"><b>🗂 이전 계산' + (st.cart.quoteId ? ' · ' + esc(st.cart.quoteId) : '') + '</b>' +
                '<span>' + esc(names || '고른 품목 없음') + '</span><strong>합계 ' + QuickCard.합계(st.cart).toLocaleString('ko-KR') + '원</strong></div>';
            if (old) { old.classList.remove('qk-bubble'); old.innerHTML = html; }
            paintQuickTotalBar({ items: [] });
            const i = chatHistory.findIndex(h => h.qkCard);
            if (i >= 0) chatHistory[i] = { message: html, sender: 'bot', isQuote: false };
            try { localStorage.setItem(getChatHistoryStorageKey(), JSON.stringify(chatHistory)); } catch (e) { console.warn('로컬스토리지 용량 초과:', e); }
            st.cart = QuickCard.새카트();
            writeQuickCardState(st);
        }
        /* [2026-10-26] 아래 고정 합계 막대 (방문견적처럼). 채팅칸 바로 위에 붙어서, 빼고 더할 때마다 합계가 바로 바뀐다.
           - 카드 안의 합계 줄이 화면에 보일 때는 겹치니 숨긴다 (IntersectionObserver)
           - 채팅칸을 눌러 자판이 올라오면 화면이 좁아지니 숨긴다
           - [＋ 추가] 는 카드의 추가 견적 받기를, [☎ 상담] 은 카드의 상담신청을 연다 */
        let qkBarObserver = null, qkSumVisible = false, qkTyping = false;
        function quickTotalBar() {
            let bar = document.getElementById('qkTotalBar');
            if (bar) return bar;
            bar = document.createElement('div');
            bar.id = 'qkTotalBar';
            bar.className = 'qk-total-bar';
            bar.hidden = true;
            const area = document.querySelector('.chat-input-area');
            if (area) area.insertBefore(bar, area.firstChild);
            bar.addEventListener('click', (e) => {
                const card = document.querySelector('.qk-bubble .qk-card');
                if (!card) return;
                const act = (e.target.closest('[data-bar]') || {}).dataset;
                const go = (el) => el && el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                if (act && act.bar === 'add') { const b = card.querySelector('[data-act="more"]'); if (b) b.click(); go(card.querySelector('.qk-wiz') || card); return; }
                if (act && act.bar === 'consult') { const b = card.querySelector('.qk-consult'); if (b && !b.disabled) { b.click(); setTimeout(() => go(card.querySelector('.qk-consult-wrap')), 60); } return; }
                go(card.querySelector('.qk-sum'));
            });
            if (userInput) {
                userInput.addEventListener('focus', () => { qkTyping = true; paintQuickTotalBar(); });
                userInput.addEventListener('blur', () => { qkTyping = false; setTimeout(paintQuickTotalBar, 150); });
            }
            return bar;
        }
        function paintQuickTotalBar(cart) {
            const bar = quickTotalBar();
            if (cart) bar._cart = cart;
            const c = bar._cart;
            const card = document.querySelector('.qk-bubble .qk-card');
            const items = c && c.items ? c.items : [];
            if (!card || !items.length) { bar.hidden = true; return; }
            const on = items.filter(it => it.on).length;
            bar.innerHTML = '<button type="button" class="qk-tb-sum" data-bar="sum"><span>합계 <small>' + on + '개 · VAT 별도</small></span><b>' +
                QuickCard.합계(c).toLocaleString('ko-KR') + '원</b></button>' +
                '<button type="button" class="qk-tb-add" data-bar="add">＋ 추가</button>' +
                '<button type="button" class="qk-tb-call" data-bar="consult"' + (QuickCard.합계(c) > 0 ? '' : ' disabled') + '>☎ 상담</button>';
            bar.hidden = qkSumVisible || qkTyping;
            const t = QuickCard.합계(c);
            if (bar._last !== undefined && bar._last !== t) { const b = bar.querySelector('.qk-tb-sum b'); if (b) b.classList.add('bump'); }
            bar._last = t;
        }
        // 카드 안 합계 줄이 채팅 화면에 보이는지 — 카드가 다시 그려지면 줄이 바뀌므로 그때그때 찾는다
        function checkQuickSum() {
            const sum = document.querySelector('.qk-bubble .qk-sum');
            let vis = false;
            if (sum && chatContainer) {
                const r = sum.getBoundingClientRect(), c = chatContainer.getBoundingClientRect();
                vis = r.bottom > c.top && r.top + r.height * 0.6 < c.bottom;
            }
            if (vis !== qkSumVisible) { qkSumVisible = vis; paintQuickTotalBar(); }
        }
        function watchQuickSum() {
            if (!qkBarObserver && chatContainer) {
                qkBarObserver = true;
                chatContainer.addEventListener('scroll', () => requestAnimationFrame(checkQuickSum), { passive: true });
                window.addEventListener('resize', () => requestAnimationFrame(checkQuickSum));
            }
            requestAnimationFrame(checkQuickSum);
        }
        /* 고객이 카드에서 고른 그대로(샤시 종류·뺀 품목)를 서버 견적요청 표에 남긴다 (2026-12-03 사장님).
           현장 앱 [견적서 연결] 에 1분견적 번호를 넣으면 이 내역이 들어간다. 바뀔 때마다 1.5초 뒤 한 번 */
        let qkSaveTimer = null, qkSaved = '';
        try { qkSaved = localStorage.getItem('v2_quick_saved') || ''; } catch (e) { qkSaved = ''; }
        function saveQuickChoice(cart) {
            if (!cart || !cart.quoteId) return;
            clearTimeout(qkSaveTimer);
            qkSaveTimer = setTimeout(() => {
                const body = JSON.stringify(QuickCard.저장꼴(cart));
                if (body === qkSaved) return;
                fetch('https://primary-production-a6fa.up.railway.app/webhook/quick-quote-save', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true
                }).then(r => r.json()).then(j => {
                    if (j && j.ok) { qkSaved = body; try { localStorage.setItem('v2_quick_saved', body); } catch (e) { /* 괜찮다 */ } }
                }).catch(() => { /* 다음에 바뀔 때 다시 */ });
            }, 1500);
        }
        /* 3D 그림·모양 바꾸기 (2026-12-24 사장님: 현장방문견적처럼). 견적 카드가 뜰 때만 받는다 - 첫 화면은 그대로 가볍게.
           못 받으면 카드는 그림 없이 전처럼 나온다. 이 파일들을 고치면 아래 QK3D_V 를 올린다 */
        const QK3D_V = '20261224a';
        let quick3dPending = null;
        function loadQuick3d() {
            if (quick3dPending) return quick3dPending;
            quick3dPending = Promise.all(['quote_shape_art', 'quote_shape_design', 'quote_shapes', 'quote_side', 'quote_shape3d', 'quote_shape3d_more', 'quote_shape3d_items', 'quote_side3d', 'quick_card3d'].map(name => new Promise((ok, no) => {
                const s = document.createElement('script');
                s.src = '/' + name + '.js?v=' + QK3D_V;
                s.async = false;   // 적은 순서대로 실행
                s.onload = ok; s.onerror = no;
                document.head.appendChild(s);
            })));
            return quick3dPending;
        }
        // 카드는 늘 하나 — 새 견적이 오면 예전 카드를 지우고 맨 아래에 다시 그린다
        function showQuickCardBubble(save, hot) {
            const st = readQuickCardState();
            if (!st.cart.items.length) return null;
            saveQuickChoice(st.cart);
            document.querySelectorAll('.chat-bubble.qk-bubble').forEach(el => el.remove());
            const bubble = document.createElement('div');
            bubble.classList.add('chat-bubble', 'bot', 'qk-bubble');
            const card = QuickCard.view({
                cart: st.cart,
                hot: hot || [],
                partner: st.partner || (currentPartner ? { phone: currentPartner.phone, manager: currentPartner.ceo_name || currentPartner.partner_name } : null),
                onChange: (cart) => { const s = readQuickCardState(); s.cart = cart; writeQuickCardState(s); paintQuickTotalBar(cart); watchQuickSum(); saveQuickChoice(cart); },
                getTable: getQuickPriceTable,
                onAdded: (name) => showToast('➕ ' + name + ' 을(를) 견적에 넣었어요'),
                onAddMore: () => {
                    quickMergeNext = true;
                    userInput.focus();
                    userInput.placeholder = '더 할 품목을 적어 주세요 (예: 방문 3개)';
                    showToast('아래 칸에 더 할 품목을 적고 전송하면 이 견적에 합쳐져요');
                },
                onConsult: async (cart, phone, done) => {
                    try {
                        const res = await fetch(CONFIG.estimateUrl.replace('image-test', 'consult-request'), {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-secret-token': CONFIG.secretToken },
                            body: JSON.stringify({ phone: phone, quote_id: cart.quoteId || '', total_estimate: QuickCard.합계(cart),
                                partner_code: currentPartnerCode || '', items_text: QuickCard.고른글(cart) })
                        });
                        done(res.ok);
                    } catch (e) { done(false); }
                }
            });
            bubble.appendChild(card);
            chatContainer.appendChild(bubble);
            if (typeof QuickCard3D === 'undefined') loadQuick3d().then(() => { if (card.isConnected) { card.repaint(); watchQuickSum(); } }).catch(() => { /* 그림 없이 */ });
            paintQuickTotalBar(st.cart);
            watchQuickSum();
            card.addEventListener('click', () => setTimeout(watchQuickSum, 50));   // 추가 견적 칸이 열리고 닫혀 길이가 바뀔 때
            if (save) {
                chatHistory = chatHistory.filter(h => !h.qkCard);
                chatHistory.push({ qkCard: true, sender: 'bot' });
                try { localStorage.setItem(getChatHistoryStorageKey(), JSON.stringify(chatHistory)); } catch (e) { console.warn('로컬스토리지 용량 초과:', e); }
            }
            return bubble;
        }

        function getUUID() {
            let uuid = localStorage.getItem('user_id');
            if (!uuid) {
                uuid = 'user_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
                localStorage.setItem('user_id', uuid);
            }
            return uuid;
        }
        const currentUserId = getUUID();
        console.log("Current User ID:", currentUserId);

        const chatContainer = document.getElementById('chatContainer');
        const userInput = document.getElementById('userInput');
        const defaultInputPlaceholder = userInput ? userInput.placeholder : '';
        const sendButton = document.getElementById('sendButton');
        const previewContainer = document.getElementById('preview-container');

        let selectedImages = []; // { file, previewUrl }

        function scrollToBottom() { setTimeout(() => { chatContainer.scrollTop = chatContainer.scrollHeight; }, 50); }

        // [New] 채팅창 사진 아이콘 클릭 시, 간편견적 사진견적 탭과 동일하게
        // "보관된 사진 선택" / "실시간 촬영하기" 2가지 옵션을 보여주는 팝업
        function openChatPhotoSourceMenu(event) {
            if (event) event.stopPropagation();

            // 이미 열려있으면 닫기(토글)
            const existingMenu = document.querySelector('.photo-source-menu');
            if (existingMenu) { existingMenu.remove(); return; }

            const menu = document.createElement('div');
            menu.className = 'photo-source-menu';

            const galleryBtn = document.createElement('button');
            galleryBtn.className = 'photo-source-btn gallery';
            galleryBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>보관된 사진 선택`;
            bindClickEffect(galleryBtn, () => {
                menu.remove();
                document.getElementById('imageInput').click();
            });

            const cameraBtn = document.createElement('button');
            cameraBtn.className = 'photo-source-btn camera';
            cameraBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>실시간 촬영하기`;
            bindClickEffect(cameraBtn, () => {
                menu.remove();
                document.getElementById('cameraInput').click();
            });

            menu.appendChild(galleryBtn);
            menu.appendChild(cameraBtn);
            document.querySelector('.chat-input-area').appendChild(menu);

            // 바깥 영역 클릭 시 닫기
            setTimeout(() => {
                document.addEventListener('click', function closeMenuOnOutsideClick(e) {
                    if (!menu.contains(e.target) && e.target.id !== 'chatPhotoBtn') {
                        menu.remove();
                        document.removeEventListener('click', closeMenuOnOutsideClick);
                    }
                });
            }, 0);
        }

        function handleImageSelect(event, isCamera = false) {
            const files = Array.from(event.target.files);
            if (!files.length) return;

            // [New] 다중 견적 보류 (1장만 업로드 가능하도록 강제)
            // 기존에 선택된 이미지가 있다면 지우고 새로 선택한 1장만 덮어씀
            selectedImages = [];

            const file = files[0];
            const reader = new FileReader();
            reader.onload = async function (e) {
                selectedImages.push({
                    file: file,
                    previewUrl: e.target.result
                });
                renderPreviews(); // UI 갱신

                // 모달 닫기
                const modal = document.querySelector('.quick-quote-modal');
                if (modal) {
                    modal.remove();
                    addOpenQuickQuoteButton();
                }

                if (isCamera) {
                    // 카메라인 경우 즉시 전송
                    await sendRequest(false);
                } else {
                    // 갤러리인 경우 컨펌 후 전송
                    if (confirm("지금 선택한 사진의 견적을 진행할까요?")) {
                        await sendRequest(false);
                    }
                }
            };
            reader.readAsDataURL(file);
            event.target.value = '';
        }

        function removeImage(index) {
            selectedImages.splice(index, 1);
            renderPreviews();
        }

        function renderPreviews() {
            previewContainer.innerHTML = '';
            if (selectedImages.length === 0) {
                previewContainer.style.display = 'none';
                return;
            }
            previewContainer.style.display = 'block';

            selectedImages.forEach((item, index) => {
                const div = document.createElement('div');
                div.className = 'preview-item';
                div.innerHTML = `
                   <div class="preview-number">${index + 1}</div>
                   <img src="${item.previewUrl}" class="preview-img">
                   <button class="preview-close" onclick="removeImage(${index})">×</button>
               `;
                previewContainer.appendChild(div);
            });
        }

        // [핵심 로직] 이미지를 세로(1열)로 병합하고 워터마크 표시
        async function mergeImages(imageItems) {
            if (imageItems.length === 0) return null;

            return new Promise((resolve) => {
                const images = [];
                let loadedCount = 0;

                imageItems.forEach((item, idx) => {
                    const img = new Image();
                    img.crossOrigin = "Anonymous";
                    img.onload = () => {
                        images[idx] = img;
                        loadedCount++;
                        if (loadedCount === imageItems.length) {
                            processMerge(images);
                        }
                    };
                    img.src = item.previewUrl;
                });

                function processMerge(imgs) {
                    // 고정 너비 (모바일 최적화) - 전송 안정성을 위해 600px로 조정
                    const cellW = 600;

                    // 각 이미지의 비율 유지 높이 계산
                    let totalHeight = 0;
                    const scaledHeights = imgs.map(img => {
                        const scale = cellW / img.width;
                        const h = img.height * scale;
                        totalHeight += h;
                        return h;
                    });

                    const canvas = document.createElement('canvas');
                    canvas.width = cellW;
                    canvas.height = totalHeight;
                    const ctx = canvas.getContext('2d');

                    // 배경 흰색
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                    let currentY = 0;
                    imgs.forEach((img, i) => {
                        const h = scaledHeights[i];

                        // 이미지 그리기 (꽉 채우기)
                        ctx.drawImage(img, 0, currentY, cellW, h);

                        // [수정] 번호표 그리기: 이미지 왼쪽 상단 내부에 크고 진하게
                        drawWatermark(ctx, i + 1, 0, currentY);

                        // 구분선 (마지막 이미지 제외)
                        if (i < imgs.length - 1) {
                            ctx.beginPath();
                            ctx.moveTo(0, currentY + h);
                            ctx.lineTo(cellW, currentY + h);
                            ctx.strokeStyle = "#ffffff";
                            ctx.lineWidth = 4;
                            ctx.stroke();
                        }

                        currentY += h;
                    });

                    // [수정] 용량 초과 방지를 위해 품질 조정 (크기 줄였으니 품질 0.6)
                    resolve(canvas.toDataURL('image/jpeg', 0.6));
                }

                function drawWatermark(ctx, num, x, y) {
                    // 번호표 크기 (지름 80px)
                    const size = 80;
                    const padding = 20; // 여백
                    const circleX = x + padding + (size / 2);
                    const circleY = y + padding + (size / 2);

                    // 그림자 효과로 선명도 UP
                    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
                    ctx.shadowBlur = 10;
                    ctx.shadowOffsetX = 2;
                    ctx.shadowOffsetY = 2;

                    ctx.beginPath();
                    ctx.arc(circleX, circleY, size / 2, 0, 2 * Math.PI);
                    ctx.fillStyle = "#e53e3e"; // 강렬한 빨간색
                    ctx.fill();

                    // 흰색 테두리
                    ctx.lineWidth = 4;
                    ctx.strokeStyle = "white";
                    ctx.stroke();

                    // 그림자 끄기 (텍스트는 깔끔하게)
                    ctx.shadowColor = "transparent";

                    // 숫자
                    ctx.fillStyle = "white";
                    ctx.font = "bold 50px Arial";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillText(num, circleX, circleY + 4);
                }
            });
        }

        // [New] 동적 옵션 버튼 및 안내 문구 주입 로직
        function processDynamicOptions(bubble) {
            // 이미지 분석 결과일 때만(버블 내부에 이미지가 존재할 때만) 동적 옵션 및 확인 단계를 진행합니다.
            const hasImage = !!bubble.querySelector('img');
            if (!hasImage) return;

            const itemTitles = bubble.querySelectorAll('.item-title');
            if (!itemTitles || itemTitles.length === 0) return;

            let confirmedItems = [];
            let needsOptions = [];

            itemTitles.forEach(titleDiv => {
                const text = titleDiv.innerText || titleDiv.textContent;
                let itemName = text.replace('🔹', '').trim();

                // 앞에 붙은 뱃지 기호(❶, 1. 등) 제거
                let cleanName = itemName.replace(/^[^가-힣a-zA-Z]+/, '').trim();

                // 싱크대나 샤시가 1세트로 임의 고정되어 넘어온 경우 (단, 평형별 패키지 품목은 제외)
                const isUnmeasuredSink = cleanName.includes('싱크대') && cleanName.includes('1세트') && !cleanName.includes('평');
                const isUnmeasuredSash = cleanName.includes('샤시') && cleanName.includes('1세트') && !cleanName.includes('평');

                if (isUnmeasuredSink || isUnmeasuredSash) {
                    needsOptions.push(cleanName); // 통째로 넣어서 나중에 some()에서 정확히 매칭되도록 함

                    // [New] 어차피 전체 말풍선을 숨길 것이므로 개별 숨김 로직 제거
                } else {
                    // 옵션 선택이 필요 없는 확정 품목들 (예: 방문)
                    confirmedItems.push(cleanName);
                }
            });

            if (needsOptions.length === 0) return;

            // [Fix] 옵션 선택 중에는 '간편견적 열기' 버튼이 불필요하므로 제거
            const existingBtn = document.querySelector('.open-quick-quote-btn');
            if (existingBtn) existingBtn.remove();

            // [New] 견적서 안에 이미지가 있다면 에어테이블 이미지 링크를 몰래 저장합니다. (B방법 핵심)
            const imgTag = bubble.querySelector('img');
            if (imgTag && imgTag.src) {
                lastAirtableImageUrl = imgTag.src;
            }

            // [핵심] 옵션 선택이 필요하다면, 1단계에서 임시로 생성된 전체 견적 말풍선을 아예 숨겨버립니다!
            bubble.style.display = 'none';

            // 동적 버튼 컨테이너 생성
            const btnContainer = document.createElement('div');
            btnContainer.className = "dynamic-options-container";
            btnContainer.style.cssText = "margin-top: 10px; margin-bottom: 15px; text-align: center; background: #f8f9fa; padding: 12px; border-radius: 12px; border: 1px dashed #ced4da;";

            const titleDivUI = document.createElement('div');
            titleDivUI.style.cssText = "font-size:0.9em; color:#e17055; font-weight:bold; margin-bottom:12px;";
            btnContainer.appendChild(titleDivUI);

            const buttonsWrapper = document.createElement('div');
            btnContainer.appendChild(buttonsWrapper);

            let step = 1;
            let currentSashBase = "";
            let currentSinkBase = "";
            let activeCategory = "";

            const sinkItem = needsOptions.find(i => i.includes('싱크대'));
            const sashItem = needsOptions.find(i => i.includes('샤시'));

            if (sinkItem) {
                activeCategory = "sink";
                currentSinkBase = sinkItem.replace('1세트', '').trim();
            } else if (sashItem) {
                activeCategory = "sash";
                currentSashBase = sashItem.replace('1세트', '').trim();
            }

            function renderButtons() {
                buttonsWrapper.innerHTML = '';
                let currentOptions = [];

                if (activeCategory === "sink") {
                    if (step === 0) {
                        let displayName = "싱크대 상하부장 전체";
                        if (currentSinkBase.includes("상부장")) displayName = "싱크대 상부장만";
                        else if (currentSinkBase.includes("하부장")) displayName = "싱크대 하부장만";
                        
                        titleDivUI.innerText = `💡 AI가 [${displayName}] 시공으로 진단했습니다. 맞습니까?`;
                        currentOptions.push({ text: "네, 맞습니다", value: "confirm_yes" });
                        currentOptions.push({ text: "아닙니다 (다른 범위 선택)", value: "confirm_no" });
                    } else if (step === 1) {
                        titleDivUI.innerText = "💡 시공 범위를 먼저 선택해 주세요";
                        currentOptions.push({ text: "싱크대 상하부장 전체시공", value: "싱크대" });
                        currentOptions.push({ text: "싱크대 상부장만 시공", value: "싱크대상부장" });
                        currentOptions.push({ text: "싱크대 하부장만 시공", value: "싱크대하부장" });
                    } else if (step === 2) {
                        titleDivUI.innerText = `💡 길이를 선택해 견적을 완성하세요`;
                        currentOptions.push({ text: "3~4m", value: `${currentSinkBase} 4m` });
                        currentOptions.push({ text: "5~6m", value: `${currentSinkBase} 6m` });
                        currentOptions.push({ text: "7~8m", value: `${currentSinkBase} 8m` });
                        currentOptions.push({ text: "9~10m", value: `${currentSinkBase} 10m` });
                        currentOptions.push({ text: "11~12m", value: `${currentSinkBase} 12m` });
                    }
                } else if (activeCategory === "sash") {
                    if (step === 0) {
                        let displayName = "일반샤시";
                        if (currentSashBase.includes("시스템")) displayName = "시스템샤시";
                        else if (currentSashBase.includes("상가")) displayName = "상가샤시";
                        else if (currentSashBase.includes("2중창") || currentSashBase.includes("이중창")) displayName = "이중창 샤시";

                        titleDivUI.innerText = `💡 AI가 [${displayName}]로 진단했습니다. 맞습니까?`;
                        currentOptions.push({ text: "네, 맞습니다", value: "confirm_yes" });
                        currentOptions.push({ text: "아닙니다 (다른 종류 선택)", value: "confirm_no" });
                    } else if (step === 1) {
                        titleDivUI.innerText = "💡 샤시 종류를 먼저 선택해 주세요";
                        currentOptions.push({ text: "일반샤시", value: "샤시(단창)" });
                        currentOptions.push({ text: "시스템샤시", value: "시스템샤시" });
                        currentOptions.push({ text: "상가샤시", value: "상가샤시" });
                    } else if (step === 2) {
                        titleDivUI.innerText = `💡 길이를 선택해 견적을 완성하세요`;
                        currentOptions.push({ text: "1~2m", value: `${currentSashBase} 2m` });
                        currentOptions.push({ text: "3~4m", value: `${currentSashBase} 4m` });
                        currentOptions.push({ text: "5~6m", value: `${currentSashBase} 6m` });
                        currentOptions.push({ text: "7~8m", value: `${currentSashBase} 8m` });
                        currentOptions.push({ text: "9~10m", value: `${currentSashBase} 10m` });
                    }
                }

                currentOptions.forEach(opt => {
                    const btn = document.createElement('button');
                    btn.className = 'quick-reply-btn dynamic-btn';
                    btn.innerText = opt.text;
                    btn.style.cssText = "display: block; width: 100%; margin-bottom: 8px; padding: 12px; background: #B2612F; color: white; border: none; border-radius: 8px; font-size: 1.05em; font-weight: bold; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.1); box-sizing: border-box;";

                    btn.onclick = () => {
                        if (step === 0) {
                            if (opt.value === "confirm_yes") {
                                step = 2;
                                renderButtons();
                            } else {
                                step = 1;
                                renderButtons();
                            }
                        } else if (step === 1) {
                            if (activeCategory === "sink") currentSinkBase = opt.value;
                            if (activeCategory === "sash") currentSashBase = opt.value;
                            step = 2;
                            renderButtons();
                        } else {
                            let finalInput = "";
                            if (confirmedItems.length > 0) {
                                finalInput = confirmedItems.join(", ") + ", ";
                            }
                            finalInput += opt.value;

                            const userInput = document.getElementById('userInput');
                            userInput.value = finalInput;
                            btnContainer.style.display = 'none';
                            sendRequest(true); // 즉시 전송 (동적 버튼 플래그)
                        }
                    };
                    buttonsWrapper.appendChild(btn);
                });
            }

            renderButtons();

            // 챗봇 말풍선 바로 아래에 버튼 그룹 추가
            bubble.parentNode.insertBefore(btnContainer, bubble.nextSibling);
        }

        // [New] save=true 파라미터 추가하여 기록 저장 제어
        function addBubble(message, sender, isQuote = false, save = true) {
            const bubble = document.createElement('div');
            bubble.classList.add('chat-bubble', sender);

            let content = message;

            // [추가] 중복 서명 제거 및 업데이트 태그 제거 로직
            if (sender === 'bot') {
                // [New] [XX:XX KST 업데이트] 문구 제거
                content = content.replace(/\s*\[[^\]]*KST\s*업데이트\]/gi, '');

                if (!content.includes('intro-card') && (isQuote || content.includes('견적') || content.includes('금액'))) {
                    // [중요] 사용자가 요청한대로 "문의 :" 뒷부분은 n8n이 보내는 가짜 서명이므로 제거
                    // (단, n8n이 '담당 :' (투명문자 포함)으로 보낼 때는 이게 작동 안 할 수 있지만, 안전장치로 유지)
                    const safeSplit = content.split('문의 :')[0];
                    if (safeSplit && safeSplit.length < content.length) {
                        content = safeSplit;
                    }
                }
            }

            // 견적서 내 이미지 스타일 보정
            if (isQuote) {
                content = content.replace(/max-width:100%/g, 'width:100%; max-width:100%; border-radius:12px;');
            }

            // [핵심] 가맹점 명함(Footer) 추가 로직
            // n8n 메시지 내에 '📞'나 '담당' 같은 키워드가 이미 있다면 프론트에서 명함을 붙이지 않음.
            // (n8n 코드가 명함을 포함하도록 수정되었으므로, 여기서는 그게 실패했을 때의 백업 역할만 함)
            const hasSignature = content.includes('문의\u200B :') || content.includes('문의 :') || content.includes('담당\u200B :') || content.includes('담당 :') || content.includes('📞');
            if (!hasSignature && sender === 'bot' && (isQuote || content.includes('견적') || content.includes('금액'))) {

                // 가맹점 정보 없으면 기본값 (김정헌 실장)
                const partnerData = currentPartner || {};
                // [수정] 담당자 이름을 안 넣고 가입한 가맹점은 개발자 개인 이름(김정헌)이 그대로
                // 뜨던 버그 - 이제 담당자 이름이 없으면 상호명으로 대신 표시함(예: "유니아 담당자").
                const ceo = partnerData.ceo_name || partnerData.partner_name || '1분견적';
                const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
                const phone = partnerData.phone || '010-6657-1222';

                const blog = partnerData.blog_url || '';
                const insta = partnerData.insta_url || '';
                const kakao = partnerData.kakao_url || '';

                const footerHtml = `
                    <div style="margin-top: 20px; padding-top: 15px; border-top: 2px dashed #eee; text-align: center;">
                        <div style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;">
                            <span style="font-weight: bold; font-size: 1.0em; color: #333; margin-right: 5px;">
                                문의 : ${ceo} ${pos}
                            </span>
                            ${blog ? `<a href="${blog}" target="_blank" style="display:inline-block; padding:2px 6px; background:#03C75A; color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">블</a>` : ''}
                            ${insta ? `<a href="${insta}" target="_blank" style="display:inline-block; padding:2px 6px; background:linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">인</a>` : ''}
                            ${kakao ? `<a href="${kakao}" target="_blank" style="display:inline-block; padding:2px 6px; background:#FEE500; color:#3c1e1e; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">카</a>` : ''}
                        </div>
                        <a href="tel:${phone}" style="display: block; width: 100%; box-sizing: border-box; background: white; border: 2px solid #B2612F; color: #B2612F; text-decoration: none; font-weight: 800; font-size: 1.3em; padding: 12px; border-radius: 12px; margin-bottom: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                            📞 ${phone}
                        </a>
                        ${(false && !content.includes('견적 제공이 되지 않는') && !content.includes('견적을 산출할 수 없습니다')) ?
                        `<button onclick="shareQuote(this)" style="display: inline-block; background: #f1f3f5; color: #495057; border: none; padding: 8px 16px; border-radius: 20px; font-size: 0.9em; cursor: pointer;">
                            🔗 견적내용 공유하기
                        </button>` : ''}
                    </div>
                `;
                content += footerHtml;
            }

            bubble.innerHTML = isQuote ? `<div class="quote-content">${content}</div>` : content;
            chatContainer.appendChild(bubble);

            // [저장] 새로운 메시지면 로컬스토리지에 저장 (save가 true일 때만)
            if (save) {
                // 이미지 base64 데이터가 로컬스토리지 용량을 초과하여 에러(멈춤 현상)를 발생시키는 것 방지
                let saveContent = content;
                if (saveContent.includes('data:image')) {
                    saveContent = saveContent.replace(/src="data:image[^"]+"/g, 'src="" alt="[이미지 만료]"');
                }
                chatHistory.push({ message: saveContent, sender: sender, isQuote: isQuote });

                try {
                    localStorage.setItem(getChatHistoryStorageKey(), JSON.stringify(chatHistory));
                } catch (e) {
                    console.warn("로컬스토리지 용량 초과:", e);
                }
            }

            // [New] 챗봇의 견적서 출력 시 동적 버튼 처리
            if (sender === 'bot' && isQuote) {
                // DOM 렌더링 후 처리되도록 약간 지연
                setTimeout(() => {
                    processDynamicOptions(bubble); // 예전 동적 질문(샤시/싱크대 선택) 방식 복구
                    if (!save) {
                        scrollToBottom();
                    }
                }, 50);
            }

            return bubble;
        }

        // 카운트다운 바는 30초부터 시작(시각적 스케일). 단, 실제 결과 공개는 MIN_LOADING_MS를
        // 최소로 보장함 - 서버가 그보다 일찍 응답해도 최소 20초는 채우고 나서 보여줌(광고 노출 확보).
        // 서버가 더 늦게 오면 그냥 응답 오는 대로 보여주고(바는 계속 30초까지 돌아감), 그동안
        // AD_ROTATE_MS(10초) 주기로 광고가 계속 교체 노출됨.
        const TOTAL_LOADING_SEC = 30;
        const MIN_LOADING_MS = 20000;
        const AD_ROTATE_MS = 10000; // 광고 여러 개 등록시 이 주기로 교체 노출

        function showFullscreenLoading() {
            const existing = document.querySelector('.estimate-loading-overlay');
            if (existing) existing.remove();

            const overlay = document.createElement('div');
            overlay.className = 'estimate-loading-overlay';
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100dvh;
                background: rgba(255, 255, 255, 0.85);
                backdrop-filter: blur(15px);
                -webkit-backdrop-filter: blur(15px);
                z-index: 999999;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                font-family: 'Noto Sans KR', sans-serif;
                transition: opacity 0.3s ease;
            `;

            // [New] 무료회원은 관리자가 등록한 광고(광고관리), 플러스 회원은 본인이 등록한 광고를
            // 로딩화면 하단에 노출. resolveAdSource()가 회원 등급에 맞는 광고를 골라줌.
            const adSource = resolveAdSource(currentPartner);
            const ads = adSource.ads;
            const showAd = ads.length > 0;
            const firstAd = showAd ? ads[0] : null;
            const adImageHtml = firstAd && firstAd.image ? `<img class="ad-photo" src="${firstAd.image}" alt="">` : '';
            const adBadgeHtml = adSource.mode === 'admin' ? '<span class="ad-badge">광고</span>' : '';
            // [수정] 로딩화면 광고는 더 이상 링크를 걸지 않음(클릭 불가) - <a> 대신 <div>로 렌더링.
            const adBlockHtml = showAd ? `
                <div class="loading-screen-ad">
                    ${adBadgeHtml}
                    ${adImageHtml}
                    <span class="ad-text">${firstAd.text}</span>
                </div>
            ` : '';

            if (adSource.house) overlay.classList.add('house-mode');
            overlay.innerHTML = `
                <div style="text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 20px; box-sizing: border-box; width: 100%; max-width: 380px;">
                    <div class="loading-calc-eyebrow">
                        <span class="loading-dots-pulse">⚡</span> AI 견적 작성중...
                    </div>

                    <div class="loading-bar-track">
                        <div class="loading-bar-fill"></div>
                        <div class="loading-bar-text">견적산출중 <span class="loading-bar-num">${TOTAL_LOADING_SEC}</span>초</div>
                    </div>

                    <p style="font-size: 0.85em; color: #718096; margin: 9px 0 0; line-height: 1.6; font-weight: 600;">
                        꼼꼼하게 견적서를 작성하고 있어요, 곧 전송됩니다!
                    </p>
                </div>
                ${adSource.house ? houseAdHtml(adSource.house) : adBlockHtml}
            `;

            document.body.appendChild(overlay);

            if (adSource.house) {
                let at = 0;
                const slides = overlay.querySelectorAll('.hs-slide'), dots = overlay.querySelectorAll('.hs-dots i');
                overlay._adRotateTimer = setInterval(() => {
                    at = (at + 1) % slides.length;
                    slides.forEach((el, i) => el.classList.toggle('on', i === at));
                    dots.forEach((el, i) => el.classList.toggle('on', i === at));
                }, HOUSE_ROTATE_MS);
            }
            // 광고가 2개 이상이면 주기적으로 교체
            if (showAd && ads.length > 1) {
                let adIndex = 0;
                overlay._adRotateTimer = setInterval(() => {
                    adIndex = (adIndex + 1) % ads.length;
                    const nextAd = ads[adIndex];
                    const adEl = overlay.querySelector('.loading-screen-ad');
                    if (!adEl) return;
                    const textEl = adEl.querySelector('.ad-text');
                    if (textEl) textEl.textContent = nextAd.text;
                }, AD_ROTATE_MS);
            }

            return overlay;
        }

        // 로딩 오버레이를 제거함. 광고(관리자광고/본인광고 모두)는 로딩화면에서만 보이고,
        // 견적 결과 화면 하단에는 회원등급 무관하게 더 이상 고정 배너로 남지 않음.
        function hideFullscreenLoading(loading) {
            if (loading && loading._adRotateTimer) clearInterval(loading._adRotateTimer);
            if (loading && loading.parentNode) loading.parentNode.removeChild(loading);
        }

        // 서버 응답이 로딩 시작 후 MIN_LOADING_MS보다 빨리 왔다면, 남은 시간만큼 더 기다렸다가
        // 결과를 보여줌 (광고를 최소 노출시간만큼은 보게 하려는 의도 - 응답이 느리면 그냥 바로 진행됨)
        async function waitMinLoadingTime(startedAt) {
            const remain = MIN_LOADING_MS - (Date.now() - startedAt);
            if (remain > 0) await new Promise(r => setTimeout(r, remain));
        }

        function updateLoadingTimer(overlay, sec) {
            const fill = overlay.querySelector('.loading-bar-fill');
            const track = overlay.querySelector('.loading-bar-track');
            const numEl = overlay.querySelector('.loading-bar-num');
            if (!fill || !track || !numEl) return;

            const pct = Math.max(sec / TOTAL_LOADING_SEC * 100, 4); // 완전히 0%로 사라지지 않게 최소폭 유지
            fill.style.width = `${pct}%`;

            if (sec > 0) {
                numEl.innerText = sec;
                track.classList.remove('bar-finishing');
            } else {
                numEl.innerText = '0';
                track.classList.add('bar-finishing');
            }
        }

        // 견적서 HTML을 카톡 공유용 깔끔한 텍스트로 변환하는 함수
        function getQuoteText(quoteContainer) {
            let lines = [];
            const partnerName = (currentPartner && currentPartner.partner_name) || '1분견적';

            // [New] 웰컴 소개 카드(인트로 카드) 복사 대응
            if (quoteContainer.classList.contains('welcome-card-bubble') || quoteContainer.querySelector('.open-quick-quote-btn')) {
                // [수정] 여기도 담당자 이름/연락처가 개발자 개인 정보(김정헌, 010-6657-1222)로
                // 하드코딩되어 있던 버그 - 실제 가맹점 정보로, 담당자 이름이 없으면 상호명으로 대체.
                const partnerData = currentPartner || {};
                const ceo = partnerData.ceo_name || partnerName;
                const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
                const phone = partnerData.phone || '010-6657-1222';
                lines.push(`📋 [${partnerName} 1분 간편견적 서비스]`);
                lines.push(`━━━━━━━━━━━━━━━━━━━━`);
                lines.push(`⚡ 어떤 견적이든 1분내 OK!`);
                lines.push(`👉 평형별, 품목별, 사진견적으로 빠르고 간편하게 견적을 산출해 드립니다.`);
                lines.push(`━━━━━━━━━━━━━━━━━━━━`);
                lines.push(`👤 문의 : ${ceo} ${pos}`);
                lines.push(`📞 연락처 : ${phone}`);
                lines.push(`━━━━━━━━━━━━━━━━━━━━`);
                lines.push(`🔗 URL: ${window.location.href}`);
                return lines.join('\n');
            }

            // 1. 타이틀 & 견적 ID
            const titleEl = quoteContainer.querySelector('.quote-title');
            if (titleEl) {
                const text = titleEl.textContent.trim().replace(/\s+/g, ' ');
                lines.push(`📋 ${text}`);
            } else {
                lines.push(`📋 [${partnerName} 1분 간편 견적서]`);
            }
            lines.push(`━━━━━━━━━━━━━━━━━━━━`);
            
            // 2. 품목별 상세 내용
            const childNodes = quoteContainer.querySelectorAll('.item-title, .item-detail, .item-notification');
            let hasItems = false;
            childNodes.forEach(el => {
                if (el.classList.contains('item-title')) {
                    const text = el.textContent.trim().replace(/\s+/g, ' ');
                    if (hasItems) lines.push('');
                    lines.push(`${text}`);
                    hasItems = true;
                } else if (el.classList.contains('item-detail')) {
                    const text = el.textContent.trim().replace(/\s+/g, ' ');
                    lines.push(`   ${text}`);
                } else if (el.classList.contains('item-notification')) {
                    // <br> 태그로 구분된 안내문구를 각각 줄바꿈해서 표시 (붙어나오지 않도록)
                    const noteLines = el.innerHTML
                        .replace(/<br\s*\/?>/gi, '\n')
                        .replace(/<[^>]+>/g, '')
                        .split('\n')
                        .map(l => l.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim())
                        .filter(l => l.length > 0);
                    noteLines.forEach(l => lines.push(`   ${l}`));
                }
            });
            
            lines.push(`━━━━━━━━━━━━━━━━━━━━`);
            
            // 3. 합계 금액
            const totalEl = quoteContainer.querySelector('.total-line');
            if (totalEl) {
                lines.push(`${totalEl.textContent.trim()}`);
                lines.push(`━━━━━━━━━━━━━━━━━━━━`);
            }
            
            // 4. 공통 공지사항
            const commonTitleEl = quoteContainer.querySelector('.common-title');
            const commonDetailEl = quoteContainer.querySelector('.common-detail');
            if (commonTitleEl && commonDetailEl) {
                lines.push(`📢 ${commonTitleEl.textContent.replace('!', '').trim()}`);
                // <br>태그를 줄바꿈으로 변환하고 HTML 태그 제거
                const detailText = commonDetailEl.innerHTML
                    .replace(/<br\s*\/?>/gi, '\n')
                    .replace(/<[^>]+>/g, '')
                    .split('\n')
                    .map(line => line.trim())
                    .filter(line => line.length > 0)
                    .join('\n');
                lines.push(detailText);
                lines.push(`━━━━━━━━━━━━━━━━━━━━`);
            }
            
            // 5. 담당자 연락처
            let contactInfo = "";
            const spans = quoteContainer.querySelectorAll('span');
            spans.forEach(span => {
                if (span.textContent.includes('문의 :')) {
                    contactInfo = span.textContent.trim().replace(/\s+/g, ' ');
                }
            });
            
            const telEl = quoteContainer.querySelector('a[href^="tel:"]');
            if (telEl) {
                const telNumber = telEl.textContent.trim().replace(/\s+/g, ' ');
                if (contactInfo) {
                    lines.push(`👤 ${contactInfo}`);
                    lines.push(`📞 연락처: ${telNumber.replace('📞', '').trim()}`);
                } else {
                    lines.push(`📞 연락처: ${telNumber}`);
                }
            } else if (contactInfo) {
                lines.push(`👤 ${contactInfo}`);
            }
            
            lines.push(`━━━━━━━━━━━━━━━━━━━━`);
            lines.push(`⚡ ${partnerName} 1분 간편견적 서비스`);

            return lines.join('\n');
        }

        // 공유하기 기능 함수 (클립보드 복사 우회법 적용)
        function shareQuote(buttonEl) {
            const target = buttonEl || (window.event ? window.event.target : null);
            let quoteContainer = null;
            if (target) {
                quoteContainer = target.closest('.quote-content') || target.closest('.welcome-card-bubble') || target.closest('.chat-bubble');
            }
            if (!quoteContainer) {
                quoteContainer = document.querySelector('.quote-content') || document.querySelector('.welcome-card-bubble');
            }
            if (!quoteContainer) {
                alert('견적서 내용을 찾을 수 없습니다.');
                return;
            }
            
            const formattedText = getQuoteText(quoteContainer);
            
            // 안전한 복사 함수 (HTTP 환경 및 모바일 인앱 브라우저 호환)
            function copyToClipboard(text) {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    return navigator.clipboard.writeText(text);
                } else {
                    const textArea = document.createElement("textarea");
                    textArea.value = text;
                    textArea.style.position = "fixed";
                    textArea.style.opacity = "0";
                    document.body.appendChild(textArea);
                    textArea.focus();
                    textArea.select();
                    try {
                        const successful = document.execCommand('copy');
                        document.body.removeChild(textArea);
                        return successful ? Promise.resolve() : Promise.reject();
                    } catch (err) {
                        document.body.removeChild(textArea);
                        return Promise.reject(err);
                    }
                }
            }

            // 모바일이고 navigator.share를 지원하는 경우 공유하기 창을 띄움
            if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
                const shareTitle = ((currentPartner && currentPartner.partner_name) || '1분견적') + ' 견적 결과';
                navigator.share({
                    title: shareTitle,
                    text: formattedText
                }).catch(() => {
                    // 공유하기 창을 닫거나 에러 시 클립보드로 복사 진행
                    copyToClipboard(formattedText).then(() => {
                        alert('견적서 텍스트가 클립보드에 복사되었습니다!\n원하는 곳(카톡 등)에 붙여넣기(Ctrl+V) 하세요.');
                    });
                });
            } else {
                copyToClipboard(formattedText).then(() => {
                    alert('견적서 텍스트가 클립보드에 복사되었습니다!\n원하는 곳(카톡 등)에 붙여넣기(Ctrl+V) 하세요.');
                }).catch(() => {
                    alert('복사에 실패했습니다. 견적 내용을 직접 마우스 드래그로 복사해 주세요.');
                });
            }
        }

        // [New] 첫 번째 견적에서 에어테이블이 만들어준 이미지 URL을 보관하는 변수 (B방법 핵심)
        let lastAirtableImageUrl = "";

        async function sendRequest(isFromDynamicBtn = false) {
            document.querySelector('.chat-wrapper')?.classList.remove('welcome-centered');
            // [Fix] welcome-centered가 빠지면 히어로형 웰컴카드(.hero-style)는 flex:1 높이를 잃고
            // 내부의 절대좌표 요소(말풍선/사진/안내카드)만 남아 이후 대화 내용 위에 둥둥 떠서 겹쳐 보이던 문제.
            // 실제 대화가 시작되는 시점부터는 웰컴카드를 완전히 숨긴다.
            const welcomeCardEl = document.querySelector('.welcome-card-bubble');
            if (welcomeCardEl) welcomeCardEl.style.display = 'none';
            const isDynamic = (isFromDynamicBtn === true);
            let msg = userInput.value.trim();

            // [New] 만약 장바구니에 품목이 있고, 텍스트 입력 없이 '전송'을 누르거나 장바구니 품목을 보낼 때 자동 연동
            if (b2bCart.length > 0 && !isDynamic) {
                const requestTexts = [];
                b2bCart.forEach(item => {
                    let text = "";
                    if (item.option) {
                        const rangeItems = ["싱크대", "신발장", "붙박이장", "수납장", "냉장고장", "가벽", "알판", "등박스", "웨인스코팅", "중간알판", "룸박스"];
                        const isRangeItem = rangeItems.some(k => item.name.includes(k) || k.includes(item.name));

                        if (isRangeItem && item.option.includes("~")) {
                            let mVal = item.option.split("~")[1] || item.option;
                            mVal = mVal.trim();
                            if (!mVal.toLowerCase().includes("m") && !mVal.includes("미터")) {
                                mVal += "m";
                            }
                            text = `${item.name} ${mVal}`;
                        } else {
                            text = /^반창/.test(item.option) ? 반창글(item.name, item.option) : `${item.name} ${item.option}`;
                        }
                    } else {
                        text = item.label;
                    }
                    if (text) requestTexts.push(text);
                });

                const cartItemsText = requestTexts.join(", ");
                if (msg) {
                    msg = `${cartItemsText} (요청사항: ${msg})`;
                } else {
                    msg = cartItemsText;
                }
                b2bCart = [];
            }

            if (!msg && selectedImages.length === 0 && !isDynamic) return;

            // [Fix] 견적 계산이 시작되면 기존에 떠있던 간편견적 버튼과 컨테이너들을 숨김 처리
            const existingBtn = document.querySelector('.open-quick-quote-btn');
            if (existingBtn) existingBtn.remove();
            const existingMenu = document.querySelector('.quick-reply-container');
            if (existingMenu) existingMenu.remove();
            const inlineContainer = document.querySelector('.quick-quote-inline-container');
            if (inlineContainer) inlineContainer.remove();
            const badge = document.querySelector('.floating-cart-badge');
            if (badge) badge.remove();

            // [New] 일일 무료 견적 3회 제한 (이미지 포함 시)
            // 단, URL 파라미터에 'admin=true'가 있거나, 해시값에 #admin이 있으면 제한 무시
            const isManager = window.location.href.includes('admin=true') || window.location.hash.includes('#admin');

            if (!isManager && selectedImages.length > 0) {
                const today = new Date().toISOString().split('T')[0];
                const key = 'daily_quote_v1';
                const stored = JSON.parse(localStorage.getItem(key)) || { date: today, count: 0 };
                const curCount = (stored.date === today) ? stored.count : 0;

                if (curCount >= 100) {
                    addBubble("🚫 <b>일일 무료 견적 횟수(100회) 초과</b><br><br>과도한 AI 비용 발생 방지를 위해 이미지 견적은 하루 3회로 제한됩니다.<br>내일 다시 이용해 주시거나, 텍스트로 문의해 주세요! 🙏", 'bot');
                    return;
                }
            }

            let displayMsg = msg;

            // 사용자가 보는 화면엔 첫장만 크게 띄우고 뒤에 +N장 표시
            if (selectedImages.length > 0) {
                const firstImg = selectedImages[0].previewUrl;
                let countBadge = selectedImages.length > 1 ? `<span style="background:rgba(0,0,0,0.6); color:white; position:absolute; bottom:5px; right:5px; padding:2px 8px; border-radius:10px; font-size:0.8em; font-weight:bold;">+${selectedImages.length - 1}</span>` : "";

                displayMsg = `<div style="position:relative; display:inline-block;">
                               <img src="${firstImg}" style="max-width:200px; max-height:200px; border-radius:8px; display:block; border:1px solid #ddd;">
                               ${countBadge}
                             </div>`;
                if (msg) displayMsg += `<div style="margin-top:8px;">${msg}</div>`;
            }

            // [중요] 사용자가 보낸 말풍선 생성 및 '위치 저장'
            const userBubble = addBubble(displayMsg, 'user');

            // 사용자가 보낸 직후에는 일단 맨 아래로 스크롤 (내가 쓴 건 봐야 하니까)
            scrollToBottom();

            userInput.value = "";
            const imagesToProcess = [...selectedImages];
            selectedImages = [];
            renderPreviews();
            sendButton.disabled = true;

            let sec = TOTAL_LOADING_SEC;
            const loadStartedAt = Date.now();
            const loading = showFullscreenLoading();
            const timer = setInterval(() => {
                sec--;
                if (sec < 0) sec = 0;
                updateLoadingTimer(loading, sec);
            }, 1000);

            try {
                let finalImage = null;
                if (imagesToProcess.length > 0) {
                    finalImage = await mergeImages(imagesToProcess);
                    lastAirtableImageUrl = ""; // 새 이미지를 올리면 기존 URL 초기화

                    // [New] 카운트 차감 (이미지 변환 성공 후) - 관리자는 차감 안 함
                    if (!isManager) {
                        const today = new Date().toISOString().split('T')[0];
                        const key = 'daily_quote_v1';
                        let stored = JSON.parse(localStorage.getItem(key)) || { date: today, count: 0 };
                        if (stored.date !== today) stored = { date: today, count: 0 };
                        stored.count++;
                        localStorage.setItem(key, JSON.stringify(stored));
                    }
                }

                // [수정] 현재 접속한 가맹점 코드(code)를 함께 전송
                const pCode = currentPartnerCode || '';

                const payload = {
                    message: msg,
                    partner_code: pCode // n8n에서 이 코드로 업체를 식별합니다
                };

                // 원본 사진이 있으면 payload.image 에 넣고, 
                // 길이 선택 버튼을 누른 거라면 사진 대신 payload.imageUrl 에 링크만 넣습니다.
                if (finalImage) {
                    payload.image = finalImage;
                } else if (isDynamic && lastAirtableImageUrl) {
                    payload.imageUrl = lastAirtableImageUrl;
                }

                const res = await fetch(CONFIG.estimateUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-secret-token': CONFIG.secretToken,
                        'x-user-id': currentUserId
                    },
                    body: JSON.stringify(payload)
                });

                await waitMinLoadingTime(loadStartedAt);
                clearInterval(timer);
                hideFullscreenLoading(loading);

                if (!res.ok) throw new Error('Server Error');

                // [Fix] n8n 웹훅이 200 OK를 주면서도 본문이 빈 문자열인 경우가 있음
                // (미등록/인식 안 되는 partner_code 등). res.json()을 바로 호출하면
                // "Unexpected end of JSON input" 예외가 나서 원인 불명의 "서버 연결 실패"로만 표시되므로,
                // 텍스트로 먼저 받아 비어있는지 확인하고 별도 에러로 구분해 로그를 남긴다.
                const rawText = await res.text();
                if (!rawText || !rawText.trim()) {
                    console.error('[견적 요청] 서버가 빈 응답을 반환했습니다. partner_code:', pCode, '/ message:', msg);
                    throw new Error('Empty Response');
                }
                let data;
                try {
                    data = JSON.parse(rawText);
                } catch (parseErr) {
                    console.error('[견적 요청] 응답 JSON 파싱 실패:', parseErr, '/ raw:', rawText);
                    throw new Error('Empty Response');
                }

                let responseText = "";
                if (Array.isArray(data) && data.length > 0 && data[0].output) {
                    responseText = data[0].output;
                } else if (data.output) {
                    responseText = data.output;
                } else if (Array.isArray(data) && data.length > 0 && data[0].message) {
                    responseText = data[0].message;
                } else if (data.message) {
                    responseText = data.message;
                }

                // [New] 예상견적이 0원이거나, 등록되지 않은 항목 경고가 있는 경우 견적 불가 예외 발생시킴
                let totalEst = -1;
                if (Array.isArray(data) && data.length > 0) {
                    totalEst = data[0].totalEstimate !== undefined ? Number(data[0].totalEstimate) : -1;
                } else if (data.totalEstimate !== undefined) {
                    totalEst = Number(data.totalEstimate);
                }

                let isZeroEstimate = (totalEst === 0);
                if (responseText.includes('예상견적: 0원') || responseText.includes('예상견적: 0 원') || responseText.includes('등록되지 않은 항목') || responseText.includes('견적 산출 불가')) {
                    isZeroEstimate = true;
                }

                if (isZeroEstimate || !responseText.trim()) {
                    throw new Error('Zero Estimate');
                }

                let botBubble = null;
                // [2026-10-24] 섬세한손길: 글로 친 견적은 방문견적 모양 카드로 (사진 견적은 AI 인식 표시 때문에 예전 그대로)
                const qkData = Array.isArray(data) ? (data[0] || {}) : data;
                if (useQuickCard() && !finalImage && Array.isArray(qkData.lines) && qkData.lines.some(l => l && Number(l.subtotal) > 0)) {
                    if (!quickMergeNext) archiveQuickCard();
                    quickMergeNext = false;
                    userInput.placeholder = defaultInputPlaceholder;
                    const st = readQuickCardState();
                    st.cart = QuickCard.붙이기(st.cart, qkData.lines, { quoteId: qkData.quoteId, message: msg });
                    const hot = st.cart.새로 || [], changed = st.cart.바뀐 || [];
                    delete st.cart.새로; delete st.cart.바뀐;
                    if (qkData.partner) st.partner = qkData.partner;
                    writeQuickCardState(st);
                    botBubble = showQuickCardBubble(true, hot);
                    // 카드가 길면 방금 들어온 줄이 안 보이므로 그 줄로 내려 준다
                    const first = botBubble && botBubble.querySelector('.qk-it.qk-hot');
                    if (first) setTimeout(() => first.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
                    if (changed.length) showToast('🔄 ' + changed.map(x => x.이름 + ' ' + x.전 + ' → ' + x.후).join(', ') + ' 로 바꿨어요');
                } else if (Array.isArray(data) && data.length > 0 && data[0].output) {
                    botBubble = addBubble(data[0].output, 'bot', true);
                } else if (data.output) {
                    botBubble = addBubble(data.output, 'bot', true);
                } else if (Array.isArray(data) && data.length > 0 && data[0].message) {
                    botBubble = addBubble(data[0].message, 'bot', true);
                } else if (data.message) {
                    botBubble = addBubble(data.message, 'bot', true);
                } else {
                    botBubble = addBubble("✅ 계산 완료! (내용을 확인해주세요)", 'bot');
                }

                // AI 이미지 테두리(Bounding Box) 생성 반영
                if (botBubble) {
                    const boxes = (Array.isArray(data) && data.length > 0) ? data[0].boxes : data.boxes;
                    if (boxes && Array.isArray(boxes) && boxes.length > 0) {
                        const imgContainer = botBubble.querySelector('.ai-image-container');
                        if (imgContainer) {
                            boxes.forEach(boxObj => {
                                if (boxObj.box && Array.isArray(boxObj.box) && boxObj.box.length === 4) {
                                    const [ymin, xmin, ymax, xmax] = boxObj.box;
                                    
                                    const boxDiv = document.createElement('div');
                                    boxDiv.className = 'ai-detected-box';
                                    boxDiv.style.top = `${ymin / 10}%`;
                                    boxDiv.style.left = `${xmin / 10}%`;
                                    boxDiv.style.width = `${(xmax - xmin) / 10}%`;
                                    boxDiv.style.height = `${(ymax - ymin) / 10}%`;
                                    
                                    // 배지 라벨 생성
                                    const labelSpan = document.createElement('span');
                                    labelSpan.className = 'ai-detected-label';
                                    
                                    const badgeNumStr = boxObj.badge ? ` [${boxObj.badge}]` : '';
                                    labelSpan.innerHTML = `🤖 AI 인식: ${boxObj.item}${badgeNumStr}`;
                                    
                                    boxDiv.appendChild(labelSpan);
                                    imgContainer.appendChild(boxDiv);
                                }
                            });
                        }
                    }
                }

                // [New] 1) 견적이 산출되고 나면 그다음에 버튼으로[간편견적 열기] 버튼 생성
                addOpenQuickQuoteButton();

                // [핵심] 봇 응답이 온 후, 스크롤을 맨 아래가 아닌 견적 산출 내역의 윗부분(botBubble)으로 부드럽게 이동
                // 약간의 딜레이 후 이동 (DOM 렌더링 시간 고려)
                setTimeout(() => {
                    const targetBubble = botBubble || userBubble;
                    if (targetBubble) {
                        targetBubble.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }, 100);

            } catch (e) {
                clearInterval(timer);
                hideFullscreenLoading(loading);
                console.error(e);

                const partnerData = currentPartner || {};
                // [수정] 담당자 이름을 안 넣고 가입한 가맹점은 개발자 개인 이름(김정헌)이 그대로
                // 뜨던 버그 - 이제 담당자 이름이 없으면 상호명으로 대신 표시함(예: "유니아 담당자").
                const ceo = partnerData.ceo_name || partnerData.partner_name || '1분견적';
                const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
                const phone = partnerData.phone || '010-6657-1222';
                const blog = partnerData.blog_url || '';
                const insta = partnerData.insta_url || '';
                const kakao = partnerData.kakao_url || '';

                const socialHtml = (blog || insta || kakao) ? `
                    <div class="error-partner-socials" style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 5px; margin-bottom: 10px;">
                        ${blog ? `<a href="${blog}" target="_blank" style="display:inline-block; padding:2px 6px; background:#03C75A; color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">블</a>` : ''}
                        ${insta ? `<a href="${insta}" target="_blank" style="display:inline-block; padding:2px 6px; background:linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">인</a>` : ''}
                        ${kakao ? `<a href="${kakao}" target="_blank" style="display:inline-block; padding:2px 6px; background:#FEE500; color:#3c1e1e; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">카</a>` : ''}
                    </div>
                ` : '';

                let errorTitle = "⚠️ 견적 불가 또는 없는 항목 안내";
                let errorBody = `인식된 시공 품목이 없거나 견적 산출이 어려운 대상(예: 쇼파 등 필름 시공 불가 항목)입니다.<br>
                인테리어 필름 시공 대상(샤시, 문틀/문짝, 싱크대, 신발장 등)이 맞는지 확인해 주세요.<br><br>
                상세한 개별 견적 및 문의사항은 아래 담당자에게 직접 연락 주시면 친절히 안내해 드리겠습니다. 😊`;

                if (e.message === 'Empty Response') {
                    // [Fix] 서버가 200 OK를 줬지만 본문이 비어있던 경우 - 대부분 가맹점 코드 인식 문제이므로
                    // "연결 실패"보다는 원인을 짐작할 수 있는 문구로 안내한다.
                    errorTitle = "⚠️ 일시적인 견적 처리 오류";
                    errorBody = `요청은 정상적으로 전달됐지만, 서버에서 견적 결과를 받지 못했습니다.<br>
                    잠시 후 다시 시도해 주시거나, 계속 안 될 경우 아래 담당자에게 직접 연락 주시면 확인 후 안내해 드리겠습니다. 😊`;
                } else if (e.message !== 'Zero Estimate') {
                    errorTitle = "⚠️ 서버 연결 실패 또는 견적 불가";
                    errorBody = `서버와의 연결이 일시적으로 원활하지 않거나, 인식된 시공 대상이 없습니다.<br>
                    입력하신 내용이나 사진을 확인해 주시고, 상세한 견적 문의는 아래 담당자에게 직접 연락 주시면 친절히 상담해 드리겠습니다. 😊`;
                }

                const errorMsg = `
<div class="error-card" style="font-family: sans-serif; padding: 5px 0; width: 100%; box-sizing: border-box;">
    <div style="font-size: 1.1em; font-weight: bold; color: #e53e3e; margin-bottom: 8px; text-align: left;">
        ${errorTitle}
    </div>
    <div style="font-size: 0.95em; color: #4a5568; line-height: 1.6; margin-bottom: 15px; text-align: left;">
        ${errorBody}
    </div>
    <div style="padding-top: 15px; border-top: 1px dashed #e2e8f0; text-align: center;">
        <div style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
            <span style="font-weight: bold; font-size: 1.0em; color: #333;">문의 : ${ceo} ${pos}</span>
            ${socialHtml}
        </div>
        <a href="tel:${phone}" style="display: block; width: 100%; box-sizing: border-box; background: white; border: 2px solid #e53e3e; color: #e53e3e; text-decoration: none; font-weight: 800; font-size: 1.25em; padding: 12px; border-radius: 12px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); outline: none;">
            📞 ${phone}
        </a>
    </div>
</div>
`;
                addBubble(errorMsg, 'bot');
                addOpenQuickQuoteButton();
                scrollToBottom();
            } finally {
                sendButton.disabled = false;
            }
        }

        sendButton.addEventListener('click', () => sendRequest());
        userInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendRequest(); });

        // ----------------------------------------------------
        // [New] B2B 간편견적 시스템 고도화 데이터 구조 정의
        // ----------------------------------------------------

        // 1. 평형별 탭 데이터
        const APARTMENT_SIZES = ["20평 아파트", "30평 아파트", "40평 아파트", "50평 아파트"];
        const SIZE_ITEMS = [
            { label: "20평 몰딩", name: "몰딩 20평" },
            { label: "20평 크라운몰딩", name: "크라운몰딩 20평" },
            { label: "20평 걸레받이", name: "걸레받이 20평" },
            { label: "20평 싱크대 전체", name: "싱크대 20평" },
            { label: "20평 싱크대 상부장", name: "싱크대 상부장 20평" },
            { label: "20평 싱크대 하부장", name: "싱크대 하부장 20평" },

            { label: "30평 몰딩", name: "몰딩 30평" },
            { label: "30평 크라운몰딩", name: "크라운몰딩 30평" },
            { label: "30평 걸레받이", name: "걸레받이 30평" },
            { label: "30평 싱크대 전체", name: "싱크대 30평" },
            { label: "30평 싱크대 상부장", name: "싱크대 상부장 30평" },
            { label: "30평 싱크대 하부장", name: "싱크대 하부장 30평" },

            { label: "40평 몰딩", name: "몰딩 40평" },
            { label: "40평 크라운몰딩", name: "크라운몰딩 40평" },
            { label: "40평 걸레받이", name: "걸레받이 40평" },
            { label: "40평 싱크대 전체", name: "싱크대 40평" },
            { label: "40평 싱크대 상부장", name: "싱크대 상부장 40평" },
            { label: "40평 싱크대 하부장", name: "싱크대 하부장 40평" },

            { label: "50평 몰딩", name: "몰딩 50평" },
            { label: "50평 크라운몰딩", name: "크라운몰딩 50평" },
            { label: "50평 걸레받이", name: "걸레받이 50평" },
            { label: "50평 싱크대 전체", name: "싱크대 50평" },
            { label: "50평 싱크대 상부장", name: "싱크대 상부장 50평" },
            { label: "50평 싱크대 하부장", name: "싱크대 하부장 50평" }
        ];

        // 2. 품목별 탭 데이터
        const ITEM_CATEGORIES = [
            {
                name: "도어",
                groups: [
                    {
                        title: "🚪 문/도어류",
                        accent: "accent-blue",
                        items: [
                            { label: "방문 시공", name: "방문", type: "door-dropdown", sub: "방문/화장실문/문틀" },
                            { label: "화장실문 시공", name: "화장실문", type: "door-dropdown", sub: "방문/화장실문/문틀" },
                            { label: "문짝만 시공", name: "문짝", type: "door-dropdown", sub: "방문/화장실문/문틀" },
                            { label: "문틀만 시공", name: "문틀", type: "door-dropdown", sub: "방문/화장실문/문틀" },

                            { label: "현관문 시공", name: "현관문", type: "click", sub: "현관/방화문/기타도어" },
                            { label: "방화문 시공", name: "방화문", type: "door-dropdown", sub: "현관/방화문/기타도어" },
                            { label: "터닝도어 시공", name: "터닝도어", type: "door-dropdown", sub: "현관/방화문/기타도어" },
                            { label: "실외기실문 시공", name: "실외기실문", type: "click", sub: "현관/방화문/기타도어" },
                            { label: "세탁실문 시공", name: "세탁실문", type: "click", sub: "현관/방화문/기타도어" },

                            { label: "중문 전체시공", name: "중문", type: "click", sub: "중문 시공" },
                            { label: "중문틀만 시공", name: "중문틀", type: "click", sub: "중문 시공" },
                            { label: "중문짝만 시공", name: "중문짝", type: "door-dropdown", sub: "중문 시공" },

                            { label: "아치문틀 너비 1m", name: "아치 1m", type: "click", sub: "아치문틀" },
                            { label: "아치문틀 너비 2~3m", name: "아치 3m", type: "click", sub: "아치문틀" },
                            { label: "아치문틀 너비 4~5m", name: "아치 5m", type: "click", sub: "아치문틀" }
                        ]
                    }
                ]
            },
            {
                name: "샤시",
                groups: [
                    {
                        title: "🪟 샤시류",
                        accent: "accent-teal",
                        items: [
                            { label: "일반샤시 1m 단창", name: "샤시(단창) 1m", type: "sash-dropdown", sub: "일반샤시 (단창)" },
                            { label: "일반샤시 2~3m 단창", name: "샤시(단창) 3m", type: "sash-dropdown", sub: "일반샤시 (단창)" },
                            { label: "일반샤시 4~5m 단창", name: "샤시(단창) 5m", type: "sash-dropdown", sub: "일반샤시 (단창)" },

                            { label: "일반샤시 1m 2중창", name: "샤시(2중창) 1m", type: "sash-dropdown", sub: "일반샤시 (2중창)" },
                            { label: "일반샤시 2~3m 2중창", name: "샤시(2중창) 3m", type: "sash-dropdown", sub: "일반샤시 (2중창)" },
                            { label: "일반샤시 4~5m 2중창", name: "샤시(2중창) 5m", type: "sash-dropdown", sub: "일반샤시 (2중창)" },

                            { label: "시스템샤시 1m", name: "시스템샤시 1m", type: "sash-dropdown", sub: "시스템샤시" },
                            { label: "시스템샤시 2~3m", name: "시스템샤시 3m", type: "sash-dropdown", sub: "시스템샤시" },
                            { label: "시스템샤시 4~5m", name: "시스템샤시 5m", type: "sash-dropdown", sub: "시스템샤시" },

                            { label: "상가샤시 1m 한쪽면", name: "상가샤시(한쪽시공) 1m", type: "sash-dropdown", sub: "상가샤시 (한쪽면)" },
                            { label: "상가샤시 2~3m 한쪽면", name: "상가샤시(한쪽시공) 3m", type: "sash-dropdown", sub: "상가샤시 (한쪽면)" },
                            { label: "상가샤시 4~5m 한쪽면", name: "상가샤시(한쪽시공) 5m", type: "sash-dropdown", sub: "상가샤시 (한쪽면)" },
                            { label: "상가샤시 6~7m 한쪽면", name: "상가샤시(한쪽시공) 7m", type: "sash-dropdown", sub: "상가샤시 (한쪽면)" },
                            { label: "상가샤시 8~9m 한쪽면", name: "상가샤시(한쪽시공) 9m", type: "sash-dropdown", sub: "상가샤시 (한쪽면)" },

                            { label: "상가샤시 1m 양쪽면", name: "상가샤시(양쪽시공) 1m", type: "sash-dropdown", sub: "상가샤시 (양쪽면)" },
                            { label: "상가샤시 2~3m 양쪽면", name: "상가샤시(양쪽시공) 3m", type: "sash-dropdown", sub: "상가샤시 (양쪽면)" },
                            { label: "상가샤시 4~5m 양쪽면", name: "상가샤시(양쪽시공) 5m", type: "sash-dropdown", sub: "상가샤시 (양쪽면)" },
                            { label: "상가샤시 6~7m 양쪽면", name: "상가샤시(양쪽시공) 7m", type: "sash-dropdown", sub: "상가샤시 (양쪽면)" },
                            { label: "상가샤시 8~9m 양쪽면", name: "상가샤시(양쪽시공) 9m", type: "sash-dropdown", sub: "상가샤시 (양쪽면)" }
                        ]
                    }
                ]
            },
            {
                name: "싱크/가구/기타",
                groups: [
                    {
                        title: "🍳 싱크대/가구류",
                        accent: "accent-purple",
                        items: [
                            { label: "싱크대 전체시공", name: "싱크대", type: "sink-dropdown", sub: "싱크대" },
                            { label: "싱크대 상부장만", name: "싱크대 상부장", type: "sink-dropdown", sub: "싱크대" },
                            { label: "싱크대 하부장만", name: "싱크대 하부장", type: "sink-dropdown", sub: "싱크대" },

                            { label: "신발장 전체시공", name: "신발장", type: "furniture-dropdown", sub: "신발장" },
                            { label: "신발장 문틀만", name: "신발장틀", type: "furniture-dropdown", sub: "신발장" },
                            { label: "신발장 문짝만", name: "신발장문짝", type: "furniture-dropdown", sub: "신발장" },

                            { label: "붙박이장 전체시공", name: "붙박이장", type: "furniture-dropdown", sub: "붙박이장" },
                            { label: "붙박이장 문틀만", name: "붙박이장틀", type: "furniture-dropdown", sub: "붙박이장" },
                            { label: "붙박이장 문짝만", name: "붙박이장문짝", type: "furniture-dropdown", sub: "붙박이장" },

                            { label: "수납장 전체시공", name: "수납장", type: "furniture-dropdown", sub: "수납장" },
                            { label: "수납장 문틀만", name: "수납장틀", type: "furniture-dropdown", sub: "수납장" },
                            { label: "수납장 문짝만", name: "수납장문짝", type: "furniture-dropdown", sub: "수납장" },

                            { label: "냉장고장 전체시공", name: "냉장고장", type: "furniture-dropdown", sub: "냉장고장" },
                            { label: "냉장고장 문틀만", name: "냉장고장틀", type: "furniture-dropdown", sub: "냉장고장" },
                            { label: "냉장고장 문짝만", name: "냉장고장문짝", type: "furniture-dropdown", sub: "냉장고장" },

                            { label: "화장대 시공", name: "화장대", type: "click", sub: "기타 가구" }
                        ]
                    },
                    {
                        title: "🪵 목공/기타류",
                        accent: "accent-indigo",
                        items: [
                            { label: "가벽 시공", name: "가벽", type: "wood-dropdown", sub: "목공 인테리어" },
                            { label: "알판 시공", name: "알판", type: "wood-dropdown", sub: "목공 인테리어" },
                            { label: "등박스 시공", name: "등박스", type: "wood-dropdown", sub: "목공 인테리어" },
                            { label: "웨인스코팅 시공", name: "웨인스코팅", type: "wood-dropdown", sub: "목공 인테리어" },

                            { label: "아트월 시공", name: "아트월", type: "click", sub: "기타 목공" },
                            { label: "중간알판 시공", name: "중간알판", type: "wood-dropdown", sub: "기타 목공" }
                        ]
                    }
                ]
            }
        ];

        let mainTab = 1; // 0: 평형별, 1: 품목별, 2: 사진견적
        let b2bCart = []; // 장바구니 배열: [{ id, name, label, option, count }]
        let currentB2BTab = 0; // 품목별 탭 내부 서브 탭 (0: 도어, 1: 샤시, 2: 싱크/가구/기타)

        // 간편견적 진입 탭 생성 함수 (화면 왼쪽 벽에 고정된 작은 손잡이 — 채팅 입력창을 가리지 않음)
        function addOpenQuickQuoteButton() {
            const existingMenu = document.querySelector('.quick-reply-container');
            if (existingMenu) existingMenu.remove();
            const existingBtn = document.querySelector('.open-quick-quote-btn');
            if (existingBtn) existingBtn.remove();

            const btn = document.createElement('button');
            btn.className = 'open-quick-quote-btn edge-quote-tab';
            btn.innerHTML = '간편견적';

            btn.onclick = () => {
                btn.remove();
                renderQuickQuoteModal();
            };

            document.body.appendChild(btn);
        }

        // [New] 정성필름(p_999) 견적페이지 전용 - 연회원 전환 혜택 영업 미리보기 배너
        // 실제 가맹점 관리자페이지 배너와 같은 펼침/축약 UX를 재사용하되,
        // 낯선 방문자가 누를 수 있으므로 버튼은 실제 연회원 신청 API가 아니라
        // apply.html(무료체험 신청)로 연결해 전환을 유도함.
        function addYearlySalesPreviewIfDemoPartner(partnerCode, data) {
            if (partnerCode !== 'p_999') return;
            if (document.querySelector('.yearly-sales-preview')) return;

            const banner = document.createElement('div');
            banner.className = 'yearly-sales-preview expanded';
            banner.innerHTML = `
                <div class="yearly-banner-full">
                    <div class="yearly-banner-title">🔔 필름실장님 희소식!</div>
                    <div style="display:inline-block; text-align:left; margin:0 auto;">
                        <div class="yearly-banner-line">◆ 중요한 견적서 작성도 <strong>자동으로 1분안에 끝!</strong></div>
                        <div class="yearly-banner-line">◆ 내 견적 홍보할때에도 <strong>내주소만 알려주면 끝!</strong></div>
                        <div class="yearly-banner-line">◆ <strong>상호, 전화번호</strong>만 바꿔서 바로 사용하세요.</div>
                    </div>
                    <a class="yearly-banner-btn" href="apply.html">지금 무료로 시작하기 (가입도 1분)</a>
                </div>
                <div class="yearly-banner-compact">
                    <span class="yearly-banner-text">🔔 필름실장님 희소식! <strong>지금 무료로</strong> 시작하세요!</span>
                    <a class="yearly-banner-btn" href="apply.html">무료로 시작하기</a>
                </div>
            `;
            // [수정] chat-wrapper(고정 높이, 스크롤 안 됨)가 아니라 실제로 스크롤되는 chat-container 맨 앞에 넣어서,
            // 견적 결과가 쌓여 화면을 내리면 이 배너도 다른 대화 내용처럼 같이 위로 밀려 올라가게 함(더 이상 상단 고정 아님).
            const chatContainer = document.getElementById('chatContainer');
            if (chatContainer) {
                chatContainer.insertBefore(banner, chatContainer.firstChild);
            } else {
                (document.querySelector('.chat-wrapper') || document.body).appendChild(banner);
            }
        }

        // [수정] 광고(관리자광고=무료회원 / 본인광고=플러스회원)는 견적산출 로딩화면에서만 노출.
        // 견적 결과 화면 하단에 계속 붙어있는 고정 배너 기능은 회원등급 무관하게 폐지함.
        /* [2026-10-25] 섬세한손길(p_001) 로딩화면: 홍보 슬라이드(전화·블로그 버튼) + 아래에 실제 시공사진이 흘러가는 띠.
           사진은 블로그 현장일지의 '시공사진' 중 잘 나온 것 (ads/shine/). 달은 20일부터 다음 달 */
        const HOUSE_ADS = {
            p_001: () => {
                const d = new Date();
                const m = (d.getMonth() + (d.getDate() >= 20 ? 1 : 0)) % 12 + 1;
                const p = currentPartner || {};
                const phone = p.phone || '010-6657-1222';
                const blog = p.blog_url || 'https://blog.naver.com/shine22';
                const tel = { kind: 'tel', href: 'tel:' + phone.replace(/[^0-9]/g, ''), label: '📞 ' + phone, small: '바로 전화 상담' };
                const bl = { kind: 'blog', href: blog, label: '📗 ' + blog.replace(/^https?:\/\//, ''), small: '시공 사례 보러가기' };
                return {
                    slides: [
                        { text: '꼼꼼한 시공,\n정확한 견적', sub: '섬세한손길 ' + m + '월 예약중\n지금 상담신청해 주세요', btn: tel },
                        { text: '시공 사례가\n궁금하다면?', sub: '네이버 블로그 「섬세한손길」에서\n비포 & 애프터를 확인하세요', btn: bl },
                        { text: '철거 없이\n새집처럼', sub: '문 · 샤시 · 싱크대 필름 리폼\n섬세한손길이 해드려요', btn: tel },
                        { text: '실제 시공 후기\n블로그에 다 있어요', sub: '현장일지를 매일 올리고 있어요', btn: bl },
                    ],
                    photos: [['w01', '거실 샤시'], ['w05', '아트월'], ['w03', '베란다 샤시'], ['w06', '방문+문틀'], ['w11', '드레스룸 수납장'],
                        ['w13', '현관문'], ['w07', '안방 샤시'], ['w14', '수납장'], ['w04', '주방 베란다 샤시'], ['w15', '실외기실 문'], ['w09', '방 샤시'],
                        ['w02', '방 샤시'], ['w08', '거실 샤시'], ['w10', '주방 샤시']].map(([f, label]) => ({ src: 'ads/shine/' + f + '.webp', label }))
                };
            }
        };
        const HOUSE_ROTATE_MS = 5000;   // 20초 로딩 동안 4장이 다 돌도록
        function houseAdHtml(h) {
            const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            const br = (t) => esc(t).replace(/\n/g, '<br>');
            const slides = h.slides.map((x, i) => `
                <div class="hs-slide${i === 0 ? ' on' : ''}">
                    <div class="hs-t">${br(x.text)}</div>
                    <div class="hs-s">${br(x.sub)}</div>
                    <a class="hs-btn ${x.btn.kind}" href="${esc(x.btn.href)}"${x.btn.kind === 'blog' ? ' target="_blank" rel="noopener"' : ''}>
                        <b>${esc(x.btn.label)}</b><small>${esc(x.btn.small)}</small></a>
                </div>`).join('');
            const tiles = h.photos.map(x => `<figure><img src="${esc(x.src)}" alt="${esc(x.label)}" decoding="async"><figcaption>${esc(x.label)}</figcaption></figure>`).join('');
            return `
                <div class="house-ad">
                    <div class="hs-slides">${slides}</div>
                    <div class="hs-dots">${h.slides.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>
                </div>
                <div class="hs-gallery">
                    <div class="hs-gal-h">📸 섬세한손길 실제 시공 현장</div>
                    <div class="hs-track"><div class="hs-row">${tiles}${tiles}</div></div>
                </div>`;
        }
        function resolveAdSource(data) {
            if (HOUSE_ADS[currentPartnerCode]) return { mode: 'house', ads: [], house: HOUSE_ADS[currentPartnerCode]() };
            if (!data) return { mode: 'none', ads: [] };
            const isPlus = data.subscription_status !== '무료회원';
            if (isPlus && (data.own_ad_text || data.own_ad_image)) {
                return { mode: 'own', ads: [{ text: data.own_ad_text || '', link: data.own_ad_link || '', image: data.own_ad_image || '' }] };
            }
            const adminAds = Array.isArray(data.ads) && data.ads.length > 0
                ? data.ads.filter(a => a && a.text)
                : (data.ad_text ? [{ text: data.ad_text, link: data.ad_link || '' }] : []);
            return { mode: adminAds.length > 0 ? 'admin' : 'none', ads: adminAds };
        }

        // 클릭 효과 바인딩 헬퍼 함수
        function bindClickEffect(element, callback) {
            element.addEventListener('click', (e) => {
                element.classList.add('click-effect');
                element.addEventListener('animationend', function handler() {
                    element.classList.remove('click-effect');
                    element.removeEventListener('animationend', handler);
                });
                if (callback) callback(e);
            });
        }

        // [New] 견적 상단 예상견적 옆 "상담신청" 아이콘 버튼: 연락처를 입력받아 가맹점에 텔레그램으로 알림
        function openConsultForm(btnEl, quoteId, totalEstimate) {
            const topRow = btnEl.closest('.quote-top-row');
            if (!topRow) return;

            // 이미 폼이 열려있으면 무시(중복 방지)
            const existing = topRow.parentNode.querySelector('.consult-request-form');
            if (existing) { existing.querySelector('input')?.focus(); return; }

            // 예상견적 박스는 그대로 보이도록 버튼만 숨김(자리는 유지해 레이아웃 유지)
            btnEl.style.visibility = 'hidden';

            const form = document.createElement('div');
            form.className = 'consult-request-form';
            form.innerHTML = `
                <div style="font-size:0.9em; font-weight:700; color:#333; margin-bottom:10px; text-align:center;">📞 연락처를 남겨주시면 담당자가 연락드려요</div>
                <input type="tel" class="consult-phone-input" placeholder="010-0000-0000" inputmode="numeric" style="width:100%; box-sizing:border-box; padding:12px 14px; border:1px solid #ddd; border-radius:10px; font-size:1em; margin-bottom:10px;">
                <div style="display:flex; gap:8px;">
                    <button type="button" class="consult-cancel-btn" style="flex:1; padding:11px; border:1px solid #ddd; background:white; color:#666; border-radius:10px; font-weight:700; cursor:pointer;">취소</button>
                    <button type="button" class="consult-submit-btn" style="flex:1; padding:11px; border:none; background:#B2612F; color:white; border-radius:10px; font-weight:700; cursor:pointer;">상담 신청하기</button>
                </div>
            `;
            topRow.parentNode.insertBefore(form, topRow.nextSibling);

            const input = form.querySelector('.consult-phone-input');
            input.focus();

            // 입력하는 대로 010-1234-5678 형식으로 자동 하이픈 삽입
            input.addEventListener('input', () => {
                const digits = input.value.replace(/[^0-9]/g, '').slice(0, 11);
                let formatted = digits;
                if (digits.length > 7) {
                    formatted = `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
                } else if (digits.length > 3) {
                    formatted = `${digits.slice(0, 3)}-${digits.slice(3)}`;
                }
                input.value = formatted;
            });

            form.querySelector('.consult-cancel-btn').onclick = () => {
                form.remove();
                btnEl.style.visibility = '';
            };

            form.querySelector('.consult-submit-btn').onclick = async () => {
                const phoneRaw = input.value.trim();
                const phoneDigits = phoneRaw.replace(/[^0-9]/g, '');
                if (phoneDigits.length < 9 || phoneDigits.length > 11) {
                    alert('올바른 연락처를 입력해 주세요. (예: 010-1234-5678)');
                    input.focus();
                    return;
                }

                const submitBtn = form.querySelector('.consult-submit-btn');
                const cancelBtn = form.querySelector('.consult-cancel-btn');
                submitBtn.disabled = true;
                cancelBtn.disabled = true;
                submitBtn.innerText = '접수 중...';

                try {
                    const res = await fetch(CONFIG.estimateUrl.replace('image-test', 'consult-request'), {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-secret-token': CONFIG.secretToken
                        },
                        body: JSON.stringify({
                            phone: phoneRaw,
                            quote_id: quoteId || '',
                            total_estimate: totalEstimate || 0,
                            partner_code: currentPartnerCode || ''
                        })
                    });
                    if (!res.ok) throw new Error('Server Error');

                    form.innerHTML = `<div style="text-align:center; padding:8px; color:#2ecc71; font-weight:700;">✅ 상담 신청이 접수됐어요! 곧 연락드릴게요.</div>`;
                } catch (e) {
                    submitBtn.disabled = false;
                    cancelBtn.disabled = false;
                    submitBtn.innerText = '상담 신청하기';
                    alert('신청 중 오류가 발생했어요. 다시 시도해 주세요.');
                }
            };
        }

        // 장바구니 아이템 추가 함수 (수량 1개 한정 고정 및 토스트 메시지 알림)
        function addCartItem(name, label, option = "", count = 1, cartIndex = 1) {
            // 다중 추가가 허용되는 품목(계속 쌓임) 정의
            const isMultiAllow = (name === "신발장" || name === "붙박이장" || name === "수납장");

            const existingIndex = b2bCart.findIndex(item => item.name === name && item.cartIndex === cartIndex);

            // 이미 동일 슬롯이 존재하면 옵션을 갱신 (수량은 1개 고정)
            if (existingIndex !== -1) {
                b2bCart[existingIndex].option = option;
                showToast(`🛒 ${label} 옵션이 갱신되었습니다.`);
                renderQuickQuoteModal();
                return true;
            }

            // 종류 제한 체크 (고유한 품목 종류가 7종류 이상인 경우 제한)
            const uniqueNames = new Set(b2bCart.map(item => item.name));
            if (!uniqueNames.has(name) && uniqueNames.size >= 7) {
                alert("⚠️ 종류 제한: AI의 정확한 견적을 위해 한 번에 최대 7가지 품목까지만 담을 수 있습니다.\n7가지를 먼저 견적 내시고 추가로 진행해 주세요!");
                return false;
            }

            b2bCart.push({
                id: 'cart_' + name + '_' + cartIndex + '_' + Date.now(),
                name: name,
                label: label,
                option: option,
                count: 1, // 무조건 1개 고정
                cartIndex: cartIndex
            });

            showToast(`🛒 ${label} 품목을 장바구니에 담았습니다.<br><span style="font-size: 0.85em; font-weight: normal; opacity: 0.9; display: block; margin-top: 4px;">총 7개까지 한번에 견적 가능합니다.</span>`);

            setTimeout(() => {
                const cartContainerUI = document.querySelector('.floating-cart-list');
                if (cartContainerUI) {
                    cartContainerUI.classList.add('pulse-effect');
                    cartContainerUI.addEventListener('animationend', function handler() {
                        cartContainerUI.classList.remove('pulse-effect');
                        cartContainerUI.addEventListener('animationend', handler); // 기존 락 방지용 리스너는 일괄 등록되어 있으므로 정상 작동함
                    });
                }
            }, 50);

            renderQuickQuoteModal();
            return true;
        }

        // 장바구니 아이템 삭제 함수 (삭제 후 뒤쪽 슬롯을 앞으로 한 칸씩 당김)
        function removeCartItem(id) {
            const targetItem = b2bCart.find(item => item.id === id);
            if (targetItem) {
                const name = targetItem.name;
                const cartIndex = targetItem.cartIndex;
                
                b2bCart = b2bCart.filter(item => item.id !== id);
                
                const isMultiAllow = (name === "신발장" || name === "붙박이장" || name === "수납장");
                if (isMultiAllow && cartIndex) {
                    b2bCart.forEach(item => {
                        if (item.name === name && item.cartIndex > cartIndex) {
                            item.cartIndex -= 1;
                            const baseLabel = name === "신발장" ? "신발장 전체시공" : (name === "붙박이장" ? "붙박이장 전체시공" : "수납장 전체시공");
                            item.label = (item.cartIndex === 1) ? baseLabel : `${baseLabel}(${item.cartIndex})`;
                        }
                    });
                }
            }
            renderQuickQuoteModal();
        }
        // [New] 세련된 토스트 알림 표시 함수
        function showToast(message) {
            let toast = document.querySelector('.toast-notification');
            if (toast) toast.remove();

            toast = document.createElement('div');
            toast.className = 'toast-notification';
            toast.innerHTML = message;
            toast.style.cssText = "position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%); background: rgba(0, 0, 0, 0.85); color: white; padding: 12px 24px; border-radius: 20px; font-size: 0.92em; font-weight: bold; z-index: 100000; opacity: 0; transition: opacity 0.3s, bottom 0.3s; pointer-events: none; box-shadow: 0 4px 12px rgba(0,0,0,0.25); text-align: center; white-space: nowrap;";

            document.body.appendChild(toast);

            setTimeout(() => {
                toast.style.opacity = '1';
                toast.style.bottom = '110px';
            }, 50);

            setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.bottom = '100px';
                setTimeout(() => {
                    if (toast.parentNode) toast.parentNode.removeChild(toast);
                }, 300);
            }, 2500); // 2.5초 노출 (텍스트가 두 줄인 경우 대비 여유 시간 확보)
        }

        // [New] 특정 품목(name)의 수량 1 감소 함수 (1개 제한이므로 삭제와 동일하게 필터링)
        function decreaseCartItemQuantity(name) {
            b2bCart = b2bCart.filter(item => item.name !== name);
            renderQuickQuoteModal();
        }

        function increaseCartItemQuantity(name, label) {}

        function clearCartItemsByName(name) {
            b2bCart = b2bCart.filter(item => item.name !== name);
            renderQuickQuoteModal();
        }

        function clearCartItemBySlot(name, cartIndex) {
            b2bCart = b2bCart.filter(item => !(item.name === name && item.cartIndex === cartIndex));
            b2bCart.forEach(item => {
                if (item.name === name && item.cartIndex > cartIndex) {
                    item.cartIndex -= 1;
                    const baseLabel = name === "신발장" ? "신발장 전체시공" : (name === "붙박이장" ? "붙박이장 전체시공" : "수납장 전체시공");
                    item.label = (item.cartIndex === 1) ? baseLabel : `${baseLabel}(${item.cartIndex})`;
                }
            });
            renderQuickQuoteModal();
        }

        /* 🪟 반창 샤시 (2026-12-01 사장님: 높이 1.2m 정도 반창 — 금액은 같은 샤시의 60%).
           견적은 샤시 m 로 계산되므로 m 를 60% 로 보낸다: '샤시(단창) 3m' 반창 2세트 → '샤시(단창) 3.6m' */
        window.반창글 = function (name, option) {
            const base = String(name).replace(/\s*\d+(\.\d+)?m$/, '');
            const size = parseFloat((String(name).match(/(\d+(?:\.\d+)?)m$/) || [])[1]) || 3;
            const sets = parseInt((String(option).match(/(\d+)세트/) || [])[1], 10) || 1;
            return base + ' ' + (Math.round(size * sets * 0.6 * 10) / 10) + 'm';
        };

        function openDropdownForm(item, rowWrapper, cartIndex = 1, currentLabel = "") {
            const oldForm = document.querySelector('.dropdown-select-form');
            if (oldForm) oldForm.remove();
            const selectForm = document.createElement('div');
            selectForm.className = 'dropdown-select-form';
            selectForm.style.cssText = "margin: 8px; padding: 12px; background: #f8f9fa; border: 1px solid #B2612F; border-radius: 8px; text-align: left; display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; position: relative;";
            const titleSpan = document.createElement('span');
            titleSpan.style.cssText = "font-size: 0.85em; font-weight: bold; color: #B2612F; padding-right: 25px;";
            let optionList = [];
            let titleText = "";
            if (!currentLabel) currentLabel = item.label;
            titleText = `⚙️ ${currentLabel} 옵션 선택:`;
            if (item.name === "방문") {
                titleText = `⚙️ 방문 시공 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `문+틀 ${i}세트`, text: `문+틀 ${i}세트` });
            } else if (item.name === "화장실문") {
                titleText = `⚙️ 화장실문 시공 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `문+틀 ${i}세트`, text: `문+틀 ${i}세트` });
            } else if (item.name === "문짝") {
                titleText = `⚙️ 문짝만 시공 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `문 ${i}개`, text: `문 ${i}개` });
            } else if (item.name === "문틀") {
                titleText = `⚙️ 문틀만 시공 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `틀 ${i}개`, text: `틀 ${i}개` });
            } else if (item.name === "방화문" || item.name === "터닝도어") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 2; i++) optionList.push({ value: `문+틀 ${i}세트`, text: `문+틀 ${i}세트` });
            } else if (item.name === "중문짝") {
                titleText = `⚙️ 중문짝만 시공 수량 선택:`;
                for (let i = 1; i <= 3; i++) optionList.push({ value: `문 ${i}개`, text: `문 ${i}개` });
            } else if (item.name === "샤시(단창) 1m" || item.name === "샤시(2중창) 1m" || item.name === "시스템샤시 1m") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `샤시 ${i}세트`, text: `샤시 ${i}세트` });
                // 🪟 반창 (높이 1.2m 정도, 2026-12-01 사장님) — 같은 샤시 금액의 60%
                for (let i = 1; i <= 9; i++) optionList.push({ value: `반창 ${i}세트`, text: `반창(높이 1.2m) ${i}세트` });
            } else if (item.name === "샤시(단창) 3m" || item.name === "샤시(단창) 5m" || 
                       item.name === "샤시(2중창) 3m" || item.name === "샤시(2중창) 5m" || 
                       item.name === "시스템샤시 3m" || item.name === "시스템샤시 5m") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `샤시 ${i}세트`, text: `샤시 ${i}세트` });
                for (let i = 1; i <= 9; i++) optionList.push({ value: `반창 ${i}세트`, text: `반창(높이 1.2m) ${i}세트` });
            } else if (/^상가샤시\((한쪽|양쪽)시공\) \d+m$/.test(item.name)) {
                // 🏪 상가샤시도 반창 (2026-12-01 사장님) — 같은 상가샤시 금액의 60%
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 9; i++) optionList.push({ value: `샤시 ${i}세트`, text: `샤시 ${i}세트` });
                for (let i = 1; i <= 9; i++) optionList.push({ value: `반창 ${i}세트`, text: `반창(높이 1.2m) ${i}세트` });
            } else if (item.name === "싱크대" || item.name === "싱크대 상부장" || item.name === "싱크대 하부장") {
                titleText = `⚙️ ${item.label} 길이 선택:`;
                const ranges = ["1~2m", "3~4m", "5~6m", "7~8m", "9~10m", "11~12m"];
                ranges.forEach(r => optionList.push({ value: `길이 ${r}`, text: `길이 ${r}` }));
            } else if (item.name === "신발장" || item.name === "붙박이장" || item.name === "수납장" || item.name === "냉장고장") {
                titleText = `⚙️ ${item.label} 길이 선택:`;
                const ranges = ["1~2m", "3~4m", "5~6m"];
                ranges.forEach(r => optionList.push({ value: `길이 ${r}`, text: `길이 ${r}` }));
            } else if (item.name === "신발장틀" || item.name === "냉장고장틀") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 2; i++) optionList.push({ value: `문틀 ${i}개`, text: `문틀 ${i}개` });
            } else if (item.name === "신발장문짝") {
                titleText = `⚙️ 신발장 문짝만 수량 선택:`;
                for (let i = 1; i <= 6; i++) optionList.push({ value: `문짝 ${i}개`, text: `문짝 ${i}개` });
            } else if (item.name === "붙박이장틀" || item.name === "수납장틀") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 4; i++) optionList.push({ value: `문틀 ${i}개`, text: `문틀 ${i}개` });
            } else if (item.name === "붙박이장문짝" || item.name === "수납장문짝") {
                titleText = `⚙️ ${item.label} 수량 선택:`;
                for (let i = 1; i <= 10; i++) optionList.push({ value: `문짝 ${i}개`, text: `문짝 ${i}개` });
            } else if (item.name === "냉장고장문짝") {
                titleText = `⚙️ 냉장고장 문짝만 수량 선택:`;
                for (let i = 1; i <= 8; i++) optionList.push({ value: `문짝 ${i}개`, text: `문짝 ${i}개` });
            } else if (item.name === "가벽" || item.name === "알판" || item.name === "등박스" || item.name === "웨인스코팅" || item.name === "중간알판") {
                titleText = `⚙️ ${item.label} 길이 선택:`;
                const ranges = ["1~2m", "3~4m", "5~6m", "7~8m", "9~10m"];
                ranges.forEach(r => optionList.push({ value: `길이 ${r}`, text: `길이 ${r}` }));
            }
            titleSpan.innerText = titleText;
            selectForm.appendChild(titleSpan);
            const closeBtn = document.createElement('button');
            closeBtn.className = 'dropdown-close-btn';
            closeBtn.innerHTML = '✕';
            closeBtn.style.cssText = "position: absolute; right: 12px; top: 10px; background: none; border: none; font-size: 1.15em; font-weight: bold; cursor: pointer; color: #a0aec0; padding: 4px; line-height: 1; transition: color 0.2s; font-family: sans-serif;";
            closeBtn.onmouseover = () => { closeBtn.style.color = '#e53e3e'; };
            closeBtn.onmouseout = () => { closeBtn.style.color = '#a0aec0'; };
            bindClickEffect(closeBtn, (e) => {
                e.stopPropagation();
                selectForm.remove();
            });
            selectForm.appendChild(closeBtn);
            const optionsListDiv = document.createElement('div');
            optionsListDiv.className = 'custom-dropdown-options';
            optionsListDiv.style.cssText = "display: block; position: static; box-shadow: none; border: 1px solid #cbd5e1; border-radius: 8px; max-height: 250px; overflow-y: auto; background: white; margin-top: 4px; box-sizing: border-box;";
            optionList.forEach(opt => {
                const optDiv = document.createElement('div');
                optDiv.className = 'custom-dropdown-option';
                optDiv.innerText = opt.text;
                optDiv.onclick = (e) => {
                    e.stopPropagation();
                    addCartItem(item.name, currentLabel, opt.value, 1, cartIndex);
                    selectForm.remove();
                };
                optionsListDiv.appendChild(optDiv);
            });
            selectForm.appendChild(optionsListDiv);
            rowWrapper.appendChild(selectForm);
        }

        // 공통 UI 렌더링 헬퍼 함수
        function renderModalBody(bodyContainer, parentContainer) {
            bodyContainer.innerHTML = ''; 

            const mainTabsDiv = document.createElement('div');
            mainTabsDiv.style.cssText = "display: flex; margin-bottom: 15px; background: #f0f2f5; border-radius: 8px; padding: 4px;";
            const mainTabsConfig = [
                { label: "🏠 평형별", index: 0 },
                { label: "🛒 품목별", index: 1 },
                { label: "📸 사진견적", index: 2 }
            ];
            mainTabsConfig.forEach(t => {
                const tab = document.createElement('div');
                tab.innerText = t.label;
                tab.style.cssText = `flex: 1; padding: 10px; font-weight: bold; font-size: 0.9em; border-radius: 6px; cursor: pointer; transition: 0.2s; text-align: center; ${mainTab === t.index ? 'background: white; color: #B2612F; box-shadow: 0 2px 4px rgba(0,0,0,0.05);' : 'color: #888;'}`;
                tab.onclick = () => {
                    tab.classList.add('click-effect');
                    setTimeout(() => {
                        mainTab = t.index;
                        renderQuickQuoteModal();
                    }, 100);
                };
                mainTabsDiv.appendChild(tab);
            });
            mainTabsDiv.className = 'main-tabs-container';
            bodyContainer.appendChild(mainTabsDiv);

            if (mainTab === 0) {
                const table1 = document.createElement('table');
                table1.className = 'excel-table';
                const tr1 = document.createElement('tr');
                const tdLabel1 = document.createElement('td');
                tdLabel1.className = 'excel-label orange';
                tdLabel1.innerHTML = '아파트/빌라<br>전체견적';
                const tdValue1 = document.createElement('td');
                tdValue1.className = 'excel-value-container';
                APARTMENT_SIZES.forEach(size => {
                    const row = document.createElement('div');
                    row.className = 'excel-item-row';
                    row.innerText = `${size.replace(" 아파트", "")} 전체견적`;
                    bindClickEffect(row, () => {
                        userInput.value = `${size} 전체 견적 내주세요.`;
                        const modal = document.querySelector('.quick-quote-modal');
                        if (modal) modal.remove();
                        const inline = document.querySelector('.quick-quote-inline-container');
                        if (inline) inline.remove();
                        sendRequest();
                    });
                    tdValue1.appendChild(row);
                });
                tr1.appendChild(tdLabel1);
                tr1.appendChild(tdValue1);
                table1.appendChild(tr1);
                bodyContainer.appendChild(table1);
                const sizeRanges = [
                    { label: "20평형 세부품목", sizeText: "20평", key: "20", colorClass: "blue" },
                    { label: "30평형 세부품목", sizeText: "30평", key: "30", colorClass: "teal" },
                    { label: "40평형 세부품목", sizeText: "40평", key: "40", colorClass: "purple" },
                    { label: "50평형 세부품목", sizeText: "50평", key: "50", colorClass: "indigo" }
                ];
                sizeRanges.forEach(range => {
                    const table = document.createElement('table');
                    table.className = 'excel-table';
                    const tr = document.createElement('tr');
                    const tdLabel = document.createElement('td');
                    tdLabel.className = `excel-label ${range.colorClass}`;
                    tdLabel.innerHTML = range.label.replace(" 세부품목", "<br>세부품목");
                    const tdValue = document.createElement('td');
                    tdValue.className = 'excel-value-container';
                    const filteredItems = SIZE_ITEMS.filter(item => item.label.startsWith(range.sizeText));
                    filteredItems.forEach(item => {
                        const row = document.createElement('div');
                        row.className = 'excel-item-row';
                        const matchItems = b2bCart.filter(c => c.name === item.name);
                        const count = matchItems.reduce((acc, cur) => acc + cur.count, 0);
                        if (count > 0) {
                            row.classList.add('active');
                            row.innerHTML = `<span>${item.label}</span><div class="excel-qty-control"><span class="excel-check-badge">✓</span><button class="qty-btn remove">&times;</button></div>`;
                            const removeBtn = row.querySelector('.qty-btn.remove');
                            bindClickEffect(removeBtn, (e) => { e.stopPropagation(); clearCartItemsByName(item.name); });
                        } else {
                            row.innerText = item.label;
                            bindClickEffect(row, () => { addCartItem(item.name, item.label, "", 1); });
                        }
                        tdValue.appendChild(row);
                    });
                    tr.appendChild(tdLabel);
                    tr.appendChild(tdValue);
                    table.appendChild(tr);
                    bodyContainer.appendChild(table);
                });
            } else if (mainTab === 1) {
                const subTabsDiv = document.createElement('div');
                subTabsDiv.style.cssText = "display: flex; justify-content: space-around; margin-bottom: 12px; border-bottom: 2px solid #eee;";
                ITEM_CATEGORIES.forEach((cat, index) => {
                    const subTab = document.createElement('div');
                    subTab.innerText = cat.name;
                    subTab.style.cssText = `padding: 8px; font-weight: bold; font-size: 0.9em; cursor: pointer; border-bottom: 3px solid ${index === currentB2BTab ? '#B2612F' : 'transparent'}; color: ${index === currentB2BTab ? '#B2612F' : '#888'}; flex: 1; transition: all 0.2s; text-align: center;`;
                    subTab.onclick = () => { subTab.classList.add('click-effect'); setTimeout(() => { currentB2BTab = index; renderQuickQuoteModal(); }, 100); };
                    subTabsDiv.appendChild(subTab);
                });
                bodyContainer.appendChild(subTabsDiv);
                const activeCat = ITEM_CATEGORIES[currentB2BTab];
                activeCat.groups.forEach(group => {
                    const table = document.createElement('table');
                    table.className = 'excel-table';
                    const tr = document.createElement('tr');
                    let colorClass = group.accent === "accent-teal" ? "teal" : (group.accent === "accent-purple" ? "purple" : (group.accent === "accent-indigo" ? "indigo" : "blue"));
                    const tdLabel = document.createElement('td');
                    tdLabel.className = `excel-label ${colorClass}`;
                    tdLabel.innerHTML = group.title.replace(" ", "<br>");
                    const tdValue = document.createElement('td');
                    tdValue.className = 'excel-value-container';
                    let lastSubHeader = "";
                    group.items.forEach(item => {
                        // [New] 노출여부 필터링: 가맹점 정보에 active_items가 "설정되어" 있으면 허용된 품목만 노출합니다.
                        // 주의: active_items가 빈 배열([])인 경우는 "전체 품목 노출 해제"가 아니라
                        // "아직 설정 안 함(기본값)"으로 간주하여 필터링하지 않습니다. (전체 메뉴 소실 방지)
                        if (currentPartner && currentPartner.active_items && Array.isArray(currentPartner.active_items) && currentPartner.active_items.length > 0) {
                            const isAllowed = currentPartner.active_items.some(allowedName => {
                                return item.name === allowedName || item.label.includes(allowedName) || item.name.includes(allowedName) || allowedName.includes(item.name);
                            });
                            if (!isAllowed) return; // 노출 여부가 해제된 품목은 화면에서 숨김
                        }

                        if (item.sub && item.sub !== lastSubHeader) {
                            if (lastSubHeader !== "") { const divider = document.createElement('div'); divider.style.cssText = "border-top: 1px solid #edf2f7; margin: 8px 16px; clear: both;"; tdValue.appendChild(divider); }
                            const subHeaderDiv = document.createElement('div');
                            subHeaderDiv.style.cssText = "font-size: 0.82em; font-weight: bold; color: #B2612F; margin: 10px 16px 4px; display: flex; align-items: center; gap: 6px; clear: both; text-align: left;";
                            subHeaderDiv.innerHTML = `<span style="display:inline-block; width:5px; height:5px; background:#B2612F; border-radius:50%;"></span> ${item.sub}`;
                            tdValue.appendChild(subHeaderDiv);
                            lastSubHeader = item.sub;
                        }
                        const isMultiAllow = (item.name === "신발장" || item.name === "붙박이장" || item.name === "수납장");
                        const limit = (item.name === "신발장") ? 2 : (isMultiAllow ? 5 : 1);
                        for (let slotIndex = 1; slotIndex <= limit; slotIndex++) {
                            if (slotIndex > 1) { const prevSlotExists = b2bCart.some(c => c.name === item.name && c.cartIndex === (slotIndex - 1)); if (!prevSlotExists) break; }
                            const rowWrapper = document.createElement('div');
                            rowWrapper.style.cssText = "position: relative; width: 100%; margin-bottom: 4px;";
                            const row = document.createElement('div');
                            row.className = 'excel-item-row';
                            const currentLabel = (slotIndex === 1) ? item.label : `${item.label}(${slotIndex})`;
                            const slotItem = b2bCart.find(c => c.name === item.name && c.cartIndex === slotIndex);
                            if (slotItem) {
                                row.classList.add('active');
                                row.innerHTML = `<span class="qty-item-name-btn" style="cursor: pointer; flex: 1; text-align: left; display: flex; flex-direction: column; justify-content: center; padding: 2px 0;"><span style="display: block; line-height: 1.3;">${currentLabel}</span>${slotItem.option ? `<span style="font-size: 0.82em; color: #B2612F; display: block; font-weight: normal; margin-top: 2px; line-height: 1.2;">↳ 선택: ${slotItem.option}</span>` : ""}</span><div class="excel-qty-control" style="display: flex; align-items: center; align-self: center;"><span class="excel-check-badge">✓</span><button class="qty-btn remove">&times;</button></div>`;
                                bindClickEffect(row.querySelector('.qty-item-name-btn'), (e) => { e.stopPropagation(); if (item.type.includes('-dropdown')) openDropdownForm(item, rowWrapper, slotIndex, currentLabel); else addCartItem(item.name, currentLabel, "", 1, slotIndex); });
                                bindClickEffect(row.querySelector('.qty-btn.remove'), (e) => { e.stopPropagation(); clearCartItemBySlot(item.name, slotIndex); });
                            } else {
                                row.innerText = currentLabel;
                                bindClickEffect(row, () => { if (item.type.includes('-dropdown')) openDropdownForm(item, rowWrapper, slotIndex, currentLabel); else addCartItem(item.name, currentLabel, "", 1, slotIndex); });
                            }
                            rowWrapper.appendChild(row);
                            tdValue.appendChild(rowWrapper);
                        }
                    });
                    tr.appendChild(tdLabel);
                    tr.appendChild(tdValue);
                    table.appendChild(tr);
                    bodyContainer.appendChild(table);
                });
            } else if (mainTab === 2) {
                const photoCard = document.createElement('div');
                photoCard.style.cssText = "padding: 25px 20px; border-radius: 12px; border: 2px dashed #cbd5e1; background: #f8fafc; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 15px; margin-top: 10px;";
                photoCard.innerHTML = `<div style="font-weight: bold; font-size: 1.15em; color: #1a202c;">📸 사진 찍어서 빠른 견적 받기</div><div style="font-size: 0.88em; color: #64748b; white-space: pre-line; line-height: 1.5; margin-bottom: 5px;">시공할 현장 사진을 촬영하여 올려주시면<br>AI가 사진을 실시간 분석해 1분안에 견적을 계산해 드립니다.</div>`;
                const uploadBtn = document.createElement('button');
                uploadBtn.style.cssText = "display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; max-width: 260px; padding: 12px 24px; background: #B2612F; color: white; border: none; border-radius: 30px; font-weight: bold; font-size: 1.0em; cursor: pointer; box-shadow: 0 4px 6px rgba(178, 97, 47, 0.2);";
                uploadBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>보관된 사진 선택`;
                bindClickEffect(uploadBtn, () => { document.getElementById('imageInput').click(); });
                const cameraBtn = document.createElement('button');
                cameraBtn.style.cssText = "display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; max-width: 260px; padding: 12px 24px; background: #2ecc71; color: white; border: none; border-radius: 30px; font-weight: bold; font-size: 1.0em; cursor: pointer; box-shadow: 0 4px 6px rgba(46, 204, 113, 0.2);";
                cameraBtn.innerHTML = `
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                        <circle cx="12" cy="13" r="4"></circle>
                    </svg>
                    실시간 촬영하기
                `;
                bindClickEffect(cameraBtn, () => {
                    document.getElementById('cameraInput').click();
                });
                photoCard.appendChild(uploadBtn);
                photoCard.appendChild(cameraBtn);
                bodyContainer.appendChild(photoCard);
            } else if (mainTab === 3) {
                renderFlatplanTab(bodyContainer);
            }

            // 3. 실시간 장바구니 리스트 영역 렌더링 (평형별, 품목별 탭에서만 장바구니 노출)
            if (mainTab !== 2 && mainTab !== 3 && b2bCart.length > 0) {
                const cartListContainer = document.createElement('div');
                cartListContainer.className = "floating-cart-list";
                cartListContainer.style.cssText = "margin-top: 20px; border-top: 2px dashed #e2e8f0; padding-top: 15px; text-align: left; transition: all 0.2s; border-radius: 12px; padding: 12px; background: #f8fafc; border: 1px solid #edf2f7;";

                const cartHeader = document.createElement('div');
                cartHeader.style.cssText = "display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 0.88em; font-weight: bold; color: #B2612F;";
                cartHeader.innerHTML = `<span>🛒 담긴 견적 품목 목록</span> <span>총 ${b2bCart.length}종류</span>`;
                cartListContainer.appendChild(cartHeader);

                const listWrapper = document.createElement('div');
                listWrapper.style.cssText = "display: flex; flex-direction: column; gap: 8px; max-height: 150px; overflow-y: auto; margin-bottom: 15px; padding-right: 5px;";

                b2bCart.forEach(item => {
                    const row = document.createElement('div');
                    row.style.cssText = "display: flex; justify-content: space-between; align-items: center; background: white; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 8px; font-size: 0.9em; box-shadow: 0 1px 2px rgba(0,0,0,0.02);";

                    const optText = item.option ? ` (${item.option})` : "";

                    const infoSpan = document.createElement('span');
                    infoSpan.style.cssText = "font-weight: 500; color: #334155; display: inline-flex; align-items: center;";
                    infoSpan.innerHTML = `<span style="color:#B2612F; font-weight:bold; margin-right:5px;">•</span> ${item.label}${optText}`;

                    const deleteBtn = document.createElement('button');
                    deleteBtn.innerHTML = "×";
                    deleteBtn.style.cssText = "background: #f1f5f9; color: #64748b; border: none; border-radius: 50%; width: 22px; height: 22px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 14px; transition: all 0.2s;";
                    deleteBtn.onmouseover = () => { deleteBtn.style.background = '#fee2e2'; deleteBtn.style.color = '#ef4444'; };
                    deleteBtn.onmouseout = () => { deleteBtn.style.background = '#f1f5f9'; deleteBtn.style.color = '#64748b'; };

                    bindClickEffect(deleteBtn, () => {
                        removeCartItem(item.id);
                    });

                    row.appendChild(infoSpan);
                    row.appendChild(deleteBtn);
                    listWrapper.appendChild(row);
                });
                cartListContainer.appendChild(listWrapper);

                // 4. 하단 액션 버튼부 수평 배치 (🔄 전체 초기화 vs 🛒 견적내기)
                const actionDiv = document.createElement('div');
                actionDiv.style.cssText = "display: flex; gap: 10px; width: 100%; box-sizing: border-box;";

                const resetBtn = document.createElement('button');
                resetBtn.innerHTML = "🔄 전체 초기화";
                resetBtn.style.cssText = "flex: 1; padding: 14px; background: #e2e8f0; color: #475569; border: none; border-radius: 8px; font-weight: bold; font-size: 0.98em; cursor: pointer; transition: 0.2s;";
                resetBtn.onmouseover = () => { resetBtn.style.background = '#cbd5e1'; };
                resetBtn.onmouseout = () => { resetBtn.style.background = '#e2e8f0'; };

                bindClickEffect(resetBtn, () => {
                    b2bCart = [];
                    renderQuickQuoteModal();
                });

                const submitBtn = document.createElement('button');
                submitBtn.innerHTML = `🛒 ${b2bCart.length}개 견적내기`;
                submitBtn.style.cssText = "flex: 1.6; padding: 14px; background: linear-gradient(135deg, #B2612F, #8F4B22); color: white; border: none; border-radius: 8px; font-weight: bold; font-size: 0.98em; cursor: pointer; box-shadow: 0 4px 10px rgba(178, 97, 47, 0.3);";

                bindClickEffect(submitBtn, () => {
                    const requestTexts = [];

                    b2bCart.forEach(item => {
                        let text = "";
                        if (item.option) {
                            // 범위형 옵션 최댓값(뒷숫자) 추출 대상 품목 정의
                            const rangeItems = ["싱크대", "신발장", "붙박이장", "수납장", "냉장고장", "가벽", "알판", "등박스", "웨인스코팅", "중간알판", "룸박스"];
                            const isRangeItem = rangeItems.some(k => item.name.includes(k) || k.includes(item.name));

                            if (isRangeItem && item.option.includes("~")) {
                                // 예: "길이 3~4m" -> split('~')[1] -> "4m" 추출
                                let mVal = item.option.split("~")[1] || item.option;
                                mVal = mVal.trim();
                                // 혹시 "m" 단위가 누락된 경우 붙여서 보냄
                                if (!mVal.toLowerCase().includes("m") && !mVal.includes("미터")) {
                                    mVal += "m";
                                }
                                text = `${item.name} ${mVal}`;
                            } else {
                                text = /^반창/.test(item.option) ? 반창글(item.name, item.option) : `${item.name} ${item.option}`;
                            }
                        } else {
                            text = item.label;
                        }
                        if (text) requestTexts.push(text);
                    });

                    const finalRequest = requestTexts.join(", ");
                    userInput.value = finalRequest;

                    b2bCart = [];
                    const existingModal = document.querySelector('.quick-quote-modal');
                    if (existingModal) existingModal.remove();
                    const inlineContainer = document.querySelector('.quick-quote-inline-container');
                    if (inlineContainer) inlineContainer.remove();
                    sendRequest();
                });

                actionDiv.appendChild(resetBtn);
                actionDiv.appendChild(submitBtn);
                cartListContainer.appendChild(actionDiv);
                bodyContainer.appendChild(cartListContainer);
            }

            // 장바구니 플로팅 배지/버튼 생성 및 제어 (B2B 품목별/평형별 탭 전용)
            const isInline = !parentContainer.classList.contains('quick-quote-modal') && !parentContainer.classList.contains('quick-quote-modal-content');
            
            // inline 모드에서는 body에 직접 붙여서 뷰포트에 띄우고, 모달 모드에서는 모달 콘텐츠 내부에 붙입니다.
            const badgeContainer = isInline ? document.body : parentContainer.querySelector('.quick-quote-modal-content');
            
            if (badgeContainer) {
                const existingBadge = document.querySelector('.floating-cart-badge');
                if (existingBadge) existingBadge.remove();

                if (mainTab !== 2 && mainTab !== 3 && b2bCart.length > 0) {
                    const badge = document.createElement('div');
                    badge.className = 'floating-cart-badge';
                    badge.innerHTML = `🛒 장바구니 ${b2bCart.length}개`;
                    
                    if (isInline) {
                        badge.style.cssText = `
                            position: fixed;
                            right: 20px;
                            bottom: 85px;
                            background: #ff4757;
                            color: white;
                            padding: 12px 20px;
                            border-radius: 30px;
                            font-weight: bold;
                            font-size: 0.95em;
                            box-shadow: 0 4px 16px rgba(255, 71, 87, 0.5);
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            z-index: 99999;
                            transition: opacity 0.25s ease, transform 0.2s ease, background-color 0.2s ease;
                            border: 2px solid white;
                        `;
                    } else {
                        badge.style.cssText = `
                            position: absolute;
                            right: 20px;
                            bottom: 20px;
                            background: #ff4757;
                            color: white;
                            padding: 10px 16px;
                            border-radius: 30px;
                            font-weight: bold;
                            font-size: 0.9em;
                            box-shadow: 0 4px 12px rgba(255, 71, 87, 0.4);
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            z-index: 10000;
                            transition: opacity 0.25s ease, transform 0.2s ease, background-color 0.2s ease;
                            border: 2px solid white;
                        `;
                    }
                    
                    badge.onmouseover = () => {
                        badge.style.background = '#ff6b81';
                        badge.style.transform = 'scale(1.05)';
                    };
                    badge.onmouseout = () => {
                        badge.style.background = '#ff4757';
                        badge.style.transform = 'scale(1)';
                    };
                    
                    bindClickEffect(badge, () => {
                        if (isInline) {
                            const cartEl = parentContainer.querySelector('.floating-cart-list') || parentContainer;
                            if (cartEl) {
                                cartEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
                            }
                        } else {
                            const modalBody = parentContainer.querySelector('#modalBody');
                            if (modalBody) {
                                modalBody.scrollTo({ top: modalBody.scrollHeight, behavior: 'smooth' });
                            }
                        }
                    });
                    
                    badgeContainer.appendChild(badge);

                    // 스크롤 포지션 즉시 수동 체크 (모달 모드만 해당)
                    if (!isInline) {
                        const modalBody = parentContainer.querySelector('#modalBody');
                        if (modalBody && modalBody.onscroll) {
                            modalBody.onscroll();
                        }
                    }
                }
            }
        }

        // 퀵 메뉴(장바구니) 표시 함수 — 항상 좌측 슬라이드 드로어로 통일 (인라인 모드 없음)
        function renderQuickQuoteModal() {
            const inlineContainer = document.querySelector('.quick-quote-inline-container');
            if (inlineContainer) inlineContainer.remove();

            let modal = document.querySelector('.quick-quote-modal');
            let isFirstRender = false;

            if (!modal) {
                modal = document.createElement('div');
                modal.className = 'quick-quote-modal';
                modal.innerHTML = `
                    <div class="quick-quote-modal-content">
                        <!-- 모달 헤더 -->
                        <div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; padding:15px 20px; border-bottom:1px solid #edf2f7; background:#ffffff;">
                            <span style="font-weight:bold; font-size:1.15em; color:#1a202c; display:flex; align-items:center; gap:6px;">
                                🛠️ 1분 간편견적 선택
                            </span>
                            <button class="modal-close-btn" style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85em; font-weight:700; cursor:pointer; color:#4a5568; padding:7px 12px; line-height:1; transition:background 0.2s;">창닫기</button>
                        </div>
                        <!-- 모달 스크롤 바디 -->
                        <div class="quick-quote-modal-body" id="modalBody"></div>
                    </div>
                `;
                document.body.appendChild(modal);
                isFirstRender = true;

                // 슬라이드 인 애니메이션 트리거 (초기 스타일이 먼저 적용된 뒤 open 클래스 부여 — 탭이 백그라운드에 있어도 안정적으로 동작하도록 rAF 대신 setTimeout 사용)
                setTimeout(() => {
                    modal.classList.add('open');
                }, 10);

                // 슬라이드 아웃 후 DOM에서 제거하고 탭을 복원하는 닫기 헬퍼
                const closeDrawer = () => {
                    modal.classList.remove('open');
                    setTimeout(() => {
                        modal.remove();
                        addOpenQuickQuoteButton();
                    }, 280);
                };

                // 닫기 버튼 이벤트 연결
                const closeBtn = modal.querySelector('.modal-close-btn');
                closeBtn.onmouseover = () => { closeBtn.style.color = '#e53e3e'; };
                closeBtn.onmouseout = () => { closeBtn.style.color = '#a0aec0'; };
                bindClickEffect(closeBtn, () => {
                    closeDrawer();
                });

                modal.onclick = (e) => {
                    if (e.target === modal) {
                        closeDrawer();
                    }
                };

                const modalBody = modal.querySelector('#modalBody');
                if (modalBody) {
                    modalBody.onscroll = () => {
                        const badge = modal.querySelector('.floating-cart-badge');
                        if (badge) {
                            const threshold = 80;
                            if (modalBody.scrollHeight - modalBody.scrollTop - modalBody.clientHeight < threshold) {
                                badge.style.opacity = '0';
                                badge.style.pointerEvents = 'none';
                            } else {
                                badge.style.opacity = '1';
                                badge.style.pointerEvents = 'auto';
                            }
                        }
                    };
                }
            }

            const bodyContainer = modal.querySelector('#modalBody');
            renderModalBody(bodyContainer, modal);

            // 최초 렌더링 시 모달 바디 스크롤 영역을 맨 위로 초기화
            if (isFirstRender && bodyContainer) {
                bodyContainer.scrollTop = 0;
            }
        }

        // 페이지 로드 시 기존 기록 복원
        loadChatHistory();

        // 첫 접속 시 환영 인사 및 간편메뉴 자동 표시 (가맹점 정보 획득 완료 후 실행)
        function renderWelcomeIfNeeded() {
            if (chatHistory.length === 0) {
                document.querySelector('.chat-wrapper')?.classList.add('welcome-centered');
                if (document.querySelector('.welcome-card-bubble')) return;

                const partnerData = currentPartner || {};
                const partnerName = partnerData.partner_name || '1분견적';
                // [수정] 담당자 이름을 안 넣고 가입한 가맹점은 개발자 개인 이름(김정헌)이 그대로
                // 뜨던 버그 - 이제 담당자 이름이 없으면 상호명으로 대신 표시함(예: "유니아 담당자").
                const ceo = partnerData.ceo_name || partnerData.partner_name || '1분견적';
                const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
                const phone = partnerData.phone || '010-6657-1222';

                const blog = partnerData.blog_url || '';
                const insta = partnerData.insta_url || '';
                const kakao = partnerData.kakao_url || '';

                const socialHtml = (blog || insta || kakao) ? `
                    <div class="welcome-partner-socials" style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 0px;">
                        ${blog ? `<a href="${blog}" target="_blank" style="display:inline-block; padding:2px 6px; background:#03C75A; color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">블</a>` : ''}
                        ${insta ? `<a href="${insta}" target="_blank" style="display:inline-block; padding:2px 6px; background:linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">인</a>` : ''}
                        ${kakao ? `<a href="${kakao}" target="_blank" style="display:inline-block; padding:2px 6px; background:#FEE500; color:#3c1e1e; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">카</a>` : ''}
                    </div>
                ` : '';

                const welcomeMsg = `
<div class="intro-card hero-intro" style="position: relative; width: 100%; height: 100%; font-family: sans-serif; box-sizing: border-box;">
    <img src="hero_bg_plants.jpg" alt="" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: blur(4px); opacity: 0.4; z-index: 0;">
    <div style="position: absolute; inset: 0; background: linear-gradient(180deg, rgba(251,248,242,0.55) 0%, rgba(251,248,242,0.15) 30%, rgba(251,248,242,0.55) 100%); z-index: 1;"></div>

    <img src="ai_consultant.png" alt="AI 견적비서가 안내하는 모습" style="position: absolute; right: -4px; bottom: 0; height: 58%; width: auto; display: block; z-index: 2;">

    <div style="position: absolute; left: 92px; top: min(150px, 20%); max-width: 210px; z-index: 3;">
        <div style="position: relative; background: #FFFFFF; border-radius: 18px; padding: 16px 20px; box-shadow: 0 12px 28px rgba(101,74,42,0.18);">
            <svg width="32" height="28" viewBox="0 0 32 28" style="position: absolute; bottom: -15px; right: 14px; display: block;"><path d="M0 0 L21 0 Q 31 10 27 25 Q 11 17 0 0 Z" fill="#FFFFFF"/></svg>
            <h2 class="hero-welcome-title" style="margin: 0; font-size: 16.5px; font-weight: 800; color: #241E17; letter-spacing: -0.3px; line-height: 1.5; text-align: left;">안녕하세요! ${partnerName}의<br><span style="color: #B2612F;">24시간 이용가능한</span><br>필름 견적서비스입니다.</h2>
        </div>
    </div>

    <div style="position: absolute; left: 20px; right: 20px; bottom: 16px; z-index: 3;">
        <div style="position: relative; background: #FFFFFF; border-radius: 14px; padding: 12px 14px; box-shadow: 0 10px 26px rgba(101,74,42,0.18); font-size: 14.5px; color: #241E17; line-height: 1.5; text-align: left; display: flex; align-items: flex-start; gap: 8px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#8B7BC7" style="flex-shrink: 0; margin-top: 2px;"><path d="M12 2C6.48 2 2 5.94 2 10.8c0 2.76 1.44 5.22 3.7 6.84-.13.98-.5 2.32-1.5 3.64a.5.5 0 0 0 .53.79c1.9-.5 3.65-1.4 4.87-2.16.76.15 1.55.23 2.4.23 5.52 0 10-3.94 10-8.8S17.52 2 12 2z"/></svg>
            <span>채팅창에 <strong>"방문2개, 샤시2개"</strong> 입력하시거나,<br>왼쪽의 <strong>간편견적</strong>을 이용해보세요.</span>
        </div>
    </div>

    <div style="display: none;">
    <div style="display: flex; justify-content: center; gap: 15px; margin-bottom: 20px;">
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 75px; height: 75px; border-radius: 50%; background: #F6E9D7; border: 2.5px solid #B2612F; box-shadow: 0 4px 6px rgba(178, 97, 47, 0.15); box-sizing: border-box;">
            <span style="font-size: 1.5em; line-height: 1; margin-bottom: 3px;">🏠</span>
            <span style="font-size: 0.75em; color: #7A4E23; font-weight: 800; letter-spacing: -0.5px;">평형별</span>
        </div>
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 75px; height: 75px; border-radius: 50%; background: #F6E9D7; border: 2.5px solid #B2612F; box-shadow: 0 4px 6px rgba(178, 97, 47, 0.15); box-sizing: border-box;">
            <span style="font-size: 1.5em; line-height: 1; margin-bottom: 3px;">🛒</span>
            <span style="font-size: 0.75em; color: #7A4E23; font-weight: 800; letter-spacing: -0.5px;">품목별</span>
        </div>
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 75px; height: 75px; border-radius: 50%; background: #F6E9D7; border: 2.5px solid #B2612F; box-shadow: 0 4px 6px rgba(178, 97, 47, 0.15); box-sizing: border-box;">
            <span style="font-size: 1.5em; line-height: 1; margin-bottom: 3px;">📸</span>
            <span style="font-size: 0.75em; color: #7A4E23; font-weight: 800; letter-spacing: -0.5px;">사진견적</span>
        </div>
    </div>

    <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; height: 135px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 15px; box-sizing: border-box; margin-bottom: 20px;">
        <div style="position: relative; width: 65px; height: 110px; border: 2.5px solid #2d3748; border-radius: 10px; background: #fff; box-shadow: 0 4px 8px rgba(0,0,0,0.06); overflow: hidden; flex-shrink: 0; box-sizing: border-box;">
            <div style="position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: 26px; height: 4px; background: #2d3748; border-bottom-left-radius: 2.5px; border-bottom-right-radius: 2.5px; z-index: 10;"></div>
            <img src="https://images.unsplash.com/photo-1556740749-887f6717d7e4?w=400&q=80&auto=format&fit=crop" style="width: 100%; height: 100%; object-fit: cover;" alt="견적상담">
            <div style="position: absolute; inset: 5px; border: 1px dashed rgba(255,255,255,0.7); border-radius: 2.5px; pointer-events: none;"></div>
        </div>

        <div style="display: flex; flex-direction: column; justify-content: center; gap: 15px; flex: 1; height: 100%; margin: 0 8px; position: relative;">
            <div style="display: flex; align-items: center; justify-content: center; width: 100%;">
                <div style="flex: 1; border-top: 1.5px dashed #cbd5e1; height: 0;"></div>
                <div style="background: #eef2f7; border: 1.5px solid #cbd5e0; border-radius: 20px; padding: 3px 8px; font-size: 0.7em; font-weight: bold; color: #4a5568; white-space: nowrap; margin: 0 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                    🕒 1min
                </div>
                <div style="flex: 1; border-top: 1.5px dashed #cbd5e1; height: 0;"></div>
            </div>
            <div style="display: flex; align-items: center; justify-content: center; width: 100%;">
                <div style="flex: 1; border-top: 1.5px dashed #cbd5e1; height: 0;"></div>
                <div style="background: #eef2f7; border: 1.5px solid #cbd5e0; border-radius: 20px; padding: 3px 8px; font-size: 0.7em; font-weight: bold; color: #4a5568; white-space: nowrap; margin: 0 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                    🕒 1min
                </div>
                <div style="flex: 1; border-top: 1.5px dashed #cbd5e1; height: 0;"></div>
            </div>
        </div>

        <div style="position: relative; width: 48px; height: 68px; background: #fff; border: 2px solid #cbd5e0; border-radius: 6px; box-shadow: 0 4px 8px rgba(0,0,0,0.04); padding: 5px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; flex-shrink: 0;">
            <div style="width: 100%; height: 4px; background: #B2612F; border-radius: 1px;"></div>
            <div style="display: flex; flex-direction: column; gap: 3px; margin-top: 4px; flex: 1;">
                <div style="width: 85%; height: 2px; background: #edf2f7; border-radius: 1px;"></div>
                <div style="width: 60%; height: 2px; background: #edf2f7; border-radius: 1px;"></div>
                <div style="width: 90%; height: 2px; background: #edf2f7; border-radius: 1px;"></div>
            </div>
            <div style="display: flex; justify-content: flex-end; align-items: center; line-height: 1;">
                <span style="font-size: 0.7em; color: #B2612F; font-weight: bold;">✔</span>
            </div>
        </div>
    </div>
    </div>

    <div style="display: none; margin-top: 15px; padding-top: 15px; border-top: 2px dashed #eee; text-align: center; width: 100%; box-sizing: border-box;">
        <div style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; width: 100%;">
            <span class="welcome-partner-name" style="font-weight: bold; font-size: 1.0em; color: #333; margin-right: 5px;">문의 : ${ceo} ${pos}</span>
            <div class="welcome-partner-socials-container" style="display: inline-block;">${socialHtml}</div>
        </div>
        <a href="tel:${phone}" class="welcome-partner-phone" style="display: block; width: 100%; box-sizing: border-box; background: white; border: 2px solid #B2612F; color: #B2612F; text-decoration: none; font-weight: 800; font-size: 1.3em; padding: 12px; border-radius: 12px; margin-bottom: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); outline: none;">
            📞 <span class="phone-text">${phone}</span>
        </a>
    </div>
</div>
`;
                const welcomeBubble = addBubble(welcomeMsg, 'bot', false, false);
                welcomeBubble.classList.add('welcome-card-bubble', 'hero-style');

                setTimeout(() => {
                    addOpenQuickQuoteButton();
                }, 300);
            } else {
                setTimeout(() => {
                    addOpenQuickQuoteButton();
                }, 500);
            }
        }

        // [New] 백그라운드 API 응답 결과를 웰컴 카드의 명함 영역에 동적으로 덮어쓰는 헬퍼 함수
        function updateWelcomeCardWithPartner(partnerData) {
            const welcomeCard = document.querySelector('.welcome-card-bubble');
            if (!welcomeCard) return;

            // [수정] 담당자 이름을 안 넣고 가입한 가맹점은 개발자 개인 이름(김정헌)이 그대로
            // 뜨던 버그 - 이제 담당자 이름이 없으면 상호명으로 대신 표시함(예: "유니아 담당자").
            const ceo = partnerData.ceo_name || partnerData.partner_name || '1분견적';
            const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
            const phone = partnerData.phone || '010-6657-1222';

            const blog = partnerData.blog_url || '';
            const insta = partnerData.insta_url || '';
            const kakao = partnerData.kakao_url || '';

            // 0. AI 견적비서 헤드라인의 가맹점명 업데이트 (renderWelcomeIfNeeded가 데이터 도착 전에
            //    먼저 그려지는 경우, currentPartner 로딩 완료 시점에 실제 업체명으로 다시 채워준다)
            const titleEl = welcomeCard.querySelector('.hero-welcome-title');
            if (titleEl) {
                const partnerName = partnerData.partner_name || '1분견적';
                titleEl.innerHTML = `안녕하세요! ${partnerName}의<br><span style="color: #B2612F;">24시간 이용가능한</span><br>필름 견적서비스입니다.`;
            }

            // 1. 문의처 담당자명 텍스트 업데이트
            const nameEl = welcomeCard.querySelector('.welcome-partner-name');
            if (nameEl) {
                nameEl.textContent = `문의 : ${ceo} ${pos}`;
            }

            // 2. 소셜 SNS 링크 영역 업데이트
            const socialsEl = welcomeCard.querySelector('.welcome-partner-socials-container');
            if (socialsEl) {
                const socialHtml = (blog || insta || kakao) ? `
                    <div class="welcome-partner-socials" style="display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 0px;">
                        ${blog ? `<a href="${blog}" target="_blank" style="display:inline-block; padding:2px 6px; background:#03C75A; color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">블</a>` : ''}
                        ${insta ? `<a href="${insta}" target="_blank" style="display:inline-block; padding:2px 6px; background:linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); color:white; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">인</a>` : ''}
                        ${kakao ? `<a href="${kakao}" target="_blank" style="display:inline-block; padding:2px 6px; background:#FEE500; color:#3c1e1e; text-decoration:none; border-radius:4px; font-size:0.85em; font-weight:bold;">카</a>` : ''}
                    </div>
                ` : '';
                socialsEl.innerHTML = socialHtml;
            }

            // 3. 전화번호 링크 및 표시 텍스트 업데이트
            const phoneLinkEl = welcomeCard.querySelector('.welcome-partner-phone');
            if (phoneLinkEl) {
                phoneLinkEl.href = `tel:${phone}`;
                const phoneTextEl = phoneLinkEl.querySelector('.phone-text');
                if (phoneTextEl) {
                    phoneTextEl.textContent = phone;
                } else {
                    phoneLinkEl.innerHTML = `📞 <span class="phone-text">${phone}</span>`;
                }
            }
        }

        // [New] 이벤트 위임을 통한 공유하기 버튼 클릭 감지 보장 (백엔드 onclick 누락 방어)
        document.getElementById('chatContainer').addEventListener('click', function(e) {
            const btn = e.target.closest('.share-quote-btn') || 
                        (e.target.textContent && e.target.textContent.includes('공유하기') && e.target.textContent.trim().length < 30 ? e.target : null);
            if (btn) {
                shareQuote(btn);
            }
        });

        // [New] 카카오톡 인앱 브라우저에서 target="_blank" 링크 클릭 시 외부 브라우저(새창)로 열기 강제화
        document.addEventListener('click', function(e) {
            const anchor = e.target.closest('a');
            if (anchor && anchor.href && anchor.target === '_blank') {
                if (anchor.href.startsWith('http')) {
                    const userAgent = navigator.userAgent.toLowerCase();
                    if (userAgent.includes('kakaotalk')) {
                        e.preventDefault();
                        window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(anchor.href);
                    }
                }
            }
        });

        // [New] 추천 품목 클릭 시 즉시 텍스트 견적을 요청하는 전역 함수 정의
        window.sendQuickTextRequest = async function(text) {
            userInput.value = text;
            await sendRequest(false);
        };

        // [New] 전체 품목 보기를 트리거하는 전역 매핑
        window.showQuickButtons = function() {
            const existingBtn = document.querySelector('.open-quick-quote-btn');
            if (existingBtn) existingBtn.remove();
            const existingMenu = document.querySelector('.quick-reply-container');
            if (existingMenu) existingMenu.remove();
            renderQuickQuoteModal();
        };

        // [New: 2026-06-14] 🗺️ 평면도 핀 견적 탭 UI 렌더러
        function renderFlatplanTab(bodyContainer) {
            const container = document.createElement('div');
            container.style.cssText = "display: flex; flex-direction: column; gap: 15px; text-align: left;";

            // 1. 아파트 단지명 검색 영역
            const searchBox = document.createElement('div');
            searchBox.className = "pin-search-container";
            searchBox.innerHTML = `
                <div style="font-size:0.88em; font-weight:bold; color:#475569; margin-bottom:6px;">🏠 아파트 단지명 검색</div>
                <div class="pin-search-row">
                    <input type="text" class="pin-search-input" id="pinSearchInput" placeholder="아파트 단지명 입력... (예: 마포래미안푸르지오)" value="${selectedComplex ? selectedComplex.complexName : ''}">
                    <button class="pin-search-btn" id="pinSearchBtn">검색</button>
                </div>
                <div class="pin-search-results" id="pinSearchResults"></div>
            `;
            container.appendChild(searchBox);

            // 2. 평형 타입 리스트 영역 (선택된 단지가 있을 때 노출)
            const pyeongBox = document.createElement('div');
            pyeongBox.className = "pin-pyeong-container";
            pyeongBox.id = "pinPyeongContainer";
            container.appendChild(pyeongBox);

            // 3. 도면 핀 Canvas 뷰 영역
            const canvasWrapper = document.createElement('div');
            canvasWrapper.className = "pin-canvas-wrapper";
            canvasWrapper.id = "pinCanvasWrapper";
            canvasWrapper.style.display = selectedPyeong ? "block" : "none";
            container.appendChild(canvasWrapper);

            // 4. 하단 핀 정보 안내 및 품목 리스트 테이블
            const pinListBox = document.createElement('div');
            pinListBox.id = "pinListBox";
            pinListBox.style.display = (selectedPyeong && flatplanPins.length > 0) ? "block" : "none";
            container.appendChild(pinListBox);

            // 5. 최종 견적 산출 버튼
            const submitBtn = document.createElement('button');
            submitBtn.id = "pinSubmitBtn";
            submitBtn.style.cssText = "display: none; width: 100%; padding: 14px; background: linear-gradient(135deg, #B2612F, #8F4B22); color: white; border: none; border-radius: 8px; font-weight: bold; font-size: 1.0em; cursor: pointer; box-shadow: 0 4px 10px rgba(178, 97, 47, 0.3); margin-top: 10px;";
            submitBtn.innerText = `🛒 핀으로 견적내기 (${flatplanPins.length}개)`;
            container.appendChild(submitBtn);

            bodyContainer.appendChild(container);

            // 이벤트 바인딩 및 초기 복원 렌더링
            const searchInput = searchBox.querySelector('#pinSearchInput');
            const searchBtn = searchBox.querySelector('#pinSearchBtn');
            const searchResults = searchBox.querySelector('#pinSearchResults');

            bindClickEffect(searchBtn, async () => {
                const keyword = searchInput.value.trim();
                if (!keyword) {
                    alert("아파트 이름을 입력해 주세요!");
                    return;
                }
                searchBtn.disabled = true;
                searchBtn.innerText = "검색중...";
                searchResults.innerHTML = '<div style="padding:10px; font-size:0.88em; color:#888;">단지 검색 중...</div>';
                searchResults.style.display = 'block';

                try {
                    // n8n 프록시 웹훅을 통해 실시간 네이버 부동산 검색 시도
                    const searchUrl = `${CONFIG.estimateUrl.replace('image-test-dev', 'naver-search-dev')}?keyword=${encodeURIComponent(keyword)}`;
                    const res = await fetch(searchUrl);
                    if (!res.ok) throw new Error("API_ERROR");
                    const data = await res.json();
                    
                    if (data && data.complexes && data.complexes.length > 0) {
                        renderSearchResults(data.complexes, searchResults);
                    } else {
                        // 결과 없으면 즉시 로컬 Mock Fallback 구동
                        triggerMockFallback(keyword, searchResults);
                    }
                } catch (e) {
                    console.warn("실시간 네이버 부동산 검색 실패 -> Mock Fallback 로드", e);
                    triggerMockFallback(keyword, searchResults);
                } finally {
                    searchBtn.disabled = false;
                    searchBtn.innerText = "검색";
                }
            });

            // 엔터 입력 대응
            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    searchBtn.click();
                }
            });

            // 만약 이미 선택된 정보가 있으면 복구 렌더링
            if (selectedComplex) {
                renderPyeongOptions();
            }
            if (selectedPyeong) {
                renderPinCanvas();
                renderPinList();
            }

            // 아파트 검색 결과 리스트 렌더링 함수
            function renderSearchResults(complexes, resultsEl) {
                resultsEl.innerHTML = '';
                complexes.forEach(c => {
                    const item = document.createElement('div');
                    item.className = 'pin-search-result-item';
                    item.innerText = c.complexName;
                    item.onclick = async () => {
                        selectedComplex = { complexNo: c.complexNo, complexName: c.complexName };
                        searchInput.value = c.complexName;
                        resultsEl.style.display = 'none';
                        
                        // 평형 세부정보 로드
                        pyeongBox.innerHTML = '<div style="font-size:0.88em; color:#888;">평형 정보 조회 중...</div>';
                        try {
                            const detailUrl = `${CONFIG.estimateUrl.replace('image-test-dev', 'naver-detail-dev')}?complexNo=${c.complexNo}`;
                            const res = await fetch(detailUrl);
                            if (!res.ok) throw new Error("API_ERROR");
                            const data = await res.json();
                            
                            if (data && data.pyeongList && data.pyeongList.length > 0) {
                                pyeongList = data.pyeongList.map(p => ({
                                    pyeongName: p.pyeongName,
                                    exclusivePyeong: p.exclusivePyeong || '',
                                    supplyPyeong: p.supplyPyeong || '',
                                    imageFlat: p.imageFlat || './샘플사진/floorplan_34.png'
                                }));
                            } else {
                                pyeongList = getMockPyeongList(c.complexName);
                            }
                        } catch (e) {
                            console.warn("실시간 평형 정보 로드 실패 -> Mock Fallback", e);
                            pyeongList = getMockPyeongList(c.complexName);
                        }
                        selectedPyeong = null;
                        flatplanPins = [];
                        activeTempPin = null;
                        renderPyeongOptions();
                    };
                    resultsEl.appendChild(item);
                });
            }

            // Mock Fallback 트리거 함수
            function triggerMockFallback(keyword, resultsEl) {
                const matches = MOCK_COMPLEXES.filter(c => c.complexName.includes(keyword));
                if (matches.length > 0) {
                    const complexes = matches.map(c => ({ complexNo: c.complexNo, complexName: `⚠️ ${c.complexName} (데모용)` }));
                    renderSearchResults(complexes, resultsEl);
                } else {
                    resultsEl.innerHTML = '<div style="padding:10px; font-size:0.88em; color:#e53e3e;">일치하는 아파트가 없습니다.<br><span style="font-size:0.85em; color:#666;">팁: "마포래미안푸르지오" 또는 "헬리오시티"를 입력해 보세요.</span></div>';
                }
            }

            function getMockPyeongList(name) {
                if (name.includes("마포")) {
                    return MOCK_COMPLEXES[0].pyeongList;
                } else if (name.includes("헬리오")) {
                    return MOCK_COMPLEXES[1].pyeongList;
                } else {
                    return MOCK_COMPLEXES[2].pyeongList;
                }
            }

            // 평형 선택 옵션 버튼 렌더링
            function renderPyeongOptions() {
                pyeongBox.innerHTML = `
                    <div style="font-size:0.88em; font-weight:bold; color:#475569; margin-bottom:6px; width:100%; text-align:left;">📐 평형/타입 선택</div>
                `;
                pyeongList.forEach(p => {
                    const btn = document.createElement('button');
                    btn.className = 'pin-pyeong-btn';
                    if (selectedPyeong && selectedPyeong.pyeongName === p.pyeongName) {
                        btn.classList.add('active');
                    }
                    const sizeLabel = p.supplyPyeong ? ` (${p.supplyPyeong})` : '';
                    btn.innerText = `${p.pyeongName}${sizeLabel}`;

                    btn.onclick = () => {
                        pyeongBox.querySelectorAll('.pin-pyeong-btn').forEach(b => b.classList.remove('active'));
                        btn.classList.add('active');
                        selectedPyeong = p;
                        flatplanPins = [];
                        activeTempPin = null;
                        
                        renderPinCanvas();
                        renderPinList();
                    };
                    pyeongBox.appendChild(btn);
                });
            }

            // 도면 핀 Canvas 렌더링
            function renderPinCanvas() {
                canvasWrapper.style.display = "block";
                canvasWrapper.innerHTML = '';

                const img = document.createElement('img');
                img.className = 'pin-canvas-image';
                img.id = 'pinCanvasImage';
                img.src = selectedPyeong.imageFlat;
                img.alt = 'floorplan';
                canvasWrapper.appendChild(img);

                // 클릭 또는 터치 시 핀 생성
                img.onclick = (e) => {
                    const popover = canvasWrapper.querySelector('.pin-select-popover');
                    if (popover) return;

                    const rect = img.getBoundingClientRect();
                    const x = ((e.clientX - rect.left) / rect.width) * 100;
                    const y = ((e.clientY - rect.top) / rect.height) * 100;

                    // 기존 핀 반경 5% 클릭 시 편집/삭제 팝업 띄우기
                    const existingIndex = flatplanPins.findIndex(p => Math.hypot(p.x - x, p.y - y) < 5);
                    if (existingIndex !== -1) {
                        activeEditPinIndex = existingIndex;
                        const pin = flatplanPins[existingIndex];
                        showPopover(pin.x, pin.y, pin.name, pin.option);
                    } else {
                        activeEditPinIndex = -1;
                        activeTempPin = { x, y };
                        showPopover(x, y);
                    }
                };

                // 그려진 핀들 복구 그리기
                flatplanPins.forEach((pin, index) => {
                    const pinDiv = document.createElement('div');
                    pinDiv.className = 'flatplan-pin';
                    pinDiv.style.left = `${pin.x}%`;
                    pinDiv.style.top = `${pin.y}%`;
                    pinDiv.innerText = index + 1;
                    
                    pinDiv.title = `${pin.label} ${pin.option ? '(' + pin.option + ')' : ''}`;

                    pinDiv.onclick = (e) => {
                        e.stopPropagation();
                        activeEditPinIndex = index;
                        showPopover(pin.x, pin.y, pin.name, pin.option);
                    };

                    canvasWrapper.appendChild(pinDiv);
                });
            }

            // 품목 고르기 오버레이 팝업 생성
            function showPopover(x, y, currentItem = "", currentOption = "") {
                const popover = document.createElement('div');
                popover.className = 'pin-select-popover';
                
                const pinNum = activeEditPinIndex !== -1 ? activeEditPinIndex + 1 : flatplanPins.length + 1;
                const titleText = activeEditPinIndex !== -1 ? `📍 ❶-${pinNum}번 핀 수정/삭제` : `📍 ❶-${pinNum}번 핀 품목 선택`;

                popover.innerHTML = `
                    <div class="pin-popover-title">
                        <span>${titleText}</span>
                        <button class="pin-popover-close" id="popoverClose">✕</button>
                    </div>
                    <div class="pin-item-grid">
                        <button class="pin-item-btn" data-item="방문" data-label="방문 시공">🚪 방문</button>
                        <button class="pin-item-btn" data-item="화장실문" data-label="화장실문 시공">🚽 화장실문</button>
                        <button class="pin-item-btn" data-item="일반샤시" data-label="일반샤시 시공">🪟 일반샤시</button>
                        <button class="pin-item-btn" data-item="이중창샤시" data-label="이중창샤시 시공">🪟 이중창샤시</button>
                        <button class="pin-item-btn" data-item="시스템샤시" data-label="시스템샤시 시공">🪟 시스템샤시</button>
                        <button class="pin-item-btn" data-item="현관문" data-label="현관문 시공">🚪 현관문</button>
                        <button class="pin-item-btn" data-item="세탁실실외기실문" data-label="문/도어류">🚪 세탁실/실외기실</button>
                        <button class="pin-item-btn" data-item="터닝도어" data-label="터닝도어 시공">🚪 터닝도어</button>
                        <button class="pin-item-btn" data-item="싱크대" data-label="싱크대 전체시공">🍳 싱크대(전체)</button>
                        <button class="pin-item-btn" data-item="신발장" data-label="신발장 전체시공">👞 신발장</button>
                        <button class="pin-item-btn" data-item="붙박이장" data-label="붙박이장 전체시공">👕 붙박이장</button>
                        <button class="pin-item-btn" data-item="중문" data-label="중문 전체시공">🚪 중문</button>
                    </div>
                    <div class="pin-options-wrapper" id="pinOptionsWrapper">
                        <span class="pin-options-title">세부 옵션/크기 선택</span>
                        <select class="pin-options-select" id="pinOptionsSelect"></select>
                    </div>
                    <div class="pin-popover-actions">
                        ${activeEditPinIndex !== -1 ? '<button class="pin-popover-btn delete" id="popoverDelete">삭제</button>' : ''}
                        <button class="pin-popover-btn cancel" id="popoverCancel">취소</button>
                        <button class="pin-popover-btn confirm" id="popoverConfirm">확인</button>
                    </div>
                `;

                canvasWrapper.appendChild(popover);

                // 임시 핀 마커 표시
                if (activeEditPinIndex === -1) {
                    const tempPinDiv = document.createElement('div');
                    tempPinDiv.className = 'flatplan-pin temp-pin';
                    tempPinDiv.id = 'tempPinMarker';
                    tempPinDiv.style.left = `${x}%`;
                    tempPinDiv.style.top = `${y}%`;
                    tempPinDiv.innerText = '?';
                    canvasWrapper.appendChild(tempPinDiv);
                }

                const closeBtn = popover.querySelector('#popoverClose');
                const cancelBtn = popover.querySelector('#popoverCancel');
                const confirmBtn = popover.querySelector('#popoverConfirm');
                const deleteBtn = popover.querySelector('#popoverDelete');
                const itemButtons = popover.querySelectorAll('.pin-item-btn');
                const optionsWrapper = popover.querySelector('#pinOptionsWrapper');
                const optionsSelect = popover.querySelector('#pinOptionsSelect');

                let selectedItem = currentItem;
                let selectedLabel = "";

                // 세부 옵션 렌더링 매핑
                function renderOptions(item) {
                    optionsWrapper.style.display = 'flex';
                    optionsSelect.innerHTML = '';
                    
                    let options = [];
                    if (item === "방문" || item === "화장실문") {
                        for(let i=1; i<=9; i++) options.push({ val: `문+틀 ${i}세트`, text: `문+틀 ${i}세트 (추천)` });
                        for(let i=1; i<=9; i++) options.push({ val: `문짝 ${i}개`, text: `문짝만 ${i}개` });
                        for(let i=1; i<=9; i++) options.push({ val: `문틀 ${i}개`, text: `문틀만 ${i}개` });
                    } else if (item === "일반샤시" || item === "이중창샤시" || item === "시스템샤시") {
                        const base = item === "일반샤시" ? "샤시(단창)" : (item === "이중창샤시" ? "샤시(2중창)" : "시스템샤시");
                        options.push({ val: `${base} 1m`, text: "가로 1m 내외 (소형창)" });
                        options.push({ val: `${base} 3m`, text: "가로 2~3m 내외 (중형창)" });
                        options.push({ val: `${base} 5m`, text: "가로 4~5m 내외 (대형창)" });
                    } else if (item === "현관문" || item === "터닝도어") {
                        options.push({ val: "문+틀 1세트", text: "문+틀 1세트" });
                        options.push({ val: "문+틀 2세트", text: "문+틀 2세트" });
                    } else if (item === "세탁실실외기실문") {
                        optionsWrapper.style.display = 'none';
                        options.push({ val: "", text: "기본" });
                    } else if (item === "싱크대") {
                        const ranges = ["1~2m", "3~4m", "5~6m", "7~8m", "9~10m"];
                        ranges.forEach(r => options.push({ val: `길이 ${r}`, text: `싱크대 가로 폭 ${r}` }));
                    } else if (item === "신발장" || item === "붙박이장") {
                        const ranges = ["1~2m", "3~4m", "5~6m"];
                        ranges.forEach(r => options.push({ val: `길이 ${r}`, text: `가로 폭 ${r}` }));
                    } else if (item === "중문") {
                        options.push({ val: "1세트", text: "중문 전체 1세트" });
                    }

                    options.forEach(opt => {
                        const o = document.createElement('option');
                        o.value = opt.val;
                        o.innerText = opt.text;
                        if (currentOption && opt.val === currentOption) {
                            o.selected = true;
                        }
                        optionsSelect.appendChild(o);
                    });
                }

                if (currentItem) {
                    const activeBtn = Array.from(itemButtons).find(btn => btn.dataset.item === currentItem);
                    if (activeBtn) {
                        activeBtn.classList.add('selected');
                        selectedLabel = activeBtn.dataset.label;
                        renderOptions(currentItem);
                    }
                }

                itemButtons.forEach(btn => {
                    btn.onclick = () => {
                        itemButtons.forEach(b => b.classList.remove('selected'));
                        btn.classList.add('selected');
                        selectedItem = btn.dataset.item;
                        selectedLabel = btn.dataset.label;
                        renderOptions(selectedItem);
                    };
                });

                const closePopover = () => {
                    popover.remove();
                    const marker = canvasWrapper.querySelector('#tempPinMarker');
                    if (marker) marker.remove();
                    activeTempPin = null;
                };

                closeBtn.onclick = closePopover;
                cancelBtn.onclick = closePopover;

                if (deleteBtn) {
                    deleteBtn.onclick = () => {
                        flatplanPins.splice(activeEditPinIndex, 1);
                        closePopover();
                        renderPinCanvas();
                        renderPinList();
                    };
                }

                confirmBtn.onclick = () => {
                    if (!selectedItem) {
                        alert("품목을 먼저 선택해 주세요!");
                        return;
                    }
                    const optVal = optionsSelect.value || "";

                    let mappedName = selectedItem;
                    let mappedLabel = selectedLabel;

                    if (selectedItem === "일반샤시") {
                        mappedName = optVal.split(" ")[0];
                        mappedLabel = "일반샤시(단창) 시공";
                    } else if (selectedItem === "이중창샤시") {
                        mappedName = optVal.split(" ")[0];
                        mappedLabel = "일반샤시(2중창) 시공";
                    } else if (selectedItem === "시스템샤시") {
                        mappedName = optVal.split(" ")[0];
                        mappedLabel = "시스템샤시 시공";
                    } else if (selectedItem === "세탁실실외기실문") {
                        mappedName = "세탁실문";
                        mappedLabel = "세탁실문 시공";
                    }

                    let finalOption = optVal;
                    if (selectedItem.includes("샤시") && optVal.includes(" ")) {
                        finalOption = optVal.split(" ").slice(1).join(" ");
                    }

                    if (activeEditPinIndex !== -1) {
                        flatplanPins[activeEditPinIndex] = {
                            x, y,
                            name: mappedName,
                            label: mappedLabel,
                            option: finalOption
                        };
                    } else {
                        flatplanPins.push({
                            x, y,
                            name: mappedName,
                            label: mappedLabel,
                            option: finalOption
                        });
                    }

                    closePopover();
                    renderPinCanvas();
                    renderPinList();
                };
            }

            // 하단 핀 정보 테이블 및 주의 안내 렌더링
            function renderPinList() {
                if (flatplanPins.length === 0) {
                    pinListBox.style.display = "none";
                    submitBtn.style.display = "none";
                    return;
                }

                pinListBox.style.display = "block";
                submitBtn.style.display = "block";
                submitBtn.innerText = `🛒 핀으로 견적내기 (${flatplanPins.length}개)`;

                pinListBox.innerHTML = `
                    <div style="font-size:0.88em; font-weight:bold; color:#475569; margin:15px 0 6px; text-align:left;">📍 핀 품목 리스트</div>
                    <table class="pin-list-table">
                        <thead>
                            <tr>
                                <th style="width: 15%">번호</th>
                                <th style="width: 50%">품목명</th>
                                <th style="width: 25%">선택 옵션</th>
                                <th style="width: 10%">삭제</th>
                            </tr>
                        </thead>
                        <tbody id="pinListTableBody"></tbody>
                    </table>
                    <div class="pin-info-note">
                        💡 도면 위의 핀을 터치하면 품목을 수정하거나 해당 핀을 지울 수 있습니다.
                    </div>
                `;

                const tbody = pinListBox.querySelector('#pinListTableBody');
                flatplanPins.forEach((pin, index) => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><span class="pin-badge">${index + 1}</span></td>
                        <td style="font-weight:600; color:#334155; text-align:left;">${pin.label}</td>
                        <td style="color:#B2612F; font-weight:500; text-align:left;">${pin.option || '기본'}</td>
                        <td><button class="pin-item-delete-btn" data-index="${index}">&times;</button></td>
                    `;
                    tr.querySelector('.pin-item-delete-btn').onclick = () => {
                        flatplanPins.splice(index, 1);
                        renderPinCanvas();
                        renderPinList();
                    };
                    tbody.appendChild(tr);
                });
            }

            // Canvas 이미지 핀 그리기 병합 및 요청 전송 처리
            bindClickEffect(submitBtn, async () => {
                if (flatplanPins.length === 0) return;

                submitBtn.disabled = true;
                const originalText = submitBtn.innerText;
                submitBtn.innerText = "도면 및 핀 병합 합성 중...";

                try {
                    const imgEl = document.getElementById('pinCanvasImage');
                    if (!imgEl) throw new Error("도면 이미지를 찾을 수 없습니다.");

                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    
                    canvas.width = imgEl.naturalWidth || 800;
                    canvas.height = imgEl.naturalHeight || 600;
                    ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);

                    // 핀 그리기
                    flatplanPins.forEach((pin, index) => {
                        const px = (pin.x / 100) * canvas.width;
                        const py = (pin.y / 100) * canvas.height;

                        ctx.beginPath();
                        ctx.arc(px, py, 14, 0, 2 * Math.PI);
                        ctx.fillStyle = '#e53e3e';
                        ctx.fill();

                        ctx.lineWidth = 2.5;
                        ctx.strokeStyle = 'white';
                        ctx.stroke();

                        ctx.fillStyle = 'white';
                        ctx.font = 'bold 16px Arial, sans-serif';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(index + 1, px, py + 1);
                    });

                    const mergedBase64 = canvas.toDataURL('image/jpeg', 0.65);

                    const requestTexts = [];
                    flatplanPins.forEach(pin => {
                        let text = "";
                        const rangeItems = ["싱크대", "신발장", "붙박이장", "수납장", "냉장고장"];
                        const isRangeItem = rangeItems.some(k => pin.name.includes(k) || k.includes(pin.name));

                        if (pin.option) {
                            if (isRangeItem && pin.option.includes("~")) {
                                let mVal = pin.option.split("~")[1] || pin.option;
                                mVal = mVal.trim();
                                if (!mVal.toLowerCase().includes("m") && !mVal.includes("미터")) {
                                    mVal += "m";
                                }
                                text = `${pin.name} ${mVal}`;
                            } else {
                                text = /^반창/.test(pin.option) ? 반창글(pin.name, pin.option) : `${pin.name} ${pin.option}`;
                            }
                        } else {
                            text = pin.label;
                        }
                        if (text) requestTexts.push(text);
                    });

                    const finalRequestText = requestTexts.join(", ");
                    userInput.value = finalRequestText;

                    const pCode = currentPartnerCode || '';
                    const payload = {
                        message: finalRequestText,
                        partner_code: pCode,
                        image: mergedBase64,
                        is_pin_quote: true
                    };

                    const modal = document.querySelector('.quick-quote-modal');
                    if (modal) modal.remove();
                    const inline = document.querySelector('.quick-quote-inline-container');
                    if (inline) inline.remove();

                    selectedImages = [{
                        file: null,
                        previewUrl: mergedBase64
                    }];
                    renderPreviews();

                    await sendPinQuoteRequest(payload);

                } catch (e) {
                    console.error("합성 및 전송 실패:", e);
                    alert("도면 합성에 실패했습니다. 다시 시도해 주세요.");
                    submitBtn.disabled = false;
                    submitBtn.innerText = originalText;
                }
            });
        }

        // 핀 전용 견적 전송 함수 (sendRequest 대체)
        async function sendPinQuoteRequest(payload) {
            const existingBtn = document.querySelector('.open-quick-quote-btn');
            if (existingBtn) existingBtn.remove();
            const badge = document.querySelector('.floating-cart-badge');
            if (badge) badge.remove();

            const firstImg = payload.image;
            let displayMsg = `<div style="position:relative; display:inline-block;">
                           <img src="${firstImg}" style="width:100%; max-width:260px; border-radius:8px; display:block; border:1px solid #ddd;">
                           <span style="background:#e53e3e; color:white; position:absolute; bottom:5px; right:5px; padding:2px 8px; border-radius:10px; font-size:0.8em; font-weight:bold;">도면 핀견적</span>
                         </div>`;
            displayMsg += `<div style="margin-top:8px;">📍 핀 견적 요청:<br><b>${payload.message}</b></div>`;
            const userBubble = addBubble(displayMsg, 'user');
            scrollToBottom();

            userInput.value = "";
            selectedImages = [];
            renderPreviews();
            sendButton.disabled = true;

            let sec = TOTAL_LOADING_SEC;
            const loadStartedAt = Date.now();
            const loading = showFullscreenLoading();
            const timer = setInterval(() => {
                sec--;
                if (sec < 0) sec = 0;
                updateLoadingTimer(loading, sec);
            }, 1000);

            try {
                const res = await fetch(CONFIG.estimateUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-secret-token': CONFIG.secretToken,
                        'x-user-id': currentUserId
                    },
                    body: JSON.stringify(payload)
                });

                await waitMinLoadingTime(loadStartedAt);
                clearInterval(timer);
                hideFullscreenLoading(loading);

                if (!res.ok) throw new Error('Server Error');

                // [Fix] n8n 웹훅이 200 OK를 주면서도 본문이 빈 문자열인 경우가 있음
                // (미등록/인식 안 되는 partner_code 등). res.json()을 바로 호출하면
                // "Unexpected end of JSON input" 예외로 원인 불명의 오류만 남으므로,
                // 텍스트로 먼저 받아 비어있는지 확인해 로그를 남긴다.
                const rawText = await res.text();
                if (!rawText || !rawText.trim()) {
                    console.error('[핀 견적 요청] 서버가 빈 응답을 반환했습니다. partner_code:', currentPartnerCode, '/ payload:', payload.message);
                    throw new Error('Empty Response');
                }
                const data = JSON.parse(rawText);

                let botBubble = null;
                if (Array.isArray(data) && data.length > 0 && data[0].output) {
                    botBubble = addBubble(data[0].output, 'bot', true);
                } else if (data.output) {
                    botBubble = addBubble(data.output, 'bot', true);
                } else if (Array.isArray(data) && data.length > 0 && data[0].message) {
                    botBubble = addBubble(data[0].message, 'bot', true);
                } else if (data.message) {
                    botBubble = addBubble(data.message, 'bot', true);
                } else {
                    botBubble = addBubble("✅ 계산 완료! (내용을 확인해주세요)", 'bot');
                }

                addOpenQuickQuoteButton();

                setTimeout(() => {
                    const targetBubble = botBubble || userBubble;
                    if (targetBubble) {
                        targetBubble.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }, 100);

            } catch (e) {
                clearInterval(timer);
                hideFullscreenLoading(loading);
                console.error(e);

                const partnerData = currentPartner || {};
                // [수정] 담당자 이름을 안 넣고 가입한 가맹점은 개발자 개인 이름(김정헌)이 그대로
                // 뜨던 버그 - 이제 담당자 이름이 없으면 상호명으로 대신 표시함(예: "유니아 담당자").
                const ceo = partnerData.ceo_name || partnerData.partner_name || '1분견적';
                const pos = partnerData.ceo_name ? (partnerData.position || '실장') : '담당자';
                const phone = partnerData.phone || '010-6657-1222';
                
                const errorMsg = `
                <div class="error-card" style="font-family: sans-serif; padding: 5px 0; width: 100%; box-sizing: border-box;">
                    <div style="font-size: 1.1em; font-weight: bold; color: #e53e3e; margin-bottom: 8px; text-align: left;">
                        ⚠️ 견적 계산 실패
                    </div>
                    <div style="font-size: 0.95em; color: #4a5568; line-height: 1.6; margin-bottom: 15px; text-align: left;">
                        견적을 전송하는 과정에서 오류가 발생했습니다.<br>
                        입력 품목을 다시 확인해 주시거나 아래 담당자에게 직접 전화를 통해 견적을 받아보실 수 있습니다. 😊
                    </div>
                    <div style="padding-top: 15px; border-top: 1px dashed #e2e8f0; text-align: center;">
                        <div style="display: flex; justify-content: center; align-items: center; gap: 8px; margin-bottom: 10px;">
                            <span style="font-weight: bold; font-size: 1.0em; color: #333;">문의 : ${ceo} ${pos}</span>
                        </div>
                        <a href="tel:${phone}" style="display: block; width: 100%; box-sizing: border-box; background: white; border: 2px solid #e53e3e; color: #e53e3e; text-decoration: none; font-weight: 800; font-size: 1.25em; padding: 12px; border-radius: 12px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); outline: none;">
                            📞 ${phone}
                        </a>
                    </div>
                </div>`;
                addBubble(errorMsg, 'bot');
                addOpenQuickQuoteButton();
                scrollToBottom();
            } finally {
                sendButton.disabled = false;
            }
        }

        // 모든 변수 및 DOM 엘리먼트 정의가 완료된 후 실행
        renderWelcomeIfNeeded();
        loadPartnerInfo();