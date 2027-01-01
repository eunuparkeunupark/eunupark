'use strict';
/* Piano roll tools (FL / Ableton style): snap grid, chord stamp, note tools (quantize, legato, humanize,
   reverse, double / half), and the velocity lane under the roll. */

const SNAPS = [
  { id: -1, letter: 'A', name: 'Auto', desc: 'A step, finer when you zoom in' },
  { id: 16, letter: '1', name: 'Bar', desc: 'Whole bar (16 steps)' },
  { id: 4, letter: '¼', name: 'Beat', desc: 'Quarter note (4 steps)' },
  { id: 2, letter: '⅛', name: '1/8', desc: 'Eighth note (2 steps)' },
  { id: 4 / 3, letter: '3', name: '1/8 T', desc: 'Three in a beat' },
  { id: 1, letter: '16', name: 'Step', desc: 'Sixteenth note (1 step)' },
  { id: 2 / 3, letter: '6', name: '1/16 T', desc: 'Six in a beat' },
  { id: 0.5, letter: '32', name: '1/32', desc: 'Half a step' },
  { id: 0.25, letter: '64', name: '1/64', desc: 'A quarter of a step' },
  { id: 0, letter: '·', name: 'None', desc: 'Anywhere' },
];
const CHORDS = {
  off: { name: 'Off', iv: null, desc: 'One note per click' },
  maj: { name: 'Major', iv: [0, 4, 7], desc: '1 · 3 · 5' },
  min: { name: 'Minor', iv: [0, 3, 7], desc: '1 · ♭3 · 5' },
  dom7: { name: '7', iv: [0, 4, 7, 10], desc: '1 · 3 · 5 · ♭7' },
  maj7: { name: 'Maj7', iv: [0, 4, 7, 11], desc: '1 · 3 · 5 · 7' },
  min7: { name: 'm7', iv: [0, 3, 7, 10], desc: '1 · ♭3 · 5 · ♭7' },
  sus2: { name: 'Sus2', iv: [0, 2, 7], desc: '1 · 2 · 5' },
  sus4: { name: 'Sus4', iv: [0, 5, 7], desc: '1 · 4 · 5' },
  dim: { name: 'Dim', iv: [0, 3, 6], desc: '1 · ♭3 · ♭5' },
  pow: { name: 'Power', iv: [0, 7, 12], desc: '1 · 5 · 8' },
};
const CHORD_ORDER = ['off', 'maj', 'min', 'dom7', 'maj7', 'min7', 'sus2', 'sus4', 'dim', 'pow'];
const prSnapId = () => (UI.prSnap != null && SNAPS.some((x) => x.id === +UI.prSnap) ? +UI.prSnap : -1);
const prSnap = () => { const v = prSnapId(); return v < 0 ? [0.25, 0.5].find((g) => g * PR.sw >= 16) || 1 : v || TICK; };
const prStamp = () => (CHORDS[UI.prStamp] ? UI.prStamp : 'off');
const snapStep = (s) => gridDown(s, prSnap());
/* Keys of the chord to stamp at root k (in the scale when Snap to scale is on). */
function stampKeys(k) {
  const iv = CHORDS[prStamp()].iv; if (!iv) return [k];
  const out = [];
  for (const d of iv) { let x = k + d; if (snapActive()) x = toScale(x); if (x >= PR.lo && x < PR.hi && !out.includes(x)) out.push(x); }
  return out;
}

