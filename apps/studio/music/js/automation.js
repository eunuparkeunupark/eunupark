'use strict';
/* Automation clips (as in FL): a line in the PlayTable that turns one knob while the song plays. Right-click a mixer knob, a fader or
   a knob of a mixer effect › Automate. A clip is { id, track, start, len, off, auto: { ch: channel id | 'master', k: knob, fx?: slot id },
   pts: [[step, 0..1], …] }. Before the first clip a knob stands where it was set, after one it stays where the line ended.
   The same schedule runs live and in the WAV export. */

const VOL_K = { min: 0, max: 100, def: 80, step: 1, label: 'Volume', fmt: (v) => dbText(v) };
const AUTO_NOT = { reverb: ['size'], dist: ['drive'] }; // these build a new room / curve each time, too slow to turn while it plays
const canAuto = (type, x) => !x.opts && !(AUTO_NOT[type] || []).includes(x.key);

/* What a target is: { name, color, x: the knob's range, get(): where it stands }, or null when it is gone. */
function autoDef(a) {
  if (!a || !P) return null;
  const m = a.ch === 'master', c = m ? null : chById(a.ch); if (!m && !c) return null;
  const who = m ? 'Master' : c.name, color = m ? '#434343' : c.color;
  if (a.fx) {
    const s = fxList(a.ch).find((x) => x.id === a.fx), x = s && FX[s.type].params.find((p) => p.key === a.k); if (!x || !canAuto(s.type, x)) return null;
    return { name: `${who} ${FX[s.type].name} ${x.label}`, color, x, get: () => s.p[a.k] };
  }
  const x = a.k === 'vol' ? VOL_K : m ? null : ['hi', 'mid', 'lo', 'rev', 'pan'].includes(a.k) ? MK[a.k] : null; if (!x) return null;
  return { name: `${who} ${x.label}`, color, x, get: () => mixVal(a.k, a.ch) };
}
const autoKey = (a) => `${a.ch}|${a.fx || ''}|${a.k}`;
const knob01 = (x, v) => clamp((v - x.min) / (x.max - x.min), 0, 1), knobAt = (x, f) => x.min + (x.max - x.min) * f;
const autoHas = (ch, k, fx) => P.clips.some((c) => c.auto && c.auto.ch === ch && c.auto.k === k && (c.auto.fx || '') === (fx || ''));
/* A loaded clip: only what belongs there, in range and in order. */
function okAuto(c) {
  if (!c || !c.auto) return !!c;
  const a = c.auto; if (typeof a.ch !== 'string' || typeof a.k !== 'string') return false;
  c.auto = { ch: a.ch.slice(0, 80), k: a.k.slice(0, 20), ...(typeof a.fx === 'string' && a.fx && { fx: a.fx.slice(0, 80) }) };
  c.pts = (Array.isArray(c.pts) ? c.pts : []).filter((q) => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).slice(0, 2000).map((q) => [Math.max(0, tk(+q[0])), clamp(+q[1], 0, 1)]).sort((p, q) => p[0] - q[0]);
  delete c.pattern; delete c.audio; return c.pts.length > 0;
}
/* Lines whose knob is gone go too. */
function pruneAuto() { if (P.clips.some((c) => c.auto && !autoDef(c.auto))) P.clips = P.clips.filter((c) => !c.auto || autoDef(c.auto)); }

