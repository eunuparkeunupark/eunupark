'use strict';
/* The Synth engine (version 2). Two oscillators (18 waves, up to 9 stereo voices each, B can also bend A = FM), sub, noise,
   filter with its own envelope, pitch envelope, mono + glide, two LFOs. Effects run once per channel (plugFx, mixer.js), not per note.
   A channel whose params have no `v` was made before presets existed: it keeps playing through `classic` (plugins.js) and sounds the same. */

/* ---------- waves ----------
   A wave is a list of partials [amplitude, phase] from a formula, or from one cycle drawn as a function (dft). */
const TAU = 2 * Math.PI, WN = 600;
const bump = (k, c, w, g) => g * Math.exp(-(((k - c) / w) ** 2));
const some = (o) => (k) => [o[k] || 0, 0];
function dft(fn, n = 160) {
  const M = 2048, x = Array.from({ length: M }, (_, i) => fn(i / M)), out = [[0, 0]];
  for (let k = 1; k <= n; k++) { let s = 0, c = 0; for (let i = 0; i < M; i++) { const a = (TAU * k * i) / M; s += x[i] * Math.sin(a); c += x[i] * Math.cos(a); } out.push([(2 * Math.hypot(s, c)) / M, Math.atan2(c, s)]); }
  return (k) => out[k] || [0, 0];
}
const WAVES = [
  ['Saw', () => (k) => [1 / k, 0]],
  ['Square', () => (k) => [k % 2 ? 1 / k : 0, 0]],
  ['Triangle', () => (k) => [k % 2 ? 1 / (k * k) : 0, k % 4 === 3 ? Math.PI : 0]],
  ['Sine', () => (k) => [k === 1 ? 1 : 0, 0]],
  ['Pulse', () => (k) => [Math.sin(Math.PI * k * 0.25) / k, Math.PI / 2]],
  ['Thin', () => (k) => [Math.sin(Math.PI * k * 0.09) / k, Math.PI / 2]],
  ['Soft', () => (k) => [1 / k ** 1.75, 0]],
  ['Hyper', () => (k) => [(k % 2 ? 1 : 0.75) / k ** 0.72, k * 0.6]],
  ['Digital', () => (k) => [((0.5 + 0.5 * Math.cos(k * 1.7)) * (k % 3 ? 1 : 0.2)) / k ** 0.62, k * k * 0.31]],
  ['Vowel', () => (k) => [(0.5 + bump(k, 4, 1.4, 5) + bump(k, 7, 1.6, 4) + bump(k, 17, 3, 5)) / k ** 1.25, k * 0.9]],
  ['Vocal O', () => (k) => [(0.7 + bump(k, 2.4, 1, 3) + bump(k, 5, 1.2, 1.4) + bump(k, 15, 2.5, 1.2)) / k ** 1.5, k * 0.5]],
  ['Reed', () => (k) => [((k % 2 ? 1 : 0.28) * (1 + bump(k, 5, 2, 2.2))) / k ** 1.15, k * 0.2]],
  ['Organ', () => some({ 1: 1, 2: 0.8, 3: 0.5, 4: 0.45, 6: 0.25, 8: 0.3, 10: 0.08, 12: 0.1, 16: 0.12 })],
  ['Bell', () => some({ 1: 1, 3: 0.5, 4: 0.16, 7: 0.36, 11: 0.22, 16: 0.12, 23: 0.07 })],
  ['Glass', () => some({ 1: 1, 2: 0.12, 5: 0.34, 9: 0.16, 14: 0.12, 21: 0.05 })],
  ['Metal', () => (k) => [k < 48 && [1, 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47].includes(k) ? 1 / k ** 0.45 : 0, k * 1.3]],
  ['Chip', () => dft((p) => Math.round((p < 0.5 ? p * 4 - 1 : 3 - p * 4) * 4) / 4)],
  ['Growl', () => dft((p) => Math.sin(TAU * p + 2.6 * Math.sin(TAU * p) + 1.1 * Math.sin(TAU * 3 * p)))],
  ['Fold', () => dft((p) => Math.sin(4.4 * Math.sin(TAU * p) + 0.5))],
];
const WAVE2 = WAVES.map((w) => w[0]);
const PART = new Map(); // wave index -> partials function
const partials = (i) => { let f = PART.get(i); if (!f) { f = WAVES[i][1](); PART.set(i, f); } return f; };
const PH = 7; // start phases per wave, so the voices of a unison don't all start at zero
const WTC = new WeakMap();
function waveOf(ctx, i, ph) {
  let m = WTC.get(ctx); if (!m) { m = new Map(); WTC.set(ctx, m); }
  const id = i * PH + ph; let w = m.get(id);
  if (!w) {
    const f = partials(i), re = new Float32Array(WN), im = new Float32Array(WN), psi = (ph / PH) * TAU;
    for (let k = 1; k < WN; k++) { const [a, p] = f(k); re[k] = a * Math.sin(p + k * psi); im[k] = a * Math.cos(p + k * psi); }
    w = ctx.createPeriodicWave(re, im); m.set(id, w);
  }
  return w;
}
const SHAPE = new Map();
function waveShape(i) { // one cycle for the drawing, -1..1
  let s = SHAPE.get(i); if (s) return s;
  const f = partials(i), n = 160; s = new Float32Array(n); let m = 0;
  for (let k = 1; k <= 64; k++) { const [a, p] = f(k); if (a) for (let j = 0; j < n; j++) s[j] += a * Math.sin((TAU * k * j) / n + p); }
  for (const v of s) m = Math.max(m, Math.abs(v)); for (let j = 0; j < n; j++) s[j] /= m || 1;
  SHAPE.set(i, s); return s;
}

