'use strict';
/* FL Studio's note tools with a window: Riff machine, Arpeggiate, Strum, Flam, Articulate, Quantize, Chop, Claw, Limit, Flip, Randomize,
   Scale levels, LFO. They work on the picked notes, or on every note of the instrument here. What you set is heard and seen at once;
   Enter keeps it, Esc puts everything back. A tool is { name, params, run(notes, params) => notes }: notes come sorted, as copies. */

const NW_TIME = [[8, '1/2'], [4, '1/4'], [2, '1/8'], [4 / 3, '1/8 T'], [1, '1/16'], [2 / 3, '1/16 T'], [0.5, '1/32'], [1 / 3, '1/32 T'], [0.25, '1/64']];
const rng = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pc = (v) => `${v}%`, plus = (v) => (v > 0 ? `+${v}` : `${v}`);
const R_ = (key, name, min, max, def, fmt = String, step = 1) => ({ key, name, min, max, def, fmt, step });
const O_ = (key, name, opts, def) => ({ key, name, opts, def });
const SEED = { key: 'seed', name: 'Roll again', seed: true, def: 1 };
const nvel = (v) => clamp(Math.round(v), 1, 127), nlen = (v) => Math.max(0.125, tk(v)), nt0 = (v) => Math.max(0, tk(v));
/* Notes that start together, low to high. */
function chordsOf(ns) { const m = new Map(); for (const n of ns) { const k = n.t.toFixed(3); if (!m.has(k)) m.set(k, []); m.get(k).push(n); } return [...m.values()].map((c) => c.sort((a, b) => a.key - b.key)); }
const ARPS = [['up', 'Up'], ['down', 'Down'], ['updown', 'Up and down'], ['downup', 'Down and up'], ['converge', 'Outside in'], ['random', 'Random']];
function arpOrder(keys, mode, r) {
  const d = [...keys].reverse();
  if (mode === 'down') return d;
  if (mode === 'updown') return keys.length > 2 ? [...keys, ...d.slice(1, -1)] : keys;
  if (mode === 'downup') return keys.length > 2 ? [...d, ...keys.slice(1, -1)] : d;
  if (mode === 'converge') { const a = [...keys], o = []; while (a.length) { o.push(a.shift()); if (a.length) o.push(a.pop()); } return o; }
  if (mode === 'random') return Array.from({ length: 16 }, () => keys[Math.floor(r() * keys.length)]);
  return keys;
}
const NWIN = {
  riff: {
    name: 'Riff machine', key: 'Alt E', desc: 'Writes a melody', fresh: true,
    params: () => [O_('root', 'Key', NOTE_NAMES.map((n, i) => [i, n]), scaleOn() ? keysCfg().root : 0), O_('scale', 'Scale', Object.keys(SCALES).map((k) => [k, SCALES[k].name]), scaleOn() ? keysCfg().mode : 'minor'), O_('bars', 'Length', [[1, '1 bar'], [2, '2 bars'], [4, '4 bars'], [8, '8 bars']], 4), R_('dens', 'Density', 10, 100, 50, pc), R_('leap', 'Leaps', 0, 100, 30, pc), R_('oct', 'Octave', -2, 2, 0, plus), O_('chords', 'Chords', [[0, 'Off'], [1, 'On']], 0), SEED],
    run(_, p) {
      const r = rng(p.seed), sc = SCALES[p.scale].iv, L = sc.length, drum = curCh() && !curCh().tonal, base = 60 + +p.root - (+p.root > 6 ? 12 : 0) + p.oct * 12, at = (d) => base + 12 * Math.floor(d / L) + sc[((d % L) + L) % L], out = [];
      const prog = (sc.includes(3) ? [[0, 5, 2, 6], [0, 3, 5, 4], [0, 5, 3, 4]] : [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 0, 4]])[Math.floor(r() * 3)];
      const beat = () => { const o = []; for (let t = 0; t < 16;) { const w = t % 4 === 0 ? 0.92 : t % 2 === 0 ? 0.25 + p.dens / 130 : p.dens / 190; if (r() < w) o.push(t); t += p.dens > 78 && r() < 0.5 ? 1 : r() < p.dens / 140 ? 1 : 2; } return o.length ? o : [0]; };
      const motif = beat(), steps = motif.map((t, i) => (i ? (r() < p.leap / 100 ? (r() < 0.5 ? -1 : 1) * (2 + Math.floor(r() * 3)) : [-1, 1, 1, -1, 0][Math.floor(r() * 5)]) : [0, 2, 4][Math.floor(r() * 3)])), other = beat();
      for (let b = 0; b < p.bars; b++) {
        const c = prog[b % 4], ts = b % 4 === 3 && p.bars > 1 ? other : motif; let d = c > 3 ? c - L : c;
        ts.forEach((t, i) => {
          d += b % 4 === 3 ? [-1, 1, -1, 2, -2][Math.floor(r() * 5)] : steps[i] + (b % 2 && i === ts.length - 1 ? 1 : 0); if (d > L + 2) d -= 3; if (d < -4) d += 3;
          if (t % 8 === 0) d = [c, c + 2, c + 4, c - L, c + 2 - L, c + 4 - L].sort((x, y) => Math.abs(x - d) - Math.abs(y - d))[0]; // strong beats land on the chord
          const last = b === p.bars - 1 && i === ts.length - 1, next = ts[i + 1] ?? 16; if (last) d = Math.round(d / L) * L;
          out.push(N(b * 16 + t, nlen(Math.min(next - t, 6) * (r() < 0.25 ? 0.5 : 1)), drum ? 60 : at(d), nvel((t % 8 === 0 ? 108 : t % 4 === 0 ? 98 : 84) + (r() - 0.5) * 14)));
        });
        if (+p.chords && !drum) for (const x of [0, 2, 4]) out.push(N(b * 16, 16, at((c > 3 ? c - L : c) + x) - 12, 74));
      }
      return out;
    },
  },
  arp: {
    name: 'Arpeggiate', key: 'Alt A', desc: 'Chords into running notes',
    params: () => [O_('mode', 'Pattern', ARPS, 'up'), O_('time', 'Speed', NW_TIME, 1), R_('gate', 'Length', 10, 200, 90, pc, 5), R_('oct', 'Octaves', 1, 4, 1), SEED],
    run(ns, p) {
      const r = rng(p.seed), out = [], T = +p.time;
      for (const c of chordsOf(ns)) {
        const keys = []; for (let o = 0; o < p.oct; o++) for (const n of c) if (!keys.includes(n.key + 12 * o) && n.key + 12 * o < PR.hi) keys.push(n.key + 12 * o); keys.sort((a, b) => a - b);
        const seq = arpOrder(keys, p.mode, r), len = Math.max(...c.map((n) => n.len)), v = c.reduce((s, n) => s + n.vel, 0) / c.length;
        for (let i = 0; i * T < len - EPS; i++) out.push(N(nt0(c[0].t + i * T), nlen((T * p.gate) / 100), seq[i % seq.length], nvel(v * (i % 4 ? 0.88 : 1))));
      }
      return out;
    },
  },
  strum: {
    name: 'Strum', key: 'Alt S', desc: 'Chord notes one after another, like a guitar',
    params: () => [O_('dir', 'Direction', [['up', 'Up'], ['down', 'Down'], ['alt', 'Alternate']], 'up'), R_('time', 'Time', 0, 400, 60, (v) => `${(v / 100).toFixed(2)} steps`, 5), R_('ten', 'Tension', -100, 100, 0, plus, 5), R_('vel', 'Velocity', -100, 100, 0, plus, 5), O_('ends', 'Ends', [['keep', 'Stay'], ['move', 'Move along']], 'keep')],
    run: (ns, p) => chordsOf(ns).flatMap((c, ci) => { const q = p.dir === 'down' || (p.dir === 'alt' && ci % 2) ? [...c].reverse() : c; return q.map((n, i) => { const f = q.length > 1 ? i / (q.length - 1) : 0, d = Math.min((p.time / 100) * f ** 2 ** (-p.ten / 60), p.ends === 'keep' ? Math.max(0, n.len - 0.125) : 1e9); return { ...n, t: nt0(n.t + d), len: nlen(p.ends === 'keep' ? n.len - d : n.len), vel: nvel(n.vel * (1 + ((f - 0.5) * p.vel) / 100)) }; }); }),
  },
  flam: {
    name: 'Flam', key: 'Alt F', desc: 'Quick extra hits before or after each note',
    params: () => [O_('side', 'Hits', [['before', 'Before'], ['after', 'After']], 'before'), R_('n', 'How many', 1, 4, 1), R_('time', 'Gap', 4, 100, 25, (v) => `${(v / 100).toFixed(2)} steps`), R_('vel', 'Velocity', 10, 100, 65, pc, 5)],
    run: (ns, p) => ns.flatMap((n) => { const g = tk(Math.max(TICK, p.time / 100)), s = p.side === 'before' ? -1 : 1, x = []; for (let i = 1; i <= p.n; i++) { const t = tk(n.t + s * i * g); if (t >= 0) x.push({ ...n, t, len: nlen(Math.min(g, n.len)), vel: nvel(n.vel * (p.vel / 100) ** i) }); } return [n, ...x]; }),
  },
  artic: {
    name: 'Articulate', key: 'Alt L', desc: 'Legato, portato, staccato',
    params: () => [O_('mode', 'Mode', [['next', 'Up to the next note'], ['own', 'Own length']], 'next'), R_('len', 'Length', 5, 150, 100, pc, 5), R_('vary', 'Variation', 0, 100, 0, pc, 5), SEED],
    run(ns, p) { const r = rng(p.seed), st = [...new Set(ns.map((n) => n.t))].sort((a, b) => a - b); return ns.map((n) => { const nx = st.find((t) => t > n.t + EPS), full = p.mode === 'next' && nx != null ? nx - n.t : n.len; return { ...n, len: nlen(full * (p.len / 100) * (1 - (r() * p.vary) / 100)) }; }); },
  },
  quant: {
    name: 'Quantize', key: 'Alt Q', desc: 'Pull notes to the grid',
    params: () => [O_('time', 'Grid', NW_TIME, NW_TIME.some(([t]) => t === prSnap()) ? prSnap() : 1), R_('amt', 'Strength', 0, 100, 100, pc, 5), R_('sw', 'Swing', 0, 100, 0, pc, 5), O_('len', 'Lengths', [[0, 'Keep'], [1, 'Quantize too']], 0)],
    run: (ns, p) => ns.map((n) => { const T = +p.time, k = Math.round(n.t / T), to = k * T + (k % 2 ? (T * p.sw) / 200 : 0), a = p.amt / 100; return { ...n, t: nt0(n.t + (to - n.t) * a), len: +p.len ? nlen(n.len + (Math.max(T, Math.round(n.len / T) * T) - n.len) * a) : n.len }; }),
  },
  chop: {
    name: 'Chop', key: 'Alt U', desc: 'Cut notes into rolls',
    params: () => [O_('time', 'Piece', NW_TIME, 0.5), R_('gate', 'Length', 10, 100, 100, pc, 5), R_('a', 'First', 10, 130, 100, pc, 5), R_('b', 'Last', 10, 130, 100, pc, 5), R_('acc', 'Speed up', -100, 100, 0, plus, 5)],
    run: (ns, p) => ns.flatMap((n) => { const T = +p.time, c = Math.max(1, Math.round(n.len / T)), at = (i) => (i / c) ** 2 ** (-p.acc / 100); return Array.from({ length: c }, (_, i) => { const a = at(i) * n.len, b = at(i + 1) * n.len; return { ...n, t: nt0(n.t + a), len: nlen(((b - a) * p.gate) / 100), vel: nvel((n.vel * (p.a + ((p.b - p.a) * i) / Math.max(1, c - 1))) / 100) }; }); }),
  },
  claw: {
    name: 'Claw machine', key: 'Alt W', desc: 'Drops every so many pieces and closes the gap',
    params: () => [O_('time', 'Piece', [[16, '1 bar'], ...NW_TIME.slice(0, 7)], 1), R_('every', 'Drop every', 2, 16, 4), R_('off', 'Start at', 1, 16, 4), O_('gap', 'Gap', [[1, 'Close'], [0, 'Leave empty']], 1)],
    run(ns, p) { const T = +p.time, a = Math.min(...ns.map((n) => n.t)), o = (p.off - 1) % p.every, gone = (k) => k % p.every === o; return ns.flatMap((n) => { const k = Math.floor((n.t - a) / T + EPS); if (gone(k)) return []; let before = 0; if (+p.gap) for (let i = 0; i < k; i++) if (gone(i)) before++; return [{ ...n, t: nt0(n.t - before * T) }]; }); },
  },
  limit: {
    name: 'Limit', key: 'Alt K', desc: 'Fold notes into a range',
    params: () => { const ks = toolNotes().map((n) => n.key), lo = Math.min(...ks), hi = Math.max(...ks); return [R_('lo', 'Lowest', PR.lo, PR.hi - 13, clamp(ks.length ? lo : 48, PR.lo, PR.hi - 13), noteName), R_('hi', 'Highest', PR.lo + 12, PR.hi - 1, clamp(ks.length ? Math.max(hi, lo + 12) : 72, PR.lo + 12, PR.hi - 1), noteName)]; }, fresh2: true,
    run: (ns, p) => { const hi = Math.max(p.hi, p.lo + 11); return ns.map((n) => { let k = n.key; while (k > hi) k -= 12; while (k < p.lo) k += 12; return { ...n, key: k }; }); },
  },
  flip: {
    name: 'Flip', key: 'Alt Y', desc: 'Upside down or back to front',
    params: () => [O_('v', 'Up and down', [[1, 'On'], [0, 'Off']], 1), O_('h', 'Back to front', [[1, 'On'], [0, 'Off']], 0)],
    run: (ns, p) => { const ks = ns.map((n) => n.key), sum = Math.min(...ks) + Math.max(...ks), a = Math.min(...ns.map((n) => n.t)), b = Math.max(...ns.map((n) => n.t + n.len)); return ns.map((n) => ({ ...n, key: +p.v ? (snapActive() ? toScale(sum - n.key) : sum - n.key) : n.key, t: +p.h ? nt0(a + b - n.t - n.len) : n.t })); },
  },
  random: {
    name: 'Randomize', key: 'Alt R', desc: 'Pitch, velocity, timing, length',
    params: () => [R_('key', 'Pitch', 0, 24, 0, (v) => `±${v}`), R_('vel', 'Velocity', 0, 100, 25, pc, 5), R_('t', 'Timing', 0, 100, 0, pc, 5), R_('len', 'Length', 0, 100, 0, pc, 5), SEED],
    run(ns, p) { const r = rng(p.seed), b = () => r() * 2 - 1; return ns.map((n) => { const [a, c, d, f] = [b(), b(), b(), b()], k = clamp(n.key + Math.round(a * p.key), PR.lo, PR.hi - 1); return { ...n, key: p.key && scaleOn() ? toScale(k) : k, vel: nvel(n.vel + c * p.vel * 0.9), t: nt0(n.t + (d * p.t) / 200), len: nlen(n.len * (1 + (f * p.len) / 125)) }; }); },
  },
  levels: {
    name: 'Scale levels', key: 'Alt X', desc: 'Louder, softer, more even, fades',
    params: () => [R_('mul', 'Amount', 0, 200, 100, pc, 5), R_('add', 'Offset', -64, 64, 0, plus), R_('a', 'Fade from', 0, 150, 100, pc, 5), R_('b', 'Fade to', 0, 150, 100, pc, 5)],
    run: (ns, p) => { const a = Math.min(...ns.map((n) => n.t)), w = Math.max(...ns.map((n) => n.t)) - a || 1, mid = ns.reduce((s, n) => s + n.vel, 0) / ns.length; return ns.map((n) => ({ ...n, vel: nvel(((mid + ((n.vel - mid) * p.mul) / 100 + p.add) * (p.a + ((p.b - p.a) * (n.t - a)) / w)) / 100) })); },
  },
  lfo: {
    name: 'LFO', key: 'Alt O', desc: 'Velocity in waves',
    params: () => [O_('shape', 'Shape', [['sine', 'Sine'], ['tri', 'Triangle'], ['saw', 'Ramp up'], ['ramp', 'Ramp down'], ['sq', 'Square']], 'sine'), O_('time', 'One wave', [[64, '4 bars'], [32, '2 bars'], [16, '1 bar'], [8, '1/2'], [4, '1/4'], [2, '1/8']], 16), R_('amt', 'Amount', 0, 100, 50, pc, 5), R_('ph', 'Start', 0, 100, 0, pc, 5)],
    run: (ns, p) => ns.map((n) => { const x = (((n.t / +p.time + p.ph / 100) % 1) + 1) % 1, w = { sine: Math.sin(x * 2 * Math.PI), tri: 1 - 4 * Math.abs(((x + 0.25) % 1) - 0.5), saw: 2 * x - 1, ramp: 1 - 2 * x, sq: x < 0.5 ? 1 : -1 }[p.shape]; return { ...n, vel: nvel(n.vel + w * p.amt * 0.63) }; }),
  },
};

