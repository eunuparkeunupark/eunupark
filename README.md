# WHY

Monorepo for all Why services (`*.eunupark.com`).

| App | Dir | Stack | Notes |
|---|---|---|---|
| auth | `apps/auth` | Vercel Functions + static login | SSO, auth.eunupark.com — see `apps/auth/README.md` |
| home | `apps/home` | static | eunupark.com |
| memo | `apps/memo` | static (single HTML) | Firebase |
| design | `apps/design` | static (single HTML) | |
| games | `apps/games` | static | Firebase config present |
| connect | `apps/connect` | static + Firebase rules | whyconnect.eunupark.com |
| hot | `apps/hot` | Vite + React + Vercel `/api` | Firebase |
| pin | `apps/pin/pinit-app` | Vite + React | Firebase |
| study | `apps/study/app` | Vite + React + TS, `api/`, Python `tools/` | Firebase |
| invest | `apps/invest` | Node + static `public/` + `/api` + crons | Firebase |

## Deploying (Vercel)
One Vercel project per app. Set **Root Directory** to the app dir (`apps/<name>`; for pin use `apps/pin/pinit-app`).
Each app keeps its own `vercel.json` and lockfile; nothing is shared yet.

## Do not commit
- `.env*` (except `.env.example`)
- `apps/study` question banks (`bank*.json`) — College Board content

## Workflows
`.github/workflows/cron-news.yml` pings the whyinvest cron endpoint (needs `CRON_SECRET`, `SITE_URL` secrets).
