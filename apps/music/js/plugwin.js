'use strict';
/* Plugin window: a dark panel of knobs (laid out by PLUGINS[id].ui), drawings for the Synth
   (oscillator waves, filter response, envelope) and a small keyboard to try the sound.
   Knobs write straight into the channel's plugin.params; one window session is one undo step. */

const PW = { ch: null, oct: 4, keys: new Map() };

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

/* ---------- open / render ---------- */
function openPlug(id) {
  const ch = chById(id); if (!ch || !ch.plugin) return;
  const pl = PLUGINS[ch.plugin.id];
  if (!pl) { openItem('channel', id); return; }
  stopListen && stopListen();
  ch.plugin.params = plugParams(ch); // fills defaults, upgrades old saves
  PW.ch = ch; beginEdit();
  const dlg = $('#dlgPlug');
  dlg.style.setProperty('--cc', ch.color);
  $('#pwLogo').textContent = pl.name.toUpperCase();
  $('#pwName').textContent = ch.name;
  renderPlugBody();
  renderKeys();
  dlg.showModal();
  drawPlug();
}
function renderPlugBody() {
  const ch = PW.ch, pl = PLUGINS[ch.plugin.id], p = ch.plugin.params, byKey = new Map(pl.params.map((x) => [x.key, x]));
  $('#pwBody').innerHTML = pl.ui.map((s) => {
    const off = s.toggle && !p[s.toggle];
    const head = `<h5>${s.toggle ? `<button class="led${off ? '' : ' on'}" data-tg="${s.toggle}" aria-label="Turn ${esc(s.title)} ${off ? 'on' : 'off'}" aria-pressed="${!off}"></button>` : '<i class="led on"></i>'}${esc(s.title)}</h5>`;
    const disp = s.display ? `<canvas class="pw-disp" data-disp="${s.display}"></canvas>` : '';
    return `<section class="pw-sec${off ? ' off' : ''}" style="--span:${s.span || 4}">${head}${disp}<div class="pw-ctl">${s.keys.map((k) => ctlHTML(byKey.get(k), p[k])).join('')}</div></section>`;
  }).join('');
}
function updateCtl(k) {
  const ch = PW.ch, x = PLUGINS[ch.plugin.id].params.find((q) => q.key === k), v = ch.plugin.params[k];
  const el = $(`#pwBody [data-k="${k}"]`); if (!el || !x) return;
  if (x.opts) el.querySelector('.pw-sw span').textContent = x.opts[v];
  else { el.querySelector('svg').outerHTML = knobSvg(x, v); el.querySelector('.kv').textContent = x.fmt(v); el.setAttribute('aria-valuenow', v); }
}
function setParam(k, v) {
  const ch = PW.ch, x = PLUGINS[ch.plugin.id].params.find((q) => q.key === k); if (!x) return;
  const st = x.step || 1, nv = +clamp(Math.round((v - x.min) / st) * st + x.min, x.min, x.max).toFixed(4);
  if (ch.plugin.params[k] === nv) return;
  ch.plugin.params[k] = nv; updateCtl(k); drawPlug();
}
function closePlug() {
  if (!PW.ch) return;
  PW.ch = null; endEdit(); scheduleSave && scheduleSave();
}

