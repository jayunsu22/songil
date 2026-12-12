# songil — 세션 공통 메모

## 노트북 카톡 프로그램(kakao_reader) 업데이트 파일
- 여러 세션이 kakao_reader 를 고친다. 다른 세션은 `kakao-reader` 가지에 올린다 (2026-11-13 사장님이 두 세션 것을 합친 zip 을 보내 확인함).
- 업데이트 zip 을 만들기 전에 꼭 `git fetch origin` 후 `origin/kakao-reader` 와 `origin/main` 을 지금 가지에 합친다 — 한쪽 것만 묶으면 다른 세션 기능(사장님 말투 tone.py, 뜻 모르면 답장 안 함 등)이 노트북에서 빠진다.
- zip: `kakao_reader/` 폴더째, test_*.py · __pycache__ · config.json 은 빼고, `version.txt` 첫 줄을 날짜_시각(예 1113_1233)으로 올린다. 파일 이름 `kakao_reader_YYYYMMDD_HHMM_pc.zip`.
- test_assist/autoread/chatlist/kakao_window/reader 는 윈도우(ctypes.windll) 전용이라 리눅스에서 실패하는 게 정상.

## n8n
- `n8n/*/workflow.json` 은 `node n8n/<이름>/build.js > n8n/<이름>/workflow.json` 로 만든다. 합칠 때 충돌나면 build.js 로 다시 만든다.
- 살아 있는 n8n 코드가 저장소와 다를 수 있다 — 고치기 전에 살아 있는 것을 읽는다.

## 사장님 규칙 (꼭 지킬 것)
- 답은 늘 한글로, 쉬운 말로.
- 잔금 요청·입금 확인은 자동으로 하지 않는다 — 사장님이 직접 (돈 얘기는 예민함).
- 시스템 2중창은 1분견적에 넣지 않는다.
- API 키·비밀번호는 채팅에 받지도 쓰지도 않는다. 사장님 열쇠가 필요한 시험은 n8n 안의 '사장님 열쇠' 자격증명(Tm4pgTszEk1zUiQ8)을 쓰는 임시 흐름으로 하고 바로 지운다.
- 커밋·코드에 AI 모델 이름을 적지 않는다.
- 업체 카톡·문자 상황을 사장님 카톡(kakao-me)으로 보내지 않는다 (12/12) — 오늘 할 일 같은 업무 진행만. n8n 카톡_알림 '할일이면 카톡도' 노드는 맨 앞 return [] 로 꺼 둠.

## 배포
- sitenote(GitHub Pages): 고친 파일의 `?v=` 를 index.html 과 sw.js FILES 둘 다 올리고 sw.js CACHE 도 올린다.
- songil(Netlify): 고친 js 를 부르는 html 의 `?v=` 를 올린다 (기사 앱 worker/index.html 등).
- 올리기: 커밋 → `git fetch origin && git merge origin/main` → `git push origin HEAD:main` (+ 작업 가지) → curl 로 새 ?v= 가 사이트에 떴는지 확인.
- owner-key.js 는 sitenote·songil 두 곳에 복사본 — OWNER_PATHS 를 바꾸면 둘 다.

## 기능 메모 (12월)
- 견적 메모: 견적서 창 메모 한 칸, 기본 🔒나만 / 👀업체도. n8n 현장견적_메모(pro-quote-memo), Airtable 발행 표 메모·메모_나만. quote_view 에서 나만 메모는 사장님 열쇠 있는 기기에만, '추가 견적 받기' 위에.
- 비번 칸: 카톡_비서(n8n/kakao_assist) 결과정리가 AI 칸 선택을 다시 확인 — 비번 바로 앞 말(공동현관·세대…)이 우선, 현장 호수로 시작하는 비번(4102#…)은 공동현관, 구분 없는 비번 두 개는 안 넣고 알림 (12/12 송도 에듀포레 4102호에서 서로 바뀌어 들어간 일).
- 앱 현장 칸을 서버에서 바꿀 때는 Airtable 이 아니라 우편함(n8n 현장관리_빈칸 site-fill)에 kind:'field' 로 넣는다 — 원본은 폰 앱이고 앱을 열면 들어간다.
- 공지 문자 예약: 앱 📢 공지 문자 [⏰ 예약해서 보내기] → n8n 공지_예약(n8n/notice_schedule, notice-schedule) 이 저장, 1분마다 film-order(sendTo) 로 사장님 폰 문자. 받는 사람은 예약 때 고정.
- 기사 앱(worker/app.js): 완료보고 제출되면 그 카드 저절로 닫힘.
- 문 모양 난이도(quote_shapes.js, 12/13): 방문견적 문 품목에 모양(민자1.0/판넬문1.3/세로홈1.5, 임시 배율) → 난이도로 들어감, 난이도 목록 1.0~2.0. 처음 고른 모양은 모양 없는 다른 문 품목에 깔림(고정 금액 줄은 빼고). 견적서는 모양 탭(업체 화면에서만 금액 바뀜, 문의하면 '모양 세로홈 → 민자' 알림), 근거 글, 사진 없는 문은 같은 모양 문 사진(근거사진), [모양이 달라요 · 사진 보내기]=문자. 같은 날 가구(붙박이장·신발장·수납장·냉장고장)·싱크대·화장대(민자1.0/손잡이홈1.2/판넬1.3/세로홈1.5)·샤시(일반1.0/단차 많음1.2/격자창1.5)까지. 몰딩·걸레받이(평몰딩1.0/계단1.2/곡선1.4), 벽(평면1.0/모서리 많음1.2/굴곡1.5), 나머지 전부 기타(보통1.0/손 많이 감1.2/아주 많이 감1.5). 깔기는 같은 분류끼리(기타는 안 깖).
