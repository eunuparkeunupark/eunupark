(function () {
  var W = 1400, H = 790, NS = 'http://www.w3.org/2000/svg';
  var cv = document.getElementById('dcanvas'), wrap = document.getElementById('dwrap');
  var scale = 1, sel = null, drag = null, editing = null;

  function dg() { return APP.st().dg; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function selObj() {
    if (!sel) return null;
    return sel.t === 's' ? byId(dg().shapes, sel.id) : byId(dg().arrows, sel.id);
  }
  function nid(p) { var d = dg(); d.n = (d.n || 1000) + 1; return p + d.n; }
  function el(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function pageVisible() { return !document.getElementById('page2').hidden; }

  function fit() {
    var aw = wrap.clientWidth, ah = wrap.clientHeight;
    if (!aw || !ah) return;
    scale = Math.min(aw / W, ah / H);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.style.transform = 'scale(' + scale + ')';
    cv.style.left = Math.max(0, (aw - W * scale) / 2) + 'px';
    cv.style.top = Math.max(0, (ah - H * scale) / 2) + 'px';
  }

  function arrowGeom(a) {
    var pts = a.pts.map(function (p) { return [p[0], p[1]]; });
    var head = null;
    if (a.head && pts.length > 1) {
      var n = pts.length, tip = pts[n - 1], prev = pts[n - 2];
      var dx = tip[0] - prev[0], dy = tip[1] - prev[1], len = Math.hypot(dx, dy) || 1;
      var ux = dx / len, uy = dy / len, hl = 8 + 3 * a.w, hw = hl * 0.5;
      var bx = tip[0] - ux * hl, by = tip[1] - uy * hl;
      head = [tip, [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]];
      if (len > hl * 0.8) pts[n - 1] = [tip[0] - ux * hl * 0.8, tip[1] - uy * hl * 0.8];
    }
    return { d: 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L'), head: head };
  }

  function render() {
    var d = dg();
    if (sel && !selObj()) sel = null;
    cv.innerHTML = '';
    d.shapes.forEach(function (s) {
      var e = document.createElement('div');
      e.className = 'dshape' + (s.k === 'group' ? ' grp2' : '') + (sel && sel.t === 's' && sel.id === s.id ? ' sel' : '');
      e.dataset.s = s.id;
      var st = e.style;
      st.left = s.x + 'px'; st.top = s.y + 'px'; st.width = s.w + 'px'; st.height = s.h + 'px';
      st.background = s.fill; st.border = (s.bw || 0) + 'px ' + (s.dash ? 'dashed' : 'solid') + ' ' + s.stroke;
      st.borderRadius = s.r + 'px'; st.color = s.tc; st.fontSize = s.fs + 'px'; st.fontWeight = s.b ? 700 : 400;
      st.alignItems = s.v === 'top' ? 'flex-start' : 'center';
      var t = document.createElement('div'); t.className = 'dt'; t.textContent = s.t;
      if (s.v === 'top') t.style.paddingTop = '12px';
      e.appendChild(t);
      if (sel && sel.t === 's' && sel.id === s.id) {
        ['nw', 'ne', 'sw', 'se'].forEach(function (c) { var h = document.createElement('i'); h.className = 'rh ' + c; h.dataset.h = c; e.appendChild(h); });
      }
      cv.appendChild(e);
    });
    var svg = el('svg', { class: 'dsvg', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H });
    d.arrows.forEach(function (a) {
      var g = arrowGeom(a), isSel = sel && sel.t === 'a' && sel.id === a.id;
      var path = el('path', { d: g.d, fill: 'none', stroke: a.c, 'stroke-width': a.w, 'stroke-linejoin': 'round', 'stroke-linecap': 'butt' });
      if (a.dash) path.setAttribute('stroke-dasharray', (a.w * 4) + ' ' + (a.w * 3));
      svg.appendChild(path);
      if (g.head) svg.appendChild(el('polygon', { points: g.head.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), fill: a.c }));
      var hit = el('path', { d: g.d, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(a.w + 10, 14), class: 'hit' });
      hit.dataset.a = a.id; svg.appendChild(hit);
      if (isSel) {
        a.pts.forEach(function (p, i) {
          var c = el('circle', { cx: p[0], cy: p[1], r: 6, fill: '#fff', stroke: '#3b82f6', 'stroke-width': 2, class: 'vtx' });
          c.dataset.v = i; svg.appendChild(c);
        });
      }
    });
    cv.appendChild(svg);
    syncTools();
  }

  // ---- toolbar state
  var T = {};
  ['tFill', 'tStroke', 'tText', 'tSize', 'tW', 'tRad', 'tBold', 'tDash', 'tHead'].forEach(function (id) { T[id] = document.getElementById(id); });
  function syncTools() {
    var o = selObj();
    var shape = o && sel.t === 's', arrow = o && sel.t === 'a';
    document.getElementById('dtools').classList.toggle('has-shape', !!shape);
    document.getElementById('dtools').classList.toggle('has-arrow', !!arrow);
    if (shape) {
      T.tFill.value = o.fill; T.tStroke.value = o.stroke; T.tText.value = o.tc; T.tSize.value = o.fs; T.tW.value = o.bw; T.tRad.value = o.r;
      T.tBold.classList.toggle('on', !!o.b); T.tDash.classList.toggle('on', !!o.dash);
    } else if (arrow) {
      T.tStroke.value = o.c; T.tW.value = o.w;
      T.tDash.classList.toggle('on', !!o.dash); T.tHead.classList.toggle('on', !!o.head);
    }
  }
  function apply(fn) {
    var o = selObj(); if (!o) return;
    fn(o, sel.t); render(); APP.soft();
  }
  T.tFill.addEventListener('input', function () { apply(function (o, t) { if (t === 's') o.fill = T.tFill.value; }); });
  T.tStroke.addEventListener('input', function () { apply(function (o, t) { if (t === 's') o.stroke = T.tStroke.value; else o.c = T.tStroke.value; }); });
  T.tText.addEventListener('input', function () { apply(function (o, t) { if (t === 's') o.tc = T.tText.value; }); });
  T.tSize.addEventListener('input', function () { apply(function (o, t) { if (t === 's') o.fs = Math.max(6, +T.tSize.value || 16); }); });
  T.tW.addEventListener('input', function () { apply(function (o, t) { var v = Math.max(0, +T.tW.value || 0); if (t === 's') o.bw = v; else o.w = Math.max(0.5, v); }); });
  T.tRad.addEventListener('input', function () { apply(function (o, t) { if (t === 's') o.r = Math.max(0, +T.tRad.value || 0); }); });
  T.tBold.addEventListener('click', function () { apply(function (o, t) { if (t === 's') o.b = o.b ? 0 : 1; }); });
  T.tDash.addEventListener('click', function () { apply(function (o) { o.dash = o.dash ? 0 : 1; }); });
  T.tHead.addEventListener('click', function () { apply(function (o, t) { if (t === 'a') o.head = o.head ? 0 : 1; }); });

  function addShape(k) {
    var d = dg(), s = { id: nid('s'), k: k, x: 560, y: 330, w: 140, h: 64, t: 'Text', fill: '#ffffff', stroke: '#555555', bw: 1.5, r: 8, tc: '#111111', fs: 16, b: 1 };
    if (k === 'group') { s.w = 320; s.h = 220; s.x = 500; s.y = 250; s.r = 28; s.fill = '#e8eef7'; s.t = 'Section'; s.fs = 24; s.v = 'top'; d.shapes.unshift(s); }
    else d.shapes.push(s);
    sel = { t: 's', id: s.id }; render(); APP.commit();
  }
  function addArrow(head) {
    var a = { id: nid('a'), pts: [[520, 300], [680, 300]], c: '#555555', w: 2, head: head, dash: 0 };
    dg().arrows.push(a); sel = { t: 'a', id: a.id }; render(); APP.commit();
  }
  document.getElementById('dtools').addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]'); if (!b) return;
    var k = b.dataset.add;
    if (k === 'arrow') addArrow(1); else if (k === 'line') addArrow(0); else addShape(k);
  });
  function del() {
    var o = selObj(); if (!o) return;
    var d = dg(), list = sel.t === 's' ? d.shapes : d.arrows;
    list.splice(list.indexOf(o), 1); sel = null; render(); APP.commit();
  }
  function dup() {
    var o = selObj(); if (!o) return;
    var c = JSON.parse(JSON.stringify(o)), d = dg();
    if (sel.t === 's') { c.id = nid('s'); c.x += 20; c.y += 20; d.shapes.push(c); }
    else { c.id = nid('a'); c.pts = c.pts.map(function (p) { return [p[0] + 20, p[1] + 20]; }); d.arrows.push(c); }
    sel = { t: sel.t, id: c.id }; render(); APP.commit();
  }
  document.getElementById('tDel').addEventListener('click', del);
  document.getElementById('tDup').addEventListener('click', dup);
  document.getElementById('tFront').addEventListener('click', function () {
    var o = selObj(); if (!o || sel.t !== 's') return;
    var l = dg().shapes; l.splice(l.indexOf(o), 1); l.push(o); render(); APP.commit();
  });
  document.getElementById('tBack').addEventListener('click', function () {
    var o = selObj(); if (!o || sel.t !== 's') return;
    var l = dg().shapes; l.splice(l.indexOf(o), 1); l.unshift(o); render(); APP.commit();
  });

  // ---- pointer interaction
  function logical(e) {
    var r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
  }
  function stopEdit() { if (editing && document.activeElement && document.activeElement.blur) document.activeElement.blur(); }

  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    var t = e.target;
    if (editing && t.closest && t.closest('.dt') && t.closest('.dshape').dataset.s === editing) return;
    stopEdit();
    var p = logical(e), vtx = t.closest('[data-v]'), rh = t.closest('[data-h]'), ar = t.closest('[data-a]'), sh = t.closest('.dshape');
    if (vtx && sel && sel.t === 'a') {
      drag = { mode: 'vtx', i: +vtx.dataset.v, p: p };
    } else if (rh && sel && sel.t === 's') {
      var s = selObj(); drag = { mode: 'resize', c: rh.dataset.h, p: p, o: { x: s.x, y: s.y, w: s.w, h: s.h } };
    } else if (ar) {
      sel = { t: 'a', id: ar.dataset.a }; var a = selObj();
      drag = { mode: 'arrow', p: p, o: JSON.parse(JSON.stringify(a.pts)) }; render();
    } else if (sh) {
      sel = { t: 's', id: sh.dataset.s }; var s2 = selObj();
      drag = { mode: 'move', p: p, o: { x: s2.x, y: s2.y } }; render();
    } else { sel = null; render(); return; }
    e.preventDefault();
  });

  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var o = selObj(); if (!o) return;
    var p = logical(e), dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
    if (!drag.moved && Math.hypot(dx, dy) < 2) return;
    drag.moved = true;
    if (drag.mode === 'move') { o.x = Math.round(drag.o.x + dx); o.y = Math.round(drag.o.y + dy); }
    else if (drag.mode === 'arrow') { o.pts = drag.o.map(function (q) { return [Math.round(q[0] + dx), Math.round(q[1] + dy)]; }); }
    else if (drag.mode === 'vtx') { o.pts[drag.i] = [Math.round(p[0]), Math.round(p[1])]; }
    else if (drag.mode === 'resize') {
      var b = drag.o, x = b.x, y = b.y, w = b.w, h = b.h, c = drag.c;
      if (c.indexOf('e') >= 0) w = Math.max(20, b.w + dx);
      if (c.indexOf('s') >= 0) h = Math.max(20, b.h + dy);
      if (c.indexOf('w') >= 0) { w = Math.max(20, b.w - dx); x = b.x + b.w - w; }
      if (c.indexOf('n') >= 0) { h = Math.max(20, b.h - dy); y = b.y + b.h - h; }
      o.x = Math.round(x); o.y = Math.round(y); o.w = Math.round(w); o.h = Math.round(h);
    }
    render();
  });
  window.addEventListener('pointerup', function () {
    if (!drag) return;
    var moved = drag.moved; drag = null;
    if (moved) APP.commit();
  });

  cv.addEventListener('dblclick', function (e) {
    var t = e.target, vtx = t.closest('[data-v]'), ar = t.closest('[data-a]'), sh = t.closest('.dshape');
    if (vtx && sel && sel.t === 'a') {
      var a = selObj();
      if (a.pts.length > 2) { a.pts.splice(+vtx.dataset.v, 1); render(); APP.commit(); }
      return;
    }
    if (ar) {
      sel = { t: 'a', id: ar.dataset.a }; var a2 = selObj(), p = logical(e), best = 0, bd = 1e9;
      for (var i = 0; i < a2.pts.length - 1; i++) {
        var A = a2.pts[i], B = a2.pts[i + 1], vx = B[0] - A[0], vy = B[1] - A[1];
        var tt = Math.max(0, Math.min(1, ((p[0] - A[0]) * vx + (p[1] - A[1]) * vy) / (vx * vx + vy * vy || 1)));
        var dd = Math.hypot(p[0] - (A[0] + vx * tt), p[1] - (A[1] + vy * tt));
        if (dd < bd) { bd = dd; best = i; }
      }
      a2.pts.splice(best + 1, 0, [Math.round(p[0]), Math.round(p[1])]);
      render(); APP.commit(); return;
    }
    if (sh) {
      var s = byId(dg().shapes, sh.dataset.s); if (!s) return;
      sel = { t: 's', id: s.id }; render();
      var node = cv.querySelector('.dshape[data-s="' + s.id + '"] .dt');
      editing = s.id; node.contentEditable = 'true'; node.focus();
      var r = document.createRange(); r.selectNodeContents(node);
      var sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
      node.addEventListener('blur', function () {
        var v = node.innerText.replace(/\n$/, '');
        var changed = s.t !== v; s.t = v; editing = null;
        render(); if (changed) APP.commit();
      }, { once: true });
      node.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') node.blur(); });
    }
  });

  window.addEventListener('keydown', function (e) {
    if (!pageVisible() || editing) return;
    var ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey) { if (e.key.toLowerCase() === 'd') { e.preventDefault(); dup(); } return; }
    var o = selObj(); if (!o) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); return; }
    var step = e.shiftKey ? 10 : 1, mx = 0, my = 0;
    if (e.key === 'ArrowLeft') mx = -step; else if (e.key === 'ArrowRight') mx = step;
    else if (e.key === 'ArrowUp') my = -step; else if (e.key === 'ArrowDown') my = step; else return;
    e.preventDefault();
    if (sel.t === 's') { o.x += mx; o.y += my; } else o.pts = o.pts.map(function (q) { return [q[0] + mx, q[1] + my]; });
    render(); APP.soft();
  });

  window.DIAGRAM = { render: render, fit: fit };
})();
