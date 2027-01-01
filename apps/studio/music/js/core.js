'use strict';
/* EP Music — shared state, storage, model. Classic scripts share one global scope:
   core → audio → playlist → piano → main. Time unit everywhere is a step (a 16th note). */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* Positions and lengths are steps, down to 1/24 of one (1/96 of a beat): fine enough for triplets and free edges. */
const TICK = 1 / 24, tk = (x) => Math.round(x * 24) / 24, EPS = 1e-4;
/* The nearest / the previous line of a grid of g steps. */
const toGrid = (x, g) => tk(Math.round(x / g) * g), gridDown = (x, g) => tk(Math.floor(x / g + EPS) * g);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (sec) => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
/* Fill a toolbar button from the bottom while something renders: f = 0..1, null clears. */
function btnProg(el, f) {
  if (!el) return;
  if (f == null) { el.classList.remove('prog', 'hi'); el.style.removeProperty('--p'); el.removeAttribute('aria-busy'); return; }
  el.classList.add('prog'); el.classList.toggle('hi', f >= 0.55); el.style.setProperty('--p', `${(clamp(f, 0, 1) * 100).toFixed(1)}%`); el.setAttribute('aria-busy', 'true');
}
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

/* Drag helper: calls move(dx, dy, ev) while the pointer is down, then up(moved). */
function drag(e, move, up) {
  const x0 = e.clientX, y0 = e.clientY; let moved = false;
  const mv = (ev) => { if (stBar.multi()) return; if (ev.pointerType === 'mouse' && ev.buttons === 0) { end(ev); return; } // let go outside the window
    const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return; moved = true; DBL.k = ''; move(dx, dy, ev); }; // two quick drags are not a double-click
  const end = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); up && up(moved, ev); };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  // what was touched may be redrawn during the drag; the box around it keeps getting the events
  if (e.pointerType === 'touch' && e.currentTarget && e.currentTarget.setPointerCapture) try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
}

/* Double-click/tap that survives re-rendering: true when the same key is hit twice within 400ms. */
let DBL = { k: '', t: 0 };
const dbl = (key) => { const now = performance.now(), hit = key === DBL.k && now - DBL.t < 400; DBL = { k: hit ? '' : key, t: now }; return hit; };

