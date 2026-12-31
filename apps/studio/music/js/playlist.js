'use strict';
/* Playlist: pattern list on the left, tracks × bars grid with pattern clips. */

/* snap: the grid clips move and resize on. Auto follows the zoom: the closer you look, the finer it is. place: where a new clip lands. */
const PLSNAPS = [
  { id: 'auto', letter: 'A', name: 'Auto', desc: 'Finer when you zoom in' },
  { id: '16', letter: '1', name: 'Bar', desc: '16 steps' },
  { id: '4', letter: '¼', name: 'Beat', desc: '4 steps' },
  { id: '2', letter: '⅛', name: '1/8', desc: '2 steps' },
  { id: '1', letter: '16', name: 'Step', desc: 'Sixteenth note' },
  { id: '0.5', letter: '32', name: '1/32', desc: 'Half a step' },
  { id: '0', letter: '·', name: 'None', desc: 'Anywhere' },
];
const PL = {
  sw: 6, th: 56, min: 1, max: 120,
  get snap() { const v = PLSNAPS.some((x) => x.id === String(UI.plSnap)) ? String(UI.plSnap) : 'auto'; return v === 'auto' ? [0.25, 0.5, 1, 2, 4, 8].find((g) => g * this.sw >= 10) || 16 : +v || TICK; },
  get place() { return ['auto', undefined].includes(UI.plSnap) ? Math.max(4, this.snap) : this.snap; },
};
/* The grid of a drag: Alt lets go of it. */
const plGrid = (ev) => (ev && ev.altKey ? TICK : PL.snap);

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
  const L = patLen(pt), off = c.off || 0; let r = '';
  for (let o = -(off % L); o < c.len; o += L) for (const [t, y, w, h, col] of shapes) { const x = o + t; if (x < 0 || x >= c.len) continue; r += `<rect x="${x}" y="${y.toFixed(3)}" width="${Math.min(w, c.len - x)}" height="${h.toFixed(3)}" fill="${col}"/>`; }
  return `<svg viewBox="0 0 ${c.len} 1" preserveAspectRatio="none">${r}</svg>`;
}

/* ---------- audio clips: a sound file placed straight on the PlayTable (FL-style) ----------
   { id, track, audio: channelId, start, len } — the channel holds the sample, so mixer and FX apply. */
const PEAKS = new Map(), PEAK_WAIT = new Set();
function peaksOf(key) {
  if (PEAKS.has(key)) return PEAKS.get(key);
  const buf = AU.bufs.get(key);
  if (!buf) {
    if (!PEAK_WAIT.has(key) && !AU.missing.has(key)) { PEAK_WAIT.add(key); loadSample(key).then((b) => { PEAK_WAIT.delete(key); if (b && P) renderPlaylist(); }); }
    return null;
  }
  const N = 600, chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), len = chans[0].length, w = len / N, out = new Float32Array(N);
  let top = 0;
  for (let i = 0; i < N; i++) {
    let m = 0; const a = Math.floor(i * w), b = Math.min(len, Math.floor((i + 1) * w)), st = Math.max(1, Math.floor((b - a) / 64));
    for (const d of chans) for (let j = a; j < b; j += st) { const v = Math.abs(d[j]); if (v > m) m = v; }
    out[i] = m; if (m > top) top = m;
  }
  if (top > 0) for (let i = 0; i < N; i++) out[i] /= top;
  const r = { pk: out, dur: buf.duration }; PEAKS.set(key, r); return r;
}
function audioSvg(c, ch) {
  const pk = ch && ch.sample && peaksOf(ch.sample.key); // the file's own waveform, stretched with the clip
  if (!pk) return `<svg viewBox="0 0 ${c.len} 2" preserveAspectRatio="none"><rect x="0" y="0.97" width="${c.len}" height="0.06" fill="${ch ? ch.color : '#999'}"/></svg>`;
  const fileSteps = c.fit || pk.dur / stepSec(), N = pk.pk.length, top = [], bot = [], off = c.off || 0;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * fileSteps - off; if (x < 0) continue; if (x > c.len) break;
    const v = Math.max(0.015, pk.pk[Math.min(N - 1, i)] * 0.92);
    top.push(`${x.toFixed(3)},${(1 - v).toFixed(3)}`); bot.unshift(`${x.toFixed(3)},${(1 + v).toFixed(3)}`);
  }
  if (!top.length) return `<svg viewBox="0 0 ${c.len} 2" preserveAspectRatio="none"></svg>`;
  return `<svg viewBox="0 0 ${c.len} 2" preserveAspectRatio="none"><path d="M${top.join('L')}L${bot.join('L')}Z" fill="${ch.color}"/></svg>`;
}
const audioLen = (buf) => Math.max(1, gridDown(buf.duration / stepSec() + PL.place - TICK, PL.place)); // a whole number of grid steps
/* Drop sounds on the PlayTable: each becomes (or reuses) a sample channel and an audio clip, one after another. */
async function dropAudioOnPlaylist(e) {
  const pt0 = plPoint(e), samples = await samplesFromDrop(e.dataTransfer);
  if (!samples.length) { toast('Drop sound files (wav, mp3…).'); return; }
  edit(() => {
    let at = gridDown(pt0.step, PL.place);
    for (const s of samples) {
      let ch = P.channels.find((c) => !c.plugin && c.sample && c.sample.key === s.key);
      if (!ch) { ch = sampleChan(s); P.channels.push(ch); }
      const buf = AU.bufs.get(s.key), len = buf ? audioLen(buf) : 16;
      const c = { id: uid(), track: P.tracks[pt0.ti].id, audio: ch.id, start: at, len };
      P.clips.push(c); S.clips = new Set([c.id]); S.clip = c.id; S.ch = ch.id;
      at += len;
    }
  });
  IDX = null;
}

