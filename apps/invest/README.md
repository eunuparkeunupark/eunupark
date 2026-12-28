# Invest $

주가 + 사건(뉴스) + 매도/관망/매수 비율을 한 화면에 보여주는 대시보드. 의존성 없음 (Node ≥ 18).

```bash
npm start          # http://localhost:3000  (Yahoo Finance 실시간 조회)
npm run demo       # 가짜 데이터로 UI 확인 (WHYINVEST_DEMO=1)
```

## 화면 / 동작
- **메인(`#/`)**: 로그아웃이거나 즐겨찾기가 없으면 검색창만 표시. 로그인 + 즐겨찾기가 있으면 그 종목들이 메인에 표시됨 (4개면 4칸, 3개면 3칸, 1개면 1칸, 5개 이상은 4개씩 ← 1 2 →). EDIT → ×로 삭제.
- **검색**: 티커·영문명·한글(예: 테슬라, 엔비디아) 입력 → 자동완성 → Enter/클릭 시 상세 화면.
- **메인 카드**: 뉴스 4개(제목 2줄) + 가격·차트 + 판정. 큰 화면에선 카드 높이 상한(400px) + 세로 가운데 정렬.
- **상세**: 사건 3개 + 차트(1D~Max, hover) + 지표 + 매도/관망/매수. 종목 pill 의 ♥ 로 즐겨찾기 추가/해제.
  로그아웃 상태에서 ♥ 누르면 Google 로그인 팝업 → 로그인 직후 그 종목이 자동 추가됨.
- 즐겨찾기는 Firestore `users/{uid}.favs` 에 계정별 저장.

## 언어 (한국어 / EN)
- 앱 안 언어 버튼 없음. 공통 Settings(`eunupark.com/settings`, `wae_lang` 쿠키·`wae:prefs` 이벤트)를 따름. 고른 적 없으면 예전 localStorage(`wi.lang`) → 브라우저 언어.
- UI 문구·날짜 형식·점수 근거 문구가 모두 전환됨.
- **한국어 선택 시 뉴스(제목·요약)는 자동 번역**. 제목에 마우스를 올리면 영어 원문 표시. 번역 실패 시 원문(영어)을 보여주고 안내 문구 표시.
- 뉴스 수집 (`lib/news.js`, 키 불필요, 출처별 실패는 무시):
  - 회사: Yahoo Finance RSS, Google 뉴스(최근 7일), Nasdaq RSS, Seeking Alpha RSS, (한국어면) Google 뉴스 한국판
  - 간접: 경쟁사(AI가 고른 주요 경쟁사, 24시간 캐시), 업계(Yahoo 업종 + 업계 키워드), 거시(연준·물가·금리·관세·증시, 10분 캐시)
  - 회사 뉴스 최대 25 + 간접 최대 15건을 AI에 보내고, 직접 언급이 없어도 주가에 영향 줄 만한 것만 남김. 카드에 `경쟁사 / 업계 / 거시` 표시.
  - AI 키가 없으면 간접 뉴스는 쓰지 않음(키워드 분류로는 영향 판단 불가).
- 뉴스 처리 (서버에서 실행):
  1. **AI 사건 요약** (`lib/digest.js`, `ANTHROPIC_API_KEY` 또는 `OPENAI_API_KEY` 필요. 둘 다 있으면 Claude 우선. OpenAI 모델은 `OPENAI_MODEL`, 기본 `gpt-4o-mini`): 최근 뉴스 10건을 Claude(`claude-opus-5-5`, effort low, `WHYINVEST_MODEL` 로 변경 가능)가 선택 언어로 "사건 제목 + 한 줄 요약 + 호재/악재 점수(-1~1)"로 정리. 종목과 무관한 기사는 제외. 이 점수가 매도/관망/매수 계산의 뉴스 점수로 쓰임. 결과는 인스턴스 메모리에 30분 캐시.
  2. 키가 없거나 실패: 키워드 분류 + 요약은 첫 문장만 + (한국어면) Google 번역 **비공식** 엔드포인트(`lib/translate.js`, 호출 제한·차단 가능).
  3. 다 실패 → 원문. 상세 화면 안내 문구에 이유 표시.
- Vercel: Project Settings → Environment Variables 에 `ANTHROPIC_API_KEY` 추가 후 Redeploy. 키는 서버에서만 사용되고 브라우저로 나가지 않음.
- 사건 배지 영어 표기: ▼ 악재 / – 중립 / ▲ 호재.

