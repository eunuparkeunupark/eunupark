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

// 높이가 미끄러지는 음
function slide(f0, f1, len, gain) {
  const c = ctx(); if (!c || c.state !== 'running') return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(gain * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.02);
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
export const audioCtx = () => ctx(); // 소리 크기와 상관없이(더빙 녹음)
export function audio() { const c = ctx(); return c && c.state === 'running' && vol > 0 ? { ac: c, out: bus } : null; }
export const sound = {
  swish(at = 0) { noise(at, 0.16, 1800, 5200, 0.22, 0.9); },
  slap(at = 0) { noise(at, 0.07, 2600, 900, 0.32, 0.8); click(420, 0.12, 0.04); },
  // 탁상 종: 높은 배음 몇 개가 길게 울림
  bell() { for (const [f, g, l] of [[2093, 0.2, 1.3], [2637, 0.09, 1.0], [4186, 0.05, 0.7], [5274, 0.03, 0.5]]) tone(f, 0, l, g, 'sine'); },
  // 사목 동전이 플라스틱 판 바닥에 닿음(k = 세기)
  coin(k = 1) { click(760, 0.3 * k, 0.06); noise(0, 0.05, 2400, 900, 0.3 * k); },
  stone() { click(1900, 0.32, 0.05); noise(0, 0.05, 3000, 1500, 0.18); },

  // 불에 타는 소리: 낮은 화르륵 + 타닥타닥
  fire() {
    noise(0, 1.3, 500, 160, 0.3, 0.5); noise(0.05, 0.5, 1400, 600, 0.12, 0.7);
    for (let i = 0; i < 12; i++) noise(0.05 + i * 0.09 + Math.random() * 0.05, 0.025, 3200, 2200, 0.16, 2);
  },

  setVolume(v) { vol = Math.max(0, Math.min(1, v)); },
  // 똑(tock)·딱(tick)을 번갈아. hurry 면 더 높고 크게
  tick(hi, hurry) { click(hurry ? (hi ? 2100 : 1700) : (hi ? 1500 : 1150), hurry ? 0.5 : 0.28); },
  // 타이머가 끝남: 두 번씩 세 차례
  alarm() { for (let i = 0; i < 3; i++) for (const d of [0, 0.16]) tone(1318, i * 0.62 + d, 0.13, 0.22, 'square'); },
  join() { tone(660, 0, 0.14, 0.12, 'sine'); tone(990, 0.1, 0.22, 0.12, 'sine'); },
  // 입장 소리(Plus, plus.js 의 SOUNDS)
  enter(k) {
    if (k === 'fanfare') { for (const [f, t, l] of [[523, 0, 0.13], [523, 0.14, 0.1], [523, 0.25, 0.1], [784, 0.36, 0.5]]) { tone(f, t, l, 0.13, 'sawtooth'); tone(f * 1.26, t, l, 0.07, 'sawtooth'); } }
    else if (k === 'arcade') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.08, 0.1, 'square'));
    else if (k === 'harp') [392, 494, 587, 784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, i * 0.055, 0.9, 0.1, 'triangle'));
    else if (k === 'doom') { for (const t of [0, 0.32]) { tone(62, t, 0.5, 0.5, 'sine'); tone(93, t, 0.3, 0.2, 'triangle'); noise(t, 0.14, 300, 90, 0.4, 0.7); } }
    else if (k === 'laser') for (let i = 0; i < 9; i++) tone(2200 * 0.8 ** i, i * 0.035, 0.05, 0.12, 'sawtooth');
    else this.join();
  },
  // 승리캠: 폭죽 푸슝(휙 올라가는 바람 소리 + 펑) + 금관 팡파레 + 심벌
  cannon(at = 0) { noise(at, 0.22, 500, 3800, 0.4, 0.8); noise(at + 0.2, 0.3, 1500, 260, 0.6, 0.6); tone(95, at + 0.19, 0.22, 0.4, 'sine'); for (let i = 0; i < 9; i++) noise(at + 0.32 + i * 0.05 + Math.random() * 0.04, 0.03, 5200, 3800, 0.09, 2); },
  fanfare(at = 0) {
    const br = (f, t, l, g = 0.075) => { for (const [k, q] of [[1, 1], [1.26, 0.7], [1.5, 0.6]]) { tone(f * k, at + t, l, g * q, 'sawtooth'); tone(f * k * 1.004, at + t, l, g * q * 0.6, 'square'); } };
    br(392, 0, 0.13); br(392, 0.15, 0.11); br(392, 0.28, 0.11); br(523, 0.42, 0.34); br(466, 0.8, 0.16); br(523, 0.98, 1.25, 0.095);
    tone(131, at + 0.42, 0.4, 0.3, 'triangle'); tone(131, at + 0.98, 0.9, 0.34, 'triangle'); noise(at + 0.98, 1.3, 7000, 5200, 0.16, 0.5);
  },
  // 캠 게임: 참참참 북, 무궁화 노래 한 글자, 냠, 웃음·깜빡임에 걸림, 술래가 돌아봄
  drum(k) { tone(k ? 190 : 130, 0, 0.16, 0.5, 'sine'); noise(0, 0.07, k ? 2600 : 900, 500, k ? 0.4 : 0.22, 0.8); },
  chant(i) { const f = [330, 330, 330, 440, 440, 392, 392, 392, 330, 294][i] || 330; tone(f, 0, 0.17, 0.13, 'triangle'); tone(f * 2, 0, 0.1, 0.03, 'sine'); },
  orange(cm) { const f = 300 * 2 ** Math.min(1.6, cm / 80); tone(f, 0, 0.1, 0.2, 'triangle'); tone(f * 1.25, 0.1, 0.1, 0.2, 'triangle'); tone(f * 1.5, 0.2, 0.2 + Math.min(0.25, cm / 400), 0.24, 'triangle'); },
  // 윷: 나무 가락 넷이 바닥에 떨어짐 / 말이 한 칸
  yut() { for (const [t, f] of [[0.62, 900], [0.7, 1150], [0.76, 820], [0.88, 1300], [0.95, 980], [1.04, 760]]) { noise(t, 0.05, f * 3, f * 1.6, 0.3, 1.6); tone(f, t, 0.07, 0.16, 'triangle'); } },
  dice() { for (const [t, f] of [[0, 1500], [0.06, 1900], [0.13, 1300], [0.21, 1700], [0.3, 1450], [0.4, 1600], [0.5, 1250]]) { noise(t, 0.03, f * 2.4, f * 1.4, 0.3 * (1 - t), 1.8); tone(f * 0.5, t, 0.04, 0.1, 'triangle'); } },
  step(i = 0) { click(700 + i * 60, 0.3, 0.05); },
  boom() { noise(0, 0.9, 900, 60, 0.9, 0.4); tone(70, 0, 0.7, 0.7, 'sine'); tone(46, 0.05, 0.9, 0.5, 'sine'); this.fire(); },
  // 철인 3종: 뛰기·물 젓기·링·부딪힘·물 튀김·출발 호각
  jump(two) { slide(two ? 420 : 300, two ? 900 : 640, 0.15, 0.13); },
  stroke() { noise(0, 0.14, 500, 1300, 0.2, 0.8); },
  ring() { tone(988, 0, 0.09, 0.14, 'square'); tone(1319, 0.08, 0.26, 0.14, 'square'); },
  bump() { noise(0, 0.12, 900, 200, 0.55, 0.6); slide(260, 70, 0.22, 0.3); },
  splash(k = 1) { noise(0, 0.5 * k, 2600, 500, 0.5 * k, 0.5); noise(0.06, 0.6 * k, 5200, 1500, 0.22 * k, 0.6); },
  whistle() { for (const t of [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]) tone(t % 0.1 < 0.04 ? 2350 : 2150, t, 0.07, 0.12, 'square'); },
  turn() { noise(0, 0.12, 900, 3600, 0.35, 0.9); tone(700, 0.08, 0.3, 0.16, 'square'); },
  eat(good) { if (good) { click(520, 0.35, 0.05); tone(880, 0.04, 0.1, 0.14, 'sine'); } else { tone(150, 0, 0.25, 0.24, 'square'); noise(0, 0.2, 700, 160, 0.3, 0.6); } },
  caught() { noise(0, 0.03, 5200, 2600, 0.45, 0.8); tone(392, 0.05, 0.12, 0.16, 'square'); tone(294, 0.18, 0.26, 0.16, 'square'); },
  shutter() { noise(0, 0.03, 5200, 2600, 0.5, 0.8); noise(0.07, 0.05, 3000, 1400, 0.4, 0.8); click(900, 0.2, 0.03); },
  leave() { tone(740, 0, 0.14, 0.1, 'sine'); tone(494, 0.1, 0.24, 0.1, 'sine'); },
  ok() { tone(880, 0, 0.12, 0.22, 'sine'); tone(1320, 0.08, 0.2, 0.2, 'sine'); },
  bad() { tone(220, 0, 0.16, 0.22, 'square'); },
  out() { tone(330, 0, 0.14, 0.24, 'square'); tone(220, 0.18, 0.3, 0.24, 'square'); },
};
