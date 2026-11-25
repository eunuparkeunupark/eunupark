// Page 1 of the editor: org tree. Click a box to open its memo (editable), double-click to zoom in.
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var wrap = document.getElementById('twrap'), cv = document.getElementById('tcanvas');
  var tools = document.getElementById('ttools'), back = document.getElementById('tback');
  var DEF_W = [440, 0, 200, 100, 100, 54], ROW_H = [100, 130, 115, 110, 56, 60], ROW_GAP = [80, 60, 100, 100, 100, 100];
  var sel = null, zoomId = null, linking = false, W = 1000, H = 800, fullT = null;

  function T() {
    var s = APP.st();
    if (!s.tree) s.tree = JSON.parse(JSON.stringify(TREE_DEFAULT));
    return s.tree;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // children shown in the tree: the node's own, plus (for a node flagged tb) the service table's sections
  var VK = {};
  function kids(n) { return VK[n.id] ? (n.k || []).concat(VK[n.id]) : (n.k || []); }
  function walk(n, d, p, f) { f(n, d, p); kids(n).forEach(function (c) { walk(c, d + 1, n, f); }); }
  function buildVirtual() {
    VK = {};
    var tb = null;
    (function w(n) { if (n.tb) tb = tb || []; if (n.tb) tb.push(n); (n.k || []).forEach(w); })(T().root);
    if (!tb || !APP.table) return;
    var tab = APP.table();
    tb.forEach(function (n) {
      VK[n.id] = tab.map(function (g) {
        return { id: 'x:' + g.gid, t: g.name || '', c: g.color, v: 'sec', gid: g.gid, stack: 1, w: 86,
          vk: g.items.map(function (it) { return { id: 'x:' + g.gid + ':' + it.i, t: it.n, m: it.m || '', v: 'svc', gid: g.gid, i: it.i, lc: it.u && it.c ? it.c : '' }; }) };
      });
      VK[n.id].forEach(function (sec) { VK[sec.id] = sec.vk; });
    });
  }
  function find(id) { var r = null; walk(T().root, 0, null, function (n, d, p) { if (n.id === id) r = { n: n, d: d, p: p }; }); return r; }
  function rowH(d) { return ROW_H[Math.min(d, ROW_H.length - 1)]; }
  function rowY(d) { var y = 0; for (var i = 0; i < d; i++) y += rowH(i) + ROW_GAP[Math.min(i, ROW_GAP.length - 1)]; return y; }
  function hasLink(a, b) { return T().links.some(function (l) { return (l.a === a && l.b === b) || (l.a === b && l.b === a); }); }
  function edge(n, last) { var out = []; while (n) { out.push(n.id); n = n.k && n.k.length ? n.k[last ? n.k.length - 1 : 0] : null; } return out; }

  // ---- layout: every subtree gets its own column range; parents are centred over their children
  var pos = {};
  function shift(n, dx) { walk(n, 0, null, function (c) { pos[c.id].x += dx; }); }
  function place(n, d, left) {
    var own = n.w || DEF_W[Math.min(d, DEF_W.length - 1)], ks = kids(n), cx = left;
    if (n.stack) {
      ks.forEach(function (c, j) { pos[c.id] = { x: left, y: rowY(d + 1) + j * 30, w: own, h: 26, d: d + 1, chip: 1 }; });
      pos[n.id] = { x: left, y: rowY(d), w: own, h: rowH(d), d: d };
      return own;
    }
    ks.forEach(function (c, i) {
      if (i) {
        var gap = d + 1 === 1 ? 14 : 3, ra = edge(ks[i - 1], true), lb = edge(c, false);
        for (var j = 0; j < Math.min(ra.length, lb.length); j++) if (hasLink(ra[j], lb[j])) { gap += 30; break; }
        cx += gap;
      }
      cx += place(c, d + 1, cx);
    });
    var kw = cx - left, sw;
    if (d === 1) { own = Math.max(kw, own || 120); sw = own; }
    else if (own > kw) { ks.forEach(function (c) { shift(c, (own - kw) / 2); }); sw = own; }
    else sw = kw;
    pos[n.id] = { x: left + (sw - own) / 2, y: rowY(d), w: own, h: rowH(d), d: d };
    return sw;
  }

  function nodeHTML(n, d) {
    var p = pos[n.id], s = sel === n.id;
    var style = 'left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;' + (s ? 'min-height:' : 'height:') + p.h + 'px;';
    if (n.c) style += 'background:' + esc(n.c) + ';';
    var h = '<div class="tn d' + Math.min(d, 5) + (p.chip ? ' chip' : '') + (n.v ? ' virt' : '') + (s ? ' sel' : '') + (n.m ? ' has-m' : '') + (linking && sel && sel !== n.id ? ' pick' : '') + '" data-id="' + n.id + '" style="' + style + '">';
    var title = esc(n.t), lm = n.lc && !s && /^(Why|Wae)(.+)$/.exec(n.t);
    if (lm) title = esc(lm[1]) + '<i style="font-style:normal;color:' + esc(n.lc) + '">' + esc(lm[2]) + '</i>';
    h += '<div class="tt"' + (s ? ' contenteditable="true" data-f="t"' : '') + '>' + title + '</div>';
    if (s && n.v !== 'sec') h += '<div class="mm" contenteditable="true" data-f="m" data-ph="메모">' + esc(n.m || '') + '</div>';
    if (n.tb) h += '<button type="button" class="tbchip" title="Open the table (page 2)">표 &rarr;</button>';
    return h + '</div>';
  }

  // Shrink text that does not fit its box (word-level wrapping only).
  function fitText(el) {
    var tt = el.querySelector('.tt'); if (!tt) return;
    tt.style.fontSize = '';
    var fs = parseFloat(getComputedStyle(tt).fontSize), guard = 0;
    if (el.classList.contains('sel')) return;
    while ((tt.scrollWidth > tt.clientWidth + 1 || tt.scrollHeight > el.clientHeight - 8) && fs > 8 && guard++ < 30) {
      fs -= 0.5; tt.style.fontSize = fs + 'px';
    }
  }

  function line(svg, x1, y1, x2, y2, o) {
    var e = document.createElementNS(NS, 'path');
    e.setAttribute('d', 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2);
    e.setAttribute('class', o || 'tl'); svg.appendChild(e); return e;
  }
  function pathD(svg, d, cls, head) {
    var e = document.createElementNS(NS, 'path');
    e.setAttribute('d', d); e.setAttribute('class', cls);
    if (head) e.setAttribute('marker-end', 'url(#' + head + ')');
    svg.appendChild(e); return e;
  }

  function render() {
    if (document.getElementById('treepg').hidden) return;
    var t = T();
    if (sel && !find(sel)) sel = null;
    if (zoomId && !find(zoomId)) zoomId = null;
    buildVirtual();
    pos = {};
    W = place(t.root, 0, 0);
    pos[t.root.id].x = (W - pos[t.root.id].w) / 2;
    if (sel && pos[sel].w < 200) { pos[sel].x -= (200 - pos[sel].w) / 2; pos[sel].w = 200; }

    var h = '';
    walk(t.root, 0, null, function (n, d) { h += nodeHTML(n, d); });
    cv.innerHTML = '<svg class="tsvg"><defs>' +
      '<marker id="tmA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#444"/></marker>' +
      '<marker id="tmR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#e00"/></marker>' +
      '</defs></svg>' + h;

    // the open (selected) box grows to show its memo; push its subtree down by the same amount
    if (sel) {
      var el = cv.querySelector('.tn.sel'), p = pos[sel];
      var extra = Math.max(0, el.offsetHeight - p.h);
      if (extra) walk(find(sel).n, 0, null, function (c) { if (c.id !== sel) pos[c.id].y += extra; });
      p.h = el.offsetHeight;
      walk(find(sel).n, 0, null, function (c) {
        var e2 = cv.querySelector('.tn[data-id="' + c.id + '"]');
        if (c.id !== sel) e2.style.top = pos[c.id].y + 'px';
      });
    }
    H = 0; for (var k in pos) H = Math.max(H, pos[k].y + pos[k].h);
    W += 4; H += 6;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';

    var svg = cv.querySelector('svg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    walk(t.root, 0, null, function (n) {
      var a = pos[n.id];
      kids(n).forEach(function (c, j) { if (n.stack && j) return; var b = pos[c.id]; line(svg, a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y); });
    });
    t.links.forEach(function (l, i) {
      var a = pos[l.a], b = pos[l.b]; if (!a || !b) return;
      var e;
      var between = false;
      for (var q in pos) { var o = pos[q]; if (o !== a && o !== b && !o.chip && o.d === a.d && o.x > a.x && o.x < b.x) { between = true; break; } }
      if (a.d === b.d && !a.chip && Math.abs(a.y - b.y) < 1 && b.x > a.x + a.w - 1 && !between) {
        var y = a.y + Math.min(a.h, b.h) / 2;
        e = pathD(svg, 'M' + (a.x + a.w) + ' ' + y + ' L' + b.x + ' ' + y, 'tflow', 'tmA');
      } else {
        var sx = a.x + a.w, sy = a.y + a.h / 2, mx = sx + 60, ty = Math.min(b.y, a.y) - 48, bx = b.x + b.w / 2;
        e = pathD(svg, 'M' + sx + ' ' + sy + ' L' + mx + ' ' + sy + ' L' + mx + ' ' + ty + ' L' + bx + ' ' + ty + ' L' + bx + ' ' + b.y, 'tcross', 'tmR');
      }
      e.dataset.li = i;
    });

    cv.querySelectorAll('.tn').forEach(fitText);
    syncTools();
    view(false);
  }

  // ---- view: fit everything, or zoom onto one subtree
  function view(animate) {
    var aw = wrap.clientWidth, ah = wrap.clientHeight;
    if (!aw || !ah) return;
    var fs = Math.min(aw / W, ah / H) * 0.98, s = fs, tx = (aw - W * fs) / 2, ty = Math.max(0, (ah - H * fs) / 2);
    if (zoomId && pos[zoomId]) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      walk(find(zoomId).n, 0, null, function (c) { var p = pos[c.id]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); });
      var pad = 50;
      x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
      s = Math.max(fs, Math.min(aw / (x1 - x0), ah / (y1 - y0), 2.4));
      tx = aw / 2 - (x0 + x1) / 2 * s; ty = ah / 2 - (y0 + y1) / 2 * s;
    }
    cv.classList.toggle('anim', !!animate);
    cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
    back.hidden = !zoomId;
  }
  function zoomTo(id) { zoomId = id; view(true); }

  function syncTools() {
    var info = sel && find(sel);
    tools.classList.toggle('has-sel', !!info);
    tools.classList.toggle('not-root', !!(info && info.p && !info.n.v));
    tools.classList.toggle('virt', !!(info && info.n.v));
    document.getElementById('tLink').classList.toggle('on', linking);
    var c = document.getElementById('tColor');
    if (info) c.value = /^#[0-9a-f]{6}$/i.test(info.n.c || '') ? info.n.c : '#ffffff';
  }

  function select(id) { sel = id; linking = false; render(); }

  // ---- events
  cv.addEventListener('click', function (e) {
    if (e.target.closest('.tbchip')) { APP.go(2); return; }
    var el = e.target.closest('.tn');
    if (linking && sel && el && el.dataset.id !== sel) {
      var t = T(), a = sel, b = el.dataset.id, i = -1;
      t.links.forEach(function (l, j) { if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) i = j; });
      if (i >= 0) t.links.splice(i, 1); else t.links.push({ a: a, b: b });
      linking = false; APP.commit(); render(); return;
    }
    if (!el) { if (sel) { sel = null; linking = false; render(); } return; }
    if (el.dataset.id !== sel) select(el.dataset.id);
  });
  wrap.addEventListener('click', function (e) { if (e.target === wrap && sel) { sel = null; linking = false; render(); } });
  cv.addEventListener('dblclick', function (e) {
    var el = e.target.closest('.tn') || document.elementFromPoint(e.clientX, e.clientY);
    el = el && el.closest && el.closest('.tn');
    if (!el) { zoomId = null; view(true); return; }
    if (sel !== el.dataset.id) { sel = el.dataset.id; render(); }
    zoomTo(el.dataset.id);
  });
  back.addEventListener('click', function () { zoomId = null; view(true); });

  cv.addEventListener('input', function (e) {
    var f = e.target.dataset && e.target.dataset.f; if (!f || !sel) return;
    var info = find(sel); if (!info) return;
    info.n[f] = e.target.innerText.replace(/\n$/, '');
    if (info.n.v) APP.setCell(info.n.gid, info.n.v === 'sec' ? null : info.n.i, f === 't' ? 'n' : 'm', info.n[f]);
    e.target.closest('.tn').classList.toggle('has-m', !!info.n.m);
    APP.soft();
  });
  cv.addEventListener('focusout', function (e) {
    if (e.target.dataset && e.target.dataset.f) APP.commit();
  });
  cv.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.f === 't' && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Escape') e.target.blur();
  });
  window.addEventListener('keydown', function (e) {
    if (document.getElementById('treepg').hidden || e.key !== 'Escape') return;
    var ae = document.activeElement; if (ae && ae.isContentEditable) return;
    if (linking) { linking = false; syncTools(); render(); }
    else if (zoomId) { zoomId = null; view(true); }
    else if (sel) { sel = null; render(); }
  });

  function newNode(t) { var tr = T(); tr.n = (tr.n || 1000) + 1; return { id: 't' + tr.n, t: t || 'New', m: '' }; }
  function act(fn) { var info = sel && find(sel); if (!info || info.n.v) return; fn(info); APP.commit(); render(); }
  function focusTitle() { var e = cv.querySelector('.tn.sel .tt'); if (!e) return; e.focus(); var r = document.createRange(); r.selectNodeContents(e); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  document.getElementById('tAddC').addEventListener('click', function () {
    act(function (i) { var c = newNode(); (i.n.k = i.n.k || []).push(c); sel = c.id; });
    focusTitle();
  });
  document.getElementById('tAddS').addEventListener('click', function () {
    act(function (i) { if (!i.p) return; var c = newNode(); i.p.k.splice(i.p.k.indexOf(i.n) + 1, 0, c); sel = c.id; });
    focusTitle();
  });
  function move(dir) {
    act(function (i) {
      if (!i.p) return; var k = i.p.k, j = k.indexOf(i.n), to = j + dir;
      if (to < 0 || to >= k.length) return; k.splice(j, 1); k.splice(to, 0, i.n);
    });
  }
  document.getElementById('tLeft').addEventListener('click', function () { move(-1); });
  document.getElementById('tRight').addEventListener('click', function () { move(1); });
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
    info.n.c = e.target.value; APP.soft();
    var el = cv.querySelector('.tn.sel'); if (el) el.style.background = e.target.value;
  });
  document.getElementById('tColor').addEventListener('change', function () { APP.commit(); });
  document.getElementById('tNoColor').addEventListener('click', function () { act(function (i) { delete i.n.c; }); });
  document.getElementById('tTable').addEventListener('click', function () { act(function (i) { if (i.n.tb) delete i.n.tb; else i.n.tb = 1; }); });
  document.getElementById('tLink').addEventListener('click', function () { if (!sel || sel.indexOf('x:') === 0) return; linking = !linking; render(); });
  document.getElementById('tFit').addEventListener('click', function () { zoomId = null; view(true); });
  window.addEventListener('resize', function () { if (!document.getElementById('treepg').hidden) view(false); });

  window.TREE = { render: render };
})();
