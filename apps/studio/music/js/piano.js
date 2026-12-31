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
    ? (ch ? `${ch.name}: click to add · drag to move · drag either end to resize · right-click to delete` : 'Add drums or an instrument with +')
    : 'Click steps to toggle drums · click a melody row to open it';
  $('#chs').hidden = UI.tab === 'mixer'; $('#pats').hidden = UI.tab === 'mixer'; toolState();
  if (UI.tab === 'mixer') { $('#prHint').textContent = 'Drag knobs and faders · double-click to reset'; renderMixer(); }
  else if (UI.tab === 'each') renderEach(); else renderRoll();
  phoneCtx();
}

function gridSteps() { return Math.max(patLen(curPat()) + 16, 64); }
function rulerHTML(W, steps) { return `<div class="ruler" style="width:${W}px">${Array.from({ length: Math.ceil(steps / 16) }, (_, i) => `<span style="left:${i * 16 * PR.sw}px">${i + 1}</span>`).join('')}</div>`; }

/* ---------- Piano ---------- */
function renderRoll() {
  const box = $('#prScroll'), steps = gridSteps(), W = steps * PR.sw;
  if (!$('.pr-grid', box) || box.dataset.view !== 'piano') {
    box.dataset.view = 'piano';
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
      <div><div id="prRuler"></div><div class="pr-grid gridbg" id="prGrid" style="--sw:${PR.sw}px;--kh:${PR.kh}px">${rows}<div id="prNotes"></div><div class="marq" id="prMarq" hidden></div><div class="ph" id="prPh" hidden></div></div><div class="pr-vel gridbg" id="prVel" style="--sw:${PR.sw}px" title="Velocity — drag to draw"></div></div></div>`;
    if (!PR.scrolled) { PR.scrolled = true; requestAnimationFrame(() => { box.scrollTop = Math.max(0, keyY(60) + 20 - box.clientHeight / 2); }); }
  }
  $('#prRuler').innerHTML = rulerHTML(W, steps);
  $('#prGrid').style.width = W + 'px'; $('#prVel').style.width = W + 'px'; $('#prVel').style.setProperty('--sw', PR.sw + 'px');
  renderNotes();
}
function renderNotes() {
  const el = $('#prNotes'); if (!el) return;
  const ch = curCh(), pt = curPat(); IDX = null;
  const vl = $('#prVel'); if (vl) vl.innerHTML = velLaneHTML(ch);
  if (!ch) { el.innerHTML = ''; return; }
  // other pitched channels' notes in this pattern, faint and not clickable, so chords line up
  const ghosts = P.channels.filter((c) => c.id !== ch.id && c.tonal).flatMap((c) => (pt.notes[c.id] || []).map((n) =>
    `<div class="note ghost" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${n.len * PR.sw - 2}px;background:${c.color}"></div>`)).join('');
  el.innerHTML = ghosts + (pt.notes[ch.id] || []).map((n, i) => `<div class="note${S.sel.has(i) ? ' sel' : ''}" data-n="${i}" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${n.len * PR.sw - 2}px;background:${ch.color};opacity:${(0.4 + 0.6 * (n.vel ?? 100) / 127).toFixed(2)}" title="${noteName(n.key)} · velocity ${n.vel ?? 100} (Alt+wheel)"><i class="ls"></i><i class="rs"></i></div>`).join('');
  drawPlayhead(); phoneCtx();
}
function notesOf(ch) { const pt = curPat(); return pt.notes[ch.id] || (pt.notes[ch.id] = []); }
function rollPoint(e) {
  const r = $('#prGrid').getBoundingClientRect();
  return { step: Math.max(0, (e.clientX - r.left) / PR.sw), key: clamp(PR.hi - 1 - Math.floor((e.clientY - r.top) / PR.kh), PR.lo, PR.hi - 1) };
}
function rollDown(e) {
  if (e.button !== 0) return;
  const ch = curCh(); if (!ch) { toast('Add a channel first.'); return; }
  const ns = notesOf(ch), el = e.target.closest('[data-n]');
  if (stBar.finger(e) && !(el && S.sel.has(+el.dataset.n))) { // a finger scrolls the grid; a tap adds a note, picks one, or lets go of the picked ones
    stBar.tap(e, () => {
      if (el) { S.sel = new Set([+el.dataset.n]); S.clips = new Set(); S.clip = null; const n = ns[+el.dataset.n]; if (n) { dbl('note' + el.dataset.n); preview(ch, n.key, n.len); } renderNotes(); }
      else if (S.sel.size) { S.sel.clear(); renderNotes(); }
      else { S.focus = 'pr'; addNoteAt(e, ch, ns); }
    });
    return;
  }
  e.preventDefault(); // no text caret / selection in the grid
  if (!el) return marquee(e, ch, ns);
  const i = +el.dataset.n, n = ns[i]; if (!n) return;
  const finger = stBar.finger(e); // with a finger the second tap counts when it lifts, so tap-then-drag moves the note
  if (!finger && dbl('note' + i)) { deleteNotes([i]); return; }
  const was = S.sel.has(i), edge = e.target.classList.contains('rs') ? 'end' : e.target.classList.contains('ls') ? 'start' : '';
  if (e.shiftKey) S.sel.add(i); // Shift+click picks or lets go, Shift+drag copies
  if (!S.sel.has(i)) { S.sel.clear(); S.sel.add(i); }
  S.clip = null;
  const group = [...S.sel].map((j) => ns[j]).filter(Boolean), orig = group.map((x) => ({ t: x.t, key: x.key, len: x.len }));
  beginEdit(); if (!e.shiftKey) preview(ch, n.key, n.len); if (!finger) renderNotes(); // a finger only gets here on a picked note
  const roll = scroller($('#prScroll')), me = orig[group.indexOf(n)], grid = (ev) => (ev.altKey ? TICK : prSnap());
  if (edge) {
    drag(e, (dx, dy, ev) => {
      const g = grid(ev), m = clamp(g, 0.125, 1), at = (dx + roll(ev)[0]) / PR.sw;
      if (edge === 'end') { const d = toGrid(me.t + me.len + at, g) - me.t - me.len; group.forEach((x, j) => { x.len = tk(Math.max(m, orig[j].len + d)); }); }
      else { const d = toGrid(me.t + at, g) - me.t; group.forEach((x, j) => { const o = orig[j], k = clamp(d, -o.t, Math.max(0, o.len - m)); x.t = tk(o.t + k); x.len = tk(o.len - k); }); }
      PR.lastLen[ch.id] = n.len; renderNotes();
    }, () => { endEdit(); renderAll(); });
    return;
  }
  const minT = Math.min(...orig.map((o) => o.t)), minK = Math.min(...orig.map((o) => o.key)), maxK = Math.max(...orig.map((o) => o.key));
  let lastK = n.key, copied = !e.shiftKey;
  drag(e, (dx, dy, ev) => {
    if (!copied) { copied = true; ns.push(...orig.map((o, j) => ({ ...group[j], ...o }))); } // what you hold is the copy
    const [sx, sy] = roll(ev), dt = Math.max(-minT, toGrid(me.t + (dx + sx) / PR.sw, grid(ev)) - me.t), dk = clamp(-Math.round((dy + sy) / PR.kh), PR.lo - minK, PR.hi - 1 - maxK);
    group.forEach((x, j) => { x.t = tk(orig[j].t + dt); x.key = snapActive() ? toScale(orig[j].key + dk) : orig[j].key + dk; });
    if (n.key !== lastK) { lastK = n.key; preview(ch, n.key, n.len); }
    renderNotes();
  }, (moved) => { endEdit(); if (!moved && e.shiftKey && was) S.sel.delete(i); if (finger && !moved && dbl('note' + i)) deleteNotes([i]); else renderAll(); });
}
/* Click on empty grid: add a note. Drag: select the notes inside the rectangle (Shift adds). */
function marquee(e, ch, ns) {
  const g = $('#prGrid'), r = g.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top, box = $('#prMarq');
  const base = e.shiftKey ? new Set(S.sel) : new Set();
  drag(e, (dx, dy) => {
    const x1 = x0 + dx, y1 = y0 + dy, L = Math.min(x0, x1), T = Math.min(y0, y1), W = Math.abs(dx), Hh = Math.abs(dy);
    Object.assign(box.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: Hh + 'px' }); box.hidden = false;
    S.sel = new Set(base);
    ns.forEach((n, i) => { const nx = n.t * PR.sw, ny = keyY(n.key), nw = n.len * PR.sw; if (nx < L + W && nx + nw > L && ny < T + Hh && ny + PR.kh > T) S.sel.add(i); });
    renderNotes();
  }, (moved) => {
    box.hidden = true;
    if (!moved) addNoteAt(e, ch, ns);
  });
}
function addNoteAt(e, ch, ns) {
  const pt = rollPoint(e), step = snapStep(pt.step), key = snapActive() ? toScale(pt.key) : pt.key;
  const len = PR.lastLen[ch.id] || (ch.tonal ? Math.max(2, prSnap()) : 1), keys = ch.tonal ? stampKeys(key) : [key];
  edit(() => {
    const from = ns.length;
    for (const k of keys) ns.push(N(step, len, k));
    S.sel = new Set(stBar.finger(e) ? [] : keys.map((_, j) => from + j)); S.clip = null;
    for (const k of keys) preview(ch, k, len);
  });
}
function deleteNotes(idx) {
  const ch = curCh(); if (!ch || !idx.length) return;
  const del = new Set(idx);
  edit(() => { const pt = curPat(); pt.notes[ch.id] = notesOf(ch).filter((_, i) => !del.has(i)); S.sel.clear(); });
}
function deleteNote(i) { deleteNotes([i]); }

