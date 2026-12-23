# EP (Eunu Park 서비스 모노레포)

`*.eunupark.com`에서 돌아가는 서비스들을 한 저장소에 모아 둔 곳이다. 앱마다 Vercel 프로젝트가 따로 있고 Root Directory가 `apps/<name>`이다.

| 앱 | 폴더 | 도메인 | 형태 |
|---|---|---|---|
| auth (SSO 서버) | `apps/auth` | auth.eunupark.com | Vercel Functions + 정적 로그인 |
| services (Vercel 프로젝트 `why`) | `apps/services` | eunupark.com (`/`, `/settings`; 옛 `/admin` 은 admin. 으로 리다이렉트) | 정적. 메인 + 설정 |
| admin | `apps/admin` | admin.eunupark.com (`/manage`, `/plan`, `/world`) | 정적. 관리자 화면(Manage 가입자·정지/밴, Plan 서비스 구조 편집기 `editor/` iframe, World = EP World 방문 기록) |
| memo | `apps/memo` | memo.eunupark.com (옛 whymemo. 도 연결됨) | 정적 단일 HTML. 구글 독스식 문서 편집기 → `.claude/rules/memo.md` |
| hot | `apps/hot` | whyhot.eunupark.com (whyhot.net은 리다이렉트) | Vite + React + `/api` |
| study | `apps/study` | study.eunupark.com (옛 whystudy. 도 연결됨) | Vite + React + TS + `/api`, Python `tools/` |
| invest | `apps/invest` | invest.eunupark.com (옛 whyinvest. 도 연결됨) | Node `/api` + 정적 `public/` + 크론 |
| home (Vercel 프로젝트 `whypin`, 옛 이름 Pin) | `apps/home` | (home).eunupark.com | Vite + React. 북마크 보드 |
| connect | `apps/connect` | connect.eunupark.com (옛 whyconnect. 도 연결됨) | 정적 ES 모듈. SNS(사진·영상·음악·글). 데이터는 옛 Diary 의 `diary_*` → `.claude/rules/connect.md` |
| games (표시 이름 Games, 게임 이름에 Why 없음) | `apps/games` | games.eunupark.com (옛 whygames. 도 연결됨) | 정적. 공용 `shared/whygames.js`, 로그인 게이트 없음 → `.claude/rules/games.md` |
| studio (EP Studio) | `apps/studio` | studio.eunupark.com (Vercel 프로젝트 `studio`, Root Directory `apps/studio`) | Design·Video·Music·Photo·House 를 한 앱으로 합친 곳(도구마다 하위 폴더) → `.claude/rules/studio.md` |
| studio/design (Design) | `apps/studio/design` | studio.eunupark.com/design/ | 정적 단일 HTML 디자인 편집기 → `.claude/rules/studio-design.md` |
| studio/video (Video) | `apps/studio/video` | studio.eunupark.com/video/ (`/api/subs` 는 `apps/studio/api/subs.js`) | 정적 단일 HTML 영상 편집기 → `.claude/rules/studio-video.md` |
| studio/music (Music) | `apps/studio/music` | studio.eunupark.com/music/ | 정적 단일 HTML 작곡 앱 → `.claude/rules/studio-music.md` |
| studio/photo (Photo, 옛 Image Edit) | `apps/studio/photo` | studio.eunupark.com/photo/ | 정적 단일 HTML 사진 보정 앱 → `.claude/rules/studio-photo.md` |
| studio/house (House) | `apps/studio/house` | studio.eunupark.com/house/ | 정적 HTML + ES 모듈(three.js) 집 도면 편집기 → `.claude/rules/studio-house.md` |
| fitness (Fitness) | `apps/fitness` | fitness.eunupark.com | 정적 단일 HTML + `/api/plan`. AI 운동 분할 → `.claude/rules/fitness.md` |
| group (Group) | `apps/group` | group.eunupark.com | 정적 HTML + ES 모듈. 채널 채팅·통화·달력 → `.claude/rules/group.md` |
| world (World, EP World) | `apps/world` | world.eunupark.com | 정적 HTML + ES 모듈(three.js). 3D 공원 게임 → `.claude/rules/world.md` |
| lightworld (Light World) | `apps/lightworld` | lightworld.eunupark.com | 정적 HTML + ES 모듈(캔버스 2D). EP World 의 가벼운 2D 판 → `.claude/rules/lightworld.md` |
| chill (EP Chill) | `apps/chill` | chill.eunupark.com | 정적 HTML + ES 모듈. 영상 통화 방 + 파티 게임 → `.claude/rules/chill.md` |
| tbh (TBH) | `apps/tbh` | tbh.eunupark.com/user/`<handle>` (지금은 `eunupark` 하나, `/` 는 여기로 넘김) | 정적 HTML + ES 모듈. 익명 의견 게시판 → `.claude/rules/tbh.md` |