const NW = { id: null, p: null, defs: null, src: null, base: null, orig: null, picked: false, ch: null, pat: null };
function openNoteWin(id) {
  if (NW.id) closeNoteWin(true);
  const w = NWIN[id], ch = curCh(); if (!w || !P) return; if (!ch) { toast('Add a channel first.'); return; }
  if (!UI.pr || UI.tab !== 'piano') { UI.pr = true; UI.tab = 'piano'; saveUI(); applyLayout(); renderPiano(); }
  const ns = notesOf(ch), use = new Set(toolNotes()); if (!use.size && !w.fresh) { toast('No notes to change.'); return; }
  const keep = (UI.nw || {})[id] || {}, defs = w.params();
  Object.assign(NW, { id, defs, ch: ch.id, pat: curPat().id, picked: S.sel.size > 0, orig: ns, src: [...use].map((n) => ({ ...n, vel: n.vel ?? 100 })).sort((a, b) => a.t - b.t || a.key - b.key), base: w.fresh && !S.sel.size ? [] : ns.filter((n) => !use.has(n)) });
  NW.p = Object.fromEntries(defs.map((d) => [d.key, w.fresh2 || (w.fresh && (d.key === 'root' || d.key === 'scale')) || keep[d.key] == null ? d.def : keep[d.key]])); if (w.fresh) NW.p.seed = 1 + Math.floor(Math.random() * 1e6);
  endEdit(); beginEdit();
  const el = document.createElement('div'); el.id = 'nw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', w.name); el.tabIndex = -1; document.body.append(el);
  drawNoteWin(); const r = $('#pr').getBoundingClientRect(), h = el.offsetHeight;
  if (!stBar.phone) { el.style.left = `${clamp(r.right - el.offsetWidth - 14, 8, innerWidth - el.offsetWidth - 8)}px`; el.style.top = `${clamp(r.top - h - 8, 8, innerHeight - h - 8)}px`; }
  el.focus(); runNoteWin();
}
function drawNoteWin() {
  const w = NWIN[NW.id], one = (o) => (Array.isArray(o) ? o : [o, o]);
  $('#nw').innerHTML = `<div class="nw-h"><b>${w.name}</b><button class="nw-x" data-nw="cancel" aria-label="Cancel" title="Cancel (Esc)">${IC.x}</button></div>${NW.defs.map((d) => {
    const v = NW.p[d.key];
    if (d.seed) return '';
    if (d.opts) return `<label class="nw-r"><span>${d.name}</span><select data-np="${d.key}">${d.opts.map((o) => { const [x, l] = one(o); return `<option value="${x}"${String(x) === String(v) ? ' selected' : ''}>${l}</option>`; }).join('')}</select></label>`;
    return `<label class="nw-r"><span>${d.name}</span><input type="range" data-np="${d.key}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"><output>${d.fmt(v)}</output></label>`;
  }).join('')}<div class="nw-b">${NW.defs.some((d) => d.seed) ? '<button class="w-btn w-in small" data-nw="seed">Roll again</button>' : ''}<button class="w-btn w-in small" data-nw="reset">Reset</button><i></i><button class="w-btn w-primary small" data-nw="ok" title="Enter">Accept</button></div>`;
}
function runNoteWin() {
  const pt = patById(NW.pat), out = NWIN[NW.id].run(NW.src.map((n) => ({ ...n })), NW.p).filter((n) => n.key >= 0 && n.key < 128);
  pt.notes[NW.ch] = [...NW.base, ...out]; S.sel = new Set(NW.picked ? out.map((_, i) => NW.base.length + i) : []); IDX = null; renderNotes();
}
function closeNoteWin(ok) {
  if (!NW.id) return; const { id, pat, ch } = NW, el = $('#nw'); NW.id = null; if (el) el.remove();
  if (ok) { UI.nw = { ...(UI.nw || {}), [id]: NW.p }; saveUI(); endEdit(); renderAll(); return; }
  const pt = patById(pat); if (pt) pt.notes[ch] = NW.orig; S.sel.clear(); pendingSnap = null; IDX = null; renderAll();
}
function initNoteWin() {
  const on = (t, f) => document.addEventListener(t, (e) => { if (NW.id && e.target.closest?.('#nw')) f(e); });
  on('input', (e) => { const k = e.target.dataset.np, d = NW.defs.find((x) => x.key === k); if (!d) return; NW.p[k] = d.opts ? (typeof (Array.isArray(d.opts[0]) ? d.opts[0][0] : d.opts[0]) === 'number' ? +e.target.value : e.target.value) : +e.target.value; if (!d.opts) e.target.nextElementSibling.textContent = d.fmt(NW.p[k]); runNoteWin(); });
  on('click', (e) => { const a = e.target.closest('[data-nw]')?.dataset.nw; if (!a) return; if (a === 'ok') closeNoteWin(true); else if (a === 'cancel') closeNoteWin(false); else { if (a === 'seed') NW.p.seed = 1 + Math.floor(Math.random() * 1e6); else for (const d of NW.defs) NW.p[d.key] = d.def; drawNoteWin(); runNoteWin(); $('#nw').focus(); } });
  on('pointerdown', (e) => { if (!e.target.closest('.nw-h') || e.target.closest('button') || stBar.phone) return; const el = $('#nw'), x = el.offsetLeft, y = el.offsetTop; e.preventDefault(); drag(e, (dx, dy) => { el.style.left = `${clamp(x + dx, 8 - el.offsetWidth / 2, innerWidth - 60)}px`; el.style.top = `${clamp(y + dy, 4, innerHeight - 40)}px`; }); });
  // going on to work elsewhere keeps what is there; the play button and scrolling don't close it
  document.addEventListener('pointerdown', (e) => { if (NW.id && !e.target.closest('#nw, #bPlay, #bMode, #bMetro, .st-ai')) closeNoteWin(true); }, true);
}
/* Keys while the window is open. */
function noteWinKey(e) {
  if (!NW.id) return false;
  if (e.key === 'Enter') { closeNoteWin(true); return true; }
  if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && keyOf(e) === 'z')) { closeNoteWin(false); return true; }
  if (e.code === 'Space') { PB.on ? stop() : play(); return true; }
  if (/^(INPUT|SELECT)$/.test(e.target.tagName) && /^(Arrow|Home|End|Page|Tab)/.test(e.key)) return null; // the slider's own keys
  return false;
}
