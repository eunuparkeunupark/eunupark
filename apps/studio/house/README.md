# House (EP Studio)

studio.eunupark.com/house/ — floor plans with walls, rooms, doors, windows and furniture, in 2D and 3D.

| File | What |
|---|---|
| `index.html` | Layout, styles, SSO boot (`window.__houseAuth` → `house_users/{uid}/projects`, or `null` = this browser only) |
| `js/plan.js` | Plan model in cm (x right, y down). Walls share endpoints; `addWall` splits and merges, `wallGeo` builds mitered outlines, `faces`/`syncRooms` find rooms, templates |
| `js/view2d.js` | 2D canvas: drawing, selection, handles, dragging, snapping, labels. Furniture moves in 0.5 cm steps; `hug` pushes it flush against the nearest wall face (its rotated footprint) and, when a perpendicular wall is close too, into the room corner. Furniture also snaps to other furniture (parallel faces, weak threshold `snapTh`). Measurement lines (`plan.dims`), lock, mirror, trace image (`app.bg`) with calibration |
| `js/view3d.js` | three.js scene: walls with openings, floors, furniture, Sky (orbit) / Eyes (first person inside the house), cut-away walls. Eyes: `walk()` flies the camera down into the room you were looking at, WASD, look by dragging with the right or left button like Roblox, no pointer lock, ← → also turn (touch: left half walks, right half looks), head bob driven by distance walked (`gait`, `me` is the body, the camera sways around it), walls and furniture block (`solidsOf`, `step`), doors open when you come near (`doorModel` leaves), ceilings and extra indoor light only show here, eye height = body height − 11 cm. **Renders on demand**: nothing is drawn while nothing changes. Anything that changes the picture must call `invalidate()` (`invalidate(true)` also redraws the shadow map: sun, objects, walls, doors) or `kick()` (camera or body state); `tick` keeps going only while something still moves, draws at most 60 times a second on any monitor, and stops when 3D is closed or the tab is hidden. Pixel ratio is 1 by default (View menu: 1×, 1.5×, 2×, `ephouse-ratio3d`), exported 3D PNGs are always 2×. `__house.v3.stats` counts draws |
| `js/catalog.js` | The list of all items (228) and the older furniture; re-exports the files below. Small items (`on`) rest on what is under them: `restZ`, `ridersOf` |
| `js/props.js` | More items: books, plants, tabletop, electronics, rugs, curtains, kids, hobby, outdoor, structure |
| `js/openings.js` | 12 doors and 7 windows with casing, hinges, handles, sills. `leaf` says how it opens (swing, double, slide, barn, fold, up, none) and drives the 2D symbol, the 3D motion and the panel buttons |
| `js/tex.js` | Generated textures: 17 floors, 24 wall finishes (`WALLS`), lawn and sky outside. `cm` is the real size of one tile |
| `js/kit.js` | Shared modelling tools and cached materials (`M` picks wood, fabric, leather … by colour and roughness; `t: ''` = plain). `fuse` merges a model by material |
| `js/post.js` | Ambient occlusion and output pass, only on capable desktops (`?hq=0`/`1` forces it, the occlusion turns itself off when slow). Edges are smoothed in its own 4× buffer, so the canvas has no antialiasing of its own |
| `js/thumbs.js` | Offscreen renderer for card thumbnails and 2D top views |
| `js/panel.js` | Left (catalog, new-wall defaults, measurement list) and right (properties) panels. The right panel is hidden when nothing is selected. Multi-colour items get one colour row per part (`cs`) |
| `js/ai.js` | Floor plan or room photo → house. Sends the image at the largest size the model sees unscaled (`fitSize`), asks twice (`read`, then `check` with the first reading drawn over the image), snaps walls and openings to the drawn wall bands pixel by pixel (`refine`), takes the scale from the written dimensions (`scaleOf`), then `toPlan` straightens, joins corners and T-junctions and adds openings, rooms, finishes and furniture |
| `../api/floorplan.js` | Vercel function: Claude vision with a JSON schema, streamed. Its lists of types must match the catalog (checked in `tests/sso/studio.cjs`). Needs `ANTHROPIC_API_KEY`; only `ALLOWED_EMAILS` (Firebase ID token); `AI_MODEL_VISION` overrides the model |
| `js/main.js` | App state, history, saving, home screen, top bar (same look as the Design editor: title row + toolbar with Export / Zoom menus and the tool icons), 2D/3D, Wall and Sky/Eyes buttons, height bar (100–210 cm, 5 cm steps, default 170), export/import, shortcuts |

Saved document: `{ name, updated, thumb, data }`, `data` is the plan JSON string (may carry the trace image `bg`, kept out of undo). Walls may carry a finish per side, `sl` (left of a→b) and `sr` = `{ f: finish, c: colour }`; without it the side is plain paint in `w.c`. Rooms may carry `trim` `{ b: baseboard (on unless false), c: crown, w: wainscot }`. Item fields: `cs` part colours, `mx` mirrored, `lock`. Exported files are `.ephouse` (`{ app: 'ep-house', v: 1, name, plan }`).

3D in metres: X = x / 100, Z = y / 100, item rotation `r` degrees clockwise on screen → `rotation.y = -r°`. Floors sit at y 0 and the ground at -0.06 so they never share a plane.

Floors are per-pixel tileable textures (`floorMaps`: colour + height → bump map in 3D), 1024 px in 3D, 512 in 2D.
