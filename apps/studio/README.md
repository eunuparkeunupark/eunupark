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

Every editor has the same bar on top: a title row (home, the project name to type over, save state) and one row of plain icon tools. Design and House have their own copy of it; Video, Music and Photo share the `.st-bar` rules in `studio.css` and `studio-bar.js` (`stBar.init/name/state`: rename, save state). In those three, the switches at the right end of the title row (`.st-panels`, `data-ui`) turn each panel on and off, and tools of a panel that is off go grey (`.grp[inert]`). Put new buttons in the tool row, not as floating boxes.

Recent on the Studio home reads `orderBy('updated','desc')`, 100 per tool. Design saves a small first-page JPEG `thumb` with each design (old designs get one the next time the Design home shows them); Photo and House already save `thumb`; Music cards show BPM. Video cards show the first frame of the timeline with the length at the bottom right, and play a small 5x preview on hover: the Video home makes both (`video/js/peek.js`), the thumbnail is saved inside the project's `data`, the preview stays in that browser (IndexedDB `epvideo`), and `studio-peek.js` plays it on both homes. Cards open `design/#d-<id>` or `<tool>/#/p/<id>`.

`api/subs.js` is the Video subtitle API (`ANTHROPIC_API_KEY`). Video calls `/api/subs`.

## AI chat

The long pill at the very bottom of every editor (`studio-ai.js`, `stAI.init`, looks `.st-ai*` in `studio.css`). The person types what they want and it happens: the browser sends the chat and a short JSON of the open project to `api/assist.js`, the model answers with tool calls, the browser runs them and sends the results back until it is done. One message is one undo step (Undo in the chat, or Ctrl+Z).

- `api/_lib/assist-tools.js`: the instructions and tool definitions of all five tools. Only the server's copy counts.
- `music/js/assist.js`, `video/js/assist.js`, `photo/js/assist.js`, `design/assist.js`, `house/js/assist.js`: the same tool names, run with the tool's own functions. Values from the AI are checked there like values from anyone else.
- `api/assist.js` env: `ANTHROPIC_API_KEY` (required), `AI_MODEL_ASSIST` (default in the file), `ALLOWED_EMAILS` (comma separated). Only signed-in allowed accounts, 100 calls in 10 minutes each (one message is a few calls). Other accounts don't see the pill.
- The AI sees small pictures only in Photo (the open photo, about 768 px) and when it asks to look (Video frames, Design page, House plan).
- Tests: `tests/unit/studio-assist.test.mjs`, `tests/sso/assist.cjs` (the model is faked).

`api/cloud.js` is the Music Cloud (Firebase Storage of `whyhot-60910`, called with the user's own login token): the official sounds, every member reads, only `ALLOWED_EMAILS` adds and deletes (also enforced by `firebase/storage.rules`). It needs no key and no package.

`vercel.json` redirects `/design` to `/design/` (and the same for the other tools), so relative paths resolve inside the tool folder.

Notes:
- Collection names keep the old app names, so saved projects carry over.
- Browser storage (IndexedDB media, samples and original photos, PC folder handles) is per domain. Media added on the old design., video., music. or imageedit. domains has to be added again on studio.eunupark.com.
