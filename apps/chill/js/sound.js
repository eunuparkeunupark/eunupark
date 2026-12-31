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

// 어디에 그릴지: 보통은 바로 스피커로, 구울 때(bake)는 화면 밖 버퍼로.
// 바로 낼 때는 15ms 뒤에 시작: '지금'에 맞추면 소리 스레드가 이미 지나가 첫머리가 잘려 '틱' 소리가 났다
const LEAD = 0.015;
let off = null;
function to() {
  if (off) return off;
  const c = ctx(); return c && c.state === 'running' ? { c, out: bus, t: c.currentTime + LEAD, v: vol } : null;
}
// 나무 블록 같은 짧은 소리: 높은 사인 + 아주 짧은 잡음
function click(freq, gain, len = 0.06) {
  const L = to(); if (!L) return; const { c, t, v } = L;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * v + 0.0001, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(L.out); o.start(t); o.stop(t + len + 0.02);
  const n = c.createBufferSource(), b = c.createBuffer(1, Math.floor(c.sampleRate * 0.012), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 3;
  const ng = c.createGain(); ng.gain.value = gain * 0.6 * v;
  n.buffer = b; n.connect(bp); bp.connect(ng); ng.connect(L.out); n.start(t);
}
function tone(freq, at, len, gain, type = 'triangle') {
  const L = to(); if (!L) return; const { c, v } = L, t = L.t + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * v + 0.0001, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  // 네모파·톱니파는 높은 배음이 지직거려 들리므로(특히 휴대폰·블루투스 통화 소리) 위를 깎는다
  if (type === 'square' || type === 'sawtooth') { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = Math.min(3600, Math.max(1200, freq * 4)); o.connect(lp); lp.connect(g); } else o.connect(g);
  g.connect(L.out); o.start(t); o.stop(t + len + 0.02);
}

// 높이가 미끄러지는 음
function slide(f0, f1, len, gain) {
  const L = to(); if (!L) return; const { c, t, v } = L, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * v + 0.0001, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(L.out); o.start(t); o.stop(t + len + 0.02);
}

// 걸러진 잡음 한 번: 카드가 휙 지나가거나(swish) 탁 내려앉는(slap) 소리. up = 커지는 데 걸리는 몫
function noise(at, len, f0, f1, gain, q = 1.2, up = 0.3) {
  const L = to(); if (!L) return; const { c, v } = L, t = L.t + at;
  const n = c.createBufferSource(), b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * len)), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + len);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * v + 0.0001, t + len * up); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.buffer = b; n.connect(bp); bp.connect(g); g.connect(L.out); n.start(t); n.stop(t + len + 0.02);
}

// 금관 한 음(화음): 살짝 어긋난 톱니파를 저역 통과로 둥글게, 불 때 밝아졌다가 가라앉고 길이만큼 이어짐
function brass(f, at, len, gain, chord = [[1, 1], [1.26, 0.7], [1.5, 0.6]]) {
  const L = to(); if (!L) return; const { c, v } = L, t = L.t + at, end = t + len, lp = c.createBiquadFilter(), g = c.createGain(), pk = gain * v;
  lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.05); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.05 + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + 0.025); g.gain.linearRampToValueAtTime(pk * 0.75, Math.max(t + 0.03, end - 0.02)); g.gain.linearRampToValueAtTime(0, end + 0.09);
  for (const [k, q] of chord) for (const d of [0.9985, 1.0015]) { const o = c.createOscillator(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f * k * d; a.gain.value = q * 0.5; o.connect(a); a.connect(lp); o.start(t); o.stop(end + 0.1); }
  lp.connect(g); g.connect(L.out);
}