/* ---------- noise ---------- */
const NOISES = ['White', 'Pink', 'Vinyl'], NBUF = new WeakMap();
function noiseOf(ctx, type) {
  if (!type) return noiseBuf(ctx);
  let m = NBUF.get(ctx); if (!m) { m = {}; NBUF.set(ctx, m); }
  if (!m[type]) {
    const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let a = 0, c = 0, e = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.997 * a + 0.03 * w; c = 0.96 * c + 0.08 * w; e = 0.6 * e + 0.25 * w; d[i] = (a + c + e) * 1.4;
      if (type === 2) d[i] *= 0.18;
    }
    if (type === 2) for (let k = 0; k < 46; k++) { const at = Math.floor(Math.random() * (n - 400)), g = 0.3 + Math.random() * 0.9; for (let j = 0; j < 90; j++) d[at + j] += g * (Math.random() * 2 - 1) * Math.exp(-j / 14); }
    m[type] = b;
  }
  return m[type];
}
const DRV = new Map(); // drive -> curve
function driveCurve(d) {
  let c = DRV.get(d); if (c) return c;
  const k = 1 + d / 9; c = new Float32Array(1025);
  for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(k * (x + 0.06 * x * x)) / Math.tanh(k); }
  DRV.set(d, c); return c;
}

/* ---------- running notes ----------
   Mono channels stop the note before; live, the oldest notes give way when too many oscillators run at once. `out` is one channel in one graph. */
/* Read a moving knob once per 128 samples (3 ms) instead of for every sample: the same to the ear, several times less work. */
const kr = (...ps) => { for (const p of ps) try { p.automationRate = 'k-rate'; } catch {} };
const VOX = { max: matchMedia('(pointer: coarse)').matches ? 120 : 230, list: [] }, LASTV = new WeakMap();
let LASTREC = null; // the voice made last (bounce.js reads when it ends)
function trackVoice(ctx, v) {
  LASTREC = v;
  if (ctx !== AU.ctx) return;
  const now = ctx.currentTime; VOX.list = VOX.list.filter((x) => x.end > now);
  let n = v.cost; for (const x of VOX.list) n += x.cost;
  for (const x of VOX.list) { if (n <= VOX.max) break; n -= x.cost; x.cut(Math.max(now, Math.min(v.t, now + 0.2))); }
  VOX.list = VOX.list.filter((x) => !x.off); VOX.list.push(v);
}
/* A voice's last gain and the things to stop: { gain, srcs } -> voice record. */
function voiceRec(gain, srcs, t, end, cost) {
  return { t, end, cost, off: false, cut(at) { if (this.off) return; this.off = true; gain.gain.setTargetAtTime(0, at, 0.006); for (const s of srcs) { try { s.stop(at + 0.06); } catch (e) { /* not started */ } } } };
}
/* Add an envelope (0..1 * peak) to a param through a constant source. */
function envSrc(ctx, t, end, peak, A, D, S, R, stopAt) {
  const c = ctx.createConstantSource(), o = c.offset; o.setValueAtTime(0, t);
  if (A > 0.003) o.linearRampToValueAtTime(peak, t + A); else o.setValueAtTime(peak, t);
  const rel = Math.max(end, t + A + 0.001);
  if (rel > t + A) o.setTargetAtTime(peak * S, t + A, Math.max(0.004, D / 3));
  o.setTargetAtTime(0, rel, Math.max(0.01, R / 3));
  c.start(t); c.stop(stopAt); return c;
}

