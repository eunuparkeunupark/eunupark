# auth — WAE SSO (auth.eunupark.com)

`*.eunupark.com` 전체가 하나의 로그인 세션을 공유한다. Firebase Auth(Google)로 로그인하고,
서버가 `Domain=.eunupark.com` 세션 쿠키(`why_session`, HttpOnly·Secure·SameSite=Lax, 14일)를 발급한다. 쓰는 동안은 `/api/session` 이 하루에 한 번쯤 새 쿠키로 바꿔 준다(`lib/renew.js`, 처음 로그인부터 1년까지).

## 흐름
1. 서비스가 로드되면 `GET https://auth.eunupark.com/api/session` (credentials: include).
2. 세션이 있으면 `{ user, customToken }` → 서비스가 `signInWithCustomToken`. Firestore 규칙의 `request.auth.uid`가 그대로 동작한다.
3. 세션이 없으면 `goLogin()` → `auth.eunupark.com/login?return=<현재 URL>` → Google 로그인 → 쿠키 발급 → return URL 로 복귀.

로그인 UI(팝업)는 이 앱에만 있다. 서비스들은 `signInWithPopup` 을 쓰지 않는다.

## 엔드포인트
| | | |
|---|---|---|
| `GET /api/session` | CORS(*.eunupark.com) | 세션 확인, `customToken` 발급. `?return=` 을 주면 검증된 `redirect` 도 반환 |
| `POST /api/sessionLogin` | auth origin 만 | ID 토큰 → 세션 쿠키. 5분 이내 로그인만 허용. `{redirect}` 반환 |
| `POST /api/logout` | CORS(*.eunupark.com) | 쿠키 삭제. `{everywhere:true}` 면 refresh token 폐기(모든 기기 로그아웃) |
| `GET /api/config` | 공개 | 로그인 페이지용 Firebase 웹 설정 |
| `GET /api/members` | 관리자 + eunupark.com | 가입자 목록(정지/밴 상태 포함) |
| `POST /api/memberStatus` | 관리자 + eunupark.com | `{uid, action:'ban'\|'suspend'\|'clear', reason, hours}` — 정지·밴·해제 |
| `POST /api/record?p=<경로>` | CORS(*.eunupark.com) | 로그인한 사람의 서비스 이용 기록 남기기(`client.js` 가 알아서 부름) |
| `GET /api/record?uid=&before=` | 관리자 + admin.eunupark.com | 이용 기록 최신순 100줄, `next` 로 다음 쪽 |
| `GET /api/authorize?return=` | 최상위 이동 | 외부 도메인용. 세션이 있으면 `return#sso_code=<코드>` 로 302, 없으면 로그인 후 복귀 |
| `POST /api/exchange` | 허용 도메인(쿠키 없음) | 코드 → 커스텀 토큰(1회용, 30초, 발급 대상 origin 에서만) |
| `/client.js` | 공개 | 서비스용 클라이언트(`fetchSession`, `goLogin`, `logout`, `authorizeUrl`, `takeCodeFromHash`, `exchangeCode`) |

## 보안 규칙
- **return URL**: `new URL()` 로 파싱한 hostname 만 본다. `https` + `eunupark.com` 또는 그 하위 도메인, 자격증명·비표준 포트·공백/제어문자/백슬래시 금지. 위반 시 `https://eunupark.com/` 로 보낸다 (`lib/returnUrl.js`, `test/returnUrl.test.js`).
- 토큰은 URL 에 싣지 않는다. 쿠키는 JS 에서 읽을 수 없다.
- CORS 는 Origin 이 `*.eunupark.com` 일 때만 그 origin 을 반사하고 `credentials` 를 허용한다. `*` 는 쓰지 않는다.
- 같은 사이트의 형제 서브도메인에도 쿠키가 붙으므로 상태 변경(POST)은 Origin 을 검증한다. `sessionLogin` 은 auth origin 만 허용.
- 한계: 쿠키가 모든 `*.eunupark.com` 에 전송된다. 사용하지 않는 서브도메인/DNS 레코드(dangling)를 정리해야 한다. Vercel 프리뷰(`*.vercel.app`)와 localhost 는 SSO 대상이 아니다.

