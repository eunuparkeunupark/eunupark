'use strict';
/* EP Music official plugins. A channel with { plugin: { id, params } } plays through PLUGINS[id].voice
   instead of a sound file. Only plugins in this list can be added (channel list +). All sound is Web Audio. */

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
const WAVES = ['sawtooth', 'square', 'triangle', 'sine'];

const PLUGINS = {
  piano: {
    name: 'Piano', desc: 'Acoustic piano', letter: 'P',
    params: [
      { key: 'tone', label: 'Tone', min: 0, max: 100, step: 1, def: 55, fmt: (v) => v },
      { key: 'decay', label: 'Decay', min: 0.3, max: 3, step: 0.05, def: 1, fmt: (v) => `${v.toFixed(2)}×` },
      { key: 'release', label: 'Release', min: 0.02, max: 1.5, step: 0.01, def: 0.25, fmt: (v) => `${v.toFixed(2)} s` },
    ],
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
    name: 'Synth', desc: 'Two oscillators, filter, envelope', letter: 'S',
    params: [
      { key: 'wave', label: 'Wave', min: 0, max: 3, step: 1, def: 0, fmt: (v) => ['Saw', 'Square', 'Triangle', 'Sine'][v] },
      { key: 'detune', label: 'Detune', min: 0, max: 50, step: 1, def: 12, fmt: (v) => `${v} ct` },
      { key: 'cutoff', label: 'Cutoff', min: 0, max: 100, step: 1, def: 62, fmt: (v) => `${Math.round(cutoffHz(v))} Hz` },
      { key: 'reso', label: 'Reso', min: 0, max: 20, step: 0.5, def: 3, fmt: (v) => v },
      { key: 'env', label: 'Filter env', min: 0, max: 100, step: 1, def: 35, fmt: (v) => v },
      { key: 'attack', label: 'Attack', min: 0, max: 2, step: 0.005, def: 0.01, fmt: (v) => `${v.toFixed(3)} s` },
      { key: 'decay', label: 'Decay', min: 0.01, max: 2, step: 0.01, def: 0.3, fmt: (v) => `${v.toFixed(2)} s` },
      { key: 'sustain', label: 'Sustain', min: 0, max: 1, step: 0.01, def: 0.6, fmt: (v) => v.toFixed(2) },
      { key: 'release', label: 'Release', min: 0.01, max: 3, step: 0.01, def: 0.25, fmt: (v) => `${v.toFixed(2)} s` },
    ],
    voice(ctx, out, key, t, dur, amp, p) {
      const f = hz(key), A = Math.max(0.002, p.attack), D = Math.max(0.01, p.decay), S = p.sustain, R = Math.max(0.01, p.release);
      const end = t + Math.max(dur, 0.01), stopAt = end + R * 4 + 0.05;
      const g = ctx.createGain(); g.connect(out);
      const peak = amp * 0.22;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + A);
      g.gain.setTargetAtTime(peak * S, t + A, D / 3);
      g.gain.setTargetAtTime(0, Math.max(end, t + A), R / 3);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = p.reso;
      const base = cutoffHz(p.cutoff), top = Math.min(18000, base * (1 + p.env / 12));
      lp.frequency.setValueAtTime(base, t); lp.frequency.linearRampToValueAtTime(top, t + A);
      lp.frequency.setTargetAtTime(base, t + A, D / 2);
      lp.connect(g);
      for (const c of [-p.detune / 2, p.detune / 2]) {
        const o = ctx.createOscillator(); o.type = WAVES[p.wave] || 'sawtooth'; o.frequency.value = f; o.detune.value = c;
        o.connect(lp); o.start(t); o.stop(stopAt);
      }
    },
  },
};
const plugDefaults = (id) => Object.fromEntries((PLUGINS[id]?.params || []).map((x) => [x.key, x.def]));
const plugParams = (ch) => ({ ...plugDefaults(ch.plugin.id), ...(ch.plugin.params || {}) });
