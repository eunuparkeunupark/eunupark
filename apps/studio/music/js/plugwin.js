'use strict';
/* Plugin window: a dark panel of knobs (laid out by PLUGINS[id].ui or FX[type].ui), drawings for the Synth
   (oscillator waves, filter response, envelope) and a small keyboard to try the sound.
   Knobs write straight into the channel's plugin.params; one window session is one undo step. */

const PW = { t: null, oct: 4, keys: new Map() };

/* ---------- knob ---------- */
const A0 = -135, A1 = 135;
const polar = (a, r) => [20 + r * Math.sin(a * Math.PI / 180), 20 - r * Math.cos(a * Math.PI / 180)];
function arc(a, b, r) {
  if (Math.abs(b - a) < 0.5) return '';
  const [x0, y0] = polar(Math.min(a, b), r), [x1, y1] = polar(Math.max(a, b), r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
const frac = (x, v) => (v - x.min) / (x.max - x.min || 1);
function knobSvg(x, v) {
  const a = A0 + (A1 - A0) * frac(x, v), from = x.min < 0 ? 0 : A0, [lx, ly] = polar(a, 10);
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="tr" d="${arc(A0, A1, 16)}"/><path class="va" d="${arc(from, a, 16)}"/><circle cx="20" cy="20" r="11.5" class="cap"/><line x1="20" y1="20" x2="${lx.toFixed(2)}" y2="${ly.toFixed(2)}" class="ptr"/></svg>`;
}
function ctlHTML(x, v) {
  if (x.opts) return `<div class="pw-sel" data-k="${x.key}"><div class="pw-sw"><button data-d="-1" aria-label="Previous">&lsaquo;</button><span>${esc(x.opts[v] ?? '')}</span><button data-d="1" aria-label="Next">&rsaquo;</button></div><span class="kl">${esc(x.label)}</span></div>`;
  return `<div class="pw-kn" data-k="${x.key}" tabindex="0" role="slider" aria-label="${esc(x.label)}" aria-valuemin="${x.min}" aria-valuemax="${x.max}" aria-valuenow="${v}"><span class="kv">${esc(String(x.fmt(v)))}</span>${knobSvg(x, v)}<span class="kl">${esc(x.label)}</span></div>`;
}

/* ---------- open / render ----------
   The window edits a "target": an instrument channel (plugTarget) or a mixer effect slot (fxTarget). */
function plugTarget(ch) {
  const pl = plugDef(ch.plugin);
  return { params: ch.plugin.params, defs: pl.params, ui: pl.ui, title: pl.name, sub: ch.name, color: ch.color, keys: true, light: true, ch, draw: pl.draw || drawSynthDisp, onChange: () => { syncMixer(); instFor(ch); renderPreset(); } };
}
function fxTarget(id, i) {
  const list = fxList(id), s = list && list[i]; if (!s) return null;
  const d = FX[s.type], c = id === 'master' ? null : chById(id);
  s.p = fxParams(s);
  const t = { params: s.p, defs: d.params, ui: d.ui, title: d.name, sub: `${c ? c.name : 'Master'} · Slot ${i + 1}`, color: c ? c.color : '#8a8f96', keys: false, light: true, sel: -1, fx: s, fxo: id, onChange: syncMixer, draw: drawFxDisp };
  if (s.type === 'eq') { t.params = eqParams(t, s.p); t.defs = [...d.params, ...d.vparams]; }
  return t;
}
function openTarget(t) {
  stopListen && stopListen();
  PW.t = t; beginEdit();
  const dlg = $('#dlgPlug');
  dlg.style.setProperty('--cc', t.color); dlg.classList.toggle('light', !!t.light);
  $('#pwLogo').textContent = t.title.toUpperCase();
  $('#pwName').textContent = t.sub;
  $('#pwCh').style.display = t.keys ? '' : 'none'; $('#pwDel').style.display = t.ch ? '' : 'none'; $('#pwVol').style.display = t.ch ? '' : 'none';
  if (t.ch) drawVol();
  $('#dlgPlug .pw-keys').style.display = t.keys ? '' : 'none';
  renderPlugBody();
  if (t.keys) renderKeys();
  if (!dlg.open) { dlg.showModal(); dlg.focus(); }
  presetTarget(t);
  drawPlug();
}
function openPlug(id) {
  const ch = chById(id); if (!ch || !ch.plugin) return;
  if (!PLUGINS[ch.plugin.id]) { openItem('channel', id); return; }
  ch.plugin.params = plugParams(ch); // fills defaults, upgrades old saves
  openTarget(plugTarget(ch));
}
function openFx(id, i) { const t = fxTarget(id, i); if (t) openTarget(t); }
const defOf = (k) => PW.t.defs.find((q) => q.key === k);
function renderPlugBody() {
  const t = PW.t, p = t.params, byKey = new Map(t.defs.map((x) => [x.key, x]));
  $('#pwBody').innerHTML = t.ui.map((s) => {
    const off = (s.toggle && !p[s.toggle]) || (s.when && !s.when(t));
    const head = `<h5>${s.toggle ? `<button class="led${off ? '' : ' on'}" data-tg="${s.toggle}" aria-label="Turn ${esc(s.title)} ${off ? 'on' : 'off'}" aria-pressed="${!off}"></button>` : '<i class="led on"></i>'}${esc(s.title)}</h5>`;
    const disp = s.display ? `<canvas class="pw-disp" data-disp="${s.display}"></canvas>` : '';
    const ctl = s.keys.length ? `<div class="pw-ctl">${s.keys.map((k) => ctlHTML(byKey.get(k), p[k])).join('')}</div>` : '';
    return `<section class="pw-sec${off ? ' off' : ''}" style="--span:${s.span || 4}">${head}${disp}${ctl}</section>`;
  }).join('');
}
function updateCtl(k) {
  const x = defOf(k), v = PW.t.params[k];
  const el = $(`#pwBody [data-k="${k}"]`); if (!el || !x) return;
  if (x.opts) el.querySelector('.pw-sw span').textContent = x.opts[v];
  else { el.querySelector('svg').outerHTML = knobSvg(x, v); el.querySelector('.kv').textContent = x.fmt(v); el.setAttribute('aria-valuenow', v); }
}
function setParam(k, v) {
  const x = defOf(k); if (!x) return;
  const st = x.step || 1, nv = +clamp(Math.round((v - x.min) / st) * st + x.min, x.min, x.max).toFixed(4);
  if (PW.t.params[k] === nv) return;
  PW.t.params[k] = nv; updateCtl(k); drawPlug(); PW.t.onChange && PW.t.onChange();
}
function closePlug() {
  if (!PW.t) return;
  PW.t = null; endEdit(); scheduleSave && scheduleSave();
}

/* ---------- drawings (Synth) ---------- */
function canvasCtx(cv) {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  if (!r.width) return null;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  const g = cv.getContext('2d'); g.scale(d, d); return [g, r.width, r.height];
}
const ACC = '#a996ff';
/* Drawing colors: dark for instruments, light for mixer effects. */
const DARK = { bg: '#1b1f23', grid: 'rgba(255,255,255,.06)', zero: 'rgba(255,255,255,.18)', line: ACC, fill: 'rgba(169,150,255,.16)', dot: '#fff', text: 'rgba(255,255,255,.45)', off: 'rgba(255,255,255,.25)', offFill: 'rgba(255,255,255,.04)', pt: '#fff' };
const LIGHT = { bg: '#fff', grid: '#eeeef1', zero: '#d6d6dc', line: '#5b3fd6', fill: 'rgba(91,63,214,.10)', dot: '#fff', text: '#9a9aa3', off: '#c9c9cf', offFill: 'rgba(0,0,0,.03)', pt: '#5b3fd6' };
const TH = () => (PW.t && PW.t.light ? LIGHT : DARK);
function grid(g, w, h, nx, ny) {
  g.strokeStyle = TH().grid; g.lineWidth = 1; g.beginPath();
  for (let i = 1; i < nx; i++) { const x = Math.round(w * i / nx) + 0.5; g.moveTo(x, 0); g.lineTo(x, h); }
  for (let i = 1; i < ny; i++) { const y = Math.round(h * i / ny) + 0.5; g.moveTo(0, y); g.lineTo(w, y); }
  g.stroke();
}
function waveAt(i, ph) { // one cycle, ph 0..1 -> -1..1
  if (i === 0) return ph < 0.5 ? ph * 2 : ph * 2 - 2;
  if (i === 1) return ph < 0.5 ? 1 : -1;
  if (i === 2) return ph < 0.25 ? ph * 4 : ph < 0.75 ? 2 - ph * 4 : ph * 4 - 4;
  if (i === 3) return Math.sin(ph * 2 * Math.PI);
  return ph < 0.25 ? 1 : -1;
}
function drawOsc(cv, wave, lvl, on) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 8, 4);
  const mid = h / 2, amp = (h / 2 - 6) * (0.25 + 0.75 * lvl / 100);
  const th = TH(); g.strokeStyle = th.zero; g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(w, mid + 0.5); g.stroke();
  g.beginPath();
  for (let x = 0; x <= w; x++) { const y = mid - waveAt(wave, ((x / w) * 1.5) % 1) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.lineWidth = 2; g.strokeStyle = on ? th.line : th.off; g.stroke();
  g.lineTo(w, mid); g.lineTo(0, mid); g.closePath(); g.fillStyle = on ? th.fill : th.offFill; g.fill();
}
let FR = null; // { ctx, node }
function drawFilter(cv, p, hzOf = cutoffHz) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 6, 4);
  try {
    if (!FR) { const ctx = new OfflineAudioContext(1, 128, 44100); FR = { ctx, node: ctx.createBiquadFilter() }; }
    const n = FR.node, N = Math.max(2, Math.round(w)), fq = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N);
    n.type = ['lowpass', 'lowpass', 'highpass', 'bandpass', 'notch'][p.fType] || 'lowpass';
    n.frequency.value = hzOf(p.cutoff); n.Q.value = p.fType >= 3 ? 0.7 + p.reso / 2 : p.fType === 1 ? p.reso * 0.6 : p.reso;
    for (let i = 0; i < N; i++) fq[i] = 20 * 1000 ** (i / (N - 1));
    n.getFrequencyResponse(fq, mag, ph);
    const yOf = (db) => h * (1 - (clamp(db, -36, 24) + 36) / 60);
    g.beginPath();
    for (let i = 0; i < N; i++) { let db = 20 * Math.log10(mag[i] || 1e-6); if (p.fType === 1) db *= 2; const x = (i / (N - 1)) * w; i ? g.lineTo(x, yOf(db)) : g.moveTo(x, yOf(db)); }
    g.lineWidth = 2; g.strokeStyle = TH().line; g.stroke();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = TH().fill; g.fill();
  } catch (e) { console.error(e); }
}
function drawEnv(cv, p) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 8, 4);
  const A = Math.max(0.002, p.attack), H = p.hold, D = p.decay, S = p.sustain, R = p.release, hold = 0.35;
  const tot = A + H + D + hold + R, X = (s) => 4 + (s / tot) * (w - 8), top = 6, bot = h - 4, Y = (v) => bot - v * (bot - top);
  const pts = [[0, 0], [A, 1], [A + H, 1], [A + H + D, S], [A + H + D + hold, S], [tot, 0]];
  g.beginPath(); pts.forEach(([s, v], i) => (i ? g.lineTo(X(s), Y(v)) : g.moveTo(X(s), Y(v))));
  g.lineWidth = 2; g.strokeStyle = TH().line; g.stroke();
  g.lineTo(X(tot), bot); g.lineTo(X(0), bot); g.closePath(); g.fillStyle = TH().fill; g.fill();
  g.fillStyle = TH().pt; for (const [s, v] of pts.slice(1, 5)) { g.beginPath(); g.arc(X(s), Y(v), 2.6, 0, 7); g.fill(); }
}
function drawSynthDisp(cv, d, p) {
  if (d === 'oscA') drawOsc(cv, p.aWave, p.aLvl, true);
  else if (d === 'oscB') drawOsc(cv, p.bWave, p.bLvl, !!p.bOn);
  else if (d === 'filter') drawFilter(cv, p);
  else if (d === 'env') drawEnv(cv, p);
}
/* Magnitude response of a chain of biquads [[type, freq, gain, Q]] in dB, 20 Hz .. 20 kHz. */
function drawResponse(cv, bands, lo, hi) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 6, 4);
  try {
    if (!FR) { const ctx = new OfflineAudioContext(1, 128, 44100); FR = { ctx, node: ctx.createBiquadFilter() }; }
    const n = FR.node, N = Math.max(2, Math.round(w)), fq = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N), tot = new Float32Array(N);
    for (let i = 0; i < N; i++) fq[i] = 20 * 1000 ** (i / (N - 1));
    for (const [type, f, gain, q] of bands) {
      n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = q;
      n.getFrequencyResponse(fq, mag, ph);
      for (let i = 0; i < N; i++) tot[i] += 20 * Math.log10(mag[i] || 1e-6);
    }
    const yOf = (db) => h * (1 - (clamp(db, lo, hi) - lo) / (hi - lo));
    if (lo < 0 && hi > 0) { const y0 = Math.round(yOf(0)) + 0.5; g.strokeStyle = TH().zero; g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.stroke(); }
    g.beginPath();
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * w; i ? g.lineTo(x, yOf(tot[i])) : g.moveTo(x, yOf(tot[i])); }
    g.lineWidth = 2; g.strokeStyle = TH().line; g.stroke();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = TH().fill; g.fill();
  } catch (e) { console.error(e); }
}
function drawComp(cv, p) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 6, 6);
  const X = (db) => ((db + 60) / 60) * w, Y = (db) => h - ((db + 60) / 60) * h;
  g.strokeStyle = TH().zero; g.beginPath(); g.moveTo(0, h); g.lineTo(w, 0); g.stroke();
  g.beginPath();
  const k = p.knee / 2;
  for (let i = 0; i <= 120; i++) {
    const x = -60 + i / 2;
    let y = x < p.thr - k ? x : x > p.thr + k ? p.thr + (x - p.thr) / p.ratio : x + ((1 / p.ratio - 1) * (x - p.thr + k) ** 2) / (4 * k || 1);
    y += p.gain; i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y));
  }
  g.lineWidth = 2; g.strokeStyle = TH().line; g.stroke();
  g.fillStyle = TH().line; g.beginPath(); g.arc(X(p.thr), Y(p.thr + p.gain), 3, 0, 7); g.fill();
}
function drawFxDisp(cv, d, p) {
  if (d === 'fxeq') drawEq(cv, PW.t.fx.p);
  else if (d === 'fxfilter') drawResponse(cv, [[FX.filter.btype(p.type), LF(p.cut), 0, p.reso]], -36, 24);
  else if (d === 'fxcomp') drawComp(cv, p);
}
function drawPlug() {
  if (!PW.t || !PW.t.draw) return; const p = PW.t.params;
  $$('#pwBody canvas[data-disp]').forEach((cv) => PW.t.draw(cv, cv.dataset.disp, p));
}

