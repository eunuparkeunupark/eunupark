# Design

A browser-based canvas design editor: size presets, a shape library (shapes, flowchart, arrows, callouts, equation), lines, rich text, images, a Layers panel (press-and-hold to reorder, Shift+click to select several, Merge to group), center snap guides, and Save as PNG or as a text design spec. Older multi-page designs open page 1; the other pages stay in the saved data. Single static `index.html`, no build step. Requires sign-in (WAE SSO). Designs are saved to the account in Firestore (`design_users/{uid}/projects|images`); large images (over ~900KB as data URL) stay in this browser only until Storage is enabled. Outside `*.eunupark.com` (local dev) it falls back to localStorage.

## Pro tools (Figma / Adobe style)

- **Toolbar** keeps the quick controls: fill (color or gradient), border color, weight and dash, arrowhead, shadow, image crop, and the page Background when nothing is selected. Several selected layers get the same buttons and one set of resize handles around all of them, so you can resize them together without merging. The right panel holds the details. The "Saved" status sits at the top right. A blinking text caret appears only while you are typing in a text box or shape; clicking anywhere else (layers, slides, empty canvas) ends the edit.
- **Properties panel** (right side, toggle in the toolbar): X, Y, W, H and rotation fields. You can type a sum (`100+20`) or change the current value (`+10`, `*2`, `/2`), drag a field's label to scrub, and press ↑/↓ (Shift ×10). There is also an aspect-ratio lock. With nothing selected the panel shows the page: background, canvas size, layout grid, rulers and guides, document colors, and Export.
- **Align and distribute**: Alt+A, D, H, W, S, V align. With one layer selected it aligns to the page. Alt+Shift+H and Alt+Shift+V distribute.
- **Per layer**:
  - opacity (keys 1…0 set 10%…100%) and blend mode
  - corner radius on rectangles and images
  - flip with Shift+H and Shift+V
  - lock with Ctrl/⌘+Shift+L or the lock icon in Layers (a locked layer can't be clicked on the canvas)
  - hide with Ctrl/⌘+Shift+H
- **Fill**: the color popover has Solid and Gradient tabs. Gradient has Linear or Radial, eight direction buttons plus an exact angle, and a bar where you add, move, or drag off color stops. Each stop has its own color and opacity.
- **Color picker**: an eyedropper, where the browser supports `EyeDropper`, plus document colors saved with the design (`colors`).
- **Text**: letter spacing, case (UPPER, lower, Title), strikethrough, and Korean fonts (Asta Sans, Noto Sans KR, Noto Serif KR).
  - Drag over characters while typing to style just them: size, font, bold, color, highlight, outline. With nothing selected, the change applies to the whole box.
  - Text color can be a gradient (the same Solid/Gradient popover). A box gradient spans the whole text block. A gradient on selected characters runs along those characters.
  - Text outline (color and weight) grows outward from the letters.
  - Text layers can cast a drop shadow.
  - Runs store `z` (size), `g` (gradient), `o`/`ow` (outline); the box stores `size`, `color` or `tgrad`, `tsc`/`tsw`.
  - Layout follows CSS line boxes (each line fits its largest run), so the page, PNG/JPG/PDF and SVG line up.
  - On the page, outlined text is drawn as two stacked copies (outline underneath, letters on top), because a gradient fill is a clipped background that the browser paints below its own stroke.
- **Images**: brightness, contrast, saturation, grayscale and blur, plus crop to a shape. Images can take a border too: it runs inside the edge along the crop outline (circle, rounded corners, any shape), solid, dashed or dotted.
- **View**:
  - Space+drag or the Hand tool (H) to pan, Shift+1 to fit, Shift+2 to zoom to the selection
  - rulers (Shift+R), with guides dragged out of a ruler. Layers snap to guides. To delete a guide, drag it back onto the ruler or off the page.
  - layout grid of columns (Ctrl/⌘+'), also snapped to
- **Editing**:
  - Alt+drag duplicates; hold Alt while resizing to resize from the center; hold Alt and hover to measure distances
  - Ctrl/⌘ while dragging turns snapping off
  - Ctrl/⌘+Alt+C and Ctrl/⌘+Alt+V copy and paste a style
  - `?` or Ctrl/⌘+/ shows every shortcut
- **Slides** (left panel): press and hold a slide, then drag it up or down to reorder (a mouse can drag right away; the list scrolls near its edges, Esc cancels). After you click a slide, Ctrl/⌘+C, X, V, D and Delete act on that slide, ↑/↓ change slides and Ctrl/⌘+↑/↓ move the slide. Selecting a layer sends those keys back to the layer. Shortcuts also work while the keyboard is in Korean input.
- **Export**:
  - PNG (optionally transparent), JPG, SVG (vector, text stays text) or PDF (one page per slide), at 1×, 2× or 3×
  - the selection only, one slide, chosen slides, or all slides
  - the text spec lists the new properties on an `Extras` line
- **Layer search** at the top of the Layers panel.

Data: these are optional fields on each layer, so older designs open unchanged:
- `op`, `blend`, `r`, `flipX`/`flipY`, `lock`
- `grad` `{t, a, stops:[{o,c,a}]}`, which wins over `fill`
- `ls` (em), `caps`, `strike` (text runs: `st`)
- `filt` `{br,ct,sat,gray,blur}`

Pages can hold `guides` `{x:[],y:[]}` and `grid` `{on,cols,gutter,margin}`. The project can hold `colors`, which is only written when the list isn't empty. Every visual property is drawn in three places that must agree:
- the DOM (`elNode`)
- the canvas (`drawEl`/`drawEls`, used for thumbnails and PNG/JPG/PDF)
- the SVG export (`svgEl`)

`assist.js` is what the AI chat at the bottom can do here (see `../README.md`, AI chat).
