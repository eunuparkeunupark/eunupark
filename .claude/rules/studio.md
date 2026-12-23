---
paths:
  - "apps/studio/**"
---

# studio (`apps/studio`, studio.eunupark.com (Vercel 프로젝트 `studio`, Root Directory `apps/studio`))

- Design·Video·Music·Photo·House 를 한 앱으로 합친 곳.
- `/` 는 SSO 로그인 + Tools(네 도구 카드) + Recent(네 도구 컬렉션을 `updated` 최근 순 100개씩 읽어 한데 모은 카드, 왼쪽 위 도구 로고 `sh-badge`, 누르면 `design/#d-<id>`·`video|music|photo/#/p/<id>`; Design·Photo 는 썸네일(Design 은 저장할 때 첫 페이지 JPEG `thumb` 를 같이 올리고 없는 옛 디자인은 Design 홈에서 한 번 채움), Video·Music 은 길이·BPM 글자), 모든 홈 화면은 Design 모양 하나(`studio.css` 의 `sh-*`: New/Old 선반·흰 카드, 도구 CSS 와 안 겹치게 접두사), 도구는 `/design/`·`/video/`·`/music/`·`/photo/`·`/house/` 하위 폴더(각자 `index.html`·`wae/` 복사본, 상대 경로만), 헤더는 Studio 로고(`../` 홈) + 도구 탭(`studio.css`), 탭 제목 `<도구> · EP Studio`, `vercel.json` 이 `/design` → `/design/` 로 보냄.
- Firestore 컬렉션은 옛 이름 그대로(`design_users`·`video_users`·`music_users`·`imageedit_users`).
- 옛 design./video./music./imageedit. Vercel 프로젝트는 지움.
- 테스트 `tests/sso/studio.cjs`. 브라우저 IndexedDB(영상·샘플·원본 사진)는 도메인마다 따로라 옛 도메인에 넣은 미디어는 studio 에서 다시 넣어야 함
