'use strict';
/* EP Music official plugins, first generation: songs made before presets still play through these (PLUGINS[id].classic).
   The current engines are synth.js and sampler.js, their sounds presets.js. A channel with { plugin: { id, params } } plays through PLUGINS[id].voice
   instead of a sound file. Only plugins in this list can be added (channel list +). All sound is Web Audio.
   Param: { key, label, min, max, step, def, fmt } or a switch { key, label, opts: [...], def } (value = index).
   ui: sections for the plugin window (plugwin.js): { title, keys, span, display?, toggle? }. */

const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const NOISE = new WeakMap(); // ctx -> 1 s white noise buffer
function noiseBuf(ctx) {
  let b = NOISE.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, b);
  }
  return b;
}
const cutoffHz = (x) => 60 * 2 ** (x * 0.075); // 0..100 -> 60 Hz .. ~10.9 kHz
const curBpm = () => (typeof P !== 'undefined' && P ? P.bpm : 120);
const PULSE = new WeakMap();
function pulseWave(ctx) { // 25% pulse
  let w = PULSE.get(ctx);
  if (!w) {
    const n = 48, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { re[k] = (2 / (k * Math.PI)) * Math.sin(2 * k * Math.PI * 0.25); im[k] = (2 / (k * Math.PI)) * (1 - Math.cos(2 * k * Math.PI * 0.25)); }
    w = ctx.createPeriodicWave(re, im); PULSE.set(ctx, w);
  }
  return w;
}
const WAVE_NAMES = ['Saw', 'Square', 'Triangle', 'Sine', 'Pulse'];
function setWave(ctx, o, i) { if (i === 4) o.setPeriodicWave(pulseWave(ctx)); else o.type = ['sawtooth', 'square', 'triangle', 'sine'][i] || 'sawtooth'; }

/* Gain envelope with attack/hold/decay/sustain and a release that starts at the end of the note. */
function adsr(param, t, end, peak, A, H, D, S, R) {
  A = Math.max(0.002, A); D = Math.max(0.01, D); R = Math.max(0.01, R);
  param.setValueAtTime(0, t); param.linearRampToValueAtTime(peak, t + A);
  const rel = Math.max(end, t + A);
  if (rel > t + A + H) { if (H > 0) param.setValueAtTime(peak, t + A + H); param.setTargetAtTime(peak * S, t + A + H, D / 3); }
  param.setTargetAtTime(0, rel, R / 3);
  return rel + R * 4 + 0.05; // stop time
}
function vibrato(ctx, t, rate, cents, delay, targets, stopAt) {
  if (cents <= 0) return;
  const l = ctx.createOscillator(); l.frequency.value = rate;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(cents, t + delay);
  l.connect(g); for (const p of targets) g.connect(p);
  l.start(t); l.stop(stopAt);
}

/* Karplus-Strong plucked string, computed in JS once per (rate, key, settings) and cached. */
const KS = new Map();
function ksBuffer(sr, f, T60, bright, pick, seed) {
  const id = `${sr}|${f.toFixed(2)}|${T60.toFixed(2)}|${bright.toFixed(2)}|${pick.toFixed(2)}|${seed}`;
  let b = KS.get(id); if (b) return b;
  const len = Math.ceil(sr * Math.min(4, T60 * 1.1 + 0.05)), out = new Float32Array(len);
  const N = Math.max(2, Math.round(sr / f - 0.5)), buf = new Float32Array(N);
  // excitation: noise, darker when bright is low, with a pick-position comb
  let lp = 0; const a = 0.15 + 0.85 * bright;
  for (let i = 0; i < N; i++) { lp += a * ((Math.random() * 2 - 1) - lp); buf[i] = lp; }
  const pn = Math.max(1, Math.round(N * pick)), ex = buf.slice();
  for (let i = 0; i < N; i++) buf[i] = ex[i] - 0.9 * ex[(i - pn + N) % N];
  let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(buf[i])); if (m) for (let i = 0; i < N; i++) buf[i] /= m;
  const rho = 0.001 ** (1 / (f * T60)), S = 0.5 - 0.42 * bright;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = buf[idx], nxt = buf[(idx + 1) % N];
    out[i] = cur;
    buf[idx] = rho * ((1 - S) * cur + S * nxt);
    idx = (idx + 1) % N;
  }
  b = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: 1 }); b.copyToChannel(out, 0);
  if (KS.size > 300) KS.delete(KS.keys().next().value);
  KS.set(id, b); return b;
}
function playBuf(ctx, buf, dest, t, stopAt) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(dest); s.start(t); s.stop(Math.min(stopAt, t + buf.duration)); return s; }

