// Editor page 1: the plan map.
// Each top box (depth 1) is a tinted panel with a solid header. Its children are columns when most of them have
// children (or timeline arrows join them), else a list; everything deeper is an indented list.
// Main boxes are above the line, the other ones (fl: 2) below it. The map is laid out to fill the window.
// Click a box: open it (title, memo, colour, delete). Double-click: zoom onto it, again: back.
// Double-click the box flagged tb (Platform): open the service table.
// Drag a box: onto the middle of another = becomes its child, anywhere else = the nearest black insert bar.
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var wrap = document.getElementById('twrap'), cv = document.getElementById('tcanvas'), back = document.getElementById('tback');
  var PAD = 10, ROW = 8, COL = 30, GROUP = 12, INDENT = 34, FLOOR = 22;   // panel padding, gaps, list indent, space around the line
  var COL_MIN = 225, COL_MAX = 480, NARROW = 700, POP_W = 300;
  var M = { t: 20, r: 24, b: 76, l: 24 };   // free space around the map (bottom: undo and + buttons)
  var sel = null, selAt = 0, zoomId = null, W = 1000, H = 800, flow = false;

  function T() {
    var s = APP.st();
    if (!s.tree) s.tree = JSON.parse(JSON.stringify(TREE_DEFAULT));
    if (!s.tree.links) s.tree.links = [];
    return s.tree;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function kids(n) { return n.k || []; }
  function walk(n, d, p, f) { f(n, d, p); kids(n).forEach(function (c) { walk(c, d + 1, n, f); }); }
  function find(id) { var r = null; walk(T().root, 0, null, function (n, d, p) { if (n.id === id) r = { n: n, d: d, p: p }; }); return r; }
  function inside(root, id) { var r = false; walk(root, 0, null, function (c) { if (c.id === id) r = true; }); return r; }
  function floorKids(fl) { return kids(T().root).filter(function (c) { return (c.fl === 2) === (fl === 2); }); }
  function linked(n) { return T().links.some(function (l) { return l.a === n.id || l.b === n.id; }); }
  // are the children of n (at depth d) side by side?
  function across(n, d) { return !flow && (d === 0 || (d === 1 && (kids(n).some(linked) || kids(n).filter(function (c) { return kids(c).length; }).length * 2 > kids(n).length))); }

  // ---- colour: a box takes the colour set on itself or the nearest box above it. Pale ones are deepened so that
  // white text reads on them.
  function tone(c) {
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || '');
    if (!m) return '#16181d';
    var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
    var hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, e = hi - lo;
    if (l <= 0.5) return c;
    var s = e ? e / (1 - Math.abs(2 * l - 1)) : 0, h = !e ? 0 : hi === r ? ((g - b) / e + 6) % 6 : hi === g ? (b - r) / e + 2 : (r - g) / e + 4;
    if (s < 0.08) return '#5b6068';
    return 'hsl(' + Math.round(h * 60) + ',' + Math.round(Math.min(0.62, Math.max(0.42, s)) * 100) + '%,40%)';
  }
  var cat = {};
  function colours() { cat = {}; (function w(n, c) { var cc = n.c || c; cat[n.id] = cc; kids(n).forEach(function (k) { w(k, cc); }); })(T().root, ''); }
  function paint() { colours(); cv.querySelectorAll('[data-id],[data-p]').forEach(function (e) { e.style.setProperty('--tone', tone(cat[e.dataset.id || e.dataset.p])); }); }

  // ---- layout. pos: boxes, panel: the tinted area of a depth-1 box, line: y of the line between the floors
  var pos = {}, panel = {}, line = 0, ht = {}, floorBox = {};
  function units(g) { return across(g, 1) ? kids(g).length : 1; }
  function list(ns, x, y, w, d) {   // a vertical list; returns the y below it
    ns.forEach(function (n) {
      pos[n.id] = { x: x, y: y, w: w, h: ht[n.id] || 0, d: d };
      y += pos[n.id].h + ROW;
      y = list(kids(n), x + INDENT, y, w - INDENT, d + 1);
    });
    return y;
  }
  function group(g, x, y, w) {
    var head = pos[g.id] = { x: x, y: y, w: w, h: ht[g.id] || 0, d: 1 }, ks = kids(g), top = y + head.h + PAD, end = top;
    if (across(g, 1)) {
      var cw = (w - 2 * PAD - (ks.length - 1) * COL) / ks.length, hh = 0;
      ks.forEach(function (c) { hh = Math.max(hh, ht[c.id] || 0); });
      ks.forEach(function (c, i) {
        var cx = x + PAD + i * (cw + COL);
        pos[c.id] = { x: cx, y: top, w: cw, h: hh, d: 2, col: 1 };
        end = Math.max(end, list(kids(c), cx + INDENT, top + hh + ROW, cw - INDENT, 3));
      });
    } else end = list(ks, x + PAD, top, w - 2 * PAD, 2);
    panel[g.id] = { x: x, y: y, w: w, h: Math.max(end - ROW + PAD, y + head.h) - y };
    return panel[g.id];
  }
  function floor(fl, y) {
    var gs = floorKids(fl), h = 0;
    if (!gs.length) h = 64;
    else if (flow) { gs.forEach(function (g) { h += group(g, 0, y + h, W).h + GROUP; }); h -= GROUP; }
    else {
      var u = 0, fixed = (gs.length - 1) * GROUP;
      gs.forEach(function (g) { u += units(g); fixed += (units(g) - 1) * COL + 2 * PAD; });
      var cw = Math.min(COL_MAX + 120, (W - fixed) / u), x = (W - fixed - cw * u) / 2;
      gs.forEach(function (g) {
        var w = units(g) * cw + (units(g) - 1) * COL + 2 * PAD;
        h = Math.max(h, group(g, x, y, w).h); x += w + GROUP;
      });
      gs.forEach(function (g) { panel[g.id].h = h; });
    }
    floorBox[fl] = { y: y, h: h };
    return y + h;
  }
  function place() { pos = {}; panel = {}; line = floor(1, 0) + FLOOR; H = floor(2, line + FLOOR); }
  // widths first, then the browser tells the heights, then the final places
  function layout(w) {
    W = w; place();
    var els = cv.querySelectorAll('.tn');
    els.forEach(function (e) { e.style.height = ''; e.style.width = pos[e.dataset.id].w + 'px'; });
    ht = {}; els.forEach(function (e) { ht[e.dataset.id] = e.offsetHeight; });
    place();
  }
  function span(cw) {   // width of the map when the busiest floor has columns this wide
    return Math.max.apply(null, [1, 2].map(function (fl) {
      var gs = floorKids(fl), w = Math.max(0, gs.length - 1) * GROUP;
      gs.forEach(function (g) { w += units(g) * cw + (units(g) - 1) * COL + 2 * PAD; });
      return w;
    }).concat(320));
  }
  function room() { return { w: Math.max(1, wrap.clientWidth - M.l - M.r), h: Math.max(1, wrap.clientHeight - M.t - M.b) }; }
  function fill() {   // the width that gives the map the shape of the window
    if (flow) return layout(Math.max(240, wrap.clientWidth - 24));
    var lo = span(COL_MIN), hi = span(COL_MAX), r = room();
    for (var i = 0; i < 7; i++) { var mid = (lo + hi) / 2; layout(mid); if (W / H < r.w / r.h) lo = mid; else hi = mid; }
    layout(hi);
  }

  // ---- drawing
  // "Y0-5 / $0\nAI Platform" -> small line + title
  function titleHTML(t) {
    var m = /^(Y[\d\s\-–]+\/\s*\$[^\n]*)\n([\s\S]+)$/.exec(t);
    return (m ? '<div class="ey">' + m[1].split('/').map(function (x) { return '<span>' + esc(x.trim()) + '</span>'; }).join('') + '</div>' : '') + '<div class="tt">' + esc(m ? m[2] : t) + '</div>';
  }
  function nodeHTML(n, d) {
    return '<div class="tn d' + Math.min(d, 5) + (n.tb ? ' tb' : '') + '" data-id="' + esc(n.id) + '">' + titleHTML(String(n.t || '')) + (n.m ? '<div class="mm">' + esc(n.m) + '</div>' : '') + '</div>';
  }
  var TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
  function popHTML(n) {
    var c = cat[n.id];
    return '<div class="tpop" data-id="' + esc(n.id) + '"><div class="tt" contenteditable="true" data-f="t">' + esc(n.t || '') + '</div><div class="mm" contenteditable="true" data-f="m">' + esc(n.m || '') + '</div>' +
      '<div class="pf"><input type="color" aria-label="색" title="색" value="' + (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#ffffff') + '" />' +
      (n.c ? '<button type="button" data-act="nocolor">기본색</button>' : '') + '<span></span><button type="button" class="pd" data-act="del" aria-label="삭제" title="삭제 (Delete)">' + TRASH + '</button></div></div>';
  }
  function path(svg, d, cls, head) {
    var e = document.createElementNS(NS, 'path');
    e.setAttribute('d', d); e.setAttribute('class', cls);
    if (head) e.setAttribute('marker-end', 'url(#' + head + ')');
    svg.appendChild(e);
  }
  function render() {
    if (document.getElementById('treepg').hidden) return;
    var t = T();
    if (sel && !find(sel)) sel = null;
    if (zoomId && !find(zoomId)) zoomId = null;
    flow = wrap.clientWidth < NARROW;
    if (flow) zoomId = null;
    wrap.classList.toggle('flow', flow);
    cv.style.transform = 'none';

    var h = kids(t.root).map(function (g) { return '<div class="tpanel" data-p="' + esc(g.id) + '"></div>'; }).join('') + '<div class="tline"></div>' +
      '<svg class="tsvg"><defs><marker id="tmA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1L8 5L1 9" fill="none" stroke="#16181d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></marker></defs></svg>';
    walk(t.root, 0, null, function (n, d) { if (d) h += nodeHTML(n, d); });
    cv.innerHTML = h;
    fill(); paint();

    function put(e, p) { e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; e.style.width = p.w + 'px'; e.style.height = p.h + 'px'; }
    cv.querySelectorAll('.tn').forEach(function (e) { put(e, pos[e.dataset.id]); });
    cv.querySelectorAll('.tpanel').forEach(function (e) { put(e, panel[e.dataset.p]); });
    cv.querySelector('.tline').style.top = line + 'px';
    cv.style.width = W + 'px'; cv.style.height = H + 'px';

    var svg = cv.querySelector('svg'); svg.setAttribute('width', W); svg.setAttribute('height', H);
    walk(t.root, 0, null, function (n, d) {   // list lines: down from the box, a rounded turn into each child
      if (d < 2) return;
      var p = pos[n.id], x = p.x + INDENT / 2 - 1;
      kids(n).forEach(function (c) { var q = pos[c.id], y = q.y + Math.min(q.h / 2, 21); path(svg, 'M' + x + ' ' + (p.y + p.h) + ' V' + (y - 8) + ' Q' + x + ' ' + y + ' ' + (x + 8) + ' ' + y + ' H' + q.x, 'tl'); });
      svg.querySelectorAll('.tl:not([style])').forEach(function (e) { e.style.stroke = 'color-mix(in srgb, ' + tone(cat[n.id]) + ', #fff 35%)'; });
    });
    t.links = t.links.filter(function (l) { var a = pos[l.a], b = pos[l.b]; return a && b && a.d === b.d; });
    t.links.forEach(function (l) {   // timeline arrows between columns (Y0-5 -> Y5-10 -> ...)
      var a = pos[l.a], b = pos[l.b];
      if (!a.col || !b.col) return;
      if (b.x < a.x) { var tmp = a; a = b; b = tmp; }
      var ya = a.y + a.h / 2, yb = b.y + b.h / 2, xm = (a.x + a.w + b.x) / 2;
      path(svg, 'M' + (a.x + a.w + 5) + ' ' + ya + (ya === yb ? '' : ' H' + xm + ' V' + yb) + ' H' + (b.x - 5), 'tflow', 'tmA');
    });
    view(false);
    if (sel) { cv.insertAdjacentHTML('beforeend', popHTML(find(sel).n)); fitPop(); }
  }
  // the open box lies over its own place, moved so that it stays on the screen
  function fitPop() {
    var e = cv.querySelector('.tpop'); if (!e) return;
    var p = pos[sel], k = Math.max(1, 1 / curS), w = Math.max(p.w / k, POP_W);
    if (flow) w = Math.min(w, W);
    e.style.width = w + 'px'; e.style.transform = 'scale(' + k + ')';
    var x = p.x, y = p.y;
    if (flow) x = Math.min(x, W - w);
    else {
      x = Math.max((8 - tx) / curS, Math.min(x, (wrap.clientWidth - 8 - tx) / curS - w * k));
      y = Math.max((8 - ty) / curS, Math.min(y, (wrap.clientHeight - M.b + 6 - ty) / curS - e.offsetHeight * k));
    }
    e.style.left = x + 'px'; e.style.top = y + 'px';
  }

  // ---- view: everything, or one box with what is under it
  var curS = 1, tx = 0, ty = 0;
  function frame(id) {
    if (panel[id]) return panel[id];
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    walk(find(id).n, 0, null, function (c) { var p = pos[c.id]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function view(animate, box, max) {
    var r = room(), b = box || (zoomId && pos[zoomId] ? frame(zoomId) : { x: 0, y: 0, w: W, h: H });
    curS = flow ? 1 : Math.min(r.w / b.w, r.h / b.h, max || (zoomId ? 2 : 1.5));
    tx = flow ? 12 : M.l + (r.w - b.w * curS) / 2 - b.x * curS;
    ty = flow ? 12 : M.t + (r.h - b.h * curS) / 2 - b.y * curS;
    cv.classList.toggle('anim', !!animate);
    cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + curS + ')';
    back.hidden = !zoomId;
  }
  function zoom(id) { sel = null; zoomId = id; var old = cv.style.transform; render(); var to = cv.style.transform; cv.classList.remove('anim'); cv.style.transform = old; cv.getBoundingClientRect(); cv.classList.add('anim'); cv.style.transform = to; }
  function open(id) { if (sel === id) return; sel = id; selAt = Date.now(); render(); }

  // Platform: zoom into its box, then switch to the service table
  var opening = false;
  function openTable(id) {
    if (opening) return;
    opening = true; sel = null; render();
    if (!flow) view(true, pos[id], 6);
    wrap.classList.add('leaving');
    setTimeout(function () { opening = false; wrap.classList.remove('leaving'); zoomId = null; APP.go(2); }, 320);
  }

  // ---- drag a box to move it
  var press = null, drag = null, ghost = null, dropAt = null, eatClick = false, bar = null, slots = [];
  function rest(ns) { return ns.filter(function (c) { return c !== drag.n; }); }
  // every place the dragged box can go: { parent, index, fl, x, y, w, h } (the insert bar)
  function allSlots() {
    var out = [], root = T().root;
    function add(parent, fl, ks, side, x, y, w, h) {   // x, y, w, h: the area of the children
      for (var i = 0; i <= ks.length; i++) {
        var a = ks[i - 1], b = ks[i], s = { parent: parent, index: i, fl: fl, x: x, y: y, w: w, h: h, leaf: !ks.length && parent !== root && !panel[parent.id] };
        function start(n) { var p = panel[n.id] || pos[n.id]; return side ? p.x : p.y; }
        function end(n) { var p = panel[n.id] || frame(n.id); return side ? p.x + p.w : p.y + p.h; }
        var at = a && b ? (end(a) + start(b)) / 2 : a ? end(a) + 4 : b ? start(b) - 4 : side ? x : y;
        if (side) { s.x = at - 2; s.w = 4; } else { s.y = at - 2; s.h = 4; }
        out.push(s);
      }
    }
    [1, 2].forEach(function (fl) { var ks = rest(floorKids(fl)), f = floorBox[fl]; add(root, fl, ks, !flow && ks.length > 0, 0, ks.length ? f.y : f.y + f.h / 2, W, f.h); });
    walk(root, 0, null, function (n, d) {
      if (!d || inside(drag.n, n.id)) return;
      var p = pos[n.id], ks = rest(kids(n)), ind = d === 1 ? PAD : INDENT, y = p.y + p.h + 4;
      add(n, 0, ks, across(n, d) && ks.length > 0, p.x + ind, y, p.w - ind - (d === 1 ? PAD : 0), d === 1 ? panel[n.id].y + panel[n.id].h - y - 4 : 0);
    });
    return out;
  }
  function target(e) {
    var under = document.elementFromPoint(e.clientX, e.clientY), tg = under && under.closest && under.closest('#tcanvas .tn');
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / curS, y = (e.clientY - r.top) / curS;
    if (tg && !inside(drag.n, tg.dataset.id)) {
      var f = find(tg.dataset.id), p = pos[f.n.id], side = f.p && across(f.p, f.d - 1), rel = side ? (x - p.x) / p.w : (y - p.y) / p.h;
      if (rel >= 0.25 && rel <= 0.75) { var last = slots.filter(function (s) { return s.parent === f.n; }).pop(); return { slot: last, onto: tg }; }
    }
    var best = null, bc = 1e9;
    slots.forEach(function (s) {
      if (s.leaf) return;   // a box without children gets its first one by a drop on its middle
      if (s.parent === T().root && (s.fl === 2) !== (y > line)) return;
      var dx = Math.max(s.x - x, 0, x - s.x - s.w), dy = Math.max(s.y - y, 0, y - s.y - s.h), c = Math.hypot(dx, dy) - (dx ? 0 : s.x / 1e4);   // same distance: the deeper list
      if (c < bc) { bc = c; best = s; }
    });
    return best && { slot: best };
  }
  function clearDrop() { cv.querySelectorAll('.drop-in').forEach(function (e) { e.classList.remove('drop-in'); }); if (bar) bar.hidden = true; dropAt = null; }
  function endDrag(commit) {
    press = null;
    if (!drag) return;
    var src = drag, s = dropAt;
    eatClick = true; setTimeout(function () { eatClick = false; }, 0);
    ghost.remove(); clearDrop(); document.body.classList.remove('tdrag');
    if (commit && s) {
      var root = T().root, before = (s.parent === root ? floorKids(s.fl) : kids(s.parent)).filter(function (c) { return c !== src.n; })[s.index];
      src.p.k.splice(src.p.k.indexOf(src.n), 1); if (!src.p.k.length) delete src.p.k;
      if (s.parent === root && s.fl === 2) src.n.fl = 2; else delete src.n.fl;
      var k = s.parent.k = s.parent.k || [];
      k.splice(before ? k.indexOf(before) : k.length, 0, src.n);
      APP.commit();
    }
    drag = ghost = bar = null; sel = null; render();
  }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || e.target.closest('.pf')) return;
    var el = e.target.closest('.tn, .tpop'); if (!el) return;
    var ed = e.target.closest('[contenteditable="true"]');
    if (ed && document.activeElement === ed) return;   // typing in it: let the text selection work
    press = { id: el.dataset.id, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', function (e) {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
      var f = find(press.id); if (!f || !f.p) { press = null; return; }
      APP.commit();   // anything typed before the drag is its own undo step
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      getSelection().removeAllRanges();
      if (sel) { sel = null; render(); }
      drag = find(press.id); slots = allSlots();
      var el = cv.querySelector('.tn[data-id="' + press.id + '"]'), r = el.getBoundingClientRect();
      ghost = el.cloneNode(true); ghost.classList.add('ghost');
      ghost.style.left = ghost.style.top = '0px'; ghost.style.transform = 'scale(' + curS + ')';
      press.dx = press.x - r.left; press.dy = press.y - r.top;
      document.body.appendChild(ghost);
      walk(drag.n, 0, null, function (c) { cv.querySelector('.tn[data-id="' + c.id + '"]').classList.add('dragging'); });
      document.body.classList.add('tdrag');
      bar = document.createElement('div'); bar.className = 'tbar'; bar.hidden = true; cv.appendChild(bar);
    }
    ghost.style.translate = (e.clientX - press.dx) + 'px ' + (e.clientY - press.dy) + 'px';
    clearDrop();
    var t = target(e); if (!t || !t.slot) return;
    dropAt = t.slot;
    if (t.onto) { t.onto.classList.add('drop-in'); return; }
    bar.style.cssText = 'left:' + dropAt.x + 'px;top:' + dropAt.y + 'px;width:' + dropAt.w + 'px;height:' + dropAt.h + 'px'; bar.hidden = false;
  });
  window.addEventListener('pointerup', function () { endDrag(true); });
  window.addEventListener('pointercancel', function () { endDrag(false); });

  // ---- clicks
  wrap.addEventListener('click', function (e) {
    if (eatClick || e.target.closest('#tback, #tAdd')) return;
    var act = e.target.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'del') remove();
      else { delete find(sel).n.c; APP.commit(); render(); }
      return;
    }
    if (e.target.closest('.tpop')) return;
    var el = e.target.closest('.tn');
    if (el) open(el.dataset.id); else if (sel) { sel = null; render(); }
  });
  wrap.addEventListener('dblclick', function (e) {
    if (e.target.closest('.pf, #tback, #tAdd')) return;
    // the first click opened the box under the pointer; later double-clicks in its text select a word
    var pop = cv.querySelector('.tpop'), id = pop && Date.now() - selAt < 700 ? pop.dataset.id : null;
    if (!id) {
      if (e.target.closest('.tpop')) return;
      var el = e.target.closest('.tn'); id = el && el.dataset.id;
    }
    getSelection().removeAllRanges();
    if (id && find(id).n.tb) { openTable(id); return; }
    if (flow) return;
    if (id || zoomId) zoom(id === zoomId ? null : id);
  });
  back.addEventListener('click', function () { zoom(null); });

  cv.addEventListener('input', function (e) {
    var info = sel && find(sel); if (!info) return;
    if (e.target.type === 'color') { info.n.c = e.target.value; paint(); APP.soft(); return; }
    var f = e.target.dataset.f; if (!f) return;
    info.n[f] = e.target.innerText.replace(/\n$/, '');
    if (!info.n[f].trim() && e.target.innerHTML) e.target.innerHTML = '';   // empty again: show the placeholder
    fitPop(); APP.soft();
  });
  cv.addEventListener('change', function (e) { if (e.target.type === 'color') APP.commit(); });
  cv.addEventListener('focusout', function (e) { if (e.target.dataset && e.target.dataset.f) APP.commit(); });
  cv.addEventListener('keydown', function (e) {
    var f = e.target.dataset && e.target.dataset.f; if (!f) return;
    if (e.key === 'Enter' && f === 't' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); sel = null; render(); }
    if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); }
  });
  window.addEventListener('keydown', function (e) {
    if (document.getElementById('treepg').hidden) return;
    var ae = document.activeElement; if (ae && (ae.isContentEditable || ae.tagName === 'INPUT')) return;
    if (e.key === 'Escape') { if (drag) endDrag(false); else if (sel) { sel = null; render(); } else if (zoomId) zoom(null); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); remove(); }
  });

  function remove() {
    var info = sel && find(sel); if (!info || !info.p) return;
    if (kids(info.n).length && !confirm('"' + String(info.n.t).replace(/\n/g, ' ') + '" 와 하위 항목을 모두 삭제할까요?')) return;
    var gone = {}; walk(info.n, 0, null, function (c) { gone[c.id] = 1; });
    info.p.k.splice(info.p.k.indexOf(info.n), 1); if (!info.p.k.length) delete info.p.k;
    T().links = T().links.filter(function (l) { return !gone[l.a] && !gone[l.b]; });
    sel = null; APP.commit(); render();
  }
  // + (bottom right): new box under the open one, or a new top box when nothing is open
  document.getElementById('tAdd').addEventListener('click', function () {
    var tr = T(), info = sel && find(sel), parent = info ? info.n : tr.root;
    tr.n = (tr.n || 1000) + 1;
    var c = { id: 't' + tr.n, t: 'New', m: '' };
    (parent.k = parent.k || []).push(c);
    APP.commit(); sel = c.id; selAt = 0; render();
    var e = cv.querySelector('.tpop .tt'), r = document.createRange(), s = getSelection();
    e.focus(); r.selectNodeContents(e); s.removeAllRanges(); s.addRange(r);
  });
  var rw = 0;
  window.addEventListener('resize', function () {
    var ae = document.activeElement, w = wrap.clientWidth;
    if (flow && w === rw && ae && ae.isContentEditable) return;   // the phone keyboard opened
    rw = w; render();
  });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { if (!sel && !drag) render(); });

  window.TREE = { render: render };
})();
