# WhyDiary 📔

일기 올리는 SNS. **서버 없음**: Vercel 정적 사이트 + Firebase Auth(SSO) + Firestore. Cloud Storage(Blaze 요금제 필요)는 쓰지 않는다.
사진은 브라우저에서 압축해 Firestore 문서에 data URL 로 저장한다(원본 긴 변 1600px ≤ 600KB, 썸네일 480px 정사각 ≤ 60KB). 영상은 지원하지 않는다.

- **홈** `#/` – 팔로우한 사람 + 내 일기 카드 피드. 비어 있거나 로그아웃 상태면 공개 일기 둘러보기.
- **프로필** `#/u/:username` – 아바타, Follow/Edit, `Photo`(정사각 타일) / `Calendar`(월 달력) 탭.
- **일기** `#/e/:id` – #N(몇 번째 일기) · 날짜 · 제목 · 기분(5단계 얼굴) · 사진 3장(클릭하면 원본) · 본문 · 좋아요 · 댓글/답글. 아래로 같은 사람의 이전 일기.
- **쓰기** `#/new`, `#/e/:id/edit` – 제목, 기분, 사진 3칸, 본문.
- **설정** – 프로필 사진, 이름/소개, Account Type(Anyone / Friends / Only Me), Comment(Allowed / Friends / Banned). Friends = 서로 팔로우.
- **🔔 알림** – 좋아요·댓글·팔로우.

```
public/   index.html, styles.css, app.js(라우터·화면), composer.js(쓰기), ui.js(DOM 헬퍼), image.js(사진 압축), data.js(Firebase), firebase-config.js
```

## 데이터 (Firestore, `diary_*`)
```
diary_users/{uid}            username, name, bio, avatar, accountType, commentPolicy, postCount(쓴 일기 수), createdAt, notifSeenAt
diary_usernames/{username}   { uid }
diary_follows/{a_b}          follower, followee, createdAt
diary_entries/{id}           uid, seq, date, title, mood, thumbs[≤3], body, visibility, likes, views, comments, createdAt
  /photos/{0|1|2}            { data }   원본(압축) 사진
  /likes/{uid}  /comments/{id}
diary_notifs/{id}            to, from, kind(like|comment|follow), entryId, createdAt
```
- 일기·알림 문서 ID 는 최신이 먼저 오도록 만든다 → `orderBy` 없이 최신순, 복합 색인 불필요.
- 번호: 올린 순서대로 `#1`, `#2`, `#3`… (`seq`, 프로필 `postCount` 와 같은 배치에서 +1, 규칙이 검사). 예전 Day 번호(`day`/`sub`)로 쓴 일기는 본인이 접속하면 올린 순서대로 자동으로 번호가 매겨진다. 날짜(`date`)는 브라우저 로컬 날짜.
- 공개범위는 일기마다 `visibility` 로 복사해 두고, Account Type 을 바꾸면 내 일기 전부를 함께 바꾼다.

규칙은 저장소 루트 `firebase/firestore.rules` 의 `whydiary` 블록. **게시해야 동작한다**(Firebase 콘솔 → Firestore → 규칙에 파일 전체 붙여넣기 → 게시).

## WhyDaily 에서 옮기기 (한 번만)
예전 이름(WhyDaily) 때 데이터는 `daily_*` 컬렉션에 있다.
- 본인 글: 로그인하면 앱이 자기 옛 글을 가져온다(`importFromDaily`, 임시 규칙으로 본인 `daily_entries` 읽기 허용).
- 나머지(댓글·좋아요·조회 기록·팔로우·알림·아직 안 들어온 사람 프로필과 글): `scripts/migrate-from-daily.mjs` 가 관리자 키로 합친다. 이미 있는 것은 건드리지 않고, 여러 번 돌려도 같다.
  GitHub → Actions → **diary-migrate** → Run workflow(먼저 write 끄고 개수 확인 → 켜고 실행). Secret `FIREBASE_SERVICE_ACCOUNT`(서비스 계정 키 JSON 전체)가 필요하고, 끝나면 Secret 과 키를 지운다.
- 다 옮기고 `daily_*` 를 지우면 임시 규칙·`importFromDaily`·이 스크립트·워크플로를 뺀다.

## 로컬 실행
```bash
npm install && npm start      # http://localhost:3000
```
실제 Firebase 프로젝트를 쓴다(localhost 는 SSO 대신 Google 팝업 로그인). 에뮬레이터로 돌리려면 루트 규칙 파일을 쓰는 `firebase.json` 을 따로 만들어
`npx firebase-tools emulators:start --project demo-whydiary` 후 `http://localhost:3000/?emulator=1` → 콘솔에서 `wdEmulatorSignIn('me@example.com')` 후 새로고침.

## 배포 (Vercel)
1. Vercel 새 프로젝트 → 이 저장소 → **Root Directory `apps/diary`** (빌드 없음, `vercel.json` 이 `public` 을 내보냄).
2. Domains → `whydiary.eunupark.com` 추가, DNS 에 CNAME `whydiary` → `cname.vercel-dns.com`.
3. Firebase 콘솔 → Authentication → Settings → Authorized domains 에 `whydiary.eunupark.com` 추가.
4. 루트 `firebase/firestore.rules` 게시.
