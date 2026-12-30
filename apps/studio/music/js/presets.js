'use strict';
/* Factory presets. A row is [name, kind, 'Genre,Genre', params]: params are only what differs from the plugin's defaults.
   The id is "<plugin>.<name>" in lower case and is saved with the channel, so don't rename a preset: add a new one.
   LEVELS (the Level knob of each preset, so they are equally loud) is written by tools/level-presets.cjs. The first row of a plugin is its default sound. */

const GENRES = ['Rage', 'Trap', 'Drill', 'Pluggnb', 'Hyperpop', 'R&B', 'Lo-fi', 'Neo Soul', 'Pop', 'House', 'EDM', 'Cinematic', 'Ambient', 'Classical', 'Jazz', 'Rock'];
const PRESETS = (() => {
  const W = Object.fromEntries(WAVE2.map((n, i) => [n, i]));
  /* Short forms: osc A, osc B, filter (cutoff, envelope, its decay and sustain, resonance), amp envelope, effects (distort, chorus, delay, reverb, size). */
  const A = (w, u = 1, det = 20, wid = 80, oct = 0) => ({ aWave: W[w], aUni: u, aDet: det, aWid: wid, aOct: oct });
  const B = (w, lvl = 60, oct = 0, u = 1, det = 20, semi = 0) => ({ bOn: 1, bWave: W[w], bLvl: lvl, bOct: oct, bUni: u, bDet: det, bWid: 80, bSemi: semi });
  const F = (cutoff, fEnv = 0, fD = 0.4, fS = 0, reso = 2) => ({ cutoff, fEnv, fD, fS, fR: Math.max(0.1, fD), reso });
  const E = (attack, decay, sustain, release) => ({ attack, decay, sustain, release });
  const X = (xDist = 0, xCho = 0, xDly = 0, xRev = 0, xSize = 40) => ({ xDist, xCho, xDly, xRev, xSize });
  const mono = (glide) => ({ mono: 1, glide });
  const vib = (amt, hz = 5.2, del = 0.35) => ({ l2Dest: 1, l2Hz: hz, l2Amt: amt, l2Del: del });
  const drift = (amt, hz = 0.35) => ({ l2Dest: 0, l2Hz: hz, l2Amt: amt, l2Del: 0 });
  const FM = (fm, oct, semi = 0, w = 'Sine') => ({ fm, bOn: 0, bWave: W[w], bOct: oct, bSemi: semi });
  const sub = (lvl, oct = 1) => ({ subLvl: lvl, subOct: oct });
  const nz = (noise, type = 0, nDec = 0) => ({ noise, nType: type, nDec });
  const b808 = (dec, drive, cut, extra) => ({ ...A('Sine'), aLvl: 100, ...F(cut), fKey: 0, fVel: 0, ...E(0.002, dec, 0, 0.12), drive, pAmt: 24, pDec: 0.05, ...mono(0.09), ...extra });

  const synth = [
    // ---- Rage
    ['Red Pit', 'Lead', 'Rage,Trap', { ...A('Saw', 7, 34, 90), ...B('Hyper', 45, 1, 3, 26), ...F(86, 12, 0.35, 0.3, 3), ...E(0.002, 0.55, 0.55, 0.22), ...X(30, 22, 14, 30, 45) }],
    ['Mosh Pluck', 'Pluck', 'Rage,Trap', { ...A('Hyper', 7, 30, 95), ...B('Square', 35, 1), ...F(60, 38, 0.22, 0.05, 4), ...E(0.001, 0.32, 0.12, 0.2), ...X(34, 18, 24, 34, 45) }],
    ['Neon Riot', 'Lead', 'Rage,Hyperpop', { ...A('Hyper', 9, 46, 100), ...B('Saw', 60, 0, 5, 30), ...F(92, 0, 0.3, 0, 1), ...E(0.002, 0.3, 0.8, 0.18), ...X(42, 30, 12, 26, 38) }],
    ['Overheat', 'Lead', 'Rage', { ...A('Square', 5, 28, 85), ...B('Saw', 60, 1, 5, 34), ...F(80, 22, 0.5, 0.35, 5), drive: 45, ...E(0.002, 0.6, 0.6, 0.18), ...X(48, 14, 10, 24, 36) }],
    ['Vamp Lead', 'Lead', 'Rage,Trap', { ...A('Pulse', 5, 22, 80), ...B('Saw', 50, -1, 3, 18), ...F(74, 24, 0.7, 0.4, 7), ...mono(0.05), ...E(0.003, 0.5, 0.75, 0.2), ...vib(16), ...X(26, 20, 22, 34, 52) }],
    ['Pit Horns', 'Brass', 'Rage,Trap', { ...A('Saw', 7, 22, 85), ...B('Saw', 65, -1, 5, 16), ...F(54, 36, 0.45, 0.5, 3), fA: 0.035, ...E(0.012, 0.5, 0.75, 0.16), drive: 22, ...X(30, 12, 0, 26, 40) }],
    ['Static Heart', 'Pluck', 'Rage,Hyperpop', { ...A('Digital', 5, 24, 90), ...B('Hyper', 55, 1, 5, 40), ...F(66, 34, 0.18, 0.1, 6), ...E(0.001, 0.4, 0.2, 0.25), ...X(24, 26, 28, 36, 50) }],
    ['Arena Saw', 'Lead', 'Rage,EDM', { ...A('Saw', 9, 40, 100), ...B('Saw', 70, 1, 7, 34), ...F(88, 0, 0.4, 0, 1), ...E(0.004, 0.4, 0.85, 0.35), ...X(18, 24, 14, 44, 62) }],
    ['Blown Speaker', 'Lead', 'Rage', { ...A('Fold', 3, 16, 70), ...B('Hyper', 70, 0, 5, 38), ...F(78, 18, 0.3, 0.4, 4), drive: 70, ...E(0.001, 0.4, 0.7, 0.12), ...X(72, 0, 8, 18, 30) }],
    ['Laser Choir', 'Lead', 'Rage,Pluggnb', { ...A('Vowel', 7, 30, 95), ...B('Saw', 45, 1, 5, 28), ...F(84, 10, 0.4, 0.3, 2), ...E(0.006, 0.5, 0.7, 0.3), ...X(26, 34, 18, 42, 55) }],
    ['Bitter Rush', 'Pluck', 'Rage,Trap', { ...A('Chip', 5, 26, 90), ...B('Saw', 60, 0, 7, 36), ...F(64, 32, 0.25, 0.08, 3), ...E(0.001, 0.36, 0.1, 0.18), ...X(38, 10, 20, 26, 40) }],
    ['Warp Siren', 'Lead', 'Rage', { ...A('Saw', 5, 26, 80, 1), ...F(82, 0, 0.3, 0, 8), ...mono(0.12), ...E(0.004, 0.3, 0.9, 0.25), ...vib(24, 6, 0.15), ...X(36, 16, 26, 38, 55) }],
    ['Turnt Organ', 'Keys', 'Rage,Trap', { ...A('Organ', 5, 18, 80), ...B('Saw', 40, 1, 5, 30), ...F(78, 20, 0.2, 0.3, 2), drive: 38, ...E(0.001, 0.3, 0.55, 0.12), ...X(32, 28, 10, 24, 36) }],
    ['Night Stage', 'Pad', 'Rage,Trap', { ...A('Hyper', 9, 44, 100), ...B('Saw', 60, -1, 5, 26), ...F(62, 22, 1.6, 0.5, 2), fA: 0.6, ...E(0.25, 1, 0.85, 1), ...X(22, 34, 0, 50, 68) }],
    ['Acid Teeth', 'Lead', 'Rage,EDM', { ...A('Saw'), ...B('Square', 40, -1), ...F(42, 48, 0.24, 0.1, 14), drive: 50, ...mono(0.045), ...E(0.001, 0.3, 0.6, 0.08), ...X(44, 0, 18, 16, 34) }],
    ['Glitter Rage', 'Bell', 'Rage,Hyperpop', { ...A('Bell', 5, 16, 95, 1), ...B('Hyper', 50, 0, 7, 38), ...F(88), ...E(0.001, 0.7, 0.2, 0.4), ...X(28, 26, 22, 40, 55) }],
    ['Half Octave Mob', 'Lead', 'Rage,Drill', { ...A('Saw', 7, 30, 90), ...B('Saw', 65, 0, 5, 26, 7), ...F(76, 18, 0.4, 0.4, 3), ...E(0.002, 0.45, 0.6, 0.18), ...X(34, 16, 12, 28, 42) }],
    ['Gated Riot', 'Gate', 'Rage,EDM', { ...A('Hyper', 9, 42, 100), ...B('Saw', 60, -1, 5, 30), ...F(82), ...E(0.003, 0.4, 0.9, 0.2), l1Dest: 2, l1Rate: 5, l1Amt: 100, ...X(26, 18, 14, 34, 48) }],
    // ---- Trap
    ['Ice Bell', 'Bell', 'Trap,Drill', { ...A('Bell', 3, 8, 70, 1), ...FM(26, 2, 7), ...F(88), fD: 0.3, ...E(0.001, 1.3, 0, 0.8), ...X(0, 10, 24, 42, 58) }],
    ['Haunted Bell', 'Bell', 'Trap,Drill', { ...A('Glass', 3, 14, 80), ...B('Bell', 40, 1, 1, 20, 1), ...F(76, 10, 0.4), ...E(0.001, 1.8, 0, 1.2), ...vib(12, 0.6, 0), ...X(0, 18, 30, 55, 75) }],
    ['Zone Pluck', 'Pluck', 'Trap,Pluggnb', { ...A('Triangle', 3, 12, 60), ...B('Saw', 30, 1, 3, 16), ...F(62, 34, 0.16, 0, 3), ...E(0.001, 0.36, 0, 0.24), ...X(0, 14, 28, 30, 45) }],
    ['Whistle Flute', 'Lead', 'Trap,Drill', { ...A('Triangle', 1, 0, 0, 1), ...B('Sine', 40, 2), ...F(74, 14, 0.1, 0, 2), ...nz(20, 1, 0.12), ...mono(0.06), ...E(0.035, 0.3, 0.85, 0.18), ...vib(15), ...X(0, 10, 22, 38, 55) }],
    ['Dark Alley Pad', 'Pad', 'Trap,Drill', { ...A('Soft', 7, 26, 90), ...B('Vocal O', 45, -1, 3, 18), ...F(52, 12, 2, 0.5), fA: 0.8, ...E(0.5, 1, 0.9, 1.6), ...drift(10), ...X(0, 30, 0, 58, 78) }],
    ['Money Counter', 'Pluck', 'Trap', { ...A('Digital', 3, 10, 60), ...F(62, 30, 0.12, 0, 5), ...E(0.001, 0.24, 0, 0.16), ...X(8, 10, 32, 24, 38) }],
    ['Street Organ', 'Keys', 'Trap,R&B', { ...A('Organ', 3, 12, 70), ...F(66, 12, 0.12, 0.2), ...E(0.002, 0.4, 0.75, 0.12), ...X(12, 32, 8, 22, 36) }],
    ['Velvet Trap Keys', 'Keys', 'Trap,R&B', { ...A('Soft', 3, 9, 60), ...B('Bell', 26, 1), ...F(60, 22, 0.35, 0.15), ...E(0.002, 1.1, 0.2, 0.35), ...X(0, 24, 14, 30, 48) }],
    ['Ghost Whistle', 'Lead', 'Trap,Cinematic', { ...A('Sine', 1, 0, 0, 1), ...nz(10, 1), ...F(82), ...mono(0.1), ...E(0.06, 0.4, 0.9, 0.4), ...vib(22, 4.8, 0.25), ...X(0, 12, 26, 52, 70) }],
    ['Mallet Trap', 'Bell', 'Trap,Lo-fi', { ...A('Sine'), ...FM(30, 1, 12), ...F(80, 0, 0.09), ...E(0.001, 0.5, 0, 0.4), ...X(0, 8, 24, 28, 42) }],
    ['Purple Lead', 'Lead', 'Trap,Pluggnb', { ...A('Square', 3, 12, 60), ...B('Triangle', 60, 1), ...F(66, 16, 0.3, 0.4, 3), ...mono(0.05), ...E(0.003, 0.4, 0.7, 0.2), ...vib(14), ...X(6, 18, 22, 32, 48) }],
    ['Cold Strings', 'Strings', 'Trap,Drill', { ...A('Saw', 7, 20, 90), ...B('Saw', 45, 1, 5, 24), ...F(64, 14, 0.8, 0.5, 1), fA: 0.12, ...E(0.07, 0.6, 0.8, 0.4), ...X(0, 24, 0, 40, 60) }],
    ['Bounce Vox', 'Vox', 'Trap,Pluggnb', { ...A('Vowel', 5, 14, 80), ...F(76, 18, 0.2, 0.2, 3), ...E(0.004, 0.4, 0.35, 0.22), ...X(4, 26, 20, 34, 50) }],
    ['Trap Stab', 'Brass', 'Trap,Rage', { ...A('Saw', 7, 24, 90), ...B('Pulse', 50, -1, 3, 14), ...F(58, 34, 0.18, 0.15, 3), ...E(0.002, 0.3, 0.2, 0.14), drive: 20, ...X(20, 10, 12, 26, 40) }],
    ['Tape Bells', 'Bell', 'Trap,Lo-fi,Pluggnb', { ...A('Glass', 3, 20, 70, 1), ...F(68, 14, 0.25), ...nz(9, 2), ...vib(17, 0.8, 0), ...E(0.001, 1, 0, 0.6), ...X(10, 22, 18, 34, 48) }],
    // ---- Drill
    ['Sliding Dread', 'Lead', 'Drill,Trap', { ...A('Square', 1), ...B('Saw', 40, -1, 3, 14), ...F(54, 20, 0.4, 0.4, 5), ...mono(0.16), ...E(0.004, 0.4, 0.8, 0.2), ...vib(12), ...X(14, 10, 18, 34, 54) }],
    ['Block Bell', 'Bell', 'Drill', { ...A('Metal', 1), ...FM(18, 1, 5), ...F(62, 20, 0.2), ...E(0.001, 0.8, 0, 0.6), ...X(6, 8, 26, 44, 62) }],
    ['Cold Pluck', 'Pluck', 'Drill,Trap', { ...A('Saw', 3, 10, 60), ...B('Glass', 50, 1), ...F(46, 40, 0.16, 0, 5), ...E(0.001, 0.36, 0, 0.3), ...X(0, 8, 24, 40, 60) }],
    ['Grime Square', 'Lead', 'Drill,EDM', { ...A('Square', 3, 10, 50), ...B('Square', 60, -1), ...F(58, 26, 0.16, 0.25, 6), ...mono(0.03), ...E(0.001, 0.25, 0.65, 0.08), ...X(16, 6, 12, 14, 30) }],
    ['Fog Choir', 'Vox', 'Drill,Cinematic', { ...A('Vocal O', 7, 22, 95), ...B('Vowel', 35, 1, 5, 24), ...F(66, 8, 1, 0.5), ...E(0.18, 0.8, 0.85, 0.9), ...drift(8, 0.5), ...X(0, 26, 0, 58, 78) }],
    ['Knife Strings', 'Strings', 'Drill,Cinematic', { ...A('Saw', 7, 16, 85), ...B('Hyper', 30, 1, 3, 16), ...F(68, 24, 0.12, 0.1, 2), ...E(0.006, 0.24, 0.12, 0.2), ...X(0, 10, 8, 38, 58) }],
    ['Reese Alley', 'Bass', 'Drill,EDM', { ...A('Saw', 3, 34, 60, -1), ...B('Saw', 80, -1, 2, 44), ...sub(60, 1), ...F(44, 8, 0.6, 0.5, 2), fKey: 20, ...mono(0.08), ...E(0.004, 0.4, 0.9, 0.12), drive: 24, ...drift(8, 0.25), ...X(16, 0, 0, 0) }],
    ['Sirens Far Away', 'FX', 'Drill,Cinematic', { ...A('Triangle', 3, 16, 90), ...F(64), ...E(0.4, 0.5, 0.9, 1.6), l2Dest: 1, l2Hz: 0.3, l2Amt: 58, l2Del: 0, ...X(0, 20, 34, 62, 85) }],
    // ---- 808 and bass
    ['Clean 808', '808', 'Trap,Drill,R&B', b808(2, 6, 62)],
    ['Long 808', '808', 'Trap,Pluggnb', b808(4.5, 12, 60, { pAmt: 18 })],
    ['Dirty 808', '808', 'Rage,Trap', b808(1.8, 62, 70, { xDist: 26 })],
    ['Rage 808', '808', 'Rage', b808(1.5, 92, 82, { xDist: 60, pAmt: 30 })],
    ['Slide 808', '808', 'Drill', b808(2.6, 26, 64, { glide: 0.2, sustain: 0.25 })],
    ['Punch 808', '808', 'Trap,Drill', b808(0.7, 34, 72, { pAmt: 40, pDec: 0.035, ...nz(26, 0, 0.02) })],
    ['Square 808', '808', 'Rage,Hyperpop', b808(1.4, 48, 58, { aWave: W.Triangle, fEnv: 24, fD: 0.12, reso: 4, xDist: 22 })],
    ['Soft Sub', '808', 'R&B,Pluggnb,Lo-fi', b808(3, 0, 50, { pAmt: 0, attack: 0.008, sustain: 0.8, release: 0.18 })],
    ['Knock 808', '808', 'Trap,Pop', b808(1.1, 40, 66, { pAmt: 34, pDec: 0.08, bOn: 1, bWave: W.Fold, bLvl: 26 })],
    ['Rubber Bass', 'Bass', 'House,Pop', { ...A('Saw', 1), ...B('Square', 60, -1), ...F(40, 34, 0.16, 0.12, 6), ...mono(0.03), ...E(0.001, 0.4, 0.6, 0.07), aOct: -1, drive: 16 }],
    ['Growl Bass', 'Bass', 'EDM,Rage', { ...A('Growl', 3, 14, 50, -1), ...sub(70), ...F(56, 20, 0.3, 0.4, 6), ...mono(0.05), l1Dest: 0, l1Rate: 3, l1Amt: 42, ...E(0.002, 0.4, 0.9, 0.08), drive: 40, ...X(34) }],
    ['Deep House Bass', 'Bass', 'House', { ...A('Triangle', 1, 0, 0, -1), ...B('Square', 30, -1), ...sub(40), ...F(38, 24, 0.12, 0.2, 3), ...mono(0.02), ...E(0.002, 0.3, 0.7, 0.06) }],
    ['FM Donk', 'Bass', 'House,Hyperpop', { ...A('Sine', 1, 0, 0, -1), ...FM(46, 0), ...F(76, 0, 0.09), ...E(0.001, 0.32, 0.1, 0.08), ...sub(30), ...X(10, 0, 0, 8, 20) }],
    ['Wobble Room', 'Bass', 'EDM', { ...A('Hyper', 3, 18, 40, -1), ...sub(64), ...F(40, 0, 0.3, 0, 9), ...mono(0.04), l1Dest: 0, l1Rate: 3, l1Amt: 78, ...E(0.002, 0.3, 0.95, 0.08), drive: 34, ...X(22) }],
    // ---- Pluggnb, R&B, Lo-fi
    ['Plug Bells', 'Bell', 'Pluggnb,R&B', { ...A('Bell', 3, 12, 80, 1), ...B('Soft', 45, 0, 3, 12), ...F(80), ...E(0.001, 1.1, 0.05, 0.7), ...X(0, 30, 22, 38, 55) }],
    ['Cloud Keys', 'Keys', 'Pluggnb,R&B,Lo-fi', { ...A('Soft', 5, 16, 85), ...B('Triangle', 50, 1, 3, 10), ...F(58, 18, 0.6, 0.3), ...E(0.006, 1.3, 0.35, 0.5), ...drift(6, 0.6), ...X(0, 38, 12, 40, 60) }],
    ['Silk Lead', 'Lead', 'R&B,Pluggnb', { ...A('Triangle', 3, 9, 50), ...B('Soft', 40, 1), ...F(66, 12, 0.3, 0.4), ...mono(0.07), ...E(0.012, 0.4, 0.8, 0.24), ...vib(16), ...X(0, 22, 22, 36, 54) }],
    ['Slow Jam Pad', 'Pad', 'R&B,Neo Soul', { ...A('Soft', 7, 20, 90), ...B('Saw', 26, -1, 5, 16), ...F(56, 12, 1.4, 0.6), fA: 0.4, ...E(0.28, 1, 0.9, 1), ...drift(8), ...X(0, 36, 0, 44, 62) }],
    ['Talkbox Sugar', 'Vox', 'R&B,Pop', { ...A('Vowel', 1), ...B('Vocal O', 60, -1), ...F(80, 10, 0.2, 0.4, 4), ...mono(0.08), ...E(0.006, 0.3, 0.9, 0.14), ...vib(15), drive: 26, ...X(8, 22, 16, 26, 42) }],
    ['Dusty Rhodes Synth', 'Keys', 'Lo-fi,Neo Soul,R&B', { ...A('Sine', 3, 7, 50), ...FM(20, 0), ...F(62, 0, 0.5), fD: 0.5, ...nz(10, 2), ...vib(15, 0.7, 0), ...E(0.002, 1.6, 0.15, 0.4), ...X(12, 28, 8, 26, 42) }],
    ['Rainy Window', 'Pluck', 'Lo-fi,Ambient', { ...A('Triangle', 3, 14, 70), ...F(56, 20, 0.18), ...nz(12, 2), ...vib(17, 0.6, 0), ...E(0.001, 0.6, 0, 0.5), ...X(8, 20, 30, 42, 60) }],
    ['Bedroom Lead', 'Lead', 'Lo-fi,Pop', { ...A('Pulse', 3, 11, 60), ...F(58, 14, 0.3, 0.4, 3), ...mono(0.05), ...vib(17, 4.4, 0.1), ...E(0.006, 0.4, 0.75, 0.2), ...X(14, 26, 18, 28, 44) }],
    // ---- Hyperpop, Pop
    ['Sugar Crash', 'Lead', 'Hyperpop', { ...A('Hyper', 7, 26, 95, 1), ...B('Chip', 60, 0), ...F(94), ...E(0.001, 0.25, 0.75, 0.1), ...X(40, 20, 14, 22, 34) }],
    ['Pixel Heart', 'Pluck', 'Hyperpop,Pop', { ...A('Chip', 3, 12, 80, 1), ...B('Pulse', 50, 0), ...F(80, 14, 0.12), ...E(0.001, 0.26, 0.08, 0.12), ...X(6, 14, 28, 22, 36) }],
    ['Chrome Bell', 'Bell', 'Hyperpop,EDM', { ...A('Metal', 3, 8, 80), ...FM(34, 2, 0), ...F(92, 0, 0.35), ...E(0.001, 0.8, 0, 0.4), ...X(16, 20, 18, 34, 48) }],
    ['Radio Pluck', 'Pluck', 'Pop,House', { ...A('Saw', 5, 16, 85), ...B('Triangle', 60, -1), ...F(56, 34, 0.18, 0.05, 3), ...E(0.001, 0.4, 0.05, 0.26), ...X(0, 16, 26, 30, 45) }],
    ['Eighties Brass', 'Brass', 'Pop,R&B', { ...A('Saw', 5, 18, 90), ...B('Saw', 80, 0, 3, 22), ...F(50, 34, 0.7, 0.5, 2), fA: 0.05, ...E(0.02, 0.6, 0.8, 0.3), ...X(0, 34, 0, 32, 50) }],
    ['Sunny Poly', 'Keys', 'Pop,House', { ...A('Pulse', 3, 14, 80), ...B('Saw', 55, 0, 3, 16), ...F(62, 24, 0.3, 0.3), ...E(0.002, 0.5, 0.5, 0.2), ...X(0, 28, 12, 26, 40) }],
    // ---- House, EDM
    ['Festival Saw', 'Lead', 'EDM,Pop', { ...A('Saw', 9, 36, 100), ...B('Saw', 80, 1, 9, 30), ...F(90), ...E(0.003, 0.4, 0.9, 0.3), ...nz(12), ...X(8, 14, 16, 46, 65) }],
    ['Future Chord', 'Pad', 'EDM,R&B', { ...A('Saw', 9, 40, 100), ...B('Square', 40, -1, 3, 16), ...F(74, 16, 0.8, 0.5), ...E(0.02, 0.5, 0.9, 0.3), l1Dest: 2, l1Rate: 3, l1Amt: 46, ...X(10, 26, 0, 36, 52) }],
    ['Warehouse Stab', 'Pluck', 'House,EDM', { ...A('Saw', 5, 20, 80), ...B('Saw', 70, 0, 5, 20, 7), ...F(48, 40, 0.2, 0.05, 7), ...E(0.001, 0.4, 0, 0.3), ...X(16, 0, 34, 40, 62) }],
    ['Garage Organ', 'Keys', 'House', { ...A('Organ', 1), ...FM(24, 1), ...F(80, 0, 0.08), ...E(0.001, 0.28, 0.3, 0.08), ...sub(34, 1), ...X(6, 12, 8, 18, 30) }],
    ['Trance Gate', 'Gate', 'EDM', { ...A('Saw', 9, 32, 100), ...B('Saw', 60, 1, 5, 24), ...F(80), ...E(0.01, 0.4, 0.95, 0.5), l1Dest: 2, l1Rate: 5, l1Amt: 96, ...X(0, 16, 30, 48, 66) }],
    ['Tropic Mallet', 'Pluck', 'House,Pop', { ...A('Triangle', 3, 8, 70), ...FM(20, 2), ...F(80, 14, 0.12), ...E(0.001, 0.5, 0, 0.3), ...X(0, 14, 22, 30, 45) }],
    ['Piano House Saw', 'Keys', 'House,EDM', { ...A('Soft', 5, 14, 80), ...B('Saw', 50, 1, 5, 20), ...F(66, 26, 0.3, 0.2), ...E(0.001, 0.8, 0.2, 0.2), ...X(8, 12, 10, 28, 42) }],
    // ---- Cinematic, Ambient
    ['Glacier', 'Pad', 'Ambient,Cinematic', { ...A('Glass', 5, 18, 100), ...B('Soft', 70, -1, 7, 24), ...F(64, 10, 3, 0.6), fA: 1.5, ...E(1.2, 1, 0.95, 3), ...drift(12, 0.18), ...X(0, 34, 18, 70, 92) }],
    ['Warm Dawn', 'Pad', 'Ambient,Pop,R&B', { ...A('Saw', 7, 24, 95), ...B('Triangle', 70, 1, 3, 12), ...F(50, 14, 2, 0.6), fA: 1, ...E(0.7, 1, 0.9, 2), ...drift(8, 0.22), ...X(0, 36, 0, 58, 80) }],
    ['Space Dust', 'Bell', 'Ambient,Cinematic', { ...A('Glass', 3, 22, 100, 1), ...B('Bell', 40, 2), ...F(82), ...E(0.02, 2.4, 0, 2.5), ...X(0, 24, 46, 72, 90) }],
    ['Dark Engine', 'Pad', 'Cinematic', { ...A('Growl', 5, 20, 90, -1), ...B('Saw', 60, -1, 7, 30), ...sub(50), ...F(42, 20, 3, 0.5, 4), fA: 1.6, ...E(0.8, 1, 0.95, 2), ...drift(14, 0.12), drive: 20, ...X(14, 14, 0, 50, 85) }],
    ['Analog Score', 'Lead', 'Cinematic,Ambient', { ...A('Saw', 3, 12, 60), ...B('Saw', 60, -1, 3, 14), ...F(52, 20, 1.2, 0.4, 5), fA: 0.2, ...mono(0.12), ...E(0.08, 0.8, 0.85, 0.7), ...vib(11), ...X(6, 20, 24, 54, 78) }],
    ['Riser', 'FX', 'EDM,Rage,Trap', { ...A('Hyper', 9, 60, 100), ...F(34, 58, 4, 1, 6), fA: 4, ...nz(44), ...E(2.5, 1, 1, 0.3), pAmt: -24, pDec: 1, ...X(16, 20, 0, 46, 65) }],
    ['Drop Boom', 'FX', 'Rage,EDM,Cinematic', { ...A('Sine'), aLvl: 100, ...F(62, 40, 0.3), ...nz(50, 1, 0.5), pAmt: 36, pDec: 0.6, ...E(0.001, 3, 0, 1.5), drive: 36, ...X(20, 0, 0, 52, 85) }],
    ['Vinyl Noise', 'FX', 'Lo-fi', { ...A('Sine'), aLvl: 0, ...nz(100, 2), ...F(82), fVel: 0, fKey: 0, ...E(0.05, 0.5, 1, 0.3) }],
  ];

  const piano = [
    ['Studio Grand', 'Piano', 'Pop,Classical,R&B', { xRev: 12, xSize: 45 }],
    ['Concert Hall', 'Piano', 'Classical,Cinematic', { tone: 58, dyn: 75, release: 0.5, xRev: 46, xSize: 78 }],
    ['Trap Piano', 'Piano', 'Trap,Drill', { tone: 72, dyn: 35, low: -2, release: 0.35, xDly: 12, xRev: 32, xSize: 55 }],
    ['Dark Drill Piano', 'Piano', 'Drill,Trap', { tone: 38, dyn: 30, low: 2, release: 0.6, xDly: 16, xRev: 46, xSize: 70 }],
    ['Rage Piano', 'Piano', 'Rage', { tone: 86, dyn: 10, low: -3, wide: 45, xDist: 22, xCho: 18, xRev: 26, xSize: 42 }],
    ['Broken Tape Piano', 'Piano', 'Lo-fi,R&B', { src: 1, tone: 46, lofi: 55, dyn: 40, xCho: 12, xRev: 18, xSize: 36 }],
    ['Felt Upright', 'Piano', 'Cinematic,Ambient,Lo-fi', { src: 1, tone: 24, low: 3, dyn: 45, attack: 0.012, release: 0.5, xRev: 30, xSize: 56 }],
    ['Jazz Club Upright', 'Piano', 'Jazz,Neo Soul', { src: 1, tone: 62, dyn: 70, xRev: 16, xSize: 32 }],
    ['House Piano', 'Piano', 'House,Pop', { tone: 88, dyn: 10, low: -3, decay: 2.4, release: 0.12, wide: 25, xDist: 6, xRev: 18, xSize: 34 }],
    ['Bright Pop Piano', 'Piano', 'Pop,EDM', { tone: 96, dyn: 30, low: -4, xCho: 12, xRev: 22, xSize: 42 }],
    ['Plug Piano', 'Piano', 'Pluggnb,Trap', { tone: 66, dyn: 30, wide: 35, xCho: 30, xDly: 18, xRev: 34, xSize: 55 }],
    ['Underwater Keys', 'Piano', 'Ambient,Lo-fi', { tone: 10, lofi: 30, xCho: 34, xDly: 20, xRev: 52, xSize: 82 }],
    ['Slow Bloom', 'Pad', 'Ambient,Cinematic', { tone: 44, attack: 0.5, release: 2.5, wide: 60, xCho: 26, xDly: 22, xRev: 68, xSize: 92 }],
    ['Saloon', 'Piano', 'Jazz,Rock', { src: 1, tone: 76, wide: 90, dyn: 50, xRev: 12, xSize: 26 }],
    ['Short Keys', 'Pluck', 'Trap,Hyperpop', { tone: 82, dyn: 20, decay: 0.45, release: 0.08, xDly: 24, xRev: 22, xSize: 40 }],
    ['Octave Up Toy', 'Bell', 'Pluggnb,Hyperpop,Lo-fi', { src: 1, oct: 1, tone: 74, decay: 1.2, lofi: 16, xCho: 16, xDly: 18, xRev: 26, xSize: 40 }],
    ['Horror Low Keys', 'Piano', 'Drill,Cinematic', { oct: -1, tone: 52, low: 3, dyn: 40, release: 0.9, xDly: 10, xRev: 54, xSize: 86 }],
    ['Neo Soul Upright', 'Piano', 'Neo Soul,R&B', { src: 1, tone: 42, low: 3, dyn: 55, lofi: 20, xCho: 28, xRev: 24, xSize: 44 }],
  ];
  const epiano = [
    ['Warm Tines', 'Keys', 'R&B,Neo Soul', { xCho: 14, xRev: 16, trem: 18, tremHz: 4 }],
    ['Neo Soul Bark', 'Keys', 'Neo Soul,Jazz', { bark: 78, tone: 62, dyn: 80, trem: 26, tremHz: 4.6, xRev: 14 }],
    ['Suitcase Sway', 'Keys', 'R&B,Jazz,Neo Soul', { trem: 78, tremHz: 5.2, tone: 52, bark: 46, xCho: 10, xRev: 18 }],
    ['Late Night Tape', 'Keys', 'Lo-fi,R&B', { lofi: 58, tone: 34, bark: 34, bell: 18, xCho: 18, xRev: 22 }],
    ['Trap Tines', 'Keys', 'Trap,Pluggnb', { bell: 72, tone: 70, bark: 26, decay: 2.2, xCho: 22, xDly: 20, xRev: 36, xSize: 55 }],
    ['Plug Glass', 'Bell', 'Pluggnb,Hyperpop', { model: 2, bell: 78, tone: 44, xCho: 40, xDly: 16, xRev: 36, xSize: 56 }],
    ['Ballad Digital', 'Keys', 'Pop,R&B', { model: 2, bell: 44, tone: 40, decay: 4.5, xCho: 34, xRev: 28, xSize: 52 }],
    ['Dirty Reed', 'Keys', 'Rock,Neo Soul', { model: 1, bark: 84, tone: 64, xDist: 18, trem: 20, tremHz: 5.6, xRev: 10 }],
    ['Soft Reed', 'Keys', 'Pop,Jazz,Lo-fi', { model: 1, bark: 30, tone: 48, trem: 34, tremHz: 5.4, xRev: 16 }],
    ['Drill Reed', 'Keys', 'Drill,Trap', { model: 1, bark: 48, tone: 30, bell: 10, decay: 2, xDly: 18, xRev: 46, xSize: 70 }],
    ['Rage Keys', 'Keys', 'Rage', { model: 2, bell: 66, tone: 84, dyn: 15, xDist: 44, xCho: 26, xRev: 26 }],
    ['House Digital', 'Keys', 'House,EDM', { model: 2, bell: 56, tone: 66, decay: 1, release: 0.1, xCho: 24, xDly: 10, xRev: 16 }],
    ['Dream Tines', 'Pad', 'Ambient,Cinematic', { attack: 0.18, decay: 7, release: 2, bell: 50, xCho: 34, xDly: 30, xRev: 66, xSize: 90 }],
  ];
  const strings = [
    ['Full Section', 'Strings', 'Cinematic,Classical', { attack: 0.06, release: 0.45, xRev: 26, xSize: 62 }],
    ['Drill Spiccato', 'Strings', 'Drill,Trap', { src: 1, tone: 72, dyn: 30, xRev: 34, xSize: 60 }],
    ['Trap Pizzicato', 'Pluck', 'Trap,Drill', { src: 2, tone: 72, dyn: 30, release: 0.4, xDly: 20, xRev: 34, xSize: 55 }],
    ['Dark Section', 'Strings', 'Drill,Trap,Cinematic', { tone: 34, low: 3, attack: 0.12, release: 0.8, xRev: 46, xSize: 76 }],
    ['Rage Strings', 'Strings', 'Rage', { tone: 90, dyn: 10, wide: 55, release: 0.2, xDist: 34, xCho: 16, xRev: 30, xSize: 50 }],
    ['Horror Tremolo', 'Strings', 'Cinematic,Drill', { src: 3, tone: 64, attack: 0.1, release: 0.7, xRev: 48, xSize: 80 }],
    ['Solo Violin', 'Lead', 'Classical,Cinematic', { src: 4, attack: 0.03, release: 0.3, xRev: 34, xSize: 66 }],
    ['Chamber Short', 'Strings', 'Classical,Pop', { src: 1, dyn: 70, xRev: 20, xSize: 44 }],
    ['Pizz Room', 'Pluck', 'Classical,Pop,Jazz', { src: 2, dyn: 65, release: 0.5, xRev: 22, xSize: 46 }],
    ['Soul Strings', 'Strings', 'R&B,Neo Soul,Pop', { tone: 66, wide: 40, attack: 0.09, release: 0.5, xCho: 14, xRev: 28, xSize: 54 }],
    ['Old Sample Strings', 'Strings', 'Lo-fi,Trap', { tone: 44, lofi: 62, release: 0.35, xDist: 8, xRev: 22, xSize: 44 }],
    ['Slow Swell', 'Pad', 'Ambient,Cinematic', { attack: 1.4, release: 2.6, wide: 60, xCho: 18, xDly: 14, xRev: 64, xSize: 92 }],
    ['Violin From Afar', 'Lead', 'Trap,Ambient', { src: 4, tone: 40, attack: 0.08, release: 0.8, xDly: 28, xRev: 58, xSize: 86 }],
    ['Disco Section', 'Strings', 'House,Pop', { oct: 1, tone: 78, low: -4, attack: 0.02, release: 0.2, wide: 30, xRev: 26, xSize: 46 }],
  ];
  const orch = [
    ['Trap Flute', 'Lead', 'Trap,Drill', { tone: 66, dyn: 35, attack: 0.02, release: 0.25, xDly: 20, xRev: 36, xSize: 58 }],
    ['Concert Flute', 'Lead', 'Classical,Cinematic', { attack: 0.03, release: 0.3, xRev: 28, xSize: 60 }],
    ['Smoky Flute', 'Lead', 'Lo-fi,Jazz,R&B', { tone: 38, lofi: 44, attack: 0.03, release: 0.25, xDly: 12, xRev: 26, xSize: 46 }],
    ['Rage Flute', 'Lead', 'Rage,Trap', { tone: 86, dyn: 10, wide: 50, xDist: 36, xCho: 14, xDly: 16, xRev: 30 }],
    ['Orchestra Harp', 'Pluck', 'Classical,Cinematic', { src: 1, release: 1.2, xRev: 34, xSize: 66 }],
    ['Harp Loop', 'Pluck', 'Trap,Pluggnb,R&B', { src: 1, tone: 68, dyn: 30, release: 0.6, xCho: 16, xDly: 24, xRev: 32 }],
    ['Marimba', 'Pluck', 'Pop,House', { src: 2, release: 0.5, xRev: 18, xSize: 38 }],
    ['Jungle Mallets', 'Pluck', 'House,Trap', { src: 2, tone: 74, dyn: 30, decay: 0.7, xDly: 28, xRev: 26 }],
    ['Glockenspiel', 'Bell', 'Classical,Pop', { src: 3, oct: 1, release: 1, xRev: 26, xSize: 54 }],
    ['Frozen Glock', 'Bell', 'Trap,Drill,Pluggnb', { src: 3, oct: 1, tone: 48, dyn: 25, release: 1.2, xCho: 20, xDly: 28, xRev: 48, xSize: 74 }],
    ['Music Box', 'Bell', 'Lo-fi,Drill,Ambient', { src: 3, oct: 1, wide: 20, tone: 54, lofi: 40, decay: 1.4, release: 0.8, xDly: 14, xRev: 36, xSize: 58 }],
  ];
  const choir = [
    ['Ah Choir', 'Vox', 'Cinematic,Classical', { xRev: 36, xSize: 70 }],
    ['Drill Choir', 'Vox', 'Drill,Trap', { vowel: 1, attack: 0.05, release: 0.5, breath: 10, size: -12, xRev: 48, xSize: 76 }],
    ['Rage Chant', 'Vox', 'Rage', { vowel: 4, attack: 0.01, decay: 0.9, release: 0.15, ens: 80, vib: 10, xDist: 42, xCho: 20, xRev: 30 }],
    ['Trap Oohs', 'Vox', 'Trap,Pluggnb,R&B', { vowel: 2, attack: 0.03, release: 0.4, breath: 30, xCho: 20, xDly: 16, xRev: 38, xSize: 58 }],
    ['Monk Hall', 'Vox', 'Cinematic,Drill', { vowel: 1, oct: -1, size: -28, vib: 12, attack: 0.3, release: 1.4, xRev: 62, xSize: 95 }],
    ['Angel Pad', 'Pad', 'Ambient,Cinematic', { vowel: 0, oct: 1, attack: 0.9, release: 2.4, breath: 40, xCho: 26, xDly: 14, xRev: 68, xSize: 92 }],
    ['Wah Stab', 'Vox', 'House,Pop', { vowel: 2, to: 1, move: 0.12, attack: 0.008, decay: 0.7, release: 0.15, vib: 10, xDly: 18, xRev: 24 }],
    ['Yeah Lead', 'Lead', 'Hyperpop,Pluggnb', { vowel: 3, to: 1, move: 0.2, attack: 0.01, ens: 30, size: 22, xCho: 26, xDly: 20, xRev: 28 }],
    ['Whisper Bed', 'Pad', 'Ambient,Lo-fi', { vowel: 1, to: 3, move: 2, breath: 100, attack: 0.6, release: 1.8, xRev: 54, xSize: 80 }],
    ['Small Group', 'Vox', 'R&B,Neo Soul,Pop', { vowel: 0, ens: 35, attack: 0.06, release: 0.3, breath: 25, xCho: 12, xRev: 20, xSize: 42 }],
  ];
  const guitar = [
    ['Steel Strings', 'Guitar', 'Pop,R&B', { release: 0.35, xRev: 12 }],
    ['Trap Guitar', 'Guitar', 'Trap,Pluggnb', { tone: 68, dyn: 35, release: 0.5, xCho: 16, xDly: 18, xRev: 34, xSize: 56 }],
    ['Sad Boy Clean', 'Guitar', 'Trap,Lo-fi,Rock', { src: 1, tone: 62, release: 0.5, xCho: 34, xDly: 20, xRev: 36, xSize: 58 }],
    ['Drill Guitar', 'Guitar', 'Drill', { tone: 36, low: 2, release: 0.6, xDly: 14, xRev: 46, xSize: 72 }],
    ['Rage Guitar', 'Guitar', 'Rage,Rock', { src: 1, tone: 82, dyn: 10, low: -3, release: 0.12, xDist: 82, xCho: 10, xRev: 18 }],
    ['Clean Electric', 'Guitar', 'Pop,Jazz,Neo Soul', { src: 1, tone: 58, xRev: 14 }],
    ['Crunch Amp', 'Guitar', 'Rock', { src: 1, tone: 66, dyn: 30, xDist: 48, xRev: 12 }],
    ['Tape Guitar', 'Guitar', 'Lo-fi,R&B', { tone: 46, lofi: 56, release: 0.4, xRev: 20 }],
    ['Doubled Acoustic', 'Guitar', 'Pop,Rock', { wide: 90, tone: 88, low: -4, release: 0.4, xRev: 18 }],
    ['Muted Pick', 'Pluck', 'Pop,House,Hyperpop', { src: 1, decay: 0.28, release: 0.06, tone: 64, xDly: 26, xRev: 14 }],
    ['Dream Swell', 'Pad', 'Ambient,Cinematic', { src: 1, attack: 0.6, release: 2, xCho: 34, xDly: 40, xRev: 64, xSize: 90 }],
    ['Octave Chime', 'Bell', 'Pluggnb,Ambient', { oct: 1, tone: 74, release: 0.8, xCho: 26, xDly: 24, xRev: 40, xSize: 60 }],
  ];
  const bass = [
    ['Finger Bass', 'Bass', 'R&B,Pop,Rock', {}],
    ['Upright Bass', 'Bass', 'Jazz,Neo Soul', { src: 1, release: 0.2, xRev: 6 }],
    ['Round Soul', 'Bass', 'Neo Soul,R&B', { tone: 14, low: 5, dyn: 45 }],
    ['Bright Slap', 'Bass', 'Pop,House', { tone: 100, low: -3, dyn: 85, release: 0.08, xDist: 14, xCho: 10 }],
    ['Fuzz Bass', 'Bass', 'Rock,Rage', { tone: 66, dyn: 10, xDist: 58 }],
    ['Drill Low End', 'Bass', 'Drill,Trap', { tone: 20, low: 7, dyn: 20, release: 0.12, xDist: 12 }],
    ['Dusty Loop Bass', 'Bass', 'Lo-fi,Jazz', { src: 1, tone: 34, low: 4, lofi: 60, dyn: 35, xDist: 16, xRev: 8 }],
    ['Muted Pop Bass', 'Bass', 'Pop,House', { tone: 48, decay: 0.45, release: 0.05, low: 2 }],
    ['Chorus Bass', 'Bass', 'Pop,Rock', { tone: 78, wide: 30, xCho: 60, xRev: 14 }],
    ['Trap Upright', 'Bass', 'Trap,Lo-fi', { src: 1, tone: 56, low: 6, dyn: 15, xDist: 16, release: 0.3 }],
  ];
  const brass = [
    ['Big Section', 'Brass', 'Cinematic,Pop', { attack: 0.02, release: 0.25, xRev: 26, xSize: 56 }],
    ['Trap Brass', 'Brass', 'Trap,Rage', { src: 1, tone: 78, dyn: 10, low: 2, wide: 30, xDist: 24, xRev: 28, xSize: 46 }],
    ['Rage Horns', 'Brass', 'Rage', { tone: 90, dyn: 10, wide: 50, release: 0.1, xDist: 54, xCho: 12, xRev: 24 }],
    ['Drill Horns', 'Brass', 'Drill,Cinematic', { src: 3, tone: 44, low: 3, attack: 0.03, release: 0.4, xRev: 46, xSize: 74 }],
    ['Funk Stabs', 'Brass', 'Pop,Neo Soul,House', { src: 1, tone: 72, dyn: 50, xRev: 14, xSize: 32 }],
    ['Solo Trumpet', 'Lead', 'Jazz,Classical', { src: 2, attack: 0.02, release: 0.2, xRev: 22, xSize: 48 }],
    ['Smoky Trumpet', 'Lead', 'Lo-fi,Jazz,R&B', { src: 2, tone: 26, lofi: 40, attack: 0.04, release: 0.3, xDly: 12, xRev: 30, xSize: 52 }],
    ['Heroic Horns', 'Brass', 'Cinematic,Classical', { src: 3, tone: 92, wide: 55, attack: 0.03, release: 0.5, xDist: 8, xRev: 40, xSize: 76 }],
    ['Trailer Low Brass', 'Brass', 'Cinematic,Drill', { oct: -1, tone: 80, low: 4, release: 0.4, xDist: 22, xRev: 44, xSize: 80 }],
    ['Sampled Horns', 'Brass', 'Lo-fi,Trap', { src: 1, tone: 48, lofi: 52, xDist: 14, xRev: 18 }],
  ];
  const organ = [
    ['Soul Drawbars', 'Organ', 'R&B,Neo Soul,Jazz', { b513: 0, b4: 5, spin: 45, xRev: 12 }],
    ['Gospel Full', 'Organ', 'R&B,Rock', { b513: 8, b4: 8, b223: 6, b2: 6, b1: 7, fast: 1, spin: 60, xDist: 12, xRev: 20 }],
    ['Jazz Percussion', 'Organ', 'Jazz', { b513: 8, b4: 0, perc: 70, spin: 30, xRev: 10 }],
    ['House Organ', 'Organ', 'House', { b16: 0, b8: 8, b4: 6, b2: 3, perc: 50, click: 45, spin: 0, release: 0.05, xRev: 12 }],
    ['Church Pipes', 'Organ', 'Classical,Cinematic', { src: 1, release: 0.7, xRev: 50, xSize: 92 }],
    ['Drill Cathedral', 'Organ', 'Drill,Trap', { src: 1, tone: 48, low: 3, release: 0.5, xRev: 44, xSize: 76 }],
    ['Rage Organ', 'Organ', 'Rage', { b4: 8, b2: 8, b1: 6, spin: 25, fast: 1, xDist: 62, xCho: 16, xRev: 22 }],
    ['Rock Growl', 'Organ', 'Rock', { b513: 8, b4: 5, b223: 3, fast: 1, spin: 55, xDist: 50, xRev: 14 }],
    ['Soft Chapel', 'Organ', 'Ambient,Lo-fi', { b16: 5, b8: 8, b4: 2, tone: 26, attack: 0.08, release: 0.6, click: 0, spin: 30, xRev: 46, xSize: 80 }],
  ];
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'), out = [];
  for (const [plugin, rows] of Object.entries({ synth, piano, epiano, organ, strings, orch, choir, guitar, bass, brass })) for (const [name, cat, tags, p] of rows) out.push({ id: `${plugin}.${slug(name)}`, plugin, name, cat, tags: tags.split(','), p });
  return out;
})();
/* levels:begin */
const LEVELS = {"synth.red-pit":28,"synth.mosh-pluck":30,"synth.neon-riot":25,"synth.overheat":18,"synth.vamp-lead":23,"synth.pit-horns":20,"synth.static-heart":33,"synth.arena-saw":26,"synth.blown-speaker":19,"synth.laser-choir":26,"synth.bitter-rush":28,"synth.warp-siren":21,"synth.turnt-organ":19,"synth.night-stage":33,"synth.acid-teeth":19,"synth.glitter-rage":25,"synth.half-octave-mob":24,"synth.gated-riot":35,"synth.ice-bell":67,"synth.haunted-bell":70,"synth.zone-pluck":100,"synth.whistle-flute":48,"synth.dark-alley-pad":40,"synth.money-counter":58,"synth.street-organ":28,"synth.velvet-trap-keys":77,"synth.ghost-whistle":55,"synth.mallet-trap":68,"synth.purple-lead":27,"synth.cold-strings":57,"synth.bounce-vox":59,"synth.trap-stab":25,"synth.tape-bells":38,"synth.sliding-dread":21,"synth.block-bell":43,"synth.cold-pluck":99,"synth.grime-square":22,"synth.fog-choir":59,"synth.knife-strings":100,"synth.reese-alley":31,"synth.sirens-far-away":55,"synth.clean-808":70,"synth.long-808":64,"synth.dirty-808":30,"synth.rage-808":33,"synth.slide-808":61,"synth.punch-808":67,"synth.square-808":31,"synth.soft-sub":76,"synth.knock-808":60,"synth.rubber-bass":69,"synth.growl-bass":28,"synth.deep-house-bass":91,"synth.fm-donk":59,"synth.wobble-room":32,"synth.plug-bells":61,"synth.cloud-keys":58,"synth.silk-lead":50,"synth.slow-jam-pad":43,"synth.talkbox-sugar":22,"synth.dusty-rhodes-synth":34,"synth.rainy-window":64,"synth.bedroom-lead":27,"synth.sugar-crash":23,"synth.pixel-heart":54,"synth.chrome-bell":33,"synth.radio-pluck":74,"synth.eighties-brass":55,"synth.sunny-poly":64,"synth.festival-saw":31,"synth.future-chord":34,"synth.warehouse-stab":33,"synth.garage-organ":40,"synth.trance-gate":72,"synth.tropic-mallet":100,"synth.piano-house-saw":35,"synth.glacier":61,"synth.warm-dawn":47,"synth.space-dust":70,"synth.dark-engine":22,"synth.analog-score":33,"synth.riser":36,"synth.drop-boom":20,"synth.vinyl-noise":100,"piano.studio-grand":66,"piano.concert-hall":72,"piano.trap-piano":64,"piano.dark-drill-piano":67,"piano.rage-piano":25,"piano.broken-tape-piano":67,"piano.felt-upright":70,"piano.jazz-club-upright":72,"piano.house-piano":37,"piano.bright-pop-piano":62,"piano.plug-piano":50,"piano.underwater-keys":75,"piano.slow-bloom":100,"piano.saloon":58,"piano.short-keys":79,"piano.octave-up-toy":68,"piano.horror-low-keys":54,"piano.neo-soul-upright":66,"epiano.warm-tines":44,"epiano.neo-soul-bark":53,"epiano.suitcase-sway":46,"epiano.late-night-tape":37,"epiano.trap-tines":39,"epiano.plug-glass":35,"epiano.ballad-digital":31,"epiano.dirty-reed":21,"epiano.soft-reed":41,"epiano.drill-reed":39,"epiano.rage-keys":20,"epiano.house-digital":38,"epiano.dream-tines":38,"organ.soul-drawbars":45,"organ.gospel-full":27,"organ.jazz-percussion":45,"organ.house-organ":37,"organ.church-pipes":64,"organ.drill-cathedral":59,"organ.rage-organ":20,"organ.rock-growl":25,"organ.soft-chapel":44,"strings.full-section":72,"strings.drill-spiccato":54,"strings.trap-pizzicato":72,"strings.dark-section":74,"strings.rage-strings":21,"strings.horror-tremolo":64,"strings.solo-violin":57,"strings.chamber-short":58,"strings.pizz-room":74,"strings.soul-strings":56,"strings.old-sample-strings":39,"strings.slow-swell":74,"strings.violin-from-afar":60,"strings.disco-section":57,"orch.trap-flute":51,"orch.concert-flute":53,"orch.smoky-flute":53,"orch.rage-flute":21,"orch.orchestra-harp":68,"orch.harp-loop":65,"orch.marimba":65,"orch.jungle-mallets":76,"orch.glockenspiel":62,"orch.frozen-glock":60,"orch.music-box":97,"choir.ah-choir":63,"choir.drill-choir":50,"choir.rage-chant":23,"choir.trap-oohs":29,"choir.monk-hall":57,"choir.angel-pad":49,"choir.wah-stab":73,"choir.yeah-lead":47,"choir.whisper-bed":46,"choir.small-group":58,"guitar.steel-strings":55,"guitar.trap-guitar":52,"guitar.sad-boy-clean":63,"guitar.drill-guitar":57,"guitar.rage-guitar":25,"guitar.clean-electric":61,"guitar.crunch-amp":24,"guitar.tape-guitar":57,"guitar.doubled-acoustic":45,"guitar.muted-pick":83,"guitar.dream-swell":87,"guitar.octave-chime":47,"bass.finger-bass":66,"bass.upright-bass":56,"bass.round-soul":58,"bass.bright-slap":31,"bass.fuzz-bass":32,"bass.drill-low-end":34,"bass.dusty-loop-bass":28,"bass.muted-pop-bass":85,"bass.chorus-bass":50,"bass.trap-upright":31,"brass.big-section":64,"brass.trap-brass":21,"brass.rage-horns":21,"brass.drill-horns":54,"brass.funk-stabs":53,"brass.solo-trumpet":60,"brass.smoky-trumpet":100,"brass.heroic-horns":33,"brass.trailer-low-brass":28,"brass.sampled-horns":27};
/* levels:end */
for (const x of PRESETS) if (LEVELS[x.id] != null) x.p = { ...x.p, vol: LEVELS[x.id] };
const presetById = (id) => PRESETS.find((x) => x.id === id) || null;
/* New channel params from a preset ({ plugin, p }). */
const presetParams = (x) => ({ ...plugDefaults(x.plugin), ...x.p });
const defaultPreset = (plugin) => PRESETS.find((x) => x.plugin === plugin) || null;
const withPreset = (x) => ({ id: x.plugin, params: presetParams(x), preset: { id: x.id, name: x.name } });
/* The plugin part of a new channel: its default preset. */
const newPlugin = (id) => { const x = defaultPreset(id); return x ? withPreset(x) : { id, params: plugDefaults(id) }; };