## 외부 도메인 연동 (예: whyhot.net)
쿠키는 다른 도메인에 보낼 수 없으므로 **코드 교환** 방식을 쓴다. `EXTRA_ALLOWED_DOMAINS` 에 등록한 호스트만 대상이다.
1. 서비스가 `/api/authorize?return=<자기 URL>` 로 이동 → 세션이 있으면 로그인 화면 없이 바로 돌아온다.
2. 돌아오는 URL 의 fragment 에 32바이트 난수 코드(`#sso_code=`, 서버 로그/Referer 에 안 남음). DB 에는 SHA-256 해시만 저장(`ssoCodes` 컬렉션, Admin SDK 전용 — 클라이언트 규칙은 기본 거부).
3. 서비스가 `/api/exchange` 로 코드를 보내 커스텀 토큰을 받고 Firebase 에 로그인. 코드는 30초, 1회용이며 어떤 실패에서도 폐기된다.
- 쿠키 기반 엔드포인트(`/api/session`, `/api/logout`)의 CORS 는 이 목록과 무관하게 `*.eunupark.com` 만 허용한다. 로그인 페이지의 `return` 도 마찬가지다(이 목록은 `/api/authorize` 에서만 쓰인다).
- 한계: 로그아웃은 연동되지 않는다(해당 도메인에서만 로그아웃). 페이지를 열 때 자동으로 로그인 확인은 하지 않고, 로그인 버튼을 눌렀을 때만 인증 서버로 이동한다.
- 선택: Firestore 콘솔 → TTL 정책에서 `ssoCodes` 의 `expireAt` 필드를 지정하면 쓰이지 않은 만료 코드가 자동 삭제된다.

## 환경변수 (Vercel → Settings → Environment Variables)
| 이름 | 값 |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | 서비스 계정 JSON 을 base64 로 인코딩한 값 (**시크릿**. 커밋·채팅 공유 금지) |
| `FIREBASE_WEB_CONFIG` | Firebase 웹 앱 설정 JSON 문자열 (`{"apiKey":"…","authDomain":"…","projectId":"…","appId":"…"}`) |
| `COOKIE_DOMAIN` | 생략 시 `.eunupark.com` |
| `AUTH_ORIGIN` | 생략 시 `https://auth.eunupark.com` |
| `EXTRA_ALLOWED_DOMAINS` | 코드 교환으로 연동할 외부 도메인의 정확한 호스트, 쉼표로 구분 (예: `whyhot.net`). 기본값 없음. 와일드카드·`eunupark.com` 하위는 무시된다 |
| `ALLOW_LOCALHOST` | 로컬 개발에서만 `1`. 프리뷰/운영에서는 설정하지 않는다 |

## 새 Firebase 프로젝트 만들기 (콘솔에서)
1. Firebase 콘솔 → 프로젝트 추가 (예: `wae-prod`).
2. Authentication → 시작하기 → Sign-in method → **Google** 사용 설정.
3. Authentication → Settings → **승인된 도메인**에 `auth.eunupark.com` 추가 (`localhost` 는 기본 포함).
4. 프로젝트 설정 → 일반 → **웹 앱 추가** → 나오는 `firebaseConfig` 를 `FIREBASE_WEB_CONFIG` 로.
5. 프로젝트 설정 → 서비스 계정 → **새 비공개 키 생성** → JSON 을 `base64 -w0 key.json` 으로 인코딩해 `FIREBASE_SERVICE_ACCOUNT` 로 (키 파일은 저장소에 넣지 말고 사용 후 삭제).
6. Firestore Database 생성 (운영 모드, 리전은 `asia-northeast3` 서울 권장).
7. Vercel 에 `auth` 프로젝트 생성: Root Directory `apps/auth`, 도메인 `auth.eunupark.com`.

## 개발
```bash
cd apps/auth
npm install
npm test
```
