# Fitness

fitness.eunupark.com — AI가 목표(Goal)와 하루 운동 시간에 맞춰 주간 분할 운동(A, B, C …)을 짜 주는 정적 단일 HTML 앱.

- 로그인: SSO(auth.eunupark.com) + Firebase(whyhot-60910). 플랜은 Firestore `fitness_users/{uid}/plans/main`(`{updated, data}`, data 는 JSON 문자열). 로그인 전·다른 호스트에서는 이 브라우저(`localStorage` `wae-fitness`)에만 저장.
- AI: `api/plan.js` 가 Claude 를 부른다. `task: "build"`(플랜 짜기) / `"review"`(교체 제안). 운동 목록은 `exercises.json`(`[id, 이름, 주동근, 보조근, 필요한 기구]`)이고 클라이언트·서버가 같이 쓴다.
- 기구: 오른쪽 체크 목록(Dumbbells · Barbell + rack · Bench · Pull-up bar · Dip bars · Push-up bars · Cable machine · Leg press · Plyo box, id 는 `GEAR`). 플랜의 `gear` 로 저장(옛 `equip` gym/home/bw 는 자동 변환). 운동의 필요한 기구는 `["db","bench"]` 처럼 모두 필요, `"barbell|dip"` 은 둘 중 하나, `[]` 는 없어도 됨. 서버는 가진 기구로 할 수 있는 운동만 AI 에 보여 주고, 답에서도 못 하는 운동은 버린다. 편집기에서는 못 하는 운동에 `Needs: …` 를 띄운다(골라도 됨).
- 운동 그림은 `figures.js` 가 코드로 그린다(외부 이미지 없음): 사용자 디자인("No name 8" 흰 인형)을 참고한 관절 인형(흰 몸 + 진한 외곽선, 먼 쪽 팔다리 회색, 실제 모양 덤벨·바벨)이 시작 → 끝 두 동작을 하고, 주황 화살표(`ARROW` 표)가 움직임을 짚는다. 카드에서는 회색 패널 위에 놓인다. `window.exerciseSVG(id)`, 자세는 `POSES` 표(몸통 기울기 + 팔다리 각도). 운동을 추가하면 자세·화살표도 넣는다(없으면 서 있는 그림).
- 칸 수: 시간 아래 `days × exercises`(1–6 × 1–10). 플랜의 `perDay` 로 저장되고, AI 는 날마다 정확히 그 수만큼 채운다.

## Vercel 환경변수
| 이름 | 필수 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | 예 | Claude API 키 |
| `AI_MODEL` | 아니오 | 기본 `claude-sonnet-5-5` |
| `ALLOWED_EMAILS` | 아니오 | AI 를 쓸 수 있는 계정(쉼표 구분). 기본 `tcoaep@gmail.com`, `*` 이면 로그인한 모든 계정 |
