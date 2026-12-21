# EP Studio

studio.eunupark.com. Design, Video, Music and Photo (formerly Image Edit) in one Vercel project (`studio`, Root Directory `apps/studio`).

| Path | Tool | Folder | Firestore |
|---|---|---|---|
| `/` | Home: one card per tool | `index.html` | none |
| `/design/` | Design | `design/` | `design_users/{uid}` |
| `/video/` | Video | `video/` | `video_users/{uid}/projects` |
| `/music/` | Music | `music/` | `music_users/{uid}/projects` |
| `/photo/` | Photo | `photo/` | `imageedit_users/{uid}/projects`, `presets` |

Each tool keeps its own `index.html`, its own `wae/` copy (`scripts/sync-ui.sh`) and its own README. Tools use relative paths only, so they work under any folder.

The header in every tool is the Studio logo (links to `../`) and the tool tabs. `studio.css` styles them.

`api/subs.js` is the Video subtitle API (`ANTHROPIC_API_KEY`). Video calls `/api/subs`.

`vercel.json` redirects `/design` to `/design/` (and the same for the other tools), so relative paths resolve inside the tool folder.

Notes:
- Collection names keep the old app names, so saved projects carry over.
- Browser storage (IndexedDB media, samples and original photos, PC folder handles) is per domain. Media added on the old design., video., music. or imageedit. domains has to be added again on studio.eunupark.com.
