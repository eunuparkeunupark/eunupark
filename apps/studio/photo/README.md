# Image Edit

Browser photo editor at studio.eunupark.com/photo/, aiming at Adobe Lightroom's Develop module. Static files, no build step, structured like Video (`apps/studio/video`): `index.html` (layout + CSS + SSO), `grade.js` (WebGL develop engine, ES module) and classic scripts in `js/` that share one global scope, loaded in order — `core.js` (helpers, storage, image decode, project model, history), `view.js` (preview, zoom/pan, before/after, clipping, histogram, white-balance picker), `props.js` (right panel: tabs and Develop sections), `presets.js` (presets, amount, my presets, copy/paste settings), `main.js` (home, routing, export, settings, keys). Requires sign-in (WAE SSO).

- **Home**: New — Upload File (PNG / JPG / WebP, also drag-and-drop or paste), Upload `.EPIE` (not yet — shown as Soon). Record — saved edits with a thumbnail of the current look, name and date (`YYYYMMDD`).
- **Editor**: preview on the left (wheel to zoom at the cursor, drag to pan, double-click or `Z` for Fit / 100%), panel on the right with tabs 기본 · 프리셋 · 마스크 (Soon) · 기록. Top bar: before/after split (`Y`, hold `\` for the original), clipping overlay (`J`), zoom, hide panel; undo/redo, export, settings.
- **기본** (`grade.js`, one shader for preview and export; small-radius and large-radius blur textures feed texture/sharpening and clarity/dehaze): histogram with clipping triangles, then sections that open/close, show a dot when changed, can be switched off for a moment (eye) and reset:
  - 기본: profile (color / B&W), white balance (as shot, auto, daylight, cloudy, shade, tungsten, fluorescent, custom + eyedropper `W`), temperature, tint; tone with 자동 (exposure ±5 EV, contrast, highlights, shadows, whites, blacks); presence (texture, clarity, dehaze, vibrance with skin protection, saturation).
  - 톤 곡선: point curve RGB / R / G / B (click to add, drag, double-click or right-click to remove) over the histogram, plus parametric regions (highlights, lights, darks, shadows).
  - 색상 혼합: 8 colors × hue / saturation / luminance; with the B&W profile it becomes a B&W mix.
  - 색 보정: shadow / midtone / highlight / global wheels (hue + saturation, luminance slider; double-click a wheel to clear), blending, balance.
  - 세부: sharpening (amount, radius, detail, masking), noise reduction (luminance, color).
  - 광학: vignetting correction, defringe. 효과: post-crop vignette (amount, midpoint, roundness, feather, highlights), grain (amount, size, roughness).
  - Double-click a slider to reset it; the number next to it can be typed.
- **프리셋**: 30 built-in presets in groups (기본, 인물, 풍경, 필름, 시네마틱, 빈티지, 크리에이티브) with live thumbnails of the photo, an amount slider (0–200%, presets replace each other on the same base), my presets (save the changed sections; Firestore `imageedit_users/{uid}/presets`), copy / paste settings (`Ctrl+Shift+C` / `Ctrl+Shift+V`, across photos through localStorage).
- **기록**: history (every change, click to go back; `Ctrl+Z` / `Ctrl+Shift+Z`, last 100 kept) and named snapshots.
- **Export** (`Ctrl+E`): JPEG / PNG / WebP, quality, size (original or long edge), file name. Rendered at full resolution with the same shader (capped by the GPU texture limit, 8192 px).
- **Storage**: project (settings, history, snapshots JSON + a small thumbnail) in Firestore `imageedit_users/{uid}/projects/{id}`. The original photo never leaves the device: it is kept in this browser's IndexedDB (`epimage`); on another device the editor asks to relink it. Outside `*.eunupark.com` (local dev) projects are saved in localStorage.
- **Not yet** (planned): crop / straighten / transform, masks (brush, linear, radial, AI subject / sky / background, color / luminance range), spot removal, `.EPIE` files.