/* ---------- EQ point editor ----------
   Click the curve (or anywhere) to add a bell, drag a point (x = frequency, y = gain), wheel over a point
   for its width (Q), double-click or Delete to remove it. The knobs under the curve edit the selected point. */
const EQ_DB = 24, EQ_HIT = 11;
const eqX = (f, w) => (Math.log(f / 20) / Math.log(1000)) * w;
const eqF = (x, w) => clamp(20 * 1000 ** (x / w), 20, 20000);
const eqY = (g, h) => h / 2 - (g / EQ_DB) * (h / 2 - 8);
const eqG = (y, h) => clamp(((h / 2 - y) / (h / 2 - 8)) * EQ_DB, -18, 18);
/* Total response in dB at one frequency. */
function eqDbAt(p, f) {
  if (!FR) { const ctx = new OfflineAudioContext(1, 128, 44100); FR = { ctx, node: ctx.createBiquadFilter() }; }
  const n = FR.node, fq = new Float32Array([f]), mag = new Float32Array(1), ph = new Float32Array(1); let db = 0;
  for (const [type, bf, g, q] of FX.eq.bands(p)) { n.type = type; n.frequency.value = bf; n.gain.value = g; n.Q.value = q; n.getFrequencyResponse(fq, mag, ph); db += 20 * Math.log10(mag[0] || 1e-6); }
  return db;
}
/* Where a point is drawn: bells and shelves at their gain, cuts on the curve. */
function eqPointXY(p, x, w, h) { return [eqX(x.f, w), eqY(x.t >= 3 ? eqDbAt(p, x.f) : x.g, h)]; }
/* Virtual knobs pt/pf/pg/pq read and write the selected point; out is the real param. */
function eqParams(t, p) {
  const sp = () => p.pts[t.sel] || { t: 0, f: 1000, g: 0, q: 1 };
  const o = {};
  Object.defineProperties(o, {
    out: { get: () => p.out, set: (v) => { p.out = v; }, enumerable: true },
    pt: { get: () => sp().t, set: (v) => { if (p.pts[t.sel]) p.pts[t.sel].t = v; } },
    pf: { get: () => hzX(sp().f), set: (v) => { if (p.pts[t.sel]) p.pts[t.sel].f = clamp(LF(v), 20, 20000); } },
    pg: { get: () => sp().g, set: (v) => { if (p.pts[t.sel]) p.pts[t.sel].g = v; } },
    pq: { get: () => sp().q, set: (v) => { if (p.pts[t.sel]) p.pts[t.sel].q = v; } },
  });
  return o;
}
function drawEq(cv, p) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c, th = TH();
  g.fillStyle = th.bg; g.fillRect(0, 0, w, h);
  // grid: decades and dB lines with labels
  g.lineWidth = 1; g.strokeStyle = th.grid; g.beginPath();
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = Math.round(eqX(f, w)) + 0.5; g.moveTo(x, 0); g.lineTo(x, h); }
  for (const d of [-18, -12, -6, 6, 12, 18]) { const y = Math.round(eqY(d, h)) + 0.5; g.moveTo(0, y); g.lineTo(w, y); }
  g.stroke();
  g.strokeStyle = th.zero; g.beginPath(); g.moveTo(0, Math.round(eqY(0, h)) + 0.5); g.lineTo(w, Math.round(eqY(0, h)) + 0.5); g.stroke();
  g.fillStyle = th.text; g.font = '10px Inter, sans-serif'; g.textBaseline = 'bottom';
  for (const [f, l] of [[100, '100'], [1000, '1k'], [10000, '10k']]) g.fillText(l, eqX(f, w) + 3, h - 3);
  g.textBaseline = 'middle';
  for (const d of [-12, 12]) g.fillText(`${d > 0 ? '+' : ''}${d}`, 4, eqY(d, h));
  // curve
  try {
    if (!FR) { const ctx = new OfflineAudioContext(1, 128, 44100); FR = { ctx, node: ctx.createBiquadFilter() }; }
    const n = FR.node, N = Math.max(2, Math.round(w)), fq = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N), tot = new Float32Array(N);
    for (let i = 0; i < N; i++) fq[i] = eqF((i / (N - 1)) * w, w);
    for (const [type, f, gain, q] of FX.eq.bands(p)) {
      n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = q; n.getFrequencyResponse(fq, mag, ph);
      for (let i = 0; i < N; i++) tot[i] += 20 * Math.log10(mag[i] || 1e-6);
    }
    g.beginPath();
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * w, y = eqY(clamp(tot[i], -EQ_DB - 6, EQ_DB + 6), h); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.lineWidth = 2; g.strokeStyle = th.line; g.stroke();
    g.lineTo(w, eqY(0, h)); g.lineTo(0, eqY(0, h)); g.closePath(); g.fillStyle = th.fill; g.fill();
  } catch (e) { console.error(e); }
  // points
  p.pts.forEach((x, i) => {
    const [px, py] = eqPointXY(p, x, w, h), sel = PW.t && PW.t.sel === i;
    g.beginPath(); g.arc(px, py, sel ? 9 : 8, 0, 7);
    g.fillStyle = sel ? th.line : th.dot; g.fill(); g.lineWidth = 2; g.strokeStyle = th.line; g.stroke();
    g.fillStyle = sel ? '#fff' : th.line; g.font = '700 10px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), px, py + 0.5); g.textAlign = 'left';
  });
  if (!p.pts.length) { g.fillStyle = th.text; g.font = '12px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('Click the line to add a point', w / 2, eqY(0, h) - 16); g.textAlign = 'left'; }
}
function eqHit(cv, e) {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, p = PW.t.fx.p;
  let best = -1, bd = EQ_HIT;
  p.pts.forEach((q, i) => { const [px, py] = eqPointXY(p, q, r.width, r.height), d = Math.hypot(px - x, py - y); if (d <= bd) { bd = d; best = i; } });
  return { i: best, x, y, w: r.width, h: r.height };
}
function eqChanged(reselect) {
  if (reselect) { renderPlugBody(); } else for (const k of ['pt', 'pf', 'pg', 'pq']) updateCtl(k);
  drawPlug(); PW.t.onChange && PW.t.onChange();
}
function eqRemove(i) { const t = PW.t, p = t.fx.p; if (!p.pts[i]) return; p.pts.splice(i, 1); t.sel = Math.min(t.sel, p.pts.length - 1); if (t.sel === i) t.sel = -1; eqChanged(true); }
function eqDown(e, cv) {
  e.preventDefault();
  const t = PW.t, p = t.fx.p, hit = eqHit(cv, e);
  let i = hit.i;
  if (i >= 0 && dbl('eqpt' + i)) { eqRemove(i); return; }
  if (i < 0) {
    if (p.pts.length >= EQ_MAX) { toast(`Up to ${EQ_MAX} points.`); return; }
    const f = eqF(hit.x, hit.w), cy = eqY(eqDbAt(p, f), hit.h);
    p.pts.push({ t: 0, f, g: Math.abs(cy - hit.y) <= 8 ? clamp(eqDbAt(p, f), -18, 18) : eqG(hit.y, hit.h), q: 1 });
    i = p.pts.length - 1; dbl('eqpt-new');
  }
  t.sel = i; eqChanged(true);
  const pt = p.pts[i], f0 = pt.f, g0 = pt.g;
  drag(e, (dx, dy, ev) => {
    const k = ev.shiftKey ? 0.25 : 1;
    pt.f = eqF(eqX(f0, hit.w) + dx * k, hit.w);
    if (pt.t < 3) pt.g = +eqG(eqY(g0, hit.h) + dy * k, hit.h).toFixed(1);
    eqChanged(false);
  });
}
function eqWheel(e, cv) {
  const hit = eqHit(cv, e), t = PW.t, i = hit.i >= 0 ? hit.i : -1; if (i < 0) return false;
  e.preventDefault();
  const pt = t.fx.p.pts[i]; pt.q = +clamp(pt.q * (e.deltaY < 0 ? 1 / 1.12 : 1.12), 0.2, 12).toFixed(3);
  if (t.sel !== i) { t.sel = i; eqChanged(true); } else eqChanged(false);
  return true;
}

