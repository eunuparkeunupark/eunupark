// Small made-up sounds (no files): steps, a pop for messages and arrivals, the shutter, claps.
import { onPrefs, prefs } from './prefs';
let ctx: AudioContext | null = null, out: GainNode, noise: AudioBuffer;
const on = () => {
  if (!ctx) { try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return null; } out = ctx.createGain(); out.connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; onPrefs(() => { out.gain.value = prefs.sfx; }); }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx;
};
for (const e of ['pointerdown', 'keydown']) addEventListener(e, on, { once: true });
function hiss(f: number, q: number, len: number, vol: number, when = 0) {
  if (!ctx || ctx.state !== 'running' || vol < 0.002) return; const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + when; s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.1, len + 0.02);
}
function tone(f0: number, f1: number, len: number, vol: number, when = 0) {
  if (!ctx || ctx.state !== 'running') return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when; o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
/** far = 0 (here) .. 1 (too far to hear) */
export const sound = {
  step: (far = 0, stone = false) => hiss(stone ? 1500 + Math.random() * 500 : 620 + Math.random() * 200, 0.9, 0.07, 0.09 * (1 - far)),
  land: () => hiss(420, 0.8, 0.14, 0.2), jump: () => tone(240, 420, 0.12, 0.05),
  pop: () => tone(620, 880, 0.09, 0.07), join: () => { tone(523, 523, 0.14, 0.06); tone(784, 784, 0.2, 0.06, 0.09); }, leave: () => { tone(660, 660, 0.14, 0.045); tone(440, 440, 0.2, 0.045, 0.09); },
  clap: (far = 0) => hiss(1250 + Math.random() * 300, 1.3, 0.06, 0.24 * (1 - far)), shutter: (far = 0) => { hiss(3200, 1, 0.03, 0.2 * (1 - far)); hiss(2200, 1, 0.05, 0.16 * (1 - far), 0.07); },
};