앱마다 자세한 동작·규칙은 `.claude/rules/<앱>.md` 에 있다(그 앱 폴더의 파일을 읽을 때 자동으로 불러온다). **앱을 고치면 그 파일을 고치고, 이 파일에는 모든 앱에 걸친 것만 둔다.**

코드에 남은 `wae` 이름(`packages/wae-ui`, 앱 안의 `wae/`, `wae_lang` 쿠키, `wae:prefs` 이벤트, Firestore `wae_members`·`wae_prefs`·`wae_plan`, localStorage `wae_sso_profile`)은 옛 서비스 이름이지만 **저장된 데이터·로그인과 이어져 있어 바꾸지 않는다**. 화면에 보이는 글자에는 쓰지 않는다.

## 반드시 지킬 것 (실제로 사고가 났던 것들)

### Firebase는 프로젝트 하나
- 모든 앱이 Firebase 프로젝트 **`whyhot-60910`** 하나를 쓴다. 새 Firebase 프로젝트를 만들지 않는다(계정 한도에 걸린다).
- **컬렉션 이름은 앱 접두사를 붙인다**: `invest_users`, `pin_users`, `connect_posts`, `games_parties` … 공용 이름(`users/{uid}` 문서, `posts`, `parties`)을 새로 쓰지 않는다. 예전에 세 앱이 `users/{uid}`를 서로 다른 구조로 덮어썼다.
  - home 앱은 예전 이름(Pin)의 컬렉션 `pin_users`와 localStorage 키 `pinit:*`를 그대로 쓴다(이름을 바꾸면 저장된 북마크가 사라진다). 바꾸지 말 것.
  - 예외(기존): whymemo `users/{uid}/memos/*`, whystudy `users/{uid}/*` 하위 컬렉션과 `bank`/`figs`/`figures`, whyhot `keywordReactions`/`dailyTrends`/`searchEvents`.
- **게시하는 규칙 파일은 `firebase/firestore.rules` 하나뿐**이다. 앱 폴더에 따로 두지 않는다(게시는 프로젝트 전체 규칙을 통째로 교체한다).
- 규칙을 바꾸면 **`firebase/test/rules.test.js`에 시나리오를 추가하고** `cd firebase/test && npm test`로 에뮬레이터 테스트를 돌린다(Java 필요).
- 서버 코드의 `firebase-admin`은 **13.x만** 쓴다. 14.x는 ESM 전용 `jose`를 끌어와서 Vercel 런타임에서 `ERR_REQUIRE_ESM`으로 죽는다.

### 로그인은 SSO (`apps/auth`)
- 세션 쿠키 `why_session`(`Domain=.eunupark.com`) → 각 앱이 `auth.eunupark.com/client.js`의 `fetchSession()`으로 확인 → `signInWithCustomToken`.
- 커스텀 토큰 사용자는 Firebase `User`에 이름/이메일이 **없다**. 세션 프로필(`user.name/email/picture`)을 합쳐서 쓴다. 이메일 기반 규칙은 `sso_email`/`sso_email_verified` 클레임을 쓴다.
- Firebase가 저장된 로그인을 복원하기 전에 비교하지 않는다: `await auth.authStateReady()` 후에 세션과 맞춘다.
- `fetchSession()`의 `{error:true}`(서버 장애)는 **로그아웃이 아니다**. 이때 기존 로그인 상태를 건드리지 않는다.
- return URL은 `*.eunupark.com`만(`apps/auth/lib/returnUrl.js`). 다른 도메인은 `EXTRA_ALLOWED_DOMAINS`에 정확한 호스트로 등록하고 코드 교환(`/api/authorize`, `/api/exchange`)으로만 연동한다. 토큰을 URL에 싣지 않는다.
- 개발 서버(`import.meta.env.DEV`)와 `*.eunupark.com`이 아닌 호스트에서는 SSO를 끄고 기존 팝업 로그인을 쓴다.

