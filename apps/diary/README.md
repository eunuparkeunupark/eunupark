# Diary → Connect

Diary 는 **Connect 로 합쳐졌다**(`apps/connect`). 이 프로젝트(`whydiary`, diary.eunupark.com)는 주소의 `#/…` 를 그대로 들고
`https://connect.eunupark.com/` 으로 넘기는 페이지 하나만 남았다(`public/index.html`). 데이터(`diary_*`)는 Connect 가 그대로 쓴다.

`scripts/migrate-from-daily.mjs` 는 옛 Daily 데이터를 `diary_*` 로 합치는 일회용 스크립트다(GitHub Actions → **diary-migrate**, Secret `FIREBASE_SERVICE_ACCOUNT` 필요, 끝나면 Secret 과 키를 지운다).
