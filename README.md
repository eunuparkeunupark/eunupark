# WHY

Monorepo for all Why services (`*.eunupark.com`).

| App | Dir | Stack | Notes |
|---|---|---|---|
| auth | `apps/auth` | Vercel Functions + static login | SSO, auth.eunupark.com — see `apps/auth/README.md` |
| home | `apps/home` | static | eunupark.com |
| memo | `apps/memo` | static (single HTML) | Firebase |
| design | `apps/design` | static (single HTML) | |
| games | `apps/games` | static | no Firebase |
| connect | `apps/connect` | static + Firebase rules | whyconnect.eunupark.com |
| daily | `apps/daily` | static | whydaily.eunupark.com — 일기 SNS, Firebase |
| hot | `apps/hot` | Vite + React + Vercel `/api` | Firebase |
| pin | `apps/pin` | Vite + React | Firebase |
| study | `apps/study` | Vite + React + TS, `api/`, Python `tools/` | Firebase |
| invest | `apps/invest` | Node + static `public/` + `/api` + crons | Firebase |

## Deploying (Vercel)
One Vercel project per app. Set **Root Directory** to the app dir (`apps/<name>`).
Each app keeps its own `vercel.json` and lockfile; nothing is shared yet.
All apps share one Firebase project (`whyhot-60910`); the only rules file to publish is `firebase/firestore.rules`.
Login is SSO via `apps/auth` (`*.eunupark.com`).

## Do not commit
- `.env*` (except `.env.example`)
- `apps/study` question banks (`bank*.json`) — College Board content

## Workflows
`.github/workflows/cron-news.yml` pings the whyinvest cron endpoint (needs `CRON_SECRET`, `SITE_URL` secrets).