const pct = (v) => Math.round(v);
const sec = (v) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const K = (key, label, min, max, step, def, fmt = pct) => ({ key, label, min, max, step, def, fmt });
const SW = (key, label, opts, def = 0) => ({ key, label, opts, def, min: 0, max: opts.length - 1, step: 1, fmt: (v) => opts[v] });

const PLUGINS = {
  piano: {
    name: 'Piano', desc: 'Acoustic piano', letter: 'Pi',
    params: [
      { key: 'tone', label: 'Tone', min: 0, max: 100, step: 1, def: 55, fmt: (v) => v },
      { key: 'decay', label: 'Decay', min: 0.3, max: 3, step: 0.05, def: 1, fmt: (v) => `${v.toFixed(2)}×` },
      { key: 'release', label: 'Release', min: 0.02, max: 1.5, step: 0.01, def: 0.25, fmt: (v) => `${v.toFixed(2)} s` },
    ],
    ui: [{ title: 'Hammer', span: 6, keys: ['tone'] }, { title: 'Env', span: 6, keys: ['decay', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), tone = p.tone / 100, bright = 0.35 + 0.65 * tone * (0.55 + 0.45 * amp);
      // lower notes ring longer
      const ring = clamp(6 * 2 ** (-(key - 40) / 24), 0.6, 10) * p.decay;
      const end = t + Math.min(dur, ring * 1.5);
      const stopAt = end + p.release * 2 + 0.05;
      const bus = ctx.createGain(); bus.gain.value = amp * 0.32; bus.connect(out);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = Math.min(18000, f * (3 + 14 * bright)); lp.Q.value = 0.3; lp.connect(bus);
      const B = 0.00035; // string stiffness -> slightly sharp upper partials
      for (let h = 1; h <= 9; h++) {
        const fh = f * h * Math.sqrt(1 + B * h * h); if (fh > 16000) break;
        const a = 1 / h ** (2.1 - 1.2 * bright);
        const T = ring / (1 + 0.55 * (h - 1));
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + 0.003);
        g.gain.setTargetAtTime(a * 0.45, t + 0.003, 0.08 + T * 0.04); // fast first drop
        if (end > t + 0.12) g.gain.setTargetAtTime(0, t + 0.12, T / 3);
        g.gain.setTargetAtTime(0, end, p.release / 3);
        g.connect(lp);
        const strings = h <= 2 ? [-0.7, 0.7] : [0];
        for (const c of strings) {
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fh; o.detune.value = c;
          const og = strings.length > 1 ? ctx.createGain() : null;
          if (og) { og.gain.value = 0.6; o.connect(og); og.connect(g); } else o.connect(g);
          o.start(t); o.stop(stopAt);
        }
      }
      // hammer
      const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 5); bp.Q.value = 1.2;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.25 * (0.3 + amp) * (0.4 + tone), t); ng.gain.setTargetAtTime(0, t, 0.012);
      n.connect(bp); bp.connect(ng); ng.connect(bus); n.start(t); n.stop(t + 0.12);
    },
  },
  synth: {
    name: 'Synth', desc: 'Two oscillators, filter, LFO', letter: 'Sy',
    params: [
      SW('aWave', 'Wave', WAVE_NAMES, 0), K('aOct', 'Octave', -3, 3, 1, 0), K('aSemi', 'Semi', -12, 12, 1, 0), K('aFine', 'Fine', -100, 100, 1, 0),
      K('aUni', 'Unison', 1, 5, 1, 3), K('aDet', 'Detune', 0, 100, 1, 18), K('aLvl', 'Level', 0, 100, 1, 80),
      K('bOn', 'On', 0, 1, 1, 0), SW('bWave', 'Wave', WAVE_NAMES, 1), K('bOct', 'Octave', -3, 3, 1, -1), K('bSemi', 'Semi', -12, 12, 1, 0), K('bFine', 'Fine', -100, 100, 1, 0),
      K('bUni', 'Unison', 1, 5, 1, 1), K('bDet', 'Detune', 0, 100, 1, 10), K('bLvl', 'Level', 0, 100, 1, 60),
      SW('subOct', 'Octave', ['-1', '-2'], 0), K('subLvl', 'Level', 0, 100, 1, 0),
      SW('fType', 'Type', ['Low 12', 'Low 24', 'High', 'Band'], 0), K('cutoff', 'Cutoff', 0, 100, 1, 62, (v) => { const h = cutoffHz(v); return h < 1000 ? `${Math.round(h)} Hz` : `${(h / 1000).toFixed(1)} kHz`; }),
      K('reso', 'Res', 0, 20, 0.5, 3, (v) => v.toFixed(1)), K('drive', 'Drive', 0, 100, 1, 0), K('fEnv', 'Env', 0, 100, 1, 35),
      K('attack', 'Attack', 0, 2, 0.005, 0.01, sec), K('hold', 'Hold', 0, 1, 0.005, 0, sec), K('decay', 'Decay', 0.01, 2, 0.01, 0.3, sec),
      K('sustain', 'Sustain', 0, 1, 0.01, 0.6, (v) => `${Math.round(v * 100)}%`), K('release', 'Release', 0.01, 3, 0.01, 0.25, sec),
      SW('lfoRate', 'Rate', ['1/1', '1/2', '1/4', '1/8', '1/16'], 2), K('lfoAmt', 'Amount', 0, 100, 1, 0), SW('lfoDest', 'Target', ['Cutoff', 'Pitch', 'Volume'], 0),
      K('noise', 'Noise', 0, 100, 1, 0), K('vol', 'Volume', 0, 100, 1, 80),
    ],
    ui: [
      { title: 'OSC A', span: 4, display: 'oscA', keys: ['aWave', 'aOct', 'aSemi', 'aFine', 'aUni', 'aDet', 'aLvl'] },
      { title: 'OSC B', span: 4, display: 'oscB', toggle: 'bOn', keys: ['bWave', 'bOct', 'bSemi', 'bFine', 'bUni', 'bDet', 'bLvl'] },
      { title: 'Filter', span: 4, display: 'filter', keys: ['fType', 'cutoff', 'reso', 'drive', 'fEnv'] },
      { title: 'Env', span: 5, display: 'env', keys: ['attack', 'hold', 'decay', 'sustain', 'release'] },
      { title: 'LFO', span: 3, keys: ['lfoRate', 'lfoAmt', 'lfoDest'] },
      { title: 'Sub', span: 2, keys: ['subOct', 'subLvl'] },
      { title: 'Mix', span: 2, keys: ['noise', 'vol'] },
    ],
    migrate(p) { // first Synth version: wave, detune, cutoff, reso, env, ADSR
      if (p.wave == null) return p;
      const q = { ...p, aWave: p.wave, aUni: 2, aDet: p.detune ?? 12, fEnv: p.env ?? 35 };
      delete q.wave; delete q.detune; delete q.env; return q;
    },
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + Math.max(dur, 0.01);
      const ampG = ctx.createGain(); ampG.connect(out);
      const stopAt = adsr(ampG.gain, t, end, amp * 0.24 * (p.vol / 100), p.attack, p.hold, p.decay, p.sustain, p.release);
      // filter chain
      const types = ['lowpass', 'lowpass', 'highpass', 'bandpass'], nF = p.fType === 1 ? 2 : 1, filters = [];
      for (let i = 0; i < nF; i++) { const b = ctx.createBiquadFilter(); b.type = types[p.fType] || 'lowpass'; b.Q.value = p.fType === 3 ? 0.7 + p.reso / 2 : nF === 2 ? p.reso * 0.6 : p.reso; filters.push(b); }
      for (let i = 0; i < nF - 1; i++) filters[i].connect(filters[i + 1]);
      let tail = ampG;
      if (p.lfoAmt > 0 && p.lfoDest === 2) { const tr = ctx.createGain(); tr.gain.value = 1 - p.lfoAmt / 200; tr.connect(ampG); tail = tr; }
      filters[nF - 1].connect(tail);
      const base = cutoffHz(p.cutoff), top = Math.min(18000, base * (1 + p.fEnv / 12)), A = Math.max(0.002, p.attack);
      for (const b of filters) { b.frequency.setValueAtTime(base, t); b.frequency.linearRampToValueAtTime(top, t + A); b.frequency.setTargetAtTime(base, t + A, Math.max(0.01, p.decay) / 2); }
      let mix = filters[0];
      if (p.drive > 0) {
        const ws = ctx.createWaveShaper(), k = p.drive / 8, c = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * (1 + k)) / Math.tanh(1 + k); }
        ws.curve = c; ws.connect(filters[0]); mix = ws;
      }
      const oscs = [];
      const osc = (wave, oct, semi, fine, uni, det, lvl) => {
        if (lvl <= 0) return;
        const g = ctx.createGain(); g.gain.value = (lvl / 100) / Math.sqrt(uni); g.connect(mix);
        for (let i = 0; i < uni; i++) {
          const o = ctx.createOscillator(); setWave(ctx, o, wave); o.frequency.value = f;
          o.detune.value = oct * 1200 + semi * 100 + fine + (uni > 1 ? (i / (uni - 1) - 0.5) * det : 0);
          o.connect(g); o.start(t); o.stop(stopAt); oscs.push(o);
        }
      };
      osc(p.aWave, p.aOct, p.aSemi, p.aFine, p.aUni, p.aDet, p.aLvl);
      if (p.bOn) osc(p.bWave, p.bOct, p.bSemi, p.bFine, p.bUni, p.bDet, p.bLvl);
      if (p.subLvl > 0) { const o = ctx.createOscillator(); o.frequency.value = f / (p.subOct ? 4 : 2); const g = ctx.createGain(); g.gain.value = p.subLvl / 120; o.connect(g); g.connect(filters[0]); o.start(t); o.stop(stopAt); oscs.push(o); }
      if (p.noise > 0) { const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx); n.loop = true; const g = ctx.createGain(); g.gain.value = p.noise / 300; n.connect(g); g.connect(mix); n.start(t, Math.random()); n.stop(stopAt); }
      if (p.lfoAmt > 0) {
        const l = ctx.createOscillator(); l.frequency.value = (curBpm() / 60) * [1, 2, 4, 8, 16][p.lfoRate] / 4;
        const g = ctx.createGain(); l.connect(g); l.start(t); l.stop(stopAt);
        if (p.lfoDest === 0) { g.gain.value = p.lfoAmt * 24; for (const b of filters) g.connect(b.detune); }
        else if (p.lfoDest === 1) { g.gain.value = p.lfoAmt; for (const o of oscs) g.connect(o.detune); }
        else { g.gain.value = p.lfoAmt / 200; g.connect(tail.gain); }
      }
    },
  },

  strings: {
    name: 'Strings', desc: 'String ensemble', letter: 'St',
    params: [K('attack', 'Attack', 0.01, 2, 0.01, 0.35, sec), K('release', 'Release', 0.05, 3, 0.01, 0.6, sec), K('bright', 'Bright', 0, 100, 1, 45), K('ens', 'Ensemble', 0, 100, 1, 50), K('vib', 'Vibrato', 0, 100, 1, 30)],
    ui: [{ title: 'Section', span: 7, keys: ['bright', 'ens', 'vib'] }, { title: 'Env', span: 5, keys: ['attack', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur, g = ctx.createGain(); g.connect(out);
      const stopAt = adsr(g.gain, t, end, amp * 0.12, p.attack, 0, 0.5, 0.85, p.release);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(16000, f * (2 + p.bright / 9) + 300); lp.Q.value = 0.5; lp.connect(g);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.connect(lp);
      const os = [];
      for (let i = 0; i < 6; i++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (i === 5 ? 0.5 : 1);
        o.detune.value = (i / 5 - 0.5) * p.ens * 0.4 + (Math.random() - 0.5) * 3; o.connect(hp); o.start(t); o.stop(stopAt); os.push(o);
      }
      vibrato(ctx, t, 5.3, p.vib * 0.25, 0.45, os.map((o) => o.detune), stopAt);
    },
  },

  choir: {
    name: 'Choir', desc: 'Voices singing a vowel', letter: 'Ch',
    params: [SW('vowel', 'Vowel', ['Ah', 'Oh', 'Oo', 'Ee'], 0), K('attack', 'Attack', 0.01, 2, 0.01, 0.25, sec), K('release', 'Release', 0.05, 3, 0.01, 0.5, sec), K('breath', 'Breath', 0, 100, 1, 25), K('ens', 'Ensemble', 0, 100, 1, 45)],
    ui: [{ title: 'Voices', span: 7, keys: ['vowel', 'breath', 'ens'] }, { title: 'Env', span: 5, keys: ['attack', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const F = [[800, 1150, 2900], [450, 800, 2830], [325, 700, 2530], [400, 1600, 2700]][p.vowel] || [800, 1150, 2900], A = [1, 0.5, 0.12];
      const f = hz(key), end = t + dur, g = ctx.createGain(); g.connect(out);
      const stopAt = adsr(g.gain, t, end, amp * 1.6, p.attack, 0, 0.4, 0.9, p.release);
      const src = ctx.createGain(); src.gain.value = 1;
      F.forEach((fr, i) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = fr / 70; const bg = ctx.createGain(); bg.gain.value = A[i]; src.connect(b); b.connect(bg); bg.connect(g); });
      const os = [];
      for (let i = 0; i < 4; i++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        o.detune.value = (i / 3 - 0.5) * p.ens * 0.35 + (Math.random() - 0.5) * 4; const og = ctx.createGain(); og.gain.value = 0.3; o.connect(og); og.connect(src); o.start(t); o.stop(stopAt); os.push(o);
      }
      if (p.breath > 0) { const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx); n.loop = true; const ng = ctx.createGain(); ng.gain.value = p.breath / 180; n.connect(ng); ng.connect(src); n.start(t, Math.random()); n.stop(stopAt); }
      vibrato(ctx, t, 4.8, 18, 0.5, os.map((o) => o.detune), stopAt);
    },
  },

  guitar: {
    name: 'Guitar', desc: 'Plucked acoustic guitar', letter: 'Gt',
    params: [K('bright', 'Bright', 0, 100, 1, 55), K('decay', 'Decay', 0.3, 6, 0.05, 2.5, sec), K('body', 'Body', 0, 100, 1, 50), K('pick', 'Pick pos', 5, 45, 1, 18), K('release', 'Release', 0.02, 1, 0.01, 0.15, sec)],
    ui: [{ title: 'String', span: 7, keys: ['bright', 'pick', 'body'] }, { title: 'Env', span: 5, keys: ['decay', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur;
      const g = ctx.createGain(); g.gain.setValueAtTime(amp * 0.8, t); g.gain.setTargetAtTime(0, end, p.release / 3); g.connect(out);
      const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 110; body.Q.value = 1.4; body.gain.value = p.body / 7;
      const body2 = ctx.createBiquadFilter(); body2.type = 'peaking'; body2.frequency.value = 230; body2.Q.value = 2; body2.gain.value = p.body / 12;
      body.connect(body2); body2.connect(g);
      const T60 = p.decay * clamp(2 ** (-(key - 52) / 30), 0.4, 1.6);
      playBuf(ctx, ksBuffer(ctx.sampleRate, f, T60, (p.bright / 100) * (0.55 + 0.45 * amp), p.pick / 100, key % 3), body, t, end + p.release * 4 + 0.05);
    },
  },

  bass: {
    name: 'Bass Guitar', desc: 'Electric bass', letter: 'Ba',
    params: [K('tone', 'Tone', 0, 100, 1, 45), K('decay', 'Decay', 0.3, 6, 0.05, 2.5, sec), K('pluck', 'Pluck', 0, 100, 1, 50), K('sub', 'Sub', 0, 100, 1, 30), K('release', 'Release', 0.02, 1, 0.01, 0.08, sec)],
    ui: [{ title: 'String', span: 7, keys: ['tone', 'pluck', 'sub'] }, { title: 'Env', span: 5, keys: ['decay', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur, stopAt = end + p.release * 4 + 0.05;
      const g = ctx.createGain(); g.gain.setValueAtTime(amp * 0.8, t); g.gain.setTargetAtTime(0, end, p.release / 3); g.connect(out);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 250 + p.tone * 35; lp.Q.value = 0.8; lp.connect(g);
      playBuf(ctx, ksBuffer(ctx.sampleRate, f, p.decay, 0.15 + (p.pluck / 100) * 0.6, 0.12, key % 2), lp, t, stopAt);
      if (p.sub > 0) {
        const o = ctx.createOscillator(); o.frequency.value = f; const sg = ctx.createGain();
        sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(p.sub / 220, t + 0.01); sg.gain.setTargetAtTime(0, t + 0.01, p.decay / 4);
        o.connect(sg); sg.connect(g); o.start(t); o.stop(stopAt);
      }
    },
  },

  organ: {
    name: 'Organ', desc: 'Drawbar organ', letter: 'Or',
    params: [K('d16', "16'", 0, 8, 1, 6), K('d8', "8'", 0, 8, 1, 8), K('d4', "4'", 0, 8, 1, 6), K('d223', "2 2/3'", 0, 8, 1, 3), K('d2', "2'", 0, 8, 1, 4), K('click', 'Click', 0, 100, 1, 40), K('trem', 'Tremolo', 0, 100, 1, 25)],
    ui: [{ title: 'Drawbars', span: 7, keys: ['d16', 'd8', 'd4', 'd223', 'd2'] }, { title: 'Tone', span: 5, keys: ['click', 'trem'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur, bars = [[0.5, p.d16], [1, p.d8], [2, p.d4], [3, p.d223], [4, p.d2]];
      const sum = bars.reduce((s, b) => s + b[1], 0) || 1;
      const g = ctx.createGain(); g.connect(out);
      const stopAt = adsr(g.gain, t, end, amp * 0.28 * Math.min(1, 14 / sum), 0.004, 0, 0.1, 1, 0.06);
      const tr = ctx.createGain(); tr.gain.value = 1 - p.trem / 250; tr.connect(g);
      for (const [r, lv] of bars) { if (!lv || f * r > 15000) continue; const o = ctx.createOscillator(); o.frequency.value = f * r; const og = ctx.createGain(); og.gain.value = lv / 8; o.connect(og); og.connect(tr); o.start(t); o.stop(stopAt); }
      if (p.trem > 0) { const l = ctx.createOscillator(); l.frequency.value = 6.4; const lg = ctx.createGain(); lg.gain.value = p.trem / 250; l.connect(lg); lg.connect(tr.gain); l.start(t); l.stop(stopAt); }
      if (p.click > 0) { const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500; const ng = ctx.createGain(); ng.gain.setValueAtTime(p.click / 260, t); ng.gain.setTargetAtTime(0, t, 0.006); n.connect(bp); bp.connect(ng); ng.connect(g); n.start(t, Math.random()); n.stop(t + 0.05); }
    },
  },

  epiano: {
    name: 'E. Piano', desc: 'Electric piano (FM)', letter: 'EP',
    params: [K('tone', 'Tone', 0, 100, 1, 45), K('bell', 'Bell', 0, 100, 1, 30), K('decay', 'Decay', 0.3, 5, 0.05, 1.8, sec), K('release', 'Release', 0.02, 1.5, 0.01, 0.3, sec)],
    ui: [{ title: 'Tine', span: 7, keys: ['tone', 'bell'] }, { title: 'Env', span: 5, keys: ['decay', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur, ring = p.decay * clamp(2 ** (-(key - 60) / 30), 0.4, 1.8), stopAt = end + p.release * 4 + 0.05;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp * 0.3, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, ring / 3); g.gain.setTargetAtTime(0, end, p.release / 3); g.connect(out);
      const c = ctx.createOscillator(); c.frequency.value = f; c.connect(g);
      const m = ctx.createOscillator(); m.frequency.value = f; const mg = ctx.createGain();
      const idx = f * (0.4 + (p.tone / 100) * 2.6) * (0.5 + amp);
      mg.gain.setValueAtTime(idx, t); mg.gain.setTargetAtTime(idx * 0.15, t, ring / 4); m.connect(mg); mg.connect(c.frequency);
      const b = ctx.createOscillator(); b.frequency.value = f * 14; const bg = ctx.createGain();
      bg.gain.setValueAtTime(f * 3 * (p.bell / 100), t); bg.gain.setTargetAtTime(0, t, 0.05); b.connect(bg); bg.connect(c.frequency);
      for (const o of [c, m, b]) { o.start(t); o.stop(stopAt); }
    },
  },

  brass: {
    name: 'Brass', desc: 'Brass section', letter: 'Br',
    params: [K('bright', 'Bright', 0, 100, 1, 55), K('swell', 'Swell', 0.01, 1, 0.01, 0.12, sec), K('attack', 'Attack', 0.005, 1, 0.005, 0.04, sec), K('release', 'Release', 0.02, 2, 0.01, 0.2, sec)],
    ui: [{ title: 'Horns', span: 7, keys: ['bright', 'swell'] }, { title: 'Env', span: 5, keys: ['attack', 'release'] }],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), end = t + dur, g = ctx.createGain(); g.connect(out);
      const stopAt = adsr(g.gain, t, end, amp * 0.16, p.attack, 0, 0.3, 0.85, p.release);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5; lp.connect(g);
      const top = Math.min(16000, f * (2 + p.bright / 8) * (0.6 + 0.4 * amp));
      lp.frequency.setValueAtTime(f * 0.8, t); lp.frequency.linearRampToValueAtTime(top, t + p.swell); lp.frequency.setTargetAtTime(top * 0.75, t + p.swell, 0.3);
      const os = [];
      for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 7; o.connect(lp); o.start(t); o.stop(stopAt); os.push(o); }
      vibrato(ctx, t, 5, 8, 0.4, os.map((o) => o.detune), stopAt);
    },
  },
};
/* Order of the + list. */
const PLUGIN_ORDER = ['piano', 'epiano', 'organ', 'synth', 'strings', 'choir', 'guitar', 'bass', 'brass'];
/* The definition a channel plays with: `v` in its params = the engines of synth.js and sampler.js; without it (made before them) the ones above. */
function plugDef(plug) { const d = plug && PLUGINS[plug.id]; return d ? ((plug.params && plug.params.v) || !d.classic ? d : d.classic) : null; }
const defaultsOf = (d) => Object.fromEntries(d.params.map((x) => [x.key, x.def]));
const plugDefaults = (id) => (PLUGINS[id] ? { v: 2, ...defaultsOf(PLUGINS[id]) } : {});
function plugParams(ch) {
  const d = plugDef(ch.plugin); let p = { ...(ch.plugin.params || {}) }; if (!d) return p;
  if (d.migrate) p = d.migrate(p);
  const o = { ...defaultsOf(d), ...p };
  for (const x of d.params) { const v = o[x.key]; o[x.key] = Number.isFinite(v) ? clamp(x.opts ? Math.round(v) : v, x.min, x.max) : x.def; }
  return o;
}
/* A channel's plugin from a file: only known params with sane values. */
function cleanPlugin(x) {
  const d = plugDef(x); if (!d) return null; const params = plugParams({ plugin: x }), q = x.preset;
  return { id: x.id, params: { ...(x.params && x.params.v ? { v: 2 } : {}), ...Object.fromEntries(d.params.map((k) => [k.key, params[k.key]])) }, ...(q && typeof q.name === 'string' ? { preset: { id: String(q.id || '').slice(0, 80), name: q.name.slice(0, 60) } } : {}) };
}