const svg = (body, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const IC = {
  play: svg('<path d="M7 4.5v15l12-7.5z"/>', 'i f'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5"/>', 'i f'),
  wave: svg('<path d="M3 12h1M6 9v6M9 5v14M12 8v8M15 3v18M18 9v6M21 12h0"/>'),
  piano: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 13.5V20M15 13.5V20"/><path d="M7.3 4h3.4v9.5H7.3zM13.3 4h3.4v9.5h-3.4z" fill="currentColor" stroke-linejoin="round"/>'),
  folder: svg('<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10.5h18"/>'),
  download: svg('<path d="M12 3v12M7 10l5 5 5-5M4 20h16" stroke-width="2.2"/>'),
  gear: svg('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  openDir: svg('<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v6M9 14h6"/>'),
  more: svg('<path d="M7 10l5 5 5-5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  rec: svg('<circle cx="12" cy="12" r="7"/>', 'i f'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
  metro: svg('<path d="M9 3h6l4 18H5z"/><path d="M12 15l5-9"/><path d="M7.5 15h9"/>'),
  loop: svg('<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.6v.3"/><path d="M12 16.8h.01"/>'),
  keys: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
  notes: svg('<path d="M8.5 17.5V5l8-1.5v5"/><circle cx="6" cy="17.5" r="2.5"/><path d="M17 12.5V20M13.8 17l3.2 3.2 3.2-3.2"/>'),
  tools: svg('<path d="M4 20l7-7M14.5 4.5a4 4 0 0 0 5 5l-2.5 2.5-5-5z"/><path d="M4 4l5 5M3 8l5-5"/>'),
  grid: svg('<path d="M4 4h16v16H4zM4 12h16M12 4v16M8 4v16M16 4v16"/>'),
  cut: svg('<path d="M12 3v18"/><path d="M9 6H4v12h5M15 6h5v12h-5"/>'),
  stretch: svg('<path d="M4 4v16M20 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>'),
  mute: svg('<path d="M4 9.5v5h4l5 4v-13l-5 4zM17 9.5l5 5M22 9.5l-5 5"/>'),
  selAll: svg('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.6"/><path d="M8.5 12.2l2.5 2.5 4.6-5"/>'),
  chord: svg('<rect x="4" y="4" width="9" height="4" rx="1"/><rect x="8" y="10" width="9" height="4" rx="1"/><rect x="11" y="16" width="9" height="4" rx="1"/>'),
};

const PALETTE = ['#cc0000', '#ffd966', '#93c47d', '#6fa8dc', '#8e7cc3', '#f6b26b', '#c27ba0', '#76a5af', '#e06666', '#45818e', '#999999', '#000000'];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (k) => NOTE_NAMES[k % 12] + (Math.floor(k / 12) - 1);
const isBlack = (k) => [1, 3, 6, 8, 10].includes(k % 12);

/* ================= IndexedDB (uploaded samples) ================= */
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((ok, bad) => {
    const r = indexedDB.open('epmusic', 2);
    r.onupgradeneeded = () => { for (const s of ['samples', 'handles']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((ok, bad) => {
      const t = db.transaction(store, mode); const req = fn(t.objectStore(store));
      t.oncomplete = () => ok(req && req.result); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error);
    });
  };
  return {
    get: (s, k) => run(s, 'readonly', (x) => x.get(k)),
    put: (s, k, v) => run(s, 'readwrite', (x) => x.put(v, k)),
    del: (s, k) => run(s, 'readwrite', (x) => x.delete(k)),
    keys: (s) => run(s, 'readonly', (x) => x.getAllKeys()),
  };
})();
const sampleKey = (f) => `${f.name}|${f.size}|${f.lastModified}`;
const sampleName = (key) => String(key).split('|')[0];
const AUDIO_EXT = /\.(wav|mp3|ogg|oga|flac|m4a|aac|aif|aiff|opus)$/i;
const isAudioFile = (f) => /^audio\//.test(f.type || '') || AUDIO_EXT.test(f.name || '');
const baseName = (n) => String(n).replace(/\.[^.]+$/, '');

/* ================= projects store (account Firestore or this browser) ================= */
const LKEY = 'epmusic-projects';
const localList = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch { return []; } };
const DATA_KEYS = ['channels', 'patterns', 'tracks', 'clips', 'master', 'swing', 'loop'];
const toDoc = (p) => ({ name: p.name, bpm: p.bpm, duration: p.duration || 0, updated: p.updated || Date.now(), data: JSON.stringify(Object.fromEntries(DATA_KEYS.map((k) => [k, p[k]]))) });
const fromDoc = (id, d) => { if (!d) return null; let x = {}; try { x = JSON.parse(d.data || '{}'); } catch {} return normalize({ id, name: d.name || 'No name', bpm: d.bpm || 140, duration: d.duration || 0, updated: d.updated || 0, ...x }); };
const store = {
  mode: 'local', col: null, list: [],
  async init(auth) {
    if (!auth) { this.list = localList().map(normalize); return; }
    this.mode = 'db'; this.col = auth.col('projects');
    try {
      const snap = await this.col.get();
      this.list = snap.docs.map((d) => fromDoc(d.id, d.data())).filter(Boolean);
      const local = localList().map(normalize);
      for (const p of local) if (!this.list.find((x) => x.id === p.id)) { await this.col.doc(p.id).set(toDoc(p)); this.list.push(p); }
      if (local.length) try { localStorage.removeItem(LKEY); } catch {}
    } catch (e) {
      console.error('load projects', e); this.mode = 'local'; this.list = localList().map(normalize);
      toast('Couldn’t reach your account. Saving in this browser.');
    }
  },
  local() { try { localStorage.setItem(LKEY, JSON.stringify(this.list)); } catch { toast('Couldn’t save in this browser.'); } },
  async save(p) {
    const i = this.list.findIndex((x) => x.id === p.id); if (i >= 0) this.list[i] = p; else this.list.push(p);
    if (this.mode === 'db') { try { await this.col.doc(p.id).set(toDoc(p)); } catch (e) { console.error('save', e); toast('Save failed. Check your connection.'); return false; } }
    else this.local();
    return true;
  },
  async remove(id) {
    this.list = this.list.filter((x) => x.id !== id);
    if (this.mode === 'db') { try { await this.col.doc(id).delete(); } catch (e) { console.error(e); } } else this.local();
  },
};

/* ================= model ================= */
let P = null; // open project
const S = { pat: null, ch: null, clip: null, clips: new Set(), sel: new Set(), focus: null }; // selection (not saved); sel = note indices of the current channel+pattern

function normalize(p) {
  p.bpm = clamp(Math.round(p.bpm || 140), 40, 300);
  p.channels = Array.isArray(p.channels) ? p.channels : [];
  p.patterns = Array.isArray(p.patterns) && p.patterns.length ? p.patterns : [{ id: uid(), name: 'Pattern 1', color: '#6fa8dc', notes: {} }];
  for (const pt of p.patterns) pt.notes = pt.notes && typeof pt.notes === 'object' ? pt.notes : {};
  p.tracks = Array.isArray(p.tracks) && p.tracks.length ? p.tracks : Array.from({ length: 8 }, (_, i) => ({ id: uid(), name: `Track ${i + 1}` }));
  for (const t of p.tracks) { t.mute = !!t.mute; t.solo = !!t.solo; }
  p.clips = (Array.isArray(p.clips) ? p.clips : []).filter(okAuto);
  for (const c of p.clips) c.off = Math.max(0, tk(c.off || 0));
  p.swing = clamp(Math.round(+p.swing || 0), 0, 100);
  p.loop = p.loop && isFinite(p.loop.a) && isFinite(p.loop.b) && p.loop.b > p.loop.a ? { a: Math.max(0, Math.round(p.loop.a)), b: Math.round(p.loop.b), on: p.loop.on !== false } : null;
  return normMix(p);
}
/* A channel plays one sound file (sample) or an official plugin (plugins.js). A drum channel (drums.js) is a sample channel
   that also knows its kind and knobs: drum { cat, tune, att, len }. Its sound comes from the official drums or a dropped file. */
const chan = (name, color, extra = {}) => ({ id: uid(), name, color, tonal: false, vol: 80, pan: 0, rev: 0, mute: false, solo: false, eq: { lo: 0, mid: 0, hi: 0 }, fx: [], sample: null, plugin: null, drum: null, ...extra });
const plugChan = (id, name, color) => chan(name, color, { tonal: true, plugin: newPlugin(id) });
const drumChan = (cat, color, extra = {}) => chan(cat, color, { tonal: cat === '808', drum: { cat, tune: 0, att: 0, len: 100 }, ...extra });
const N = (t, len = 1, key = 60, vel = 100) => ({ t, len, key, vel });
const stepSec = (bpm = P.bpm) => 60 / bpm / 4;
const patById = (id) => P.patterns.find((x) => x.id === id);
const chById = (id) => P.channels.find((x) => x.id === id);
function patLen(pt) {
  let end = 0;
  for (const k in pt.notes) for (const n of pt.notes[k]) end = Math.max(end, n.t + n.len);
  return Math.max(16, Math.ceil(end / 16) * 16);
}
/* A clip that shows a whole pattern keeps doing so (as in FL): when the pattern gets longer or shorter, so does the clip.
   One that was pulled to another length, or that has no room, stays as it is. */
const PLEN = new Map();
function notePats() { PLEN.clear(); for (const pt of P.patterns) PLEN.set(pt.id, patLen(pt)); }
function followPats() {
  for (const pt of P.patterns) {
    const was = PLEN.get(pt.id), now = patLen(pt); if (!was || was === now) continue;
    for (const c of P.clips) {
      if (c.pattern !== pt.id || c.off || Math.abs(c.len - was) > EPS) continue;
      if (now < was || !P.clips.some((x) => x !== c && x.track === c.track && x.start < c.start + now - EPS && x.start + x.len > c.start + was - EPS)) c.len = now;
    }
  }
  notePats();
}
const songEnd = (p = P) => p.clips.reduce((m, c) => Math.max(m, c.start + c.len), 0);
const curPat = () => patById(S.pat) || P.patterns[0];
const curCh = () => chById(S.ch) || P.channels[0] || null;

function newProject(kind) {
  const p = normalize({ id: uid(), name: 'No name', bpm: 140, updated: Date.now(), channels: [], patterns: null, tracks: null, clips: [] });
  const kick = drumChan('Kick', '#cc0000'), hat = drumChan('Hi Hat', '#ffd966'), snare = drumChan('Snare', '#93c47d'), inst = plugChan('piano', 'Piano', '#6fa8dc');
  if (kind === 'preset1' || kind === 'preset2') p.channels = [kick, hat, snare, inst];
  const P1 = p.patterns[0];
  if (kind === 'preset1') {
    // trap-ish: half-time snare, rolling hats, minor melody
    p.name = 'Preset 1'; p.bpm = 140;
    const b808 = drumChan('808', '#8e7cc3'); p.channels.push(b808);
    P1.name = 'Drums'; P1.color = '#6fa8dc';
    P1.notes[kick.id] = [0, 7, 10, 16, 23, 26, 28].map((t) => N(t));
    P1.notes[snare.id] = [8, 24].map((t) => N(t));
    P1.notes[hat.id] = [...Array.from({ length: 16 }, (_, i) => N(i * 2, 1, 60, i % 2 ? 70 : 100)), N(29, 1, 60, 70), N(31, 1, 60, 70)];
    P1.notes[b808.id] = [N(0, 6, 33), N(7, 3, 33), N(10, 6, 36), N(16, 6, 31), N(23, 3, 31), N(26, 6, 29)];
    const P2 = { id: uid(), name: 'Melody', color: '#cc0000', notes: {} };
    P2.notes[inst.id] = [N(0, 4, 69), N(4, 2, 72), N(6, 2, 76), N(8, 4, 74), N(12, 4, 72), N(16, 4, 69), N(20, 2, 67), N(22, 2, 64), N(24, 8, 65)];
    p.patterns.push(P2, { id: uid(), name: 'Pattern 3', color: '#93c47d', notes: {} });
    p.clips = [0, 32, 64, 96].map((s) => ({ id: uid(), track: p.tracks[0].id, pattern: P1.id, start: s, len: 32 }))
      .concat([32, 64, 96].map((s) => ({ id: uid(), track: p.tracks[1].id, pattern: P2.id, start: s, len: 32 })));
  } else if (kind === 'preset2') {
    // house: four on the floor, offbeat open hat, clap, chord stabs
    p.name = 'Preset 2'; p.bpm = 124;
    const clap = drumChan('Clap', '#f6b26b'), oh = drumChan('Open Hat', '#c27ba0');
    p.channels = [kick, clap, hat, oh, snare, inst];
    P1.name = 'Beat'; P1.color = '#6fa8dc';
    P1.notes[kick.id] = [0, 4, 8, 12].map((t) => N(t));
    P1.notes[clap.id] = [4, 12].map((t) => N(t));
    P1.notes[hat.id] = [1, 3, 5, 7, 9, 11, 13, 15].map((t) => N(t, 1, 60, 60));
    P1.notes[oh.id] = [2, 6, 10, 14].map((t) => N(t, 1, 60, 85));
    const P2 = { id: uid(), name: 'Chords', color: '#8e7cc3', notes: {} };
    const chord = (t, ks) => ks.map((k) => N(t, 2, k, 90));
    P2.notes[inst.id] = [...chord(2, [57, 60, 64]), ...chord(6, [57, 60, 64]), ...chord(10, [55, 59, 62]), ...chord(14, [55, 59, 62]),
      ...chord(18, [53, 57, 60]), ...chord(22, [53, 57, 60]), ...chord(26, [52, 55, 59]), ...chord(30, [52, 55, 59])];
    p.patterns.push(P2);
    p.clips = [0, 16, 32, 48, 64, 80, 96, 112].map((s) => ({ id: uid(), track: p.tracks[0].id, pattern: P1.id, start: s, len: 16 }))
      .concat([32, 64, 96].map((s) => ({ id: uid(), track: p.tracks[1].id, pattern: P2.id, start: s, len: 32 })));
  } else {
    p.name = 'No name';
  }
  p.duration = Math.round(songEnd(p) * stepSec(p.bpm) * 1000) / 1000;
  return p;
}

/* ================= undo + save ================= */
let undoS = [], redoS = [], pendingSnap = null, saveT = null;
const snap = () => JSON.stringify({ bpm: P.bpm, swing: P.swing, loop: P.loop, channels: P.channels, patterns: P.patterns, tracks: P.tracks, clips: P.clips, master: P.master });
function pushUndo(s) { undoS.push(s); if (undoS.length > 120) undoS.shift(); redoS = []; }
function edit(fn) { pushUndo(snap()); fn(); changed(); }
function beginEdit() { if (!pendingSnap) pendingSnap = snap(); }
function endEdit() { if (pendingSnap) { if (pendingSnap !== snap()) { pushUndo(pendingSnap); changed(); } pendingSnap = null; } }
function restore(s) { const o = JSON.parse(s); Object.assign(P, o); notePats(); S.sel.clear(); changed(); syncMixer(); }
function undo() { if (typeof NW !== 'undefined') closeNoteWin(true); endEdit(); if (!undoS.length) return; redoS.push(snap()); restore(undoS.pop()); }
function redo() { if (!redoS.length) return; undoS.push(snap()); restore(redoS.pop()); }
/* changed() re-renders (renderAll lives in main.js) and queues a save. */
function changed() { if (!patById(S.pat)) S.pat = P.patterns[0]?.id; if (!chById(S.ch)) S.ch = P.channels[0]?.id || null; followPats(); pruneAuto(); renderAll(); scheduleSave(); bounceSoon(); }
function scheduleSave() { stBar.state('saving'); clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
function saveNow() {
  clearTimeout(saveT); saveT = null; if (!P) return;
  P.updated = Date.now(); P.duration = Math.round(songEnd() * stepSec() * 1000) / 1000;
  store.save(JSON.parse(JSON.stringify(P))).then((ok) => { if (!saveT) stBar.state(!ok ? 'failed' : store.mode === 'db' ? 'saved' : 'local'); });
}
addEventListener('beforeunload', () => { if (saveT) saveNow(); });
