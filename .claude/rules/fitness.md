---
paths:
  - "apps/fitness/**"
---

# fitness (`apps/fitness`, fitness.eunupark.com)

- 정적 단일 HTML, AI 가 순위를 매긴 목표(사람 윤곽 그림 `body.js` 앞·뒤에서 근육 13개 중 골라 추가(근육 조각은 윤곽 clipPath 로 잘라 흰 선으로 나눔), 꾹 눌러 끌어 순서, 규칙은 `coach.js` 의 `GOALS`)·하루 시간에 맞춰 주간 분할(A·B·C…)을 짜 주고 교체를 제안.
- 평소엔 보드만, 보드 위 Edit workout 을 누르면 About you·시간·분할·기구 패널과 오른쪽 Goals·Level·Build·Suggestion 이 함께 열림(빈 플랜이면 열린 채 시작).
- 운동 88개, 그림은 `figures.js`(옆모습 + 옆으로 벌리는 동작은 앞모습 `view:'front'`).
- 반복 범위는 `coach.js` 의 `repRange`·`fitDose`(AI 반복·무게를 범위로, 벗어난 칸은 dose 제안).
- SSO + Firestore `fitness_users/{uid}/plans/main`(플랜 JSON).
- AI 는 `/api/plan`(Claude, env `ANTHROPIC_API_KEY`, `ALLOWED_EMAILS` 기본 tcoaep@gmail.com), 운동 목록 `exercises.json` 은 화면·서버 공용
