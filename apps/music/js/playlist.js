'use strict';
/* Playlist: pattern list on the left, tracks × bars grid with pattern clips. */

const PL = { sw: 6, th: 56, snap: 4 };

function renderPatterns() {
  const el = $('#pats');
  el.innerHTML = P.patterns.map((pt) => `<button class="p${pt.id === S.pat ? ' sel' : ''}" data-pat="${pt.id}" style="background:${pt.color}" title="Double-click to rename">${esc(pt.name)}</button>`).join('')
    + '<button class="add" id="bAddPat" title="New pattern" aria-label="New pattern">+</button>';
}

/* Mini preview of a pattern: blocks in each channel's color, one band per channel that has notes. */
function patShapes(pt) {
  const used = P.channels.filter((c) => (pt.notes[c.id] || []).length);
  const rows = Math.max(1, used.length), out = [];
  used.forEach((c, i) => {
    const ns = pt.notes[c.id]; const lo = Math.min(...ns.map((n) => n.key)), hi = Math.max(...ns.map((n) => n.key));
    for (const n of ns) {
      if (c.tonal && hi > lo) { const y = i + 0.15 + (1 - (n.key - lo) / (hi - lo)) * 0.55; out.push([n.t, y / rows, n.len, 0.25 / rows, c.color]); }
      else out.push([n.t, (i + 0.2) / rows, Math.max(0.6, n.len - 0.3), 0.6 / rows, c.color]);
    }
  });
  return out;
}
function clipSvg(c, pt, shapes) {
  const L = patLen(pt); let r = '';
  for (let o = 0; o < c.len; o += L) for (const [t, y, w, h, col] of shapes) { if (o + t >= c.len) continue; r += `<rect x="${o + t}" y="${y.toFixed(3)}" width="${Math.min(w, c.len - o - t)}" height="${h.toFixed(3)}" fill="${col}"/>`; }
  return `<svg viewBox="0 0 ${c.len} 1" preserveAspectRatio="none">${r}</svg>`;
}

function renderPlaylist() {
  renderPatterns();
  const g = $('#plGrid'), ruler = $('#plRuler');
  const bars = Math.max(32, Math.ceil(songEnd() / 16) + 8), W = bars * 16 * PL.sw;
  g.style.setProperty('--sw', PL.sw + 'px'); g.style.setProperty('--th', PL.th + 'px');
  g.style.width = W + 'px'; ruler.style.width = W + 'px';
  ruler.innerHTML = Array.from({ length: bars }, (_, i) => `<span style="left:${i * 16 * PL.sw}px">${i + 1}</span>`).join('');
  const shapes = new Map(P.patterns.map((pt) => [pt.id, patShapes(pt)]));
  let h = P.tracks.map((t) => `<div class="lane" data-track="${t.id}"></div>`).join('');
  for (const c of P.clips) {
    const pt = patById(c.pattern), ti = P.tracks.findIndex((t) => t.id === c.track); if (!pt || ti < 0) continue;
    h += `<div class="clip${c.id === S.clip ? ' sel' : ''}" data-clip="${c.id}" style="left:${c.start * PL.sw}px;top:${ti * PL.th + 1}px;width:${c.len * PL.sw}px;height:${PL.th - 2}px" title="${esc(pt.name)} — double-click to edit, right-click to delete"><span class="cn" style="background:${pt.color}">${esc(pt.name)}</span>${clipSvg(c, pt, shapes.get(pt.id))}<i class="rs"></i></div>`;
  }
  h += '<div class="ph" id="plPh" hidden></div>';
  g.innerHTML = h;
  drawPlayhead();
}

function plPoint(e) {
  const r = $('#plGrid').getBoundingClientRect();
  return { step: Math.max(0, Math.floor((e.clientX - r.left) / PL.sw)), ti: clamp(Math.floor((e.clientY - r.top) / PL.th), 0, P.tracks.length - 1) };
}
const snapDown = (s) => Math.floor(s / PL.snap) * PL.snap;

