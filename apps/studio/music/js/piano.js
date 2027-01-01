'use strict';
/* Piano roll panel: pattern list + channel list + Piano (notes of one channel) / Each (all channels at once). */

const PR = { sw: 20, kh: 14, min: 3, max: 200, lo: 24, hi: 109, eachH: 28, lastLen: { }, scrolled: false };
const keyY = (k) => (PR.hi - 1 - k) * PR.kh;

function renderChannels() {
  const el = $('#chs');
  el.innerHTML = P.channels.map((c) => {
    const plug = !!c.plugin, miss = !plug && c.sample && AU.missing.has(c.sample.key), empty = !plug && !c.sample;
    const tip = plug ? `${PLUGINS[c.plugin.id]?.name || c.plugin.id} plugin` : empty ? (c.drum ? 'Double-click to pick a sound, or drop a file here' : 'Drop a sound file here') : miss ? `${c.sample.name} isn’t in this browser — drop it here again` : c.sample.name;
    return `<button class="c${c.id === S.ch ? ' sel' : ''}${miss ? ' miss' : ''}${empty ? ' empty' : ''}${plug ? ' plug' : ''}${c.mute ? ' muted' : ''}" data-ch="${c.id}" style="--cc:${c.color}" title="${esc(tip)} · double-click to edit · right-click for more · drag to reorder"><i class="mled${c.mute ? '' : ' on'}" data-mute="${c.id}" title="${c.mute ? 'Unmute' : 'Mute'}"></i>${esc(c.name)}</button>`;
  }).join('') + (P.channels.length ? '' : `<div class="chs-empty">${stBar.phone ? 'Add a sound with +' : 'Drag sounds here'}</div>`)
    + '<button class="add" id="bAddPlug" title="Add drums or an instrument" aria-label="Add drums or an instrument" aria-haspopup="menu">+</button>';
}