/* ---------- note tools (selection, or every note of the channel when nothing is selected) ---------- */
function toolNotes() { const ch = curCh(); if (!ch) return []; const ns = notesOf(ch); return S.sel.size ? selNotes() : ns.slice(); }
const NOTE_TOOLS = [
  { id: 'quantize', letter: 'Q', name: 'Quantize', desc: 'Move starts to the snap grid (Ctrl+Q)' },
  { id: 'legato', letter: 'L', name: 'Legato', desc: 'Stretch each note to the next (Ctrl+L)' },
  { id: 'humanize', letter: 'H', name: 'Humanize', desc: 'Vary velocities a little' },
  { id: 'reverse', letter: 'R', name: 'Reverse', desc: 'Play the notes backwards' },
  { id: 'double', letter: '2×', name: 'Double', desc: 'Twice as long and spread out' },
  { id: 'half', letter: '½', name: 'Half', desc: 'Half as long and closer' },
  { id: 'chop', letter: '|||', name: 'Chop', desc: 'Cut into snap-size pieces (rolls)' },
  { id: 'glue', letter: 'G', name: 'Glue', desc: 'Join notes of the same key (Ctrl+G)' },
  { id: 'velUp', letter: '+', name: 'Louder', desc: 'Velocity +10' },
  { id: 'velDown', letter: '−', name: 'Softer', desc: 'Velocity −10' },
  { id: 'played', letter: '●', name: 'Add what I played', desc: 'The notes you just tried on the keys' },
];
function noteTool(id) {
  if (id === 'played') { addPlayed(); return; }
  const ns = toolNotes(); if (!ns.length) { toast('No notes to change.'); return; }
  const g = prSnap();
  if (id === 'quantize' && (g === TICK || !ns.some((n) => Math.abs(n.t / g - Math.round(n.t / g)) > EPS))) { toast(g === TICK ? 'Pick a snap to quantize to.' : 'Already on the grid. Pick a larger snap to quantize to.'); return; }
  if (id === 'chop' && !ns.some((n) => n.len > Math.max(g, 0.125) + EPS)) { toast('These notes are not longer than the snap. Pick a smaller one.'); return; }
  edit(() => {
    if (id === 'quantize') for (const n of ns) n.t = Math.max(0, toGrid(n.t, g));
    else if (id === 'legato') {
      const starts = [...new Set(ns.map((n) => n.t))].sort((a, b) => a - b);
      for (const n of ns) { const nx = starts.find((t) => t > n.t); if (nx != null) n.len = nx - n.t; }
    } else if (id === 'humanize') for (const n of ns) n.vel = clamp(Math.round((n.vel ?? 100) + (Math.random() * 2 - 1) * 14), 1, 127);
    else if (id === 'reverse') {
      const a = Math.min(...ns.map((n) => n.t)), b = Math.max(...ns.map((n) => n.t + n.len));
      for (const n of ns) n.t = a + b - (n.t + n.len);
    } else if (id === 'double' || id === 'half') {
      const f = id === 'double' ? 2 : 0.5, a = Math.min(...ns.map((n) => n.t));
      for (const n of ns) { n.t = tk(a + (n.t - a) * f); n.len = Math.max(0.125, tk(n.len * f)); }
    } else if (id === 'chop') {
      const all = notesOf(curCh()), p = Math.max(g, 0.125);
      for (const n of ns) for (let end = n.t + n.len, t = tk(n.t + p), first = n.len > p + EPS; t < end - EPS; t = tk(t + p)) { if (first) { n.len = tk(p); first = false; } all.push({ ...n, t, len: tk(Math.min(p, end - t)) }); }
      S.sel.clear();
    } else if (id === 'glue') {
      const by = new Map(), gone = new Set(); for (const n of [...ns].sort((a, b) => a.t - b.t)) { const o = by.get(n.key); if (o) { o.len = tk(Math.max(o.t + o.len, n.t + n.len) - o.t); gone.add(n); } else by.set(n.key, n); }
      const pt = curPat(), id = curCh().id; pt.notes[id] = pt.notes[id].filter((n) => !gone.has(n)); S.sel.clear();
    } else if (id === 'velUp' || id === 'velDown') for (const n of ns) n.vel = clamp((n.vel ?? 100) + (id === 'velUp' ? 10 : -10), 1, 127);
  });
  const nm = NOTE_TOOLS.find((x) => x.id === id).name;
  toast(`${nm}: ${ns.length} note${ns.length > 1 ? 's' : ''}.`);
}

/* Ctrl+E: cut the picked notes (or the note under the mouse) at the mouse. */
function splitNotes() {
  const ch = curCh(), at = PR.mouse != null ? toGrid(PR.mouse, prSnap()) : null, on = (n) => n.t + EPS < at && at < n.t + n.len - EPS, ns = ch ? notesOf(ch) : [];
  const el = $('#prNotes .note:hover'), list = at == null ? [] : S.sel.size ? selNotes().filter(on) : el && ns[+el.dataset.n] && on(ns[+el.dataset.n]) ? [ns[+el.dataset.n]] : [];
  if (!list.length) { toast('Point at a note where it should be cut.'); return; }
  edit(() => { for (const n of list) { ns.push({ ...n, t: at, len: tk(n.t + n.len - at) }); n.len = tk(at - n.t); } });
}