## Firebase 설정 (로그인 · 즐겨찾기 저장)
설정 전에는 로그인 버튼이 안내 토스트만 띄우고, 검색·상세 조회는 정상 동작.
1. https://console.firebase.google.com → 프로젝트 생성(**기존 프로젝트와 별도 권장**).
2. Build → Authentication → 시작 → Sign-in method → **Google** 사용 설정.
3. Authentication → Settings → **Authorized domains** 에 배포 도메인 추가 (예: `whyinvest-seven.vercel.app`; `localhost` 는 기본 포함).
4. Build → Firestore Database → 데이터베이스 만들기.
5. Firestore → 규칙에 `firestore.rules` 내용 붙여넣기 후 게시.
   - ⚠ 다른 앱(예: whyhot)과 같은 Firebase 프로젝트를 쓰면 규칙 **전체 덮어쓰기 금지**. 기존 규칙에 `match /users/{uid} { ... }` 블록만 추가.
6. 프로젝트 설정 → 내 앱 → 웹 앱(</>) 추가 → `apiKey, authDomain, projectId, appId` 를 `public/firebase-config.js` 에 입력 후 commit/push (웹 config 는 비밀값 아님).

## 데이터
| 항목 | 출처 |
|---|---|
| 가격·차트·52주 | Yahoo `v8/finance/chart` (비공식) |
| 시총·P/E·배당 | Yahoo `v7/finance/quote` (crumb 필요, 실패 시 `-`) |
| 사건 | Yahoo Finance RSS 헤드라인 (영어 원문) |

Yahoo 조회가 실패(차단·오프라인)하면 **DEMO 데이터로 폴백**하고 화면 상단에 노란 배너 표시. 존재하지 않는 티커는 404.

## 판단 로직 (`lib/analyze.js`)
점수 S(−1~+1) = 뉴스 45% + 모멘텀 30%(1개월 60%·당일 40%) + 52주 범위 위치 15% + P/E 구간 10%
(없는 항목은 가중치 재정규화) → softmax(buy=+2.2S, sell=−2.2S, hold=0.35) → %.
범위(`lo~hi`)는 이항 표준오차 기반, 뉴스 건수가 적을수록 넓어짐. 종합 판단 = 중간값 최대 칸.

한계: 키워드 사전 분류(맥락·반어 못 읽음), 백테스트 없음, 투자 조언 아님.

## 구조
```
local-server.js  로컬 실행용 정적 파일 + /api/stock, /api/chart (45초 캐시)
lib/yahoo.js     Yahoo 클라이언트
lib/analyze.js   뉴스 분류 + 비율 계산
lib/stock.js     raw → 응답 조립
lib/demo.js      데모 데이터 (시드 난수)
lib/alias.js     한글/별칭 → 티커 검색 사전
lib/translate.js 뉴스 번역 (Claude → Google 비공식 → 원문)
public/          index.html, style.css, app.js (바닐라 JS, SVG 차트), auth.js (Firebase), firebase-config.js
api/             Vercel 서버리스 함수 (stock, chart, search)
firestore.rules  Firestore 보안 규칙
```

## Vercel 배포
- 정적 화면은 `public/`, API 는 `api/stock.js`·`api/chart.js` (서버리스 함수, 로직은 `lib/service.js` 공유).
- 프로젝트 설정: Framework Preset `Other`, Build Command 비움. 환경변수 필수 없음.
- `WHYINVEST_DEMO=1` 환경변수를 넣으면 배포본도 가짜 데이터 모드.
- 서버리스는 인스턴스마다 메모리 캐시가 따로라서 DEMO 폴백 시 차트 범위 전환 값이 인스턴스 간 어긋날 수 있음.

## 뉴스 저장 · 미리 수집 (v2)
- 사건은 `events/{SYMBOL}` (Firestore) 에 누적. 새 기사만 AI 로 정리(한/영 동시), 같은 사건이면 기사 수만 증가. 14일 지난 사건 정리.
- 조회 시 저장본이 1시간 넘게 오래되면 그 자리에서 갱신. `api/cron-news.js` 가 즐겨찾기 종목 전체를 미리 갱신.
  - Vercel Cron: 하루 1회(21:00 UTC). 매시간은 `.github/workflows/cron-news.yml`(저장소 시크릿 `CRON_SECRET`, `SITE_URL`).
- 환경변수: `FIREBASE_SERVICE_ACCOUNT`(서비스 계정 JSON 원문 또는 base64, 없으면 메모리 모드), `CRON_SECRET`, `OPENAI_MODEL`(기본 `gpt-5.4-mini`), `SEC_USER_AGENT`.
- SEC EDGAR 공시(8-K/10-Q/10-K, 최근 14일) 포함.

## 판정 v2 (`lib/analyze.js`)
- 뉴스 35% (범주 가중 회사1.0/경쟁사0.6/업계0.5/거시0.4 × 최신성 × 기사 수, 건수 수축) · 추세 30% (변동성 보정 1·3개월 수익 + 50/200일선, 52주 고점 근처 약세 감점) · 애널리스트 20% (목표가 상승여력 + 평균 의견, 3명 이상) · 밸류 15% (trailing/forward PE 이익 성장).
- 신뢰도 = 데이터 충실도² × 요인 일치도 → 범위 폭. 직전 판정과 차이 5%p 미만이면 판정 유지.
- `node scripts/backtest.js TSLA AAPL` — 추세 요인만 5년 백테스트(로컬 PC). 뉴스 요인은 과거 데이터 없어 검증 불가.

