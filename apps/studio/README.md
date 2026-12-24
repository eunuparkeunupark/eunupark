# EP Studio

studio.eunupark.com. Design, Video, Music, Photo (formerly Image Edit) and House in one Vercel project (`studio`, Root Directory `apps/studio`).

| Path | Tool | Folder | Firestore |
|---|---|---|---|
| `/` | Home: tool cards + Recent (projects from all four tools, newest first, tool logo top left) | `index.html` | reads all four `…/projects` |
| `/design/` | Design | `design/` | `design_users/{uid}` |
| `/video/` | Video | `video/` | `video_users/{uid}/projects` |
| `/music/` | Music | `music/` | `music_users/{uid}/projects` |
| `/photo/` | Photo | `photo/` | `imageedit_users/{uid}/projects`, `presets` |
| `/house/` | House | `house/` | `house_users/{uid}/projects` |

Each tool keeps its own `index.html`, its own `wae/` copy (`scripts/sync-ui.sh`) and its own README. Tools use relative paths only, so they work under any folder.

The header in every tool is the Studio logo (links to `../`) and the tool tabs. `studio.css` styles them.

Every home screen (Studio home and each tool's New/Old screen) uses the same look, taken from Design: the `sh-*` classes in `studio.css` (`sh-shelf`, `sh-row`, `sh-new`, `sh-old`, `sh-th`, `sh-del`…). The prefix keeps them apart from each tool's own classes.

Recent on the Studio home reads `orderBy('updated','desc')`, 100 per tool. Design saves a small first-page JPEG `thumb` with each design (old designs get one the next time the Design home shows them); Photo and House already save `thumb`; Video and Music cards show length and BPM. Cards open `design/#d-<id>` or `<tool>/#/p/<id>`.

`api/subs.js` is the Video subtitle API (`ANTHROPIC_API_KEY`). Video calls `/api/subs`.

`vercel.json` redirects `/design` to `/design/` (and the same for the other tools), so relative paths resolve inside the tool folder.

Notes:
- Collection names keep the old app names, so saved projects carry over.
- Browser storage (IndexedDB media, samples and original photos, PC folder handles) is per domain. Media added on the old design., video., music. or imageedit. domains has to be added again on studio.eunupark.com.