function initPlaylist() {
  $('#pats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pat]');
    if (b) { if (dbl('pat' + b.dataset.pat)) { openItem('pattern', b.dataset.pat); return; } S.pat = b.dataset.pat; S.sel.clear(); renderPatterns(); renderPiano(); return; }
    if (e.target.closest('#bAddPat')) edit(() => {
      const n = P.patterns.length + 1, pt = { id: uid(), name: `Pattern ${n}`, color: PALETTE[(n + 2) % PALETTE.length], notes: {} };
      P.patterns.push(pt); S.pat = pt.id;
    });
  });

  const g = $('#plGrid');
  g.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.target.closest('[data-clip]');
    let c;
    if (el) {
      c = P.clips.find((x) => x.id === el.dataset.clip); if (!c) return;
      if (dbl('clip' + c.id)) { S.pat = c.pattern; UI.pr = true; setMode('pattern'); saveUI(); applyLayout(); renderAll(); return; }
      S.clip = c.id; S.sel.clear(); S.pat = c.pattern;
      if (e.target.classList.contains('rs')) {
        const len0 = c.len; beginEdit();
        drag(e, (dx) => { c.len = Math.max(PL.snap, Math.round((len0 + dx / PL.sw) / PL.snap) * PL.snap); renderPlaylist(); }, () => { endEdit(); renderPlaylist(); renderPiano(); });
        renderPlaylist(); renderPiano(); return;
      }
    } else {
      const pt = curPat(); if (!pt) return;
      const { step, ti } = plPoint(e);
      beginEdit();
      c = { id: uid(), track: P.tracks[ti].id, pattern: pt.id, start: snapDown(step), len: patLen(pt) };
      P.clips.push(c); S.clip = c.id; S.sel.clear();
    }
    const s0 = c.start, t0 = P.tracks.findIndex((t) => t.id === c.track);
    if (el) beginEdit();
    renderPlaylist(); renderPiano();
    drag(e, (dx, dy) => {
      c.start = Math.max(0, s0 + Math.round(dx / PL.sw / PL.snap) * PL.snap);
      c.track = P.tracks[clamp(t0 + Math.round(dy / PL.th), 0, P.tracks.length - 1)].id;
      renderPlaylist();
    }, () => { endEdit(); renderPlaylist(); });
  });
  g.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const el = e.target.closest('[data-clip]'); if (!el) return;
    edit(() => { P.clips = P.clips.filter((x) => x.id !== el.dataset.clip); });
  });
  $('#plScroll').addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault();
    const box = $('#plScroll'), r = box.getBoundingClientRect(), step = (e.clientX - r.left + box.scrollLeft) / PL.sw;
    const sw = +clamp(PL.sw * ((e.deltaY || e.deltaX) < 0 ? 1.15 : 1 / 1.15), 2, 24).toFixed(2); if (sw === PL.sw) return;
    PL.sw = sw; UI.zpl = sw; saveUI(); renderPlaylist(); box.scrollLeft = step * sw - (e.clientX - r.left);
  }, { passive: false });
  $('#plRuler').addEventListener('pointerdown', (e) => {
    const r = $('#plRuler').getBoundingClientRect();
    PB.cursor = Math.max(0, Math.floor((e.clientX - r.left) / PL.sw / 16) * 16);
    if (PB.on) { stop(); setMode('song'); play(); } else drawPlayhead();
  });
}

function drawPlaylistHead() {
  const ph = $('#plPh'); if (!ph) return;
  const pos = PB.on && PB.pm === 'song' ? playPos() : (!PB.on && PB.cursor ? PB.cursor : null);
  if (pos == null) { ph.hidden = true; return; }
  ph.hidden = false; ph.style.left = pos * PL.sw + 'px'; ph.style.opacity = PB.on ? 1 : 0.45;
}