const plHW = () => $('#plHeads')?.offsetWidth || 0;
function trackOn(t) { const solo = P.tracks.some((x) => x.solo); return !t.mute && (!solo || t.solo); }
function renderPlaylist() {
  renderPatterns();
  const g = $('#plGrid'), ruler = $('#plRuler'), box = $('#plScroll');
  // the table always fills the panel: enough bars for the width and enough tracks for the height
  const bars = Math.max(32, Math.ceil(songEnd() / 16) + 8, P.loop ? Math.ceil(P.loop.b / 16) + 4 : 0, Math.ceil(((box.clientWidth || 0) - plHW()) / (16 * PL.sw)) + 1), W = bars * 16 * PL.sw;
  const need = Math.ceil(Math.max(0, (box.clientHeight || 0) - (stBar.phone ? 26 : 20)) / PL.th);
  while (P.tracks.length < need) P.tracks.push({ id: uid(), name: `Track ${P.tracks.length + 1}`, mute: false, solo: false });
  g.style.setProperty('--sw', PL.sw + 'px'); g.style.setProperty('--fine', PL.sw >= 9 ? `${Math.min(1, PL.snap < 1 && PL.sw >= 20 ? 0.5 : 1) * PL.sw}px` : `${PL.sw * 4}px`); g.style.setProperty('--th', PL.th + 'px');
  g.style.width = W + 'px'; ruler.style.width = W + 'px';
  const lp = P.loop, band = lp ? `<div class="loopband${lp.on ? ' on' : ''}" style="left:${lp.a * PL.sw}px;width:${(lp.b - lp.a) * PL.sw}px" title="Loop — drag the ruler to change, double-click to turn ${lp.on ? 'off' : 'on'}"></div>` : '';
  ruler.innerHTML = band + Array.from({ length: bars }, (_, i) => `<span style="left:${i * 16 * PL.sw}px">${i + 1}</span>`).join('');
  $('#plHeads').style.setProperty('--th', PL.th + 'px');
  $('#plHeads').innerHTML = '<div class="corner"></div>' + (stBar.phone ? P.tracks.map((t, i) => `<button class="thn${trackOn(t) ? '' : ' off'}" data-tmute="${t.id}" title="Mute ${esc(t.name)}" aria-label="Mute ${esc(t.name)}" aria-pressed="${!!t.mute}">${i + 1}</button>`).join('') : P.tracks.map((t) => `<div class="th${trackOn(t) ? '' : ' off'}${PL.th < 40 ? ' thin' : ''}" data-th="${t.id}"><span class="tn" title="${esc(t.name)} — drag to move, double-click to rename, right-click for more">${esc(t.name)}</span><span class="tms"><button data-tmute="${t.id}" class="${t.mute ? 'on' : ''}" aria-pressed="${t.mute}" title="Mute track">M</button><button data-tsolo="${t.id}" class="${t.solo ? 'on' : ''}" aria-pressed="${t.solo}" title="Solo track">S</button></span></div>`).join(''));
  const shapes = new Map(P.patterns.map((pt) => [pt.id, patShapes(pt)]));
  const on = new Set(P.tracks.filter(trackOn).map((t) => t.id));
  let h = P.tracks.map((t) => `<div class="lane" data-track="${t.id}"></div>`).join('');
  for (const c of P.clips) {
    const ti = P.tracks.findIndex((t) => t.id === c.track); if (ti < 0) continue;
    const cls = `${S.clips.has(c.id) ? ' sel' : ''}${on.has(c.track) && !c.mute ? '' : ' muted'}`, edges = '<i class="ls"></i><i class="rs"></i>', mb = `<button class="cm" data-cm tabindex="-1" title="Clip menu" aria-label="Clip menu">${IC.more}</button>`;
    if (c.audio) {
      const ch = chById(c.audio); if (!ch) continue;
      const nm = (ch.sample && ch.sample.name) || ch.name;
      h += `<div class="clip au${cls}" data-clip="${c.id}" style="left:${c.start * PL.sw}px;top:${ti * PL.th + 1}px;width:${c.len * PL.sw}px;height:${PL.th - 2}px" title="${esc(nm)} — double-click for the channel, Shift+drag copies, Shift+drag the end stretches, right-click deletes"><span class="cn" style="background:${ch.color}">${esc(nm)}</span>${audioSvg(c, ch)}${mb}${edges}</div>`;
      continue;
    }
    const pt = patById(c.pattern); if (!pt) continue;
    h += `<div class="clip${cls}" data-clip="${c.id}" style="left:${c.start * PL.sw}px;top:${ti * PL.th + 1}px;width:${c.len * PL.sw}px;height:${PL.th - 2}px" title="${esc(pt.name)} — double-click to edit, pull either end, Shift+drag copies, right-click deletes"><span class="cn" style="background:${pt.color}">${esc(pt.name)}</span>${clipSvg(c, pt, shapes.get(pt.id))}${mb}${edges}</div>`;
  }
  if (lp && lp.on) h += `<div class="loopshade" style="left:${lp.a * PL.sw}px;width:${(lp.b - lp.a) * PL.sw}px"></div>`;
  h += '<div class="marq" id="plMarq" hidden></div><div class="ph" id="plPh" hidden></div>';
  g.innerHTML = h;
  drawPlayhead(); phoneCtx();
}