/* ---------- playing ---------- */
let AUT = new Map(); // target -> { a, x, get, clips } of the lines that play
let FX_AT = null;    // { t, tau } while an effect's knobs are set for a moment ahead (fxSet)
let FIRE = null;     // the step being handed over
const ptsAt = (pts, x) => {
  let i = 0; while (i < pts.length && pts[i][0] <= x + 1e-9) i++;
  if (!i) return pts[0][1]; const a = pts[i - 1], b = pts[i]; return b ? a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) : a[1];
};
function buildAuto() {
  AUT = new Map();
  for (const c of P.clips) {
    if (!c.auto || c.mute || !TRK_ON.has(c.track)) continue;
    const k = autoKey(c.auto), d = AUT.get(k) || autoDef(c.auto); if (!d) continue;
    if (!AUT.has(k)) AUT.set(k, { a: c.auto, x: d.x, get: d.get, clips: [] }); AUT.get(k).clips.push(c);
  }
  for (const e of AUT.values()) e.clips.sort((a, b) => a.start - b.start);
}
/* Where a line has its knob at a step of the song: on the clip there, or where the last one left it. null = not started. */
function autoVal(e, at) {
  let on = null, was = null;
  for (const c of e.clips) { if (c.start > at + EPS) break; if (at < c.start + c.len) on = c; else if (!was || c.start + c.len > was.start + was.len) was = c; }
  const c = on || was; return c ? knobAt(e.x, ptsAt(c.pts, (c.off || 0) + Math.min(at - c.start, c.len))) : null;
}
const autoX = () => (PB.on && PB.pm === 'song' ? playPos() ?? PB.step : null); // where the song is, or null when lines don't play
const autoOf = (ch, k, at, fx = '') => { if (at == null) return null; if (!IDX) buildIndex(); const e = AUT.size && AUT.get(`${ch}|${fx}|${k}`); return e ? autoVal(e, at) : null; };
/* An effect's knobs with the lines on them. */
function autoParams(ch, slot, at) {
  if (at == null || !slot.id) return slot.p; if (!IDX) buildIndex(); let p = slot.p;
  for (const e of AUT.values()) if (e.a.fx === slot.id && e.a.ch === ch) { const v = autoVal(e, at); if (v != null) { if (p === slot.p) p = { ...p }; p[e.a.k] = v; } }
  return p;
}
function autoPut(g, e, v, at, t, tau) {
  const { ch, k, fx } = e.a, m = ch === 'master', s = m ? null : g.strips.get(ch); if (!m && !s) return false;
  if (fx) {
    const h = m ? g.mfx : s.fxh, i = (h.ids || []).indexOf(fx), slot = fxList(ch)?.find((x) => x.id === fx); if (i < 0 || !slot) return false;
    FX_AT = { t, tau }; try { h.fx[i].set(autoParams(ch, slot, at), false); } finally { FX_AT = null; } return true;
  }
  const c = m ? null : chById(ch); if (!m && !c) return false;
  const [p, x] = m ? [g.mg.gain, v / 100] : k === 'vol' ? [s.fader.gain, chGain({ ...c, vol: v })] : k === 'pan' ? [s.pan.pan, v / 100] : k === 'rev' ? [s.send.gain, v / 100] : [s[k].gain, v];
  p.setTargetAtTime(x, t, tau); return true;
}
/* Hands over what the lines do in [step, step + 1): a value every quarter step, only when it is a new one. */
function fireAuto(out, step, t, sd, first) {
  const g = MXG.get(out); if (!g) return; const last = g.al || (g.al = new Map()); if (!AUT.size && !last.size) return;
  for (const [k, q] of last) if (!AUT.has(k)) { autoPut(g, q.e, q.e.get(), step, t, 0.01); last.delete(k); } // the line was removed while it played
  for (const [k, e] of AUT) for (let i = 0; i < 4; i++) {
    const at = step + i / 4, v = autoVal(e, at) ?? e.get(), was = last.get(k); if (was && !(first && !i) && Math.abs(was.v - v) < 1e-6) continue;
    if (autoPut(g, e, v, at, t + (i / 4) * sd, was && !(first && !i) ? sd * 0.1 : 0.003)) last.set(k, { v, e });
  }
}

/* ---------- making one ---------- */
function makeAuto(a) {
  const d = autoDef(a); if (!d) return;
  const have = P.clips.find((c) => c.auto && autoKey(c.auto) === autoKey(a)); if (have) { showClip(have); return; }
  const lp = P.loop && P.loop.on ? P.loop : null, start = lp ? lp.a : 0, len = lp ? lp.b - lp.a : Math.max(64, Math.ceil(songEnd() / 16) * 16), v = knob01(d.x, d.get()); let c;
  edit(() => {
    const busy = new Set(P.clips.map((x) => x.track)), lastBusy = P.tracks.reduce((m, t, i) => (busy.has(t.id) ? i : m), -1);
    let t = P.tracks[lastBusy + 1]; if (!t) P.tracks.push(t = newTrack());
    if (/^Track \d+$/.test(t.name)) t.name = uniqueName(d.name.slice(0, 40), P.tracks);
    c = { id: uid(), track: t.id, start, len, off: 0, auto: a, pts: [[0, v], [len, v]] }; P.clips.push(c);
  });
  showClip(c); toast(`Draw the line: ${stBar.phone ? 'tap' : 'click'} to add a point, drag it, double-${stBar.phone ? 'tap' : 'click'} to remove it.`);
}
function showClip(c) {
  if (!UI.pl) { UI.pl = true; saveUI(); applyLayout(); } S.focus = 'pl'; S.clips = new Set([c.id]); S.clip = c.id; renderPlaylist();
  const box = $('#plScroll'), y = trackIdx(c) * PL.th, x = c.start * PL.sw;
  if (y < box.scrollTop || y + PL.th + 20 > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, y - box.clientHeight / 2);
  if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth - plHW() - 40) box.scrollLeft = Math.max(0, x - 20);
}
/* Shows the knob a line turns. */
function openAuto(a) {
  if (a.fx) { const i = fxList(a.ch).findIndex((x) => x.id === a.fx); if (i >= 0) openFx(a.ch, i); return; }
  UI.pr = true; UI.tab = 'mixer'; saveUI(); applyLayout(); renderPiano();
  const el = a.k === 'vol' ? $(`#prScroll [data-fd="${a.ch}"]`) : $(`#prScroll [data-mk="${a.k}"][data-id="${a.ch}"]`); if (el) { el.scrollIntoView({ block: 'nearest', inline: 'center' }); if (a.k !== 'vol') el.focus(); }
}

