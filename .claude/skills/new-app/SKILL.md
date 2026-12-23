---
name: new-app
description: EP 모노레포에 새 Why 서비스를 추가하거나, 기존 앱을 통합 Firebase(whyhot-60910) + SSO(auth.eunupark.com)로 옮길 때 쓰는 절차. 옛 저장소 가져오기, Firebase 설정 교체, 컬렉션 접두사, SSO 연결, 규칙·테스트, 배포 인계까지. "새 앱 추가", "○○도 SSO 붙여줘", "옛 저장소 합쳐줘" 같은 요청에 사용.
---

# 새 앱 추가 / 통합 절차

순서대로 진행하고, 각 단계의 확인을 통과해야 다음으로 간다. 끝나면 사용자에게 **사용자가 할 일**(Vercel·콘솔 작업)을 따로 정리해 준다.

## 0. 범위 확인
- 앱 이름(`<app>`), 도메인(`<app>.eunupark.com`인지), 형태(정적 HTML / 정적 ES 모듈 / Vite React / 서버 `/api` 유무), Firebase를 쓰는지.
- `*.eunupark.com`이 아니면 쿠키 SSO가 안 된다. 서브도메인을 쓰도록 권하고, 꼭 외부 도메인이면 `EXTRA_ALLOWED_DOMAINS` + 코드 교환 방식(apps/hot의 `handoff` 모드)을 쓴다.

## 1. 옛 저장소 가져오기 (있다면)
- **모든 브랜치**를 먼저 본다: `git ls-remote --heads <url>`. 기본 브랜치가 최신이 아닐 수 있다(Games는 `main`이 최신이고 기본 브랜치는 옛 버전이었다).
- 어느 브랜치가 최신인지 커밋 날짜·내용으로 판단하고, 애매하면 사용자에게 묻는다.
- 히스토리를 보존해 가져온다:
  ```bash
  git clone <url> /tmp/x && cd /tmp/x && git checkout -B sync origin/<branch>
  git filter-repo --force --to-subdirectory-filter apps/<app>
  cd <eunupark> && git fetch /tmp/x sync && git merge --allow-unrelated-histories FETCH_HEAD
  ```
- 하위 폴더에 앱이 중첩돼 있으면(`app/`, `pinit-app/`) `git mv`로 `apps/<app>` 바로 아래로 올린다. 겹치는 `.gitignore`/`README`/`vercel.json`은 합친다.

## 2. Firebase 설정
- 웹 설정을 통합 프로젝트 값으로 바꾼다(공개 값, `apps/home/src/firebase.js` 참고). 옛 프로젝트 ID가 코드·`vercel.json` 리라이트(`/__/` 프록시 등)에 남지 않게 검색한다.
- **모든 컬렉션에 `<app>_` 접두사**를 붙인다. `users/{uid}` 문서, `posts`, `parties` 같은 공용 이름 금지. Storage 경로도 `<app>/…`.
- 서버(`/api`)가 `firebase-admin`을 쓰면 **13.x**로 고정한다(14.x는 Vercel에서 죽는다). 서버 전용 컬렉션도 접두사를 붙인다(`apps/invest/lib/store.js`의 `NS`).

## 3. SSO 연결 — 형태에 맞는 참고 구현을 따른다
| 형태 | 참고 파일 |
|---|---|
| Vite + React (훅) | `apps/home/src/auth/sso.js`, `apps/home/src/hooks/useAuthUser.js` |
| Vite + React (Context) | `apps/hot/src/auth/sso.js`, `apps/hot/src/auth/AuthProvider.jsx` |
| Vite + React + TS | `apps/study/src/lib/sso.ts`, `apps/study/src/lib/firebase.ts` |
| 정적 ES 모듈 | `apps/invest/public/auth.js`, `apps/connect/public/data.js` |
| 정적 단일 HTML | `apps/memo/index.html`(설정도 `/api/config`에서 받음) |
| 클래식 스크립트(compat SDK) | `apps/games/shared/whygames.js` |