/* Ctrl+E (Ableton split): cut the selected clips (or the clip under the mouse) at the mouse, or at the play cursor. */
function splitClips() {
  const at = PL.mouse ? toGrid(PL.mouse.step, PL.snap) : PB.cursor;
  let list = selClips();
  if (!list.length && PL.mouse) list = P.clips.filter((c) => trackIdx(c) === PL.mouse.ti && c.start < at && at < c.start + c.len);
  list = list.filter((c) => c.start < at && at < c.start + c.len);
  if (!list.length) { toast('Point at a clip where it should be cut.'); return; }
  edit(() => {
    const ids = [];
    for (const c of list) {
      const d = at - c.start, b = { ...c, id: uid(), start: at, len: c.len - d, off: (c.off || 0) + d };
      c.len = d; P.clips.push(b); ids.push(c.id, b.id);
    }
    S.clips = new Set(ids);
  });
}
/* Rename a track in place. */
function renameTrack(id) {
  const t = P.tracks.find((x) => x.id === id), el = $(`#plHeads [data-th="${id}"] .tn`); if (!t || !el) return;
  const inp = document.createElement('input'); inp.className = 'tn-in'; inp.value = t.name; inp.maxLength = 40;
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const fin = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== t.name) edit(() => { t.name = v; }); else renderPlaylist(); };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
}

function plPoint(e) {
  const r = $('#plGrid').getBoundingClientRect();
  return { step: Math.max(0, (e.clientX - r.left) / PL.sw), ti: clamp(Math.floor((e.clientY - r.top) / PL.th), 0, P.tracks.length - 1) };
}
const trackIdx = (c) => P.tracks.findIndex((t) => t.id === c.track);
const selClips = () => P.clips.filter((c) => S.clips.has(c.id));
function ensureTracks(n) { while (P.tracks.length < n) P.tracks.push({ id: uid(), name: `Track ${P.tracks.length + 1}`, mute: false, solo: false }); }

/* Row height: Alt+wheel or Alt+drag. */
function setTrackH(th) {
  th = Math.round(clamp(th, 24, 120)); if (th === PL.th) return;
  PL.th = th; UI.thpl = th; saveUI(); renderPlaylist();
}

