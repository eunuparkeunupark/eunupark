# Connect

사진·영상·음악·섞어 올리기(Mixed)·글(Post)을 올리는 SNS. 옛 **Diary** 를 합쳐서 만들었다(diary.eunupark.com 은 여기로 넘어온다).
**서버 없음**: Vercel 정적 사이트 + Firebase Auth(SSO) + Firestore. Cloud Storage(Blaze 요금제 필요)는 쓰지 않는다.

- 데이터·규칙은 Diary 쪽(`diary_*` 컬렉션)을 그대로 쓴다. 공개범위·팔로우·알림·카운터 검사가 이미 규칙에 있고, Storage 없이 사진이 돌아가서다.
- 화면은 Connect 쪽: 1:1 정사각 카드 그리드(그라데이션 없음, 흰 글 카드), 마우스를 올리면 반투명 덮개(#번호·날짜·제목·좋아요·조회·댓글).

## 화면
- **홈** `#/` – Following(팔로우한 사람 + 나) / Discover(공개 글) 그리드. 위 칩 `ALL · Mixed · Photo · Video · Music · Post` 로 거름(옛 Article 은 ALL 에만).
- **검색** `#/search?q=` – 위 가운데 검색창. 탭 `All · Users · Title · Content`. 서버 검색이 없어 사용자(최대 1000명)와 볼 수 있는 글(홈 피드 + 공개 글 400개)을 받아 브라우저에서 거른다.
- **프로필** `#/u/:username` – 아바타, 이름, @아이디, 소개, posts·followers·following(누르면 목록), Follow / Edit profile, 그리드 / 달력 아이콘 두 개(배경 없음).
- **글** `#/e/:id` – #N · 날짜 · 제목 · 종류 배지 · 내용 · 좋아요 · 조회 · 댓글/답글. 아래 "More from <이름>".
- **쓰기** `#/new`, `#/e/:id/edit` – 오른쪽 아래 `+`. 종류 버튼 `Mixed · Photo · Video · Music · Post`(고친 뒤엔 종류를 못 바꿈). 기분 고르기는 없앴다.
  - Mixed: 사진·영상·음악을 섞어 1~10개(영상·음악 합계 ≤30MB), 끌어 놓기·‹ › 순서 바꾸기, 제목 선택
  - Photo: 사진 1~10장(첫 장이 커버). 비어 있으면 영상 칸 같은 큰 칸 하나
  - Photo·Mixed 캡션: `All`(모두 같은 캡션 = body) / `Each`(사진·항목마다 `caps`)
  - Video: 영상 1개(≤30MB), 포스터는 브라우저에서 첫 장면으로 / Music: 음원 1개(≤15MB) + 커버(선택). 캡션 칸은 작게
  - Post: 제목(없어도 됨, 트위터처럼 제목 없이 올라감)·파일 하나(Add file, 아무 형식 ≤30MB: 사진이면 사진, 그 밖은 `media` 조각 + 받기 버튼)·본문
  - 옛 Article(옛 Connect 편집기)은 새로 못 쓰고, 예전 글을 고칠 때만 그 편집기가 열린다
- **Edit profile** – 프로필 사진, 이름/소개, Account Type(Anyone / Friends / Only Me), Comment(Allowed / Friends / Banned). Friends = 서로 팔로우.
- **알림** – 좋아요·댓글·팔로우(오른쪽 위 종).

```
public/   index.html, styles.css, app.js(라우터·화면·그리드), composer.js(쓰기), richtext.js(Article 편집기·HTML 정리),
          ui.js(DOM 헬퍼·아이콘), image.js(사진 압축·영상 포스터·길이), data.js(Firebase), firebase-config.js
```

## 데이터 (Firestore, `diary_*`)
```
diary_users/{uid}            username, name, bio, avatar, accountType, commentPolicy, postCount, createdAt, notifSeenAt
diary_usernames/{username}   { uid }
diary_follows/{a_b}          follower, followee, createdAt
diary_entries/{id}           uid, seq, date, type(mixed|photo|video|music|post|article, 없으면 post), title(post·mixed 는 빈 값 가능), mood(옛 일기만 1~5, 새 글 0),
                             thumbs[], w, h, body, caps(photo·mixed 항목별 캡션), blocks(article),
                             media(video/music/post 파일: mime,size,parts,dur,name), items(mixed: [{k:'p'}|{k:'v'|'a',mime,size,p0,parts,dur,w,h,name}], thumbs 와 같은 길이),
                             visibility, likes, views, comments, createdAt
  /photos/{0..9}             { data }   원본(압축) 사진
  /media/{0..99}             { data }   영상·음원·파일 base64 조각(조각당 원본 700KB, mixed 는 항목마다 p0 부터 이어서)
  /likes/{uid}  /comments/{id}  /views/{uid}
diary_notifs/{id}            to, from, kind(like|comment|follow), entryId, createdAt
```
- 사진은 브라우저에서 압축해 data URL 로(원본 긴 변 1600px ≤ 600KB, 썸네일 긴 변 520px ≤ 60KB, 비율 유지 → `w`·`h` 로 카드 높이).
- 영상·음원은 글 문서를 먼저 쓰고 조각을 나눠 쓴다(실패하면 글을 지움). 재생할 때 조각을 받아 Blob URL 로.
- 문서 ID 는 최신이 먼저 오도록 → `orderBy` 없이 최신순, 복합 색인 불필요. 번호 `seq` 는 `postCount` 와 같은 배치에서 +1(규칙 검사).
- 종류마다 허용 필드·개수는 규칙 `diaryValidEntry` 가 검사한다. 종류(`type`)는 만든 뒤 못 바꾼다.

규칙은 저장소 루트 `firebase/firestore.rules` 의 Connect(`diary_*`) 블록. **게시해야 새 종류가 동작한다**(Firebase 콘솔 → Firestore → 규칙에 파일 전체 붙여넣기 → 게시).
옛 `connect_*` 컬렉션 규칙은 가져오기 때문에 남겨 둔다.

## 옛 데이터 가져오기 (로그인할 때 한 번씩)
- `importFromDaily`: Diary 의 옛 이름(Daily) `daily_entries` 의 내 글.
- `importFromConnect`: 옛 Connect `connect_posts` 의 내 글(type `post`) → Article(`cn_<옛 id>`). 사진·영상은 Storage 를 못 써서 원래 없었다.
- 나머지 Daily 데이터는 `apps/diary/scripts/migrate-from-daily.mjs`(Actions → diary-migrate).

## 로컬 실행
```bash
npm install && npm start      # http://localhost:3000
```
실제 Firebase 프로젝트를 쓴다(localhost 는 SSO 대신 Google 팝업 로그인). 에뮬레이터는 `?emulator=1` + 콘솔 `wdEmulatorSignIn('me@example.com')`.
브라우저 테스트: `node tests/sso/run.cjs connect`.

## 배포
`main` 푸시 → GitHub Actions `deploy.yml` 이 Vercel 프로젝트 `whyconnect`(Root Directory `apps/connect`)에 배포. 도메인 connect.eunupark.com(옛 whyconnect.).
