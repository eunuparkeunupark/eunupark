(function () {
  // Tree-diagram editor of a Memo memo. It runs in an iframe: the memo page sends the saved state
  // ({ t: 'init', state, title, tpl }) and receives every change back as { t: 'state', state }.
  var FIELDS = ['n', 's', 'm', 'u', 'c', 'p', 'q', 'z'];   // c = Public colour, q = Private colour, z = area
  var edit = true;
  var st = { cfg: { lc: 5, rc: 5, rows: 6 }, v: {} };
  var page = 1;
  var ready = false;

  // ---- undo / redo (snapshots of the whole state, debounced)
  var hist = [], hi = 0, histTimer = null;
  function flushHist() {
    clearTimeout(histTimer); histTimer = null;
    var s = JSON.stringify(st);
    if (hist[hi] === s) return;
    hist = hist.slice(0, hi + 1); hist.push(s);
    if (hist.length > 200) hist.shift();
    hi = hist.length - 1;
    syncUndoBtns();
  }
  function restoreHist(i) {
    hi = i; st = JSON.parse(hist[hi]);
    save(); render(); if (window.TREE) TREE.render();
    syncUndoBtns();
  }
  function undo() { flushHist(); if (hi > 0) restoreHist(hi - 1); }
  function redo() { flushHist(); if (hi < hist.length - 1) restoreHist(hi + 1); }
  function syncUndoBtns() {
    var u = document.getElementById('undoBtn'), r = document.getElementById('redoBtn');
    if (u) u.disabled = hi <= 0;
    if (r) r.disabled = hi >= hist.length - 1;
  }
  window.APP = { st: function () { return st; }, save: function () { save(); }, commit: function () { save(); flushHist(); }, soft: function () { persist(); }, go: function (n) { page = n; pageAt = Date.now(); render(); } };
  // the service table, read by the org tree (page 1) to show it under the node flagged tb
  APP.table = function () {
    var out = [];
    [['left', st.cfg.lc], ['right', st.cfg.rc]].forEach(function (sd) {
      groupsFor(sd[0]).forEach(function (g) {
        var lk = g.id + ':label', items = [];
        for (var i = 0, nc = ncols(g, sd[0]); i < nc; i++) {
          var n = get(g.id, i, 'n');
          if (n) items.push({ i: i, n: n, m: get(g.id, i, 'm'), u: get(g.id, i, 'c') || get(g.id, i, 'q') ? svcUrl(n) : '', c: get(g.id, i, 'c'), q: get(g.id, i, 'q'), p: get(g.id, i, 'p'), z: ZONES.indexOf(zoneOf(g.id, i)), zc: zoneOf(g.id, i).c });
        }
        out.push({ gid: g.id, name: st.v[lk + '|n'] !== undefined ? st.v[lk + '|n'] : g.name, color: st.v[lk + '|color'] || g.color, items: items });
      });
    });
    return out;
  };
  APP.setCell = function (gid, i, f, v) { if (i === null) st.v[gid + ':label|n'] = v; else set(gid, i, f, v); };
  // page 1 = org tree, page 2 = service table (opened from the table preview in the tree)
  var pageAt = 0;
  var gmap = {};

  function save() { if (ready) { try { parent.postMessage({ t: 'state', state: st }, location.origin); } catch (e) {} } }
  function persist() { save(); clearTimeout(histTimer); histTimer = setTimeout(flushHist, 350); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function base(gid, i, f) { var g = gmap[gid]; var it = g && g.items[i]; return (it && it[f]) || ''; }
  function get(gid, i, f) {
    var x = st.v[gid + ':' + i + '|' + f];
    return x !== undefined ? x : base(gid, i, f);
  }
  function set(gid, i, f, v) { st.v[gid + ':' + i + '|' + f] = v; }

  // columns of one category row: its own count if it has one, else the side's count.
  // Rows of a side always span the same width, so a row with more cells just has narrower cells.
  var MAXC = 12;
  function ncols(g, side) {
    var o = st.cfg.n && st.cfg.n[g.id];
    return o ? o : side === 'left' ? st.cfg.lc : st.cfg.rc;
  }
  function sideOf(gid) { return groupsFor('left').some(function (g) { return g.id === gid; }) ? 'left' : 'right'; }
  function groupsFor(side) {
    var arr = BOARD[side].slice();
    for (var i = arr.length; i < st.cfg.rows; i++) arr.push({ id: side[0] + (i + 1), name: '', color: '#e9e9e9', items: [] });
    arr = arr.slice(0, st.cfg.rows);
    arr.forEach(function (g) { gmap[g.id] = g; });
    return arr;
  }

  // Colored logo: leading "Why"/"Wae" in black, the rest in the service color.
  function logoHTML(n, u, c, plain) {
    var m = /^(Why|Wae)(.*)$/i.exec(n);
    var inner = m
      ? '<b>' + esc(m[1]) + '</b><i style="color:' + esc(c) + '">' + esc(m[2]) + '</i>'
      : '<i style="color:' + esc(c) + '">' + esc(n) + '</i>';
    var span = '<span class="wl" aria-label="' + esc(n) + '">' + inner + '</span>';
    return plain ? span : '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + span + '</a>';
  }

  var LOCK_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var DEL_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  // a launched service lives at <name>.eunupark.com (letters and digits of the name, lower case)
  function svcUrl(n) { var h = String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return h ? 'https://' + h + '.eunupark.com' : ''; }
  var LINK_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>';

  // ---- the Platform page: one card per service (genre groups are only storage slots now)
  function services() {
    var out = [];
    ['left', 'right'].forEach(function (sd) {
      groupsFor(sd).forEach(function (g) {
        for (var i = 0, nc = ncols(g, sd); i < nc; i++) if (get(g.id, i, 'n')) out.push([g.id, i]);
      });
    });
    return out;
  }
  // ---- areas: every service belongs to one of ZONES. Its own choice (field z, set by dragging) wins,
  // else its name decides, else the category it is stored in.
  function word(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9가-힣]/g, ''); }
  function zoneOf(gid, i) {
    var z = get(gid, i, 'z'), w = word(get(gid, i, 'n'));
    function has(test) { return ZONES.filter(test)[0]; }
    var x = st.v[gid + ':label|n'], c = word(x !== undefined ? x : gmap[gid] && gmap[gid].name);
    return has(function (o) { return o.id === z; }) || has(function (o) { return o.svc.indexOf(w) >= 0; }) ||
      has(function (o) { return o.cats.indexOf(c) >= 0; }) || ZONES[ZONES.length - 1];
  }
  function icon(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  function svcIcon(n) {
    var w = word(n);
    return Object.prototype.hasOwnProperty.call(SVC_ICONS, w) ? icon(SVC_ICONS[w]) : esc(String(n).trim().charAt(0).toUpperCase());
  }
  // "Key: text" memo lines get a bold key (the text itself is unchanged)
  function memoHTML(m) {
    return String(m).split('\n').map(function (l) { return esc(l).replace(/^([^:]{1,14}):(?!\/)/, '<b>$1</b>:'); }).join('\n');
  }
  function card(gid, i) {
    var key = gid + ':' + i, n = get(gid, i, 'n'), pc = get(gid, i, 'c'), q = get(gid, i, 'q'), p = get(gid, i, 'p');
    var c = pc || q, priv = !pc && !!q;
    var hds = ['t', 'r', 'b', 'l'].map(function (sd) { return '<i class="hd hd-' + sd + '" data-hd="' + key + ':' + sd + '"></i>'; }).join('');
    return '<div class="col card' + (selKey === key ? ' sel' : '') + (c ? ' live' : '') + (priv ? ' priv' : '') + '" data-g="' + gid + '" data-i="' + i + '"' + (c || p ? ' style="--sc:' + esc(c || p) + '"' : '') + '>' + hds +
      '<div class="ch"><span class="ic">' + svcIcon(n) + '</span>' +
      '<div class="ct"><span class="ed nm" data-k="' + key + '" data-f="n" contenteditable="true">' + esc(n) + '</span>' +
      '<div class="cs"><span class="ed" data-k="' + key + '" data-f="s" contenteditable="true">' + esc(get(gid, i, 's')) + '</span></div></div>' +
      '<span class="cb">' +
      '<button type="button" class="lk pv' + (priv ? ' on' : '') + '" data-link="' + key + '" data-mode="priv" aria-label="Private" title="Private \u2014 only you">' + LOCK_SVG + '</button>' +
      '<button type="button" class="lk' + (pc ? ' on' : '') + '" data-link="' + key + '" data-mode="link" aria-label="Public" title="Public \u2014 everyone">' + LINK_SVG + '</button>' +
      '<button type="button" class="lk del" data-del="' + key + '" aria-label="Delete">' + DEL_SVG + '</button>' +
      '</span></div>' +
      '<div class="cm"><span class="ed" data-k="' + key + '" data-f="m" contenteditable="true">' + memoHTML(get(gid, i, 'm')) + '</span></div></div>';
  }
  function zoneName(z) { var x = st.v['zone:' + z.id + '|n']; return x !== undefined ? x : z.n; }
  // + in an area: the first free slot, or one more slot in a category row
  function addService(z) {
    var slot = null;
    allGroups().forEach(function (g) {
      for (var i = 0, nc = ncols(g, sideOf(g.id)); i < nc && !slot; i++) if (!get(g.id, i, 'n')) slot = [g.id, i];
    });
    if (!slot) allGroups().forEach(function (g) {
      var nc = ncols(g, sideOf(g.id));
      if (!slot && nc < MAXC) { (st.cfg.n || (st.cfg.n = {}))[g.id] = nc + 1; slot = [g.id, nc]; }
    });
    if (!slot) return;
    FIELDS.forEach(function (f) { set(slot[0], slot[1], f, ''); });
    set(slot[0], slot[1], 'n', 'New'); set(slot[0], slot[1], 'z', z);
    selKey = slot[0] + ':' + slot[1];
    persist(); render();
    var nm = document.querySelector('#board .col.sel .nm');
    if (nm) { nm.focus(); var r = document.createRange(); r.selectNodeContents(nm); var w = getSelection(); w.removeAllRanges(); w.addRange(r); }
  }

  function render() {
    var by = {}, sv = services();
    sv.forEach(function (k) { var z = zoneOf(k[0], k[1]).id; (by[z] || (by[z] = [])).push(card(k[0], k[1])); });
    var h = ZONES.map(function (z) {
      var a = by[z.id] || [];
      return '<section class="zone" data-z="' + z.id + '" style="--zc:' + z.c + '"><div class="zh">' + icon(z.icon) +
        '<span class="ed zn" data-k="zone:' + z.id + '" data-f="n" contenteditable="true">' + esc(zoneName(z)) + '</span><span class="zcnt">' + a.length + '</span></div>' +
        a.join('') + '<button type="button" class="addcard" data-add="' + z.id + '" aria-label="Add a service">+</button></section>';
    }).join('');
    var b = document.getElementById('board'), top = b.scrollTop;
    b.className = 'board editing cards';
    b.style.gridTemplateColumns = '';
    document.body.classList.toggle('tableview', edit);
    var p0 = edit && page === 1, p1 = edit && page === 2;
    document.body.classList.toggle('treepage', p0);
    document.getElementById('treepg').hidden = !p0;
    document.getElementById('stage').hidden = !p1;
    document.getElementById('adders').hidden = !p1;
    document.body.classList.toggle('tablepage', p1);
    document.getElementById('undoBar').hidden = !edit;
    document.getElementById('tblBack').hidden = !p1;
    syncUndoBtns();
    if (p0 && window.TREE) TREE.render();
    b.innerHTML = h; fitNames(); b.scrollTop = top; drawLinks();
  }

  // Keep every service name on a single line by shrinking its font when needed.
  function fitOne(box, el) {
    el.style.fontSize = '';
    var fs = parseFloat(getComputedStyle(el).fontSize);
    while (box.scrollWidth > box.clientWidth + 0.5 && fs > 7) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
  }
  // One column per area; on a narrow screen the areas wrap into rows (and scroll). The text shrinks (to 10px)
  // until everything is on the screen, below that the board scrolls.
  function sizeBoard() {
    var b = document.getElementById('board'), w = b.clientWidth;
    if (!w) return;
    var flow = w < 1150, cols = flow ? Math.max(1, Math.floor(w / 230)) : ZONES.length, fs = flow ? 13 : 14;
    b.classList.toggle('flow', flow);
    b.style.setProperty('--cols', cols);
    b.style.setProperty('--fs', fs + 'px');
    while (!flow && fs > 10 && b.scrollHeight > b.clientHeight + 1) { fs -= 0.5; b.style.setProperty('--fs', fs + 'px'); }
  }
  function fitNames() {
    sizeBoard();
    document.querySelectorAll('#board .ch .nm').forEach(function (nm) { fitOne(nm, nm); });
  }
  window.addEventListener('resize', function () { if (edit) { fitNames(); drawLinks(); } });

  // ---- select a cell (black border) and connect cells with lines from the dots on its four sides.
  // Links live in st.cl = [{ a: 'gid:i:side', b: 'gid:i:side' }]; only the selected cell's lines are drawn.
  var selKey = null, linkDrag = null;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function cls() { return st.cl || (st.cl = []); }
  function hdEl(end) { return document.querySelector('#board [data-hd="' + end + '"]'); }
  function hdPos(el, box) {
    var r = el.getBoundingClientRect(), sd = el.dataset.hd.slice(-1);   // middle of that edge of the cell
    var x = sd === 'l' ? r.left : sd === 'r' ? r.right : r.left + r.width / 2;
    var y = sd === 't' ? r.top : sd === 'b' ? r.bottom : r.top + r.height / 2;
    return { x: x - box.left, y: y - box.top };
  }
  var DIR = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
  function curve(p, ps, q, qs) {
    var d = Math.max(30, Math.hypot(q.x - p.x, q.y - p.y) * 0.4);
    var a = DIR[ps] || [0, 0], c = DIR[qs] || [0, 0];
    return 'M' + p.x + ' ' + p.y + ' C' + (p.x + a[0] * d) + ' ' + (p.y + a[1] * d) + ' ' + (q.x + c[0] * d) + ' ' + (q.y + c[1] * d) + ' ' + q.x + ' ' + q.y;
  }
  function svgLayer() {
    var svg = document.getElementById('links');
    if (!svg) {
      svg = document.createElementNS(SVGNS, 'svg'); svg.id = 'links'; svg.setAttribute('class', 'links-layer');
      document.getElementById('stage').appendChild(svg);
    }
    return svg;
  }
  function drawLinks() {
    var svg = svgLayer(), stage = document.getElementById('stage');
    svg.innerHTML = '';
    if (page !== 2) return;
    var box = stage.getBoundingClientRect();
    cls().forEach(function (L, idx) {
      if (!selKey || (L.a.lastIndexOf(selKey + ':', 0) !== 0 && L.b.lastIndexOf(selKey + ':', 0) !== 0)) return;
      var ea = hdEl(L.a), eb = hdEl(L.b);
      if (!ea || !eb) return;
      var dd = curve(hdPos(ea, box), L.a.slice(-1), hdPos(eb, box), L.b.slice(-1));
      var hit = document.createElementNS(SVGNS, 'path'); hit.setAttribute('d', dd); hit.setAttribute('class', 'lnk-hit'); hit.dataset.li = idx;
      var ln = document.createElementNS(SVGNS, 'path'); ln.setAttribute('d', dd); ln.setAttribute('class', 'lnk');
      var t = document.createElementNS(SVGNS, 'title'); t.textContent = '클릭하면 삭제'; hit.appendChild(t);
      svg.appendChild(ln); svg.appendChild(hit);
    });
    if (linkDrag) {
      var tmp = document.createElementNS(SVGNS, 'path'); tmp.setAttribute('class', 'lnk tmp');
      linkDrag.path = tmp; svg.appendChild(tmp); moveLink(linkDrag.x, linkDrag.y);
    }
  }
  function select(key) {
    if (selKey === key) return;
    selKey = key;
    document.querySelectorAll('#board .col.sel').forEach(function (c) { c.classList.remove('sel'); });
    if (key) { var k = key.split(':'); var c = document.querySelector('#board .col[data-g="' + k[0] + '"][data-i="' + k[1] + '"]'); if (c) c.classList.add('sel'); }
    drawLinks();
  }
  function moveLink(x, y) {
    var d = linkDrag; d.x = x; d.y = y;
    var box = document.getElementById('stage').getBoundingClientRect();
    var a = hdEl(d.from); if (!a || !d.path) return;
    var el = document.elementFromPoint(x, y), to = el && el.closest ? el.closest('.hd') : null;
    if (to && to.dataset.hd.slice(0, -2) === d.from.slice(0, -2)) to = null;
    document.querySelectorAll('#board .hd.target').forEach(function (h) { if (h !== to) h.classList.remove('target'); });
    if (to) to.classList.add('target');
    d.to = to ? to.dataset.hd : null;
    var q = to ? hdPos(to, box) : { x: x - box.left, y: y - box.top };
    d.path.setAttribute('d', curve(hdPos(a, box), d.from.slice(-1), q, to ? d.to.slice(-1) : ''));
  }
  function endLink(commit) {
    var d = linkDrag; if (!d) return;
    linkDrag = null; document.body.classList.remove('linking');
    document.querySelectorAll('#board .hd.target, #board .hd.from').forEach(function (h) { h.classList.remove('target', 'from'); });
    if (commit && d.to) {
      var dup = cls().some(function (L) { return (L.a === d.from && L.b === d.to) || (L.a === d.to && L.b === d.from); });
      if (!dup) { cls().push({ a: d.from, b: d.to }); persist(); }
    }
    drawLinks();
  }
  document.getElementById('board').addEventListener('pointerdown', function (e) {
    if (!edit) return;
    var hd = e.target.closest('.hd');
    if (hd) {
      e.preventDefault(); e.stopPropagation();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      select(hd.dataset.hd.slice(0, -2));
      linkDrag = { from: hd.dataset.hd, x: e.clientX, y: e.clientY };
      hd.classList.add('from');
      document.body.classList.add('linking');
      drawLinks(); return;
    }
    var col = e.target.closest('.col[data-g]');
    select(col ? col.dataset.g + ':' + col.dataset.i : null);
  }, true);
  document.getElementById('stage').addEventListener('pointerdown', function (e) {
    if (!e.target.closest('#board, .lnk-hit, .side-ctl')) select(null);
  });
  window.addEventListener('pointermove', function (e) { if (linkDrag) { e.preventDefault(); moveLink(e.clientX, e.clientY); } });
  window.addEventListener('pointerup', function () { endLink(true); });
  window.addEventListener('pointercancel', function () { endLink(false); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (linkDrag) endLink(false); else select(null); } });
  document.getElementById('stage').addEventListener('click', function (e) {
    var h = e.target.closest('.lnk-hit'); if (!h) return;
    cls().splice(+h.dataset.li, 1); persist(); drawLinks();
  });
  // moving a cell / category carries its lines along
  function remapLinks(fn) {
    cls().forEach(function (L) { L.a = fn(L.a); L.b = fn(L.b); });
  }

  // ---- section color (small circle at the top-right of a section label)
  document.getElementById('board').addEventListener('input', function (e) {
    var t = e.target;
    if (!t.dataset || !t.dataset.gc) return;
    st.v[t.dataset.gc + ':label|color'] = t.value;
    t.closest('.grp').style.setProperty('--c', t.value); t.style.background = t.value;
    persist();
  });

  // ---- text edits
  document.getElementById('board').addEventListener('input', function (e) {
    var t = e.target;
    if (!t.dataset || !t.dataset.f) return;
    if (t.classList.contains('nm')) { var nk = parseKey(t.dataset.k); if (!get(nk[0], nk[1], 'z')) set(nk[0], nk[1], 'z', zoneOf(nk[0], nk[1]).id); }   // a new name keeps the area
    st.v[t.dataset.k + '|' + t.dataset.f] = t.innerText.replace(/\n$/, '');
    persist();
    if (t.classList.contains('nm')) fitOne(t, t);
  });
  document.getElementById('board').addEventListener('click', function (e) { var a = e.target.closest('[data-add]'); if (a) addService(a.dataset.add); });
  document.getElementById('board').addEventListener('scroll', drawLinks);

  // ---- add / remove rows and columns
  function bump(key, d, min, max) {
    var v = st.cfg[key] + d;
    if (v < min || v > max) return;
    st.cfg[key] = v; persist(); render();
  }
  // left + / − = columns of the left table, right + / − = columns of the right table
  // With a cell selected on that side: only its category row gets one more / one less cell (same width, narrower cells).
  // Nothing selected: every row on that side.
  // Each category row has its own cell count; the row keeps its width, so more cells = narrower cells.
  function bumpRow(gid, d) {
    var g = gmap[gid]; if (!g) return;
    var v = ncols(g, sideOf(gid)) + d;
    if (v < 1 || v > MAXC) return;
    (st.cfg.n || (st.cfg.n = {}))[gid] = v;
    if (selKey && selKey.split(':')[0] === gid && +selKey.split(':')[1] >= v) selKey = null;
    persist(); render();
  }
  // side + / −: the selected cell's row (if it is on that side)
  function bumpSide(side, d) {
    var gid = selKey && selKey.split(':')[0];
    if (gid && sideOf(gid) === side) bumpRow(gid, d);
  }
  document.getElementById('addL').addEventListener('click', function () { bumpSide('left', 1); });
  document.getElementById('subL').addEventListener('click', function () { bumpSide('left', -1); });
  document.getElementById('addR').addEventListener('click', function () { bumpSide('right', 1); });
  document.getElementById('subR').addEventListener('click', function () { bumpSide('right', -1); });
  document.getElementById('addB').addEventListener('click', function () { bump('rows', 1, 1, 10); });
  document.getElementById('subB').addEventListener('click', function () { bump('rows', -1, 1, 10); });

  // ---- link + color dialog
  var dlg = document.getElementById('linkDlg'), dUrl = document.getElementById('dUrl'), dColor = document.getElementById('dColor'), dPrev = document.getElementById('dPrev');
  var dKey = null, dMode = 'link';
  function parseKey(k) { var p = k.split(':'); return [p[0], parseInt(p[1], 10)]; }
  function preview() {
    var k = parseKey(dKey), n = get(k[0], k[1], 'n') || 'Name';
    dPrev.innerHTML = dMode === 'link'
      ? logoHTML(n, '#', dColor.value, true)
      : '<span class="wl" style="color:' + esc(dColor.value) + '"><i style="color:' + esc(dColor.value) + '">' + esc(n) + '</i></span>';
  }
  document.getElementById('board').addEventListener('click', function (e) {
    var rb = e.target.closest('[data-row]');
    if (rb) { bumpRow(rb.dataset.row, +rb.dataset.d); return; }
    var x = e.target.closest('[data-del]');
    if (x) {   // delete button: empty the whole cell
      var dk = parseKey(x.dataset.del);
      FIELDS.forEach(function (f) { set(dk[0], dk[1], f, ''); });
      persist(); render(); return;
    }
    var b = e.target.closest('[data-link]');
    if (!b) return;
    dKey = b.dataset.link; dMode = b.dataset.mode === 'priv' ? 'priv' : 'link';
    var k = parseKey(dKey);
    dUrl.textContent = svcUrl(get(k[0], k[1], 'n')).replace('https://', '') || '이름을 먼저 입력';
    dColor.value = get(k[0], k[1], dMode === 'priv' ? 'q' : 'c') || get(k[0], k[1], 'c') || get(k[0], k[1], 'q') || '#6699cc';
    document.getElementById('dTitle').textContent = dMode === 'priv' ? 'Private \u2014 only you see it on eunupark.com' : 'Public \u2014 everyone sees it on eunupark.com';
    preview();
    dlg.showModal();
  });
  dColor.addEventListener('input', preview);
  document.getElementById('swatches').addEventListener('click', function (e) {
    var s = e.target.closest('[data-c]'); if (!s) return;
    dColor.value = s.dataset.c; preview();
  });
  document.getElementById('dSave').addEventListener('click', function () {
    var k = parseKey(dKey), u = svcUrl(get(k[0], k[1], 'n'));
    if (!u) { dlg.close(); return; }
    set(k[0], k[1], 'u', u); set(k[0], k[1], 'p', '');
    set(k[0], k[1], 'c', dMode === 'priv' ? '' : dColor.value);   // Public and Private exclude each other
    set(k[0], k[1], 'q', dMode === 'priv' ? dColor.value : '');
    persist(); dlg.close(); render();
  });
  document.getElementById('dRemove').addEventListener('click', function () {
    var k = parseKey(dKey); set(k[0], k[1], 'u', ''); set(k[0], k[1], 'c', ''); set(k[0], k[1], 'q', ''); set(k[0], k[1], 'p', '');
    persist(); dlg.close(); render();
  });
  document.getElementById('dCancel').addEventListener('click', function () { dlg.close(); });

  // ---- long-press to move (swap) a service block
  var LP_MS = 450, press = null, drag = null;

  function swap(a, b) {
    var ka = a[0] + ':' + a[1] + ':', kb = b[0] + ':' + b[1] + ':';
    remapLinks(function (e) { return e.indexOf(ka) === 0 ? kb + e.slice(ka.length) : e.indexOf(kb) === 0 ? ka + e.slice(kb.length) : e; });
    if (selKey === ka.slice(0, -1)) selKey = kb.slice(0, -1);
    FIELDS.forEach(function (f) {
      var va = get(a[0], a[1], f), vb = get(b[0], b[1], f);
      set(a[0], a[1], f, vb); set(b[0], b[1], f, va);
    });
    persist(); render();
  }
  // drop on a card of the same area: the two change places; anywhere in another area: move there
  function dropCard(from, over) {
    var zone = over.closest('.zone').dataset.z, to = over.dataset.g ? [over.dataset.g, +over.dataset.i] : null;
    if (zoneOf(from[0], from[1]).id !== zone) { set(from[0], from[1], 'z', zone); persist(); render(); return; }
    if (!to) return;
    set(from[0], from[1], 'z', zone); set(to[0], to[1], 'z', zone);
    swap(from, to);
  }

  // swap two whole categories (label, colour and every service cell in them)
  function swapGroups(a, b) {
    var ga = gmap[a], gb = gmap[b];
    if (!ga || !gb) return;
    function lab(g, k, base) { var x = st.v[g.id + ':label|' + k]; return x !== undefined ? x : base; }
    var an = lab(ga, 'n', ga.name), bn = lab(gb, 'n', gb.name), ac = lab(ga, 'color', ga.color), bc = lab(gb, 'color', gb.color);
    remapLinks(function (e) { var g = e.split(':')[0]; return g === a ? b + e.slice(a.length) : g === b ? a + e.slice(b.length) : e; });
    st.v[a + ':label|n'] = bn; st.v[b + ':label|n'] = an;
    st.v[a + ':label|color'] = bc; st.v[b + ':label|color'] = ac;
    var na = ncols(ga, sideOf(a)), nb = ncols(gb, sideOf(b)), nn = st.cfg.n || (st.cfg.n = {});
    nn[a] = nb; nn[b] = na;
    for (var i = 0; i < MAXC; i++) FIELDS.forEach(function (f) {
      var va = get(a, i, f), vb = get(b, i, f);
      set(a, i, f, vb); set(b, i, f, va);
    });
    persist(); render();
  }

  // the table as plain text (copy button)
  var NONAME = '(이름 없음)';
  function flat(s, sep) { return String(s || '').trim().replace(/\s*\n+\s*/g, sep); }
  function allGroups() { return groupsFor('left').concat(groupsFor('right')); }
  function groupName(g) { var x = st.v[g.id + ':label|n']; return flat(x !== undefined ? x : g.name, ' ') || g.id; }
  function lineOf(n, s, m) { return '- ' + (n || NONAME) + (s ? ' (' + s + ')' : '') + (m ? ' — ' + m : ''); }
  function tableText() {
    var out = [];
    allGroups().forEach(function (g) {
      var lines = cellsOf(g).map(function (c) { return c.line; });
      if (lines.length) out.push(groupName(g) + '\n' + lines.join('\n'));
    });
    return out.join('\n\n');
  }
  // the filled cells of a category row: { g, i, v: every field, line: its line in the copied text }
  function cellsOf(g) {
    var out = [];
    for (var i = 0, nc = ncols(g, sideOf(g.id)); i < nc; i++) {
      var v = {};
      FIELDS.forEach(function (f) { v[f] = get(g.id, i, f); });
      if (!v.n && !v.s && !v.m) continue;
      out.push({ g: g.id, i: i, v: v, name: flat(v.n, ' '), line: lineOf(flat(v.n, ' '), flat(v.s, ' '), flat(v.m, ' / ')) });
    }
    return out;
  }
  document.getElementById('copyTxt').addEventListener('click', function () {
    var btn = this, text = tableText();
    function done(ok) { btn.textContent = ok ? '복사됨' : '복사 실패'; setTimeout(function () { btn.textContent = '복사'; }, 1400); }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove(); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  });

  // ---- the input button: a box holding the table in the copied format. Saving makes the table exactly that text.
  // A service that stays (same line, or same name) keeps its colour, Public/Private and lines; one that is not
  // in the text is removed.
  function same(a, b) { return a.toLowerCase() === b.toLowerCase(); }
  function parseLine(s) {
    var at = s.indexOf(' — '), head = at < 0 ? s : s.slice(0, at), m = at < 0 ? '' : s.slice(at + 3).trim();
    head = head.trim();
    var x = head.indexOf(NONAME) === 0 ? null : /^(.+?)\s+\((.*)\)$/.exec(head);
    if (!x && head.indexOf(NONAME + ' (') === 0) x = [0, NONAME, head.slice(NONAME.length + 2, -1)];
    var n = x ? x[1] : head;
    return { n: n === NONAME ? '' : n, s: x ? x[2].trim() : '', m: m };
  }
  // -> { groups: [{ name, items }] } or { error }
  function parseText(text) {
    var groups = [], cur = null, blank = true, error = '';
    var known = allGroups().map(groupName);
    function isKnown(name) { return known.some(function (k) { return same(k, name); }); }
    text.split(/\r?\n/).forEach(function (raw, no) {
      var s = raw.trim(), x = /^-\s+(.+)$/.exec(s);
      if (error) return;
      if (!s) { blank = true; return; }
      if (x) {
        if (!cur) { error = (no + 1) + '번째 줄: 위에 카테고리 이름이 있어야 해요'; return; }
        var it = parseLine(x[1].trim()); it.line = lineOf(it.n, it.s, it.m);
        cur.items.push(it);
      } else {
        if (!blank && !isKnown(s)) { error = (no + 1) + '번째 줄: 서비스는 "- "로 시작해야 해요'; return; }
        groups.push(cur = { name: s, items: [], no: no + 1 });
      }
      blank = false;
    });
    groups.forEach(function (g) {
      if (error) return;
      if (!g.items.length && !isKnown(g.name)) error = g.no + '번째 줄: 서비스는 "- "로 시작해야 해요';
      if (g.items.length > MAXC) error = g.name + ': 한 카테고리에 ' + MAXC + '개까지예요';
    });
    groups = groups.filter(function (g) { return g.items.length; });
    if (!error && !groups.length) error = '내용이 없어요';
    if (!error && groups.length > 20) error = '카테고리는 20개까지예요';
    return error ? { error: error } : { groups: groups };
  }
  // what the text would do: every item gets the cell it comes from (it.from), the rest is removed
  function planText(text) {
    var p = parseText(text);
    if (p.error) return p;
    var gs = allGroups(), old = [], taken = {};
    gs.forEach(function (g) { old = old.concat(cellsOf(g)); });
    p.groups.forEach(function (g) {
      g.old = -1;
      gs.some(function (o, k) { if (taken[k] || !same(groupName(o), g.name)) return false; taken[k] = 1; g.old = k; return true; });
    });
    function match(test) {
      p.groups.forEach(function (g) {
        g.items.forEach(function (it) {
          if (it.from) return;
          it.from = old.filter(function (c) { return !c.used && test(c, it, g.old >= 0 && c.g === gs[g.old].id); })[0] || null;
          if (it.from) it.from.used = true;
        });
      });
    }
    match(function (c, it, here) { return here && c.line === it.line; });
    match(function (c, it) { return c.line === it.line; });
    match(function (c, it, here) { return here && it.n && same(c.name, it.n); });
    match(function (c, it) { return it.n && same(c.name, it.n); });
    p.added = []; p.changed = [];
    p.groups.forEach(function (g) { g.items.forEach(function (it) { if (!it.from) p.added.push(it.n || NONAME); else if (it.from.line !== it.line) p.changed.push(it.n); }); });
    p.removed = old.filter(function (c) { return !c.used; }).map(function (c) { return c.name || NONAME; });
    return p;
  }
  function applyPlan(p) {
    flushHist();
    var labels = allGroups().map(function (g) {
      var c = st.v[g.id + ':label|color'];
      return { name: groupName(g) === g.id ? '' : groupName(g), color: c !== undefined ? c : g.color };
    });
    // categories keep their rows when their order did not change; else they fill the rows from the top
    var inPlace = p.groups.every(function (g, k) { return g.old >= 0 && (!k || g.old > p.groups[k - 1].old); });
    st.cfg.rows = Math.max(st.cfg.rows, Math.ceil(p.groups.length / 2));
    var gs = allGroups(), rest = labels.filter(function (l, k) { return !p.groups.some(function (g) { return g.old === k; }); }), moved = {};
    var values = p.groups.map(function (g) {
      return g.items.map(function (it) {
        var o = it.from && it.from.v, v = {};
        FIELDS.forEach(function (f) { v[f] = o ? o[f] : ''; });
        if (!o || it.from.line !== it.line) {   // unchanged text keeps its own line breaks
          v.n = it.n;
          if (flat(v.s, ' ') !== it.s) v.s = it.s;
          if (flat(v.m, ' / ') !== it.m) v.m = it.m.replace(/\s+\/\s+/g, '\n');
        }
        return v;
      });
    });
    gs.forEach(function (g) { for (var i = 0; i < MAXC; i++) FIELDS.forEach(function (f) { set(g.id, i, f, ''); }); });
    p.groups.forEach(function (pg, k) {
      var g = gs[inPlace ? pg.old : k], cnt = pg.items.length;
      if (!inPlace) {
        st.v[g.id + ':label|n'] = pg.name;
        st.v[g.id + ':label|color'] = pg.old >= 0 ? labels[pg.old].color : '#e9e9e9';
      } else if (groupName(g) !== pg.name) st.v[g.id + ':label|n'] = pg.name;
      if (ncols(g, sideOf(g.id)) < cnt) (st.cfg.n || (st.cfg.n = {}))[g.id] = cnt;
      pg.items.forEach(function (it, i) {
        FIELDS.forEach(function (f) { set(g.id, i, f, values[k][i][f]); });
        if (it.from) moved[it.from.g + ':' + it.from.i] = g.id + ':' + i;
      });
    });
    if (!inPlace) gs.slice(p.groups.length).forEach(function (g) {
      var l = rest.shift() || { name: '', color: '#e9e9e9' };
      st.v[g.id + ':label|n'] = l.name; st.v[g.id + ':label|color'] = l.color;
    });
    st.cl = cls().filter(function (L) { return moved[L.a.slice(0, -2)] && moved[L.b.slice(0, -2)]; });
    remapLinks(function (e) { return moved[e.slice(0, -2)] + e.slice(-2); });
    selKey = null;
    APP.commit(); render();
  }
  var tDlg = document.getElementById('txtDlg'), tIn = document.getElementById('txtIn'), tInfo = document.getElementById('txtInfo'), tOk = document.getElementById('txtOk'), plan = null;
  function names(label, a) { return a.length ? label + ' ' + a.length + ': ' + a.slice(0, 8).join(', ') + (a.length > 8 ? ' …' : '') : ''; }
  function showPlan() {
    plan = planText(tIn.value);
    tInfo.classList.toggle('bad', !!plan.error);
    tInfo.textContent = plan.error || [names('추가', plan.added), names('변경', plan.changed), names('삭제', plan.removed)].filter(Boolean).join('\n');
    tOk.disabled = !!plan.error;
  }
  document.getElementById('openTxt').addEventListener('click', function () {
    if (!ready) return;
    tIn.value = tableText(); showPlan(); tDlg.showModal(); tIn.focus(); tIn.select(); tIn.scrollTop = 0;
  });
  tIn.addEventListener('input', showPlan);
  tIn.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); tOk.click(); } });
  tOk.addEventListener('click', function () {
    showPlan();
    if (plan.error) return;
    if (tIn.value.trim() !== tableText()) applyPlan(plan);
    tDlg.close();
  });
  document.getElementById('txtCancel').addEventListener('click', function () { tDlg.close(); });

  function startDrag(col, x, y, group) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var r = col.getBoundingClientRect();
    var ghost = col.cloneNode(true);
    ghost.classList.remove('sel'); ghost.classList.add(group ? 'gghost' : 'ghost');
    ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
    var grp = col.closest('.grp'); if (grp) ghost.style.setProperty('--c', getComputedStyle(grp).getPropertyValue('--c'));
    var zn = col.closest('.zone'); if (zn) ghost.style.setProperty('--zc', getComputedStyle(zn).getPropertyValue('--zc'));
    ghost.style.setProperty('--fs', getComputedStyle(document.getElementById('board')).getPropertyValue('--fs'));
    document.body.appendChild(ghost);
    col.classList.add('lifted');
    document.body.classList.add('dragging');
    drag = { col: col, ghost: ghost, group: !!group, dx: x - r.left, dy: y - r.top, over: null, from: group ? [col.dataset.g] : [col.dataset.g, +col.dataset.i] };
    moveGhost(x, y);
  }
  function moveGhost(x, y) {
    drag.ghost.style.left = (x - drag.dx) + 'px';
    drag.ghost.style.top = (y - drag.dy) + 'px';
    var el = document.elementFromPoint(x, y);
    var over = el && el.closest ? el.closest(drag.group ? '.grp[data-g]' : '.col[data-g]') || (drag.group ? null : el.closest('.zone')) : null;
    if (over === drag.col || (drag.group && over === drag.col.closest('.grp'))) over = null;
    if (drag.over !== over) {
      if (drag.over) drag.over.classList.remove('drop');
      if (over) over.classList.add('drop');
      drag.over = over;
    }
  }
  function endDrag(commit) {
    if (!drag) return;
    var d = drag; drag = null;
    d.ghost.remove();
    d.col.classList.remove('lifted');
    if (d.over) d.over.classList.remove('drop');
    document.body.classList.remove('dragging');
    if (commit && d.over) {
      if (d.group) swapGroups(d.from[0], d.over.dataset.g);
      else dropCard(d.from, d.over);
    }
  }

  document.getElementById('board').addEventListener('pointerdown', function (e) {
    if (!edit || e.button > 0 || e.target.closest('[data-link],[data-del],[data-row]')) return;
    var lab = e.target.closest('.label[data-g]');   // long-press a category name: move the whole category
    var col = lab && !e.target.closest('.gdot') ? lab : e.target.closest('.col[data-g]');
    if (!col) return;
    var isGroup = col === lab;
    press = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, col: col };
    press.t = setTimeout(function () { if (press) { startDrag(col, press.x, press.y, isGroup); press = null; } }, LP_MS);
  });
  window.addEventListener('pointermove', function (e) {
    if (drag) { e.preventDefault(); moveGhost(e.clientX, e.clientY); return; }
    if (!press) return;
    if (Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > 8) { clearTimeout(press.t); press = null; }
    else { press.x = e.clientX; press.y = e.clientY; }
  });
  window.addEventListener('pointerup', function () { if (press) { clearTimeout(press.t); press = null; } endDrag(true); });
  window.addEventListener('pointercancel', function () { if (press) { clearTimeout(press.t); press = null; } endDrag(false); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') endDrag(false); });

  // ---- back from the table to the tree: the button, or a double-click anywhere outside the text
  document.getElementById('tblBack').addEventListener('click', function () { APP.go(1); });
  document.getElementById('stage').addEventListener('dblclick', function (e) {
    if (!edit || page !== 2 || Date.now() - pageAt < 600) return;
    if (e.target.closest('[contenteditable="true"], button, input, a, dialog')) return;
    APP.go(1);
  });
  // ---- undo/redo buttons and shortcuts
  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);
  window.addEventListener('keydown', function (e) {
    if (!edit || !(e.ctrlKey || e.metaKey)) return;
    var k = e.key.toLowerCase();
    var ae = document.activeElement;
    if (ae && ae.isContentEditable && ae.closest && ae.closest('.dt, .tn')) return; // native undo while typing in a shape
    if (tDlg.open) return;   // native undo while typing in the text box
    if (k === 'z' && !e.shiftKey && !e.altKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && (e.shiftKey || e.altKey)) || k === 'y') { e.preventDefault(); redo(); }
  });

  // ---- every service I run is a card (st.own = version of OWNED last applied). Version 1 also made
  // everything but World Private. Later versions only add what is missing, as Private, and keep the
  // Public/Private choice of cards that already have a link. Names decide the link: <name>.eunupark.com.
  var OWNED_V = 2;
  var OWNED = [
    ['World', '#6AA84F', 'life'], ['WhyHot', '#d9523b', 'discover'], ['Study', '#ffca18', 'learn'],
    ['Memo', '#679acc', 'manage'], ['Invest', '#6cc373', 'money'], ['Connect', '#79a6b0', 'community'],
    ['Games', '#b451de', 'life'], ['Studio', '#f2622e', 'create'], ['Fitness', '#f5921e', 'life'],
    ['Group', '#cc0000', 'people'], ['Chill', '#3D85C6', 'community'], ['TBH', '#7a4a1e', 'community'],
    ['Light World', '#9E9E9E', 'life'], ['Pin', '#ef7b45', 'core']
  ];
  function ownServices(first) {
    var mine = OWNED.map(function (o) { return svcUrl(o[0]); });
    if (first) services().forEach(function (k) {   // nothing else stays Public
      var c = get(k[0], k[1], 'c'); if (!c) return;
      if (mine.indexOf(svcUrl(get(k[0], k[1], 'n'))) >= 0) set(k[0], k[1], 'q', c);
      set(k[0], k[1], 'c', '');
    });
    OWNED.forEach(function (o) {
      var url = svcUrl(o[0]), at = null, linked = null;
      services().forEach(function (k) {
        if (svcUrl(get(k[0], k[1], 'n')) !== url) return;
        if (!at) at = k;
        if (!linked && (get(k[0], k[1], 'c') || get(k[0], k[1], 'q'))) linked = k;
      });
      if (linked && !first) return;
      at = linked || at;
      if (!at) {   // a free slot: its own category first, then any row, then one more slot
        var pref = null, any = null;
        ['left', 'right'].forEach(function (sd) {
          groupsFor(sd).forEach(function (g) {
            for (var i = 0, nc = ncols(g, sd); i < nc; i++) if (!get(g.id, i, 'n')) {
              if (!pref && g.id === o[2]) pref = [g.id, i];
              if (!any) any = [g.id, i];
            }
          });
        });
        at = pref || any;
        if (!at) {
          var gid = o[2], sd = sideOf(gid), g = gmap[gid], nc = g ? ncols(g, sd) : MAXC;
          if (g && nc < MAXC) { (st.cfg.n || (st.cfg.n = {}))[gid] = nc + 1; at = [gid, nc]; }
        }
        if (!at) return;
        FIELDS.forEach(function (f) { set(at[0], at[1], f, ''); });
        set(at[0], at[1], 'n', o[0]);
      }
      var col = get(at[0], at[1], 'q') || get(at[0], at[1], 'c') || o[1];
      if (first && o[0] === 'World') { set(at[0], at[1], 'c', col); set(at[0], at[1], 'q', ''); }
      else { set(at[0], at[1], 'q', col); set(at[0], at[1], 'c', ''); }
    });
  }

  // ---- connect to the memo page
  function start(msg) {
    var inc = msg.state;
    if (!inc || !inc.tree) {
      inc = inc || {};
      inc.cfg = inc.cfg || { lc: 5, rc: 5, rows: 6 }; inc.v = inc.v || {};
      inc.tree = msg.tpl === 'wae' ? JSON.parse(JSON.stringify(TREE_DEFAULT)) : { n: 1, root: { id: 't1', t: msg.title || 'Wae', m: '' }, links: [] };
    }
    // 서비스 이름에서 "Why" 를 뗀다(WhyHot 만 그대로). 저장된 표에 남아 있던 이름도 여기서 고친다.
    var renamed = false;
    Object.keys(inc.v || {}).forEach(function (k) {
      if (typeof inc.v[k] !== 'string') return;
      var nv = /\|n$/.test(k) ? inc.v[k].replace(/^Why(?!Hot$)(?=[A-Z])/, '')
        : /\|u$/.test(k) ? inc.v[k].replace(/^https:\/\/why(?!hot\.)([a-z]+)\.eunupark\.com/, 'https://$1.eunupark.com')
        : inc.v[k];
      if (nv !== inc.v[k]) { inc.v[k] = nv; renamed = true; }
    });
    st = inc; page = 1; ready = true;
    if ((st.own || 0) < OWNED_V) { ownServices(!st.own); st.own = OWNED_V; renamed = true; }
    hist = [JSON.stringify(st)]; hi = 0; syncUndoBtns();
    render();
    if (!msg.state || !msg.state.tree || renamed) save();   // first open (or renamed): store it
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.t === 'init') start(e.data);
  });
  try { parent.postMessage({ t: 'ready' }, location.origin); } catch (e) {}
})();