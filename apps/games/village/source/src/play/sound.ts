// Small made-up sounds (no files): steps, a pop for messages and arrivals, the shutter, claps.
import type { Species } from '../low/species';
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
/** a voice for each: [from, to, seconds, loudness, times, breath] */
const CRY: Record<Species, [number, number, number, number, number, number]> = { cow: [190, 128, 0.62, 0.17, 1, 300], pig: [330, 210, 0.11, 0.12, 3, 700], sheep: [430, 360, 0.09, 0.09, 5, 900], rabbit: [1500, 1900, 0.07, 0.05, 2, 0], chicken: [760, 1050, 0.08, 0.08, 3, 1800], duck: [420, 300, 0.1, 0.11, 3, 1300], pigeon: [420, 520, 0.16, 0.08, 2, 0], frog: [210, 330, 0.09, 0.12, 3, 500], croc: [120, 70, 0.4, 0.17, 1, 420], fox: [900, 520, 0.16, 0.08, 2, 1500], bear: [150, 82, 0.66, 0.2, 1, 340], wolf: [300, 210, 0.5, 0.15, 1, 700], turtle: [240, 170, 0.14, 0.07, 1, 300] };
/** far = 0 (here) .. 1 (too far to hear) */
export const sound = {
  step: (far = 0, stone = false) => hiss(stone ? 1500 + Math.random() * 500 : 620 + Math.random() * 200, 0.9, 0.07, 0.09 * (1 - far)),
  land: () => hiss(420, 0.8, 0.14, 0.2), jump: () => tone(240, 420, 0.12, 0.05),
  pop: () => tone(620, 880, 0.09, 0.07), join: () => { tone(523, 523, 0.14, 0.06); tone(784, 784, 0.2, 0.06, 0.09); }, leave: () => { tone(660, 660, 0.14, 0.045); tone(440, 440, 0.2, 0.045, 0.09); },
  /** the pickaxe on rock; the vein breaking; coins */
  pick: (far = 0) => { const f = 1500 + Math.random() * 300, k = 1 - far; tone(f, f * 0.93, 0.13, 0.07 * k); tone(f * 2.42, f * 2.3, 0.07, 0.035 * k); hiss(2600, 1.1, 0.05, 0.22 * k); hiss(380, 0.8, 0.09, 0.3 * k); },
  crack: (far = 0) => { const k = 1 - far; for (let i = 0; i < 5; i++) hiss(380 + Math.random() * 900, 0.9, 0.1, 0.24 * k, i * 0.045); tone(660, 880, 0.12, 0.06 * k, 0.1); tone(990, 1320, 0.16, 0.05 * k, 0.18); },
  chop: (far = 0) => { const k = 1 - far; tone(210 + Math.random() * 40, 130, 0.1, 0.16 * k); hiss(900 + Math.random() * 300, 1.2, 0.06, 0.34 * k); hiss(300, 0.8, 0.1, 0.26 * k); },
  /** the shovel scraping through grass, or into earth; the smith's hammer */
  dig: (sod = false, far = 0) => { const k = 1 - far; for (let i = 0; i < 4; i++) hiss((sod ? 2100 : 950) + i * 240 + Math.random() * 300, 0.7, 0.09, (sod ? 0.17 : 0.24) * k, i * 0.035); hiss(260, 0.8, 0.1, 0.26 * k, 0.02); },
  forge: () => { for (const t of [0, 0.26, 0.52]) { tone(1240, 1190, 0.3, 0.09, t); tone(3010, 2950, 0.16, 0.04, t); hiss(2600, 1, 0.05, 0.3, t); } tone(1568, 1568, 0.3, 0.06, 0.8); tone(2093, 2093, 0.4, 0.06, 0.9); },
  /** the carpenter: a few strokes of the saw, two taps; the guide coming down with the next thing to do */
  build: () => { for (let i = 0; i < 4; i++) hiss(1500 + (i % 2) * 500, 0.8, 0.11, 0.2, i * 0.13); for (const t of [0.6, 0.78]) { tone(230, 140, 0.1, 0.16, t); hiss(1100, 1.1, 0.05, 0.3, t); } tone(784, 784, 0.16, 0.05, 1); tone(1175, 1175, 0.3, 0.05, 1.1); },
  next: () => { tone(659, 659, 0.13, 0.06); tone(880, 880, 0.13, 0.06, 0.1); tone(1319, 1319, 0.34, 0.06, 0.2); },
  /** a blow on an animal, one on me; wings; an animal calls out */
  hit: () => { tone(170, 90, 0.1, 0.18); hiss(700 + Math.random() * 300, 1, 0.07, 0.32); hiss(260, 0.8, 0.09, 0.26); },
  hurt: () => { tone(240, 95, 0.2, 0.2); hiss(420, 0.8, 0.14, 0.36); }, flap: () => { hiss(520, 0.7, 0.14, 0.2); hiss(900, 0.7, 0.1, 0.1, 0.05); },
  animal: (k: Species, why: 'hurt' | 'dead' | 'bite' | 'mad', far = 0) => { const [a, b, len, vol, n, air] = CRY[k], v = vol * (1 - far) ** 1.5, low = why === 'dead' ? 0.72 : why === 'hurt' ? 1.12 : 1; if (why === 'bite') { hiss(900, 0.9, 0.06, 0.3 * (1 - far)); hiss(1700, 1.1, 0.04, 0.2 * (1 - far), 0.05); return; } for (let i = 0; i < n; i++) { tone(a * low, b * low * (why === 'dead' ? 0.8 : 1), len * (why === 'dead' ? 1.35 : 1), v, i * len * 1.2); if (air) hiss(air, 1.4, len, v * 1.1, i * len * 1.2); } },
  coin: () => { tone(1180, 1180, 0.09, 0.07); tone(1570, 1570, 0.26, 0.07, 0.08); },
  clap: (far = 0) => hiss(1250 + Math.random() * 300, 1.3, 0.06, 0.24 * (1 - far)), shutter: (far = 0) => { hiss(3200, 1, 0.03, 0.2 * (1 - far)); hiss(2200, 1, 0.05, 0.16 * (1 - far), 0.07); },
};
