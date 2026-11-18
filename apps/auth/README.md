# auth — WAE SSO (auth.eunupark.com)

`*.eunupark.com` 전체가 하나의 로그인 세션을 공유한다. Firebase Auth(Google)로 로그인하고,
서버가 `Domain=.eunupark.com` 세션 쿠키(`why_session`, HttpOnly·Secure·SameSite=Lax, 5일)를 발급한다.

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
| `/client.js` | 공개 | 서비스용 클라이언트(`fetchSession`, `goLogin`, `logout`) |

## 보안 규칙
- **return URL**: `new URL()` 로 파싱한 hostname 만 본다. `https` + `eunupark.com` 또는 그 하위 도메인, 자격증명·비표준 포트·공백/제어문자/백슬래시 금지. 위반 시 `https://eunupark.com/` 로 보낸다 (`lib/returnUrl.js`, `test/returnUrl.test.js`).
- 토큰은 URL 에 싣지 않는다. 쿠키는 JS 에서 읽을 수 없다.
- CORS 는 Origin 이 `*.eunupark.com` 일 때만 그 origin 을 반사하고 `credentials` 를 허용한다. `*` 는 쓰지 않는다.
- 같은 사이트의 형제 서브도메인에도 쿠키가 붙으므로 상태 변경(POST)은 Origin 을 검증한다. `sessionLogin` 은 auth origin 만 허용.
- 한계: 쿠키가 모든 `*.eunupark.com` 에 전송된다. 사용하지 않는 서브도메인/DNS 레코드(dangling)를 정리해야 한다. Vercel 프리뷰(`*.vercel.app`)와 localhost 는 SSO 대상이 아니다.

## 환경변수 (Vercel → Settings → Environment Variables)
| 이름 | 값 |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | 서비스 계정 JSON 을 base64 로 인코딩한 값 (**시크릿**. 커밋·채팅 공유 금지) |
| `FIREBASE_WEB_CONFIG` | Firebase 웹 앱 설정 JSON 문자열 (`{"apiKey":"…","authDomain":"…","projectId":"…","appId":"…"}`) |
| `COOKIE_DOMAIN` | 생략 시 `.eunupark.com` |
| `AUTH_ORIGIN` | 생략 시 `https://auth.eunupark.com` |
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
