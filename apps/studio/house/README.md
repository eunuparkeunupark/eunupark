# House (EP Studio)

studio.eunupark.com/house/ — floor plans with walls, rooms, doors, windows and furniture, in 2D and 3D.

| File | What |
|---|---|
| `index.html` | Layout, styles, SSO boot (`window.__houseAuth` → `house_users/{uid}/projects`, or `null` = this browser only) |
| `js/plan.js` | Plan model in cm (x right, y down). Walls share endpoints; `addWall` splits and merges, `wallGeo` builds mitered outlines, `faces`/`syncRooms` find rooms, templates |
| `js/view2d.js` | 2D canvas: drawing, selection, handles, dragging, snapping, labels. Furniture moves in 0.5 cm steps; `hug` pushes it flush against the nearest wall face (its rotated footprint) and, when a perpendicular wall is close too, into the room corner |
| `js/view3d.js` | three.js scene: walls with openings, floors, furniture, orbit / walk, cut-away walls |
| `js/catalog.js` | Procedural furniture, doors, windows, floor textures, colours |
| `js/thumbs.js` | Offscreen renderer for card thumbnails and 2D top views |
| `js/panel.js` | Left (catalog) and right (properties) panels |
| `js/main.js` | App state, history, saving, home screen, top bar (same look as the Design editor: title row + toolbar with Export / Zoom menus and the tool icons), 2D/3D and Wall buttons, export/import, shortcuts |

Saved document: `{ name, updated, thumb, data }`, `data` is the plan JSON string. Exported files are `.ephouse` (`{ app: 'ep-house', v: 1, name, plan }`).

3D in metres: X = x / 100, Z = y / 100, item rotation `r` degrees clockwise on screen → `rotation.y = -r°`. Floors sit at y 0 and the ground at -0.06 so they never share a plane.
