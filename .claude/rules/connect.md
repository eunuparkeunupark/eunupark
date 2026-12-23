---
paths:
  - "apps/connect/**"
---

# connect (`apps/connect`, connect.eunupark.com (옛 whyconnect. 도 연결됨))

- connect (Diary 를 합침, `apps/diary` 폴더는 지움: Vercel 프로젝트 `whydiary` 의 마지막 배포가 diary.eunupark.com → Connect 넘김을 계속 띄움)
- 정적 ES 모듈. 데이터·규칙은 옛 Diary 의 `diary_*`(공개범위·팔로우·알림), 화면은 Connect 그리드(1:1 정사각 카드, 그라데이션·테두리 선 없음).
- 위 가운데 검색창 `#/search?q=`(All·Users·Title·Content, 브라우저에서 거름).
- 쓰기 종류 `type` 순서 Mixed(사진·영상·음악 섞어 ≤10, `items` + 조각 `p0`)·Photo(1~10, 비면 큰 칸)·Video(≤30MB)·Music(≤15MB)·Post(제목 없어도 됨, 파일 하나 Add file 아무 형식 ≤30MB `media.name`), Photo·Mixed 캡션 All(body)/Each(`caps`), 기분 고르기 없음, 옛 Article 은 고치기만.
- 사진은 압축 data URL, 영상·음원·파일은 `diary_entries/{id}/media/{n}` base64 조각(Storage 안 씀).
- 프로필 그리드/달력은 배경 없는 아이콘 두 개. 캘린더·알림·Edit profile·팔로잉/팔로워.
- 옛 `connect_posts` 글은 로그인할 때 Article 로 가져옴
