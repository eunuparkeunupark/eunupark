# Eunu Park

Monorepo for all services on `*.eunupark.com`.

| App | Dir | Stack | Notes |
|---|---|---|---|
| auth | `apps/auth` | Vercel Functions + static login | SSO, auth.eunupark.com — see `apps/auth/README.md` |
| services | `apps/services` | static | eunupark.com (main + settings) |
| memo | `apps/memo` | static (single HTML) | Firebase |
| studio | `apps/studio` | static + `/api/subs` | EP Studio — Design, Video, Music and Photo in one app (studio.eunupark.com) |
| studio/design | `apps/studio/design` | static (single HTML) | Design — SSO + Firestore `design_users/{uid}` |
| studio/music | `apps/studio/music` | static (single HTML) | EP Music — simplified web DAW (playlist, piano roll, WAV export) — SSO + Firestore `music_users/{uid}/projects`, uploaded samples in IndexedDB |
| studio/photo | `apps/studio/photo` | static (single HTML) | Photo — Lightroom-style photo editor (WebGL develop, presets, history, export) — SSO + Firestore `imageedit_users/{uid}/projects`·`presets`, originals in IndexedDB |
| fitness | `apps/fitness` | static (single HTML) + `api/plan` | Fitness — AI weekly workout split from goal + daily time (Claude, env `ANTHROPIC_API_KEY`) — SSO + Firestore `fitness_users/{uid}/plans/main` |
| group | `apps/group` | static (HTML + ES modules) | Group — groups with chat channels, WebRTC voice/video calls (Firestore signaling, STUN only) and a plan calendar; join by invite link/code — SSO + Firestore `group_groups/{gid}/…`, `group_invites/{code}` |
| world | `apps/world` | static (HTML + ES modules, three.js) | EP World — a 3D Boston-style park where everyone online walks around together (meant to replace the Games lobby). Village art style (characters, buildings, real shadows), a city with a road and buildings outside the iron fence (view only), benches everywhere, third/first person (Ctrl), benches (Shift), chat (Tab), mic (head grows while you talk), mobile joystick/buttons. Presence + chat in Firestore `world_players`/`world_chat`, movement and voice over WebRTC mesh P2P (signals in `world_signals`, STUN only). Sports area: basketball, badminton and boxing — stand on a pad alone to practice, a second player on the other pad starts a 1v1; the smaller uid referees and broadcasts over P2P so passers-by can watch |
| lightworld | `apps/lightworld` | static (HTML + ES modules, canvas 2D) | Light World — a light 2D version of EP World: 3/4-view color map of EP World's central park (ground squashed, trees/lamps/benches/fences drawn upright and depth-sorted with characters) inside the fence (1m = 20px, layout exported from the 3D map by `tools/export-park.cjs` into `data/park.json`), white characters shaped like EP World's 3D figure (feet, cone body, ball hands, round eyes that turn with facing), WASD to move with collisions, Space to jump, Shift to sit on benches/chairs or the ground (again to lie down), swings and rocking benches (`js/play.js`, pump with W, spin too fast and you fly off) and bikes (Shift on/off, W pedal, S brake, A/D steer; P2P `gp`·`sa`·`ah`·`bk`·`sr`), click trees to shake down fruit to pick up, throw and eat, three cats to pet that then follow you, swim in the pond / splash in the fountain (jump in, Space out, then shake off), emote (E) and dance (R) wheels, map (N), day/night synced with EP World, online list top-left, chat bottom-left + speech bubbles, proximity voice (fades out by ~27m, head grows while talking). Guests can enter with just a name. Chat, mic chain (RNNoise, gate, Opus 64k) and admin logs reuse EP World's code with `lightworld_*` collections; admin.eunupark.com/world has an EP World / Light World switch |
| chill | `apps/chill` | static (HTML + ES modules) | EP Chill — friends hang out in a room (`?r=<code>`, creator gets the crown; the bare URL is a lobby of live rooms with name, host, head count and call time; the host can name the room and lock it with a 4-digit password): cam/mic tiles (WebRTC mesh P2P, Firestore signaling, STUN only, negotiated DataChannel for games/photos), photo sharing (shown to everyone, not stored), per-person volume, EP World's voice chain (RNNoise + noise gate + compressor/limiter, Opus FEC), and party games played in the room with the smallest-uid member as host (word chain with a card in the current player's tile, omok, Fruit Bell, Color Cards, chess, liar, mafia; rule modules copied from EP World's desk games, bots). Guests join with a name. SSO + Firestore `chill_rooms/{rid}` (+ `call`·`call_signals`·`secret/pin`·`keys`); local BroadcastChannel demo off *.eunupark.com |
| tbh | `apps/tbh` | static (HTML + ES modules) | TBH — anonymous notes hung on strings at `/user/<handle>`; anyone can leave text or a photo without signing in, the owner edits the profile, replies and deletes — Firestore `tbh_users` |
| studio/video | `apps/studio/video` | static (single HTML) | Video editor — SSO + Firestore `video_users/{uid}/projects`, media in IndexedDB, MP4 export (WebCodecs) |
| games | `apps/games` | static + `api/networth` | games.eunupark.com — Firebase only for parties and trophies |
| connect | `apps/connect` | static (ES modules) | Connect — photo/video/music/post feed, connect.eunupark.com |
| admin | `apps/admin` | static | admin.eunupark.com — members, service plan, World logs |
| hot | `apps/hot` | Vite + React + Vercel `/api` | Firebase |
| home | `apps/home` | Vite + React | Firebase (bookmark board; formerly Pin) |
| study | `apps/study` | Vite + React + TS, `api/`, Python `tools/` | Firebase |
| invest | `apps/invest` | Node + static `public/` + `/api` + crons | Firebase |

## Deploying (Vercel)
One Vercel project per app. Set **Root Directory** to the app dir (`apps/<name>`).
Each app keeps its own `vercel.json` and lockfile. Shared design files live in `packages/wae-ui` and are copied into each app by `scripts/sync-ui.sh`. `.vercelignore` keeps sources, tests and tools out of the upload.
All apps share one Firebase project (`whyhot-60910`); the only rules file to publish is `firebase/firestore.rules`.
Login is SSO via `apps/auth` (`*.eunupark.com`).

## Do not commit
- `.env*` (except `.env.example`)
- `apps/study` question banks (`bank*.json`) — College Board content

## Workflows
`.github/workflows/cron-news.yml` pings the Invest cron endpoint (needs `CRON_SECRET`, `SITE_URL` secrets).

## Development
- Read `CLAUDE.md` first, then `.claude/rules/<app>.md` for the app you are changing (rules that came from real incidents: one Firebase project, per-app collection prefixes, one rules file, firebase-admin 13.x).
- `scripts/check.sh` before pushing (auth tests, JS syntax, Firestore rules tests when `firebase/` changed). `scripts/check.sh --full` adds rules tests, app builds and SSO browser tests (`tests/sso`, Playwright); CI (`.github/workflows/ci.yml`) runs the same on every PR and push.
- Dependencies: Dependabot (`.github/dependabot.yml`) opens weekly/monthly PRs; merge only when CI is green.
- Firestore rules tests: `cd firebase/test && npm test` (Firestore emulator, needs Java).
- Claude Code: `.claude/settings.json` hooks block `git push` when checks fail and `git commit` when secrets are staged; `.claude/skills/new-app` is the checklist for adding or migrating an app.