// 여러 소리가 겹치는 긴 소리는 한 번 구워 두고 버퍼 하나로 튼다: 색종이·영상으로 바쁜 순간에 수십 개를 실시간으로 합성하다 끊기지 않게
const baked = new Map();
function bake(key, secs, f) {
  const c = ctx(); if (!c) return null;
  if (!baked.has(key)) {
    const oc = new OfflineAudioContext(1, Math.ceil(c.sampleRate * secs), c.sampleRate);
    off = { c: oc, out: oc.destination, t: 0, v: 1 }; try { f(); } finally { off = null; }
    baked.set(key, oc.startRendering().catch((e) => { baked.delete(key); console.warn('chill: bake', e); return null; }));
  }
  return baked.get(key);
}
async function play(key, secs, f) {
  if (off) return f(); // 다른 소리를 굽는 중이면 그 안에
  const b = await bake(key, secs, f), L = to(); if (!b || !L) return;
  const n = L.c.createBufferSource(), g = L.c.createGain(); g.gain.value = L.v; n.buffer = b; n.connect(g); g.connect(L.out); n.start(L.t);
}
function fanfare(at) {
  brass(392, at, 0.1, 0.15); brass(392, at + 0.15, 0.08, 0.15); brass(392, at + 0.28, 0.08, 0.15); brass(523, at + 0.42, 0.3, 0.17); brass(466, at + 0.8, 0.12, 0.16); brass(523, at + 0.98, 1.1, 0.2);
  tone(131, at + 0.42, 0.4, 0.26, 'triangle'); tone(131, at + 0.98, 0.9, 0.3, 'triangle'); noise(at + 0.98, 0.9, 6500, 4500, 0.05, 0.5, 0.02); // 심벌은 짧고 작게
}
// 폭죽: 휙 + 펑. 뒤에 따르던 타닥타닥(아주 짧은 잡음)은 소리가 깨지는 것처럼 들려서 뺐다
function cannon(at) { noise(at, 0.22, 500, 2800, 0.3, 0.8); noise(at + 0.2, 0.3, 1200, 220, 0.6, 0.6, 0.04); tone(95, at + 0.19, 0.24, 0.45, 'sine'); }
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
    if (k === 'fanfare') { for (const [f, t, l] of [[523, 0, 0.13], [523, 0.14, 0.1], [523, 0.25, 0.1], [784, 0.36, 0.45]]) brass(f, t, l, 0.16, [[1, 1], [1.26, 0.55]]); }
    else if (k === 'arcade') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.08, 0.1, 'square'));
    else if (k === 'harp') [392, 494, 587, 784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, i * 0.055, 0.9, 0.1, 'triangle'));
    else if (k === 'doom') { for (const t of [0, 0.32]) { tone(62, t, 0.5, 0.5, 'sine'); tone(93, t, 0.3, 0.2, 'triangle'); noise(t, 0.14, 300, 90, 0.4, 0.7); } }
    else if (k === 'laser') for (let i = 0; i < 9; i++) tone(2200 * 0.8 ** i, i * 0.035, 0.05, 0.12, 'sawtooth');
    else this.join();
  },
  // 승리캠: 폭죽 푸슝 세 번 + 금관 팡파레(구워 둔 버퍼 하나)
  fanfare() { return play('fanfare', 2.6, () => fanfare(0)); },
  win() { return play('win', 3, () => { cannon(0); cannon(0.45); cannon(1.35); fanfare(0.3); }); },
  readyWin() { bake('win', 3, () => { cannon(0); cannon(0.45); cannon(1.35); fanfare(0.3); }); }, // 승리캠이 뜨기 조금 전에 미리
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
  // 무궁화: 휙 돌아봄 · 고개를 옮김 · 노려볼 때 심장
  snap() { noise(0, 0.1, 900, 3800, 0.4, 0.9); tone(740, 0.05, 0.16, 0.16, 'square'); tone(1109, 0.05, 0.2, 0.09, 'square'); }, look() { noise(0, 0.09, 700, 1500, 0.12, 0.7); }, heart() { tone(62, 0, 0.13, 0.5, 'sine'); tone(52, 0.17, 0.15, 0.36, 'sine'); },
  caught() { noise(0, 0.03, 5200, 2600, 0.45, 0.8); tone(392, 0.05, 0.12, 0.16, 'square'); tone(294, 0.18, 0.26, 0.16, 'square'); },
  shutter() { noise(0, 0.03, 5200, 2600, 0.5, 0.8); noise(0.07, 0.05, 3000, 1400, 0.4, 0.8); click(900, 0.2, 0.03); },
  leave() { tone(740, 0, 0.14, 0.1, 'sine'); tone(494, 0.1, 0.24, 0.1, 'sine'); },
  ok() { tone(880, 0, 0.12, 0.22, 'sine'); tone(1320, 0.08, 0.2, 0.2, 'sine'); },
  bad() { tone(220, 0, 0.16, 0.22, 'square'); },
  out() { tone(330, 0, 0.14, 0.24, 'square'); tone(220, 0.18, 0.3, 0.24, 'square'); },
};
