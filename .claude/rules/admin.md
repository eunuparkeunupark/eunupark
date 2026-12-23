---
paths:
  - "apps/admin/**"
  - "apps/auth/**"
---

# 관리자 (admin.eunupark.com)
- 관리자: 코드에 고정된 `tcoaep@gmail.com`(`apps/auth/lib/members.js` 의 `DEFAULT_ADMINS`) + 환경변수 `ADMIN_EMAILS`(쉼표 구분). 이메일이 **검증된** 경우만. Firestore 규칙(`waeAdmin()`)에도 같은 이메일이 있으니 관리자를 바꾸면 둘 다 고친다.
- `apps/admin`(도메인 admin.eunupark.com, Vercel 프로젝트는 Root Directory `apps/admin` 으로 새로 만들 것): `/manage`, `/plan`, `/world`(상단 메뉴 Manage / Plan / World). SSO 로그인, 관리자 아니면 막는다. `apps/services` 의 `/admin` 은 여기로 리다이렉트한다.
  - Manage: `GET auth.eunupark.com/api/members`(가입자 목록: Firebase Auth 사용자 + `wae_members` 기록) + `POST /api/memberStatus`(정지·밴·해제). 둘 다 관리자만, `admin.eunupark.com` Origin 에서만 읽을 수 있다(`apps/auth/lib/config.js` 의 `adminOrigins`).
  - World: 위에 EP World / Light World 전환(컬렉션 접두사 `world_`·`lightworld_`, 신고는 EP World 만), 하위 탭 넷. 현재 온라인(`world_players` 35초 안에 갱신한 사람, 10초마다 다시: 공원 이름·계정(같은 uid 의 최근 `world_visits` 줄)·들어온 시각·머문 시간·위치·숨김/앉음) / 접속 기록(Firestore `world_visits`, 관리자만 읽음, `at` 최근 500개: 들어온 시각·공원 이름·계정(이메일, 없으면 아이디)·머문 시간(`last - at`), 2분 안에 갱신된 줄은 초록 점, 위에 오늘 방문 수·사람 수·총 시간, 계정을 누르면 그 사람 기록만) / 채팅 기록(`world_chat_log` 최근 1000줄, 검색·계정 누르면 그 사람만) / 신고(경찰청 `world_reports` 최근 300건: 신고한·신고된 사람·유형·설명·고른 채팅 줄, 같은 사람 여러 번이면 ×N, 이름을 누르면 채팅 기록에서 그 사람만, 처리 완료 = 지움).
  - Plan: 서비스 구조 트리 + 서비스 표(`apps/admin/editor/`, iframe 편집기). 저장은 Firestore `wae_plan/main`(관리자만). 저장할 때 링크·색이 정해진 서비스만 `pub` 필드([{n,u,c}])에 같이 넣고, 메인(`apps/services/app.js`)은 `auth.eunupark.com/api/services` 로 그 목록만 받아 태그를 그린다(못 받으면 `data.js` 의 예비 목록: 공개 서비스가 바뀌면 같이 고친다). 표의 칸에는 Public 버튼(링크 아이콘, `pub`)과 Private 버튼(자물쇠, `priv`)이 있다. Private 서비스는 `/api/services?private=1` 이 서버에서 관리자 세션 쿠키를 확인했을 때만 내려가고(아니면 빈 목록, no-store), 메인에서는 줄무늬 태그로 보인다. Public/Private 은 서로 배타적이다. 링크는 이름으로 정해진다: `<이름 소문자>.eunupark.com`.
- 정지/밴: `wae_members/{uid}` 의 `status`('banned'|'suspended')·`reason`·`until`(ms). 제한이 걸리면 `/api/session` 이 `user:null, blocked:{status,reason,until}` 을 주고 `client.js` 가 모든 서비스 위에 사유 안내 화면을 덮는다. 로그인(`sessionLogin`)·코드 교환(`exchange`)도 막는다. 제한을 걸 때 그 사람의 refresh token 도 폐기한다. 관리자 자신과 다른 관리자는 제한할 수 없다.
- 프로필 메뉴(공통 `wae-shell.js`, React 앱은 자체 컴포넌트): Settings(`eunupark.com/settings`), Sign out, 그리고 관리자에게만 맨 아래 빨간 Admin(`admin.eunupark.com`). 관리자 여부는 `/api/session` 의 `user.admin`(`window.__waeUser`)에서 온다.
