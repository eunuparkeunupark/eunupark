// 효과음(Web Audio 합성, 파일 없음): 박수·냐옹·골골·첨벙·물 털기·한 입·나뭇잎·줍기·휙·흐느낌.
// 위치 소리: at(x, z) 는 맵 m, 듣는 사람(나) 자리에서 멀수록 작게(20m 에서 0).
export function createSound(getCtx) {
  let out = null, noise = null, L = { x: 0, z: 0 };
  const ctx = () => { try { const c = getCtx(); if (!c) return null; if (!out) { out = c.createGain(); out.gain.value = 0.5; out.connect(c.destination); } return c; } catch { return null; } };
  const noiseBuf = (c) => { if (noise) return noise; noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return noise; };
  const vol = (p) => (p ? Math.max(0, 1 - Math.hypot(p.x - L.x, p.z - L.z) / 20) : 1);
  function env(c, g, t0, a, peak, d) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
  // 거른 잡음 한 번
  function burst(p, { f = 1500, q = 1, type = 'bandpass', a = 0.004, d = 0.12, v = 0.5, at = 0 } = {}) {
    const c = ctx(); if (!c) return; const k = vol(p) * v; if (k <= 0.01) return;
    const t0 = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), gn = c.createGain();
    s.buffer = noiseBuf(c); fl.type = type; fl.frequency.value = f; fl.Q.value = q; env(c, gn, t0, a, k, d);
    s.connect(fl).connect(gn).connect(out); s.start(t0, Math.random() * 0.5); s.stop(t0 + a + d + 0.05);
  }
  // 음 한 번(주파수 곡선 fs: [[시각, Hz]...])
  function tone(p, fs, { type = 'sine', v = 0.3, a = 0.02, d = 0.3, at = 0, fq = 0 } = {}) {
    const c = ctx(); if (!c) return; const k = vol(p) * v; if (k <= 0.01) return;
    const t0 = c.currentTime + at, o = c.createOscillator(), gn = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(fs[0][1], t0); for (const [t, f] of fs.slice(1)) o.frequency.exponentialRampToValueAtTime(f, t0 + t);
    env(c, gn, t0, a, k, d); let n = o;
    if (fq) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = fq; n = o.connect(fl); }
    n.connect(gn).connect(out); o.start(t0); o.stop(t0 + a + d + 0.05);
  }
  return {
    listen(x, z) { L.x = x; L.z = z; },
    clap: (p) => { burst(p, { f: 1800, q: 0.8, d: 0.08, v: 0.55 }); burst(p, { f: 900, q: 1.5, d: 0.05, v: 0.3 }); },
    meow: (p) => { const b = 520 + Math.random() * 120; tone(p, [[0, b], [0.12, b * 1.45], [0.42, b * 0.8]], { type: 'sawtooth', v: 0.16, a: 0.05, d: 0.45, fq: 1600 }); },
    purr: (p) => { for (let i = 0; i < 10; i++) burst(p, { f: 140, q: 2, type: 'lowpass', a: 0.03, d: 0.1, v: 0.35, at: i * 0.17 }); },
    splash: (p, k = 1) => { burst(p, { f: 900, q: 0.5, a: 0.01, d: 0.5 * k, v: 0.6 * k }); burst(p, { f: 3200, q: 0.7, a: 0.005, d: 0.25, v: 0.3 * k, at: 0.05 }); },
    shake: (p) => { for (let i = 0; i < 6; i++) burst(p, { f: 2600, q: 0.6, d: 0.08, v: 0.22, at: i * 0.11 }); },
    crunch: (p) => { for (let i = 0; i < 4; i++) burst(p, { f: 2200 + Math.random() * 1500, q: 2, d: 0.04, v: 0.35, at: i * 0.05 }); },
    rustle: (p) => { burst(p, { f: 4200, q: 0.4, a: 0.05, d: 0.5, v: 0.35 }); burst(p, { f: 2500, q: 0.6, a: 0.02, d: 0.3, v: 0.2, at: 0.12 }); },
    thud: (p) => tone(p, [[0, 160], [0.15, 60]], { v: 0.4, a: 0.005, d: 0.2 }),
    pop: (p) => tone(p, [[0, 500], [0.08, 900]], { type: 'triangle', v: 0.25, a: 0.005, d: 0.12 }),
    whoosh: (p) => burst(p, { f: 900, q: 0.7, a: 0.08, d: 0.25, v: 0.3, type: 'bandpass' }),
    sob: (p) => { tone(p, [[0, 420], [0.25, 300]], { type: 'triangle', v: 0.12, a: 0.04, d: 0.3, fq: 1200 }); tone(p, [[0, 400], [0.2, 290]], { type: 'triangle', v: 0.1, a: 0.04, d: 0.25, at: 0.38, fq: 1200 }); },
  };
}