/* ---------- PlayTable clipboard and keys (like the piano roll) ---------- */
let PLCLIP = null; // { items: [{ dt, ds, clip }], span, from, ti0 }
function copyClips() {
  const sel = selClips(); if (!sel.length) return false;
  const from = Math.min(...sel.map((c) => c.start)), to = Math.max(...sel.map((c) => c.start + c.len)), ti0 = Math.min(...sel.map(trackIdx));
  PLCLIP = { items: sel.map((c) => ({ dt: trackIdx(c) - ti0, clip: JSON.parse(JSON.stringify(c)), ds: c.start - from })), span: to - from, from, ti0 };
  return true;
}
function pasteClips(at, ti) {
  if (!PLCLIP) return;
  edit(() => {
    ensureTracks(ti + Math.max(...PLCLIP.items.map((x) => x.dt)) + 1);
    S.clips = new Set();
    for (const x of PLCLIP.items) {
      if (x.clip.audio ? !chById(x.clip.audio) : !patById(x.clip.pattern)) continue;
      const c = { ...x.clip, id: uid(), track: P.tracks[ti + x.dt].id, start: tk(at + x.ds) };
      P.clips.push(c); S.clips.add(c.id); S.clip = c.id;
    }
  });
}
function deleteClips(ids) { const del = new Set(ids); if (!del.size) return; edit(() => { P.clips = P.clips.filter((c) => !del.has(c.id)); S.clips = new Set(); S.clip = null; }); }
function playlistKey(e) {
  if (S.focus !== 'pl' || !UI.pl) return false;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), bar = 16;
  const after = () => PLCLIP.from + Math.ceil(PLCLIP.span / bar) * bar;
  if (mod && k === 'a') { S.clips = new Set(P.clips.map((c) => c.id)); renderPlaylist(); return true; }
  if (mod && k === 'c') { if (copyClips()) toast(`Copied ${PLCLIP.items.length} clip${PLCLIP.items.length > 1 ? 's' : ''}.`); return true; }
  if (mod && k === 'x') { if (copyClips()) deleteClips([...S.clips]); return true; }
  if (mod && k === 'v') {
    if (!PLCLIP) return true;
    if (PL.mouse) pasteClips(gridDown(PL.mouse.step, PL.place), PL.mouse.ti); else pasteClips(after(), PLCLIP.ti0);
    return true;
  }
  if (mod && k === 'd') { if (copyClips()) pasteClips(after(), PLCLIP.ti0); return true; }
  if (mod && k === 'b') { if (copyClips()) pasteClips(tk(PLCLIP.from + PLCLIP.span), PLCLIP.ti0); return true; } // right behind, whatever its length
  if (mod && k === 'e') { splitClips(); return true; }
  if (mod) return false;
  if (k === 'm' && S.clips.size) { muteClips(); return true; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.clips.size) { deleteClips([...S.clips]); return true; }
  if (e.key === 'Escape' && S.clips.size) { S.clips = new Set(); renderPlaylist(); return true; }
  const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (mv && S.clips.size) {
    const sel = selClips(), ds = mv[0] * (e.shiftKey ? bar : PL.snap), dt = mv[1];
    if (sel.some((c) => c.start + ds < 0 || trackIdx(c) + dt < 0)) return true;
    edit(() => { ensureTracks(Math.max(...sel.map(trackIdx)) + dt + 1); sel.forEach((c) => { const ti = trackIdx(c) + dt; c.start = tk(c.start + ds); c.track = P.tracks[ti].id; }); });
    return true;
  }
  return false;
}