/* ---------- params ---------- */
const cut2 = (x) => 30 * 2 ** (x * 0.093); // 0..100 -> 30 Hz .. 18.9 kHz
const fHz = (h) => (h < 1000 ? `${Math.round(h)} Hz` : `${(h / 1000).toFixed(1)} kHz`);
const sgn = (u) => (v) => `${v > 0 ? '+' : ''}${Math.round(v)}${u}`;
const LFO_T = ['1/1', '1/2', '1/4', '1/8', '1/8T', '1/16', '1/32'], LFO_B = [0.25, 0.5, 1, 2, 3, 4, 8]; // cycles per beat
const LFO_D = ['Cutoff', 'Pitch', 'Volume', 'Pan', 'FM'];
/* Effects every instrument has in its own window. They run in the channel's strip before the mixer effects. */
const XFX = [
  K('xDist', 'Distort', 0, 100, 1, 0), K('xCho', 'Chorus', 0, 100, 1, 0), K('xDly', 'Delay', 0, 100, 1, 0), SW('xDlyT', 'Time', ['1/2', '1/4 dotted', '1/4', '1/8 dotted', '1/8', '1/16'], 3),
  K('xRev', 'Reverb', 0, 100, 1, 0), K('xSize', 'Size', 0, 100, 1, 40),
];
const XUI = { title: 'Effects', span: 12, keys: ['xDist', 'xCho', 'xDly', 'xDlyT', 'xRev', 'xSize'] };
const VOLK = K('vol', 'Level', 0, 100, 1, 50);
FX.trim = { build(ctx) { const g = ctx.createGain(); return { in: g, out: g, set(p, now) { if (now) g.gain.value = p.g; else g.gain.setTargetAtTime(p.g, ctx.currentTime, 0.02); } }; } }; // not in the effect menu
function plugFx(ch) {
  const p = ch.plugin && ch.plugin.params; if (!p || !p.v) return [];
  const n = (k, d) => (Number.isFinite(p[k]) ? clamp(p[k], 0, 100) : d), out = [];
  const add = (type, on, q) => { if (on) out.push({ type, on: true, p: q }); };
  const di = n('xDist', 0), ch_ = n('xCho', 0), de = n('xDly', 0), re = n('xRev', 0);
  add('dist', di > 0, { drive: di * 0.6, tone: 92, out: 0, mix: 100 });
  add('chorus', ch_ > 0, { rate: 0.7, depth: 30 + ch_ * 0.3, width: 100, mix: ch_ * 0.6 });
  add('delay', de > 0, { time: clamp(Math.round(n('xDlyT', 3)), 0, 5), fb: 30 + de * 0.3, tone: 74, ping: 1, mix: de * 0.6 });
  add('reverb', re > 0, { size: n('xSize', 40), pre: 0.015, tone: 77, mix: re * 0.75 });
  add('trim', true, { g: (n('vol', 50) / 50) ** 2 }); // Level: after the effects, so it doesn't change how hard they are driven
  return out;
}

