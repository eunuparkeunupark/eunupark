---
paths:
  - "apps/studio/house/**"
---

# studio/house (`apps/studio/house`, studio.eunupark.com/house/)

- 정적 HTML + ES 모듈(`js/`, three 0.160 `vendor/` + OrbitControls·RoomEnvironment), 집 도면 편집기.
- SSO + Firestore `house_users/{uid}/projects`(`name`·`updated`·`thumb` JPEG·`data` = 도면 JSON 문자열), *.eunupark.com 밖은 localStorage `ephouse-projects`.
- 화면: 위 막대(Design 편집기와 같은 모양: 제목 줄 홈·이름·저장 상태 + 도구 줄 되돌리기·Export ▾·Zoom % ▾·도구 아이콘 Room·Wall·Door·Furniture·3D 걷기/위/리셋·단축키) · 왼쪽 패널(알약 카테고리, 2열 카드 = 오프스크린 WebGL 썸네일 `thumbs.js`) · 가운데 2D 캔버스(`view2d.js`) / 3D(`view3d.js`, 끌면 360도, Walk 1인칭 WASD) · 오른쪽 속성 패널(`panel.js`: 벽 Thickness·Wall Height·Raise From Floor·Move Wall Across Axis·길이·색, 방 이름·바닥 10종, 문·창 크기·위치·종류·뒤집기, 가구 크기·높이·회전·색).
- 캔버스 오른쪽 위 50×50 버튼 둘: 2D/3D(지금 모드 글자, 누르면 바꿈)·Wall(2D 에서는 회색 못 씀, 3D 에서 진회색 = 벽 다 보임, 흰색 = 카메라 쪽 벽을 숨긴 단면, 기본 흰색).
- 가구는 0.5cm 단위로 움직이고(끌기·화살표·X/Y 칸) 벽 면 18cm 안이면 돌린 모양 그대로 벽에 붙고 수직 벽도 가까우면 방 모서리에 딱 맞춤(`view2d.js` 의 `hug`·`faceHits`, Alt 로 끔).
- 도면 모델(`plan.js`, cm·x 오른쪽 y 아래): 벽은 끝점을 공유하는 선분(`addWall` 이 겹치는 벽·끝점에서 쪼갬, 모서리 마이터 `wallGeo`, `al` 0~100 = 축 기준 두께 나누기), 방은 벽에서 평면 면 찾기로 자동(`faces`·`syncRooms` 가 이름·바닥 유지), 문·창은 벽 위 비율 `at`.
- 가구 43개·문 4·창 3 은 `catalog.js` 의 절차 3D 모델(`ITEMS`), 2D 는 같은 모델을 위에서 찍은 그림(`topView`).
- 가구끼리도 평행한 면이면 붙음(약한 스냅 `snapTh`), 여러 색 가구는 부품마다 색 `cs`, 뒤집기 `mx`·잠금 `lock`(L)·치수선 `plan.dims`(M)·복사/붙여넣기, 아무것도 안 고르면 오른쪽 패널 숨김, 바닥 17종은 픽셀 텍스처 + 3D 범프맵, 단위 m/ft(View 메뉴).
- Upload ▾: AI 로 도면 사진 재현(`js/ai.js` → `apps/studio/api/floorplan.js`, Claude 비전 + JSON 스키마, env `ANTHROPIC_API_KEY`·`ALLOWED_EMAILS`)·밑그림 따라 그리기(`bg`, 길이 맞추기)·파일 열기.
- 템플릿 Empty·One Room·Apartment(가구 포함), 되돌리기 120단계, 내보내기 2D/3D PNG·`.ephouse` JSON·불러오기, 단축키 창(?)