/* ---------- a knob's menu: automate, type a value, reset ---------- */
/* What someone typed, in the knob's own units ("-6", "2.5k", "30L", "120 ms"): the setting whose label comes closest. */
function typedValue(x, text, now) {
  const label = (v) => String(x.fmt(v)).replace('−', '-'), n = (s) => { if (/^c$/i.test(s)) return 0; if (/∞|inf/i.test(s)) return -Infinity; const m = /-?\d*[.,]?\d+/.exec(s); if (!m) return NaN; const v = parseFloat(m[0].replace(',', '.')); return /k/i.test(s) ? v * 1000 : /\dms|\d ms/i.test(s) ? v / 1000 : /\d ?l$/i.test(s) ? -v : v; };
  let s = text.trim().replace('−', '-'); if (!s) return null;
  if (x === VOL_K && parseFloat(s) > 0) return clamp(parseFloat(s), 0, 100);
  if (!/[a-z∞]/i.test(s) && /\d ms$/.test(label(now))) s += ' ms';
  const want = n(s); if (Number.isNaN(want)) return null; if (want === -Infinity) return x.min;
  let lo = x.min, hi = x.min, d = Infinity; for (let i = 0; i <= 2000; i++) { const v = knobAt(x, i / 2000), q = Math.abs(n(label(v)) - want); if (q < d - 1e-9) { d = q; lo = hi = v; } else if (q < d + 1e-9) hi = v; }
  const st = Math.min(x.step || 0.01, 0.5); return clamp(+(Math.round((lo + hi) / 2 / st) * st).toFixed(4), x.min, x.max);
}
/* a: what to automate (or null), x: the range, get / put: the setting. */
function knobMenu(btn, title, { a, x, get, put, automate }) {
  const has = a && autoHas(a.ch, a.k, a.fx);
  popMenu(btn, title, [
    ...(a ? [{ id: 'auto', letter: 'A', name: has ? 'Show automation' : 'Automate', desc: has ? 'Its line in the playlist' : 'Let a line in the playlist turn it' }] : []),
    { id: 'type', letter: '#', name: 'Type a value', desc: `Now ${x.fmt(get())}` },
    { id: 'def', letter: '↺', name: 'Reset', desc: `To ${x.fmt(x.def)}` },
  ], (k) => {
    if (k === 'auto') automate(); else if (k === 'def') put(x.def);
    else { const s = prompt(title, String(x.fmt(get()))); if (s == null) return; const v = typedValue(x, s, get()); if (v == null) toast('That isn’t a number.'); else put(v); }
  });
}
function mixKnobMenu(el) {
  const k = el.dataset.fd ? 'vol' : el.dataset.mk, id = el.dataset.fd || el.dataset.id, x = k === 'vol' ? VOL_K : MK[k], a = { ch: id, k }, d = autoDef(a);
  knobMenu(el, d ? d.name : x.label, { a: d && a, x, get: () => mixVal(k, id), put: (v) => edit(() => setMix(k, id, v)), automate: () => makeAuto(a) });
}
function plugKnobMenu(el) {
  const t = PW.t, k = el.dataset.k, x = t && defOf(k); if (!x) return;
  const s = t.fx, ok = s && t.fxo && FX[s.type].params.includes(x) && canAuto(s.type, x), a = ok ? { ch: t.fxo, k, fx: s.id || (s.id = uid()) } : null;
  knobMenu(el, x.label, { a, x, get: () => t.params[k], put: (v) => setParam(k, v), automate: () => { closePlug(); $('#dlgPlug').close(); makeAuto(a); } });
}
/* Right-click, or a finger that rests on the knob. */
function initAuto() {
  for (const [box, sel, run] of [[$('#prScroll'), '.mx-kn[data-mk], .mx-fd', mixKnobMenu], [$('#pwBody'), '.pw-kn', plugKnobMenu]]) {
    box.addEventListener('contextmenu', (e) => { const el = e.target.closest(sel); if (!el) return; e.preventDefault(); if (!stBar.finger(e) && e.pointerType !== 'touch') run(el); });
    box.addEventListener('pointerdown', (e) => {
      const el = e.pointerType === 'touch' && e.target.closest(sel); if (!el) return;
      const t = setTimeout(() => { off(); run(el); }, 480), mv = (ev) => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) off(); };
      const off = () => { clearTimeout(t); removeEventListener('pointermove', mv); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
      addEventListener('pointermove', mv); addEventListener('pointerup', off); addEventListener('pointercancel', off);
    });
  }
}

