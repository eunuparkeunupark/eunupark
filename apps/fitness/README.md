# Fitness

fitness.eunupark.com — AI가 목표(Goal)와 하루 운동 시간에 맞춰 주간 분할 운동(A, B, C …)을 짜 주는 정적 단일 HTML 앱.

- 로그인: SSO(auth.eunupark.com) + Firebase(whyhot-60910). 플랜은 Firestore `fitness_users/{uid}/plans/main`(`{updated, data}`, data 는 JSON 문자열). 로그인 전·다른 호스트에서는 이 브라우저(`localStorage` `wae-fitness`)에만 저장.
- AI: `api/plan.js` 가 Claude 를 부른다. `task: "build"`(플랜 짜기) / `"review"`(교체 제안). 운동 목록은 `exercises.json`(`[id, 이름, 주동근, 보조근, 장비]`)이고 클라이언트·서버가 같이 쓴다.
- 운동 그림은 앞·뒤 인체도 SVG 에 근육을 칠해서 그린다(외부 이미지 없음).

## Vercel 환경변수
| 이름 | 필수 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | 예 | Claude API 키 |
| `AI_MODEL` | 아니오 | 기본 `claude-sonnet-5-5` |
| `ALLOWED_EMAILS` | 아니오 | AI 를 쓸 수 있는 계정(쉼표 구분). 기본 `tcoaep@gmail.com`, `*` 이면 로그인한 모든 계정 |