/* Drag on empty space: select the clips inside the rectangle (Shift adds). A click without moving places a clip. */
function plMarquee(e) {
  const g = $('#plGrid'), r = g.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top, box = $('#plMarq');
  const base = e.shiftKey ? new Set(S.clips) : new Set();
  drag(e, (dx, dy) => {
    const L = Math.min(x0, x0 + dx), T = Math.min(y0, y0 + dy), W = Math.abs(dx), H = Math.abs(dy);
    Object.assign(box.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' }); box.hidden = false;
    S.clips = new Set(base);
    for (const c of P.clips) { const ti = trackIdx(c), cx = c.start * PL.sw, cy = ti * PL.th; if (ti >= 0 && cx < L + W && cx + c.len * PL.sw > L && cy < T + H && cy + PL.th > T) S.clips.add(c.id); }
    $$('#plGrid .clip').forEach((el) => el.classList.toggle('sel', S.clips.has(el.dataset.clip)));
  }, (moved) => {
    box.hidden = true;
    if (!moved) addClipAt(e);
  });
}
function addClipAt(e) {
  const pt = curPat(); if (!pt) return;
  const { step, ti } = plPoint(e);
  edit(() => { const c = { id: uid(), track: P.tracks[ti].id, pattern: pt.id, start: gridDown(step, PL.place), len: patLen(pt) }; P.clips.push(c); S.clip = c.id; S.clips = new Set(stBar.finger(e) ? [] : [c.id]); S.sel.clear(); });
}

function initPlaylist() {
  if (UI.thpl) PL.th = clamp(+UI.thpl, 24, 120);
  $('#pats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pat]');
    if (b && stBar.phone && b.dataset.pat === S.pat) { patternMenu(b, S.pat); return; }
    if (b) { if (dbl('pat' + b.dataset.pat)) { openItem('pattern', b.dataset.pat); return; } S.pat = b.dataset.pat; S.sel.clear(); renderPatterns(); renderPiano(); return; }
    if (e.target.closest('#bAddPat')) edit(() => {
      const n = P.patterns.length + 1, pt = { id: uid(), name: `Pattern ${n}`, color: PALETTE[(n + 2) % PALETTE.length], notes: {} };
      P.patterns.push(pt); S.pat = pt.id;
    });
  });

  const g = $('#plGrid');
  g.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    S.focus = 'pl';
    const hit = e.target.closest('[data-clip]');
    if (stBar.finger(e) && !(hit && S.clips.has(hit.dataset.clip))) { // a finger scrolls; a tap picks a clip, lets go of it, or places the pattern
      stBar.tap(e, () => {
        const c = hit && P.clips.find((x) => x.id === hit.dataset.clip);
        if (c) { dbl('clip' + c.id); S.clips = new Set([c.id]); S.clip = c.id; S.sel.clear(); if (c.audio) S.ch = c.audio; else S.pat = c.pattern; renderPlaylist(); renderPiano(); }
        else if (S.clips.size) { S.clips = new Set(); S.clip = null; renderPlaylist(); }
        else addClipAt(e);
      });
      return;
    }
    e.preventDefault();
    const el = e.target.closest('[data-clip]');
    if (e.altKey && !el) { // Alt+drag on the table: row height
      const th0 = PL.th, rows = Math.max(1, plPoint(e).ti + 1);
      drag(e, (dx, dy) => setTrackH(th0 + dy / rows));
      return;
    }
    if (!el) { plMarquee(e); return; }
    const c = P.clips.find((x) => x.id === el.dataset.clip); if (!c) return;
    const finger = stBar.finger(e), open = () => { if (c.audio) { openChannel(c.audio); return; } S.pat = c.pattern; UI.pr = true; setMode('pattern'); saveUI(); applyLayout(); renderAll(); };
    if (e.target.closest('[data-cm]')) { if (!S.clips.has(c.id)) { S.clips = new Set([c.id]); S.clip = c.id; renderPlaylist(); } clipMenu($(`#plGrid [data-clip="${c.id}"] [data-cm]`), c.id); return; }
    if (!finger && dbl('clip' + c.id)) { open(); return; }
    const mod = e.ctrlKey || e.metaKey, slip = mod && e.shiftKey;
    if (mod && !slip) { if (S.clips.has(c.id)) S.clips.delete(c.id); else S.clips.add(c.id); S.clip = c.id; renderPlaylist(); return; }
    const was = S.clips.has(c.id);
    if (e.shiftKey && !slip) S.clips.add(c.id); else if (!was) S.clips = new Set([c.id]);
    S.clip = c.id; S.sel.clear(); if (c.audio) S.ch = c.audio; else S.pat = c.pattern;
    const side = e.target.classList.contains('rs') ? 'end' : e.target.classList.contains('ls') ? 'start' : '';
    beginEdit(); if (!finger) { renderPlaylist(); renderPiano(); }
    if (slip || side) { trimClips(e, c, slip ? 'slip' : side === 'end' && e.shiftKey && c.audio ? 'fit' : side); return; }
    let sel = selClips();
    const s0 = new Map(sel.map((x) => [x.id, x.start])), t0 = new Map(sel.map((x) => [x.id, trackIdx(x)])), roll = scroller($('#plScroll'));
    const minS = Math.min(...s0.values()), minT = Math.min(...t0.values());
    let copied = !e.shiftKey;
    drag(e, (dx, dy, ev) => {
      if (!copied) { copied = true; P.clips.push(...sel.map((x) => ({ ...x, id: uid() }))); } // Shift+drag: what you hold is the copy
      const [sx, sy] = roll(ev), from = s0.get(c.id), ds = Math.max(-minS, toGrid(from + (dx + sx) / PL.sw, plGrid(ev)) - from), dt = Math.max(-minT, Math.round((dy + sy) / PL.th));
      ensureTracks(Math.max(...t0.values()) + dt + 1);
      sel.forEach((x) => { x.start = tk(s0.get(x.id) + ds); x.track = P.tracks[t0.get(x.id) + dt].id; });
      renderPlaylist();
    }, (moved) => {
      endEdit();
      if (finger && !moved && dbl('clip' + c.id)) { open(); return; }
      if (!moved && was && !e.shiftKey && S.clips.size > 1) S.clips = new Set([c.id]); // click inside a group: keep just this one
      renderPlaylist();
    });
  });
  g.addEventListener('pointermove', (e) => { PL.mouse = plPoint(e); });
  g.addEventListener('pointerleave', () => { PL.mouse = null; });
  g.addEventListener('contextmenu', (e) => e.preventDefault());
  // right button: delete the clip, or every clip it is dragged over
  g.addEventListener('pointerdown', (e) => { if (e.button === 2 && !stBar.finger(e)) { S.focus = 'pl'; rubOut(e, '#plGrid [data-clip]', (el) => { P.clips = P.clips.filter((c) => c.id !== el.dataset.clip); S.clips.delete(el.dataset.clip); renderPlaylist(); }); } });
  $('#plScroll').addEventListener('wheel', (e) => {
    if (e.altKey) { e.preventDefault(); setTrackH(PL.th * ((e.deltaY || e.deltaX) < 0 ? 1.15 : 1 / 1.15)); return; }
    if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault();
    const box = $('#plScroll'), r = box.getBoundingClientRect(), hw = plHW(), step = (e.clientX - r.left - hw + box.scrollLeft) / PL.sw;
    plZoom(PL.sw * wheelZoom(e), step, e.clientX - r.left - hw);
  }, { passive: false });
  // sound files dropped on the table become audio clips
  const sc = $('#plScroll'), accepts = (dt) => [...dt.types].some((t) => t === 'Files' || t === FP_MIME);
  sc.addEventListener('dragover', (e) => { if (!accepts(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; $('#pl').classList.add('drop'); });
  sc.addEventListener('dragleave', (e) => { if (!sc.contains(e.relatedTarget)) $('#pl').classList.remove('drop'); });
  sc.addEventListener('drop', (e) => {
    $('#pl').classList.remove('drop'); if (!accepts(e.dataTransfer)) return; e.preventDefault();
    if (dropHasMel(e.dataTransfer)) { toast('Drop melody files on the piano panel.'); return; }
    S.focus = 'pl'; dropAudioOnPlaylist(e);
  });
  // keep the table filling the panel when it is resized (gutter, window, panels toggled)
  let rq = 0;
  new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { if (P && UI.pl && !$('#editor').hidden) renderPlaylist(); }); }).observe($('#plScroll'));
  $('#plRuler').addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = $('#plRuler').getBoundingClientRect(), bar = (x) => Math.max(0, Math.floor((x - r.left) / PL.sw / 16) * 16);
    if (e.target.closest('.loopband') && dbl('loopband')) { edit(() => { P.loop.on = !P.loop.on; }); restartIfPlaying(); return; }
    const a0 = bar(e.clientX), prev = P.loop ? { ...P.loop } : null;
    drag(e, (dx, dy, ev) => {
      const b0 = bar(ev.clientX), a = Math.min(a0, b0), b = Math.max(a0, b0) + 16;
      P.loop = { a, b, on: true }; renderPlaylist(); renderTransport();
    }, (moved) => {
      if (moved) { const v = P.loop; P.loop = prev; edit(() => { P.loop = v; }); restartIfPlaying(); return; }
      PB.cursor = a0;
      if (PB.on) { stop(); setMode('song'); play(); } else drawPlayhead();
    });
  });
  $('#bPlSnap').addEventListener('click', (e) => {
    if ($('#plugMenu')) { closePlugMenu(); return; }
    popMenu(e.currentTarget, 'Playlist snap', PLSNAPS, (v) => { UI.plSnap = v; saveUI(); renderPlSnap(); renderPlaylist(); });
  });
  const mid = (f) => () => { const box = $('#plScroll'), at = PB.on || PB.cursor ? (playPos() ?? PB.cursor) : null, w = box.clientWidth - plHW(), x = at != null && at * PL.sw >= box.scrollLeft && at * PL.sw <= box.scrollLeft + w ? at * PL.sw - box.scrollLeft : Math.min(w / 2, box.scrollLeft ? w : 0); plZoom(PL.sw * f, (box.scrollLeft + x) / PL.sw, x); };
  $('#bPlOut').addEventListener('click', mid(1 / 1.35)); $('#bPlIn').addEventListener('click', mid(1.35));
  renderPlSnap();
  $('#plHeads').addEventListener('pointerdown', (e) => { if (e.button === 0 && !stBar.phone && !e.target.closest('button, input')) trackDrag(e); });
  $('#plHeads').addEventListener('contextmenu', (e) => { const th = e.target.closest('[data-th], [data-tmute]'); if (!th) return; e.preventDefault(); trackMenu(th, th.dataset.th || th.dataset.tmute); });
  $('#plHeads').addEventListener('click', (e) => {
    const m = e.target.closest('[data-tmute]'), so = e.target.closest('[data-tsolo]');
    if (m) { edit(() => { const t = P.tracks.find((x) => x.id === m.dataset.tmute); t.mute = !t.mute; }); return; }
    if (so) { edit(() => { const t = P.tracks.find((x) => x.id === so.dataset.tsolo); t.solo = !t.solo; }); return; }
    const th = e.target.closest('[data-th]'); if (th && e.target.closest('.tn') && dbl('th' + th.dataset.th)) renameTrack(th.dataset.th);
  });
}
/* Zoom to sw pixels per step, keeping song position `step` at x pixels from the left of the table. */
function plZoom(sw, step, x) {
  sw = +clamp(sw, PL.min, PL.max).toFixed(3); if (sw === PL.sw) return;
  PL.sw = sw; UI.zpl = sw; saveUI(); renderPlaylist(); $('#plScroll').scrollLeft = step * sw - x;
}
/* One wheel notch is 15%; a trackpad pinch sends many small ones, each worth as much as the fingers moved. */
function wheelZoom(e) { const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); return Math.exp(clamp(-d * 0.01, -0.14, 0.14)); }
/* A drag that reaches the edge of a scrolled box keeps going: scrolls it and returns how far it has scrolled since the drag began. */
function scroller(box) {
  const x0 = box.scrollLeft, y0 = box.scrollTop;
  return (ev) => {
    const r = box.getBoundingClientRect(), m = 24, by = (v, a, b) => (v < a + m ? v - a - m : v > b - m ? v - b + m : 0);
    box.scrollLeft += clamp(by(ev.clientX, r.left + (box.id === 'plScroll' ? plHW() : 0), r.right), -40, 40); box.scrollTop += clamp(by(ev.clientY, r.top, r.bottom), -30, 30);
    return [box.scrollLeft - x0, box.scrollTop - y0];
  };
}
/* Right button held: rub out what it touches, as one undo step. */
function rubOut(e, sel, del) {
  const at = (ev) => { const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(sel); if (el) del(el); };
  beginEdit(); at(e); drag(e, (dx, dy, ev) => at(ev), () => { endEdit(); renderAll(); });
}
/* Pull one end of the picked clips, or (slip) move what is inside them. mode: start | end | slip | fit (stretch a sound). */
function trimClips(e, c, mode) {
  const sel = mode === 'fit' ? [c] : selClips(), o = new Map(sel.map((x) => [x.id, { ...x, off: x.off || 0 }])), me = o.get(c.id), roll = scroller($('#plScroll'));
  const fileOf = (x) => { const s = x.audio && chById(x.audio)?.sample, b = s && AU.bufs.get(s.key); return x.fit || (b ? b.duration / stepSec() : 0); };
  const wrap = (x, off) => { if (x.audio) return Math.max(0, tk(off)); const L = patLen(patById(x.pattern)); return tk(((off % L) + L) % L); };
  const fit0 = fileOf(c);
  drag(e, (dx, dy, ev) => {
    const g = plGrid(ev), m = Math.min(g, 1), d0 = (dx + roll(ev)[0]) / PL.sw;
    if (mode === 'end') { const d = toGrid(me.start + me.len + d0, g) - me.start - me.len; for (const x of sel) x.len = tk(Math.max(m, o.get(x.id).len + d)); }
    else if (mode === 'fit') {
      const len = tk(clamp(toGrid(me.start + me.len + d0, g) - me.start, m, me.len * 8)), k = len / me.len;
      if (fit0) { c.len = len; c.fit = fit0 * k; c.off = tk(me.off * k); }
    } else if (mode === 'start') {
      let d = toGrid(me.start + d0, g) - me.start;
      for (const x of sel) { const q = o.get(x.id); d = clamp(d, Math.max(-q.start, x.audio ? -q.off : -Infinity), Math.max(0, q.len - m)); }
      for (const x of sel) { const q = o.get(x.id); x.start = tk(q.start + d); x.len = tk(q.len - d); x.off = wrap(x, q.off + d); }
    } else { const d = toGrid(d0, g); for (const x of sel) { const q = o.get(x.id), f = fileOf(x); x.off = wrap(x, f ? Math.min(q.off - d, f - m) : q.off - d); } }
    renderPlaylist();
  }, () => { endEdit(); renderPlaylist(); renderPiano(); });
}

