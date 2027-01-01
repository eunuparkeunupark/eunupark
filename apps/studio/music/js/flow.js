'use strict';
/* What makes moving around quick, as in FL: pan with the middle button, zoom to a box with Ctrl+right-drag, steps of a channel
   (fill, shift, random), and the notes you just played put into the pattern. */

/* ---------- pan and zoom ---------- */
function panView(e, box) {
  e.preventDefault(); const x = box.scrollLeft, y = box.scrollTop; document.body.style.cursor = 'grabbing';
  drag(e, (dx, dy) => { box.scrollLeft = x - dx; box.scrollTop = y - dy; }, () => { document.body.style.cursor = ''; });
}
/* Shows the steps a..b over the whole width. */
function showSteps(pl, a, b) {
  const box = $(pl ? '#plScroll' : '#prScroll'), V = pl ? PL : PR, w = box.clientWidth - (pl ? plHW() : $('.keys', box)?.offsetWidth || 0), sw = +clamp(w / Math.max(0.5, b - a), V.min, V.max).toFixed(3);
  V.sw = sw; UI[pl ? 'zpl' : 'zsw'] = sw; saveUI(); if (pl) renderPlaylist(); else { $('#prGrid')?.style.setProperty('--sw', sw + 'px'); renderPiano(); } box.scrollLeft = a * sw;
}
const fitAll = (pl) => showSteps(pl, 0, pl ? Math.max(64, songEnd()) * 1.02 : patLen(curPat()));
/* Ctrl+right-drag: zoom to what the box covers. Ctrl+right-click: everything. */
function zoomBox(e, pl) {
  const g = $(pl ? '#plGrid' : UI.tab === 'each' ? '#eachGrid' : '#prGrid'), V = pl ? PL : PR, r = g.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top, el = document.createElement('div'); let d = [0, 0];
  el.className = 'marq zoom'; g.append(el);
  drag(e, (dx, dy) => { d = [dx, dy]; Object.assign(el.style, { left: `${Math.min(x0, x0 + dx)}px`, top: `${Math.min(y0, y0 + dy)}px`, width: `${Math.abs(dx)}px`, height: `${Math.abs(dy)}px` }); }, (moved) => {
    el.remove(); if (!moved || Math.abs(d[0]) < 8) { fitAll(pl); return; }
    const box = $(pl ? '#plScroll' : '#prScroll'), y = y0 + d[1] / 2; showSteps(pl, Math.max(0, Math.min(x0, x0 + d[0]) / V.sw), Math.max(x0, x0 + d[0]) / V.sw); box.scrollTop = Math.max(0, y - box.clientHeight / 2 + 20);
  });
}
const navDown = (e, pl) => { if (stBar.finger(e)) return false; if (e.button === 1) { panView(e, $(pl ? '#plScroll' : '#prScroll')); return true; } if (e.button === 2 && (e.ctrlKey || e.metaKey)) { e.preventDefault(); zoomBox(e, pl); return true; } return false; };

/* ---------- steps of a channel ---------- */
function fillSteps(id, every) { const pt = curPat(), L = patLen(pt); edit(() => { S.ch = id; S.sel.clear(); pt.notes[id] = every ? Array.from({ length: Math.ceil(L / every) }, (_, i) => N(i * every)) : []; }); }
/* Every note a step to the side; what runs out at one end comes in at the other. */
function shiftSteps(id, d) {
  const pt = curPat(), ns = pt.notes[id] || [], L = patLen(pt); if (!ns.length) { toast('No notes to move.'); return; }
  edit(() => { for (const n of S.sel.size && id === S.ch ? [...S.sel].map((i) => ns[i]).filter(Boolean) : ns) n.t = tk((((n.t + d) % L) + L) % L); });
}
function randomSteps(id) {
  const pt = curPat(), L = patLen(pt), c = chById(id), p = { Kick: 0.28, Snare: 0.14, Clap: 0.14, 'Hi Hat': 0.62 }[c.drum && c.drum.cat] ?? 0.32;
  edit(() => { S.sel.clear(); pt.notes[id] = Array.from({ length: L }, (_, t) => t).filter((t) => Math.random() < p * (t % 4 === 0 ? 1.5 : t % 2 === 0 ? 1.1 : 0.7)).map((t) => N(t, 1, 60, clamp(Math.round((t % 4 === 0 ? 105 : 82) + (Math.random() - 0.5) * 30), 1, 127))); });
}
function stepsMenu(btn, id) {
  const c = chById(id); if (!c) return;
  popMenu(btn, `${c.name} · steps`, [
    ...(c.tonal ? [] : [[2, '⅛'], [4, '¼'], [8, '½'], [1, '16']].map(([n, l]) => ({ id: `f${n}`, letter: l, name: n === 1 ? 'Fill every step' : `Fill every ${n} steps`, desc: n === 4 ? 'On every beat' : n === 2 ? 'Steady hats' : n === 8 ? 'Twice a bar' : 'A roll through the bar' }))),
    { id: 'l', letter: '←', name: 'Shift left', desc: 'Ctrl+Shift+←' }, { id: 'r', letter: '→', name: 'Shift right', desc: 'Ctrl+Shift+→' },
    ...(c.tonal ? [] : [{ id: 'x', letter: '?', name: 'Random', desc: 'Another one each time' }]), { id: 'f0', letter: '0', name: 'Clear', desc: 'In this pattern' },
  ], (a) => { if (a[0] === 'f') fillSteps(id, +a.slice(1)); else if (a === 'x') randomSteps(id); else shiftSteps(id, a === 'l' ? -1 : 1); });
}

/* ---------- what you just played (FL: dump score log) ---------- */
const PLAYED = []; // { key, vel, on, off, pos } in seconds; pos: where the pattern or song was
function notePlayed(key, vel) { PLAYED.push({ key, vel, on: performance.now() / 1000, off: 0, pos: playPos() }); if (PLAYED.length > 800) PLAYED.splice(0, 200); }
function noteLet(key) { const n = PLAYED.findLast((x) => x.key === key && !x.off); if (n) n.off = performance.now() / 1000; }
function addPlayed() {
  const ch = curCh(); if (!ch) return; let i = PLAYED.length - 1; if (i < 0) { toast('Play something on the keys first.'); return; }
  while (i && PLAYED[i].on - Math.max(...PLAYED.slice(Math.max(0, i - 8), i).map((n) => n.off || n.on)) < 2.5) i--; // the last phrase: back to the last long rest
  const list = PLAYED.splice(i), a = list[0], now = performance.now() / 1000, sd = stepSec(), pt = curPat(), t0 = a.pos != null ? a.pos % patLen(pt) : 0;
  edit(() => { const ns = notesOf(ch), from = ns.length; for (const n of list) ns.push(N(tk(t0 + (n.on - a.on) / sd), Math.max(0.25, tk(((n.off || now) - n.on) / sd)), ch.tonal ? n.key : 60, clamp(Math.round(n.vel), 1, 127))); S.sel = new Set(list.map((_, j) => from + j)); });
  if (UI.tab !== 'piano') { UI.tab = 'piano'; saveUI(); } renderPiano(); toast(`Added ${list.length} note${list.length > 1 ? 's' : ''}${stBar.phone ? '' : '. Q puts them on the grid'}.`);
}
