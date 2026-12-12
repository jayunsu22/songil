document.addEventListener('DOMContentLoaded', async () => {
    // 1. 설정 및 글로벌 변수
    const n8nBase = "https://primary-production-a6fa.up.railway.app";
    let 필름표 = {};   // 🎞 품목명 → { code, auto } (11/16, loadFilms) — 처음 그릴 때 쓰이므로 맨 위에
    // film-quality-get-v2: 기존 조회는 Airtable 5개를 한 줄로 이어서 호출하느라 2.2~2.4초가 걸렸는데,
    // 서로 의존하지 않는 조회를 묶어서 동시에 보내도록 바꾼 버전 (약 1.3초). 응답 모양은 완전히 동일함
    const API_GET_URL = `${n8nBase}/webhook/film-quality-get-v2`;
    const API_SAVE_URL = `${n8nBase}/webhook/film-quality-save`;
    const API_UPLOAD_URL = `${n8nBase}/webhook/film-image-upload`;
    const API_DRIVE_BACKUP_URL = `${n8nBase}/webhook/film-image-drive-backup`; // 구글드라이브 백업은 응답을 기다리지 않고 별도로 발사 (업로드 체감속도 개선용)

    const OWNER_VIEW = '__owner__';   // 기사 고르는 칸의 '📸 사장님 · 완료사진 찍기'
    let projectData = null;
    let currentWorker = "";
    let pendingUploadCount = 0; // 백그라운드에서 병렬로 진행 중인 사진 업로드 개수 (제출 버튼 가드용)
    const expandedCardIds = new Set(); // 아코디언이 열려 있는 카드의 ID를 추적하기 위한 Set

    // ---------- 뒷정리 ('한번에' 품목: 현장정리·본드붓 세척·짐정리) ----------
    // 밑작업/시공으로 안 나뉘는 일. 담당은 시공기사 칸, 완료는 시공완료 칸을 쓴다.
    // '매일' 반복은 시공완료를 켜지 않고 완료일자에 'YYYY-MM-DD 이름' 줄을 쌓는다 - 오늘 줄이 있으면 오늘은 끝낸 것.
    // 체크 결과와 사진도 '오늘 것'만 보여야 한다 (어제 체크가 남아 있으면 오늘 안 해도 끝난 것처럼 보인다)
    //   - 체크 결과(점검결과) 맨 윗줄에 '📅 YYYY-MM-DD' 를 붙여 저장하고, 날짜가 다르면 빈 것으로 본다
    //   - 사진 파일 이름을 '뒷정리_YYYY-MM-DD_…' 로 올려서 오늘 찍은 것만 골라 보여준다
    function 오늘날짜() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    function 품목정보(itemName) {
        return (projectData && projectData.items && projectData.items[itemName]) || {};
    }
    function is뒷정리(itemName) { return 품목정보(itemName).작업방식 === '한번에'; }
    function is매일(itemName) { return 품목정보(itemName).반복 === '매일'; }
    function 완료줄들(fields) {
        return String(fields.완료일자 || '').split('\n').map(l => l.trim()).filter(Boolean);
    }
    function 뒷정리완료(fields) {
        if (is매일(fields.시공품목)) {
            const 오늘 = 오늘날짜();
            return 완료줄들(fields).some(l => l === 오늘 || l.startsWith(오늘 + ' '));
        }
        return !!fields.시공완료;
    }
    function 날짜머리() { return `📅 ${오늘날짜()}`; }
    // 매일 반복이면 오늘 저장한 체크 결과만 쓴다
    function 오늘체크결과(fields) {
        const text = fields.점검결과 || '';
        if (!is매일(fields.시공품목)) return text;
        const lines = text.split('\n');
        return lines[0] === 날짜머리() ? lines.slice(1).join('\n') : '';
    }
    function 체크결과저장용(itemName, text) {
        return is매일(itemName) ? `${날짜머리()}\n${text}` : text;
    }
    // 매일 반복 뒷정리에서 보여줄 사진: 오늘 찍은 것(파일 이름에 오늘 날짜)과 지금 폰에서 올리는 중인 것
    function 오늘사진인가(p) {
        return !!p && (p.isLocal || String(p.filename || '').includes(`_${오늘날짜()}_`));
    }
    
    // UI Elements
    const loadingOverlay = document.getElementById('loadingOverlay');
    const loadingText = document.getElementById('loadingText');
    const toast = document.getElementById('toast');
    const projectTitle = document.getElementById('projectTitle');
    const projectDate = document.getElementById('projectDate');
    const projectAddress = document.getElementById('projectAddress');
    const workerTabs = document.getElementById('workerTabs');
    const noticeList = document.getElementById('noticeList');
    const taskListContainer = document.getElementById('taskListContainer');
    const modalOverlay = document.getElementById('modalOverlay');
    const modalConfirmBtn = document.getElementById('modalConfirmBtn');

    // 2. 유틸리티 함수
    function showLoading(text) {
        loadingText.textContent = text;
        loadingOverlay.style.display = 'flex';
    }

    function hideLoading() {
        loadingOverlay.style.display = 'none';
    }

    // 현장 신호가 약해 응답이 안 올 때 로딩이 무한정 멈춰있지 않도록 타임아웃을 걸어주는 fetch 래퍼
    function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        return fetch(url, { ...options, signal: controller.signal })
            .catch(err => {
                if (err.name === 'AbortError') {
                    throw new Error('네트워크 응답이 없습니다. 신호가 약한 곳인지 확인 후 다시 시도해 주세요.');
                }
                throw err;
            })
            .finally(() => clearTimeout(timer));
    }

    // "구분|품목명|텍스트" 키로 샘플사진 URL 조회 (없으면 undefined)
    function getSamplePhotoUrl(map, 구분, 품목명, 텍스트) {
        if (!map) return undefined;
        return map[`${구분}|${품목명 || ''}|${텍스트}`];
    }

    // 시공품목명 -> 구역 조회 (관리자 화면의 품목 배정 매트릭스와 같은 기준: 시공품목 마스터의 구역 값)
    // -> 그 구역에서 사장님이 미리 찍어둔 원본사진(구역 표시/시공방법 코멘트 마킹된 사진)들을 반환
    function getRawPhotosForItem(품목명) {
        const master = (projectData.masterItems || []).find(m => m.품목명 === 품목명);
        const zone = master ? (master.구역 || '기타') : null;
        if (!zone) return [];
        return (projectData.rawPhotos || []).filter(rp => rp.구역 === zone);
    }

    function showToast(message, type = 'success') {
        toast.textContent = message;
        toast.className = `toast show ${type}`;
        setTimeout(() => { toast.className = 'toast'; }, 3000);
    }

    /* 펼치기 버튼 글자 (2026-10-21). 예전엔 작은 ▼ 하나라 기사님들이 눌러서 내용을 여는 줄 몰랐다 -
       '내용 확인' 이라고 써 둔 버튼으로 바꿨다. 품목 카드와 현장 공지가 같이 쓴다 */
    const 펼침글 = { 열기: '내용 확인 ▼', 닫기: '닫기 ▲' };

    // 아코디언 토글 (전역 범위로 제공하기 위해 window객체에 바인딩)
    window.toggleAccordion = function(bodyId) {
        const body = document.getElementById(bodyId);
        const card = body.closest('.accordion-card');
        const icon = card.querySelector('.accordion-icon');
        if (body.style.display === 'none') {
            body.style.display = 'block';
            card.classList.add('open');
            if (icon) icon.textContent = 펼침글.닫기;
        } else {
            body.style.display = 'none';
            card.classList.remove('open');
            if (icon) icon.textContent = 펼침글.열기;
        }
    };

    // 모달 관리
    let modalCallback = null;
    window.openModal = function(message, callback) {
        document.getElementById('modalMessage').textContent = message;
        modalOverlay.style.display = 'flex';
        modalCallback = callback;
    };

    window.closeModal = function(confirm) {
        modalOverlay.style.display = 'none';
        if (confirm && modalCallback) {
            modalCallback();
        }
        modalCallback = null;
    };

    modalConfirmBtn.addEventListener('click', () => closeModal(true));

    // 샘플사진 확대보기
    window.openImageLightbox = function(url) {
        document.getElementById('lightboxImage').src = url;
        document.getElementById('lightboxOverlay').style.display = 'flex';
    };

    window.closeImageLightbox = function() {
        document.getElementById('lightboxOverlay').style.display = 'none';
    };

    // 원본사진 모아보기: 헤더의 "📷 원본사진 보기" 버튼. 관리자 화면의 사진 갤러리를 '원본'만 체크해서 연 것과 같은 모양
    const RAW_GALLERY_ZONE_ORDER = ['방1', '방2', '방3', '방4', '방5', '거실', '주방', '현관', '기타'];
    let rawGalleryActiveZone = '전체';

    // "청라 호반4차 베르디움 490동 2503호" -> 큰 제목 "청라 호반4차 베르디움" + 작은 제목 "490동 2503호"
    function splitProjectTitle(str) {
        const m = (str || '').match(/^(.*?)\s+(\d+\s*동(?:\s*\d+\s*호)?)$/);
        if (m) return { main: m[1].trim(), sub: m[2].trim() };
        return { main: str || '현장', sub: '' };
    }

    window.openRawPhotoGallery = function() {
        if (!projectData || !projectData.project) {
            showToast("현장 정보를 불러온 뒤 다시 눌러주세요.", "danger");
            return;
        }
        const title = splitProjectTitle(projectData.project.현장명);
        document.getElementById('rawGalleryTitleMain').textContent = title.main;
        document.getElementById('rawGalleryTitleSub').textContent = title.sub;
        rawGalleryActiveZone = '전체';
        renderRawPhotoGallery();
        document.getElementById('rawPhotoGalleryModal').style.display = 'flex';
    };

    window.closeRawPhotoGallery = function() {
        document.getElementById('rawPhotoGalleryModal').style.display = 'none';
    };

    window.filterRawGalleryByZone = function(zone) {
        rawGalleryActiveZone = zone;
        renderRawPhotoGallery();
    };

    function renderRawPhotoGallery() {
        const isValidPhoto = (p) => !!p && p.url && !p.url.includes('1x1.png') && !(p.filename && p.filename.includes('1x1.png'));
        const photos = (projectData.rawPhotos || []).filter(isValidPhoto).map(rp => ({ url: rp.url, 구역: rp.구역 || '기타' }));

        const zones = RAW_GALLERY_ZONE_ORDER.filter(zone => photos.some(p => p.구역 === zone));
        photos.forEach(p => { if (!zones.includes(p.구역)) zones.push(p.구역); }); // 목록에 없는 구역 이름도 빠뜨리지 않음
        if (rawGalleryActiveZone !== '전체' && !zones.includes(rawGalleryActiveZone)) rawGalleryActiveZone = '전체';

        document.getElementById('rawGalleryZoneTabs').innerHTML = ['전체', ...zones].map(zone => {
            const count = zone === '전체' ? photos.length : photos.filter(p => p.구역 === zone).length;
            return `<button type="button" class="raw-gallery-zone-tab ${zone === rawGalleryActiveZone ? 'active' : ''}" onclick="filterRawGalleryByZone('${zone.replace(/'/g, "\\'")}')">${zone} (${count})</button>`;
        }).join('');

        const visible = rawGalleryActiveZone === '전체' ? photos : photos.filter(p => p.구역 === rawGalleryActiveZone);
        const grid = document.getElementById('rawGalleryGrid');
        if (visible.length === 0) {
            grid.innerHTML = `<div class="empty-state">등록된 원본사진이 아직 없습니다.</div>`;
            return;
        }
        grid.innerHTML = visible.map(p => `
            <div class="raw-gallery-tile" onclick="openImageLightbox('${p.url}')">
                <img src="${p.url}" alt="${p.구역} 원본사진" loading="lazy">
                <div class="raw-gallery-caption">${p.구역}</div>
            </div>
        `).join('');
    }

    // 3. URL 파라미터 분석 및 초기화 데이터 로드
    // 주소는 /w/<현장코드> 형태로 들어온다 (_redirects 가 이 파일로 연결).
    // ?code= 는 예전 주소(jayunsu22.github.io/autoblog/index.html?code=...) 에서
    // 넘어온 링크 호환용이라 같이 읽는다.
    const urlParams = new URLSearchParams(window.location.search);
    const projectRecordId =
        (window.location.pathname.match(/\/w\/([A-Za-z0-9_-]+)/) || [])[1] || urlParams.get('code');

    if (!projectRecordId) {
        showToast("현장 코드가 잘못되었거나 존재하지 않습니다.", "danger");
        projectTitle.textContent = "잘못된 현장 접근";
        projectDate.textContent = "에러";
        projectAddress.textContent = "주소창의 code 파라미터가 비어 있습니다.";
        document.getElementById('taskListContainer').innerHTML = `
            <div class="empty-state" style="color: var(--danger); font-weight: 800;">
                ⚠ 접속 링크가 올바르지 않습니다.<br>사장님이 보내주신 카카오톡 링크를 다시 확인해 주세요.
            </div>`;
        return;
    }

    // 데이터 로딩 실행
    await loadProjectData(projectRecordId);

    // 4. API 통신: 데이터 불러오기
    async function loadProjectData(recordId) {
        showLoading("현장 데이터를 불러오는 중...");
        try {
            const response = await fetchWithTimeout(`${API_GET_URL}?code=${recordId}&_t=${Date.now()}`, {
                cache: "no-store"
            });
            if (!response.ok) throw new Error("서버 연동 실패");
            
            const result = await response.json();
            // n8n은 데이터를 리턴할 때 항상 배열 [ { ... } ] 형태로 감싸서 주므로, 첫 번째 원소를 꺼내줍니다.
            projectData = Array.isArray(result) ? result[0] : result;
            
            if (!projectData || !projectData.project) {
                throw new Error("현장 데이터가 존재하지 않습니다.");
            }
            loadFilms(recordId);   // 🎞 품목 옆 필름 번호 — 기다리지 않는다 (오면 다시 그림)

            renderHeader();
            renderWorkerSelect();
            renderAnnouncements();

            if ((!projectData.workers || projectData.workers.length === 0) && currentWorker !== OWNER_VIEW) {
                taskListContainer.innerHTML = '<div class="empty-state">배정된 시공기사가 없습니다.</div>';
            }

        } catch (error) {
            console.error(error);
            showToast("데이터를 불러오는 도중 에러가 발생했습니다.", "danger");
            projectTitle.textContent = "데이터 연동 오류";
            taskListContainer.innerHTML = `<div class="empty-state" style="color: var(--danger);">서버와 연결할 수 없습니다.<br>${error.message}</div>`;
        } finally {
            hideLoading();
        }
    }

    // 5. 화면 렌더링 함수들
    function renderHeader() {
        const p = projectData.project;
        const 현장명 = p.현장명 || "알 수 없는 현장";
        projectTitle.textContent = 현장명;
        // 브라우저 탭/홈화면 추가 이름도 현장명으로. (카톡 미리보기 카드 제목은 여기가 아니라
        // Edge Function 이 주소의 ?n= 을 읽어 서버에서 만든다 - 미리보기 봇은 JS를 실행하지 않음)
        document.title = `${현장명} 품질관리`;
        projectDate.textContent = p.시공일자 ? `시공일: ${p.시공일자}` : "일자 미지정";
        projectAddress.textContent = p.주소 || "등록된 주소가 없습니다.";
    }

    function renderWorkerSelect() {
        workerTabs.innerHTML = "";
        const workers = projectData.workers || [];

        if (workers.length === 0 && !사장님기기()) {
            workerTabs.innerHTML = `<option value="">지정된 기사 없음</option>`;
            workerTabs.disabled = true;
            return;
        }
        workerTabs.disabled = false;

        if (사장님기기()) {
            const option = document.createElement('option');
            option.value = OWNER_VIEW;
            option.textContent = '📸 사장님 · 완료사진 찍기';
            workerTabs.appendChild(option);
        }
        workers.forEach(worker => {
            const option = document.createElement('option');
            option.value = worker;
            // '기사님' 대신 '님'을 붙이며, 이미 '님'으로 끝나면 그대로 출력합니다.
            option.textContent = worker.endsWith('님') ? worker : `${worker}님`;
            workerTabs.appendChild(option);
        });

        workerTabs.addEventListener('change', () => {
            selectWorker(workerTabs.value);
        });

        // 이 현장에서 마지막으로 선택했던 기사님을 복원 (없거나 더 이상 유효하지 않으면 첫 번째 기사님)
        const savedWorkerKey = `selected_worker_${projectRecordId}`;
        const savedWorker = localStorage.getItem(savedWorkerKey);
        const 사장님으로 = new URLSearchParams(location.search).get('owner') === '1';
        const initialWorker = 사장님으로 ? OWNER_VIEW
            : (savedWorker && (workers.includes(savedWorker) || (savedWorker === OWNER_VIEW && 사장님기기()))) ? savedWorker : workers[0];
        workerTabs.value = initialWorker;
        selectWorker(initialWorker);
    }


    /* 작업시간 기록 (2026-10-24 사장님): 공지 확인 보고를 누른 시각이 그날 작업 시작, 품목 완료 보고 시각이 끝.
       서버(n8n)가 현장목록.작업시작기록 에 'YYYY-MM-DD HH:MM 이름' 줄로 쌓는다. 여기서는 보여주기만 */
    var SHOW_START_CLOCK = false;
    var 방금시작시각 = '';   // 보고 직후 다시 받기 전까지 쓸 값 (var: 이 줄보다 먼저 도는 첫 화면 그리기에서도 쓴다)
    function 오늘시작시각() {
        if (!currentWorker) return '';
        const 오늘 = 오늘날짜();
        const 줄 = String((projectData && projectData.project && projectData.project.작업시작기록) || '').split('\n')
            .map(l => l.trim()).find(l => l.startsWith(오늘 + ' ') && l.slice(17).trim() === currentWorker);
        return 줄 ? 줄.slice(11, 16) : 방금시작시각;
    }
    function paintStartClock() {
        const btn = document.getElementById('noticeReportBtn');
        if (!btn) return;
        let el = document.getElementById('noticeStartClock');
        if (!el) {
            el = document.createElement('div');
            el.id = 'noticeStartClock';
            el.className = 'notice-start-clock';
            btn.insertAdjacentElement('afterend', el);
        }
        // 2026-10-24 사장님: 시간은 사장님이 고른 사람만 본다 — 기사 화면에는 '시작 기록됨' 을 띄우지 않는다
        // (시각은 서버에 조용히 쌓인다. 다시 보이게 하려면 SHOW_START_CLOCK 을 true 로)
        const hm = SHOW_START_CLOCK ? 오늘시작시각() : '';
        el.textContent = hm ? `⏱ ${hm} 작업 시작 기록됨` : '';
        el.style.display = hm ? 'block' : 'none';
    }
    // 완료 보고 시각 → 'HH:MM' (오늘이 아니면 'M/D HH:MM')
    function 완료시각글(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const 같은날 = d.toDateString() === new Date().toDateString();
        return 같은날 ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
    }

    function renderAnnouncements() {
        noticeList.innerHTML = "";
        방금시작시각 = '';
        const p = projectData.project;
        const noticeText = p.공지사항 || "";
        const btn = document.getElementById('noticeReportBtn');

        if (!noticeText.trim()) {
            noticeList.innerHTML = `<div style="font-size: 13.5px; color: var(--text-muted); text-align: center; padding: 10px;">현장 공지사항이 비어 있습니다.</div>`;
            if (btn) btn.style.display = 'none';
            const c = document.getElementById('noticeCount'); if (c) c.hidden = true;
            return;
        }

        const lines = noticeText.split('\n').filter(l => l.trim() !== "");
        const todayStr = new Date().toISOString().split('T')[0];

        lines.forEach((line, index) => {
            const item = document.createElement('div');
            item.className = 'check-item';
            
            // 날짜별로 체크 상태 키를 분리 -> 매일 새롭게 체크해서 보고할 수 있음
            const storageKey = `notice_${projectRecordId}_${currentWorker || 'default'}_${todayStr}_${index}`;
            const isChecked = localStorage.getItem(storageKey) === 'true';
            
            if (isChecked) {
                item.classList.add('checked');
            }

            const sampleUrl = getSamplePhotoUrl(projectData.samplePhotos, '공지사항', '', line.trim());
            const sampleThumbHtml = sampleUrl ? `<img src="${sampleUrl}" class="sample-photo-thumb" alt="샘플사진" onclick="event.stopPropagation(); openImageLightbox('${sampleUrl}')">` : '';

            item.innerHTML = `
                <div class="custom-checkbox"></div>
                <div class="check-text">${line}</div>
                ${sampleThumbHtml}
            `;

            item.addEventListener('click', () => {
                const nowChecked = !item.classList.contains('checked');
                item.classList.toggle('checked', nowChecked);
                localStorage.setItem(storageKey, nowChecked ? 'true' : 'false');
                // 체크박스 클릭 시 실시간으로 전송 버튼 활성/비활성 제어 기동
                updateNoticeReportButtonState(lines.length);
            });

            noticeList.appendChild(item);
        });

        // 공지 전송 버튼 노출 및 활성 상태 체크
        if (btn) {
            btn.style.display = 'block';
        }

        // 초기 로딩 시 버튼 상태 갱신
        updateNoticeReportButtonState(lines.length);
        paintStartClock();
    }

    // [알잘딱깔센] 공지사항 전송 버튼의 활성/비활성화 상태 실시간 제어 함수
    function updateNoticeReportButtonState(totalNoticeCount) {
        const btn = document.getElementById('noticeReportBtn');
        // 머리줄에 '2 / 4 확인' (11/16 A안)
        const cnt = document.getElementById('noticeCount');
        if (cnt) {
            const n = document.querySelectorAll('#noticeList .check-item.checked').length;
            cnt.hidden = !totalNoticeCount;
            cnt.textContent = n + ' / ' + totalNoticeCount + ' 확인';
            cnt.classList.toggle('done', n >= totalNoticeCount);
        }
        if (!btn) return;

        if (!currentWorker) {
            btn.disabled = true;
            btn.textContent = "📢 기사님을 선택해 주세요";
            return;
        }

        // 1단계: 오늘 날짜 기준 보고 완료 여부 체크
        const todayStr = new Date().toISOString().split('T')[0];
        const reportKey = `notice_reported_${projectRecordId}_${currentWorker}_${todayStr}`;
        const reportedCountVal = localStorage.getItem(reportKey);

        if (reportedCountVal && parseInt(reportedCountVal, 10) === totalNoticeCount) {
            btn.disabled = true;
            btn.textContent = "📢 오늘 공지 확인 완료 (보고됨)";
            return;
        }

        // 2단계: 현재 체크된 공지사항 개수 카운트
        const checkedCount = document.querySelectorAll('#noticeList .check-item.checked').length;

        // 공지가 4개인데 체크가 2개밖에 없으면 -> 잠금 및 안내 문구 노출
        if (checkedCount < totalNoticeCount) {
            btn.disabled = true;
            btn.textContent = "📢 남은 공지 " + (totalNoticeCount - checkedCount) + "개를 확인해 주세요";
        } else {
            // 전부 체크 완료했을 때만 버튼이 초록색(활성)으로 풀림
            btn.disabled = false;
            btn.textContent = "📢 오늘 공지 확인 완료 보고";
        }
    }

    // 공지 완료 보고 텔레그램 발송 요청
    window.submitNoticeConfirmation = async function() {
        if (!currentWorker) {
            showToast("기사 탭을 선택해 주세요.", "danger");
            return;
        }

        // 체크된 공지 문구들 수집
        const checkedItems = Array.from(document.querySelectorAll('#noticeList .check-item.checked'));
        const checkedLines = checkedItems.map(item => item.querySelector('.check-text').textContent.trim());

        // 전체 공지 개수 확보
        const noticeText = projectData.project.공지사항 || "";
        const totalNoticeLines = noticeText.split('\n').filter(l => l.trim() !== "").length;

        if (checkedLines.length < totalNoticeLines) {
            showToast("모든 공지사항을 확인하셔야 보고할 수 있습니다.", "warning");
            return;
        }

        showLoading("공지 확인 보고를 전송하는 중...");
        try {
            const response = await fetchWithTimeout("https://primary-production-a6fa.up.railway.app/webhook/film-notice-confirm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    projectCode: projectRecordId,   // 작업 시작 시각을 이 현장에 남긴다 (2026-10-24)
                    projectName: projectData.project.현장명 || "알 수 없는 현장",
                    workerName: currentWorker,
                    checkedLines: checkedLines
                })
            });

            if (!response.ok) throw new Error("전송 실패");

            // reportKey를 이 함수 안에서 직접 생성 (스코프 버그 수정)
            const todayStr = new Date().toISOString().split('T')[0];
            const reportKey = `notice_reported_${projectRecordId}_${currentWorker}_${todayStr}`;
            localStorage.setItem(reportKey, totalNoticeLines.toString());

            // 버튼 비활성화
            const btn = document.getElementById('noticeReportBtn');
            if (btn) {
                btn.disabled = true;
                btn.textContent = "📢 오늘 공지 확인 완료 (보고됨)";
            }

            if (!오늘시작시각()) { const n = new Date(); 방금시작시각 = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; }
            paintStartClock();
            showToast("오늘 공지 확인 완료 알림을 텔레그램으로 보냈습니다!", "success");
        } catch (error) {
            console.error(error);
            showToast("보고 전송에 실패했습니다.", "danger");
        } finally {
            hideLoading();
        }
    };


    function selectWorker(workerName) {
        currentWorker = workerName;
        localStorage.setItem(`selected_worker_${projectRecordId}`, workerName);
        const 공지칸 = document.querySelector('.notice-card');
        if (공지칸) 공지칸.style.display = workerName === OWNER_VIEW ? 'none' : '';
        if (workerName !== OWNER_VIEW) renderAnnouncements();
        renderTasks();
    }

    /* ---------- 📸 사장님 완료사진 (2026-10-25) ----------
       사장님이 기사 이름을 골라 품목을 찾아 들어가지 않아도, 현장의 모든 품목을 한 화면에 놓고 📷 한 번에 찍는다.
       - 현장관리 앱의 📸 버튼이 이 주소에 ?owner=1 을 붙여 연다. 한 번 열면 이 휴대폰을 사장님 기기로 기억
       - 사진은 그 품목의 시공후사진 '추가사진' 칸(지정 칸 뒤)에 붙는다 — 기사님이 찍을 칸은 그대로 비워 둔다
       - 찍고 나면 아직 사진 없는 다음 품목을 아래 막대에 띄워 연속으로 찍게 한다 */
    function 사장님기기() {
        try {
            if (new URLSearchParams(location.search).get('owner') === '1') localStorage.setItem('worker_owner_device', '1');
            return localStorage.getItem('worker_owner_device') === '1';
        } catch (e) { return false; }
    }
    // 첫 화면 그리기가 이 줄보다 먼저 돌아서 (await loadProjectData 가 위에 있음) 값은 쓸 때 만든다
    function 사장님상태() { return 사장님상태.v || (사장님상태.v = { 안찍은것만: false, 마지막: '' }); }
    function 유효사진(p) { return !!p && p.url && !p.url.includes('1x1.png') && !(p.filename && p.filename.includes('1x1.png')); }
    function 사장님품목들() {
        const 순서 = (f) => f.시공우선순위 !== undefined ? f.시공우선순위 : (f.작업우선순위 !== undefined ? f.작업우선순위 : 999);
        return (projectData.tasks || []).filter(t => t.fields.시공품목 && !is뒷정리(t.fields.시공품목))
            .slice().sort((a, b) => 순서(a.fields) - 순서(b.fields));
    }
    function 완료사진들(task) { return (task.fields.시공후사진 || []).filter(p => 유효사진(p) || (p && p.isUploading)); }
    function 다음찍을품목(list) {
        const 없음 = (t) => 완료사진들(t).length === 0;
        const at = list.findIndex(t => t.id === 사장님상태().마지막);
        return list.slice(at + 1).find(없음) || list.find(없음) || null;
    }
    function 사장님찍기(task, useCamera) {
        const item = projectData.items[task.fields.시공품목] || projectData.items[task.fields.원품목] || {};
        const 지정칸 = (item.필수사진슬롯 || '시공 완료사진').split(',').map(x => x.trim()).filter(Boolean).length;
        const slot = document.createElement('div');
        slot.dataset.recordId = task.id;
        slot.dataset.fieldName = '시공후사진';
        slot.dataset.slotIndex = String(Math.max(지정칸, (task.fields.시공후사진 || []).length));
        slot.dataset.slotName = '사장님 완료사진';
        사장님상태().마지막 = task.id;
        openFileInputForSlot(slot, useCamera);
    }
    function renderOwnerPhotos() {
        const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const list = 사장님품목들();
        const 찍은수 = list.filter(t => 완료사진들(t).length > 0).length;
        const 다음 = 다음찍을품목(list);
        const 보일것 = 사장님상태().안찍은것만 ? list.filter(t => 완료사진들(t).length === 0) : list;
        const rows = 보일것.map(t => {
            const f = t.fields, ps = 완료사진들(t);
            const 기사 = f.시공기사 || f.밑작업기사 || '';
            const thumbs = ps.slice(-4).map(p => `<span class="own-th${p.isUploading ? ' up' : ''}" style="background-image:url('${esc(p.url)}')"></span>`).join('');
            const 추가 = ExtraWork.is추가(t);
            return `<div class="own-row${ps.length ? ' has' : ''}${추가 ? ' extra' : ''}${다음 && 다음.id === t.id ? ' next' : ''}" data-id="${esc(t.id)}">
                <div class="own-info"${추가 ? ' data-act="edit"' : ''}>
                    <b>${추가표시(f)}${esc(f.시공품목)}</b>
                    ${추가 ? `<small class="ex-sub">${esc(f.청구처 || '')}${f.청구처 ? ' · ' : ''}${esc(청구글(f))} ✏️</small>` : ''}
                    <small>${기사 ? esc(기사) + ' · ' : (추가 ? '기사 미배정 · ' : '')}${f.시공완료 ? '✅ 시공완료' : '진행중'}${ps.length ? ' · 사진 ' + ps.length + '장' : ''}</small>
                    ${thumbs ? `<div class="own-ths">${thumbs}</div>` : ''}
                </div>
                <div class="own-bts">
                    <button type="button" class="own-cam" data-act="cam" aria-label="${esc(f.시공품목)} 촬영">📷</button>
                    <button type="button" class="own-gal" data-act="gal">앨범</button>
                </div>
            </div>`;
        }).join('');
        const 약속 = ExtraWork.남은약속(약속목록());
        const 합 = ExtraWork.요약(projectData.tasks || []);
        const 원 = (n) => Math.round(n).toLocaleString('ko-KR');
        taskListContainer.innerHTML = `
            <div class="own-tools">
                <button type="button" class="own-tool blue" data-act="extra">＋ 추가작업</button>
                <button type="button" class="own-tool" data-act="promise">📝 약속 메모${약속.length ? ` <em>${약속.length}</em>` : ''}</button>
            </div>
            ${약속.length ? `<div class="own-promise" data-act="promise"><b>📝 견적에 안 넣은 약속 ${약속.length}개</b>${약속.slice(0, 3).map(p =>
                `<div>· ${esc(p.글)}${p.누가 ? ' — ' + esc(p.누가) : ''}${p.때 ? ' <span>(' + esc(p.때) + ')</span>' : ''}</div>`).join('')}${약속.length > 3 ? `<div>… 외 ${약속.length - 3}개</div>` : ''}</div>` : ''}
            ${합.건수 ? `<div class="own-exsum">➕ 추가작업 ${합.건수}건 · 고객 청구 <b>+${원(합.고객)}원</b>${합.업체 ? ` · 업체 청구 ${원(합.업체)}원` : ''}${합.무상건수 ? ` · 무상 ${합.무상건수}건` : ''}</div>` : ''}
            <div class="own-head">
                <div class="own-title">📸 완료사진 <b>${찍은수}</b> / ${list.length} 품목</div>
                <div class="own-bar"><i style="width:${list.length ? Math.round(찍은수 / list.length * 100) : 0}%"></i></div>
                <div class="own-chips">
                    <button type="button" data-act="all" class="${사장님상태().안찍은것만 ? '' : 'on'}">전체</button>
                    <button type="button" data-act="todo" class="${사장님상태().안찍은것만 ? 'on' : ''}">안 찍은 것 ${list.length - 찍은수}</button>
                </div>
            </div>
            <div class="own-list">${rows || '<div class="empty-state">모든 품목을 찍었어요 👍</div>'}</div>
            <div class="own-next">${다음
                ? `<button type="button" data-act="next" data-id="${esc(다음.id)}">📷 다음 찍기<b>${esc(다음.fields.시공품목)}</b></button>`
                : `<div class="own-alldone">✅ 모든 품목에 완료사진이 있어요</div>`}</div>`;
        taskListContainer.onclick = (e) => {
            const b = e.target.closest('[data-act]');
            if (!b || currentWorker !== OWNER_VIEW) return;
            const act = b.dataset.act;
            if (act === 'all' || act === 'todo') { 사장님상태().안찍은것만 = act === 'todo'; renderOwnerPhotos(); return; }
            if (act === 'extra') { 추가시트열기({}); return; }
            if (act === 'promise') { 약속시트열기(); return; }
            if (act === 'edit') {
                const t = (projectData.tasks || []).find(x => x.id === b.closest('.own-row').dataset.id);
                if (t) 추가시트열기({ task: t });
                return;
            }
            const id = act === 'next' ? b.dataset.id : (b.closest('.own-row') || {}).dataset && b.closest('.own-row').dataset.id;
            const task = (projectData.tasks || []).find(t => t.id === id);
            if (task) 사장님찍기(task, act !== 'gal');
        };
    }


    /* ---------- ➕ 추가작업 · 📝 약속 메모 (2026-10-26) ----------
       계산·이름짓기는 extra_work.js (ExtraWork). 여기는 화면과 서버 보내기만.
       저장하면 작업목록에 한 줄이 생겨(toggle_item_create + extra) 기사앱·정산견적이 같이 본다 */
    function 추가표시(f) {
        const g = f && ExtraWork.구분정보(f.추가구분);
        return g ? `<span class="ex-tag ex-${g.값 === 'AS' ? 'as' : g.값 === '재시공' ? 're' : 'add'}">${g.짧게}</span> ` : '';
    }
    /* 🎞 품목 이름 옆 필름 번호 (2026-11-16 사장님) — n8n worker-films 가 그 현장 필름 줄·최근 정산 견적서 자재를 주고,
       짝짓기는 item_film.js (ItemFilm). 못 받거나 짝이 없으면 아무것도 안 붙인다 (화면은 그대로) */
    function 필름칩(name) {
        const f = 필름표[String(name == null ? '' : name).trim()];
        if (!f) return '';
        const t = String(f.code).replace(/[&<>"']/g, '');
        return ` <span class="task-film" title="${f.auto ? '현장 필름 줄에서 자동으로 짝지음' : '정산 견적서에서 고른 필름'}">${t}${f.auto ? '<small>자동</small>' : ''}</span>`;
    }
    async function loadFilms(recordId) {
        if (typeof ItemFilm === 'undefined') return;
        try {
            const r = await fetchWithTimeout(`${n8nBase}/webhook/worker-films?code=${encodeURIComponent(recordId)}&_t=${Date.now()}`, { cache: 'no-store' }, 15000);
            if (!r.ok) return;
            const d = await r.json();
            if (!d || !d.ok) return;
            const names = (projectData && projectData.tasks || []).map(t => t.fields && t.fields.시공품목);
            필름표 = ItemFilm.match(names, d.films, d.quote);
            if (Object.keys(필름표).length) renderTasks();
        } catch (e) { /* 필름 번호만 안 보일 뿐 */ }
    }
    function 청구글(f) {
        const 금 = Math.round(Number(f.추가금액) || 0).toLocaleString('ko-KR') + '원';
        if (f.청구 === '무상') return '무상 AS 0원';
        if (f.청구 === '업체청구') return '업체 청구 ' + 금;
        return '고객 청구 ' + 금;
    }
    function 사장님메모HTML(f) {
        if (!f || !f.추가메모) return '';
        const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        return `<div class="ex-memo">📌 사장님 메모<b>${esc(f.추가메모).replace(/\n/g, '<br>')}</b></div>`;
    }
    function 약속목록() { return ExtraWork.약속읽기(projectData && projectData.project && projectData.project.약속메모); }
    async function 약속저장(list) {
        const text = ExtraWork.약속쓰기(list);
        const res = await fetchWithTimeout(API_SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'update_notice', projectCode: projectRecordId, promisesText: text }) });
        if (!res.ok) throw new Error('약속 메모 저장 실패');
        projectData.project.약속메모 = text;
    }
    // 1분견적과 같은 단가표 (인건비·자재비·소모량). 한 번만 받는다
    function 단가표받기() {
        if (단가표받기.v) return Promise.resolve(단가표받기.v);
        return fetchWithTimeout(`${n8nBase}/webhook/pro-addon-price`, {}, 15000).then(r => r.ok ? r.json() : null).then(j => {
            const d = Array.isArray(j) ? j[0] : j;
            const m = {};
            ((d && d.품목정보) || []).forEach(r => { if (r && r.시공_품목명) m[r.시공_품목명] = r; });
            단가표받기.v = m;
            return m;
        }).catch(() => ({}));
    }
    function 지금때() { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

    function 추가시트열기(opt) {
        const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const 편집 = opt.task || null, ef = 편집 ? 편집.fields : {};
        const 원래들 = 사장님품목들().filter(t => !ExtraWork.is추가(t)).map(t => t.fields.시공품목);
        const st = {
            구분: ef.추가구분 || opt.구분 || '',
            원품목: 편집 ? (ef.원품목 || '') : (opt.원품목 || ''),
            직접: '',
            수량: ef.추가수량 != null ? String(ef.추가수량) : '1',
            금액: ef.추가금액 != null ? String(ef.추가금액) : '', 금액직접: !!편집,
            누가: opt.누가 || (ef.청구 === '무상' ? '우리' : ef.청구 === '업체청구' ? '업체' : '고객'),
            청구처: ef.청구처 || opt.청구처 || '',
            청구: ef.청구 || opt.청구 || '', 메모: ef.추가메모 || opt.메모 || '',
            사진: null, 사진url: '', 저장중: false,
            기사: 편집 ? (ef.시공기사 || ef.밑작업기사 || '') : null,   // null = 원래 품목 담당을 그대로
        };
        if (!st.청구) st.청구 = ExtraWork.청구기본(st.누가);
        let 표 = {};
        단가표받기().then(m => { 표 = m || {}; 금액자동(); 그리기(); });
        const meta = () => 품목정보(st.원품목);
        const 원담당 = () => { const t = (projectData.tasks || []).find(x => x.fields.시공품목 === st.원품목); return t ? (t.fields.시공기사 || t.fields.밑작업기사 || '') : ''; };
        const 단위 = () => meta().길이입력 ? 'm' : '개';
        function 금액자동() {
            if (st.금액직접) return;
            const u = ExtraWork.단가(meta(), 표);
            st.금액 = u ? String(ExtraWork.금액(u, st.수량)) : '';
        }
        const back = document.createElement('div'); back.className = 'ex-back';
        const sheet = document.createElement('div'); sheet.className = 'ex-sheet';
        document.body.appendChild(back); document.body.appendChild(sheet);
        const 닫기 = () => { back.remove(); sheet.remove(); };
        back.onclick = 닫기;
        function 그리기() {
            const chip = (act, val, label, on, cls) => `<button type="button" class="ex-chip${on ? ' on' : ''}${cls ? ' ' + cls : ''}" data-act="${act}" data-v="${esc(val)}">${label}</button>`;
            const u = ExtraWork.단가(meta(), 표);
            sheet.innerHTML = `
                <div class="ex-h"><b>${편집 ? '✏️ 추가작업 고치기' : '➕ 추가작업'}</b><button type="button" class="ex-x" data-act="close">✕</button></div>
                ${편집 ? `<div class="ex-name">${esc(ef.시공품목)}</div>` : ''}
                <div class="ex-lb">무슨 일인가요?</div>
                <div class="ex-chips">${ExtraWork.구분들.map(g => chip('kind', g.값, g.글, st.구분 === g.값, 'k-' + (g.값 === 'AS' ? 'as' : g.값 === '재시공' ? 're' : 'add'))).join('')}</div>
                ${편집 ? '' : `<div class="ex-lb">어느 품목?</div>
                <select class="ex-in" data-f="원품목"><option value="">— 품목 고르기 —</option>${원래들.map(n => `<option${n === st.원품목 ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="__직접"${st.원품목 === '__직접' ? ' selected' : ''}>✏️ 목록에 없음 (직접 적기)</option></select>
                ${st.원품목 === '__직접' ? `<input class="ex-in" data-f="직접" placeholder="예: 현관 중문 틀" value="${esc(st.직접)}">` : ''}`}
                <div class="ex-row2">
                    <div><div class="ex-lb">수량</div><div class="ex-qty"><input class="ex-in" data-f="수량" type="number" inputmode="decimal" step="0.5" min="0" value="${esc(st.수량)}"><span>${단위()}</span></div></div>
                    <div><div class="ex-lb">금액 ${u ? `<small>단가표 ${Math.round(u).toLocaleString('ko-KR')}원/${단위()}</small>` : '<small>직접 적기</small>'}</div><div class="ex-qty"><input class="ex-in" data-f="금액" type="number" inputmode="numeric" step="1000" min="0" value="${esc(st.금액)}" placeholder="0"><span>원</span></div></div>
                </div>
                <div class="ex-lb">누가 · 돈은?</div>
                <div class="ex-chips">${chip('who', '고객', '고객', st.누가 === '고객')}${chip('who', '업체', '다른 업체', st.누가 === '업체')}${chip('who', '우리', '우리 실수', st.누가 === '우리')}</div>
                ${st.누가 !== '우리' ? `<input class="ex-in" data-f="청구처" placeholder="${st.누가 === '업체' ? '예: 타일업체, 김실장' : '예: 고객, 101동 사모님'}" value="${esc(st.청구처)}">` : ''}
                <div class="ex-chips">${ExtraWork.청구들.map(c => chip('bill', c.값, c.값 === '무상' ? '무상 (0원 표시)' : c.글, st.청구 === c.값)).join('')}</div>
                <div class="ex-lb">누가 할까요? <small>${st.기사 === null ? (원담당() ? '원래 품목 담당: ' + esc(원담당()) : '') : ''}</small></div>
                <div class="ex-chips">${(projectData.workers || []).map(w => chip('worker', w, esc(w), (st.기사 === null ? 원담당() : st.기사) === w)).join('')}${chip('worker', '', '나중에', (st.기사 === null ? 원담당() : st.기사) === '')}</div>
                <div class="ex-lb">사진 · 메모 <small>메모는 기사님 화면에 '사장님 메모'로 보여요</small></div>
                <div class="ex-ph">
                    ${편집 ? '' : `<button type="button" class="ex-photo${st.사진url ? ' has' : ''}" data-act="photo"${st.사진url ? ` style="background-image:url('${st.사진url}')"` : ''}>${st.사진url ? '' : '📷<small>사진</small>'}</button>`}
                    <textarea class="ex-in" data-f="메모" rows="2" placeholder="🎤 자판의 마이크로 말해도 돼요. 예: 타일 작업하다 문틀 모서리 찍힘">${esc(st.메모)}</textarea>
                </div>
                <button type="button" class="ex-save" data-act="save"${st.저장중 ? ' disabled' : ''}>${st.저장중 ? '저장 중…' : (편집 ? '저장' : '저장 — 작업목록 · 정산견적에 넣기')}</button>
                ${편집 ? `<button type="button" class="ex-del" data-act="del">이 추가작업 지우기</button>` : ''}`;
        }
        sheet.addEventListener('input', (e) => {
            const f = e.target.dataset && e.target.dataset.f;
            if (!f) return;
            st[f] = e.target.value;
            if (f === '금액') st.금액직접 = true;
            if (f === '수량') { 금액자동(); const 금 = sheet.querySelector('[data-f="금액"]'); if (금 && !st.금액직접) 금.value = st.금액; }
        });
        sheet.addEventListener('change', (e) => {
            if (e.target.dataset && e.target.dataset.f === '원품목') { st.원품목 = e.target.value; st.금액직접 = false; 금액자동(); 그리기(); }
        });
        sheet.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-act]');
            if (!b) return;
            const act = b.dataset.act, v = b.dataset.v;
            if (act === 'close') return 닫기();
            if (act === 'kind') { st.구분 = v; return 그리기(); }
            if (act === 'who') { st.누가 = v; st.청구 = ExtraWork.청구기본(v); if (v === '우리') st.청구처 = '우리 실수'; else if (st.청구처 === '우리 실수') st.청구처 = ''; return 그리기(); }
            if (act === 'bill') { st.청구 = v; return 그리기(); }
            if (act === 'worker') { st.기사 = v; return 그리기(); }
            if (act === 'photo') {
                const input = document.createElement('input');
                input.type = 'file'; input.accept = 'image/*'; input.capture = 'environment';
                input.onchange = () => { const f = input.files && input.files[0]; if (!f) return; st.사진 = f; st.사진url = URL.createObjectURL(f); 그리기(); };
                input.click();
                return;
            }
            if (act === 'del') {
                if (!confirm(`'${ef.시공품목}' 추가작업을 지울까요? 기사앱·정산견적에서도 빠집니다.`)) return;
                try {
                    showLoading('지우는 중...');
                    const res = await fetchWithTimeout(API_SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ type: 'toggle_item_delete', projectCode: projectRecordId, itemName: ef.시공품목 }) });
                    if (!res.ok) throw new Error('삭제 실패');
                    닫기(); hideLoading(); showToast('추가작업을 지웠습니다');
                    await loadProjectData(projectRecordId);
                } catch (err) { hideLoading(); showToast(err.message, 'danger'); }
                return;
            }
            if (act === 'save') {
                if (!st.구분) { showToast('무슨 일인지 먼저 골라 주세요', 'danger'); return; }
                const 원품목 = st.원품목 === '__직접' ? '' : st.원품목;
                const 이름바탕 = st.원품목 === '__직접' ? st.직접.trim() : 원품목;
                if (!편집 && !이름바탕) { showToast('어느 품목인지 골라 주세요', 'danger'); return; }
                const 청구처 = st.누가 === '우리' ? '우리 실수' : st.청구처.trim();
                st.저장중 = true; 그리기();
                try {
                    if (편집) {
                        const res = await fetchWithTimeout(API_SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ type: 'update_extra', projectCode: projectRecordId, recordId: 편집.id, 추가구분: st.구분, 청구: st.청구, 청구처,
                                추가메모: st.메모.trim(), 추가금액: st.금액, 추가수량: st.수량 }) });
                        if (!res.ok) throw new Error('저장 실패');
                        const 전기사 = ef.시공기사 || ef.밑작업기사 || '';
                        if (st.기사 !== null && st.기사 !== 전기사) {
                            for (const stage of ['밑작업', '시공']) {
                                await fetchWithTimeout(API_SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(st.기사 ? { type: 'assign_worker', projectCode: projectRecordId, recordId: 편집.id, workerName: st.기사, stage }
                                        : { type: 'unassign_worker', projectCode: projectRecordId, recordId: 편집.id, stage }) });
                                ef[stage + '기사'] = st.기사;
                            }
                        }
                        Object.assign(ef, { 추가구분: st.구분, 청구: st.청구, 청구처, 추가메모: st.메모.trim(), 추가금액: Number(st.금액) || 0, 추가수량: Number(st.수량) || 0 });
                        닫기(); showToast('✅ 고쳤습니다'); renderTasks();
                        return;
                    }
                    const 원 = (projectData.tasks || []).find(t => t.fields.시공품목 === 원품목);
                    const of = 원 ? 원.fields : {};
                    const 이름 = ExtraWork.새이름(이름바탕, st.구분, (projectData.tasks || []).map(t => t.fields.시공품목));
                    const 다음순서 = (n) => (typeof n === 'number' ? n + 0.5 : undefined);
                    const extra = { 추가구분: st.구분, 원품목, 청구: st.청구, 청구처, 추가메모: st.메모.trim(), 추가금액: st.금액, 추가수량: st.수량, 추가일자: 오늘날짜(),
                        밑작업기사: st.기사 === null ? (of.밑작업기사 || '') : st.기사, 시공기사: st.기사 === null ? (of.시공기사 || '') : st.기사, 작업우선순위: 다음순서(of.작업우선순위), 시공우선순위: 다음순서(of.시공우선순위) };
                    const res = await fetchWithTimeout(API_SAVE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ type: 'toggle_item_create', projectCode: projectRecordId, itemName: 이름, extra }) });
                    if (!res.ok) throw new Error('저장 실패');
                    const data = await res.json().catch(() => null);
                    const rec = Array.isArray(data) ? data[0] : data;
                    if (opt.약속id) { try { await 약속저장(ExtraWork.약속상태(약속목록(), opt.약속id, '반영', 이름)); } catch (err) { console.warn(err); } }
                    닫기();
                    showToast(`✅ '${이름}' 저장 — 기사앱 작업목록 · 정산견적에 들어갔어요`);
                    await loadProjectData(projectRecordId);
                    if (st.사진 && rec && rec.id) {
                        const slot = document.createElement('div');
                        Object.assign(slot.dataset, { recordId: rec.id, fieldName: '시공전사진', slotIndex: '0', slotName: '추가작업 사진' });
                        uploadImageToServer(st.사진, slot);
                    }
                } catch (err) { st.저장중 = false; 그리기(); showToast(err.message || '저장 실패', 'danger'); }
            }
        });
        그리기();
    }

    function 약속시트열기() {
        const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const back = document.createElement('div'); back.className = 'ex-back';
        const sheet = document.createElement('div'); sheet.className = 'ex-sheet';
        document.body.appendChild(back); document.body.appendChild(sheet);
        const 닫기 = () => { back.remove(); sheet.remove(); renderTasks(); };
        back.onclick = 닫기;
        let 글값 = '', 누가 = '';
        function 그리기() {
            const all = 약속목록(), 남은 = ExtraWork.남은약속(all), 끝 = all.filter(p => p.상태 !== '대기');
            sheet.innerHTML = `
                <div class="ex-h"><b>📝 약속 메모</b><button type="button" class="ex-x" data-act="close">✕</button></div>
                <div class="ex-lb">업자·고객과 말로 정한 걸 바로 적어 두세요 <small>견적에 넣거나 '안 함'으로 닫을 때까지 빨갛게 남아요</small></div>
                <textarea class="ex-in" data-f="글" rows="2" placeholder="🎤 예: 현관 중문 틀도 같이 해달라">${esc(글값)}</textarea>
                <div class="ex-row2 tight"><input class="ex-in" data-f="누가" placeholder="누가 (예: 김실장)" value="${esc(누가)}"><button type="button" class="ex-save sm" data-act="add">저장</button></div>
                ${남은.map(p => `<div class="ex-pm" data-id="${esc(p.id)}"><b>${esc(p.글)}</b><small>${esc(p.누가 || '')}${p.누가 && p.때 ? ' · ' : ''}${esc(p.때 || '')}</small>
                    <div class="ex-pm-bt"><button type="button" data-act="toquote">➕ 견적에 넣기</button><button type="button" class="ghost" data-act="skip">무상 / 안 함</button></div></div>`).join('')}
                ${끝.length ? `<div class="ex-lb">지난 약속</div>${끝.map(p => `<div class="ex-pm done"><b>${p.상태 === '반영' ? '✓' : '—'} ${esc(p.글)}</b><small>${p.상태 === '반영' ? '견적 반영' + (p.작업 ? ' · ' + esc(p.작업) : '') : '안 함'}${p.때 ? ' · ' + esc(p.때) : ''}</small></div>`).join('')}` : ''}`;
        }
        sheet.addEventListener('input', (e) => { const f = e.target.dataset && e.target.dataset.f; if (f === '글') 글값 = e.target.value; if (f === '누가') 누가 = e.target.value; });
        sheet.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-act]');
            if (!b) return;
            const act = b.dataset.act, id = (b.closest('.ex-pm') || { dataset: {} }).dataset.id;
            if (act === 'close') return 닫기();
            try {
                if (act === 'add') {
                    if (!글값.trim()) { showToast('약속 내용을 적어 주세요', 'danger'); return; }
                    await 약속저장(ExtraWork.약속더하기(약속목록(), 글값, 누가, 지금때()));
                    글값 = ''; 누가 = ''; showToast('📝 약속 메모 저장'); 그리기();
                }
                if (act === 'skip') { await 약속저장(ExtraWork.약속상태(약속목록(), id, '안함')); 그리기(); }
                if (act === 'toquote') {
                    const p = 약속목록().find(x => x.id === id);
                    back.remove(); sheet.remove();
                    추가시트열기({ 구분: '추가요청', 메모: p ? p.글 : '', 누가: '고객', 청구처: p ? p.누가 : '', 청구: '고객청구', 약속id: id });
                }
            } catch (err) { showToast(err.message || '저장 실패', 'danger'); }
        });
        그리기();
    }

    function renderTasks() {
        if (currentWorker === OWNER_VIEW) { renderOwnerPhotos(); return; }
        taskListContainer.onclick = null;
        taskListContainer.innerHTML = "";
        const tasks = projectData.tasks || [];
        
        // 현재 선택된 기사님이 밑작업기사 혹은 시공기사로 들어있는 작업들을 필터링
        const filteredTasks = tasks.filter(t => t.fields.밑작업기사 === currentWorker || t.fields.시공기사 === currentWorker);

        // 우선순위 정렬 적용 (Airtable 우선순위 컬럼 및 로컬 순서 캐시 백업)
        const sortOrderKey = `task_sort_order_${projectRecordId}`;
        const savedOrder = JSON.parse(localStorage.getItem(sortOrderKey) || "[]");

        if (filteredTasks.length === 0) {
            taskListContainer.innerHTML = `<div class="empty-state">이 현장에 배정받으신 작업 내역이 없습니다.</div>`;
            return;
        }

        // 밑작업/시공을 완전히 독립된 카드로 나열 - 같은 품목이어도 각자의 우선순위 필드로 따로 정렬됨
        // (밑작업을 몰아서 하고 시공은 나중에 하는 경우가 많아서, 관리자 배정표와 순서를 맞춤)
        const cardEntries = [];
        filteredTasks.forEach(task => {
            const fields = task.fields;
            const 뒷정리 = is뒷정리(fields.시공품목);
            if (!뒷정리 && fields.밑작업기사 === currentWorker) {
                const priority = fields.작업우선순위 !== undefined ? fields.작업우선순위 : (savedOrder.indexOf(task.id) !== -1 ? savedOrder.indexOf(task.id) : 999);
                cardEntries.push({ task, stage: '밑작업', isCompleted: !!fields.밑작업완료, priority });
            }
            if (fields.시공기사 === currentWorker) {
                const priority = fields.시공우선순위 !== undefined ? fields.시공우선순위 : (fields.작업우선순위 !== undefined ? fields.작업우선순위 : (savedOrder.indexOf(task.id) !== -1 ? savedOrder.indexOf(task.id) : 999));
                cardEntries.push({ task, stage: '시공', isCompleted: 뒷정리 ? 뒷정리완료(fields) : !!fields.시공완료, priority, 뒷정리 });
            }
        });

        cardEntries.sort((a, b) => a.priority - b.priority);
        // 뒷정리는 하루 일과 끝에 하는 일이라 시공 카드들 아래로 모은다 (그 안에서는 원래 순서)
        // 현장정리 카드: '현장세팅' 처럼 하루 시작에 하는 일은 맨 앞, 나머지(현장마무리 등)는 하루 끝이라
        // 맨 아래(완료된 카드 위)로. 관리자 업무배정표와 같은 규칙 (2026-10-08)
        const 정리자리 = (e) => !e.뒷정리 ? 1 : (/세팅/.test(e.task.fields.시공품목 || '') ? 0 : 2);
        cardEntries.sort((a, b) => 정리자리(a) - 정리자리(b));
        // 완료된 카드를 맨 아래로 - 완료 여부로만 재배치하고, 그 안에서는 원래 순서(우선순위) 유지
        cardEntries.sort((a, b) => (a.isCompleted === b.isCompleted) ? 0 : (a.isCompleted ? 1 : -1));

        // 📅 1일차·2일차 탭 (2026-11-14 사장님: 여러 날 나오는 기사는 날마다 따로 보기).
        // 관리자 업무배정표가 날을 정하면 순서 번호에 날이 담긴다 — 1001·1002… = 1일차, 2001… = 2일차.
        // 탭마다 그 날 카드만 (현장정리는 날마다 하는 일이라 모든 탭에). 날을 안 정한 카드는 '날짜 미정' 탭
        const 일차 = (e) => e.뒷정리 ? -1 : Math.floor((Number(e.priority) || 0) / 1000);
        const 날들 = [...new Set(cardEntries.map(일차).filter(d => d > 0))].sort((a, b) => a - b);
        const 미정있음 = cardEntries.some(e => 일차(e) === 0);
        let 보일카드 = cardEntries;
        if (날들.length >= 2 || (날들.length === 1 && 미정있음)) {
            const 탭들 = (미정있음 ? [0] : []).concat(날들);
            const 탭키 = `workerDayTab_${projectRecordId}_${currentWorker}`;
            let 고른 = Number(localStorage.getItem(탭키));
            if (!탭들.includes(고른)) {
                고른 = 날들.find(d => cardEntries.some(e => 일차(e) === d && !e.isCompleted)) || 날들[0];
            }
            const 탭 = document.createElement('div');
            탭.className = 'day-tabs';
            탭.setAttribute('role', 'tablist');
            탭.innerHTML = 탭들.map(d => {
                const 그날 = cardEntries.filter(e => 일차(e) === d);
                const 남음 = 그날.filter(e => !e.isCompleted).length;
                return `<button type="button" role="tab" aria-selected="${d === 고른}" class="${d === 고른 ? 'on' : ''}${d === 0 ? ' und' : ''}" data-day="${d}">` +
                    `<b>${d === 0 ? '날짜 미정' : d + '일차'}</b><span>${남음 ? '남은 일 ' + 남음 + '개' : '✅ 다 했어요'}</span></button>`;
            }).join('');
            탭.addEventListener('click', (ev) => {
                const b = ev.target.closest('button[data-day]');
                if (!b) return;
                localStorage.setItem(탭키, b.dataset.day);
                renderTasks();
                const top = 탭.getBoundingClientRect().top + window.scrollY - 70;
                if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
            });
            taskListContainer.appendChild(탭);
            보일카드 = cardEntries.filter(e => 일차(e) === -1 || 일차(e) === 고른);
            if (!보일카드.some(e => 일차(e) === 고른)) {
                const 빈 = document.createElement('div');
                빈.className = 'empty-state';
                빈.textContent = '이날 맡은 일이 없습니다.';
                taskListContainer.appendChild(빈);
            }
        }

        보일카드.forEach(({ task, stage, 뒷정리 }) => {
            const fields = task.fields;
            // 추가작업(재시공·AS·추가요청)은 원래 품목의 지침·사진칸을 그대로 쓴다
            const item = projectData.items[fields.시공품목] || projectData.items[fields.원품목] || { 밑작업지침: "", 시공후점검지침: "", 필수사진슬롯: "" };

            if (stage === '밑작업') {
                renderTaskCard(task, '밑작업', item.밑작업지침, "시공전사진");
            } else if (뒷정리) {
                // 시공 후 점검 지침 칸을 '할 일' 목록으로 쓴다. 이름 붙은 사진 칸은 없다
                renderTaskCard(task, '시공', item.시공후점검지침, "시공후사진", "", true);
            } else {
                renderTaskCard(task, '시공', item.시공후점검지침, "시공후사진", item.필수사진슬롯);
            }
        });
    }

    function renderTaskCard(task, stage, guidelinesText, photoField, optionalSlotsText = "", 뒷정리 = false) {
        const fields = task.fields;
        const recordId = task.id;
        const 매일 = 뒷정리 && is매일(fields.시공품목);
        // 뒷정리는 품목설정에서 '사진 필수' 를 켠 것만 사진이 있어야 완료된다 (사진은 언제든 올릴 수 있다)
        const 사진필수 = 뒷정리 ? !!품목정보(fields.시공품목).사진필수 : true;
        const isCompleted = 뒷정리 ? 뒷정리완료(fields) : (stage === '밑작업' ? fields.밑작업완료 : fields.시공완료);
        
        const card = document.createElement('div');
        card.className = `task-card ${isCompleted ? 'completed' : ''} ${뒷정리 ? 'cleanup' : ''}`;
        card.dataset.id = recordId;
        card.dataset.stage = stage;
        card.dataset.cleanup = 뒷정리 ? '1' : '0';
        card.dataset.daily = 매일 ? '1' : '0';
        card.dataset.photoRequired = 사진필수 ? '1' : '0';

        const cardKey = `${recordId}-${stage}`;
        const isExpanded = expandedCardIds.has(cardKey);

        // 헤더: 클릭하면 바디 토글 (아코디언)
        const cardBodyId = `task-body-${recordId}-${stage}`;
        let headerHtml = `
            <div class="task-card-header task-card-toggle" data-target="${cardBodyId}">
                <span class="task-title">${추가표시(fields)}${fields.시공품목}${뒷정리 ? '' : 필름칩(fields.시공품목)}</span>
                <div class="task-head-row">
                    ${뒷정리
                        ? `<span class="task-badge cleanup">🧹 현장정리${매일 ? ' · 매일' : ''}</span>`
                        : `<span class="task-badge ${stage === '밑작업' ? 'prep' : 'wrap'}">${stage}</span>`}
                    <span class="task-status-badge ${isCompleted ? 'completed' : ''}">
                        ${매일 ? (isCompleted ? '✅ 오늘 완료' : '오늘 할 일') : (isCompleted ? '✅ 완료됨' + (완료시각글(fields[stage + '완료시각']) ? ' · ' + 완료시각글(fields[stage + '완료시각']) : '') : '진행중')}
                    </span>
                    <span class="task-accordion-icon${isExpanded ? ' open' : ''}">${isExpanded ? 펼침글.닫기 : 펼침글.열기}</span>
                </div>
            </div>
        `;

        // 사장님이 배정 전 미리 찍어둔 원본사진(구역 표시/시공방법 코멘트가 마킹된 사진) 미리보기
        // - 밑작업/시공 둘 다 같은 구역 기준으로 보여줌 (시공 전에 참고하라는 용도라 완료 여부와 무관하게 항상 노출)
        const rawPhotosForItem = getRawPhotosForItem(fields.시공품목);
        let rawPhotoPreviewHtml = "";
        if (rawPhotosForItem.length > 0) {
            rawPhotoPreviewHtml = `
                <div class="raw-photo-preview-box">
                    <h3>🖼️ 원본사진 참고 (${rawPhotosForItem.length}장)</h3>
                    <div class="raw-photo-preview-strip">
                        ${rawPhotosForItem.map(rp => `
                            <img src="${rp.url}" class="raw-photo-preview-thumb" alt="원본사진" loading="lazy" onclick="event.stopPropagation(); openImageLightbox('${rp.url}')">
                        `).join('')}
                    </div>
                </div>
            `;
        }

        // 가이드라인 체크리스트 파싱 (이 현장에서 제외 처리된 지침은 숨김)
        // 제외·중요는 단계별로 따로다: '[밑작업] 문장' / '[시공] 문장'. 앞머리 없는 예전 줄은 두 단계 모두.
        // 관리자 앱(autoblog admin.js 단계지침)과 같은 규칙 - 바꿀 때는 둘 다 바꾼다 (2026-10-21)
        const 단계몫 = (텍스트) => (텍스트 || '').split('\n').map(s => s.trim()).filter(Boolean).map(line => {
            const m = line.match(/^\[(밑작업|시공)\]\s*(.*)$/);
            if (!m) return line;
            return m[1] === stage ? m[2].trim() : null;
        }).filter(Boolean);
        const excludedLines = 단계몫(fields.제외된지침);
        const importantLines = 단계몫(fields.중요지침);
        const lines = (guidelinesText || "").split('\n').filter(l => l.trim() !== "" && !excludedLines.includes(l.trim()));
        const siteNote = (fields.현장특이사항 || "").trim();
        let checklistHtml = "";

        // Airtable 점검결과 텍스트 읽어서 이전에 체크했던 값 파싱
        // 매일 하는 뒷정리는 오늘 저장한 체크만 (어제 체크가 남아 있으면 안 된다)
        const existingResults = 뒷정리 ? 오늘체크결과(fields) : (fields.점검결과 || "");

        if (lines.length > 0 || siteNote) {
            checklistHtml = `
                <div class="checklist-box">
                    <h3>${뒷정리 ? '📋 할 일 체크' : '📋 품질 준수사항 점검'}</h3>
                    <div class="checklist-list">
            `;

            const guidelineKind = stage === '밑작업' ? '밑작업지침' : '시공지침';
            lines.forEach((line, idx) => {
                const cleanLine = line.trim();
                const isItemChecked = isCompleted || existingResults.includes(`[✓] ${cleanLine}`);
                const isImportant = importantLines.includes(cleanLine);
                const sampleUrl = getSamplePhotoUrl(projectData.samplePhotos, guidelineKind, fields.시공품목, cleanLine);
                const sampleThumbHtml = sampleUrl ? `<img src="${sampleUrl}" class="sample-photo-thumb" alt="샘플사진" onclick="event.stopPropagation(); openImageLightbox('${sampleUrl}')">` : '';
                const importantStarHtml = isImportant ? `<span class="important-star">⭐</span>` : '';

                checklistHtml += `
                    <div class="check-item ${isItemChecked ? 'checked' : ''} ${isCompleted ? 'disabled' : ''} ${isImportant ? 'important-flag' : ''}" data-index="${idx}">
                        <div class="custom-checkbox"></div>
                        ${importantStarHtml}
                        <div class="check-text">${line}</div>
                        ${sampleThumbHtml}
                    </div>
                `;
            });

            if (siteNote) {
                const noteLine = `⚠️ 현장 특이사항: ${siteNote}`;
                const isNoteChecked = isCompleted || existingResults.includes(`[✓] ${noteLine}`);
                const isNoteImportant = !!fields.특이사항중요;
                const noteStarHtml = isNoteImportant ? `<span class="important-star">⭐</span>` : '';

                checklistHtml += `
                    <div class="check-item site-note-item ${isNoteChecked ? 'checked' : ''} ${isCompleted ? 'disabled' : ''} ${isNoteImportant ? 'important-flag' : ''}" data-index="site-note">
                        <div class="custom-checkbox"></div>
                        ${noteStarHtml}
                        <div class="check-text">${noteLine}</div>
                    </div>
                `;
            }

            checklistHtml += `</div></div>`;
        }

        // 사진 슬롯 파싱 - 밑작업/시공 모두 "최소 1장" 원칙으로 단순화 (개별 슬롯 필수/생략 없음)
        // - 밑작업: 지정 라벨 없이 "시공전 원본사진"을 최소 1장, 최대 5장까지 반복 촬영/추가
        // - 시공: 문앞사진 등 지정 라벨 슬롯을 촬영 가이드(샘플사진 포함)로 보여주되 전부 선택사항이고,
        //         그 외에 라벨 없는 추가 사진도 최대 5장까지 더 찍을 수 있음. 전체 통틀어 최소 1장만 있으면 됨
        let photoHtml = "";
        const isValidPhoto = (p) => !!p && p.url && !p.url.includes('1x1.png') && !(p.filename && p.filename.includes('1x1.png'));
        const existingPhotos = fields[photoField] || [];
        const validPhotosCount = existingPhotos.filter(isValidPhoto).length;
        const MAX_REPEAT_PHOTOS = 5; // 밑작업 반복 촬영 최대 장수
        const MAX_EXTRA_PHOTOS = 5;  // 시공 지정 슬롯 외 추가 촬영 최대 장수

        const renderPhotoTile = (slotIdx, slotName) => {
            const photoData = existingPhotos[slotIdx];
            const hasImage = isValidPhoto(photoData);
            const isUploading = !!(photoData && photoData.isUploading);
            const sampleUrl = getSamplePhotoUrl(projectData.samplePhotos, '사진슬롯', fields.시공품목, slotName);

            return `
                <div class="photo-slot ${hasImage ? 'has-image' : ''} ${isUploading ? 'uploading' : ''}"
                     data-slot-index="${slotIdx}"
                     data-slot-name="${slotName}"
                     data-record-id="${recordId}"
                     data-field-name="${photoField}">
                    ${hasImage ? `
                        <img src="${photoData.url}" class="photo-slot-preview" alt="시공사진">
                        ${isUploading ? `<div class="photo-slot-uploading-badge">⏳ 업로드중</div>` : `<button class="photo-slot-delete" onclick="event.stopPropagation(); deletePhoto('${recordId}', '${photoField}', ${slotIdx})">×</button>`}
                    ` : `
                        <div class="photo-slot-icon">📷</div>
                        <div class="photo-slot-label">${slotName}</div>
                        ${sampleUrl ? `<img src="${sampleUrl}" class="photo-slot-sample-thumb" alt="이렇게 찍어주세요" title="이렇게 찍어주세요" onclick="event.stopPropagation(); openImageLightbox('${sampleUrl}')">` : ''}
                    `}
                </div>
            `;
        };

        const renderAddTile = (slotIdx, slotName) => `
            <div class="photo-slot add-tile"
                 data-slot-index="${slotIdx}"
                 data-slot-name="${slotName}"
                 data-record-id="${recordId}"
                 data-field-name="${photoField}">
                <div class="photo-slot-icon">➕</div>
                <div class="photo-slot-label">사진 추가</div>
            </div>
        `;

        let tilesHtml = "";

        let shownPhotoCount = validPhotosCount;
        if (뒷정리) {
            // 뒷정리: 이름 붙은 칸 없이 '사진 추가' 만. 매일 하는 일은 오늘 찍은 사진만 보인다
            // (새 사진은 항상 맨 뒤 칸에 붙는다 - 지난 날 사진이 든 칸을 덮으면 안 된다)
            shownPhotoCount = 0;
            for (let i = 0; i < existingPhotos.length; i++) {
                const p = existingPhotos[i];
                if (!isValidPhoto(p) && !(p && p.isUploading)) continue;
                if (매일 && !오늘사진인가(p)) continue;
                if (isValidPhoto(p) && !(p && p.isUploading)) shownPhotoCount++;
                tilesHtml += renderPhotoTile(i, "현장정리 사진");
            }
            if (shownPhotoCount < MAX_EXTRA_PHOTOS) {
                tilesHtml += renderAddTile(existingPhotos.length, "현장정리 사진");
            }
        } else if (stage === '밑작업') {
            for (let i = 0; i < existingPhotos.length; i++) {
                const p = existingPhotos[i];
                if (!isValidPhoto(p) && !(p && p.isUploading)) continue;
                tilesHtml += renderPhotoTile(i, "시공전 원본사진");
            }
            if (validPhotosCount < MAX_REPEAT_PHOTOS) {
                tilesHtml += renderAddTile(existingPhotos.length, "시공전 원본사진");
            }
        } else {
            const namedSlots = (optionalSlotsText || "시공 완료사진").split(',').map(s => s.trim()).filter(s => s !== "");

            namedSlots.forEach((slotName, idx) => {
                tilesHtml += renderPhotoTile(idx, slotName);
            });

            const extraStart = namedSlots.length;
            let extraCount = 0;
            for (let i = extraStart; i < existingPhotos.length; i++) {
                const p = existingPhotos[i];
                if (!isValidPhoto(p) && !(p && p.isUploading)) continue;
                extraCount++;
                tilesHtml += renderPhotoTile(i, "추가사진");
            }
            if (extraCount < MAX_EXTRA_PHOTOS) {
                tilesHtml += renderAddTile(Math.max(existingPhotos.length, namedSlots.length), "추가사진");
            }
        }

        const headerCountText = 뒷정리
            ? `${매일 ? '오늘 ' : ''}${shownPhotoCount}장 · ${사진필수 ? '최소 1장 필요' : '선택'}`
            : `${validPhotosCount}장 촬영됨 · 최소 1장 필요`;
        const completedNote = 매일
            ? '✓ 오늘은 끝났어요. 내일 다시 할 일로 뜹니다. 사진은 계속 추가할 수 있어요.'
            : '✓ 제출은 완료됐지만, 사진은 계속 추가·삭제할 수 있어요.';

        photoHtml = `
            <div class="photo-slots-box">
                <h3>${뒷정리 ? '📸 사진' : '📸 필수 품질 사진 촬영'} (${headerCountText})</h3>
                ${isCompleted ? `<p class="photo-slots-note">${completedNote}</p>` : ''}
                <div class="photo-slots-grid">
                    ${tilesHtml}
                </div>
            </div>
        `;

        // 파손 복구 비포/애프터 사진 (선택) - 밑작업 때 비포를 찍어두면 시공 때 같은 순번의 애프터 칸이 자동으로 생김.
        // 여러 군데 파손이 있으면 비포를 여러 장 추가해서 순서대로(1번째↔1번째, 2번째↔2번째) 짝지음.
        const damagePhotos = fields.파손비포사진 || [];
        const damageAfterPhotos = fields.파손애프터사진 || [];
        // 사진을 지우면 그 칸은 빈 자리(1x1)로만 남고 뒤 사진이 앞으로 당겨지지 않기 때문에,
        // 화면에 보여줄 비포 사진만 골라내되 애프터와 짝짓고 삭제할 때 쓰는 원래 칸 번호는 그대로 들고 다님
        const damageSlotIndexes = [];
        for (let i = 0; i < damagePhotos.length; i++) {
            const p = damagePhotos[i];
            if (isValidPhoto(p) || (p && p.isUploading)) damageSlotIndexes.push(i);
        }
        const damagePairCount = damageSlotIndexes.length;
        const MAX_DAMAGE_PAIRS = 5;

        let damageRowsHtml = "";
        damageSlotIndexes.forEach((photoIndex, rowIdx) => {
            const pairNo = rowIdx + 1;
            const beforeData = damagePhotos[photoIndex];
            const beforeUploading = !!(beforeData && beforeData.isUploading);
            const beforeTile = `
                <div class="photo-slot has-image damage-slot ${beforeUploading ? 'uploading' : ''}">
                    <img src="${beforeData.url}" class="photo-slot-preview" alt="비포 ${pairNo}">
                    <span class="damage-slot-badge">비포 ${pairNo}</span>
                    ${beforeUploading ? `<div class="photo-slot-uploading-badge">⏳</div>` : (stage === '밑작업' ? `<button class="photo-slot-delete" onclick="event.stopPropagation(); deletePhoto('${recordId}', '파손비포사진', ${photoIndex})">×</button>` : '')}
                </div>
            `;

            let afterTile;
            if (stage === '밑작업') {
                afterTile = `<div class="photo-slot damage-slot damage-locked"><div class="photo-slot-label">시공 단계에서<br>촬영</div></div>`;
            } else {
                const afterData = damageAfterPhotos[photoIndex];
                const afterHasImage = isValidPhoto(afterData);
                const afterUploading = !!(afterData && afterData.isUploading);
                if (afterHasImage) {
                    afterTile = `
                        <div class="photo-slot has-image damage-slot ${afterUploading ? 'uploading' : ''}">
                            <img src="${afterData.url}" class="photo-slot-preview" alt="애프터 ${pairNo}">
                            <span class="damage-slot-badge">애프터 ${pairNo}</span>
                            ${afterUploading ? `<div class="photo-slot-uploading-badge">⏳</div>` : `<button class="photo-slot-delete" onclick="event.stopPropagation(); deletePhoto('${recordId}', '파손애프터사진', ${photoIndex})">×</button>`}
                        </div>
                    `;
                } else {
                    afterTile = `
                        <div class="photo-slot add-tile damage-slot"
                             data-slot-index="${photoIndex}" data-slot-name="애프터 ${pairNo}"
                             data-record-id="${recordId}" data-field-name="파손애프터사진">
                            <div class="photo-slot-icon">📷</div>
                            <div class="photo-slot-label">애프터 ${pairNo}<br>촬영</div>
                        </div>
                    `;
                }
            }

            damageRowsHtml += `<div class="damage-pair-row">${beforeTile}<span class="damage-arrow">→</span>${afterTile}</div>`;
        });

        let damageAddHtml = "";
        if (stage === '밑작업' && damagePairCount < MAX_DAMAGE_PAIRS) {
            // 새 사진은 항상 맨 뒤 칸에 올려야 함 (지워진 칸 번호를 재사용하면 남아 있는 사진을 덮어씀)
            damageAddHtml = `
                <div class="photo-slot add-tile damage-add-tile"
                     data-slot-index="${damagePhotos.length}" data-slot-name="비포 ${damagePairCount + 1}"
                     data-record-id="${recordId}" data-field-name="파손비포사진">
                    <div class="photo-slot-icon">➕</div>
                    <div class="photo-slot-label">파손 부위 추가</div>
                </div>
            `;
        }

        let damageHtml = "";
        if (damagePairCount > 0 || stage === '밑작업') {
            damageHtml = `
                <div class="damage-photos-box">
                    <h3>🔧 파손 복구 사진${stage === '밑작업' ? ' (선택)' : ''}</h3>
                    ${stage === '밑작업' ? `<p class="damage-hint">파손된 곳이 있으면 비포 사진을 찍어두세요. 시공 후 애프터 사진과 자동으로 짝지어집니다.</p>` : ''}
                    ${damageRowsHtml}
                    ${damageAddHtml}
                </div>
            `;
        }

        // 제출 버튼 영역 (좌측에 임시저장, 우측에 창닫기 버튼 배치)
        let buttonHtml = `
            <div class="submit-btn-area" style="margin-top: 24px;">
                ${!isCompleted ? `
                <button class="task-draft-btn" onclick="saveTaskDraft('${recordId}', '${stage}')">
                    💾 임시저장
                </button>` : ''}
                <button class="task-submit-btn ${isCompleted ? 'completed' : ''}"
                        ${isCompleted ? 'disabled' : ''}
                        onclick="submitTask('${recordId}', '${stage}')">
                    ${뒷정리
                        ? (isCompleted ? (매일 ? '✓ 오늘 완료' : '✓ 완료') : (매일 ? '오늘 완료' : '완료'))
                        : (isCompleted ? '✓ 품질 보고서 제출 완료' : `${stage}완료보고`)}
                </button>
                <button class="task-close-btn" onclick="closeTaskCard('${recordId}', '${stage}')">
                    창닫기
                </button>
            </div>
        `;

        // 카드 바디: 기본 닫힘 (▼ 클릭해야 열림, 단 expandedCardIds에 있으면 열림)
        card.innerHTML = `
            ${headerHtml}
            <div class="task-card-body" id="${cardBodyId}" style="display: ${isExpanded ? 'block' : 'none'};">
                ${사장님메모HTML(fields)}${rawPhotoPreviewHtml}${checklistHtml}${photoHtml}${damageHtml}${buttonHtml}
            </div>
        `;
        taskListContainer.appendChild(card);

        // 헤더 클릭 → 바디 토글
        const headerEl = card.querySelector('.task-card-toggle');
        const bodyEl = card.querySelector(`#${cardBodyId}`);
        const iconEl = card.querySelector('.task-accordion-icon');
        headerEl.addEventListener('click', () => {
            const isOpen = bodyEl.style.display !== 'none';
            if (isOpen) {
                // 확인창을 띄우는 대신, 작성 중인 체크리스트 내용을 조용히 임시저장해두고 닫음
                // (사진은 촬영 즉시 이미 서버에 저장되어 있어서 여기선 체크리스트만 저장하면 됨)
                if (!isCompleted) {
                    const hasChecked = card.querySelectorAll('.checklist-list .check-item.checked').length > 0;
                    const hasImage = card.querySelectorAll('.photo-slot.has-image').length > 0;
                    if (hasChecked || hasImage) {
                        persistTaskChecklist(recordId, stage, card);
                    }
                }
                bodyEl.style.display = 'none';
                iconEl.textContent = 펼침글.열기;
                iconEl.classList.remove('open');
                expandedCardIds.delete(cardKey);
            } else {
                bodyEl.style.display = 'block';
                iconEl.textContent = 펼침글.닫기;
                iconEl.classList.add('open');
                expandedCardIds.add(cardKey);
            }
        });

        // 이벤트 리스너 바인딩
        // 체크리스트/제출버튼은 제출 완료 후 수정 불가하지만, 사진은 제출 완료 후에도
        // 관리자/기사님이 더 찍거나 지울 수 있어야 해서(추가 확인 요청 대응) 별도로 항상 바인딩함
        if (!isCompleted) {
            // 1. 체크박스 클릭 이벤트
            card.querySelectorAll('.checklist-list .check-item').forEach(item => {
                item.addEventListener('click', () => {
                    item.classList.toggle('checked');

                    // 로컬 메모리 상태에 체크 상태 즉시 기록하여 리렌더링 시 보존되게 함
                    const checkedTexts = [];
                    card.querySelectorAll('.checklist-list .check-item').forEach(ch => {
                        const txt = ch.querySelector('.check-text').textContent.trim();
                        const isChk = ch.classList.contains('checked');
                        checkedTexts.push(`${isChk ? '[✓]' : '[ ]'} ${txt}`);
                    });

                    const t = projectData.tasks.find(x => x.id === recordId);
                    if (t) {
                        t.fields.점검결과 = 뒷정리 ? 체크결과저장용(t.fields.시공품목, checkedTexts.join('\n')) : checkedTexts.join('\n');
                    }

                    validateCardSubmitButton(card);
                });
            });

            // 최초 1회 버튼 활성화 검사
            validateCardSubmitButton(card);
        }

        // 2. 사진 슬롯 클릭 이벤트 (파일 선택기 연결) - 완료 여부와 무관하게 항상 동작
        card.querySelectorAll('.photo-slot:not(.has-image)').forEach(slot => {
            slot.addEventListener('click', () => {
                triggerImageUpload(slot);
            });
        });
    }

    // 6. 비즈니스 로직 및 이벤트 액션들

    // 제출하기 버튼 활성화 검증
    function validateCardSubmitButton(cardElement) {
        const submitBtn = cardElement.querySelector('.task-submit-btn');
        if (submitBtn.classList.contains('completed')) return;

        // 모든 체크리스트 확인 여부
        const totalChecks = cardElement.querySelectorAll('.checklist-list .check-item').length;
        const completedChecks = cardElement.querySelectorAll('.checklist-list .check-item.checked').length;
        const allChecked = totalChecks === completedChecks;

        // 사진은 최소 1장만 있으면 됨 (밑작업/시공 공통, 업로드 진행 중인 슬롯은 완료로 안 침)
        // 파손 복구 사진은 선택 항목이라 필수 장수에서 빼고, 필수 품질 사진 칸만 셈
        const anyUploading = cardElement.querySelectorAll('.photo-slots-grid .photo-slot.uploading').length > 0;
        const filledCount = cardElement.querySelectorAll('.photo-slots-grid .photo-slot.has-image:not(.uploading)').length;
        // 뒷정리는 품목설정에서 '사진 필수' 를 켠 것만 사진이 있어야 한다
        const photoRequired = cardElement.dataset.photoRequired !== '0';
        const allUploaded = (!photoRequired || filledCount >= 1) && !anyUploading;

        if (allChecked && allUploaded) {
            submitBtn.classList.add('active');
            submitBtn.disabled = false;
        } else {
            submitBtn.classList.remove('active');
            submitBtn.disabled = true;
        }
    }

    // 사진 슬롯 클릭 시: 촬영/앨범 선택 시트를 먼저 띄움
    // (기기/안드로이드 버전에 따라 파일 선택창이 카메라 옵션 없이 곧장 사진첩만 뜨는 경우가 있어,
    //  항상 선택지를 명시적으로 보여줘서 모든 기기에서 촬영이 가능하도록 함)
    function triggerImageUpload(slotElement) {
        showPhotoSourceSheet((useCamera) => {
            openFileInputForSlot(slotElement, useCamera);
        });
    }

    // 숨겨진 File Input을 만들어 카메라 촬영 또는 앨범 선택 실행
    function openFileInputForSlot(slotElement, useCamera) {
        // 이미 활성화된 input이 있다면 바디에서 지워줌
        const oldInput = document.getElementById('tempFileInput');
        if (oldInput) oldInput.remove();

        const input = document.createElement('input');
        input.type = 'file';
        input.id = 'tempFileInput';
        input.accept = 'image/*';
        if (useCamera) input.capture = 'environment';
        input.className = 'file-input';

        input.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            // 다음 슬롯을 바로 이어서 찍을 수 있도록 대기하지 않고, 업로드는 백그라운드로 병렬 진행
            uploadImageToServer(file, slotElement);
        });

        document.body.appendChild(input);
        input.click();
    }

    // 촬영/앨범 선택 하단 시트
    function showPhotoSourceSheet(onChoice) {
        const old = document.getElementById('photoSourceSheetOverlay');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'photoSourceSheetOverlay';
        overlay.className = 'photo-source-sheet-overlay';
        overlay.innerHTML = `
            <div class="photo-source-sheet">
                <button type="button" class="photo-source-btn" data-source="camera">📷 사진 촬영</button>
                <button type="button" class="photo-source-btn" data-source="gallery">🖼️ 앨범에서 선택</button>
                <button type="button" class="photo-source-btn photo-source-cancel" data-source="cancel">취소</button>
            </div>
        `;

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                overlay.remove();
                return;
            }
            const btn = e.target.closest('.photo-source-btn');
            if (!btn) return;
            const source = btn.dataset.source;
            overlay.remove();
            if (source === 'camera') onChoice(true);
            else if (source === 'gallery') onChoice(false);
        });

        document.body.appendChild(overlay);
    }

    // 휴대폰 원본 사진(보통 3~8MB)을 블로그에 쓰기 충분한 해상도로 줄여서 업로드 속도 개선
    // 긴 변 1920px, JPEG 85% 품질 - 화면/블로그에서는 원본과 차이 안 보이면서 용량은 크게 줄어듦
    function resizeImageFile(file, maxDimension = 1920, quality = 0.85) {
        return new Promise((resolve) => {
            const objectUrl = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(objectUrl);
                let { width, height } = img;
                if (width > maxDimension || height > maxDimension) {
                    if (width > height) {
                        height = Math.round(height * (maxDimension / width));
                        width = maxDimension;
                    } else {
                        width = Math.round(width * (maxDimension / height));
                        height = maxDimension;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                canvas.toBlob((blob) => {
                    if (!blob) { resolve(file); return; }
                    resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
                }, 'image/jpeg', quality);
            };
            img.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(file); };
            img.src = objectUrl;
        });
    }

    // n8n 이미지 업로드 서버 호출 - 대기하지 않고 백그라운드에서 병렬로 진행 (여러 슬롯 연속 촬영 가능)
    async function uploadImageToServer(file, slotElement) {
        if (!slotElement) return;

        const recordId = slotElement.dataset.recordId;
        const fieldName = slotElement.dataset.fieldName;
        const slotIndex = Number(slotElement.dataset.slotIndex);
        const slotName = slotElement.dataset.slotName;

        // 1. 서버 응답을 기다리지 않고, 미리보기를 즉시 "업로드중" 상태로 반영
        const task = projectData.tasks.find(t => t.id === recordId);
        if (task) {
            if (!task.fields[fieldName]) {
                task.fields[fieldName] = [];
            }
            task.fields[fieldName][slotIndex] = {
                url: URL.createObjectURL(file),
                isLocal: true,
                isUploading: true
            };
        }
        pendingUploadCount++;
        renderTasks();

        try {
            const resizedFile = await resizeImageFile(file);
            // 뒷정리 사진은 파일 이름에 날짜를 넣는다 - 매일 하는 일은 이걸로 오늘 찍은 사진만 골라 보여준다
            const cleanupName = (task && is뒷정리(task.fields.시공품목)) ? `뒷정리_${오늘날짜()}_${Date.now()}.jpg` : '';

            // Form 데이터 구성
            const formData = new FormData();
            if (cleanupName) formData.append('image', resizedFile, cleanupName);
            else formData.append('image', resizedFile);
            formData.append('recordId', recordId);
            formData.append('fieldName', fieldName);
            formData.append('slotIndex', slotIndex);
            formData.append('slotName', slotName);
            formData.append('projectCode', projectRecordId);
            formData.append('itemName', task ? (task.fields.시공품목 || '') : ''); // 구글드라이브 백업 폴더를 카테고리별로 나누기 위해 품목명도 같이 전달
            formData.append('projectName', (projectData.project && projectData.project.현장명) || ''); // 구글드라이브 백업 파일명에 현장명을 넣기 위해 전달

            // 구글드라이브 백업은 별도 웹훅으로 분리 발사 (응답을 기다리지 않음 — 업로드 체감속도 개선)
            const driveBackupFormData = new FormData();
            if (cleanupName) driveBackupFormData.append('image', resizedFile, cleanupName);
            else driveBackupFormData.append('image', resizedFile);
            driveBackupFormData.append('recordId', recordId);
            driveBackupFormData.append('fieldName', fieldName);
            driveBackupFormData.append('slotIndex', slotIndex);
            driveBackupFormData.append('slotName', slotName);
            driveBackupFormData.append('projectCode', projectRecordId);
            driveBackupFormData.append('itemName', task ? (task.fields.시공품목 || '') : '');
            driveBackupFormData.append('projectName', (projectData.project && projectData.project.현장명) || '');
            fetch(API_DRIVE_BACKUP_URL, { method: 'POST', body: driveBackupFormData }).catch((err) => {
                console.warn('구글드라이브 백업 실패(무시하고 계속 진행):', err);
            });

            const response = await fetchWithTimeout(API_UPLOAD_URL, {
                method: 'POST',
                body: formData
            }, 40000);

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(errText || "업로드 실패");
            }

            // 2. 업로드 완료 - "업로드중" 표시만 해제 (미리보기는 그대로 유지)
            if (task && task.fields[fieldName][slotIndex]) {
                task.fields[fieldName][slotIndex].isUploading = false;
            }
            showToast(`${slotName} 업로드 완료!`);

        } catch (error) {
            console.error(error);
            showToast(`${slotName} 업로드 실패: ${error.message}`, "danger");
            // 실패 시 슬롯을 다시 비워서 재촬영할 수 있게 함
            if (task && task.fields[fieldName]) {
                delete task.fields[fieldName][slotIndex];
            }
        } finally {
            pendingUploadCount--;
            renderTasks();
        }
    }

    // 사진 삭제 (Airtable에서 해당 인덱스의 이미지 링크 제거 요청)
    window.deletePhoto = async function(recordId, fieldName, slotIndex) {
        if (!confirm("해당 사진을 삭제하시겠습니까?")) return;

        showLoading("사진 삭제하는 중...");
        try {
            const response = await fetchWithTimeout(API_SAVE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projectCode: projectRecordId,
                    recordId: recordId,
                    type: 'delete_photo',
                    fieldName: fieldName,
                    slotIndex: slotIndex
                })
            });

            if (!response.ok) throw new Error("삭제 처리 오류");
            
            // 로컬 메모리 상태에서 사진 제거 후 즉시 리렌더링
            const task = projectData.tasks.find(t => t.id === recordId);
            if (task && task.fields[fieldName]) {
                task.fields[fieldName][slotIndex] = {
                    url: "https://upload.wikimedia.org/wikipedia/commons/c/ca/1x1.png",
                    isLocal: true
                };
            }

            showToast("사진이 삭제되었습니다.");
            renderTasks();

        } catch (error) {
            console.error(error);
            showToast("삭제를 진행할 수 없습니다.", "danger");
        } finally {
            hideLoading();
        }
    };

    // 체크리스트 상태만 서버에 저장 (완료 처리는 하지 않음, 사진은 촬영 즉시 이미 저장되어 있음)
    // - 임시저장 버튼과, 카드를 확인창 없이 닫을 때(창닫기/헤더 접기) 공통으로 사용
    function persistTaskChecklist(recordId, stage, card) {
        const checkedTexts = [];
        card.querySelectorAll('.checklist-list .check-item').forEach(item => {
            const text = item.querySelector('.check-text').textContent.trim();
            const isChecked = item.classList.contains('checked');
            checkedTexts.push(`${isChecked ? '[✓]' : '[ ]'} ${text}`);
        });

        return fetchWithTimeout(API_SAVE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                projectCode: projectRecordId,
                recordId: recordId,
                type: 'save_draft',
                stage: stage,
                resultsText: card.dataset.daily === '1' ? `${날짜머리()}\n${checkedTexts.join('\n')}` : checkedTexts.join('\n')
            })
        });
    }

    // 임시저장 버튼: 로딩/토스트를 보여주며 명시적으로 저장
    window.saveTaskDraft = function(recordId, stage) {
        const card = document.querySelector(`.task-card[data-id="${recordId}"][data-stage="${stage}"]`);
        if (!card) return;

        showLoading("임시저장 중...");
        persistTaskChecklist(recordId, stage, card)
            .then(response => {
                if (!response.ok) throw new Error("임시저장 오류");
                showToast("💾 임시저장 완료!");
            })
            .catch(error => {
                console.error(error);
                showToast("임시저장에 실패했습니다. 네트워크 상태를 확인해 주세요.", "danger");
            })
            .finally(hideLoading);
    };

    // 태스크 최종 제출하기
    window.submitTask = function(recordId, stage) {
        const card = document.querySelector(`.task-card[data-id="${recordId}"][data-stage="${stage}"]`);
        if (!card) return;

        // 체크리스트 결과 파싱 수집
        const checkedTexts = [];
        card.querySelectorAll('.checklist-list .check-item').forEach(item => {
            const text = item.querySelector('.check-text').textContent.trim();
            const isChecked = item.classList.contains('checked');
            checkedTexts.push(`${isChecked ? '[✓]' : '[ ]'} ${text}`);
        });

        const 뒷정리 = card.dataset.cleanup === '1';
        const 매일 = card.dataset.daily === '1';
        const task = projectData.tasks.find(t => t.id === recordId);
        const taskFields = (task && task.fields) || {};
        const promptMessage = 뒷정리
            ? `${taskFields.시공품목 || '현장정리'}${매일 ? ' (오늘)' : ''} 끝났나요? 완료로 기록합니다.`
            : `정말로 이 ${stage} 품질 검수 보고서를 제출하시겠습니까? 제출 후에는 수정이 불가능합니다.`;

        openModal(promptMessage, async () => {
            showLoading("보고서 제출 데이터 기록 중...");
            try {
                const payload = {
                    projectCode: projectRecordId,
                    projectName: projectData.project.현장명 || "알 수 없는 현장",
                    recordId: recordId,
                    type: 'submit_task',
                    stage: stage,
                    workerName: currentWorker,
                    resultsText: 매일 ? `${날짜머리()}\n${checkedTexts.join('\n')}` : checkedTexts.join('\n')
                };
                if (뒷정리) {
                    // 누가 며칠에 했는지 남긴다 (오늘 줄이 이미 있으면 새 이름으로 바꿔 씀).
                    // 매일 반복은 완료 칸을 켜지 않는다 - 켜 두면 내일 다시 할 일로 안 뜬다.
                    const 오늘 = 오늘날짜();
                    payload.stageLabel = '뒷정리';
                    payload.daily = 매일;
                    payload.doneDates = 완료줄들(taskFields)
                        .filter(l => !(l === 오늘 || l.startsWith(오늘 + ' ')))
                        .concat(`${오늘} ${currentWorker}`)
                        .join('\n');
                }

                const response = await fetchWithTimeout(API_SAVE_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) throw new Error("서버 제출 오류");

                showToast(뒷정리 ? '🧹 뒷정리 완료!' : `${stage} 완료 보고 완료!`);

                // 사장님 12/12: 완료보고를 누르면 그 카드는 저절로 닫는다 (다시 그릴 때도 닫힌 채로)
                expandedCardIds.delete(`${recordId}-${stage}`);
                const doneBody = document.getElementById(`task-body-${recordId}-${stage}`);
                if (doneBody) doneBody.style.display = 'none';

                // 데이터 리로드 및 렌더링
                await loadProjectData(projectRecordId);

            } catch (error) {
                console.error(error);
                showToast("결과 제출에 실패했습니다. 네트워크 상태를 확인해 주세요.", "danger");
            } finally {
                hideLoading();
            }
        });
    };

    // 태스크 카드 접기 (창닫기)
    window.closeTaskCard = function(recordId, stage) {
        const cardBodyId = `task-body-${recordId}-${stage}`;
        const bodyEl = document.getElementById(cardBodyId);
        if (!bodyEl) return;
        const card = bodyEl.closest('.task-card');
        const iconEl = card.querySelector('.task-accordion-icon');

        // 확인창을 띄우는 대신, 작성 중인 체크리스트 내용을 조용히 임시저장해두고 닫음
        // (사진은 촬영 즉시 이미 서버에 저장되어 있어서 여기선 체크리스트만 저장하면 됨)
        const isCompleted = card.classList.contains('completed');
        if (!isCompleted) {
            const hasChecked = card.querySelectorAll('.checklist-list .check-item.checked').length > 0;
            const hasImage = card.querySelectorAll('.photo-slot.has-image').length > 0;
            if (hasChecked || hasImage) {
                persistTaskChecklist(recordId, stage, card);
            }
        }

        bodyEl.style.display = 'none';
        if (iconEl) { iconEl.textContent = 펼침글.열기; iconEl.classList.remove('open'); }
        
        const cardKey = `${recordId}-${stage}`;
        expandedCardIds.delete(cardKey);
    };

    // 임시 캐시 초기화 함수 (사장님 테스트용 - 로컬 캐시 및 에어테이블 내역 리셋)
    window.clearNoticeCache = async function() {
        if (!confirm("정말로 이 현장의 모든 작업 데이터(체크리스트, 사진 포함)를 초기화하시겠습니까?")) return;

        showLoading("서버 데이터 초기화 중...");
        
        try {
            // 1. 로컬 스토리지 정리
            Object.keys(localStorage).forEach(key => {
                if (key.startsWith('notice_') || key.startsWith('notice_reported_')) {
                    localStorage.removeItem(key);
                }
            });

            // 2. 현재 현장에 배정된 모든 태스크들을 순회하며 초기화 요청 전송 (Airtable 클리어)
            // Airtable 초당 요청 한도 방어를 위해 동시 요청 대신 순차 처리
            const tasks = projectData.tasks || [];
            for (const task of tasks) {
                await fetchWithTimeout(API_SAVE_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        projectCode: projectRecordId,
                        recordId: task.id,
                        type: 'reset_task'
                    })
                });
                await new Promise(r => setTimeout(r, 220));
            }

            showToast("모든 내역이 깨끗하게 초기화되었습니다!", "success");
            
            // 3. 현장 데이터 리로드
            await loadProjectData(projectRecordId);

        } catch (error) {
            console.error(error);
            showToast("초기화 처리 중 에러가 발생했습니다.", "danger");
        } finally {
            hideLoading();
        }
    };
});