/* ---------- selection keys: copy / paste / move ---------- */
let CLIP = null; // [{t,len,key,vel}] with t relative to the first note
function selNotes() { const ch = curCh(); if (!ch) return []; const ns = notesOf(ch); return [...S.sel].sort((a, b) => a - b).map((i) => ns[i]).filter(Boolean); }
function copySel() {
  const sel = selNotes(); if (!sel.length) return false;
  const t0 = Math.min(...sel.map((n) => n.t)), t1 = Math.max(...sel.map((n) => n.t + n.len));
  CLIPKIND = 'notes';
  CLIP = { notes: sel.map((n) => ({ t: n.t - t0, len: n.len, key: n.key, vel: n.vel ?? 100 })), from: t0, span: t1 - t0 };
  return true;
}
function pasteAt(t) {
  const ch = curCh(); if (!ch || !CLIP) return;
  edit(() => {
    const ns = notesOf(ch), start = ns.length;
    for (const n of CLIP.notes) ns.push({ t: tk(t + n.t), len: n.len, key: n.key, vel: n.vel });
    S.sel = new Set(Array.from({ length: CLIP.notes.length }, (_, j) => start + j));
  });
}
function pianoKey(e) {
  if (UI.tab !== 'piano' || !UI.pr) return false;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), ch = curCh(); if (!ch) return false;
  const ns = notesOf(ch);
  if (mod && k === 'a') { S.sel = new Set(ns.map((_, i) => i)); renderNotes(); return true; }
  if (mod && k === 'c') { if (copySel()) toast(`Copied ${CLIP.notes.length} note${CLIP.notes.length > 1 ? 's' : ''}.`); return true; }
  if (mod && k === 'x') { if (copySel()) deleteNotes([...S.sel]); return true; }
  if (mod && k === 'v') {
    if (!CLIP) return true;
    const at = PR.mouse != null ? gridDown(PR.mouse, prSnap() < 4 && prSnap() !== 1 ? prSnap() : 4) : CLIP.from + Math.ceil(CLIP.span / 4) * 4;
    pasteAt(at); return true;
  }
  if (mod && k === 'd') { if (copySel()) pasteAt(CLIP.from + Math.ceil(CLIP.span / 4) * 4); return true; }
  if (mod && k === 'b') { if (copySel()) pasteAt(tk(CLIP.from + CLIP.span)); return true; }
  if (mod && k === 'l') { noteTool('legato'); return true; }
  if (mod && k === 'g') { noteTool('glue'); return true; }
  if (mod && k === 'e') { splitNotes(); return true; }
  if (mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && S.sel.size) return pianoKey({ key: e.key, shiftKey: true });
  if (mod) return false;
  if (k === 'q' && !e.shiftKey && !e.altKey) { noteTool('quantize'); return true; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel.size) { deleteNotes([...S.sel]); return true; }
  if (e.key === 'Escape' && S.sel.size) { S.sel.clear(); renderNotes(); return true; }
  const mv = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (mv && S.sel.size) {
    const sel = selNotes(), dt = mv[0] * Math.min(1, prSnap()), dk = mv[1] * (e.shiftKey ? 12 : 1);
    const nk = (k) => (mv[1] && !e.shiftKey && snapActive() ? scaleStep(k, mv[1]) : k + dk);
    if (sel.some((n) => n.t + dt < 0 || nk(n.key) < PR.lo || nk(n.key) >= PR.hi)) return true;
    edit(() => sel.forEach((n) => { n.t = tk(n.t + dt); n.key = nk(n.key); }));
    if (dk) preview(ch, sel[0].key, 2);
    return true;
  }
  return false;
}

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
  box.dataset.view = 'each';
  let rows = '';
  for (const c of P.channels) {
    const ns = pt.notes[c.id] || [];
    let inner = '';
    if (c.tonal && ns.length) {
      const lo = Math.min(...ns.map((n) => n.key)), hi = Math.max(...ns.map((n) => n.key));
      for (const n of ns) { const y = (hi > lo ? 4 + (1 - (n.key - lo) / (hi - lo)) * 15 : 11) * (stBar.phone ? 36 / 28 : 1); inner += `<i class="ln" style="left:${n.t * PR.sw}px;width:${n.len * PR.sw}px;top:${y}px;background:${c.color}"></i>`; }
    } else for (const n of ns) inner += `<i class="st" style="left:${n.t * PR.sw + 2}px;width:${n.len * PR.sw - 4}px;background:${c.color}"></i>`;
    rows += `<div class="row" data-ch="${c.id}">${inner}</div>`;
  }
  box.innerHTML = `${rulerHTML(W, steps)}<div class="each gridbg" id="eachGrid" style="--sw:${PR.sw}px;width:${W}px">${rows}<div class="ph" id="prPh" hidden></div></div>`;
  drawPlayhead();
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
  const ns = notesOf(ch), s0 = stepAt(e), on = !ns.some((n) => n.t < s0 + 1 && s0 < n.t + n.len);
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
  ph.hidden = false; ph.style.left = pos * PR.sw + 'px';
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
    if (UI.tab === 'each') { if (!stBar.finger(e)) e.preventDefault(); return eachDown(e); }
    const key = e.target.closest('.keys [data-key]'); if (key) { preview(curCh(), +key.dataset.key); return; }
    if (e.target.closest('#prGrid')) rollDown(e);
  });
  $('#prScroll').addEventListener('contextmenu', (e) => { if (e.target.closest('#prGrid')) e.preventDefault(); });
  // right button: delete the note, or every note it is dragged over
  $('#prScroll').addEventListener('pointerdown', (e) => {
    const ch = curCh(); if (e.button !== 2 || stBar.finger(e) || UI.tab !== 'piano' || !ch || !e.target.closest('#prGrid')) return;
    rubOut(e, '#prNotes [data-n]', (el) => { notesOf(ch).splice(+el.dataset.n, 1); S.sel.clear(); renderNotes(); });
  });
  $('#prScroll').addEventListener('pointermove', (e) => { const g = $('#prGrid'); if (UI.tab !== 'piano' || !g || !e.target.closest('#prGrid')) { PR.mouse = null; return; } PR.mouse = Math.max(0, (e.clientX - g.getBoundingClientRect().left) / PR.sw); });
  $('#prScroll').addEventListener('pointerleave', () => { PR.mouse = null; });
  let velT = 0; // Alt+wheel over a note: how hard it is played
  $('#prScroll').addEventListener('wheel', (e) => {
    const el = e.altKey && UI.tab === 'piano' && e.target.closest('#prNotes [data-n]'); if (!el) return; e.preventDefault();
    const i = +el.dataset.n, ns = notesOf(curCh()), d = (e.deltaY || e.deltaX) < 0 ? 4 : -4; beginEdit();
    for (const j of S.sel.has(i) ? S.sel : [i]) if (ns[j]) ns[j].vel = clamp((ns[j].vel ?? 100) + d, 1, 127);
    renderNotes(); clearTimeout(velT); velT = setTimeout(endEdit, 400);
  }, { passive: false });
  $('#prScroll').addEventListener('wheel', (e) => { if (!(e.ctrlKey || e.metaKey) || UI.tab === 'mixer') return; e.preventDefault(); zoomRoll(e); }, { passive: false });
}