const OSC = (o, on, d) => [
  ...(on ? [K('bOn', 'On', 0, 1, 1, 0)] : []), SW(o + 'Wave', 'Wave', WAVE2, d.w), K(o + 'Oct', 'Octave', -3, 3, 1, 0, sgn('')), K(o + 'Semi', 'Semi', -12, 12, 1, 0, sgn('')), K(o + 'Fine', 'Fine', -100, 100, 1, 0, sgn('')),
  K(o + 'Uni', 'Unison', 1, 9, 1, d.u), K(o + 'Det', 'Detune', 0, 100, 1, 20), K(o + 'Wid', 'Width', 0, 100, 1, 70), K(o + 'Lvl', 'Level', 0, 100, 1, d.l),
];
const synthV1 = PLUGINS.synth;
PLUGINS.synth = {
  name: 'Synth', desc: 'Leads, plucks, bells, pads, 808s', letter: 'Sy', classic: synthV1,
  params: [
    ...OSC('a', false, { w: 0, u: 5, l: 80 }), ...OSC('b', true, { w: 1, u: 1, l: 60 }), K('fm', 'FM', 0, 100, 1, 0),
    SW('subWave', 'Wave', ['Sine', 'Triangle', 'Square'], 0), SW('subOct', 'Octave', ['0', '-1', '-2'], 1), K('subLvl', 'Level', 0, 100, 1, 0),
    SW('nType', 'Type', NOISES, 0), K('noise', 'Level', 0, 100, 1, 0), K('nDec', 'Decay', 0, 2, 0.01, 0, (v) => (v ? sec(v) : 'Hold')),
    SW('fType', 'Type', ['Low 12', 'Low 24', 'High', 'Band', 'Notch'], 1), K('cutoff', 'Cutoff', 0, 100, 0.5, 75, (v) => fHz(cut2(v))), K('reso', 'Res', 0, 20, 0.5, 2, (v) => v.toFixed(1)),
    K('drive', 'Drive', 0, 100, 1, 0), K('fEnv', 'Env', -100, 100, 1, 0, sgn('')), K('fKey', 'Key', 0, 100, 1, 30), K('fVel', 'Velocity', 0, 100, 1, 20),
    K('fA', 'Attack', 0, 4, 0.005, 0, sec), K('fD', 'Decay', 0.01, 4, 0.01, 0.4, sec), K('fS', 'Sustain', 0, 1, 0.01, 0, (v) => `${Math.round(v * 100)}%`), K('fR', 'Release', 0.01, 4, 0.01, 0.3, sec),
    K('attack', 'Attack', 0, 4, 0.005, 0.005, sec), K('hold', 'Hold', 0, 1, 0.005, 0, sec), K('decay', 'Decay', 0.01, 6, 0.01, 0.4, sec), K('sustain', 'Sustain', 0, 1, 0.01, 0.8, (v) => `${Math.round(v * 100)}%`), K('release', 'Release', 0.01, 5, 0.01, 0.2, sec),
    SW('mono', 'Voices', ['Poly', 'Mono'], 0), K('glide', 'Glide', 0, 1, 0.005, 0, sec), K('pAmt', 'Pitch env', -48, 48, 1, 0, sgn(' st')), K('pDec', 'Pitch time', 0.005, 1, 0.005, 0.05, sec),
    SW('l1Rate', 'Rate', LFO_T, 2), K('l1Amt', 'Amount', 0, 100, 1, 0), SW('l1Dest', 'Target', LFO_D, 0),
    K('l2Hz', 'Rate', 0.05, 12, 0.05, 5, (v) => `${v.toFixed(2)} Hz`), K('l2Amt', 'Amount', 0, 100, 1, 0), SW('l2Dest', 'Target', LFO_D, 1), K('l2Del', 'Delay', 0, 2, 0.01, 0.3, sec),
    ...XFX, VOLK,
  ],
  ui: [
    { title: 'OSC A', span: 4, display: 'osc:a', keys: ['aWave', 'aOct', 'aSemi', 'aFine', 'aUni', 'aDet', 'aWid', 'aLvl'] },
    { title: 'OSC B', span: 4, display: 'osc:b', toggle: 'bOn', keys: ['bWave', 'bOct', 'bSemi', 'bFine', 'bUni', 'bDet', 'bWid', 'bLvl'] },
    { title: 'Filter', span: 4, display: 'filter', keys: ['fType', 'cutoff', 'reso', 'drive', 'fEnv', 'fKey', 'fVel'] },
    { title: 'Amp env', span: 4, display: 'env:attack,hold,decay,sustain,release', keys: ['attack', 'hold', 'decay', 'sustain', 'release'] },
    { title: 'Filter env', span: 4, display: 'env:fA,,fD,fS,fR', keys: ['fA', 'fD', 'fS', 'fR'] },
    { title: 'Voice', span: 4, keys: ['mono', 'glide', 'pAmt', 'pDec', 'fm', 'vol'] },
    { title: 'LFO 1', span: 3, keys: ['l1Rate', 'l1Amt', 'l1Dest'] },
    { title: 'LFO 2', span: 4, keys: ['l2Dest', 'l2Hz', 'l2Amt', 'l2Del'] },
    { title: 'Sub', span: 2, keys: ['subWave', 'subOct', 'subLvl'] },
    { title: 'Noise', span: 3, keys: ['nType', 'noise', 'nDec'] },
    XUI,
  ],
  draw(cv, d, p) {
    if (d.startsWith('osc:')) { const o = d[4], c = canvasCtx(cv); if (c) drawWave(c, waveShape(p[o + 'Wave']), p[o + 'Lvl'], o === 'a' || !!p.bOn); return; }
    if (d === 'filter') drawFilter(cv, p, cut2);
    else if (d.startsWith('env:')) { const [a, h, dc, s, r] = d.slice(4).split(','); drawEnv(cv, { attack: p[a], hold: h ? p[h] : 0, decay: p[dc], sustain: p[s], release: p[r] }); }
  },
  voice(ctx, out, key, t, dur, amp, p) {
    const f = hz(key), end = t + Math.max(dur, 0.01), last = LASTV.get(out), srcs = [];
    if (last && last.t > t + 0.5) LASTV.delete(out);
    const vg = ctx.createGain(), ag = ctx.createGain(); ag.connect(vg);
    const stopAt = adsr(ag.gain, t, end, amp * 0.3, p.attack, p.hold, p.decay, p.sustain, p.release);
    const run = (s, at = 0) => { s.start(t, ...(at ? [at] : [])); s.stop(stopAt); srcs.push(s); return s; };
    // pan (LFO only) after everything else
    let pan = null; if ((p.l1Amt && p.l1Dest === 3) || (p.l2Amt && p.l2Dest === 3)) { pan = ctx.createStereoPanner(); vg.connect(pan); pan.connect(out); } else vg.connect(out);
    // filter
    const nF = p.fType === 1 ? 2 : 1, fs = [];
    const base = clamp(cut2(p.cutoff) * 2 ** (((key - 60) / 12) * (p.fKey / 100) + (amp - 0.8) * 2.5 * (p.fVel / 100)), 25, 19000);
    for (let i = 0; i < nF; i++) { const b = ctx.createBiquadFilter(); b.type = ['lowpass', 'lowpass', 'highpass', 'bandpass', 'notch'][p.fType] || 'lowpass'; b.Q.value = p.fType >= 3 ? 0.7 + p.reso / 2 : nF === 2 ? p.reso * 0.6 : p.reso; b.frequency.value = base; kr(b.frequency, b.detune, b.Q, b.gain); if (i) fs[i - 1].connect(b); fs.push(b); }
    const trem = ctx.createGain(); fs[nF - 1].connect(trem); trem.connect(ag);
    if (p.fEnv) { const e = envSrc(ctx, t, end, p.fEnv * 84, p.fA, p.fD, p.fS, p.fR, stopAt); srcs.push(e); for (const b of fs) e.connect(b.detune); }
    let mix = fs[0];
    if (p.drive > 0) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(p.drive); ws.oversample = '2x'; ws.connect(fs[0]); mix = ws; }
    // pitch: one source moves every oscillator (glide, pitch envelope, LFO)
    const slide = p.mono && p.glide > 0 && last && last.key !== key && t - last.noteEnd < 0.15 && t > last.t;
    let bus = null; const pitch = () => { if (!bus) { bus = run(ctx.createConstantSource()); bus.offset.setValueAtTime(0, t); } return bus; };
    const tune = ctx.createGain(); // everything that bends the pitch meets here
    let bent = false;
    if (slide || p.pAmt) {
      const o = pitch().offset; bent = true; bus.connect(tune);
      if (slide) { o.setValueAtTime((last.key - key) * 100, t); o.linearRampToValueAtTime(0, t + p.glide); }
      if (p.pAmt) { const c = run(ctx.createConstantSource()); c.offset.setValueAtTime(p.pAmt * 100, t); c.offset.setTargetAtTime(0, t, p.pDec / 3); c.connect(tune); }
    }
    const lfoPitch = (p.l1Amt && p.l1Dest === 1) || (p.l2Amt && p.l2Dest === 1); if (lfoPitch) bent = true;
    // oscillators
    let cost = 0, fmG = null; const h0 = Math.round(key * 7 + t * 97) || 0; // start phases: different per note, the same in every render
    const osc = (o, dest) => {
      const uni = p[o + 'Uni'], det = p[o + 'Det'], wid = (p[o + 'Wid'] / 100) * (uni > 1 ? 1 : 0), lvl = p[o + 'Lvl'] / 100; if (lvl <= 0) return [];
      const cents = p[o + 'Oct'] * 1200 + p[o + 'Semi'] * 100 + p[o + 'Fine'], g = ctx.createGain(); g.gain.value = (lvl * 0.75) / Math.sqrt(uni); g.connect(dest);
      const side = wid ? [-1, 0, 1].map((s) => { if (!s) return g; const pn = ctx.createStereoPanner(); pn.pan.value = s * wid; pn.connect(g); return pn; }) : null, list = [];
      for (let i = 0; i < uni; i++) {
        const x = ctx.createOscillator(); x.setPeriodicWave(waveOf(ctx, p[o + 'Wave'], uni > 1 ? (h0 + i * 3) % PH : 0)); x.frequency.value = f;
        const u = uni > 1 ? (i / (uni - 1)) * 2 - 1 : 0; // outer voices spread more than inner ones, like a supersaw
        x.detune.value = cents + Math.sign(u) * Math.abs(u) ** 1.25 * det * 0.5; if (!p.pAmt) kr(x.detune); if (bent) tune.connect(x.detune);
        x.connect(side ? side[Math.abs(u) < 0.2 ? 1 : i % 2 ? 0 : 2] : g); run(x); list.push(x); cost++;
      }
      return list;
    };
    const A = osc('a', mix), fmOn = p.fm > 0 || (p.l1Amt && p.l1Dest === 4) || (p.l2Amt && p.l2Dest === 4);
    if (p.bOn) osc('b', mix);
    if (fmOn && A.length) { // B's pitch and wave bend A; B can be silent itself
      const m = ctx.createOscillator(); m.setPeriodicWave(waveOf(ctx, p.bWave, 0)); m.frequency.value = f; m.detune.value = p.bOct * 1200 + p.bSemi * 100 + p.bFine; if (!p.pAmt) kr(m.detune); if (bent) tune.connect(m.detune);
      fmG = ctx.createGain(); const dp = f * (p.fm / 100) ** 1.6 * 9; fmG.gain.setValueAtTime(dp, t); fmG.gain.setTargetAtTime(dp * (0.25 + 0.75 * p.fS), t, Math.max(0.01, p.fD / 3));
      m.connect(fmG); for (const x of A) fmG.connect(x.frequency); run(m); cost++;
    }
    if (p.subLvl > 0) { const o = ctx.createOscillator(); o.type = ['sine', 'triangle', 'square'][p.subWave]; o.frequency.value = f / 2 ** p.subOct; if (bent) tune.connect(o.detune); const g = ctx.createGain(); g.gain.value = p.subLvl / 110; o.connect(g); g.connect(p.drive ? mix : trem); run(o); cost++; }
    if (p.noise > 0) {
      const n = ctx.createBufferSource(); n.buffer = noiseOf(ctx, p.nType); n.loop = true; const g = ctx.createGain(), v = (p.noise / 100) ** 1.5 * 0.6; g.gain.setValueAtTime(v, t); if (p.nDec) g.gain.setTargetAtTime(0, t, p.nDec / 3);
      n.connect(g); g.connect(mix); run(n, Math.random() * 0.9 + 0.001);
    }
    // LFOs
    const lfo = (rate, amt, dest, delay) => {
      if (!amt) return; const l = ctx.createOscillator(), g = ctx.createGain(), to = (v) => { if (delay) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + delay); } else g.gain.value = v; };
      l.frequency.value = rate; l.connect(g); run(l);
      if (dest === 0) { to(amt * 24); for (const b of fs) g.connect(b.detune); }
      else if (dest === 1) { to((amt / 100) ** 2 * 1200); g.connect(tune); }
      else if (dest === 2) { trem.gain.value *= 1 - amt / 200; to(amt / 200); g.connect(trem.gain); }
      else if (dest === 3 && pan) { to(amt / 100); g.connect(pan.pan); }
      else if (dest === 4 && fmG) { to(f * (amt / 100) * 4); g.connect(fmG.gain); }
    };
    lfo((curBpm() / 60) * LFO_B[p.l1Rate], p.l1Amt, p.l1Dest, 0); lfo(p.l2Hz, p.l2Amt, p.l2Dest, p.l2Del);
    const rec = voiceRec(vg, srcs, t, stopAt, cost + 1);
    if (p.mono) { if (last && last.t <= t) last.cut(t); LASTV.set(out, Object.assign(rec, { key, noteEnd: end })); }
    trackVoice(ctx, rec);
  },
};
function drawWave([g, w, h], s, lvl, on) {
  grid(g, w, h, 8, 4);
  const th = TH(), mid = h / 2, a = (h / 2 - 6) * (0.25 + 0.75 * lvl / 100);
  g.strokeStyle = th.zero; g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(w, mid + 0.5); g.stroke(); g.beginPath();
  for (let x = 0; x <= w; x++) { const y = mid - s[Math.floor((x / w) * 1.5 * s.length) % s.length] * a; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
  g.lineWidth = 2; g.strokeStyle = on ? th.line : th.off; g.stroke(); g.lineTo(w, mid); g.lineTo(0, mid); g.closePath(); g.fillStyle = on ? th.fill : th.offFill; g.fill();
}
