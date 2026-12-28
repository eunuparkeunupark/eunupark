'use strict';
/* Piano roll tools (FL / Ableton style): snap grid, chord stamp, note tools (quantize, legato, humanize,
   reverse, double / half), and the velocity lane under the roll. */

const SNAPS = [
  { id: 16, letter: '1', name: 'Bar', desc: 'Whole bar (16 steps)' },
  { id: 4, letter: '¼', name: 'Beat', desc: 'Quarter note (4 steps)' },
  { id: 2, letter: '⅛', name: '1/8', desc: 'Eighth note (2 steps)' },
  { id: 1, letter: '16', name: 'Step', desc: 'Sixteenth note (1 step)' },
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
const prSnap = () => (SNAPS.some((x) => x.id === +UI.prSnap) ? +UI.prSnap : 1);
const prStamp = () => (CHORDS[UI.prStamp] ? UI.prStamp : 'off');
const snapStep = (s) => Math.floor(s / prSnap()) * prSnap();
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
  { id: 'quantize', letter: 'Q', name: 'Quantize', desc: 'Move starts to the snap grid (Q)' },
  { id: 'legato', letter: 'L', name: 'Legato', desc: 'Stretch each note to the next (Ctrl+L)' },
  { id: 'humanize', letter: 'H', name: 'Humanize', desc: 'Vary velocities a little' },
  { id: 'reverse', letter: 'R', name: 'Reverse', desc: 'Play the notes backwards' },
  { id: 'double', letter: '2×', name: 'Double', desc: 'Twice as long and spread out' },
  { id: 'half', letter: '½', name: 'Half', desc: 'Half as long and closer' },
  { id: 'velUp', letter: '+', name: 'Louder', desc: 'Velocity +10' },
  { id: 'velDown', letter: '−', name: 'Softer', desc: 'Velocity −10' },
];
function noteTool(id) {
  const ns = toolNotes(); if (!ns.length) { toast('No notes to change.'); return; }
  const g = prSnap();
  if (id === 'quantize' && g === 1) { toast('Pick a grid larger than Step to quantize.'); return; }
  edit(() => {
    if (id === 'quantize') for (const n of ns) n.t = Math.max(0, Math.round(n.t / g) * g);
    else if (id === 'legato') {
      const starts = [...new Set(ns.map((n) => n.t))].sort((a, b) => a - b);
      for (const n of ns) { const nx = starts.find((t) => t > n.t); if (nx != null) n.len = nx - n.t; }
    } else if (id === 'humanize') for (const n of ns) n.vel = clamp(Math.round((n.vel ?? 100) + (Math.random() * 2 - 1) * 14), 1, 127);
    else if (id === 'reverse') {
      const a = Math.min(...ns.map((n) => n.t)), b = Math.max(...ns.map((n) => n.t + n.len));
      for (const n of ns) n.t = a + b - (n.t + n.len);
    } else if (id === 'double' || id === 'half') {
      const f = id === 'double' ? 2 : 0.5, a = Math.min(...ns.map((n) => n.t));
      for (const n of ns) { n.t = a + Math.round((n.t - a) * f); n.len = Math.max(1, Math.round(n.len * f)); }
    } else if (id === 'velUp' || id === 'velDown') for (const n of ns) n.vel = clamp((n.vel ?? 100) + (id === 'velUp' ? 10 : -10), 1, 127);
  });
  const nm = NOTE_TOOLS.find((x) => x.id === id).name;
  toast(`${nm}: ${ns.length} note${ns.length > 1 ? 's' : ''}.`);
}

/* ---------- tool bar buttons ---------- */
function renderNoteToolBtns() {
  const sn = SNAPS.find((x) => x.id === prSnap()), st = prStamp();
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
    popMenu(e.currentTarget, S.sel.size ? `Tools · ${S.sel.size} selected` : 'Tools · all notes', NOTE_TOOLS, noteTool);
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
        const c = n.t + 0.5; if (c < x0 - 0.5 || c > x1 + 0.5) return;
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