/* ---------- tool bar buttons ---------- */
function renderNoteToolBtns() {
  const sn = SNAPS.find((x) => x.id === prSnapId()), st = prStamp();
  const b1 = $('#bSnap'), b2 = $('#bStamp');
  if (b1) b1.innerHTML = `${IC.grid}<span>${sn.name}</span><span class="caret"></span>`;
  if (b2) { b2.innerHTML = `${IC.chord}<span>${st === 'off' ? 'Chord' : CHORDS[st].name}</span><span class="caret"></span>`; b2.classList.toggle('on', st !== 'off'); }
}
function initNoteTools() {
  $('#bNoteTools').innerHTML = IC.tools;
  renderNoteToolBtns();
  $('#bSnap').addEventListener('click', (e) => {
    if ($('#plugMenu')) { closePlugMenu(); return; }
    popMenu(e.currentTarget, 'Snap', SNAPS.map((x) => ({ ...x, id: String(x.id) })), (v) => { UI.prSnap = +v; saveUI(); renderNoteToolBtns(); });
  });
  $('#bStamp').addEventListener('click', (e) => {
    if ($('#plugMenu')) { closePlugMenu(); return; }
    popMenu(e.currentTarget, 'Chord stamp', CHORD_ORDER.map((id) => ({ id, letter: id === 'off' ? '·' : CHORDS[id].name.slice(0, 2), name: CHORDS[id].name, desc: CHORDS[id].desc })),
      (v) => { UI.prStamp = v; saveUI(); renderNoteToolBtns(); });
  });
  $('#bNoteTools').addEventListener('click', (e) => {
    if ($('#plugMenu')) { closePlugMenu(); return; }
    popMenu(e.currentTarget, S.sel.size ? `Tools · ${S.sel.size} selected` : 'Tools · all notes', [...Object.entries(NWIN).map(([id, w]) => ({ id: `w:${id}`, letter: w.key.slice(-1), name: w.name, desc: `${w.desc}${stBar.phone ? '' : ` (${w.key.replace(' ', '+')})`}` })), ...NOTE_TOOLS.filter((x) => !['quantize', 'chop'].includes(x.id))], (id) => (id.startsWith('w:') ? openNoteWin(id.slice(2)) : noteTool(id)));
  });
  // velocity lane: drag to draw velocities (only the selected notes when there is a selection)
  $('#prScroll').addEventListener('pointerdown', (e) => {
    const lane = e.target.closest('#prVel'); if (!lane || UI.tab !== 'piano' || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const ch = curCh(); if (!ch) return;
    const ns = notesOf(ch), r = lane.getBoundingClientRect(), H = r.height - VEL_PAD * 2;
    const at = (ev) => ({ x: (ev.clientX - r.left) / PR.sw, v: clamp(Math.round((1 - (ev.clientY - r.top - VEL_PAD) / H) * 127), 1, 127) });
    const only = S.sel.size ? new Set(S.sel) : null;
    let last = at(e);
    const paint = (a, b) => {
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
      ns.forEach((n, i) => {
        if (only && !only.has(i)) return;
        const c = n.t + Math.min(0.5, n.len / 2); if (c < x0 - 0.5 || c > x1 + 0.5) return;
        const f = x1 - x0 < 0.01 ? 1 : (c - a.x) / (b.x - a.x);
        n.vel = clamp(Math.round(a.v + (b.v - a.v) * clamp(f, 0, 1)), 1, 127);
      });
      renderNotes();
    };
    beginEdit(); paint(last, last);
    drag(e, (dx, dy, ev) => { const p = at(ev); paint(last, p); last = p; }, () => { endEdit(); renderNotes(); });
  }, true);
}
const VEL_PAD = 6;
function velLaneHTML(ch) {
  if (!ch) return '';
  const pt = curPat();
  return (pt.notes[ch.id] || []).map((n, i) => { const v = n.vel ?? 100; return `<i class="vb${S.sel.has(i) ? ' sel' : ''}" style="left:${n.t * PR.sw}px;height:calc((100% - ${VEL_PAD * 2}px) * ${(v / 127).toFixed(3)});--vc:${ch.color}" title="Velocity ${v}"></i>`; }).join('');
}