### 비밀값
- 서비스 계정 키, API 키는 저장소에 넣지 않는다. Vercel 환경변수에만 둔다(`.claude/hooks/guard-git.sh`가 커밋을 막는다).
- Firebase **웹** API 키(`AIza…`)는 공개 값이라 코드에 있어도 된다.
- Vercel에서 **Sensitive로 가려진 값을 복사해 붙여넣지 않는다**(점 `•`이 그대로 들어가서 키가 깨진 적이 있다).
- whystudy의 문제 은행 `bank*.json`은 College Board 콘텐츠라 절대 커밋하지 않는다.

### 공통 디자인 (`packages/wae-ui`)
- 모든 앱이 같은 규격을 쓴다: 배경 `#fafafa`, 영어 Inter·한글 Asta Sans(Google Fonts), 왼쪽 위 EP 배너 로고(Montserrat 900: 검정 "EP" + 앱 색 리본에 흰 대문자 앱 이름, Why 없음. CSS `.w-logo` 가 그린다, 리본만: `.w-no-ep`), 오른쪽 위 아바타만(이름 없음, 누르면 메뉴 + `Sign out`), 로그인 전에는 로그인 게이트(eunupark.com 메인·Games 제외. Games 는 로그인 없이 플레이하고 오른쪽 위 Sign in 버튼, 파티·랭크 동기화만 로그인 필요. Connect 는 로그인 전에도 피드를 보여 주고 오른쪽 위 Sign in 버튼, 더 읽기·좋아요·댓글·쓰기에서 로그인 창), 작성 `+` 는 오른쪽 아래 고정. 이모지와 지나친 안내 문구는 쓰지 않는다.
- 정본은 `packages/wae-ui/wae.css`(토큰·부품)와 `wae-shell.js`(정적 앱용 로고·프로필·게이트·+버튼). **앱 안의 `wae/` 복사본은 직접 고치지 말고** 정본을 고친 뒤 `scripts/sync-ui.sh` 를 돌린다(`check.sh` 가 다르면 실패). 앱 폴더만 배포되므로 앱 밖 파일을 직접 불러오지 않는다.
- 탭 아이콘은 앱 색 리본(왼쪽 ◀ 끝, 오른쪽 제비꼬리, EP 배너의 앱 리본 조각) + 큰 흰 글자 하나(표시 이름의 첫 글자: MEMO→M, WHYHOT→W), Montserrat Black(`scripts/fonts/Montserrat-Black.woff2`). 메인·로그인은 검정 리본에 E. 손으로 그리지 말고 `python3 scripts/make-icons.py`(앱 목록·색은 스크립트 안)로 `favicon.svg`·`apple-touch-icon.png`·`scripts/avatars/<앱>.png` 를 만든다. avatars 가 바뀌어 `main` 에 푸시되면 `.github/workflows/avatars.yml` 이 Vercel 프로젝트 아이콘을 바꾼다(배포 한도와 무관).
- **공통 설정**: 프로필 메뉴의 Settings → `eunupark.com/settings`(`apps/services/settings.html`). 언어(English/한국어)를 고르면 계정(`wae_prefs/{uid}`, auth `POST /api/prefs`, `/api/session` 의 `user.prefs`)과 `wae_lang` 쿠키(`Domain=.eunupark.com`, JS 에서 읽음)에 저장되고, 세션 확인 시 계정 값이 이긴다(`client.js` 의 `getPrefs/setPrefs/onPrefs`, 바뀌면 `wae:prefs` 이벤트). 공통 문구(메뉴·게이트·정지 안내)는 `packages/wae-ui/wae-lang.js`(`t()`, `waeLang()`, `onWaeLang()`)를 쓴다. 언어 전환이 있는 앱(hot·pin·invest)은 공통 설정을 고른 적 있으면 그 값으로 시작하고 이벤트를 따른다. 나머지 앱 본문은 아직 번역 안 됨. 다크 모드는 아직 없음(설정 페이지에 Coming soon!). 앱이 메뉴에 "Settings" 항목을 넘기면 공통 Settings 와 겹쳐서 빠진다.
- React 앱(hot, study, home)은 같은 클래스(`.w-logo`, `.w-avatar`, `.w-menu`, `.w-gate`, `.w-fab` …)를 쓰는 자체 컴포넌트를 둔다. 앱 색은 `--w-app` 으로 준다.
- 테스트는 이름 대신 아바타 이니셜·게이트로 로그인 상태를 본다(`tests/sso/ui.cjs`). `SHOT=<폴더> node tests/sso/run.cjs` 로 주요 화면 스크린샷을 찍을 수 있다.

