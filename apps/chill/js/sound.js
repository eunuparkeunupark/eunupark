// 효과음(Web Audio 합성, 파일 없음): 끝말잇기 똑딱·딩·삐, 카드 휙·탁, 종, 돌. 첫 사용자 입력 뒤에 소리가 난다(브라우저 자동 재생 규칙).
let ac = null, bus = null;
let vol = 1;
function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC({ latencyHint: 'balanced' }); bus = ac.createGain(); bus.gain.value = 0.55; bus.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
addEventListener('pointerdown', () => ctx(), { capture: true });
addEventListener('keydown', () => ctx(), { capture: true });

// 나무 블록 같은 짧은 소리: 높은 사인 + 아주 짧은 잡음
function click(freq, gain, len = 0.06) {
  const c = ctx(); if (!c || c.state !== 'running') return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.02);
  const n = c.createBufferSource(), b = c.createBuffer(1, Math.floor(c.sampleRate * 0.012), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 3;
  const ng = c.createGain(); ng.gain.value = gain * 0.6 * vol;
  n.buffer = b; n.connect(bp); bp.connect(ng); ng.connect(bus); n.start(t);
}
function tone(freq, at, len, gain, type = 'triangle') {
  const c = ctx(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.02);
}

// 걸러진 잡음 한 번: 카드가 휙 지나가거나(swish) 탁 내려앉는(slap) 소리
function noise(at, len, f0, f1, gain, q = 1.2) {
  const c = ctx(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + at;
  const n = c.createBufferSource(), b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * len)), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + len);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + len * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.buffer = b; n.connect(bp); bp.connect(g); g.connect(bus); n.start(t); n.stop(t + len + 0.02);
}
// 음악을 직접 만드는 화면(댄스타임)이 쓰는 문: 소리를 낼 수 있을 때만
export function audio() { const c = ctx(); return c && c.state === 'running' && vol > 0 ? { ac: c, out: bus } : null; }
export const sound = {
  swish(at = 0) { noise(at, 0.16, 1800, 5200, 0.22, 0.9); },
  slap(at = 0) { noise(at, 0.07, 2600, 900, 0.32, 0.8); click(420, 0.12, 0.04); },
  // 탁상 종: 높은 배음 몇 개가 길게 울림
  bell() { for (const [f, g, l] of [[2093, 0.2, 1.3], [2637, 0.09, 1.0], [4186, 0.05, 0.7], [5274, 0.03, 0.5]]) tone(f, 0, l, g, 'sine'); },
  stone() { click(1900, 0.32, 0.05); noise(0, 0.05, 3000, 1500, 0.18); },

  // 불에 타는 소리: 낮은 화르륵 + 타닥타닥
  fire() {
    noise(0, 1.3, 500, 160, 0.3, 0.5); noise(0.05, 0.5, 1400, 600, 0.12, 0.7);
    for (let i = 0; i < 12; i++) noise(0.05 + i * 0.09 + Math.random() * 0.05, 0.025, 3200, 2200, 0.16, 2);
  },

  setVolume(v) { vol = Math.max(0, Math.min(1, v)); },
  // 똑(tock)·딱(tick)을 번갈아. hurry 면 더 높고 크게
  tick(hi, hurry) { click(hurry ? (hi ? 2100 : 1700) : (hi ? 1500 : 1150), hurry ? 0.5 : 0.28); },
  join() { tone(660, 0, 0.14, 0.12, 'sine'); tone(990, 0.1, 0.22, 0.12, 'sine'); },
  leave() { tone(740, 0, 0.14, 0.1, 'sine'); tone(494, 0.1, 0.24, 0.1, 'sine'); },
  ok() { tone(880, 0, 0.12, 0.22, 'sine'); tone(1320, 0.08, 0.2, 0.2, 'sine'); },
  bad() { tone(220, 0, 0.16, 0.22, 'square'); },
  out() { tone(330, 0, 0.14, 0.24, 'square'); tone(220, 0.18, 0.3, 0.24, 'square'); },
};
