# Networth (LIFE FORTUNE) · 인생 재산 게임

배포: https://whygames.eunupark.com/networth/ — 이 폴더는 소스, 빌드 결과는 `apps/games/networth/`, AI 함수는 `apps/games/api/networth/`.

태어나서 80살까지 15개 챕터를 지나며 선택을 하고, **최종 재산이 더 많은 사람이 이기는** 픽셀 인생 게임.
지금 버전은 **Player 1 vs AI 라이벌 듀얼**. 엔진은 N명 기준으로 짜여 있어서 2~4인 멀티는 컨트롤러만 추가하면 됩니다.

## 실행

```bash
npm install
cp .env.example .env   # ANTHROPIC_API_KEY 입력 (이미 환경변수로 있으면 생략)
npm run dev            # http://localhost:5173/networth/  (클라 5173 + 로컬 API 서버 8787)
npm run build          # ../../networth 빌드 + ../../api/networth/_spec.json 생성 → 커밋
```

- 키가 없거나 AI 호출이 실패하면 **로컬 Director로 자동 전환**돼서 게임은 항상 진행됩니다. 타이틀 화면 칩에 `AI Director ON/OFF` 표시.
- 배포 환경: Vercel 함수 `apps/games/api/networth/*`가 같은 경로(`/api/networth/*`)를 제공. 로컬 `server/`는 개발용.
- **AI 비밀번호**: 타이틀에서 입력. 서버 환경변수 `NETWORTH_PASS`(기본값 없음, 안 넣으면 AI 꺼짐)와 맞아야 AI 호출, 아니면 로컬 Director.
- 모델 변경: `.env`에 `CLAUDE_MODEL=...` (기본 `claude-opus-5-5`)

## AI가 하는 일 (`server/`)

| 엔드포인트 | 시점 | 내용 |
|---|---|---|
| `POST /api/networth/director` | 챕터마다 × 플레이어 | 엔진이 걸러준 후보 중 **이번 챕터 메인 이벤트 2개 + 돌발 0~1개 + 사회 뉴스**를 고르고, 지금까지의 인생과 **맞물리는 보정**(성공확률 ±25%, 결과 배율 0.5~1.5, 맞춤 결과 문장), 도입 내레이션, AI 라이벌의 선택·대사를 생성 |
| `POST /api/networth/chronicle` | 게임 종료 | 두 인생의 연대기 문장, 칭호, 에필로그, 헤드라인 |

- 구조화 출력(zod 스키마) + 프롬프트 캐시 + 안전 거절 시 서버 측 자동 폴백(`fallbacks: "default"`) 사용.
- AI 응답은 클라 엔진(`sanitizePlan`)이 **반드시 검증·클램프** → 후보 밖 이벤트, 과도한 보정은 무시됩니다.
- 호출량: 한 판에 Director 30회(15챕터 × 2명) + 연대기 1회. 다음 챕터 요청은 "시간 경과" 화면에서 미리 보내 대기시간을 숨깁니다.

## 콘텐츠 (`src/data/`)

| 파일 | 내용 | 수량 |
|---|---|---|
| `events/ch01~15.ts`, `events/extraA~C.ts` | 챕터별 메인 이벤트 | 325개 |
| `randomEvents.ts` + `extraPack.ts` | 나이대별 돌발 이벤트 | 66개 |
| `worldEvents.ts` + `extraPack.ts` | 실제 역사(IMF·코로나·코인…) + 근미래 사회 이벤트, 두 플레이어 동시 영향 | 50개 |
| `synergies.ts` + `extraPack.ts` | 플래그 조합 시너지 (예: 영어유치원+의대 → 연봉↑) | 76개 |
| `jobs.ts` | 직업별 연봉 커브·은퇴·리스크·변동성 | 72개 |
| `origins.ts` | 출생 배경 (재벌 ~ 보육원) | 25개 |
| `rivals.ts` | AI 라이벌 성격 | 6명 |

선택지 총 980개, 플래그 240종. 새 이벤트는 아래 형식으로 추가하면 됩니다.

```ts
{ id: "c03_kinder", t: "유치원", q: "어떤 유치원에 갈까?", w: 6, c: [
  { l: "영어 유치원", d: "50만원/달", fx: { m: -1.8e7, s: { int: 5 }, f: ["english_kinder"] }, log: "영어 유치원을 감", tag: ["edu"] },
  { l: "숲 유치원", r: { p: 0.5, st: "hp", win: { s: { hp: 6 }, x: "성공 문장" }, lose: { x: "실패 문장" } } },
]}
```
- `fx` 효과: `m` 현금(원), `mp` 순자산 비율, `s` 스탯, `f`/`rf` 플래그 추가/제거, `job` 직업, `sal` 연봉 배율, `inv` 현금→자산 투자 비율, `ax` 자산 배율, `sell`, `loan`, `repay`, `marry`, `kids`, `life` 생활비 배율, `side` 연 부수입
- `req` 조건: `f`(모두) `nf`(없어야) `any`(하나 이상) `min`/`max` 스탯, `money`/`moneyMax`, `job`/`married`/`kids`
- `npm run validate` 로 id 중복·없는 직업·고아 플래그 검사

## 디자인 교체

- 색·그라데이션·테두리 등 **토큰은 `src/ui/theme.css` 맨 위 `:root`** 에 모여 있습니다.
- 픽셀 캐릭터는 `src/ui/pixel/sprites.ts`가 코드로 그립니다(나이대 5단계 × 기본/기쁨/슬픔). 직접 만든 스프라이트로 바꾸려면 `src/ui/components/PixelCharacter.tsx`에서 이미지 경로를 반환하도록 교체.
- 폰트: Inter(영문) + Noto Sans KR(한글), `index.html`에서 로드.

## 구조

```
server/            Express + Claude API (키는 서버에서만 사용)
src/engine/        순수 게임 로직 — UI·네트워크 무관
  game.ts          게임 생성/이벤트 실행/챕터 경과
  director.ts      후보 추출 · AI 응답 검증 · 로컬 폴백 Director · 라이벌 휴리스틱
  economy.ts       연봉·세금·생활비(물가)·자산 수익률·경기 사이클·개인파산
  rules.ts         조건 판정 · 효과 적용 · 확률 · 시너지
src/ui/screens/    Title → OriginReveal → Chapter → Chronicle → Result
scripts/sim.ts     헤드리스 밸런스 시뮬레이터 (npm run sim 1000)
```

## 멀티(2~4인) 확장 포인트

- `createGame({ players: [...] })` 배열에 플레이어 추가, `controller: "human" | "ai"`
- `ChapterScreen`의 `HUMAN`/`RIVAL` 인덱스 고정 부분을 "현재 턴 플레이어" 루프로 바꾸면 핫시트 멀티
- 온라인 멀티는 `PlayerState`/`GameState`가 직렬화 가능한 순수 객체라 서버 동기화에 그대로 사용 가능