반드시 들어가야 하는 것:
- `*.eunupark.com`에서만 SSO, 개발 서버/다른 호스트는 기존 팝업 로그인.
- `await auth.authStateReady()` 후에 세션과 비교(새로고침 시 로그아웃 반영).
- `fetchSession()`의 `{error:true}`는 로그아웃으로 취급하지 않는다. 마지막 프로필을 `localStorage`(`wae_sso_profile`)에 기억해 서버 장애 때 이름을 채운다.
- 커스텀 토큰 사용자는 `displayName`/`email`/`photoURL`이 비어 있다 → 세션 프로필과 합친다. 이메일로 접근을 제한하는 앱은 규칙에서 `sso_email` 클레임을 쓴다(`firebase/firestore.rules`의 `studyEmail()`).
- 로그인 버튼 → `goLogin(location.href)`, 로그아웃 → `logout()` + Firebase `signOut`.
- 탭으로 돌아오면(`visibilitychange`) 세션을 다시 확인.
- 사용자 객체가 바뀔 때마다 데이터를 다시 부르는 구조면, 세션 확인이 끝난 뒤 한 번만 사용자를 내보낸다(`apps/home/src/hooks/useAuthUser.js`의 `ready`).

## 4. 규칙과 테스트
- `firebase/firestore.rules`에 `// ===== <app> =====` 구역을 추가한다. 함수 이름이 기존과 겹치지 않게 한다.
- `firebase/test/rules.test.js`에 허용·거부 시나리오를 추가한다(본인/타인/익명, 필드 제한, 카운터 조작 등).
- `cd firebase/test && npm test` 통과. 테스트가 느슨하지 않은지, 규칙 한 줄을 일부러 망가뜨려 해당 테스트가 실패하는지 한 번 확인하고 되돌린다.
- 앱 폴더에 옛 `firestore.rules`·`firebase.json`이 있으면 지운다(실수로 게시하면 전체 규칙이 덮어써진다).

## 5. 검증
- `scripts/check.sh --full` 통과(빌드 포함). 새 앱에 테스트나 빌드가 있으면 `scripts/check.sh`에 추가한다.
- 브라우저 테스트: `tests/sso/<app>.cjs`를 기존 파일(정적 앱은 `invest.cjs`, React 앱은 `home.cjs`)을 본떠 만들고 `tests/sso/run.cjs`의 `APPS`에 포트·폴더를 추가한다. 실제 도메인은 `--host-resolver-rules`로 흉내 내고, `auth.eunupark.com`과 `identitytoolkit.googleapis.com`은 route로 가짜 응답한다. 최소 시나리오: 세션 있음→자동 로그인, 세션 없음→로그인 이동(`return` 포함), 로그아웃, 다른 곳에서 로그아웃 후 새로고침, 인증 서버 장애(API만 실패), 비`eunupark.com` 호스트. `node tests/sso/run.cjs <app>`로 통과를 확인한다.
- 확인하지 못한 것(실제 Firebase, 실제 배포)은 결과 보고에 그대로 적는다.

## 6. 문서
- 루트 `README.md` 표와 `CLAUDE.md` 표에 앱을 한 줄로 추가하고, 자세한 설명은 `.claude/rules/<app>.md`(frontmatter `paths: ["apps/<app>/**"]`)에 쓴다.

## 7. 사용자에게 넘길 일 (제가 할 수 없는 것)
- Vercel: 프로젝트를 `eunuparkeunupark/eunupark`에 연결, Root Directory `apps/<app>`, 도메인 `<app>.eunupark.com`, 옛 `VITE_FIREBASE_*` 등 환경변수 정리, Redeploy(빌드 캐시 끄기).
- Firebase 콘솔: `firebase/firestore.rules` 전체 게시.
- 외부 도메인이면 `auth` 프로젝트의 `EXTRA_ALLOWED_DOMAINS` 추가.
- 옛 저장소는 모든 확인이 끝난 뒤 archive(삭제 금지), 옛 Firebase 프로젝트는 데이터 이전 확인 후 삭제.
