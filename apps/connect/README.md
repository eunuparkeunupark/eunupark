# Connect

**함께 보낸 시간으로 쌓이는 관계.** 팔로우 대신, 실제로 같이 있었던 시간(GPS)으로 친분이 올라간다.
아래 툴바 `Home · Today(나뭇가지) · Chat · Profile`(로그인 게이트). 홈에서 글 위 프로필 → 그 사람 프로필 → `Chat` → 대화.
Ancestry·Recommendation 은 **잠시 화면에서 뺐다**(파일·API·규칙·데이터는 그대로). 되살리려면 `app.js` `route()` 와 툴바(또는 다른 자리)에 다시 연결하고 `acceptFamReq`·`syncFamReqs` 를 알림 종·`afterLogin` 에 붙인다.
옛 **Diary** 의 글 기능(글 + 사진·영상·음악·파일, `diary_*`)은 프로필 안에 그대로 있다(diary.eunupark.com 은 여기로 넘어온다).
Vercel 정적 사이트 + Firebase Auth(SSO) + Firestore + Vercel 함수 `api/`(위치만 서버가 다룬다). Cloud Storage 는 쓰지 않는다.

## 화면
- **툴바** `#bar` – EP Chill 의 `.tabs` 와 같은 모양(글자 없는 채운 아이콘, `#999` / 고른 것 검정). 높이는 CSS `--bar-h`(94px, 휴대폰 72px). 로그인 전·글쓰기·휴대폰에서 대화창을 연 동안은 숨김. 안 읽은 채팅이 있으면 빨간 점.
- **Home** `#/` – 모두의 공개 글 + 친구(함께 10분 이상, 옛 맞팔)의 친구공개 글 + 내 글을 최신순으로 10개씩(`data.feedPager`). 글을 보고 5분 안에 돌아오면 보던 자리 그대로. `+` 는 홈과 내 프로필에서만.
- **Chat** `#/chat`, `#/chat/:username`(`chat.js`) – 1대1 글자 채팅. 로그인한 누구에게나 보낼 수 있고 ⋯ 메뉴에서 Block. Enter 보내기·Shift+Enter 줄바꿈, 1000자, 내 말은 눌러서 지우기, 위로 올리면 50개씩 더.
- **Today** `#/today` – 왼쪽 Leaflet 지도(`vendor/leaflet`, OpenStreetMap 타일 + 회색 CSS 필터, CARTO 는 키가 필요해서 안 씀)에 오늘 내 경로(굵은 빨간 선)와 만난 사람(빨간 동그라미 + 흰 글자·검은 외곽선 "이름 / 함께한 시간", 그때 **내** 위치에, 5분 넘게 끊기면 따로). 오른쪽 패널: 날짜 ‹ Today ›(31일), Range `10M · 25M · 50M from me`, Time 슬라이더(그 시각 ±15분), People(누르면 프로필), Places(5분 넘게 머문 곳 + 그때 있던 얼굴, 누르면 지도 이동·시각 맞춤), Share location·Keep screen on(Wake Lock). 처음엔 공유 시작 카드.
- **Lists** 내 프로필 안의 보기(옛 주소 `#/lists` 도 여기로) – 아는 사람(함께 10분 이상)을 함께 보낸 시간순: "Spent 52d 21h together · 40 days · last seen" + 단계(Acquaintance <1h · Friend <10h · Close <50h · Best). `Public` 을 켜면 내 프로필에 보임.
- **Recommendation** (숨김) – 서버(`/api/recs`)가 점수를 매긴다. 친구의 친구(내 상위 20명 P 의 목록에 있는 Q 에 √(나↔P 시간·P↔Q 시간)), 자주 스친 사람(50m 안에서 3일 이상, 아직 10분 안 됨), 가족의 가족(서로 연결된 가족 계정의 트리). 이유 한 줄 + View profile / Hide(`recHide`). 친구가 누구와 몇 시간 보냈는지는 내려 주지 않는다.
- **Ancestry** (숨김) – 디자인 그대로의 트리(118px 빨간 동그라미·이름 24px·관계 18px #CCC·검은 6px 선, 부부 가로선 → 가운데에서 내려와 자녀 막대). 끌어서 이동·휠/핀치 확대·Fit. 동그라미 옆 `+` → Add parent / spouse / sibling / child, 누르면 이름·성별·생년·사진·지우기·계정 연결. 관계 이름은 그래프에서 계산(Father·Uncle·Cousin·Father-in-law…, `family-graph.js`). 이름만으로 추가 가능, 부모 모르는 형제는 이름 없는 자리표시 부모(점선)로 묶는다. `Public` 을 켜면 프로필에 보임.
  - 계정 연결: 아이디로 요청(`connect_famreq`) → 상대 알림 패널에 "X says you're their Mother · Accept/Decline" → 수락하면 상대 트리에 반대 관계로 내가 들어가고(`inverseKind`), 내 쪽은 다음 로그인 때 그 자리에 계정이 붙는다(`syncFamReqs`).

## 위치(서버만)
남의 위치를 클라이언트가 읽으면 아무 지역이나 긁어 볼 수 있어서, 위치는 Vercel 함수만 다룬다(firebase-admin 13.x, env `FIREBASE_SERVICE_ACCOUNT` = auth 와 같은 서비스 계정 JSON).
- 공유를 켠 사람이 Connect 를 열어 둔(화면에 보이는) 동안 `tracker.js` 가 15초마다 `POST /api/here {lat,lng,acc,day}`(Bearer Firebase ID 토큰). 웹이라 탭을 닫으면 멈춘다.
- `here.js`: 정확도 60m 넘으면 무시, 10초보다 잦으면 무시. `connect_here/{uid}`(0.001° 격자 칸) 갱신 → 주변 3×3 칸에서 90초 안 사람 → 50m 안이면 오늘 구간, 20m 안이면 Lists 시간(+핑 간격, 최대 60초). 각자 자기 쪽만 고쳐서 대칭이고 이중 계산이 없다(`api/_lib/meet.js`, 테스트 `test/meet.test.mjs`).
- `share.js` 공유 켬/끔(끄면 지금 위치 바로 지움, `share` 는 서버만 씀), `forget.js` 기록 전부 지움, `recs.js` 추천. 하루 기록은 31일 지나면 지운다.

```
connect_here/{uid}           lat, lng, acc, cell, at            지금 위치 — 읽기·쓰기 서버만
connect_days/{uid}/d/{day}   pts[t,lat,lng,…], people{uid:{secs, segs[{s,e,lat,lng,d,n}]}}   본인만 읽음, 쓰기 서버만
connect_lists/{uid}          people{uid:{secs, days, last, lastDay}}   본인 또는 listPublic 이면 누구나, 쓰기 서버만
connect_chats/{a_b}          uids[2](정렬), last{text ≤100, from}, at, reads{uid: 시각}   두 사람만
  /messages/{id}             from, text(1~1000), at   두 사람만 읽음, 본인 말만 쓰고 지움(고치기 없음), 차단당했으면 못 보냄
connect_blocks/{uid}/u/{other}  at   본인만
connect_seen/{uid}           people{uid:{days, lastDay, last}}  50m 안 스친 날 — 서버만
connect_family/{uid}         nodes{id:{name,sex,born,avatar,uid,ph}}, parents{child:[a,b]}, spouses['a|b'], updatedAt   본인 쓰기, 본인 또는 familyPublic
connect_famreq/{from_to}     from, to, rel, kind, node, status(pending→accepted|declined), createdAt
diary_users/{uid}            + share(서버만), listPublic, familyPublic, recHide[]
```
Firestore 는 배열 안 배열을 못 넣어서 `pts` 는 평평한 배열, 부부는 `'a|b'` 문자열이다.

## 프로필·글
- 화면은 1:1 정사각 카드 그리드(그라데이션 없음, 흰 글 카드), 마우스를 올리면 사진이 회색으로 흐려지고 **제목만** 가운데(사용자가 정함. 제목 없는 옛 글은 덮개 없음).
- **검색** `#/search?q=` – 위 가운데 검색창(휴대폰은 C 로고와 오른쪽 버튼 사이를 채움). 탭 `All · Users · Title · Content`. 서버 검색이 없어 사용자(최대 1000명)와 볼 수 있는 글(홈 피드 + 공개 글 400개)을 받아 브라우저에서 거른다.
- **프로필** `#/u/:username` – 아바타, 이름, @아이디, 소개, posts, 나와 함께한 시간(있으면) + Chat 버튼 / Edit profile, 보기 아이콘(배경 없음) 그리드 · 달력 + 공개했으면 Lists. Follow·팔로워 숫자는 없앴다(옛 `diary_follows` 데이터·규칙은 남김). 칩 `All · Photo · Video · Music · File`: All 은 글 카드, 나머지는 모든 글에서 **그 파일만 뽑아** 보여 준다(사진·영상은 격자 → 누르면 크게, 사진은 글을 넘어 이어서 넘김 / 음악·파일은 목록에서 바로 재생·받기). `View post` 로 원래 글.
- **글** `#/e/:id` – #N · 날짜 · 제목 · 소개 글 · 사진·영상 한 장씩 넘겨 보기(`carousel`: 밀기·버튼·←/→, 누르면 크게) · 지금 장의 캡션 · 음악·파일(올린 순서, 캡션은 바로 밑) · 좋아요 · 조회 · 댓글/답글. 아래 "More from <이름>". 사진·영상 캡처 막기는 `guard.js`(막는 것·못 막는 것은 파일 머리).
- **쓰기** `#/new`, `#/e/:id/edit` – 오른쪽 아래 `+`. 종류를 고르지 않는다. `Add file` 칸 하나(여러 개, 끌어 놓기, 칸을 꾹 눌러(마우스는 바로) 끌거나 ‹ › 로 순서 바꾸기 `reorder.js`) + 글 칸 하나.
  - 글만 쓰면 짧은 글, 사진만 올리면 사진 글, 사진·영상·음악·아무 파일을 섞어 20개까지(사진을 뺀 파일 합계 ≤30MB). 브라우저가 못 여는 사진·영상은 받기 버튼이 있는 파일로 올라간다.
  - 옛 글(Photo·Video·Music·Post)도 같은 칸으로 고친다. 제목이 없던 옛 글은 고칠 때 제목을 넣어야 저장된다. 옛 Article 은 옛 편집기(`article.js`)로.
- **Edit profile** – 프로필 사진, 이름/소개, Who can see my posts(글의 기본 공개범위), Comment(Allowed / Friends / Banned), Delete my location history(`/api/forget`). Friends = 서로 팔로우했던 사이 **또는** 내가 친구로 넣은 사람(규칙 `diaryFriends`, 넣기 버튼은 함께 10분 이상인 사람에게만 보임).
- **프로필 공유**(`share.js`, 프로필 왼쪽 위 버튼): 내 프로필은 Everyone·Friends·Close friends 중 고르고 Copy link / Share(기기 공유창). Everyone 은 그냥 주소(글마다 공개범위 그대로), Friends·Close friends 는 `#/u/<아이디>?k=<열쇠 22자>` 라 **그 링크를 연 회원이 내 `connect_friends` 에 그 단계로 들어간다**(`/api/link` → `api/_lib/link.js`, 규칙은 그대로). 올리기만 하고 내리지 않음, 내가 뺀 사람은 같은 링크로 다시 못 들어옴, 차단한 사람·틀린 열쇠는 같은 답(`link_off`), Reset link = 새 열쇠(옛 링크는 끊김, 이미 들어온 사람은 그대로). 들어오면 나에게 알림(`diary_notifs` `link`·`link_close`), 연 사람에게도 알림 `shared` 하나: **홈 피드(`privateEntries`)가 이것으로 나를 친구로 넣은 사람을 안다**(없으면 그 글이 프로필에서만 보였음). 못 열면 까닭이 프로필에 남음. 열쇠는 `connect_links/{uid}` + `in/{연 사람}`(서버만). 로그인 전에 열면 Sign in 안내 → 돌아와서 적용. 남의 프로필은 주소만 공유. 테스트 `firebase/test/link.test.js`.
- **공개범위 다섯 단계**(`vis.js`, 막는 것은 규칙 `diaryCanSee`): `anyone` 로그인 안 해도 · `members` 로그인한 회원 · `friends` 친구 · `close` 친한 친구(Lists·프로필의 별, `connect_friends/{나}/u/{상대}.close`) · `only` 나만. 프로필 값이 기본이고, 글쓰기·고치기의 버튼이나 내 글 카드의 작은 아이콘으로 글마다 따로 정하면 `own: true` 가 붙는다. 프로필 값을 바꾸면 `own` 이 아닌 글만 따라 바뀐다. 홈 피드는 `anyone`·`members` 두 줄기를 시간순으로 합친다.
- **알림** – 좋아요·댓글 + 가족 연결 요청(오른쪽 위 종).

```
public/   index.html, styles.css, app.js(라우터·탭·프로필·검색·알림), chat.js, today.js(+today-calc.js, tracker.js), lists.js, recs.js,
          family.js(+family-graph.js: 관계·배치 순수 함수, 서버도 씀), composer.js(쓰기), article.js(옛 Article 고치기), richtext.js(Article 편집기·HTML 정리),
          ui.js(DOM 헬퍼·아이콘), image.js(사진 압축·영상 포스터·길이), data.js(Firebase + /api), firebase-config.js, vendor/leaflet
api/      here.js, share.js(위치 공유), link.js(프로필 공유 링크), forget.js, recs.js, _lib/(admin.js·serviceAccount.js = apps/auth/lib 복사, http.js, meet.js)
test/     node --test (meet·family·today) — scripts/check.sh 가 돌린다
```

## 데이터 (Firestore, `diary_*`)
```
diary_users/{uid}            username, name, bio, avatar, accountType, commentPolicy, postCount, createdAt, notifSeenAt
diary_usernames/{username}   { uid }
diary_follows/{a_b}          follower, followee, createdAt
diary_entries/{id}           uid, seq, date(보이는 날짜, 글쓴이가 정함. 진짜 올린 때는 createdAt), type(새 글: 파일이 있으면 mixed, 글만이면 post. 옛 글: photo|video|music|article, 없으면 post), title(새 글은 빈 값), mood(옛 일기만 1~5, 새 글 0),
                             thumbs[], w, h, body, items(mixed: [{k:'p'}|{k:'v'|'a'|'f',mime,size,p0,parts,dur,w,h,name}], thumbs 와 같은 길이),
                             caps(항목별 캡션). 옛 글만: blocks(article), media(파일 하나: mime,size,parts,dur,name),
                             visibility(anyone|members|friends|close|only), own(true = 이 글만 따로 정함), likes, views, comments, createdAt      ← 화면은 늘 data.filesOf(entry) 로 읽는다
  /photos/{0..9}             { data }   원본(압축) 사진
  /media/{0..99}             { data }   영상·음원·파일 base64 조각(조각당 원본 700KB, mixed 는 항목마다 p0 부터 이어서)
  /likes/{uid}  /comments/{id}  /views/{uid}
diary_notifs/{id}            to, from, kind(like|comment|follow), entryId, createdAt
```
- 사진은 브라우저에서 압축해 data URL 로(원본 긴 변 1600px ≤ 600KB, 썸네일 긴 변 520px ≤ 60KB, 비율 유지 → `w`·`h` 로 카드 높이).
- 영상·음원은 글 문서를 먼저 쓰고 조각을 나눠 쓴다(실패하면 글을 지움). 재생할 때 조각을 받아 Blob URL 로.
- 문서 ID 는 최신이 먼저 오도록 → `orderBy` 없이 최신순, 복합 색인 불필요. 번호 `seq` 는 `postCount` 와 같은 배치에서 +1(규칙 검사).
- 종류마다 허용 필드·개수는 규칙 `diaryValidEntry` 가 검사한다. 종류(`type`)는 고칠 때 `mixed`·`post` 로만 바뀔 수 있다(옛 글에 파일을 더하거나 뺄 때).

규칙은 저장소 루트 `firebase/firestore.rules` 의 Connect(`diary_*`) 블록. **게시해야 새 종류가 동작한다**(Firebase 콘솔 → Firestore → 규칙에 파일 전체 붙여넣기 → 게시).
옛 `connect_*` 컬렉션 규칙은 가져오기 때문에 남겨 둔다.

## 옛 데이터 가져오기 (`importOld`, 한 사람에게 딱 한 번)
- 끝나면 `diary_users.lastSub = 99` 로 표시하고 다시 안 한다. 이미 글을 올렸거나 가져온 적 있는 사람(`postCount > 0`)은 표시만. 예전에는 로그인할 때마다 없는 글을 다시 가져와서 **지운 글이 되살아났다**. 되돌리지 말 것.
- `importFromDaily`: Diary 의 옛 이름(Daily) `daily_entries` 의 내 글.
- `importFromConnect`: 옛 Connect `connect_posts` 의 내 글(type `post`) → Article(`cn_<옛 id>`). 사진·영상은 Storage 를 못 써서 원래 없었다.
- 나머지 Daily 데이터는 `apps/diary/scripts/migrate-from-daily.mjs`(Actions → diary-migrate).

## 로컬 실행
```bash
npm install && npm start      # http://localhost:3000 (정적만: /api 는 `vercel dev` 로)
npm test                      # 단위 테스트
```
실제 Firebase 프로젝트를 쓴다(localhost 는 SSO 대신 Google 팝업 로그인). 에뮬레이터는 `?emulator=1` + 콘솔 `wdEmulatorSignIn('me@example.com')`.
브라우저 테스트: `node tests/sso/run.cjs connect`.

## 배포
`main` 푸시 → GitHub Actions `deploy.yml` 이 Vercel 프로젝트 `whyconnect`(Root Directory `apps/connect`)에 배포. 도메인 connect.eunupark.com(옛 whyconnect.).
Vercel 프로젝트 `whyconnect` 에 환경변수 `FIREBASE_SERVICE_ACCOUNT` 가 있어야 Today·Recommendation 이 동작한다(없으면 503 `server_config`, 나머지 화면은 동작).

## 움직임 · 모양의 결

근거: 애플 WWDC18 *Designing Fluid Interfaces* · WWDC23 *Animate with springs*, 구글 Material 3 motion. 값은 `wae.css` 토큰만 쓴다.

| 무엇 | 어떻게 | 어디 |
|---|---|---|
| 화면 바꾸기 | 새 화면이 준비될 때까지 옛 화면을 그대로 두었다가 이어 준다. 옛 것이 90ms 사라진 뒤 새 것이 나온다 | `app.js` `show`·`screen`, `motion.js` `transit`, `styles.css` `html[data-go]` |
| 카드 ↔ 글 | 누른 카드(`sheet`)와 그 그림(`shot`)이 글로 커지고, 뒤로 가면 그 카드로 돌아간다. 받아 둔 글이라 서버를 기다리지 않는다 | `pair`·`nav.host` |
| 뒤로 | 최근 화면(5분)과 스크롤 자리를 기억. 내가 쓴 것이 바뀌면 `forget()` | `kept`·`homeKept` |
| 받는 동안 | 140ms 넘으면 곧 나올 모양의 뼈대 | `bones` |
| 좋아요 | 누른 순간 바뀌고 서버에는 뒤에서. 실패하면 되돌린다 | `setLike` |
| 손가락 | 손을 뗀 빠르기를 스프링이 이어받고(`settle`), 어디까지 갈지 미리 계산해(`project`, 감속 .998/ms) 닫을지 정하고, 끝을 넘기면 뻑뻑해진다(`rubber`) | `motion.js`·`viewer.js` |
| 모서리 | 직선에서 서서히 휘는 연속 곡선. 모르는 브라우저는 보통 둥근 모서리 | `--k`, `corner-shape` |

사진 확대(`viewer.js`): 두 손가락 벌리기·두 번 두드리기(2.5배), PC 는 휠·더블클릭·`+` `-` `0`, 최대 5배. 확대한 동안은 한 손가락(마우스)으로 끌어 둘러보고 옆 사진으로 안 넘어간다. 오므리면 닫힌다.

새 화면을 만들 때: 받아 온 뒤에는 `const { gone, show, status } = screen()` 의 것만 쓴다(전역 `show` 는 떠난 화면도 그린다).
'동작 줄이기'를 켜면 모두 바로 바뀐다. 아이폰의 옆으로 밀어 뒤로 가기에는 겹쳐 움직이지 않는다.

## 못 읽는 글: `/api/see`

글은 브라우저가 Firestore 에서 바로 읽고, 규칙이 거절했을 때만 서버에 묻는다(`data.js` `listLevels`·`getEntry`·`partOf`). 서버는 `api/_lib/see.js` 에서 규칙 `diaryCanSee` 와 같은 조건(친구·친한 친구·맞팔·차단)으로 다시 본다. 둘이 어긋나지 않는지는 `firebase/test/see.test.js` 가 모든 경우로 맞춰 본다. 서버까지 안 되면 프로필에 "posts didn’t load · Try again".