function renderPiano() {
  if (!P) return;
  $$('#pr [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.tab)); $('#pr').dataset.view = UI.tab;
  renderPatterns(); renderChannels();
  const ch = curCh();
  $('#prHint').textContent = UI.tab === 'piano'
    ? (ch ? `${ch.name}: click to add · drag to move · Ctrl+drag to pick several · right-click to delete` : 'Add drums or an instrument with +')
    : 'Click steps to toggle drums · click a melody row to open it';
  $('#chs').hidden = UI.tab === 'mixer'; $('#pats').hidden = UI.tab === 'mixer'; toolState();
  if (UI.tab === 'mixer') { $('#prHint').textContent = 'Drag knobs and faders · double-click to reset'; renderMixer(); }
  else if (UI.tab === 'each') renderEach(); else renderRoll();
  phoneCtx();
}

/* Piano, Each and Mixer share one scrolled box: each opens where it was, not where another one left it. */
function enterView(v) { const box = $('#prScroll'), was = box.dataset.view; if (was === v) return null; PR.at ||= {}; if (was) PR.at[was] = [box.scrollLeft, box.scrollTop]; box.dataset.view = v; const to = was ? PR.at[v] || [0, 0] : [box.scrollLeft, box.scrollTop]; return () => { box.scrollLeft = to[0]; box.scrollTop = to[1]; }; }
function gridSteps() { return Math.max(patLen(curPat()) + 16, 64); }
function rulerHTML(W, steps) { return `<div class="ruler" style="width:${W}px">${Array.from({ length: Math.ceil(steps / 16) }, (_, i) => `<span style="left:${i * 16 * PR.sw}px">${i + 1}</span>`).join('')}</div>`; }

/* ---------- Piano ---------- */
function renderRoll() {
  const box = $('#prScroll'), steps = gridSteps(), W = steps * PR.sw;
  if (!$('.pr-grid', box) || box.dataset.view !== 'piano') {
    PR.back = enterView('piano');
    let whites = '', blacks = '', rows = '';
    const H = (PR.hi - PR.lo) * PR.kh;
    for (let k = PR.hi - 1; k >= PR.lo; k--) {
      const b = isBlack(k);
      rows += `<div class="row${b ? ' b' : ''}${scaleOn() && !inScale(k) ? ' out' : ''}"></div>`;
      if (b) { blacks += `<div class="bk" data-key="${k}" style="top:${keyY(k)}px;height:${PR.kh}px"></div>`; continue; }
      // a white key reaches halfway into the black keys next to it, so 7 white keys share an octave evenly
      const top = Math.max(0, keyY(k) - (k + 1 < PR.hi && isBlack(k + 1) ? PR.kh / 2 : 0));
      const bot = Math.min(H, keyY(k) + PR.kh + (k - 1 >= PR.lo && isBlack(k - 1) ? PR.kh / 2 : 0));
      whites += `<div class="wk${k === 60 ? ' c4' : ''}" data-key="${k}" style="top:${top}px;height:${bot - top}px">${k % 12 === 0 ? `<span>${noteName(k)}</span>` : ''}</div>`;
    }
    box.innerHTML = `<div class="pr-wrap" style="--kh:${PR.kh}px">
      <div class="keys"><div style="height:20px;position:sticky;top:0;background:#fff;z-index:4;border-bottom:1px solid #cfcfcf;cursor:default"></div><div class="kbd" style="height:${H}px">${whites}${blacks}</div><div class="vel-l">Vel</div></div>
      <div><div id="prRuler"></div><div class="pr-grid gridbg" id="prGrid" style="--sw:${PR.sw}px;--kh:${PR.kh}px">${rows}<div id="prNotes"></div><i class="grip" id="prGe" data-grip="end" title="Drag to make it longer or shorter" hidden></i><div class="marq" id="prMarq" hidden></div><div class="cutl" id="prCut" hidden></div><div class="ph" id="prPh" hidden></div></div><div class="pr-vel gridbg" id="prVel" style="--sw:${PR.sw}px" title="Velocity — drag to draw"></div></div></div>`;
    if (!PR.scrolled) { PR.scrolled = true; requestAnimationFrame(() => { box.scrollTop = Math.max(0, keyY(60) + 20 - box.clientHeight / 2); }); }
  }
  $('#prRuler').innerHTML = rulerHTML(W, steps);
  $('#prGrid').style.width = W + 'px'; $('#prVel').style.width = W + 'px'; $('#prVel').style.setProperty('--sw', PR.sw + 'px');
  renderNotes(); if (PR.back) { if (PR.scrolled && PR.at?.piano) PR.back(); PR.back = null; }
}
function renderNotes() {
  const el = $('#prNotes'); if (!el) return;
  const ch = curCh(), pt = curPat(); IDX = null;
  const vl = $('#prVel'); if (vl) vl.innerHTML = velLaneHTML(ch);
  if (!ch) { el.innerHTML = ''; return; }
  // other pitched channels' notes in this pattern, faint and not clickable, so chords line up (Alt+V hides them)
  const ghosts = UI.ghost === false ? '' : P.channels.filter((c) => c.id !== ch.id && c.tonal).flatMap((c) => (pt.notes[c.id] || []).map((n) =>
    `<div class="note ghost" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${n.len * PR.sw - 2}px;background:${c.color}"></div>`)).join('');
  el.innerHTML = ghosts + (pt.notes[ch.id] || []).map((n, i) => { const w = noteW(n); return `<div class="note${noteCls(n, i, w)}" data-n="${i}" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${w}px;background:${ch.color};opacity:${(0.4 + 0.6 * (n.vel ?? 100) / 127).toFixed(2)}" title="${noteName(n.key)} · velocity ${n.vel ?? 100} (Alt+wheel)"><i class="ls"></i><i class="rs"></i></div>`; }).join('');
  NEL = null; placeNoteGrip(); drawPlayhead(); phoneCtx();
}
/* The one picked note, when it is short, gets its end to pull beside it (a finger has such handles on every picked note). */
function placeNoteGrip() {
  const g = $('#prGe'), ch = curCh(); if (!g) return; const i = S.sel.size === 1 && ch ? [...S.sel][0] : -1, n = i >= 0 && notesOf(ch)[i], on = !!n && !stBar.phone && noteW(n) < 26;
  g.hidden = !on; if (on) Object.assign(g.style, { left: `${(n.t + n.len) * PR.sw - 1}px`, top: `${keyY(n.key) + 1}px`, height: `${PR.kh - 1}px`, width: '6px' });
}
/* The ends of a note resize it. A short note is almost all grip for moving, so its ends can also be caught from just outside (endNear). */
const noteW = (n) => Math.max(3, n.len * PR.sw - 2);
const noteCls = (n, i, w) => `${S.sel.has(i) ? ' sel' : ''}${w < 14 ? ' sm xs' : w < 26 ? ' sm' : w < 48 ? ' md' : ''}${n.mute ? ' mut' : ''}`;
/* While dragging only what changed is touched. Drawing everything again on every move is what made big songs stutter. */
let NEL = null; // { n: note elements, v: velocity bars }
const noteEls = () => NEL || (NEL = { n: $$('#prNotes [data-n]'), v: $$('#prVel .vb') });
function placeNotes(ns, list) {
  IDX = null; const { n: els, v } = noteEls();
  for (const i of list) { const n = ns[i], el = els[i]; if (!n || !el) continue; const w = noteW(n); el.style.left = `${n.t * PR.sw + 1}px`; el.style.top = `${keyY(n.key) + 1}px`; el.style.width = `${w}px`; el.className = `note${noteCls(n, i, w)}`; if (v[i]) v[i].style.left = `${n.t * PR.sw}px`; }
  placeNoteGrip();
}
function markSel() { const { n, v } = noteEls(); n.forEach((el, i) => el.classList.toggle('sel', S.sel.has(i))); v.forEach((el, i) => el.classList.toggle('sel', S.sel.has(i))); }
function notesOf(ch) { const pt = curPat(); return pt.notes[ch.id] || (pt.notes[ch.id] = []); }
function rollPoint(e) {
  const r = $('#prGrid').getBoundingClientRect();
  return { step: Math.max(0, (e.clientX - r.left) / PR.sw), key: clamp(PR.hi - 1 - Math.floor((e.clientY - r.top) / PR.kh), PR.lo, PR.hi - 1) };
}
/* Lengths are finer than places: with Auto or Step an end moves in quarter steps (whole steps only when zoomed far out), so a note can always be made shorter than a cell. */
const sizeGrid = (sw) => [0.125, 0.25, 0.5, 1, 2, 4].find((g) => g * sw >= 5) || 8;
const lenSnap = (ev) => (ev.altKey ? TICK : Math.abs(prSnapId()) === 1 ? Math.min(1, sizeGrid(PR.sw)) : prSnap());
/* The end next to a point on empty grid. list: [thing, left px, right px] of what is in that row; short things, which have little or no grip inside, reach further. */
function endNear(list, x) {
  let best = null; for (const [v, a, b] of list) for (const [side, d, max] of b - a < 50 ? [['end', x - b, 9], ['start', a - x, 6]] : [['end', x - b, 5], ['start', a - x, 3]]) if (d >= -1 && d <= max && (!best || d < best.d)) best = { v, side, d };
  return best;
}
const canPull = (e) => (tool() === 'draw' || tool() === 'select') && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
function noteEndAt(e, ns) { const p = rollPoint(e); return endNear(ns.flatMap((n, i) => (n.key === p.key ? [[i, n.t * PR.sw, (n.t + n.len) * PR.sw]] : [])), p.step * PR.sw); }
/* Notes grouped with Shift+G are picked together. */
function pickNotes(ns, list) { const out = new Set(list), g = new Set([...out].map((i) => ns[i]?.g).filter(Boolean)); if (g.size) ns.forEach((n, i) => { if (g.has(n.g)) out.add(i); }); return out; }
function rollDown(e) {
  if (e.button !== 0) return;
  const ch = curCh(); if (!ch) { toast('Add a channel first.'); return; }
  const ns = notesOf(ch), el = e.target.closest('[data-n]'), t = tool(), mod = e.ctrlKey || e.metaKey, finger = stBar.finger(e);
  if (finger && !(el && S.sel.has(+el.dataset.n))) { // a finger scrolls the grid; a tap adds a note, picks one, or lets go of the picked ones
    stBar.tap(e, () => {
      if (el && TOUCHY[t]) { const n = ns[+el.dataset.n]; if (n) edit(() => (t === 'delete' ? (S.sel.clear(), ns.splice(ns.indexOf(n), 1)) : t === 'mute' ? flipMute([n]) : cutNote(ns, n, toGrid(rollPoint(e).step, prSnap())))); return; }
      if (el) { S.sel = pickNotes(ns, [+el.dataset.n]); S.clips = new Set(); S.clip = null; const n = ns[+el.dataset.n]; if (n) { dbl('note' + el.dataset.n); preview(ch, n.key, n.len); } renderNotes(); }
      else if (S.sel.size || t === 'select') { S.sel.clear(); renderNotes(); }
      else { S.focus = 'pr'; addNoteAt(e, ch, ns); }
    });
    return;
  }
  e.preventDefault(); // no text caret / selection in the grid
  if (!finger && (t === 'delete' || t === 'mute')) { S.sel.clear(); return sweepNotes(e, ch, t); }
  if (!finger && t === 'slice') return sliceNotes(e, ch, ns);
  const grip = e.target.closest('[data-grip]') && S.sel.size === 1 && [...S.sel][0];
  if (Number.isInteger(grip) && ns[grip]) {
    beginEdit(); return dragNotes(e, ch, ns, grip, { edge: 'end', click() { // not pulled: a click on what is beside it
      const p = rollPoint(e), j = ns.findIndex((n, q) => q !== grip && n.key === p.key && n.t <= p.step && p.step < n.t + n.len); S.sel = new Set(j >= 0 ? [j] : []); if (j < 0 && t === 'draw') addNoteAt(e, ch, ns);
    } });
  }
  const end = !el && canPull(e) && noteEndAt(e, ns);
  if (end) { // just outside a note: pull that end. Without a pull it is a click on the empty cell
    if (!S.sel.has(end.v)) S.sel = pickNotes(ns, [end.v]); S.clip = null; beginEdit(); renderNotes();
    return dragNotes(e, ch, ns, end.v, { edge: end.side, click() { S.sel.clear(); if (t === 'draw') addNoteAt(e, ch, ns); } });
  }
  if (!el || mod) return !el && !mod && !e.shiftKey && t !== 'select' ? (t === 'paint' ? paintNotes : drawNote)(e, ch, ns) : marquee(e, ns, el && +el.dataset.n);
  const i = +el.dataset.n; if (!ns[i]) return;
  const was = S.sel.has(i), edge = e.target.classList.contains('rs') ? 'end' : e.target.classList.contains('ls') ? 'start' : '';
  if (e.shiftKey) S.sel = pickNotes(ns, [...S.sel, i]); else if (!was) S.sel = pickNotes(ns, [i]); // Shift+click picks or lets go, Shift+drag copies
  S.clip = null; beginEdit(); if (!e.shiftKey) preview(ch, ns[i].key, ns[i].len);
  if (finger) markSel(); else renderNotes(); // a finger only gets here on a picked note
  dragNotes(e, ch, ns, i, { edge, copy: e.shiftKey && !edge, click() {
    if (e.shiftKey) { if (was) { const off = pickNotes(ns, [i]); S.sel = new Set([...S.sel].filter((x) => !off.has(x))); } }
    else if (dbl('note' + i)) { deleteNotes([i]); return true; } // the second click counts when it is let go, so click-then-drag moves the note
  } });
}
/* Moves (or resizes by one end) the picked notes; note i is the one held. The edit has begun already. */
function dragNotes(e, ch, ns, i, o) {
  const n = ns[i], list = [...S.sel].filter((j) => ns[j]), group = list.map((j) => ns[j]), orig = group.map((x) => ({ ...x })), me = orig[group.indexOf(n)];
  const roll = scroller($('#prScroll'), e), grid = (ev) => (ev.altKey ? TICK : prSnap()), minT = Math.min(...orig.map((x) => x.t)), minK = Math.min(...orig.map((x) => x.key)), maxK = Math.max(...orig.map((x) => x.key));
  let lastK = n.key, copied = !o.copy;
  drag(e, (dx, dy, ev) => {
    const g = o.edge ? lenSnap(ev) : grid(ev), [sx, sy] = roll(ev), at = (dx + sx) / PR.sw;
    if (o.edge) {
      const m = clamp(g, 0.125, 1);
      if (o.edge === 'end') { const d = toGrid(me.t + me.len + at, g) - me.t - me.len; group.forEach((x, j) => { x.len = tk(Math.max(m, orig[j].len + d)); }); }
      else { const d = toGrid(me.t + at, g) - me.t; group.forEach((x, j) => { const q = orig[j], k = clamp(d, -q.t, Math.max(0, q.len - m)); x.t = tk(q.t + k); x.len = tk(q.len - k); }); }
      PR.lastLen[ch.id] = n.len; placeNotes(ns, list); return;
    }
    if (!copied) { copied = true; ns.push(...orig.map((x) => ({ ...x }))); renderNotes(); } // what you hold is the copy
    const dt = Math.max(-minT, toGrid(me.t + at, g) - me.t), dk = clamp(-Math.round((dy + sy) / PR.kh), PR.lo - minK, PR.hi - 1 - maxK);
    group.forEach((x, j) => { x.t = tk(orig[j].t + dt); x.key = snapActive() ? toScale(orig[j].key + dk) : orig[j].key + dk; });
    if (n.key !== lastK) { lastK = n.key; preview(ch, n.key, n.len); }
    placeNotes(ns, list);
  }, (moved) => {
    if (!o.edge) PR.lastLen[ch.id] = n.len; // the next note is as long as the one touched last
    if (moved && !o.edge) { // the same note twice only sounds louder, and hides one under the other: what was put there stays
      const top = new Set(group); for (let j = ns.length - 1; j >= 0; j--) if (!top.has(ns[j]) && group.some((x) => x.key === ns[j].key && Math.abs(x.t - ns[j].t) < EPS)) ns.splice(j, 1);
      S.sel = new Set(ns.map((x, j) => (top.has(x) ? j : -1)).filter((j) => j >= 0));
    }
    endEdit(); if (!moved && o.click && o.click()) return; renderAll();
  });
}
/* Press on empty grid: the note is there at once and stays in the hand until you let go. */
function drawNote(e, ch, ns) {
  const pt = rollPoint(e), step = snapStep(pt.step), keys = newKeys(ch, pt.key), len = newLen(ch), from = ns.length;
  beginEdit(); for (const k of keys) ns.push(N(step, len, k)); S.sel = new Set(keys.map((_, j) => from + j)); S.clip = null;
  for (const k of keys) preview(ch, k, len);
  renderNotes(); dragNotes(e, ch, ns, from, {});
}
const newKeys = (ch, k) => { if (snapActive()) k = toScale(k); return ch.tonal ? stampKeys(k) : [k]; };
const newLen = (ch) => PR.lastLen[ch.id] || (ch.tonal ? Math.max(2, prSnap()) : 1);
/* Paint: a row of notes, one after another, as far as you drag. */
function paintNotes(e, ch, ns) {
  const p0 = rollPoint(e), len = newLen(ch), t0 = snapStep(p0.step); let last = null; S.sel.clear(); beginEdit();
  const put = (ev) => {
    const p = rollPoint(ev), a = Math.max(0, tk(t0 + Math.floor((p.step - t0) / len + EPS) * len)), from = last == null ? a : Math.min(a, last), to = last == null ? a : Math.max(a, last), add = [];
    for (let t = from; t <= to + EPS; t = tk(t + len)) for (const k of newKeys(ch, p.key)) if (!ns.some((n) => n.key === k && n.t < t + len - EPS && t < n.t + n.len - EPS)) add.push(N(t, len, k));
    last = a; if (!add.length) return; ns.push(...add); preview(ch, add[0].key, len); renderNotes();
  };
  put(e); drag(e, (dx, dy, ev) => put(ev), () => { endEdit(); renderAll(); });
}
/* Delete / Mute tool: every note the mouse is dragged over. */
function sweepNotes(e, ch, t) {
  const seen = new Set();
  rubOut(e, '#prNotes [data-n]', (el) => { const ns = notesOf(ch), n = ns[+el.dataset.n]; if (!n || seen.has(n)) return; seen.add(n); if (t === 'mute') { flipMute([n]); placeNotes(ns, [+el.dataset.n]); } else { ns.splice(+el.dataset.n, 1); renderNotes(); } });
}
const flipMute = (list, on = !list.every((n) => n.mute)) => list.forEach((n) => { if (on) n.mute = true; else delete n.mute; });
/* Slice: a line across notes cuts them where it crosses; a click cuts the note under it. */
function cutNote(ns, n, at) { if (!(n.t + EPS < at && at < n.t + n.len - EPS)) return false; ns.push({ ...n, t: at, len: tk(n.t + n.len - at) }); n.len = tk(at - n.t); return true; }
function sliceLine(e, grid, line, done) {
  const r = grid.getBoundingClientRect(), a = { x: e.clientX - r.left, y: e.clientY - r.top }; let b = a;
  drag(e, (dx, dy) => { b = { x: a.x + dx, y: a.y + dy }; Object.assign(line.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${Math.hypot(dx, dy)}px`, transform: `rotate(${Math.atan2(dy, dx)}rad)` }); line.hidden = false; }, (moved, ev) => {
    line.hidden = true; const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y); // where the line is at the middle of a row (top, height), or null
    done((top, h) => (hi < top || lo > top + h ? null : hi - lo < 1 ? a.x : a.x + (b.x - a.x) * clamp((top + h / 2 - a.y) / (b.y - a.y), 0, 1)), ev);
  });
}
function sliceNotes(e, ch, ns) {
  sliceLine(e, $('#prGrid'), $('#prCut'), (xAt, ev) => {
    const cuts = ns.map((n) => { const x = xAt(keyY(n.key), PR.kh); return x == null ? null : [n, toGrid(x / PR.sw, ev.altKey ? TICK : prSnap())]; }).filter((c) => c && c[0].t + EPS < c[1] && c[1] < c[0].t + c[0].len - EPS);
    if (cuts.length) edit(() => { S.sel.clear(); for (const [n, at] of cuts) cutNote(ns, n, at); });
  });
}
/* Ctrl+drag (or the Select tool): pick the notes inside the rectangle (Shift adds). Ctrl+click on a note picks it or lets it go. */
function marquee(e, ns, on) {
  const g = $('#prGrid'), r = g.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top, box = $('#prMarq');
  const base = e.shiftKey ? new Set(S.sel) : new Set();
  drag(e, (dx, dy) => {
    const L = Math.min(x0, x0 + dx), T = Math.min(y0, y0 + dy), W = Math.abs(dx), Hh = Math.abs(dy);
    Object.assign(box.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: Hh + 'px' }); box.hidden = false;
    const hit = []; ns.forEach((n, i) => { const nx = n.t * PR.sw, ny = keyY(n.key), nw = n.len * PR.sw; if (nx < L + W && nx + nw > L && ny < T + Hh && ny + PR.kh > T) hit.push(i); });
    S.sel = pickNotes(ns, [...base, ...hit]); markSel();
  }, (moved) => {
    box.hidden = true;
    if (!moved) { if (on == null) S.sel.clear(); else { const g2 = pickNotes(ns, [on]), off = S.sel.has(on); for (const i of g2) if (off) S.sel.delete(i); else S.sel.add(i); } }
    renderNotes();
  });
}
function addNoteAt(e, ch, ns) {
  const pt = rollPoint(e), step = snapStep(pt.step), len = newLen(ch), keys = newKeys(ch, pt.key);
  edit(() => { for (const k of keys) { ns.push(N(step, len, k)); preview(ch, k, len); } S.sel.clear(); S.clip = null; });
}
function deleteNotes(idx) {
  const ch = curCh(); if (!ch || !idx.length) return;
  const del = new Set(idx);
  edit(() => { const pt = curPat(); pt.notes[ch.id] = notesOf(ch).filter((_, i) => !del.has(i)); S.sel.clear(); });
}
function deleteNote(i) { deleteNotes([i]); }

/* ---------- selection keys: copy / paste / move ---------- */
let CLIP = null; // { notes: [{ t, len, key, vel }] with t relative to the first, from, span, ch, pat }
function selNotes() { const ch = curCh(); if (!ch) return []; const ns = notesOf(ch); return [...S.sel].sort((a, b) => a - b).map((i) => ns[i]).filter(Boolean); }
/* Only ever notes: the picked ones, or all of this instrument in this pattern. The instrument itself is copied from its menu. */
function copySel() {
  const ch = curCh(), sel = S.sel.size ? selNotes() : ch ? notesOf(ch) : []; if (!sel.length) return false;
  const t0 = Math.min(...sel.map((n) => n.t)), t1 = Math.max(...sel.map((n) => n.t + n.len));
  CLIPKIND = 'notes';
  CLIP = { notes: sel.map((n) => ({ ...n, t: tk(n.t - t0), vel: n.vel ?? 100 })), from: t0, span: tk(t1 - t0), ch: ch.id, pat: curPat().id };
  return true;
}
function pasteAt(t) {
  const ch = curCh(); if (!ch || !CLIP) return;
  edit(() => {
    const ns = notesOf(ch), start = ns.length, g = new Map(), id = (x) => { if (!g.has(x)) g.set(x, uid()); return g.get(x); };
    for (const n of CLIP.notes) ns.push({ ...n, t: tk(t + n.t), ...(n.g && { g: id(n.g) }) });
    S.sel = new Set(Array.from({ length: CLIP.notes.length }, (_, j) => start + j));
  });
}
const behind = (g) => tk(CLIP.from + Math.ceil(CLIP.span / g - EPS) * g);
/* Where Ctrl+V puts them: under the mouse; in another instrument or pattern at the same place; otherwise (or when they are there already) right behind. */
function pasteNotes() {
  if (!CLIP || !curCh()) return;
  const other = CLIP.ch !== curCh().id || CLIP.pat !== curPat().id, ns = notesOf(curCh()), there = (t) => CLIP.notes.every((c) => ns.some((n) => n.key === c.key && Math.abs(n.t - t - c.t) < EPS));
  let at = !other && PR.mouse != null && S.focus !== 'ch' ? gridDown(PR.mouse, prSnap() < 4 && prSnap() !== 1 ? prSnap() : 4) : CLIP.from;
  while (there(at)) at = tk(at + Math.max(1, behind(4) - CLIP.from));
  pasteAt(at);
}
const NMOVE = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function pianoKey(e) {
  if (UI.tab === 'mixer' || !UI.pr) return false;
  const mod = e.ctrlKey || e.metaKey, k = keyOf(e), ch = curCh(); if (!ch) return false;
  const ns = notesOf(ch);
  if (mod && !e.shiftKey && !e.altKey) { // also with the channel list or Each in front: always the notes, never the instrument
    if (k === 'c') { if (copySel()) toast(`Copied ${CLIP.notes.length} note${CLIP.notes.length > 1 ? 's' : ''}.`); else toast('No notes to copy.'); return true; }
    if (k === 'x') { if (copySel()) deleteNotes(S.sel.size ? [...S.sel] : ns.map((_, i) => i)); return true; }
    if (k === 'v') { pasteNotes(); return true; }
    if (k === 'd') { if (copySel()) pasteAt(behind(4)); return true; }
    if (k === 'b') { if (copySel()) pasteAt(behind(S.sel.size ? prSnap() < 1 ? prSnap() : 1 : 16)); return true; }
  }
  if (mod && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { shiftSteps(ch.id, e.key === 'ArrowLeft' ? -1 : 1); return true; }
  if (UI.tab !== 'piano') return false;
  if (mod && k === 'a') { S.sel = new Set(ns.map((_, i) => i)); renderNotes(); return true; }
  if (mod && !e.shiftKey && !e.altKey) { const t = { l: 'legato', g: 'glue', q: 'quantize', u: 'chop' }[k]; if (t) { noteTool(t); return true; } if (k === 'e') { splitNotes(); return true; } }
  if (mod && !(NMOVE[e.key] && S.sel.size)) return false;
  if (e.shiftKey && k === 'i') { S.sel = new Set(ns.map((_, i) => i).filter((i) => !S.sel.has(i))); renderNotes(); return true; }
  if (e.shiftKey && k === 'g') { groupNotes(true); return true; }
  if (k === 'q' && !e.shiftKey && !e.altKey) { noteTool('quantize'); return true; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel.size) { deleteNotes([...S.sel]); return true; }
  if (e.key === 'Escape' && S.sel.size) { S.sel.clear(); renderNotes(); return true; }
  const mv = NMOVE[e.key];
  if (mv && S.sel.size) { // ↑↓ a scale step or semitone, Shift+↑↓ always a semitone, Ctrl+↑↓ an octave, ←→ one step of the snap
    const sel = selNotes(), dt = mv[0] * Math.min(1, prSnap()) * (mod ? 4 : 1), dk = mv[1] * (mod ? 12 : 1);
    const nk = (x) => (mv[1] && !mod && !e.shiftKey && snapActive() ? scaleStep(x, mv[1]) : x + dk);
    if (sel.some((n) => n.t + dt < 0 || nk(n.key) < PR.lo || nk(n.key) >= PR.hi)) return true;
    edit(() => sel.forEach((n) => { n.t = tk(n.t + dt); n.key = nk(n.key); }));
    if (dk) preview(ch, sel[0].key, 2);
    return true;
  }
  return false;
}
function groupNotes(on) { const sel = selNotes(); if (!sel.length || (on && sel.length < 2)) { toast('Pick the notes first.'); return; } const g = uid(); edit(() => sel.forEach((n) => { if (on) n.g = g; else delete n.g; })); toast(on ? `Grouped ${sel.length} notes.` : 'Ungrouped.'); }

/* ---------- zoom (Ctrl+wheel: width, Ctrl+Shift+wheel: key height) ---------- */
function zoomRoll(e) {
  const box = $('#prScroll'), r = box.getBoundingClientRect(), f = wheelZoom(e);
  const keysW = UI.tab === 'piano' ? ($('.keys', box)?.offsetWidth || 0) : 0;
  if (e.shiftKey && UI.tab === 'piano') {
    const y = e.clientY - r.top + box.scrollTop - 20, key = y / PR.kh, kh = clamp(f > 1 ? Math.ceil(PR.kh * f) : Math.floor(PR.kh * f), 7, 36);
    if (kh === PR.kh) return; PR.kh = kh; UI.zkh = kh; saveUI(); box.dataset.view = '';
    renderPiano(); box.scrollTop = key * kh - (e.clientY - r.top - 20);
  } else {
    const x = e.clientX - r.left + box.scrollLeft - keysW, step = x / PR.sw, sw = +clamp(PR.sw * f, PR.min, PR.max).toFixed(3);
    if (sw === PR.sw) return; PR.sw = sw; UI.zsw = sw; saveUI();
    if (UI.tab === 'piano') { $('#prGrid').style.setProperty('--sw', sw + 'px'); renderRoll(); } else renderEach();
    box.scrollLeft = step * sw - (e.clientX - r.left - keysW);
  }
}

/* ---------- Each ---------- */
function renderEach() {
  const box = $('#prScroll'), steps = gridSteps(), W = steps * PR.sw, pt = curPat();
  const back = enterView('each');
  let rows = '';
  for (const c of P.channels) {
    const ns = pt.notes[c.id] || [];
    let inner = '';
    if (c.tonal && ns.length) {
      const lo = Math.min(...ns.map((n) => n.key)), hi = Math.max(...ns.map((n) => n.key));
      for (const n of ns) { const y = (hi > lo ? 4 + (1 - (n.key - lo) / (hi - lo)) * 15 : 11) * (stBar.phone ? 36 / 28 : 1); inner += `<i class="ln" style="left:${n.t * PR.sw}px;width:${n.len * PR.sw}px;top:${y}px;background:${c.color}"></i>`; }
    } else ns.forEach((n, i) => { inner += `<i class="st" data-i="${i}" title="Velocity ${n.vel ?? 100} (Alt+wheel) · pull the right end for length · right-click deletes" style="left:${n.t * PR.sw + 2}px;width:${Math.max(2, n.len * PR.sw - 4)}px;background:${c.color};opacity:${(0.4 + 0.6 * (n.vel ?? 100) / 127).toFixed(2)}"></i>`; });
    rows += `<div class="row${c.tonal ? '' : ' pad'}" data-ch="${c.id}">${inner}</div>`;
  }
  box.innerHTML = `${rulerHTML(W, steps)}<div class="each gridbg${PR.sw >= 9 ? ' pads' : ''}" id="eachGrid" style="--sw:${PR.sw}px;width:${W}px">${rows}<div class="ph" id="prPh" hidden></div></div>`;
  if (back) back(); drawPlayhead();
}
function eachDown(e, tapped) {
  if (e.button !== 0) return;
  const row = e.target.closest('.row[data-ch]'); if (!row) return;
  const ch = chById(row.dataset.ch); if (!ch) return;
  const finger = stBar.finger(e);
  if (finger && !tapped) { stBar.tap(e, () => eachDown(e, true)); return; }
  S.ch = ch.id;
  if (ch.tonal) { UI.tab = 'piano'; saveUI(); renderPiano(); return; }
  const r = $('#eachGrid').getBoundingClientRect(), stepAt = (ev) => Math.max(0, Math.floor((ev.clientX - r.left) / PR.sw));
  const ns = notesOf(ch), hit = !finger && e.target.closest('.st'), held = hit && ns[+hit.dataset.i];
  if (held && hit.getBoundingClientRect().right - e.clientX < Math.min(7, held.len * PR.sw * 0.4)) { // pull the end: whole steps, Alt = finer
    const l0 = held.len; beginEdit();
    drag(e, (dx, dy, ev) => { const g = ev.altKey ? 0.25 : 1, l = Math.max(g, toGrid(held.t + l0 + dx / PR.sw, g) - held.t); if (l === held.len) return; held.len = tk(l); IDX = null; renderEach(); }, (moved) => { if (!moved) ns.splice(ns.indexOf(held), 1); endEdit(); renderPiano(); });
    return;
  }
  const s0 = stepAt(e), on = !ns.some((n) => n.t < s0 + 1 && s0 < n.t + n.len);
  const apply = (s) => {
    const i = ns.findIndex((n) => n.t < s + 1 && s < n.t + n.len);
    if (on && i < 0) { ns.push(N(s)); preview(ch, 60, 1); } else if (!on && i >= 0) ns.splice(i, 1);
  };
  beginEdit(); apply(s0); IDX = null; renderEach(); renderChannels();
  if (finger) { endEdit(); return; }
  let last = s0;
  drag(e, (dx, dy, ev) => { const s = stepAt(ev); if (s === last) return; last = s; apply(s); IDX = null; renderEach(); }, () => endEdit());
}

function drawPianoHead() {
  const ph = $('#prPh'); if (!ph) return;
  const pos = PB.on && PB.pm === 'pattern' ? playPos() : null;
  if (pos == null) { ph.hidden = true; return; }
  ph.hidden = false; ph.style.transform = `translateX(${(pos * PR.sw).toFixed(1)}px)`;
  followHead(PR, $('#prScroll'), pos * PR.sw, UI.tab === 'piano' ? $('#prScroll .keys')?.offsetWidth || 0 : 0);
}

/* A channel for a sound file. A drum (by its file name) gets the drum window. */
function sampleChan(s) { const cat = soundCat(s.name), x = { sample: s }; return DRUMS.includes(cat) ? drumChan(cat, PALETTE[P.channels.length % PALETTE.length], { ...x, name: baseName(s.name), tonal: false }) : chan(baseName(s.name), PALETTE[P.channels.length % PALETTE.length], x); }
/* What double-click opens: the instrument, the drum window, or the sound file dialog. */
function openChannel(id) { const c = chById(id); if (!c) return; if (c.plugin) openPlug(id); else if (c.drum) openDrum(id); else openItem('channel', id); }

/* Files dropped on a channel replace its sound; anywhere else in the list they become new channels. */
async function samplesFromDrop(dt) {
  const ids = (dt.getData(FP_MIME) || '').split('\n').filter(Boolean);
  if (ids.length) return fpSamples(ids);
  const out = [];
  for (const f of [...dt.files].filter(isAudioFile)) { const s = await saveSampleFile(f); if (s) out.push(s); }
  return out;
}
function dropSamples(samples, chId) {
  if (!P || !samples.length) return;
  edit(() => {
    let list = samples;
    const ch = chId && chById(chId);
    if (ch) { if (ch.plugin) { ch.plugin = null; ch.tonal = false; } ch.sample = samples[0]; if (!ch.drum) ch.drum = sampleChan(samples[0]).drum; S.ch = ch.id; list = samples.slice(1); }
    for (const s of list) { const c = sampleChan(s); P.channels.push(c); S.ch = c.id; }
  });
  IDX = null;
}

/* Channel list + : official plugin list. */
function addPlugin(id) {
  const pl = PLUGINS[id]; if (!pl || !P) return;
  const names = new Set(P.channels.map((c) => c.name));
  let name = pl.name; for (let i = 2; names.has(name); i++) name = `${pl.name} ${i}`;
  edit(() => { const c = plugChan(id, name, PALETTE[P.channels.length % PALETTE.length]); P.channels.push(c); S.ch = c.id; S.sel.clear(); });
  if (UI.tab !== 'piano') { UI.tab = 'piano'; saveUI(); renderPiano(); }
}
let menuBtn = null; // toolbar button whose menu is open: { el, was } (was: already lit, like the chord stamp)
function closePlugMenu() {
  const m = $('#plugMenu'); if (m) m.remove();
  $$('#bAddPlug, [data-fxadd]').forEach((b) => b.classList.remove('on'));
  if (menuBtn && !menuBtn.was) menuBtn.el.classList.remove('on');
  menuBtn = null;
}
/* Pop-up list (plugins, effects) under or above btn: items [{ id, letter, name, desc }]. */
function popMenu(btn, title, items, pick) {
  const m = document.createElement('div'); m.id = 'plugMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<h4>${esc(title)}</h4>` + items.map((x) => `<button role="menuitem" data-pick="${x.id}"><span class="pi">${x.icon || esc(x.letter)}</span><span><b>${esc(x.name)}</b><small>${stBar.phone && /^(Ctrl\+|Delete key)/.test(x.desc) ? '' : esc(x.desc)}</small></span></button>`).join('');
  ([...$$('dialog[open]')].pop() || document.body).appendChild(m); // a menu opened in a window has to be inside it to show
  const r = stBar.at(btn).getBoundingClientRect(), h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = (r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
  menuBtn = { el: btn, was: btn.classList.contains('on') };
  btn.classList.add('on'); m.querySelector('button').focus();
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) { closePlugMenu(); pick(b.dataset.pick); } });
}
function togglePlugMenu(btn) {
  if ($('#plugMenu')) { closePlugMenu(); return; }
  const list = PLUGIN_ORDER.map((id) => ({ id, ...PLUGINS[id] }));
  list.unshift({ id: 'presets', icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15.2 15.2L20 20"/></svg>', name: 'Search presets', desc: `${PRESETS.length} sounds in every instrument` });
  list.unshift({ id: 'drums', icon: PADS, name: 'Drums', desc: 'Kicks, 808s, snares, claps, hats' });
  if (stBar.phone) list.unshift({ id: 'files', letter: '♪', name: 'Sounds', desc: 'Files and Cloud' });
  popMenu(btn, stBar.phone ? 'Add' : 'Plugins', list, (id) => (id === 'files' ? showFiles(true) : id === 'drums' ? openDrums() : id === 'presets' ? openPresets() : addPlugin(id)));
}
addEventListener('pointerdown', (e) => { if ($('#plugMenu') && !e.target.closest('#plugMenu, #bAddPlug, [data-fxadd]') && !menuBtn?.el.contains(e.target)) closePlugMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#plugMenu')) { e.stopPropagation(); closePlugMenu(); } }, true);

/* The keys on the left sound as long as they are held; sliding over them plays each one. */
function keyboardDrag(e, k) {
  let on = k; midiOn(k, 100);
  drag(e, (dx, dy, ev) => { const x = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.keys [data-key]'), n = x && +x.dataset.key; if (n && n !== on) { midiOff(on); on = n; midiOn(n, 100); } }, () => midiOff(on));
}

function initPiano() {
  $('#pr').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (!t || t.disabled) return;
    UI.tab = t.dataset.tab; saveUI(); renderPiano();
    if (stBar.phone && UI.tab !== 'piano') $('#prScroll').scrollTop = 0;
  });
  const chs = $('#chs');
  chs.addEventListener('click', (e) => {
    if (e.target.closest('#bAddPlug')) { togglePlugMenu(e.target.closest('#bAddPlug')); return; }
    const b = e.target.closest('[data-ch]'); if (!b) return;
    if (stBar.phone) { if (b.dataset.ch === S.ch) channelMenu(b, S.ch); else { S.ch = b.dataset.ch; S.sel.clear(); renderPiano(); } return; }
    if (dbl('ch' + b.dataset.ch)) { openChannel(b.dataset.ch); return; }
    S.ch = b.dataset.ch; S.sel.clear(); renderPiano();
  });
  const accepts = (dt) => [...dt.types].some((t) => t === 'Files' || t === FP_MIME);
  const clearDrop = () => { chs.classList.remove('drop'); $$('#chs .c.drop').forEach((x) => x.classList.remove('drop')); };
  chs.addEventListener('dragover', (e) => {
    if (!accepts(e.dataTransfer)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const b = e.target.closest('[data-ch]');
    $$('#chs .c').forEach((x) => x.classList.toggle('drop', x === b));
    chs.classList.toggle('drop', !b);
  });
  chs.addEventListener('dragleave', (e) => { if (!chs.contains(e.relatedTarget)) clearDrop(); });
  chs.addEventListener('drop', async (e) => {
    clearDrop(); if (dropHasMel(e.dataTransfer)) return; // the panel imports melody files
    e.preventDefault(); e.stopPropagation();
    const b = e.target.closest('[data-ch]');
    const samples = await samplesFromDrop(e.dataTransfer);
    if (!samples.length) { toast('Drop sound files (wav, mp3…).'); return; }
    dropSamples(samples, b ? b.dataset.ch : null);
  });
  // keep the channel list next to the rows in Each
  $('#prScroll').addEventListener('scroll', () => { if (UI.tab === 'each') chs.scrollTop = $('#prScroll').scrollTop; });
  chs.addEventListener('scroll', () => { if (stBar.phone && UI.tab === 'each') $('#prScroll').scrollTop = chs.scrollTop; });
  $('#prScroll').addEventListener('pointerdown', (e) => {
    if (UI.tab === 'mixer') return;
    if (navDown(e, false)) return;
    if (UI.tab === 'each') { if (!stBar.finger(e)) e.preventDefault(); return eachDown(e); }
    const key = e.target.closest('.keys [data-key]'); if (key) { e.preventDefault(); keyboardDrag(e, +key.dataset.key); return; }
    if (e.target.closest('#prGrid')) rollDown(e);
  });
  $('#prScroll').addEventListener('contextmenu', (e) => { if (e.target.closest('#prGrid, #eachGrid')) e.preventDefault(); });
  $('#prScroll').addEventListener('dragstart', (e) => e.preventDefault());
  // right button: delete the note, or every note it is dragged over
  $('#prScroll').addEventListener('pointerdown', (e) => {
    const ch = curCh(); if (e.button !== 2 || stBar.finger(e) || e.ctrlKey || e.metaKey) return;
    if (UI.tab === 'each' && e.target.closest('#eachGrid')) { rubOut(e, '#eachGrid .st', (el) => { const c = chById(el.closest('[data-ch]').dataset.ch); notesOf(c).splice(+el.dataset.i, 1); S.sel.clear(); renderEach(); }); return; }
    if (UI.tab !== 'piano' || !ch || !e.target.closest('#prGrid')) return;
    if (!e.target.closest('[data-n]') && UI.ghost !== false) { // twice on a faint note: that instrument (as in FL)
      const p = rollPoint(e), c = P.channels.find((x) => x.id !== ch.id && x.tonal && (curPat().notes[x.id] || []).some((n) => n.key === p.key && n.t <= p.step && p.step < n.t + n.len));
      if (c && dbl('ghost' + c.id)) { S.ch = c.id; S.sel.clear(); renderPiano(); return; }
    }
    rubOut(e, '#prNotes [data-n]', (el) => { notesOf(ch).splice(+el.dataset.n, 1); S.sel.clear(); renderNotes(); });
  });
  $('#prScroll').addEventListener('pointermove', (e) => { const g = $('#prGrid'); if (UI.tab !== 'piano' || !g || !e.target.closest('#prGrid')) { PR.mouse = null; return; } PR.mouse = Math.max(0, (e.clientX - g.getBoundingClientRect().left) / PR.sw); });
  $('#prScroll').addEventListener('pointermove', (e) => { if (e.buttons || UI.tab !== 'piano' || e.pointerType !== 'mouse') return; const g = $('#prGrid'), ch = curCh(); if (g) g.style.cursor = ch && e.target.closest('#prGrid') && !e.target.closest('[data-n]') && canPull(e) && noteEndAt(e, notesOf(ch)) ? 'ew-resize' : ''; });
  $('#prScroll').addEventListener('pointerleave', () => { PR.mouse = null; });
  let velT = 0; // Alt+wheel over a note: how hard it is played
  $('#prScroll').addEventListener('wheel', (e) => {
    const st = e.altKey && UI.tab === 'each' && e.target.closest('.st');
    if (st) { e.preventDefault(); const n = notesOf(chById(st.closest('[data-ch]').dataset.ch))[+st.dataset.i]; beginEdit(); n.vel = clamp((n.vel ?? 100) + ((e.deltaY || e.deltaX) < 0 ? 4 : -4), 1, 127); st.style.opacity = (0.4 + 0.6 * n.vel / 127).toFixed(2); clearTimeout(velT); velT = setTimeout(endEdit, 400); return; }
    const el = e.altKey && UI.tab === 'piano' && e.target.closest('#prNotes [data-n]'); if (!el) return; e.preventDefault();
    const i = +el.dataset.n, ns = notesOf(curCh()), d = (e.deltaY || e.deltaX) < 0 ? 4 : -4; beginEdit();
    for (const j of S.sel.has(i) ? S.sel : [i]) if (ns[j]) ns[j].vel = clamp((ns[j].vel ?? 100) + d, 1, 127);
    renderNotes(); clearTimeout(velT); velT = setTimeout(endEdit, 400);
  }, { passive: false });
  $('#prScroll').addEventListener('wheel', (e) => { if (!(e.ctrlKey || e.metaKey) || UI.tab === 'mixer') return; e.preventDefault(); zoomRoll(e); }, { passive: false });
}
