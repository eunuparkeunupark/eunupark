// Editor page 1: org tree.
// Click a box: open it (memo shown, title and memo editable). Double-click: zoom onto it, double-click again: back.
// Drag a box onto another: middle = becomes its child, left/right edge = goes before/after it.
// Under the node flagged tb, a small preview of the service table; double-click it to open the full table.
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var wrap = document.getElementById('twrap'), cv = document.getElementById('tcanvas');
  var tools = document.getElementById('ttools'), back = document.getElementById('tback');
  // every box on the same row (depth) has the same size; boxes get narrower further down
  var ROW_W = [380, 300, 210, 168, 138, 118], ROW_H = [80, 84, 88, 76, 62, 54], ROW_GAP = [60, 56, 60, 56, 50, 50];
  var GAP_CAT = 30, GAP = 8, GAP_FLOW = 30, MINI_W = 780, MINI_COLS = 6, SEL_MIN_W = 240;
  var FS_MIN = 0.7, FS_MAX = 1.6;
  var MEMO_H = 56;   // three small lines under the title when the memo switch is on
  var TOP = 64, LEFT = 24, FLOOR_GAP = 90;
  // The root box itself is not drawn: its children hang from two head boxes, Main (top floor) and Other (fl: 2, below).
  var HEADS = { 'x:main': 'Main', 'x:other': 'Other' }, HEAD_W = 240, HEAD_H = 64;
  function isHead(id) { return Object.prototype.hasOwnProperty.call(HEADS, id); }
  var FL = { f2top: 0, off: 0, has: false };
  var sel = null, zoomId = null, W = 1000, H = 800;

  function memoOn() { return T().memo !== false; }
  function rowHt(d) { return clamp(ROW_H, d) + (memoOn() && d > 0 ? MEMO_H : 0); }

  function T() {
    var s = APP.st();
    if (!s.tree) s.tree = JSON.parse(JSON.stringify(TREE_DEFAULT));
    if (!s.tree.links) s.tree.links = [];
    return s.tree;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clamp(a, i) { return a[Math.min(i, a.length - 1)]; }

  // children shown in the tree: the node's own, plus the table preview under a node flagged tb
  var VK = {};
  function kids(n) { return VK[n.id] ? (n.k || []).concat(VK[n.id]) : (n.k || []); }
  function walk(n, d, p, f) { f(n, d, p); kids(n).forEach(function (c) { walk(c, d + 1, n, f); }); }
  function buildVirtual() {
    VK = {};
    (function w(n) { if (n.tb) VK[n.id] = [{ id: 'x:table:' + n.id, t: 'Platform', v: 'mini' }]; (n.k || []).forEach(w); })(T().root);
  }
  function find(id) { var r = null; walk(T().root, 0, null, function (n, d, p) { if (n.id === id) r = { n: n, d: d, p: p }; }); return r; }
  function rowY(d) { var y = 0; for (var i = 0; i < d; i++) y += (i === 0 ? HEAD_H : rowHt(i)) + clamp(ROW_GAP, i); return y; }
  function hasLink(a, b) { return T().links.some(function (l) { return (l.a === a && l.b === b) || (l.a === b && l.b === a); }); }
  function edge(n, last) { var out = []; while (n) { out.push(n.id); var k = kids(n); n = k.length ? k[last ? k.length - 1 : 0] : null; } return out; }
  function inside(root, id) { var r = false; walk(root, 0, null, function (c) { if (c.id === id) r = true; }); return r; }

  // ---- layout: each subtree owns a column range, parents sit centred over their children
  var pos = {}, cat = {};
  function shift(n, dx) { walk(n, 0, null, function (c) { pos[c.id].x += dx; }); }
  function lane(list, left) {
    var cx = left;
    list.forEach(function (c, i) { if (i) cx += GAP_CAT; cx += place(c, 1, cx); });
    return cx - left;
  }
  function placeRoot(n, left) {
    var ks = kids(n), f1 = ks.filter(function (c) { return c.fl !== 2; }), f2 = ks.filter(function (c) { return c.fl === 2; });
    var own = HEAD_W, w1 = lane(f1, left), w2 = lane(f2, left), sw = Math.max(own, w1, w2);
    f1.forEach(function (c) { shift(c, (sw - w1) / 2); });
    f2.forEach(function (c) { shift(c, (sw - w2) / 2); });
    var bottom1 = 0;
    f1.forEach(function (c) { walk(c, 0, null, function (x) { bottom1 = Math.max(bottom1, pos[x.id].y + pos[x.id].h); }); });
    // Other: its head box sits below everything on the Main floor, its children one row under it
    var otherY = Math.max(bottom1, rowY(1)) + FLOOR_GAP;
    FL = { has: true, f2top: otherY + rowY(1), off: otherY };
    f2.forEach(function (c) { walk(c, 0, null, function (x) { pos[x.id].y += FL.off; pos[x.id].fl = 2; }); });
    var hx = left + (sw - own) / 2;
    pos['x:main'] = { x: hx, y: 0, w: own, h: HEAD_H, d: 0, head: 1 };
    pos['x:other'] = { x: hx, y: otherY, w: own, h: HEAD_H, d: 0, head: 1, fl: 2 };
    pos[n.id] = pos['x:main'];
    return sw;
  }
  function place(n, d, left) {
    if (n.v === 'mini') { var mh = miniH(); pos[n.id] = { x: left, y: rowY(d), w: MINI_W, h: mh, d: d, mini: 1 }; return MINI_W; }
    var own = clamp(ROW_W, d), ks = kids(n), cx = left;
    ks.forEach(function (c, i) {
      if (i) {
        var gap = d + 1 === 1 ? GAP_CAT : GAP, ra = edge(ks[i - 1], true), lb = edge(c, false);
        for (var j = 0; j < Math.min(ra.length, lb.length); j++) if (hasLink(ra[j], lb[j])) { gap = Math.max(gap, GAP_FLOW); break; }
        cx += gap;
      }
      cx += place(c, d + 1, cx);
    });
    var kw = cx - left, sw = Math.max(own, kw);
    if (own > kw) ks.forEach(function (c) { shift(c, (own - kw) / 2); });
    pos[n.id] = { x: left + (sw - own) / 2, y: rowY(d), w: own, h: rowHt(d), d: d };
    return sw;
  }

  // "Y0-5 / $0\nAI Platform" -> small eyebrow line + title
  function titleHTML(n, s) {
    var t = String(n.t || ''), m = /^(Y[\d\s\-–]+\/\s*\$[^\n]*)\n([\s\S]+)$/.exec(t);
    if (m && !s) return '<div class="ey">' + esc(m[1].replace(/\s*\/\s*/, ' · ')) + '</div><div class="tt">' + esc(m[2]) + '</div>';
    return '<div class="tt"' + (s ? ' contenteditable="true" data-f="t"' : '') + '>' + esc(t) + '</div>';
  }

  // Platform preview: one card per service (no genre groups), coloured header + memo lines
  function services() {
    var out = [];
    (APP.table ? APP.table() : []).forEach(function (g) { g.items.forEach(function (it) { out.push(it); }); });
    return out.map(function (it, k) { return [it, k]; }).sort(function (a, b) { return a[0].z - b[0].z || a[1] - b[1]; }).map(function (x) { return x[0]; });   // area by area
  }
  function memoLines(m) {
    return String(m || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  }
  function miniH() {
    var sv = services(), rows = Math.max(1, Math.ceil(sv.length / MINI_COLS)), most = 0;
    sv.forEach(function (it) { most = Math.max(most, Math.min(6, memoLines(it.m).length)); });
    return 62 + rows * (34 + Math.max(2, most) * 15 + 12) + (rows - 1) * 10;
  }
  function miniHTML() {
    var cards = services().map(function (it) {
      var col = it.zc, priv = !it.c && !!it.q;
      var lines = memoLines(it.m).slice(0, 6).map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('');
      return '<div class="mc' + (it.u ? ' live' : '') + (priv ? ' priv' : '') + '" style="--sc:' + esc(col) + '">' +
        '<div class="mn">' + esc(it.n) + '</div><div class="mb">' + lines + '</div></div>';
    }).join('');
    return '<div class="mh"><span class="ml"><b>Platform</b></span></div><div class="mg">' + cards + '</div>';
  }

  function headHTML(id) {
    var p = pos[id];
    return '<div class="tn d0 head' + (sel === id ? ' on' : '') + '" data-id="' + id + '" style="left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;height:' + p.h + 'px">' +
      '<div class="tt">' + HEADS[id] + '</div></div>';
  }
  function nodeHTML(n, d) {
    if (d === 0) return headHTML('x:main') + headHTML('x:other');
    var p = pos[n.id], s = sel === n.id;
    var style = 'left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;' + (s && !p.mini ? 'min-height:' : 'height:') + p.h + 'px;';
    if (cat[n.id]) style += '--cat:' + esc(cat[n.id]) + ';';
    var cls = 'tn d' + Math.min(d, 5) + (p.mini ? ' mini' : '') + (s ? ' sel' : '') + (n.m ? ' has-m' : '');
    var h = '<div class="' + cls + '" data-id="' + n.id + '" style="' + style + '">';
    if (p.mini) return h + miniHTML() + '</div>';
    h += titleHTML(n, s);
    if (s) h += '<div class="mm" contenteditable="true" data-f="m">' + esc(n.m || '') + '</div>';
    else if (memoOn() && d > 0) h += '<div class="mm pv">' + esc(n.m || '') + '</div>';
    return h + '</div>';
  }

  // shrink text that does not fit its box (words are never broken)
  function fitText(el) {
    if (el.classList.contains('sel') || el.classList.contains('mini')) return;
    var tt = el.querySelector('.tt'); if (!tt) return;
    tt.style.fontSize = '';
    var fs = parseFloat(getComputedStyle(tt).fontSize), guard = 0;
    while ((tt.scrollWidth > tt.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) && fs > 8 && guard++ < 40) {
      fs -= 0.5; tt.style.fontSize = fs + 'px';
    }
  }

  function path(svg, d, cls, head) {
    var e = document.createElementNS(NS, 'path');
    e.setAttribute('d', d); e.setAttribute('class', cls);
    if (head) e.setAttribute('marker-end', 'url(#' + head + ')');
    svg.appendChild(e); return e;
  }

  function render() {
    if (document.getElementById('treepg').hidden) return;
    var t = T();
    if (sel && !isHead(sel) && !find(sel)) sel = null;
    if (zoomId && !isHead(zoomId) && !find(zoomId)) zoomId = null;
    buildVirtual();

    // colour: a box takes the colour set on itself or the nearest box above it (categories carry one)
    cat = {};
    (function w(n, c) { var cc = n.c || c; cat[n.id] = cc; kids(n).forEach(function (k) { w(k, cc); }); })(t.root, '');

    pos = {};
    W = placeRoot(t.root, LEFT) + LEFT;
    if (sel && !isHead(sel) && !pos[sel].mini && pos[sel].w < SEL_MIN_W) { pos[sel].x -= (SEL_MIN_W - pos[sel].w) / 2; pos[sel].w = SEL_MIN_W; }

    var fz = t.fs || 1;
    cv.style.setProperty('--fz', fz);
    document.getElementById('tMemo').classList.toggle('on', memoOn());
    document.getElementById('tFsVal').textContent = Math.round(fz * 100) + '%';

    var h = '';
    walk(t.root, 0, null, function (n, d) { h += nodeHTML(n, d); });
    cv.innerHTML = '<svg class="tsvg"><defs>' +
      '<marker id="tmA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8a8a8a"/></marker>' +
      '</defs></svg>' + h;

    // the open box grows to show its memo; its subtree moves down by the same amount
    if (sel && !isHead(sel) && !pos[sel].mini) {
      var el = cv.querySelector('.tn.sel'), p = pos[sel], extra = Math.max(0, el.offsetHeight - p.h);
      p.h = el.offsetHeight;
      if (extra) {
        var push = {};
        walk(find(sel).n, 0, null, function (c) { if (c.id !== sel) push[c.id] = 1; });
        if (p.fl !== 2) { walk(t.root, 0, null, function (c) { if (pos[c.id].fl === 2) push[c.id] = 1; }); push['x:other'] = 1; }
        for (var pid in push) { pos[pid].y += extra; cv.querySelector('.tn[data-id="' + pid + '"]').style.top = pos[pid].y + 'px'; }
        if (p.fl !== 2) FL.f2top += extra;
      }
    }
    H = 0; for (var k in pos) H = Math.max(H, pos[k].y + pos[k].h);
    W += 8; H += 8;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';

    var svg = cv.querySelector('svg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    // org-chart connectors: down, across, down
    function fan(a, ks) {
      if (!ks.length) return;
      var ax = a.x + a.w / 2, ay = a.y + a.h, my = ay + (pos[ks[0].id].y - ay) / 2;
      var xs = ks.map(function (c) { return pos[c.id].x + pos[c.id].w / 2; });
      var d = 'M' + ax + ' ' + ay + ' V' + my + ' M' + Math.min.apply(null, xs.concat(ax)) + ' ' + my + ' H' + Math.max.apply(null, xs.concat(ax));
      ks.forEach(function (c, j) { d += ' M' + xs[j] + ' ' + my + ' V' + pos[c.id].y; });
      path(svg, d, 'tl');
    }
    walk(t.root, 0, null, function (n) {
      var all = kids(n);
      if (n !== t.root) return fan(pos[n.id], all);
      fan(pos['x:main'], all.filter(function (c) { return c.fl !== 2; }));
      fan(pos['x:other'], all.filter(function (c) { return c.fl === 2; }));
    });
    // timeline arrows between boxes on the same row (Y0-5 -> Y5-10 -> ...)
    t.links = t.links.filter(function (l) { var a = pos[l.a], b = pos[l.b]; return a && b && a.d === b.d; });
    t.links.forEach(function (l) {
      var a = pos[l.a], b = pos[l.b];
      if (b.x < a.x) { var tmp = a; a = b; b = tmp; }
      var ya = a.y + rowHt(a.d) / 2, yb = b.y + rowHt(b.d) / 2, xm = (a.x + a.w + b.x) / 2;
      path(svg, 'M' + (a.x + a.w + 3) + ' ' + ya + ' H' + xm + ' V' + yb + ' H' + (b.x - 3), 'tflow', 'tmA');
    });

    cv.querySelectorAll('.tn').forEach(fitText);
    syncTools();
    view(false);
  }

  // ---- view: fit everything, or zoom onto one subtree
  function frame(id) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    function add(p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); }
    if (isHead(id)) {   // a whole floor: its head box and everything under it
      add(pos[id]);
      kids(T().root).forEach(function (c) { if ((c.fl === 2) === (id === 'x:other')) walk(c, 0, null, function (x) { add(pos[x.id]); }); });
    } else walk(find(id).n, 0, null, function (c) { add(pos[c.id]); });
    return [x0, y0, x1, y1];
  }
  var curS = 1;
  function view(animate, box, maxS) {
    var aw = wrap.clientWidth, ah = wrap.clientHeight - TOP;   // TOP: room for the floating toolbar
    if (!aw || ah <= 0) return;
    var fs = Math.min(aw / W, ah / H, 1.15) * 0.96, s = fs, tx = (aw - W * fs) / 2, ty = TOP + Math.max(0, (ah - H * fs) / 2);
    if (!box && zoomId && pos[zoomId]) box = frame(zoomId);
    if (box) {
      var pad = 56, x0 = box[0] - pad, y0 = box[1] - pad, x1 = box[2] + pad, y1 = box[3] + pad;
      s = Math.max(fs, Math.min(aw / (x1 - x0), ah / (y1 - y0), maxS || 2.2));
      tx = aw / 2 - (x0 + x1) / 2 * s; ty = TOP + ah / 2 - (y0 + y1) / 2 * s;
    }
    curS = s;
    cv.classList.toggle('anim', !!animate);
    cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
    back.hidden = !zoomId;
  }

  // the table preview opens the full table: zoom into it, then switch pages
  var opening = false;
  function openTable(id) {
    if (opening) return;
    opening = true;
    var p = pos[id];
    view(true, [p.x, p.y, p.x + p.w, p.y + p.h], 6);
    wrap.classList.add('leaving');
    setTimeout(function () { opening = false; wrap.classList.remove('leaving'); sel = null; APP.go(2); }, 380);
  }

  function syncTools() {
    var info = sel && find(sel);
    tools.classList.toggle('has-sel', !!(info && !info.n.v));
    tools.classList.toggle('not-root', !!(info && info.p && !info.n.v));
    var c = document.getElementById('tColor');
    if (info && !info.n.v) c.value = /^#[0-9a-f]{6}$/i.test(cat[info.n.id] || '') ? cat[info.n.id] : '#ffffff';
  }

  // ---- drag a box to move it: drop on a box (middle = child, left/right edge = before/after) or on empty space
  // (the row and the boxes above decide where it goes). A see-through blue box shows where it will land.
  var press = null, drag = null, ghost = null, dropAt = null, eatClick = false, ph = null;
  function clearDrop() {
    cv.querySelectorAll('.drop-in').forEach(function (e) { e.classList.remove('drop-in'); });
    if (ph) ph.hidden = true;
    dropAt = null;
  }
  // kids of n without the dragged box; under the root only those on the given floor (1 or 2)
  function realKids(n, skip, fl) {
    return (n.k || []).filter(function (c) { return c !== skip && (!fl || n !== T().root || (fl === 2) === (c.fl === 2)); });
  }
  function childY(parent, fl) {
    var pp = pos[parent.id];
    if (parent === T().root) return fl === 2 ? FL.f2top : rowY(1);
    return rowY(pp.d + 1) + (pp.fl === 2 ? FL.off : 0);
  }
  // where a drop would put the dragged box: { parent, index (within the floor), fl }
  function target(e) {
    var src = drag.n, root = T().root;
    var under = document.elementFromPoint(e.clientX, e.clientY), tg = under && under.closest && under.closest('#tcanvas .tn');
    if (tg && isHead(tg.dataset.id)) {
      var hf = tg.dataset.id === 'x:other' ? 2 : 1;
      return { parent: root, index: realKids(root, src, hf).length, fl: hf, onto: tg };
    }
    if (tg && !tg.classList.contains('mini') && !inside(src, tg.dataset.id)) {
      var tf = find(tg.dataset.id), rr = tg.getBoundingClientRect(), rel = (e.clientX - rr.left) / rr.width;
      if (!tf.p || (rel >= 0.25 && rel <= 0.75)) return { parent: tf.n, index: realKids(tf.n, src, 1).length, fl: 1, onto: tg };
      var fl = tf.p === root && tf.n.fl === 2 ? 2 : 1, sib = realKids(tf.p, src, fl);
      return { parent: tf.p, index: sib.indexOf(tf.n) + (rel > 0.75 ? 1 : 0), fl: fl };
    }
    // empty space: the row and the branch closest to the pointer decide (the root has a Main and an Other row)
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / curS, y = (e.clientY - r.top) / curS;
    var best = null, bestC = 1e9;
    walk(root, 0, null, function (n) {
      if (n.v || inside(src, n.id) || !pos[n.id]) return;
      (n === root ? (FL.has ? [1, 2] : [1]) : [1]).forEach(function (fl) {
        var lk = realKids(n, src, fl), x0, x1;
        if (lk.length) { x0 = 1e9; x1 = -1e9; lk.forEach(function (c) { x0 = Math.min(x0, pos[c.id].x); x1 = Math.max(x1, pos[c.id].x + pos[c.id].w); }); }
        else { x0 = pos[n.id].x; x1 = pos[n.id].x + pos[n.id].w; }
        var dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = Math.abs(y - (childY(n, fl) + rowHt(pos[n.id].d + 1) / 2));
        var c = dx + dy * 2.5;
        if (c < bestC) { bestC = c; best = { parent: n, fl: fl, kids: lk }; }
      });
    });
    var idx = 0;
    best.kids.forEach(function (c) { if (pos[c.id] && pos[c.id].x + pos[c.id].w / 2 < x) idx++; });
    return { parent: best.parent, index: idx, fl: best.fl };
  }
  function preview(t) {
    var pp = pos[t.parent.id], d = pp.d + 1, w = clamp(ROW_W, d), h = rowHt(d), ks = realKids(t.parent, drag.n, t.fl), x;
    if (!ks.length) x = pp.x + pp.w / 2 - w / 2;
    else if (t.index === 0) x = pos[ks[0].id].x - w - GAP;
    else if (t.index >= ks.length) { var l = pos[ks[ks.length - 1].id]; x = l.x + l.w + GAP; }
    else { var a = pos[ks[t.index - 1].id], b = pos[ks[t.index].id]; x = (a.x + a.w + b.x) / 2 - w / 2; }
    var y = childY(t.parent, t.fl);
    if (!ph || !cv.contains(ph)) { ph = document.createElement('div'); ph.className = 'tph'; cv.appendChild(ph); }
    ph.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px';
    ph.hidden = false;
  }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    var el = e.target.closest('.tn'); if (!el || el.classList.contains('mini') || el.classList.contains('d0')) return;
    var ed = e.target.closest('[contenteditable="true"]');
    if (ed && document.activeElement === ed) return;   // typing in it: let the text selection work
    press = { id: el.dataset.id, x: e.clientX, y: e.clientY, el: el };
  });
  window.addEventListener('pointermove', function (e) {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
      drag = find(press.id); if (!drag || drag.n.v || !drag.p) { press = drag = null; return; }
      APP.commit();   // anything typed before the drag is its own undo step
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      getSelection().removeAllRanges();
      var r = press.el.getBoundingClientRect();
      ghost = press.el.cloneNode(true); ghost.classList.add('ghost'); ghost.classList.remove('sel');
      ghost.style.left = '0px'; ghost.style.top = '0px'; ghost.style.transformOrigin = '0 0';
      ghost.style.transform = 'scale(' + curS + ')'; ghost.style.setProperty('--fz', T().fs || 1);
      press.dx = e.clientX - r.left; press.dy = e.clientY - r.top;
      document.body.appendChild(ghost);
      press.el.classList.add('dragging'); document.body.classList.add('tdrag');
    }
    ghost.style.translate = (e.clientX - press.dx) + 'px ' + (e.clientY - press.dy) + 'px';
    clearDrop();
    var t = target(e); if (!t || !pos[t.parent.id]) return;
    if (t.onto) t.onto.classList.add('drop-in');
    preview(t); dropAt = t;
  });
  window.addEventListener('pointerup', function () {
    if (drag) {
      eatClick = true; setTimeout(function () { eatClick = false; }, 0);
      if (ghost) ghost.remove(); document.body.classList.remove('tdrag');
      var t = dropAt; clearDrop();
      if (t) {
        var src = drag;
        src.p.k.splice(src.p.k.indexOf(src.n), 1); if (!src.p.k.length) delete src.p.k;
        var k = t.parent.k = t.parent.k || [], isRoot = t.parent === T().root;
        if (isRoot && t.fl === 2) src.n.fl = 2; else delete src.n.fl;
        var lk = realKids(t.parent, src.n, isRoot ? t.fl : 0), at;
        if (t.index < lk.length) at = k.indexOf(lk[t.index]);
        else if (lk.length) at = k.indexOf(lk[lk.length - 1]) + 1;
        else at = isRoot && t.fl !== 2 ? (k.filter(function (c) { return c.fl !== 2; }).length) : k.length;
        k.splice(at, 0, src.n);
        sel = src.n.id; APP.commit();
      }
      drag = null; press = null; ghost = null; render(); return;
    }
    press = null;
  });

  // ---- events
  cv.addEventListener('click', function (e) {
    if (eatClick) return;
    var el = e.target.closest('.tn');
    if (!el) { if (sel) { sel = null; render(); } return; }
    if (el.dataset.id !== sel) { sel = el.dataset.id; render(); }
  });
  wrap.addEventListener('click', function (e) { if (e.target === wrap && sel) { sel = null; render(); } });
  cv.addEventListener('dblclick', function (e) {
    var el = e.target.closest('.tn') || document.elementFromPoint(e.clientX, e.clientY);
    el = el && el.closest && el.closest('.tn');
    if (!el) { zoomId = null; view(true); return; }
    var id = el.dataset.id;
    if (el.classList.contains('mini')) { openTable(id); return; }
    if (getSelection) getSelection().removeAllRanges();
    if (zoomId === id) { zoomId = null; view(true); return; }   // double-click again: back to the whole tree
    if (sel !== id) { sel = id; render(); }
    zoomId = id; view(true);
  });
  back.addEventListener('click', function () { zoomId = null; view(true); });

  cv.addEventListener('input', function (e) {
    var f = e.target.dataset && e.target.dataset.f; if (!f || !sel) return;
    var info = find(sel); if (!info || info.n.v) return;
    info.n[f] = e.target.innerText.replace(/\n$/, '');
    e.target.closest('.tn').classList.toggle('has-m', !!info.n.m);
    APP.soft();
  });
  cv.addEventListener('focusout', function (e) { if (e.target.dataset && e.target.dataset.f) APP.commit(); });
  cv.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.f === 't' && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Escape') e.target.blur();
  });
  window.addEventListener('keydown', function (e) {
    if (document.getElementById('treepg').hidden || e.key !== 'Escape') return;
    var ae = document.activeElement; if (ae && ae.isContentEditable) return;
    if (zoomId) { zoomId = null; view(true); }
    else if (sel) { sel = null; render(); }
  });

  function newNode(t) { var tr = T(); tr.n = (tr.n || 1000) + 1; return { id: 't' + tr.n, t: t || 'New', m: '' }; }
  function focusTitle() { var e = cv.querySelector('.tn.sel .tt'); if (!e) return; e.focus(); var r = document.createRange(); r.selectNodeContents(e); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  // + (bottom right): new box under the selected one, or under the root when nothing is selected
  document.getElementById('tAdd').addEventListener('click', function () {
    var info = sel && !isHead(sel) && find(sel);
    if (info && info.n.v) info = info.p ? find(info.p.id) : null;
    var parent = info ? info.n : T().root, c = newNode();
    if (!info && sel === 'x:other') c.fl = 2;   // Other selected: new box on the Other floor
    (parent.k = parent.k || []).push(c);
    sel = c.id; APP.commit(); render(); focusTitle();
  });
  document.getElementById('tDelN').addEventListener('click', function () {
    var info = sel && find(sel); if (!info || !info.p || info.n.v) return;
    if (info.n.k && info.n.k.length && !confirm('"' + info.n.t.replace(/\n/g, ' ') + '" 와 하위 항목을 모두 삭제할까요?')) return;
    var gone = {}; walk(info.n, 0, null, function (c) { gone[c.id] = 1; });
    info.p.k.splice(info.p.k.indexOf(info.n), 1);
    if (!info.p.k.length) delete info.p.k;
    T().links = T().links.filter(function (l) { return !gone[l.a] && !gone[l.b]; });
    sel = info.p.id; APP.commit(); render();
  });
  document.getElementById('tColor').addEventListener('input', function (e) {
    var info = sel && find(sel); if (!info || info.n.v) return;
    info.n.c = e.target.value; APP.soft(); render();
  });
  document.getElementById('tColor').addEventListener('change', function () { APP.commit(); });
  document.getElementById('tNoColor').addEventListener('click', function () {
    var info = sel && find(sel); if (!info || info.n.v) return;
    delete info.n.c; APP.commit(); render();
  });
  function fontStep(dir) {
    var t = T(); t.fs = Math.round(Math.min(FS_MAX, Math.max(FS_MIN, (t.fs || 1) + dir * 0.1)) * 10) / 10;
    APP.commit(); render();
  }
  document.getElementById('tMemo').addEventListener('click', function () {
    var t = T(); t.memo = !memoOn(); APP.commit(); render();
  });
  document.getElementById('tFsDn').addEventListener('click', function () { fontStep(-1); });
  document.getElementById('tFsUp').addEventListener('click', function () { fontStep(1); });
  document.getElementById('tFit').addEventListener('click', function () { zoomId = null; view(true); });
  window.addEventListener('resize', function () { if (!document.getElementById('treepg').hidden) view(false); });

  window.TREE = { render: render };
})();
