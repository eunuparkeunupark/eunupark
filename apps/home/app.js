(function () {
  // SHA-256 of the edit password.
  var PASS_HASH = '8cb76c930bef4ff5f08c2690f145635f2d62c59960c5f63d8ba229845f824699';
  var KEY = 'eunupark.board.v3';
  var FIELDS = ['n', 's', 'm', 'u', 'c', 'p'];
  var edit = false;
  var st = { cfg: { lc: 5, rc: 5, rows: 6 }, v: {} };
  try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = s; } catch (e) {}
  if (!st.dg) st.dg = JSON.parse(JSON.stringify(DIAGRAM_DEFAULT));
  var page = 1;

  // ---- undo / redo (snapshots of the whole state, debounced)
  var hist = [JSON.stringify(st)], hi = 0, histTimer = null;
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
    save(); render(); if (window.DIAGRAM) DIAGRAM.render(); if (window.TREE) TREE.render();
    syncUndoBtns();
  }
  function undo() { flushHist(); if (hi > 0) restoreHist(hi - 1); }
  function redo() { flushHist(); if (hi < hist.length - 1) restoreHist(hi + 1); }
  function syncUndoBtns() {
    var u = document.getElementById('undoBtn'), r = document.getElementById('redoBtn');
    if (u) u.disabled = hi <= 0;
    if (r) r.disabled = hi >= hist.length - 1;
  }
  window.APP = { st: function () { return st; }, save: function () { save(); }, commit: function () { save(); flushHist(); }, soft: function () { persist(); }, go: function (n) { page = n; render(); } };
  // the service table, read by the org tree (page 1) to show it under the node flagged tb
  APP.table = function () {
    var out = [];
    [['left', st.cfg.lc], ['right', st.cfg.rc]].forEach(function (sd) {
      groupsFor(sd[0]).forEach(function (g) {
        var lk = g.id + ':label', items = [];
        for (var i = 0; i < sd[1]; i++) {
          var n = get(g.id, i, 'n');
          if (n) items.push({ i: i, n: n, m: get(g.id, i, 'm'), u: get(g.id, i, 'u'), c: get(g.id, i, 'c') });
        }
        out.push({ gid: g.id, name: st.v[lk + '|n'] !== undefined ? st.v[lk + '|n'] : g.name, color: st.v[lk + '|color'] || g.color, items: items });
      });
    });
    return out;
  };
  APP.setCell = function (gid, i, f, v) { if (i === null) st.v[gid + ':label|n'] = v; else set(gid, i, f, v); };
  var PAGES = 3; // 1 = org tree, 2 = service table, 3 = free diagram
  var gmap = {};

  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function persist() { save(); clearTimeout(histTimer); histTimer = setTimeout(flushHist, 350); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function base(gid, i, f) { var g = gmap[gid]; var it = g && g.items[i]; return (it && it[f]) || ''; }
  function get(gid, i, f) {
    var x = st.v[gid + ':' + i + '|' + f];
    return x !== undefined ? x : base(gid, i, f);
  }
  function set(gid, i, f, v) { st.v[gid + ':' + i + '|' + f] = v; }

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

  var TRI_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="currentColor"><path d="M6 3.500v17l14-8.500z"/></svg>';
  var LINK_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>';

  function cell(g, i) {
    var gid = g.id, key = gid + ':' + i;
    var n = get(gid, i, 'n'), u = get(gid, i, 'u'), c = get(gid, i, 'c'), p = get(gid, i, 'p');
    var linked = !!(u && c), wip = !linked && !!p;
    var name = linked
      ? '<span class="nm logo">' + logoHTML(n || 'Name', u, c, true) + '</span>'
      : '<span class="ed nm" style="' + (wip ? 'color:' + esc(p) : '') + '" data-k="' + key + '" data-f="n" contenteditable="true">' + esc(n) + '</span>';
    return '<div class="col" data-g="' + gid + '" data-i="' + i + '">' +
      '<div class="r1">' + name +
      '<div class="btns">' +
      '<button type="button" class="lk' + (linked ? ' on' : '') + '" style="' + (linked ? 'background:' + esc(c) : '') + '" data-link="' + key + '" data-mode="link" aria-label="Link (launched)">' + LINK_SVG + '</button>' +
      '<button type="button" class="lk tri' + (wip ? ' on' : '') + '" style="' + (wip ? 'background:' + esc(p) : '') + '" data-link="' + key + '" data-mode="wip" aria-label="In progress">' + TRI_SVG + '</button>' +
      '</div></div>' +
      '<div class="r2"><span class="ed" data-k="' + key + '" data-f="s" contenteditable="true">' + esc(get(gid, i, 's')) + '</span></div>' +
      '<div class="r3"><span class="ed" data-k="' + key + '" data-f="m" contenteditable="true">' + esc(get(gid, i, 'm')) + '</span></div></div>';
  }

  function group(g, n) {
    var lk = g.id + ':label';
    var label = st.v[lk + '|n'] !== undefined ? st.v[lk + '|n'] : g.name;
    var lab = '<span class="ed" data-k="' + lk + '" data-f="n" contenteditable="true">' + esc(label) + '</span>';
    var gc = st.v[lk + '|color'] || g.color;
    var dot = '<input type="color" class="gdot" value="' + esc(/^#[0-9a-f]{6}$/i.test(gc) ? gc : '#e9e9e9') + '" data-gc="' + g.id + '" style="background:' + esc(gc) + '" aria-label="Section color" />';
    var h = '<div class="grp" style="--c:' + gc + ';--n:' + n + '"><div class="label">' + lab + dot + '</div><div class="cols">';
    for (var i = 0; i < n; i++) h += cell(g, i);
    return h + '</div></div>';
  }

  function renderLinks() {
    var list = [];
    [['left', st.cfg.lc], ['right', st.cfg.rc]].forEach(function (s) {
      groupsFor(s[0]).forEach(function (g) {
        for (var i = 0; i < s[1]; i++) {
          var n = get(g.id, i, 'n'), u = get(g.id, i, 'u'), c = get(g.id, i, 'c');
          if (n && u && c) list.push({ n: n, u: u, c: c, m: get(g.id, i, 'm') });
        }
      });
    });
    document.getElementById('links').style.setProperty('--n', Math.max(list.length, 1));
    document.getElementById('links').innerHTML = list.map(function (r) {
      return '<a class="row" href="' + esc(r.u) + '" target="_blank" rel="noopener">' +
        logoHTML(r.n, r.u, r.c, true) + '<span class="ar" aria-hidden="true">\u2197</span></a>';
    }).join('');
  }

  function render() {
    var rows = st.cfg.rows, h = '';
    [['left', st.cfg.lc], ['right', st.cfg.rc]].forEach(function (s) {
      h += '<div class="side" style="grid-template-rows:repeat(' + rows + ',minmax(0,1fr))">';
      groupsFor(s[0]).forEach(function (g) { h += group(g, s[1]); });
      h += '</div>';
    });
    var b = document.getElementById('board');
    b.className = 'board editing';
    b.style.gridTemplateColumns = 'minmax(0,' + (st.cfg.lc + 1) + 'fr) minmax(0,' + (st.cfg.rc + 1) + 'fr)';
    document.body.classList.toggle('tableview', edit);
    var p0 = edit && page === 1, p1 = edit && page === 2, p2 = edit && page === 3;
    document.body.classList.toggle('treepage', p0);
    document.getElementById('treepg').hidden = !p0;
    document.getElementById('stage').hidden = !p1;
    document.getElementById('page2').hidden = !p2;
    document.getElementById('links').hidden = edit;
    ['adders', 'ctlL', 'ctlR'].forEach(function (id) { document.getElementById(id).hidden = !p1; });
    ['pager', 'undoBar'].forEach(function (id) { document.getElementById(id).hidden = !edit; });
    document.getElementById('pgLabel').textContent = page + ' / ' + PAGES;
    syncUndoBtns();
    if (p2 && window.DIAGRAM) { DIAGRAM.render(); DIAGRAM.fit(); }
    if (p0 && window.TREE) TREE.render();
    if (edit) { b.innerHTML = h; fitNames(); } else { b.innerHTML = ''; renderLinks(); }
  }

  // Keep every service name on a single line by shrinking its font when needed.
  function fitOne(box, el) {
    el.style.fontSize = '';
    var fs = parseFloat(getComputedStyle(el).fontSize);
    while (box.scrollWidth > box.clientWidth + 0.5 && fs > 7) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
  }
  function fitNames() {
    document.querySelectorAll('#board .r1 .nm').forEach(function (nm) {
      var inner = nm.querySelector('.wl');
      fitOne(nm, inner || nm);
    });
    document.querySelectorAll('#board .r2 .ed').forEach(function (s) { fitOne(s.parentNode, s); });
  }
  window.addEventListener('resize', function () { if (edit) fitNames(); });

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
    st.v[t.dataset.k + '|' + t.dataset.f] = t.innerText.replace(/\n$/, '');
    persist();
    if (t.classList.contains('nm')) fitOne(t, t);
  });

  // ---- add / remove rows and columns
  function bump(key, d, min, max) {
    var v = st.cfg[key] + d;
    if (v < min || v > max) return;
    st.cfg[key] = v; persist(); render();
  }
  document.getElementById('addL').addEventListener('click', function () { bump('lc', 1, 1, 8); });
  document.getElementById('subL').addEventListener('click', function () { bump('lc', -1, 1, 8); });
  document.getElementById('addR').addEventListener('click', function () { bump('rc', 1, 1, 8); });
  document.getElementById('subR').addEventListener('click', function () { bump('rc', -1, 1, 8); });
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
    var b = e.target.closest('[data-link]');
    if (!b) return;
    dKey = b.dataset.link; dMode = b.dataset.mode;
    var k = parseKey(dKey);
    dUrl.value = get(k[0], k[1], 'u');
    dColor.value = (dMode === 'link' ? get(k[0], k[1], 'c') : get(k[0], k[1], 'p')) || '#6699cc';
    document.getElementById('dUrlWrap').hidden = dMode !== 'link';
    document.getElementById('dTitle').textContent = dMode === 'link' ? 'Launched \u2014 link + logo color' : 'In progress \u2014 text color';
    preview();
    dlg.showModal();
  });
  dColor.addEventListener('input', preview);
  document.getElementById('swatches').addEventListener('click', function (e) {
    var s = e.target.closest('[data-c]'); if (!s) return;
    dColor.value = s.dataset.c; preview();
  });
  document.getElementById('dSave').addEventListener('click', function () {
    var k = parseKey(dKey), u = dUrl.value.trim();
    if (dMode === 'wip') {
      set(k[0], k[1], 'p', dColor.value); set(k[0], k[1], 'u', ''); set(k[0], k[1], 'c', '');
      persist(); dlg.close(); render(); return;
    }
    if (!u) { dlg.close(); return; }
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    set(k[0], k[1], 'u', u); set(k[0], k[1], 'c', dColor.value); set(k[0], k[1], 'p', '');
    persist(); dlg.close(); render();
  });
  document.getElementById('dRemove').addEventListener('click', function () {
    var k = parseKey(dKey); set(k[0], k[1], 'u', ''); set(k[0], k[1], 'c', ''); set(k[0], k[1], 'p', '');
    persist(); dlg.close(); render();
  });
  document.getElementById('dCancel').addEventListener('click', function () { dlg.close(); });

  // ---- long-press to move (swap) a service block
  var LP_MS = 450, press = null, drag = null;

  function swap(a, b) {
    FIELDS.forEach(function (f) {
      var va = get(a[0], a[1], f), vb = get(b[0], b[1], f);
      set(a[0], a[1], f, vb); set(b[0], b[1], f, va);
    });
    persist(); render();
  }

  function startDrag(col, x, y) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var r = col.getBoundingClientRect();
    var ghost = col.cloneNode(true);
    ghost.classList.add('ghost');
    ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
    ghost.style.setProperty('--c', getComputedStyle(col.closest('.grp')).getPropertyValue('--c'));
    document.body.appendChild(ghost);
    col.classList.add('lifted');
    document.body.classList.add('dragging');
    drag = { col: col, ghost: ghost, dx: x - r.left, dy: y - r.top, over: null, from: [col.dataset.g, +col.dataset.i] };
    moveGhost(x, y);
  }
  function moveGhost(x, y) {
    drag.ghost.style.left = (x - drag.dx) + 'px';
    drag.ghost.style.top = (y - drag.dy) + 'px';
    var el = document.elementFromPoint(x, y);
    var over = el && el.closest ? el.closest('.col[data-g]') : null;
    if (over === drag.col) over = null;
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
    if (commit && d.over) swap(d.from, [d.over.dataset.g, +d.over.dataset.i]);
  }

  document.getElementById('board').addEventListener('pointerdown', function (e) {
    if (!edit || e.button > 0 || e.target.closest('[data-link]')) return;
    var col = e.target.closest('.col[data-g]');
    if (!col) return;
    press = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, col: col };
    press.t = setTimeout(function () { if (press) { startDrag(col, press.x, press.y); press = null; } }, LP_MS);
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

  // ---- pager, undo/redo buttons and shortcuts
  document.getElementById('prevPg').addEventListener('click', function () { page = page === 1 ? PAGES : page - 1; render(); });
  document.getElementById('nextPg').addEventListener('click', function () { page = page === PAGES ? 1 : page + 1; render(); });
  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);
  window.addEventListener('keydown', function (e) {
    if (!edit || !(e.ctrlKey || e.metaKey)) return;
    var k = e.key.toLowerCase();
    var ae = document.activeElement;
    if (ae && ae.isContentEditable && ae.closest && ae.closest('.dt, .tn')) return; // native undo while typing in a shape
    if (k === 'z' && !e.shiftKey && !e.altKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && (e.shiftKey || e.altKey)) || k === 'y') { e.preventDefault(); redo(); }
  });
  window.addEventListener('resize', function () { if (edit && page === 3 && window.DIAGRAM) DIAGRAM.fit(); });

  // ---- unlock
  async function sha(s) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  async function askEdit() {
    var p = prompt('Password');
    if (!p) return;
    if ((await sha(p)) === PASS_HASH) { edit = true; render(); } else { alert('Wrong password'); }
  }
  window.WAE_EDIT = askEdit; // 가입자 목록 창의 "편집 모드" 버튼이 쓴다
  // 왼쪽 위 점: 편집 중이면 편집 종료. 관리자로 로그인돼 있으면 가입자 목록(members.js), 아니면 편집 비밀번호.
  document.getElementById('unlock').addEventListener('click', async function () {
    if (edit) { edit = false; page = 1; render(); return; }
    if (window.WAE_MEMBERS && (await window.WAE_MEMBERS.open())) return;
    askEdit();
  });

  render();
})();