/* ---------- clips: the menu on the name bar ---------- */
function muteClips() { const sel = selClips(), on = sel.some((c) => !c.mute); edit(() => sel.forEach((c) => { if (on) c.mute = true; else delete c.mute; })); }
/* A pattern of its own for the picked clips, so changing it leaves the other clips alone. */
function uniqueClips() {
  const sel = selClips().filter((c) => !c.audio); if (!sel.length) return;
  edit(() => { const made = new Map(); for (const c of sel) { if (!made.has(c.pattern)) made.set(c.pattern, copyOfPattern(c.pattern)); c.pattern = made.get(c.pattern).id; S.pat = c.pattern; } S.sel.clear(); });
  toast(`Now it plays ${curPat().name}.`);
}
/* A loop recorded at another tempo: stretched so that it lasts whole bars here. Its name often says its own tempo. */
function fitClips() {
  const sel = selClips().filter((c) => c.audio); if (!sel.length) return;
  edit(() => sel.forEach((c) => {
    const ch = chById(c.audio), buf = ch && ch.sample && AU.bufs.get(ch.sample.key); if (!buf) return;
    const bpm = +(/(?:^|[^\d])(\d{2,3})(?:\.\d+)? ?bpm/i.exec(ch.sample.name) || [])[1], own = buf.duration / stepSec(), at = bpm >= 40 && bpm <= 300 ? buf.duration * bpm / 15 : own;
    const g = at >= 12 ? 16 : at >= 3 ? 4 : 1, was = c.fit || own; c.fit = Math.max(g, Math.round(at / g) * g);
    c.off = tk((c.off || 0) * c.fit / was); c.len = tk(Math.max(1, Math.abs(c.len - was) < 16 ? c.fit - c.off : c.len * c.fit / was));
  }));
  restartIfPlaying();
}
function unfitClips() { const sel = selClips().filter((c) => c.fit); edit(() => sel.forEach((c) => { const buf = AU.bufs.get(chById(c.audio)?.sample?.key), k = buf ? buf.duration / stepSec() / c.fit : 1; c.len = tk(Math.max(1, c.len * k)); c.off = tk((c.off || 0) * k); delete c.fit; })); restartIfPlaying(); }
function clipMenu(btn, id) {
  const c = P.clips.find((x) => x.id === id); if (!c || !btn) return;
  popMenu(btn, c.audio ? chById(c.audio)?.name || 'Clip' : patById(c.pattern).name, [
    { id: 'open', letter: 'O', name: 'Open', desc: c.audio ? 'The sound’s channel' : 'Edit the pattern' },
    c.audio ? { id: 'fit', letter: 'F', name: 'Fit to tempo', desc: 'Whole bars at this BPM, same pitch' } : { id: 'unique', letter: 'U', name: 'Make unique', desc: 'Its own copy of the pattern' },
    ...(c.fit ? [{ id: 'unfit', letter: '1:1', name: 'Original speed', desc: 'Undo the stretch' }] : []),
    { id: 'mute', letter: 'M', name: c.mute ? 'Unmute' : 'Mute', desc: 'M' },
    { id: 'dup', letter: 'B', name: 'Repeat', desc: 'Ctrl+B' },
    { id: 'delete', letter: 'X', name: 'Delete', desc: 'Delete key' },
  ], (a) => {
    if (a === 'open') { if (c.audio) openChannel(c.audio); else { S.pat = c.pattern; UI.pr = true; saveUI(); applyLayout(); renderAll(); } }
    else if (a === 'fit') fitClips(); else if (a === 'unfit') unfitClips(); else if (a === 'unique') uniqueClips(); else if (a === 'mute') muteClips();
    else if (a === 'dup') { if (copyClips()) pasteClips(tk(PLCLIP.from + PLCLIP.span), PLCLIP.ti0); } else deleteClips([...S.clips]);
  });
}