## 작업 방식
- 작업이 끝나고 `scripts/check.sh` 가 통과하면 **허락을 따로 묻지 말고 바로 `main`에 푸시한다**(브랜치를 쌓아 두지 않는다. 사용자가 정한 방식). 브랜치를 쓴 경우에도 검사 후 바로 `main`에 합치고 그 브랜치는 지운다.
- **푸시 전에 `scripts/check.sh`** (hook이 자동으로 돌리고, 실패하면 푸시를 막는다). 크게 바꿨으면 `scripts/check.sh --full`(규칙 테스트 + React 앱 빌드).
- 로그인 흐름을 바꾸면 `tests/sso`의 브라우저 테스트(Playwright, 가짜 인증 서버 응답 + Firebase API 응답)를 돌리고, 새 동작이면 시나리오를 추가한다. 새 앱은 `tests/sso/<app>.cjs`와 `run.cjs`의 `APPS`에 추가한다. 확인하지 못한 것은 "확인하지 못했다"고 말한다.
- 의존성은 Dependabot(`.github/dependabot.yml`)이 PR로 올린다. CI가 초록색일 때만 머지한다. `firebase-admin` 메이저 업데이트는 막아 두었다.
- **배포는 GitHub Actions(`.github/workflows/deploy.yml`)가 한다.** `main`에 푸시되면 바뀐 `apps/<앱>` 폴더만 골라 그 Vercel 프로젝트에만 `vercel deploy --prod` 한다. Vercel의 Git 자동 배포는 모든 앱 `vercel.json`의 `"git": {"deploymentEnabled": false}`로 꺼 두었다(모노레포라 푸시 한 번에 프로젝트 12개가 배포를 시도해 Hobby의 하루 배포 한도를 다 써 버렸다). 이 설정을 되돌리지 않는다.
  - 저장소 Secret `VERCEL_TOKEN`(eunupark 팀 범위)이 필요하다. 앱 폴더 → 프로젝트 이름 표는 `deploy.yml` 안에 있다. 새 앱을 추가하면 표에 넣는다.
  - 다시 배포: Actions → deploy → Run workflow → `apps`에 `connect memo`처럼 폴더 이름(또는 `all`).
  - 앱 밖의 파일(예: `apps/auth/public/client.js`)에 기대는 빌드를 새로 만들면, 그 파일이 바뀔 때도 배포되도록 `deploy.yml`의 앱 고르기를 다시 본다.
  - `ignoreCommand`는 그대로 둔다(0 건너뜀·1 빌드, 다른 코드는 배포 실패. 얕은 클론이라 `git cat-file -e` 확인 후 `|| false`).
- 새 앱을 추가하거나 기존 앱을 SSO/통합 Firebase로 옮길 때는 `.claude/skills/new-app` 스킬을 따른다.
- 원본(옛) 저장소에서 코드를 가져올 때는 **모든 브랜치**를 확인한다(기본 브랜치만 가져와서 최신 버전이 빠진 적이 있다).

## 명령
```bash
scripts/check.sh            # 빠른 검사 (인증 서버 테스트, 정적 JS 문법, 규칙 변경 시 규칙 테스트)
scripts/check.sh --full     # 전체 검사 (+ 규칙 테스트, hot/home/study 빌드, SSO 브라우저 테스트)
node tests/sso/run.cjs home # SSO 브라우저 테스트 일부만 (hot/home/study 는 먼저 빌드)
cd apps/auth && npm test    # 인증 서버 단위 테스트
cd firebase/test && npm test  # Firestore 규칙 테스트 (에뮬레이터, Java 필요)
```

## 도메인
- 서비스 도메인은 앞에 why 가 없는 `<앱>.eunupark.com`(whyhot 만 예외). `.github/workflows/domains.yml` 이 각 Vercel 프로젝트에 붙인다. 옛 `why<앱>.` 도메인도 남아 있다.

## 아직 안 된 것
- Connect의 Cloud Storage(사진·영상 업로드)는 Blaze 요금제 전환 전까지 꺼져 있다(`apps/connect/public/firebase-config.js`의 `storageEnabled`).