/* ---------- drawings (Synth) ---------- */
function canvasCtx(cv) {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  if (!r.width) return null;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  const g = cv.getContext('2d'); g.scale(d, d); return [g, r.width, r.height];
}
const ACC = '#a996ff';
function grid(g, w, h, nx, ny) {
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath();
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
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(w, mid + 0.5); g.stroke();
  g.beginPath();
  for (let x = 0; x <= w; x++) { const y = mid - waveAt(wave, ((x / w) * 1.5) % 1) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.lineWidth = 2; g.strokeStyle = on ? ACC : 'rgba(255,255,255,.25)'; g.stroke();
  g.lineTo(w, mid); g.lineTo(0, mid); g.closePath(); g.fillStyle = on ? 'rgba(169,150,255,.16)' : 'rgba(255,255,255,.04)'; g.fill();
}
let FR = null; // { ctx, node }
function drawFilter(cv, p) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 6, 4);
  try {
    if (!FR) { const ctx = new OfflineAudioContext(1, 128, 44100); FR = { ctx, node: ctx.createBiquadFilter() }; }
    const n = FR.node, N = Math.max(2, Math.round(w)), fq = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N);
    n.type = ['lowpass', 'lowpass', 'highpass', 'bandpass'][p.fType] || 'lowpass';
    n.frequency.value = cutoffHz(p.cutoff); n.Q.value = p.fType === 3 ? 0.7 + p.reso / 2 : p.fType === 1 ? p.reso * 0.6 : p.reso;
    for (let i = 0; i < N; i++) fq[i] = 20 * 1000 ** (i / (N - 1));
    n.getFrequencyResponse(fq, mag, ph);
    const yOf = (db) => h * (1 - (clamp(db, -36, 24) + 36) / 60);
    g.beginPath();
    for (let i = 0; i < N; i++) { let db = 20 * Math.log10(mag[i] || 1e-6); if (p.fType === 1) db *= 2; const x = (i / (N - 1)) * w; i ? g.lineTo(x, yOf(db)) : g.moveTo(x, yOf(db)); }
    g.lineWidth = 2; g.strokeStyle = ACC; g.stroke();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = 'rgba(169,150,255,.16)'; g.fill();
  } catch (e) { console.error(e); }
}
function drawEnv(cv, p) {
  const c = canvasCtx(cv); if (!c) return; const [g, w, h] = c;
  grid(g, w, h, 8, 4);
  const A = Math.max(0.002, p.attack), H = p.hold, D = p.decay, S = p.sustain, R = p.release, hold = 0.35;
  const tot = A + H + D + hold + R, X = (s) => 4 + (s / tot) * (w - 8), top = 6, bot = h - 4, Y = (v) => bot - v * (bot - top);
  const pts = [[0, 0], [A, 1], [A + H, 1], [A + H + D, S], [A + H + D + hold, S], [tot, 0]];
  g.beginPath(); pts.forEach(([s, v], i) => (i ? g.lineTo(X(s), Y(v)) : g.moveTo(X(s), Y(v))));
  g.lineWidth = 2; g.strokeStyle = ACC; g.stroke();
  g.lineTo(X(tot), bot); g.lineTo(X(0), bot); g.closePath(); g.fillStyle = 'rgba(169,150,255,.16)'; g.fill();
  g.fillStyle = '#fff'; for (const [s, v] of pts.slice(1, 5)) { g.beginPath(); g.arc(X(s), Y(v), 2.6, 0, 7); g.fill(); }
}
function drawPlug() {
  if (!PW.ch) return; const p = PW.ch.plugin.params;
  $$('#pwBody canvas[data-disp]').forEach((cv) => {
    const d = cv.dataset.disp;
    if (d === 'oscA') drawOsc(cv, p.aWave, p.aLvl, true);
    else if (d === 'oscB') drawOsc(cv, p.bWave, p.bLvl, !!p.bOn);
    else if (d === 'filter') drawFilter(cv, p);
    else if (d === 'env') drawEnv(cv, p);
  });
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
function hitKey(k, on) {
  const b = $(`#pwKb [data-key="${k}"]`); if (b) b.classList.toggle('on', on);
  if (on && PW.ch) preview(PW.ch, k, 6);
}

function initPlugWin() {
  const dlg = $('#dlgPlug'), body = $('#pwBody');
  $('#pwX').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', closePlug);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('#pwCh').addEventListener('click', () => { const id = PW.ch.id; dlg.close(); openItem('channel', id); });
  addEventListener('resize', () => { if (dlg.open) drawPlug(); });

  body.addEventListener('pointerdown', (e) => {
    const kn = e.target.closest('.pw-kn'); if (!kn || e.button !== 0) return;
    e.preventDefault(); kn.focus();
    const k = kn.dataset.k, x = PLUGINS[PW.ch.plugin.id].params.find((q) => q.key === k), v0 = PW.ch.plugin.params[k];
    if (dbl('kn' + k)) { setParam(k, x.def); return; }
    kn.classList.add('drag');
    drag(e, (dx, dy, ev) => setParam(k, v0 + ((dx - dy) / (ev.shiftKey ? 600 : 150)) * (x.max - x.min)), () => kn.classList.remove('drag'));
  });
  body.addEventListener('wheel', (e) => {
    const kn = e.target.closest('.pw-kn'); if (!kn) return; e.preventDefault();
    const k = kn.dataset.k, x = PLUGINS[PW.ch.plugin.id].params.find((q) => q.key === k);
    setParam(k, PW.ch.plugin.params[k] + Math.sign(-e.deltaY) * Math.max(x.step, (x.max - x.min) / 50));
  }, { passive: false });
  body.addEventListener('keydown', (e) => {
    const kn = e.target.closest('.pw-kn'); if (!kn) return;
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const k = kn.dataset.k, x = PLUGINS[PW.ch.plugin.id].params.find((q) => q.key === k);
    setParam(k, PW.ch.plugin.params[k] + d * Math.max(x.step, (x.max - x.min) / (e.shiftKey ? 200 : 50)));
  });
  body.addEventListener('click', (e) => {
    const sw = e.target.closest('.pw-sel [data-d]');
    if (sw) { const k = sw.closest('.pw-sel').dataset.k, x = PLUGINS[PW.ch.plugin.id].params.find((q) => q.key === k), n = x.opts.length; setParam(k, (PW.ch.plugin.params[k] + +sw.dataset.d + n) % n); return; }
    const tg = e.target.closest('[data-tg]');
    if (tg) { const k = tg.dataset.tg; PW.ch.plugin.params[k] = PW.ch.plugin.params[k] ? 0 : 1; renderPlugBody(); drawPlug(); }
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
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('.pw-kn')) return;
    const i = PC_KEYS.indexOf(e.key.toLowerCase());
    if (i >= 0) { e.preventDefault(); const k = PW.oct * 12 + 12 + i; PW.keys.set(e.key.toLowerCase(), k); hitKey(k, true); }
    else if (e.key === 'z') { PW.oct = Math.max(1, PW.oct - 1); renderKeys(); }
    else if (e.key === 'x') { PW.oct = Math.min(6, PW.oct + 1); renderKeys(); }
  });
  dlg.addEventListener('keyup', (e) => { const k = PW.keys.get(e.key.toLowerCase()); if (k != null) { PW.keys.delete(e.key.toLowerCase()); hitKey(k, false); } });
}