/* ---------- tracks: drag a name up or down, or right-click it ---------- */
const newTrack = () => ({ id: uid(), name: uniqueName(`Track ${P.tracks.length + 1}`, P.tracks), mute: false, solo: false });
function moveTrack(from, to) { if (to < 0 || from === to) return; edit(() => { const [t] = P.tracks.splice(from, 1); P.tracks.splice(to, 0, t); }); }
function trackDrag(e) {
  const th = e.target.closest('[data-th]'); if (!th) return;
  const from = P.tracks.findIndex((t) => t.id === th.dataset.th), top = $('#plHeads').querySelector('.th'), roll = scroller($('#plScroll')); let to = from;
  drag(e, (dx, dy, ev) => {
    roll(ev); to = clamp(Math.round((ev.clientY - top.getBoundingClientRect().top) / PL.th), 0, P.tracks.length);
    document.body.style.cursor = 'grabbing'; th.classList.add('lift');
    $$('#plHeads .th').forEach((x, i, all) => { x.classList.toggle('ins', i === to); x.classList.toggle('ins-end', to === all.length && i === to - 1); });
  }, (moved) => { document.body.style.cursor = ''; if (moved) { moveTrack(from, to > from ? to - 1 : to); renderPlaylist(); } });
}
function trackMenu(btn, id) {
  const i = P.tracks.findIndex((t) => t.id === id), t = P.tracks[i], has = P.clips.some((c) => c.track === id); if (!t) return;
  popMenu(btn, t.name, [
    { id: 'up', letter: '↑', name: 'Move up', desc: 'With its clips' }, { id: 'down', letter: '↓', name: 'Move down', desc: 'With its clips' },
    { id: 'add', letter: '+', name: 'Insert track', desc: 'Above this one' }, { id: 'clone', letter: 'D', name: 'Clone', desc: 'Track and clips' },
    ...(stBar.phone ? [] : [{ id: 'rename', letter: 'R', name: 'Rename', desc: 'Double-click the name' }]),
    ...(has ? [{ id: 'clear', letter: '0', name: 'Clear', desc: 'Remove its clips' }] : []), { id: 'delete', letter: 'X', name: 'Delete', desc: 'Track and clips' },
  ], (a) => {
    if (a === 'up') moveTrack(i, i - 1); else if (a === 'down') { if (i < P.tracks.length - 1) moveTrack(i, i + 1); }
    else if (a === 'add') edit(() => P.tracks.splice(i, 0, newTrack()));
    else if (a === 'rename') renameTrack(id);
    else if (a === 'clone') edit(() => { const n = { ...t, id: uid(), name: uniqueName(t.name, P.tracks) }; P.tracks.splice(i + 1, 0, n); P.clips.push(...P.clips.filter((c) => c.track === id).map((c) => ({ ...c, id: uid(), track: n.id }))); });
    else edit(() => { P.clips = P.clips.filter((c) => c.track !== id); S.clips = new Set(); S.clip = null; if (a === 'delete' && P.tracks.length > 1) P.tracks.splice(i, 1); });
  });
}
function renderPlSnap() { $('#bPlSnap').innerHTML = `${IC.wave}<span>${PLSNAPS.find((x) => x.id === String(UI.plSnap || 'auto'))?.name || 'Auto'}</span><span class="caret"></span>`; }
function restartIfPlaying() { if (PB.on && PB.pm === 'song') { stop(); play(); } }

function drawPlaylistHead() {
  const ph = $('#plPh'); if (!ph) return;
  const pos = PB.on && PB.pm === 'song' ? playPos() : (!PB.on && PB.cursor ? PB.cursor : null);
  if (pos == null) { ph.hidden = true; return; }
  ph.hidden = false; ph.style.left = pos * PL.sw + 'px'; ph.style.opacity = PB.on ? 1 : 0.45;
}
