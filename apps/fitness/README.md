# Fitness

fitness.eunupark.com — AI가 목표(Goal)와 하루 운동 시간에 맞춰 주간 분할 운동(A, B, C …)을 짜 주는 정적 단일 HTML 앱.

- 로그인: SSO(auth.eunupark.com) + Firebase(whyhot-60910). 플랜은 Firestore `fitness_users/{uid}/plans/main`(`{updated, data}`, data 는 JSON 문자열). 로그인 전·다른 호스트에서는 이 브라우저(`localStorage` `wae-fitness`)에만 저장.
- AI: `api/plan.js` 가 Claude 를 부른다. `task: "build"`(플랜 짜기) / `"review"`(교체 제안). 운동 목록은 `exercises.json`(`[id, 이름, 주동근, 보조근, 필요한 기구]`)이고 클라이언트·서버가 같이 쓴다.
- 기구: 오른쪽 체크 목록(Dumbbells · Barbell + rack · Bench · Pull-up bar · Dip bars · Push-up bars · Cable machine · Leg press · Plyo box, id 는 `GEAR`). 플랜의 `gear` 로 저장(옛 `equip` gym/home/bw 는 자동 변환). 운동의 필요한 기구는 `["db","bench"]` 처럼 모두 필요, `"barbell|dip"` 은 둘 중 하나, `[]` 는 없어도 됨. 서버는 가진 기구로 할 수 있는 운동만 AI 에 보여 주고, 답에서도 못 하는 운동은 버린다. 편집기에서는 못 하는 운동에 `Needs: …` 를 띄운다(골라도 됨).
- 운동 그림은 `figures.js` 가 코드로 그린다(외부 이미지 없음): 사용자 디자인("No name 8" 흰 인형)을 참고한 관절 인형(흰 몸 + 진한 외곽선, 먼 쪽 팔다리 회색, 실제 모양 덤벨·바벨)이 시작 → 끝 두 동작을 하고, 주황 화살표(`ARROW` 표)가 움직임을 짚는다. 카드에서는 회색 패널 위에 놓인다. `window.exerciseSVG(id)`, 자세는 `POSES` 표(몸통 기울기 + 팔다리 각도). 운동을 추가하면 자세·화살표도 넣는다(없으면 서 있는 그림).
- 칸 수: 시간 아래 `days × exercises`(1–6 × 1–10). 플랜의 `perDay` 로 저장되고, AI 는 날마다 정확히 그 수만큼 채운다.

- 목표(Goals): 사람 그림(`body.js`, 앞·뒤 전환, 남색 몸에 흰 선으로 나뉜 근육)에서 근육을 골라 순위를 매긴다(`goals: [{id, detail}]`, 최대 6개). 근육 13개 = 목표 13개: 어깨·승모·가슴·등·이두·삼두·전완·복근(`core`)·옆구리·엉덩이·허벅지(`quads`)·햄스트링·종아리. 근육에 마우스를 대면 흰 반투명 + "+", 누르면 목록 맨 아래에 추가, 고른 근육은 순위 색(빨강·주황·노랑·초록·파랑·보라)과 숫자. 목록 줄은 꾹 눌러 끌어서 순서(키보드 Alt+↑↓), ×로 빼기. 옛 `arms` 는 이두+삼두, `legs` 는 허벅지+햄스트링으로 풀고(`coach.js` `upgradeGoals`, 화면·서버 공용), 옛 Aim·Fix·Custom·글 목표는 버린다. 규칙은 `coach.js` 의 `GOALS`(부위 비중 `m`, 핵심 운동 묶음 `key`, 한 줄 `rule`). 순위가 주간 세트 목표를 정한다(#1 16–20, #2 12–16, #3+ 10–12). 서버는 상위 3개 목표의 핵심 운동이 빠지면 빈 칸을 채우거나 목표에 가장 덜 쓰이는 칸을 바꾸는 제안을 맨 앞에 넣고, 핵심 운동을 빼는 모델 제안은 버린다.
- 화면: 평소에는 운동 보드만(넓게). 보드 위 Edit workout 을 누르면 위에 두 줄 패널(About you·시간·분할·기구)과 오른쪽 메뉴(Goals·Level·Build my plan·Suggestion)가 함께 열린다. 플랜이 비어 있으면 처음부터 열려 있다.
- 운동 88개(`exercises.json`, 그림은 `figures.js` 의 `POSES`·`ARROW`, 모든 id 에 자세가 있어야 함). 편집기 검색은 이름·근육 + `ALIAS`(예: side → Side Lateral Raise).
- About you: 성별·나이·키·몸무게·부상/제한·다른 운동(`profile`, 다른 운동은 `other` 로 전송), 덤벨(`dumbbells`: `{mode:"fixed",pairs:[{kg,count}]}` 또는 `{mode:"adjustable",min,max,step}`), 바벨 최대 무게(`barbellMax`). 처음 Build 를 누르면 질문 창이 먼저 뜬다(`asked`, Skip 가능). 서버가 범위를 다시 확인한다.
- `coach.js`(화면·서버 공용): 세트당 시간(폭발·고중량 3분, 근비대 2.5, 고반복·버티기 2) + 준비 5분, 주간 부위별 세트 수(보조근은 ½)·훈련 일수·동작 패턴(push/pull/squat/hinge/jump/core) 분석, 무게 맞추기(덤벨은 가진 무게 중 가장 가까운 것, 두 손 운동은 같은 무게 2개 필요, 바벨은 최대 무게까지).
- 운동마다 `kg`(덤벨은 한 개 무게, 바벨은 전체, 0 = 맨몸). 제안은 `swap`(다른 운동) / `dose`(같은 운동의 세트·반복·무게) 두 종류, 목표 영향 순으로 최대 4개. 서버가 칸·기구·그날 중복·시간 초과를 검사해서 버린다. Review 때는 코드로 계산한 분석표를 AI 에 같이 보낸다.
- 제안 카드에 마우스를 올리면 카드 테두리와 바꿀 칸이 주황색으로 강조된다.

## Vercel 환경변수
| 이름 | 필수 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | 예 | Claude API 키 |
| `AI_MODEL` | 아니오 | 기본 `claude-sonnet-5-5` |
| `ALLOWED_EMAILS` | 아니오 | AI 를 쓸 수 있는 계정(쉼표 구분). 기본 `tcoaep@gmail.com`, `*` 이면 로그인한 모든 계정 |