/* ---------- the line in its clip ---------- */
function autoSvg(c, d) {
  const off = c.off || 0, X = (x) => +(((x - off) / c.len) * 100).toFixed(3), Y = (v) => +((1 - v) * 100).toFixed(2);
  const inside = c.pts.map((q, i) => [i, q]).filter(([, q]) => q[0] >= off - EPS && q[0] <= off + c.len + EPS);
  const line = [[0, Y(ptsAt(c.pts, off))], ...inside.map(([, q]) => [X(q[0]), Y(q[1])]), [100, Y(ptsAt(c.pts, off + c.len))]].map((q) => q.join(' ')).join('L');
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100L${line}L100 100Z" fill="${d.color}" opacity=".3"/><path d="M${line}" fill="none" stroke="#333" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`
    + inside.map(([i, q]) => `<i class="ap" data-p="${i}" style="left:${X(q[0])}%;top:${Y(q[1])}%"></i>`).join('');
}
/* The point next to the mouse: [index, x, v] of the place, in the clip's own steps. */
function autoPoint(e, c, el) {
  const r = $('.ab', el).getBoundingClientRect(), off = c.off || 0, px = e.clientX - r.left, py = e.clientY - r.top, R = e.pointerType === 'touch' ? 20 : 9; let i = -1, best = R;
  c.pts.forEach((q, j) => { const d = Math.hypot((q[0] - off) * PL.sw - px, (1 - q[1]) * r.height - py); if (d < best && q[0] >= off - EPS && q[0] <= off + c.len + EPS) { best = d; i = j; } });
  return { i, x: clamp(px / PL.sw, 0, c.len) + off, v: clamp(1 - py / r.height, 0, 1), h: r.height };
}
/* Press on the line's area: takes the point there or makes one, and it stays in the hand. */
function autoDown(e, c, el) {
  const d = autoDef(c.auto), at = autoPoint(e, c, el), twice = dbl('ap' + c.id); S.clips = new Set([c.id]); S.clip = c.id; S.sel.clear(); beginEdit();
  if (at.i >= 0 && twice && c.pts.length > 1) { c.pts = c.pts.filter((_, j) => j !== at.i); endEdit(); renderPlaylist(); return; }
  const grid = (ev) => (ev.altKey ? TICK : Math.min(PL.snap, 4)); let { i } = at;
  const pts = c.pts.map((q) => [...q]); c.pts = pts;
  if (i < 0) { const q = [clamp(toGrid(at.x, grid(e)), c.off || 0, (c.off || 0) + c.len), at.v]; i = pts.findIndex((p) => p[0] > q[0]); if (i < 0) i = pts.length; pts.splice(i, 0, q); }
  const [x0, v0] = pts[i], lo = i ? pts[i - 1][0] : 0, hi = i < pts.length - 1 ? pts[i + 1][0] : Infinity;
  renderPlaylist();
  const show = () => { const m = PL.els.get(c.id); if (!m) return; m.sig = ''; $('.ab', m.el).innerHTML = autoSvg(c, d); $(`.ab [data-p="${i}"]`, m.el)?.classList.add('on'); $('.cn', m.el).textContent = `${d.x.fmt(knobAt(d.x, pts[i][1]))} · ${d.name}`; };
  show();
  drag(e, (dx, dy, ev) => { pts[i] = [clamp(tk(toGrid(x0 + dx / PL.sw, grid(ev))), lo, hi), clamp(v0 - dy / at.h, 0, 1)]; show(); }, () => { endEdit(); renderPlaylist(); });
}
/* Right-click on a point takes only that point. */
function autoRub(e) {
  const el = e.target.closest('[data-clip]'), c = el && P.clips.find((x) => x.id === el.dataset.clip); if (!c || !c.auto || !$('.ab', el)) return false;
  const { i } = autoPoint(e, c, el); if (i < 0) return false;
  if (c.pts.length > 1) edit(() => { c.pts = c.pts.filter((_, j) => j !== i); }); return true;
}