/* ---------- keyboard ---------- */
const PC_KEYS = 'awsedftgyhujk'; // C..C on the computer keyboard
function renderKeys() {
  const lo = PW.oct * 12 + 12, whites = [], blacks = [];
  for (let k = lo; k <= lo + 24; k++) {
    if (isBlack(k)) blacks.push(k); else whites.push(k);
  }
  const ww = 100 / whites.length;
  $('#pwKb').innerHTML = whites.map((k) => `<button class="w" data-key="${k}" aria-label="${noteName(k)}">${k % 12 === 0 ? `<span>${noteName(k)}</span>` : ''}</button>`).join('')
    + blacks.map((k) => { const i = whites.filter((x) => x < k).length; return `<button class="b" data-key="${k}" style="left:calc(${(i * ww).toFixed(3)}% - ${(ww * 0.3).toFixed(3)}%);width:${(ww * 0.6).toFixed(3)}%" aria-label="${noteName(k)}"></button>`; }).join('');
  $('#pwOct').textContent = `C${PW.oct}`;
}
/* Channel volume knob in the window header (instruments). */
const VOL_DEF = { key: 'vol', label: 'Volume', min: 0, max: 100, def: 80, step: 1, fmt: (v) => `${Math.round(v)}%` };
function drawVol() {
  const el = $('#pwVol'), ch = PW.t && PW.t.ch; if (!ch) return;
  el.innerHTML = `<span class="kv">${VOL_DEF.fmt(ch.vol)}</span>${knobSvg(VOL_DEF, ch.vol)}`; el.setAttribute('aria-valuenow', Math.round(ch.vol));
}
function setVol(v) { const ch = PW.t && PW.t.ch; if (!ch) return; v = Math.round(clamp(v, 0, 100)); if (v === ch.vol) return; ch.vol = v; drawVol(); syncMixer(); }
function hitKey(k, on) {
  const b = $(`#pwKb [data-key="${k}"]`); if (b) b.classList.toggle('on', on);
  if (on && PW.t && PW.t.ch) preview(PW.t.ch, k, 6);
}