## 화면 (v2)
- 메인 카드 위 요약줄: 판정 · 신뢰도 · 핵심 쟁점 한 줄(AI) · 뉴스 업데이트 시각. (헤더의 장 개장/마감 문구는 제거됨. 모의투자 주문 패널에만 장 상태 표시.)
- 뉴스 카드: NEW(24시간 내 첫 등장) · 범주 · 영향 크기 막대, 마우스 올리면 설명 + `n시간 전 · 기사 n건 · 출처`.
- 상세: 사건 전체 목록 + 범주 필터 + 영향순/최신순, 1D·5D·1M 차트에 사건 점, ET/KST 전환, 요인별 기여 막대.
- EDIT 모드에서 카드 드래그로 순서 변경. 다크 모드(시스템 설정), 모바일 레이아웃.
- 진단(모두 `Authorization: Bearer <CRON_SECRET>` 헤더가 있어야 자세히 나온다. 없으면 `ok`·`paper.ready` 만): `/api/health?test=1`, 종목별 수집 현황 `/api/health?symbol=TSLA`(출처별 건수 → 0건 출처 정리 판단용).

## 국장 (코스피·코스닥)
- 심볼: Yahoo 형식 `005930.KS`(코스피), `247540.KQ`(코스닥). 검색창에 한글명("삼성")·종목코드("005930") 입력.
- 종목 목록: KRX KIND 상장법인 목록(키 불필요, EUC-KR) 하루 1회 → Firestore `meta/krx`. 코넥스 제외. 실패 시 6자리 코드로 코스피/코스닥 두 후보 제시.
- 뉴스: Google 뉴스 한국판(회사·주가·경쟁사·업계) + Google 뉴스 영문 + Yahoo + 한국 거시(기준금리·환율·코스피) + 미국 거시 일부.
- 공시: OpenDART (`DART_API_KEY`, opendart.fss.or.kr 무료 발급). 종목코드→고유번호 매핑 7일 캐시(`meta/dartmap`), 최근 14일 공시. 키 없으면 공시만 빠짐.
- 화면: 원화는 소수점 없이 표시, `KOSPI: 삼성전자 005930`, 1D 차트 09:00–15:30, 헤더에 미국장·국장 상태(휴장일 미반영).
- 진단: `/api/health?test=1` 의 `test.krx.count`(목록 건수), `test.dart`(공시 시험).

## AI 사용 구조 (Claude Haiku 5.5 전부)
- **종목 분석·뉴스**: 그날(KST) 처음 검색한 사람이 갱신(수십 초) → Firestore 저장 → 그날 다음 사람들은 저장본만 사용(AI 호출 0). 다음 날 처음 검색하면 다시 갱신. 저장본이 어제 것이면 어제 결과를 먼저 보여주고 뒤에서 갱신.
- **중요 사건(?)**: 매일 06:00 KST(미국)·06:10 KST(한국) Vercel Cron 이 생성 → 하루 유지.
- 심층 판단·매시간 갱신·종목 cron 은 없음. 그 외 AI 호출 없음(경쟁사 목록 = 종목당 7일 1회, 뉴스 정리 안에 포함되는 보조 호출).
- 모델: `WHYINVEST_MODEL`(기본 `claude-haiku-5-5`, `ANTHROPIC_API_KEY` 사용). Claude 키가 없으면 OpenAI(`OPENAI_NEWS_MODEL`).
- 안전장치: 하루 AI 호출 상한 `AI_DAILY_CALL_CAP`(기본 300, 초과 시 그날 AI 중단·저장본 계속 표시). `/api/health` 의 `aiUsage` 에 오늘 호출 수(작업별).
- 가격 화면: 시세·차트는 `/api/quote` 로 먼저, 뉴스·판정은 `/api/stock` 로(브라우저 localStorage 즉시 표시).

