'use strict';
/* Drag the gap between two side-by-side (or stacked) panels to resize them; double-click resets.
   gutter(box, onDrag(g, pos), onReset(g)): box's visible in-flow children are the panels; a gap is the empty
   space between two neighbours. g = { i, axis: 'x'|'y', a, b (DOMRects at drag start), its (elements) }.
   Same file in apps/music, apps/video and apps/imageedit (each app deploys only its own folder). */
function gutter(box, onDrag, onReset) {
  let hint = document.getElementById('gutHint');
  if (!hint) { hint = document.createElement('div'); hint.id = 'gutHint'; hint.style.display = 'none'; document.body.appendChild(hint); }
  const items = () => [...box.children].filter((el) => { if (el.offsetParent === null) return false; const p = getComputedStyle(el).position; return p !== 'fixed' && p !== 'absolute'; });
  const find = (e) => {
    if (e.target !== box) return null;
    const its = items();
    for (let i = 0; i < its.length - 1; i++) {
      const a = its[i].getBoundingClientRect(), b = its[i + 1].getBoundingClientRect();
      if (b.left >= a.right - 1 && e.clientX >= a.right - 2 && e.clientX <= b.left + 2) return { i, axis: 'x', a, b, its };
      if (b.top >= a.bottom - 1 && e.clientY >= a.bottom - 2 && e.clientY <= b.top + 2) return { i, axis: 'y', a, b, its };
    }
    return null;
  };
  const place = (g, e) => {
    const r = box.getBoundingClientRect();
    hint.className = g.axis; hint.style.display = '';
    if (g.axis === 'x') { hint.style.left = `${e ? e.clientX : (g.a.right + g.b.left) / 2}px`; hint.style.top = `${r.top + r.height / 2}px`; }
    else { hint.style.top = `${e ? e.clientY : (g.a.bottom + g.b.top) / 2}px`; hint.style.left = `${r.left + r.width / 2}px`; }
  };
  const show = (g) => {
    if (!g) { hint.style.display = 'none'; box.style.cursor = ''; return; }
    box.style.cursor = g.axis === 'x' ? 'col-resize' : 'row-resize'; place(g);
  };
  let dragging = false;
  box.addEventListener('pointermove', (e) => { if (!dragging && e.pointerType !== 'touch') show(find(e)); });
  box.addEventListener('pointerleave', () => { if (!dragging) show(null); });
  box.addEventListener('pointerdown', (e) => {
    const g = find(e); if (!g || e.button !== 0) return;
    e.preventDefault(); dragging = true; box.setPointerCapture(e.pointerId); hint.classList.add('on'); show(g);
    document.body.style.cursor = box.style.cursor;
    const mv = (ev) => { onDrag(g, g.axis === 'x' ? ev.clientX : ev.clientY); place(g, ev); };
    const up = () => {
      box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up);
      dragging = false; hint.classList.remove('on'); document.body.style.cursor = ''; show(null);
    };
    box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  });
  box.addEventListener('dblclick', (e) => { const g = find(e); if (g) onReset(g); });
}