function initPlugWin() {
  const dlg = $('#dlgPlug'), body = $('#pwBody');
  $('#pwX').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', closePlug);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('#pwCh').addEventListener('click', () => { const id = PW.t.ch.id; dlg.close(); openItem('channel', id); });
  $('#pwDel').innerHTML = IC.trash;
  $('#pwDel').addEventListener('click', () => { const id = PW.t && PW.t.ch && PW.t.ch.id; if (!id) return; closePlug(); dlg.close(); deleteChannel(id); });
  const vol = $('#pwVol');
  vol.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !PW.t || !PW.t.ch) return; e.preventDefault(); vol.focus();
    if (dbl('pwvol')) { setVol(VOL_DEF.def); return; }
    const v0 = PW.t.ch.vol; vol.classList.add('drag');
    drag(e, (dx, dy, ev) => setVol(v0 + ((dx - dy) / (ev.shiftKey ? 600 : 150)) * 100), () => vol.classList.remove('drag'));
  });
  vol.addEventListener('wheel', (e) => { if (!PW.t || !PW.t.ch) return; e.preventDefault(); setVol(PW.t.ch.vol + Math.sign(-e.deltaY) * 2); }, { passive: false });
  vol.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d || !PW.t || !PW.t.ch) return; e.preventDefault(); e.stopPropagation(); setVol(PW.t.ch.vol + d * 2); });
  addEventListener('resize', () => { if (dlg.open) drawPlug(); });

  body.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && e.target.matches('canvas[data-disp="fxeq"]')) { eqDown(e, e.target); return; }
    const kn = e.target.closest('.pw-kn'); if (!kn || e.button !== 0) return;
    e.preventDefault(); kn.focus();
    const k = kn.dataset.k, x = defOf(k), v0 = PW.t.params[k];
    if (dbl('kn' + k)) { setParam(k, x.def); return; }
    kn.classList.add('drag');
    drag(e, (dx, dy, ev) => setParam(k, v0 + ((dx - dy) / (ev.shiftKey ? 600 : 150)) * (x.max - x.min)), () => kn.classList.remove('drag'));
  });
  body.addEventListener('wheel', (e) => {
    if (e.target.matches('canvas[data-disp="fxeq"]')) { if (!eqWheel(e, e.target)) e.preventDefault(); return; }
    const kn = e.target.closest('.pw-kn'); if (!kn) return; e.preventDefault();
    const k = kn.dataset.k, x = defOf(k);
    setParam(k, PW.t.params[k] + Math.sign(-e.deltaY) * Math.max(x.step, (x.max - x.min) / 50));
  }, { passive: false });
  body.addEventListener('keydown', (e) => {
    const kn = e.target.closest('.pw-kn'); if (!kn) return;
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const k = kn.dataset.k, x = defOf(k);
    setParam(k, PW.t.params[k] + d * Math.max(x.step, (x.max - x.min) / (e.shiftKey ? 200 : 50)));
  });
  body.addEventListener('click', (e) => {
    const sw = e.target.closest('.pw-sel [data-d]');
    if (sw) { const k = sw.closest('.pw-sel').dataset.k, x = defOf(k), n = x.opts.length; setParam(k, (PW.t.params[k] + +sw.dataset.d + n) % n); return; }
    const tg = e.target.closest('[data-tg]');
    if (tg) { const k = tg.dataset.tg; PW.t.params[k] = PW.t.params[k] ? 0 : 1; renderPlugBody(); drawPlug(); PW.t.onChange && PW.t.onChange(); }
  });

  const kb = $('#pwKb');
  kb.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return; e.preventDefault();
    const k = +b.dataset.key; hitKey(k, true);
    const up = () => { hitKey(k, false); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  $('#pwDown').addEventListener('click', () => { PW.oct = Math.max(1, PW.oct - 1); renderKeys(); });
  $('#pwUp').addEventListener('click', () => { PW.oct = Math.min(6, PW.oct + 1); renderKeys(); });
  dlg.addEventListener('keydown', (e) => {
    if (PW.t && PW.t.fx && PW.t.fx.type === 'eq' && PW.t.sel >= 0 && (e.key === 'Delete' || e.key === 'Backspace') && !e.target.closest('.pw-kn, input')) { e.preventDefault(); eqRemove(PW.t.sel); return; }
    if (!PW.t || !PW.t.keys || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('.pw-kn, input')) return;
    if (e.target === dlg && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); stepList(e.key === 'ArrowDown' ? 1 : -1); return; }
    const i = PC_KEYS.indexOf(e.key.toLowerCase());
    if (i >= 0) { e.preventDefault(); const k = PW.oct * 12 + 12 + i; PW.keys.set(e.key.toLowerCase(), k); hitKey(k, true); }
    else if (e.key === 'z') { PW.oct = Math.max(1, PW.oct - 1); renderKeys(); }
    else if (e.key === 'x') { PW.oct = Math.min(6, PW.oct + 1); renderKeys(); }
  });
  dlg.addEventListener('keyup', (e) => { const k = PW.keys.get(e.key.toLowerCase()); if (k != null) { PW.keys.delete(e.key.toLowerCase()); hitKey(k, false); } });
}