## ? 화면: 중요 사건 → 영향 업종·기업
- 왼쪽 위 `♥ | ?` 로 즐겨찾기 ↔ 중요 사건 전환, `US | KR | MIX` 로 시장 필터(사건·즐겨찾기 둘 다, localStorage 저장).
- 시장별 Google 뉴스 비즈니스 헤드라인 + 거시 검색(최근 1주) → AI(뉴스 모델, 하루 1회·시장당 최대 2회)가 사건 ≤6, 업종 ≤3, 기업 ≤6 선정 → `issues/{US|KR}` 저장(KST 날짜 바뀌면 백그라운드 재생성).
- 기업 검증: 한국은 KRX 목록, 미국은 Yahoo 시세 조회 성공 시만 표시(없는 티커 제거).
- 숫자: 사건 이후 거래일 종가가 있으면 **실제 등락률 범위**, 없으면 AI 추정 범위에 `예상` 표시. 기업 버튼 색 진하기 = |실제 등락률|(예상이면 |영향|).
- 카드 클릭 → 자세히(설명·근거 기사·업종별 기업 최대 6개+등락률), 기업 버튼 → 종목 상세.
- API: `/api/issues?market=US|KR|MIX&lang=ko|en`, 진단 `/api/health` 의 `issues`.

## 중요 사건(?) 매일 미리 생성
- Vercel Cron(vercel.json): `/api/cron-issues?market=US` 06:00 KST, `?market=KR` 06:10 KST (UTC 21:00 / 21:10) + `/api/cron-news` 06:00 KST. **Vercel 환경변수 `CRON_SECRET`(아무 긴 무작위 문자열) 필수** — 없으면 401 로 거절됨.
- 사용자가 들어왔을 때 오늘 목록이 없으면 이전 목록을 바로 보여주고 뒤에서 생성(시장별 독립, 한쪽 실패해도 다른 쪽 표시).
- 생성: 출력 한도 32,000토큰, 추론 low, 기업 업종당 ≤5. 잘리면(`max_tokens`) 사건 3개로 줄여 자동 재시도. 실패 후 15분 대기, 하루 최대 3회, Firestore `lock` 으로 동시 생성 방지.
- 진단: `/api/health` 의 `issues.US|KR` (`count`, `ms`, `reduced`, `error`, `errorAt`).

## 디자인 (Study 디자인 시스템)
- `public/style.css` 맨 위 `:root` 토큰만 사용: 색(중립 + 포인트 초록 `--accent`(#6cc373, 로고 `$` 박스색) + 상태색 ok/bad/warn/info), 글자 5단계(12/14/16/20/28), 둥글기 4종(8/12/16/pill), 간격 4의 배수.
- 로고: 공통 규격 텍스트 로고(Outfit). 탭 아이콘 `public/favicon.svg`·`apple-touch-icon.png` 은 `scripts/make-icons.py` 로 만든다.
- 부품: `.btn`(알약·흰 바탕·테두리, primary=검정), `.pillgroup`(고르는 선택지: 시장·기간·뉴스 필터·페이지), `.seg`(화면 전환: ♥/?), `.card`, 배지(원 안 글자).
- 의미색(초록/빨강/주황)은 상태(상·악, 매수·매도, 신뢰도)에만 사용. 읽는 글(뉴스 설명·이슈 요약)은 Noto Serif.
- 다크 모드는 디자인 규칙에 없어 제거함.

## 모의투자 (`lib/paper.js`, `api/paper.js`)
- 로고 오른쪽 검정 스위치 "모의" → `#/paper`(계좌) / 검색한 종목은 `#/paper/s/SYM`(상세 + 주문 패널). 다시 누르면 일반 화면.
- 로그인 필수. 시작 재산은 직접 입력(10,000원 ~ 1,000억 원), 재설정하면 보유·거래 내역 모두 지움.
- 원화 계좌 하나. 미국 주식은 Yahoo `KRW=X` 실시간 환율로 원화 환산(60초 캐시).
- 체결은 서버에서만: 서버가 Yahoo 1D 시세와 장 상태를 다시 받아 정규장(`REGULAR`)일 때만 그 가격으로 즉시 체결. 장외·휴장은 거부. 정수 수량만.
- 수수료·세금(간단 반영): 국내 매매 수수료 0.015%(가정), 국내 매도 증권거래세 0.20%(코스피 0.05% + 농어촌특별세 0.15%, 코스닥 0.20%), 미국 수수료 0(가정).
  - 출처: 증권거래세법 + 시행령 제5조 (https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EC%A6%9D%EA%B6%8C%EA%B1%B0%EB%9E%98%EC%84%B8%EB%B2%95), 정책브리핑 (https://korea.kr/news/policyNewsView.do?newsId=148910029).
- 저장: Firestore `invest_paper/{uid}` (Admin SDK 전용 = 클라이언트 규칙 없음 → 클라이언트 직접 접근 거부). 거래 내역 최근 300건.
- API: `GET /api/paper` (계좌), `POST /api/paper` `{action:'reset', capital}` / `{action:'order', side:'buy'|'sell', symbol, qty}`. 헤더 `Authorization: Bearer <Firebase ID 토큰>`.
- 서버 준비 상태: `/api/health` 의 `paper.ready` (Firestore 연결 시 true).
- 로컬 테스트: `WHYINVEST_DEV_AUTH=1` + 메모리 저장소일 때만 토큰 `dev:<uid>` 허용.
