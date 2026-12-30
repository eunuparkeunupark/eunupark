'use strict';
/* AI chat (../studio-ai.js): what the AI can do in a design. Tool names and inputs match api/_lib/assist-tools.js.
   index.html keeps everything in one closure, so it hands over what is needed here: designAssist({ S, page, … }). */
window.designAssist = (d) => {
  const { S, page, findEl, uid, clone, clamp } = d, { bad, num, str, hex, arr } = stAI, r1 = (v) => Math.round(v * 10) / 10;
  const LINE = new Set(['line', 'arrow']), BOX = new Set(['rect', 'ellipse', 'triangle', 'shape']);
  let mine = null; // history entry of this message: replaced as the AI goes on, so one message is one undo step
  function step(fn) {
    d.endEdit(); const again = mine !== null && S.hist[S.hi] === mine && S.hi > 0;
    if (again) { S.hist.splice(S.hi); S.hi--; }
    const base = S.hist[S.hi];
    try { return fn(); } finally { d.renderAll(); d.commit(); mine = S.hist[S.hi] !== base ? S.hist[S.hi] : null; } // also when it fails halfway
  }
  const leaves = (l) => l.flatMap((e) => (e.type === 'group' ? leaves(e.children) : [e]));
  const fonts = (es) => Promise.all([...new Set(es.filter((e) => e.font).map((e) => `${e.italic ? 'italic ' : ''}${e.bold ? 700 : 400} 40px "${e.font}"`))].map((f) => document.fonts.load(f, '가Aa').catch(() => {})));

  /* a line is told by its own height, not by the taller box that makes it easy to grab */
  function brief(e) {
    const o = { id: e.id, type: e.type, ...(e.type === 'shape' && { shape: e.kind }), ...(e.name && { name: str(e.name, 60) }), x: r1(e.x), y: r1(LINE.has(e.type) ? e.y + e.h / 2 : e.y), w: r1(e.w), h: LINE.has(e.type) ? undefined : r1(e.h) };
    if (e.rot) o.rotate = r1(e.rot); if ((e.op ?? 1) < 1) o.opacity = Math.round(e.op * 100); if (e.lock) o.locked = true; if (e.hidden) o.hidden = true;
    if (e.type === 'group') { o.children = e.children.slice(0, 60).map(brief); return o; }
    if (BOX.has(e.type)) { if (e.grad) o.gradient = (e.grad.stops || []).map((s) => s.c); else o.fill = e.fill; if (e.r) o.radius = r1(e.r); }
    if (e.stroke && e.stroke !== 'none' && e.type !== 'text') { o.stroke = e.stroke; o.stroke_width = e.sw; }
    if (e.shadow) o.shadow = true;
    if (e.text) { o.text = str(e.text, 600); for (const k of ['font', 'size', 'color', 'align']) o[k] = e[k]; if (e.bold) o.bold = true; if (e.italic) o.italic = true; if (e.lh) o.line_height = e.lh; if (e.runs && e.runs.length > 1) o.mixed_styles = true; }
    return o;
  }
  const words = (p) => leaves(p.els).filter((e) => e.text).map((e) => str(e.text, 80)).slice(0, 12);
  const state = (lite) => ({
    name: S.proj.name, width: S.proj.w, height: S.proj.h, open_page: S.pi + 1, selected: S.multi.length ? S.multi : S.sel ? [S.sel] : [],
    page: { background: page().bg, elements: page().els.slice(0, lite ? 120 : 400).map(brief) },
    pages: S.proj.pages.map((p, i) => ({ page: i + 1, background: p.bg, elements: p.els.length, ...(i !== S.pi && !lite && { text: words(p) }) })),
  });

  function set(e, i, fresh) {
    const W = S.proj.w, H = S.proj.h, M = 4 * Math.max(W, H), line = LINE.has(e.type);
    if (!fresh && (i.x != null || i.y != null)) d.translateEl(e, i.x == null ? 0 : num(i.x, -M, M, e.x) - e.x, i.y == null ? 0 : num(i.y, -M, M, e.y) - (line ? e.h / 2 : 0) - e.y);
    if (typeof i.name === 'string') { if (i.name.trim()) e.name = str(i.name, 60).trim(); else delete e.name; }
    if (i.opacity != null) { const o = num(i.opacity, 0, 100, 100) / 100; if (o < 1) e.op = o; else delete e.op; }
    if (e.type === 'group') return;
    if (i.w != null) { const w = num(i.w, 4, M, e.w); if ((e.type === 'image' || e.type === 'draw') && i.h == null) { if (e.type === 'draw') return; e.h = Math.round(e.h * w / e.w); } if (e.type !== 'draw') e.w = w; }
    if (i.h != null && !line && e.type !== 'text' && e.type !== 'draw') e.h = num(i.h, 1, M, e.h);
    if (i.rotate != null) e.rot = ((num(i.rotate, -3600, 3600, 0) % 360) + 360) % 360;
    if (typeof i.shadow === 'boolean' && !line) e.shadow = i.shadow;
    if (BOX.has(e.type)) {
      if (i.fill != null) { e.fill = i.fill === 'none' ? 'none' : hex(i.fill, e.fill); delete e.grad; }
      const g = i.gradient; if (g && typeof g === 'object') { const a = hex(g.from), b = hex(g.to); if (a && b) e.grad = { t: g.radial === true ? 'radial' : 'linear', a: num(g.angle, 0, 360, 180), stops: [{ o: 0, c: a }, { o: 1, c: b }] }; }
      if (i.radius != null && (e.type === 'rect' || e.kind === 'rect')) e.r = num(i.radius, 0, Math.min(e.w, e.h) / 2, 0);
    }
    if (e.type !== 'text' && e.type !== 'draw') {
      if (i.stroke != null && !(line && i.stroke === 'none')) { e.stroke = i.stroke === 'none' ? 'none' : hex(i.stroke, e.stroke); if (e.stroke !== 'none' && !(e.sw > 0)) e.sw = Math.max(2, Math.round(W / 480)); }
      if (i.stroke_width != null) { e.sw = num(i.stroke_width, 0, 400, e.sw || 2); if (line) { e.sw = Math.max(1, e.sw); const c = e.y + e.h / 2; e.h = Math.max(24, e.sw * 3); e.y = c - e.h / 2; } }
    }
    if (e.type !== 'text' && !BOX.has(e.type)) return;
    if (typeof i.text === 'string') { const t = str(i.text, 5000).replace(/\\n/g, '\n'); if (t.trim() || e.type !== 'text') { e.text = t; delete e.runs; if (e.type !== 'text' && t) d.initShapeText(e); } }
    if (!e.text) return;
    const put = (k, v) => { if (v === undefined) return; e[k] = v; if (k === 'color') { delete e.tgrad; if (e.runs) e.runs.forEach((r) => delete r.g); } const rk = d.RUNKEY[k]; if (rk && e.runs) { e.runs.forEach((r) => delete r[rk]); e.runs = d.normRuns(e.runs); } };
    if (i.font != null) put('font', d.FONTS.includes(i.font) ? i.font : bad(`No such font: ${str(i.font, 40)}. Fonts: ${d.FONTS.join(', ')}.`));
    if (i.size != null) put('size', Math.round(num(i.size, 4, 2000, e.size))); if (i.color != null) put('color', hex(i.color, e.color));
    for (const k of ['bold', 'italic', 'underline']) if (typeof i[k] === 'boolean') put(k, i[k]);
    if (['left', 'center', 'right'].includes(i.align)) e.align = i.align; if (i.line_height != null) e.lh = num(i.line_height, 0.7, 4, 1.3);
  }
  function make(i) {
    const W = S.proj.w, H = S.proj.h, M = 4 * Math.max(W, H), type = str(i.type), x = num(i.x, -M, M, 0), y = num(i.y, -M, M, 0), w = num(i.w, 4, M, W / 4);
    let e;
    if (type === 'text') { if (!str(i.text).trim()) bad('A text element needs text.'); e = { id: uid(), type, x, y, w, h: 80, rot: 0, text: '', font: 'Inter', size: Math.round(W / 30), bold: false, italic: false, underline: false, color: '#000000', align: 'left', hl: 'none', lh: 1.3, shadow: false }; }
    else if (LINE.has(type)) { const sw = Math.max(2, Math.round(W / 320)), h = Math.max(24, sw * 3); e = { id: uid(), type, x, y: y - h / 2, w, h, rot: 0, fill: 'none', stroke: '#000000', sw, dash: 'solid', shadow: false }; }
    else {
      const kind = type === 'shape' ? str(i.shape) : type; if (!Object.hasOwn(d.SHAPES, kind)) bad(`No such shape: ${kind || type}. Use a shape id from the catalog.`);
      const line = !!d.SHAPES[kind].line; e = { id: uid(), type: 'shape', kind, x, y, w, h: num(i.h, 1, M, w), rot: 0, fill: line ? 'none' : '#d9d9d9', stroke: line ? '#000000' : 'none', sw: Math.max(2, Math.round(W / 480)), dash: 'solid', shadow: false };
    }
    set(e, i, true); return e;
  }
  const elOf = (v) => findEl(str(v)) || bad(`No element "${str(v, 40)}" on the open page.`);
  function drop(id) { const go = (l) => { const k = l.findIndex((e) => e.id === id); if (k >= 0) { l.splice(k, 1); return true; } return l.some((e) => e.type === 'group' && go(e.children)); }; go(page().els); }
  const clear = () => { S.sel = null; S.multi = []; S.drawId = null; S.editing = null; };

  const run = {
    get_project: () => state(false),
    async look() {
      await fonts(leaves(page().els)); const k = Math.min(1, 1024 / Math.max(S.proj.w, S.proj.h)), c = document.createElement('canvas');
      d.renderPage(c, S.proj, page(), k); return { images: [{ url: c.toDataURL('image/jpeg', 0.85) }] };
    },
    async add_elements(i) {
      const es = arr(i.elements, 200).filter((x) => x && typeof x === 'object').map(make); if (!es.length) bad('Give the elements to add.');
      await fonts(es); step(() => { clear(); if (i.behind === true) page().els.unshift(...es); else page().els.push(...es); });
      return { added: es.map((e) => ({ id: e.id, type: e.type, ...(e.type === 'text' && { h: r1(e.h) }) })) };
    },
    async update_elements(i) {
      const js = arr(i.elements, 300).map((x) => [elOf(x && x.id), x]); if (!js.length) bad('Give the elements to change.');
      await fonts(js.map(([e, x]) => ({ font: d.FONTS.includes(x.font) ? x.font : e.font, bold: x.bold ?? e.bold })));
      step(() => {
        for (const [e, x] of js) {
          set(e, x); const l = page().els, k = l.indexOf(e);
          if (k >= 0 && (x.order === 'front' || x.order === 'back')) { l.splice(k, 1); if (x.order === 'front') l.push(e); else l.unshift(e); }
        }
      });
      return { elements: js.map(([e]) => ({ id: e.id, x: r1(e.x), y: r1(LINE.has(e.type) ? e.y + e.h / 2 : e.y), w: r1(e.w), h: r1(e.h) })) };
    },
    delete_elements(i) { const es = arr(i.ids, 500).map(elOf); if (!es.length) bad('Give the ids to delete.'); step(() => { clear(); for (const e of es) drop(e.id); d.prune(page().els); }); return { deleted: es.length }; },
    pages(i) {
      const ps = S.proj.pages, n = Math.round(num(i.page, 1, 1e4, S.pi + 1)) - 1; if (!ps[n]) bad(`There are ${ps.length} pages.`);
      if (i.action === 'open') { d.goPage(n); return state(false); }
      step(() => {
        clear();
        if (i.action === 'add') { ps.splice(S.pi + 1, 0, { id: uid(), bg: hex(i.background, page().bg), bga: page().bga ?? 1, els: [] }); S.pi++; }
        else if (i.action === 'copy') { const c = clone(ps[n]); c.id = uid(); c.els.forEach(d.reId); ps.splice(n + 1, 0, c); S.pi = n + 1; if (i.background != null) c.bg = hex(i.background, c.bg); }
        else if (i.action === 'delete') { if (ps.length < 2) bad('A design needs at least one page.'); ps.splice(n, 1); S.pi = clamp(n < S.pi ? S.pi - 1 : S.pi, 0, ps.length - 1); }
        else if (i.action === 'background') page().bg = hex(i.background) || bad('Give the background as #rrggbb.');
        else bad('Unknown action.');
      });
      return state(true);
    },
    set_size(i) { const w = Math.round(num(i.width, 16, 8000, S.proj.w)), h = Math.round(num(i.height, 16, 8000, S.proj.h)); step(() => { S.proj.w = w; S.proj.h = h; }); requestAnimationFrame(d.fit); return { width: w, height: h }; },
  };

  stAI.init({
    app: 'design', hint: 'Make a poster for a jazz night', auth: window.__designAuth, project: () => (S.proj && !document.getElementById('editor').hidden ? S.proj.id : null), state,
    catalog: () => ({ fonts: d.FONTS, shapes: Object.keys(d.SHAPES) }), run, begin() { mine = null; },
    undo: { can: () => mine !== null && S.hist[S.hi] === mine && S.hi > 0, run() { d.undo(); mine = null; } },
    doing: { look: 'Checking the page…', add_elements: 'Drawing…', update_elements: 'Editing…', delete_elements: 'Deleting…', pages: 'Working on the pages…', set_size: 'Changing the size…' },
  });
};
