// 더빙 게임(js/games/dub.js) 화면: 장면 고르기·내 영상 넣기(자르기·작게 줄이기)·캔버스 재생·자막·녹음·합친 소리·영상 저장.
// 목소리는 24kHz 모노 PCM(Float32)로 다룬다. 아직 더빙이 없는 부분은 글자마다 지어낸 옹알이(babble)가 대신 말한다.
import { L } from './i18n.js';
import { esc, initial } from './util.js';
import { sound, audio, audioCtx } from './sound.js';
import { clips, keep, sendClip, arriving, forget, recorder } from './clips.js';
import { SCENES, sceneOf, drawScene } from './dubscenes.js';
import { partsOf, lenOf, PAD, MAXLEN } from './games/dub.js';
import { makeHeads } from './heads.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf, toast, mp }
export function initDub(o) { A = o; }
const RATE = 24000, COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599', '#e64980', '#5c7cfa'];
const { head, dropHeads } = makeHeads(() => A, () => names, true);
const node = document.createElement('div'); node.className = 'db';
node.innerHTML = `<div class="db-pick"><div class="db-sw"><button data-m="0">${L('대본대로', 'Use the script')}</button><button data-m="1">${L('애드리브', 'Improvise')}</button></div><div class="db-list">${SCENES.map((s) => `<button class="db-card" data-s="${s.id}"><canvas width="480" height="270"></canvas><b>${esc(s.name)}</b><span>${s.cast.map(esc).join(' · ')}</span></button>`).join('')}<button class="db-card db-my"><i>+</i><b>${L('내 영상 넣기', 'Add my video')}</b><span>${L(`${MAXLEN}초까지`, `Up to ${MAXLEN}s`)}</span></button></div><input type="file" accept="video/*" hidden></div>
<div class="db-trim" hidden><video playsinline muted loop></video><label class="db-r1">${L('시작', 'Start')}<input type="range" min="0" step="0.1"><b></b></label><label class="db-r2">${L('길이', 'Length')}<input type="range" min="4" step="0.5"><b></b></label><div class="db-go"><button class="pt-btn gray db-no">${L('취소', 'Cancel')}</button><button class="pt-btn db-ok">${L('이 영상으로', 'Use this video')}</button></div></div>
<div class="db-play" hidden><div class="db-cv"><video playsinline muted></video><canvas></canvas></div><div class="db-line"></div><div class="db-ctl"></div></div>`;
const $ = (q) => node.querySelector(q), pickEl = $('.db-pick'), trimEl = $('.db-trim'), playEl = $('.db-play'), cvBox = $('.db-cv'), cv = $('.db-cv canvas'), vid = $('.db-cv video'), lineEl = $('.db-line'), ctl = $('.db-ctl'), file = $('input[type=file]'), tv = $('.db-trim video'), r1 = $('.db-r1 input'), r2 = $('.db-r2 input');
let names = {}, S = null, over = false, mounted = false, ad = false, trim = null, mineVid = null, busy = '', raf = 0, last = 0;
const nm = (u) => names[u] || A.nameOf(u);

// ── 고르기 ──
function paintPick() { for (const b of node.querySelectorAll('.db-sw button')) b.classList.toggle('on', (b.dataset.m === '1') === ad); }
let thumbs = false;
function drawThumbs() { if (thumbs) return; thumbs = true; const T = { drama: 14.6, pets: 1.6, news: 5.6, space: 15, mu: 8, nature: 11 }; for (const c of node.querySelectorAll('.db-card canvas')) { const s = sceneOf(c.parentNode.dataset.s), g = c.getContext('2d'); g.setTransform(0.5, 0, 0, 0.5, 0, 0); drawScene(g, s, T[s.id] || 2, 0.7); } }
node.addEventListener('click', (e) => {
  e.stopPropagation(); const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.m) { ad = b.dataset.m === '1'; paintPick(); } else if (b.dataset.s) A.games.send({ a: 'scene', v: b.dataset.s, ad: ad ? 1 : 0 }); else if (b.classList.contains('db-my')) { file.value = ''; file.click(); }
  else if (b.classList.contains('db-no')) closeTrim(); else if (b.classList.contains('db-ok')) useTrim();
  else if (b.dataset.c === 'skip') A.games.send({ a: 'skip' }); else if (b.dataset.c === 'again') replay(false); else if (b.dataset.c === 'save') replay(true);
});
file.addEventListener('change', () => { const f = file.files && file.files[0]; if (f) openTrim(f); });
const wait = (el, ev, ms = 12000) => new Promise((r, j) => { const t = setTimeout(() => j(new Error(ev)), ms); el.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); j(new Error('video')); }, { once: true }); });
async function openTrim(f) {
  const url = URL.createObjectURL(f); tv.src = url;
  try {
    await wait(tv, 'loadeddata'); if (!Number.isFinite(tv.duration)) { tv.currentTime = 1e7; await wait(tv, 'seeked'); tv.currentTime = 0; } // 녹화한 webm 은 길이가 비어 있음
    if (!tv.videoWidth || !(tv.duration >= 4)) throw new Error('short');
  } catch (e) { tv.removeAttribute('src'); URL.revokeObjectURL(url); A.toast(e.message === 'short' ? L('4초보다 긴 영상을 골라 주세요', 'Pick a video longer than 4 seconds') : L('이 영상은 열 수 없어요', "Can't open this video")); return; }
  trim = { f, url, dur: tv.duration }; const len = Math.min(trim.dur, MAXLEN); r2.max = len; r2.value = Math.min(len, 30); r1.value = 0; ranges(); tv.play().catch(() => {}); layout();
}
function ranges() { r1.max = Math.max(0, trim.dur - r2.value).toFixed(1); if (+r1.value > +r1.max) r1.value = r1.max; $('.db-r1').hidden = +r1.max < 0.5; $('.db-r1 b').textContent = `${Math.floor(r1.value / 60)}:${String(Math.floor(r1.value % 60)).padStart(2, '0')}`; $('.db-r2 b').textContent = L(`${Math.round(r2.value)}초`, `${Math.round(r2.value)}s`); }
r1.addEventListener('input', () => { ranges(); tv.currentTime = +r1.value; }); r2.addEventListener('input', ranges);
tv.addEventListener('timeupdate', () => { if (trim && !busy && tv.currentTime > +r1.value + +r2.value) tv.currentTime = +r1.value; });
function closeTrim() { if (busy) return; if (trim) { tv.pause(); tv.removeAttribute('src'); tv.load(); URL.revokeObjectURL(trim.url); trim = null; } layout(); }
// 작은 mp4·webm 은 그대로, 크거나 다른 형식이면 640px 로 다시 녹화해서(그 길이만큼 걸림) 보낸다
async function useTrim() {
  if (busy || !trim) return; const st = +r1.value, len = +r2.value, ar = tv.videoWidth / tv.videoHeight, f = trim.f, okB = $('.db-ok'); let blob = f, at = st;
  busy = '1'; okB.disabled = true;
  try {
    if (f.size > 12e6 || !/^video\/(mp4|webm)/.test(f.type)) { blob = await shrink(st, len, (k) => { okB.textContent = L(`줄이는 중 ${Math.round(k * 100)}%`, `Compressing ${Math.round(k * 100)}%`); }); at = 0; }
    mineVid = { blob: new Blob([blob], { type: /webm/.test(blob.type) ? 'video/webm' : 'video/mp4' }), id: S && S.id };
    if (S && S.ph === 'pick') A.games.send({ a: 'mine', d: len, st: at, ar, v: f.name });
  } catch (e) { console.warn('dub: video', e); A.toast(L('영상을 준비하지 못했어요', "Couldn't prepare the video")); }
  busy = ''; okB.disabled = false; okB.textContent = L('이 영상으로', 'Use this video'); closeTrim();
}
async function shrink(st, len, on) {
  const k = Math.min(1, 640 / Math.max(tv.videoWidth, tv.videoHeight)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round((tv.videoWidth * k) / 2) * 2; c.height = Math.round((tv.videoHeight * k) / 2) * 2;
  const v = document.createElement('video'); v.playsInline = true; v.src = trim.url; await wait(v, 'loadeddata'); v.currentTime = st; if (st > 0.05) await wait(v, 'seeked');
  const ac = audioCtx(), dest = ac.createMediaStreamDestination(), src = ac.createMediaElementSource(v); src.connect(dest);
  tv.pause(); g.drawImage(v, 0, 0, c.width, c.height); await v.play();
  const rec = recorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]), 1100000);
  await new Promise((r) => { const t0 = performance.now(), id = setInterval(() => { g.drawImage(v, 0, 0, c.width, c.height); on(Math.min(1, (v.currentTime - st) / len)); if (v.ended || v.currentTime >= st + len + 0.15 || performance.now() - t0 > (len + 20) * 1000) { clearInterval(id); r(); } }, 33); });
  v.pause(); src.disconnect(); const b = await rec.stop(); v.removeAttribute('src'); return b;
}

// ── 목소리 ──
// 옹알이: 글자마다 톱니파를 모음 비슷한 울림 둘에 통과시킨 짧은 소리. 같은 글이면 늘 같은 소리
function babble(text, dur, pitch) {
  const n = Math.floor(dur * RATE), out = new Float32Array(n), ch = [...text].filter((c) => c !== ' '), step = Math.min(0.15, (dur - 0.35) / Math.max(1, ch.length)); let ph = 0, a1 = 0, a2 = 0, b1 = 0, b2 = 0;
  ch.forEach((c, i) => {
    const q = c.charCodeAt(0), rest = /[….,!?~·]/.test(c), s = Math.floor((0.12 + i * step) * RATE), m = Math.floor(step * RATE); if (rest) return;
    const f0 = pitch * (1 + ((q * 7) % 11) / 45 - 0.1) * (/[?]/.test(ch[ch.length - 1]) && i > ch.length - 4 ? 1.25 : 1), v = q % 5, F1 = [750, 350, 480, 420, 620][v], F2 = [1250, 2300, 950, 1900, 1600][v], c1 = 2 * 0.97 * Math.cos((6.283 * F1) / RATE), c2 = 2 * 0.965 * Math.cos((6.283 * F2) / RATE);
    for (let k = 0; k < m && s + k < n; k++) { ph = (ph + (f0 * (1 - (0.12 * k) / m)) / RATE) % 1; const x = (1 - 2 * ph) * 0.05, e = Math.min(1, k / 240) * Math.min(1, (m - k) / 500), y1 = x + c1 * a1 - 0.9409 * a2, y2 = x + c2 * b1 - 0.931 * b2; a2 = a1; a1 = y1; b2 = b1; b1 = y2; out[s + k] = (y1 * 0.6 + y2 * 0.45) * e; }
  });
  let p = 0.01; for (const v of out) p = Math.max(p, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.6 / p; return out;
}
const voices = new Map(); // key → Float32
const vkey = (i) => `${S.id}:d${i}`;
function voiceOf(i, own) { // own = 더빙한 것(없으면 옹알이)
  const P = partsOf(S)[i], c = own && clips.get(vkey(i)); if (c && c.from === S.by[i]) { const v = voices.get(vkey(i)); if (v) return v; if (!c.busy) { c.busy = 1; const k = vkey(i); c.blob.arrayBuffer().then((b) => { const q = new Int16Array(b.slice(0, b.byteLength & ~1)), f = new Float32Array(Math.min(q.length, RATE * 30)); for (let j = 0; j < f.length; j++) f[j] = q[j] / 32768; voices.set(k, f); }); } }
  if (!P.t || (own && S.got[i] === 1 && !c)) return null; const k = `b${S.scene}:${i}`; if (!voices.has(k)) { const s = sceneOf(S.scene); voices.set(k, babble(P.t, P.d, s.pitch[P.w])); } return voices.get(k);
}
const levelAt = (f, t) => { if (!f || t < 0) return 0; const a = Math.floor(t * RATE), b = Math.min(f.length, a + 700); let s = 0; for (let i = a; i < b; i += 3) s += f[i] * f[i]; return b > a ? Math.min(1, Math.sqrt(s / ((b - a) / 3)) * 5) : 0; };

// 배경 음악·효과음: 악보 몇 줄로 만드는 합성
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const BGM = { sad: { bpm: 74, ch: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [52, 56, 59, 64]], pat: [0, 1, 2, 3, 2, 1], ty: 'triangle', l: 1.1 }, space: { bpm: 112, ch: [[45, 52, 57, 60], [45, 52, 57, 60], [41, 48, 53, 56], [43, 50, 55, 59]], pat: [0, 2, 1, 3, 0, 2, 3, 1], ty: 'sawtooth', l: 0.18, k: 0.5 }, nature: { bpm: 92, ch: [[60, 64, 67, 72], [57, 60, 64, 69], [65, 69, 72, 77], [55, 59, 62, 67]], pat: [0, 2, 1, 2, 3, 2], ty: 'sine', l: 0.5 }, pets: { bpm: 124, ch: [[60, 64, 67, 72], [62, 65, 69, 74], [59, 62, 67, 71], [60, 64, 67, 72]], pat: [0, 3, 1, 3, 2, 3, 1, 3], ty: 'triangle', l: 0.13 }, mu: { bpm: 84, ch: [[57, 60, 62, 64], [55, 57, 60, 62], [52, 55, 57, 60], [57, 62, 64, 69]], pat: [0, 1, 2, 3, 1, 2], ty: 'triangle', l: 0.7, drum: 1 }, news: { bpm: 126, ch: [[50, 57, 62, 65], [50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64]], pat: [0, 1, 0, 2, 0, 1, 0, 3], ty: 'square', l: 0.12, k: 0.45 } };
function score(ac, out, s, at, dur, nodes) {
  const past = ac.currentTime + 0.01, note = (f, t, l, v, ty = 'sine', f2) => { if (t < past) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = ty; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + l); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + l); o.connect(g); g.connect(out); o.start(t); o.stop(t + l + 0.02); nodes.push(o); };
  const hiss = (t, l, f, v) => { if (t < past) return; const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * l), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const n = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); q.type = 'bandpass'; q.frequency.value = f; g.gain.value = v; n.buffer = b; n.connect(q); q.connect(g); g.connect(out); n.start(t); nodes.push(n); };
  const B = BGM[s ? s.bgm : 'nature'], e = 30 / B.bpm; for (let k = 0, t = 0; t < dur; k++, t += e) { const c = B.ch[Math.floor(k / (B.pat.length * (B.pat.length > 6 ? 1 : 2))) % B.ch.length]; note(hz(c[B.pat[k % B.pat.length]]), at + t, B.l + 0.05, 0.05 * (B.k || 1), B.ty); if (k % B.pat.length === 0) note(hz(c[0] - 12), at + t, 0.9, 0.055); if (B.drum && k % 4 === 0) note(110, at + t, 0.3, 0.12, 'sine', 48); }
  for (const [t, k] of s ? s.sfx : []) { const a = at + t; if (k === 'boom') { note(95, a, 1.1, 0.32, 'sine', 34); hiss(a, 0.5, 260, 0.35); } else if (k === 'alarm') for (let n = 0; n < 4; n++) { note(880, a + n * 0.6, 0.26, 0.05, 'square'); note(660, a + n * 0.6 + 0.3, 0.26, 0.05, 'square'); } else if (k === 'slash') hiss(a, 0.35, 4200, 0.6); else if (k === 'bell') for (const [f, d] of [[1319, 0], [1047, 0.28]]) note(f, a + d, 0.9, 0.12); else if (k === 'knock') for (const d of [0, 0.28, 0.56]) note(190, a + d, 0.12, 0.35, 'sine', 90); else if (k === 'news') [62, 69, 74, 81].forEach((n, i) => note(hz(n), a + i * 0.13, 0.4, 0.09, 'square')); }
}
// 처음부터 끝까지 소리 틀기: at0 = 시작하는 때(Date.now 기준, 이미 지났으면 중간부터)
let snd = null;
function hush() { if (!snd) return; for (const n of snd.nodes) try { n.stop(); } catch {} try { snd.g.disconnect(); } catch {} snd = null; }
function startSound(key, at0, own, extra) {
  hush(); const a = audio(), ac = audioCtx(); if (!ac || (!a && !extra)) return; const g = ac.createDynamicsCompressor(), vol = ac.createGain(), nodes = [], t0 = ac.currentTime + (at0 - Date.now()) / 1000; g.threshold.value = -9; g.ratio.value = 14; g.attack.value = 0.003; g.release.value = 0.15; g.connect(vol); if (a) vol.connect(a.out); if (extra) g.connect(extra); snd = { key, g, vol, nodes };
  const late = ac.currentTime + 0.02;
  partsOf(S).forEach((P, i) => { const f = voiceOf(i, own); if (!f || !f.length) return; const at = t0 + P.s, off = Math.max(0, late - at); if (off * RATE >= f.length) return; const b = ac.createBuffer(1, f.length, RATE); b.getChannelData(0).set(f); const n = ac.createBufferSource(), v = ac.createGain(); v.gain.value = own ? 1.15 : 0.7; n.buffer = b; n.connect(v); v.connect(g); n.start(at + off, off); nodes.push(n); });
  if (S.scene || own) score(ac, g, S.scene ? sceneOf(S.scene) : null, t0, lenOf(S), nodes);
}

// ── 녹음 ──
let cap = null, capAt = -1; // { i, chunks, lv, stop }
async function openCap(i) {
  const me = { i, chunks: [], lv: 0, dead: false, stop() { this.dead = true; try { this.src && this.src.disconnect(); this.n && this.n.disconnect(); } catch {} if (this.st) this.st.getTracks().forEach((t) => t.stop()); if (cap === this) cap = null; } }; cap = me;
  try {
    const ac = audioCtx(); await (ac.__cap ||= ac.audioWorklet.addModule(new URL('./cap-worklet.js', import.meta.url).href));
    me.st = A.call.micCopy() || (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })); if (me.dead) { me.stop(); return; }
    me.src = ac.createMediaStreamSource(me.st); me.n = new AudioWorkletNode(ac, 'chill-cap', { numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); me.ac = ac;
    me.n.port.onmessage = (e) => { const d = e.data.d; me.chunks.push(e.data); if (me.chunks.length > 900) me.chunks.shift(); let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] * d[k]; me.lv = Math.max(me.lv * 0.7, Math.min(1, Math.sqrt(s / (d.length / 4)) * 7)); };
    me.src.connect(me.n); const z = ac.createGain(); z.gain.value = 0; me.n.connect(z); z.connect(ac.destination);
  } catch (e) { console.warn('dub: mic', e); me.err = true; if (!me.dead) A.toast(L('마이크를 켤 수 없어요', "Can't turn on the microphone")); }
}
// 녹음 시작 시각 w(Date.now)부터 d 초를 잘라 24kHz·크기 맞춤 → Int16
function cut(c, w, d) {
  if (!c || c.err || !c.ac || !c.chunks.length) return null; const sr = c.ac.sampleRate, a = c.ac.currentTime - (Date.now() - w) / 1000 + 0.05, n = Math.floor(d * RATE), out = new Float32Array(n), q = sr / RATE; let got = 0, peak = 0;
  for (const { t, d: x } of c.chunks) { const s = (t - a) * RATE, e = s + x.length / q; if (e < 0 || s > n) continue; for (let k = Math.max(0, Math.ceil(s)); k < Math.min(n, e); k++) { const p = (k - s) * q, j = Math.floor(p), j2 = Math.min(x.length, Math.max(j + 1, Math.round(p + q))); let v = 0; for (let m = j; m < j2; m++) v += x[m]; out[k] = v / (j2 - j) || 0; got++; } }
  if (got < n * 0.5) return null; for (const v of out) peak = Math.max(peak, Math.abs(v)); if (peak < 0.002) return null;
  const s = []; for (let i = 0; i < n; i += 240) { let r = 0; for (let k = i; k < Math.min(n, i + 240); k++) r += out[k] * out[k]; s.push(Math.sqrt(r / 240)); } s.sort((x, y) => x - y); const loud = s[Math.floor(s.length * 0.93)] || 0.01, gain = Math.min(8, 0.2 / Math.max(0.004, loud), 0.98 / Math.max(peak * 0.7, 0.01));
  const r = new Int16Array(n); for (let i = 0; i < n; i++) { const f = Math.min(1, i / 240, (n - i) / 480); r[i] = Math.tanh(out[i] * gain * f) * 32000; } return r;
}
async function finishCap(c, s, i) {
  const P = partsOf(s)[i], w = s.until - (P.d * 1000 + PAD); await new Promise((r) => setTimeout(r, Math.max(0, w + P.d * 1000 + 330 - Date.now())));
  const pcm = cut(c, w, P.d + 0.25); c.stop(); if (!pcm) { A.games.send({ a: 'fail', i }); return; }
  const k = `${s.id}:d${i}`, b = new Blob([pcm.buffer], { type: 'audio/x-pcm' }); keep(k, b, A.me.uid); await sendClip(A.call, k, b); A.games.send({ a: 'sent', i });
}
// 녹음하는 동안: 하는 사람은 모두를, 나머지는 그 사람만 안 들리게(완성본까지 비밀)
let muted = false;
function muteFor(cur) { if (A.mp || (!cur && !muted)) return; muted = !!cur; for (const p of A.call.peers.values()) if (p.el) { const m = !!cur && (cur === A.me.uid || p.uid === cur); if (p.el.muted !== m) p.el.muted = m; } }

// ── 그리기 ──
let rp = null; // 끝난 뒤 다시 보기·저장 { t0, rec?, save?, dest }
const nowT = () => { // 지금 보여 줄 영상 시각과 흐르는지
  const P = partsOf(S), d = lenOf(S), t = Date.now(); if (rp) return { t: (t - rp.t0) / 1000, run: true };
  if (S.ph === 'show') return { t: (t - (S.until - d * 1000 - 700)) / 1000, run: true }; if (S.ph === 'reveal') return { t: (t - (S.until - d * 1000 - 900)) / 1000, run: true };
  if (S.ph === 'ready') return { t: P[S.i].s, run: false }; if (S.ph === 'rec') { const k = (t - (S.until - P[S.i].d * 1000 - PAD)) / 1000; return { t: P[S.i].s + Math.min(k, P[S.i].d - 0.02), run: k < P[S.i].d }; } return { t: 0, run: false };
};
function wrap(g, text, w) { const out = ['']; for (const q of text.split(' ')) { const c = out[out.length - 1], n = c ? `${c} ${q}` : q; if (c && g.measureText(n).width > w) out.push(q); else out[out.length - 1] = n; } return out; }
function subtitle(g, W, H, text, k, sz) { // k ≥ 0 이면 노래방처럼 색이 차오름
  g.font = `800 ${sz}px "Asta Sans",Inter,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const ls = wrap(g, text, W * 0.92), ws = ls.map((l) => g.measureText(l).width), all = ws.reduce((a, b) => a + b, 0); let done = k * all;
  ls.forEach((l, i) => { const x = (W - ws[i]) / 2, y = H - sz * (0.95 + (ls.length - 1 - i) * 1.25); g.lineWidth = sz * 0.24; g.strokeStyle = 'rgba(0,0,0,.88)'; g.strokeText(l, x, y); g.fillStyle = '#fff'; g.fillText(l, x, y); if (k > 0 && done > 0) { g.save(); g.beginPath(); g.rect(x, y - sz, Math.min(done, ws[i]), sz * 2); g.clip(); g.fillStyle = '#ffd43b'; g.fillText(l, x, y); g.restore(); } done -= ws[i]; });
}
function pill(g, text, x, y, sz, bg, fg, al = 'left') { g.font = `800 ${sz}px "Asta Sans",Inter,sans-serif`; const w = g.measureText(text).width + sz * 1.1, x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x; g.fillStyle = bg; g.beginPath(); g.roundRect(x0, y - sz * 0.85, w, sz * 1.7, sz * 0.85); g.fill(); g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x0 + sz * 0.55, y + sz * 0.06); return w; }
function face(g, u, x, y, r, lv, now) { const c = COL[S.order.indexOf(u) % COL.length] || '#999'; g.fillStyle = 'rgba(255,212,59,.75)'; g.beginPath(); g.arc(x, y, r * (1.08 + lv * 0.32), 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r * 1.09, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.drawImage(head(u, now), x - r, y - r, r * 2, r * 2); g.restore(); }
function render(g, W, H, small) {
  const { t, run } = nowT(), P = partsOf(S), d = lenOf(S), s = S.scene ? sceneOf(S.scene) : null, now = performance.now(), ph = rp ? 'reveal' : S.ph, u = Math.min(W / 960, H / 540), own = ph === 'reveal'; let i = ph === 'ready' || ph === 'rec' ? S.i : P.findIndex((p) => t < p.s + p.d); if (i < 0) i = P.length - 1; const p = P[i] || { s: 0, d: 1, t: '' };
  const f = (own || ph === 'show') && t >= 0 ? voiceOf(i, own) : null, lv = ph === 'rec' ? (S.cur === A.me.uid && cap ? cap.lv : 0.25 + 0.25 * Math.abs(Math.sin(now / 90))) : levelAt(f, t - p.s), k = Math.max(0, Math.min(1, (t - p.s) / p.d));
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (s) { g.setTransform(W / 960, 0, 0, H / 540, 0, 0); drawScene(g, s, Math.max(0, t), ph === 'rec' && !run ? 0 : lv); g.setTransform(1, 0, 0, 1, 0, 0); } else { g.fillStyle = '#16181d'; g.fillRect(0, 0, W, H); if (vid.readyState >= 2 && vid.videoWidth) g.drawImage(vid, 0, 0, W, H); }
  const sz = Math.max(32 * u, small ? 17 * small : 0), m = 16 * u + 6, tx = S.ad && ph !== 'show' ? '' : p.t, by = S.by[i];
  if (ph === 'ready') {
    g.fillStyle = 'rgba(0,0,0,.46)'; g.fillRect(0, 0, W, H); const r = Math.min(H * 0.15, W * 0.17), cy = H * 0.27, dx = Math.max(W * 0.13, r * 1.3), mine = by === A.me.uid, left = Math.ceil((S.until - Date.now()) / 1000);
    face(g, by, W / 2 - dx, cy, r, 0, now); g.font = `900 ${r * 2.25}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd43b'; g.fillText(Math.max(1, Math.min(3, left)), W / 2 + dx, cy + H * 0.015);
    pill(g, mine ? L('내 차례!', 'Your turn!') : L(`${nm(by)} 차례`, `${nm(by)}'s turn`), W / 2, H * 0.53, sz * 0.86, mine ? '#c00' : '#fff', mine ? '#fff' : '#16181d', 'center');
    subtitle(g, W, H, S.ad ? (s ? L(`${s.cast[p.w]} 목소리로, 아무 말이나!`, `As ${s.cast[p.w]}: say anything!`) : L('아무 말이나 해 보세요!', 'Say anything!')) : `${s.cast[p.w]}: ${p.t}`, 0, sz); return;
  }
  if (S.ph === 'mix' && !rp) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, W, H); pill(g, L('목소리를 합치는 중', 'Mixing the voices'), W / 2, H / 2, sz, '#fff', '#16181d', 'center'); return; }
  if (S.ph === 'load') { const a = S.vu === A.me.uid ? 1 : arriving(`${S.id}:v`); g.fillStyle = '#16181d'; g.fillRect(0, 0, W, H); pill(g, clips.has(`${S.id}:v`) ? L('다른 사람을 기다리는 중', 'Waiting for the others') : L(`영상 받는 중 ${Math.round(a * 100)}%`, `Receiving video ${Math.round(a * 100)}%`), W / 2, H / 2, sz, '#fff', '#16181d', 'center'); return; }
  if (S.ph === 'end' && !rp) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); const r = H * 0.14; g.fillStyle = '#fff'; g.beginPath(); g.arc(W / 2, H / 2, r, 0, 7); g.fill(); g.fillStyle = '#16181d'; g.beginPath(); g.moveTo(W / 2 - r * 0.32, H / 2 - r * 0.5); g.lineTo(W / 2 + r * 0.56, H / 2); g.lineTo(W / 2 - r * 0.32, H / 2 + r * 0.5); g.fill(); return; }
  if (tx && t >= 0 && t < d) subtitle(g, W, H, tx, ph === 'rec' ? Math.min(1, k * 1.08) : -1, sz);
  if (ph === 'show') pill(g, L('먼저 한번 보기', 'Watch it first'), W - m, m + sz * 0.6, sz * 0.62, 'rgba(255,255,255,.92)', '#16181d', 'right');
  if (own && by && t >= 0 && t < d) { const r = Math.max(46 * u, small ? 24 * small : 0); face(g, by, W - m - r * 1.1, m + r * 1.15, r, lv, now); pill(g, nm(by).slice(0, 10), W - m - r * 1.1, m + r * 2.65, r * 0.4, 'rgba(255,255,255,.92)', '#16181d', 'center'); }
  if (ph === 'rec') { const r = Math.max(46 * u, small ? 24 * small : 0); face(g, by, W - m - r * 1.1, m + r * 1.15, r, lv, now); if (now % 1000 < 650) { g.fillStyle = '#ff2d2d'; g.beginPath(); g.arc(m + sz * 0.5, m + sz * 0.6, sz * 0.32, 0, 7); g.fill(); } pill(g, by === A.me.uid ? L('지금 말하세요!', 'Speak now!') : L(`${nm(by)} 녹음 중 · 소리는 나중에`, `${nm(by)} is recording · you hear it later`), m + sz, m + sz * 0.6, sz * 0.62, by === A.me.uid ? '#c00' : 'rgba(255,255,255,.92)', by === A.me.uid ? '#fff' : '#16181d'); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, H - 7 * u, W, 7 * u); g.fillStyle = '#c00'; g.fillRect(0, H - 7 * u, W * k, 7 * u); }
}
function syncVid() {
  if (S.scene || !S.vu) return; const c = clips.get(`${S.id}:v`); if (!c || c.from !== S.vu) { return; }
  if (vid.dataset.u !== c.url) { vid.dataset.u = c.url; vid.src = c.url; vid.load(); }
  const { t, run } = nowT(), want = S.st + Math.max(0, t), go = run && t >= 0 && t < S.len, loud = S.ph === 'show' && !rp && (!A.mp || S.dj === A.me.uid) && !!audio(); if (vid.muted === loud) vid.muted = !loud;
  if (go) { if (vid.paused && !vid.ended) vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); }); if (Math.abs(vid.currentTime - want) > 0.35 && !vid.seeking) vid.currentTime = want; } else { if (!vid.paused) vid.pause(); if (Math.abs(vid.currentTime - want) > 0.08 && !vid.seeking && t < S.len) vid.currentTime = want; }
}
let beep = '';
function frame(now) {
  raf = 0; if (!S || S.ph === 'pick' || S.ph === 'off') return; raf = requestAnimationFrame(frame); if (now - last < 31) return; last = now;
  syncVid(); if (rp && (Date.now() - rp.t0) / 1000 > lenOf(S) + 0.5) endReplay();
  if (S.ph === 'ready' && !rp) { const n = Math.ceil((S.until - Date.now()) / 1000), b = `${S.i}:${n}`; if (n <= 3 && n > 0 && b !== beep) { beep = b; if (mounted && (!A.mp || S.cur === A.me.uid)) sound.tick(true, true); } }
  if (rp && rp.save) { render(rp.g, rp.c.width, rp.c.height, Math.min(rp.c.width, rp.c.height) / 420); if (mounted) { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(rp.c, 0, 0, cv.width, cv.height); } } else if (mounted && cv.width) render(cv.getContext('2d'), cv.width, cv.height, cv.width / Math.max(1, cv.clientWidth));
  const t = nowT(), d = lenOf(S), h = lineEl.firstChild; if (h) h.style.width = `${Math.max(0, Math.min(1, t.t / d)) * 100}%`;
}

// ── 다시 보기·저장 ──
let saved = null, saving = false;
async function replay(save) {
  if (!S || S.ph !== 'end' || rp) return; if (save && saved) { out(); return; }
  rp = { t0: Date.now() + 500, save }; let extra = null;
  if (save) try { const ar = S.scene ? 16 / 9 : S.ar; rp.c = document.createElement('canvas'); rp.c.width = ar >= 1 ? 1280 : Math.round((1280 * ar) / 2) * 2; rp.c.height = ar >= 1 ? Math.round(1280 / ar / 2) * 2 : 1280; rp.g = rp.c.getContext('2d'); render(rp.g, rp.c.width, rp.c.height, 0); rp.dest = extra = audioCtx().createMediaStreamDestination(); rp.rec = recorder(new MediaStream([...rp.c.captureStream(30).getVideoTracks(), ...extra.stream.getAudioTracks()]), 4000000); saving = true; } catch (e) { console.warn('dub: save', e); A.toast(L('이 브라우저에서는 저장할 수 없어요', "Can't save in this browser")); rp = null; saving = false; controls(); return; }
  startSound('rp', rp.t0, true, extra); controls();
}
async function endReplay() { const r = rp; rp = null; hush(); if (r && r.rec) { const b = await r.rec.stop(); saving = false; if (S && b.size) { saved = { blob: b, id: S.id }; if (!matchMedia('(pointer:coarse)').matches) out(); } } controls(); }
function out() { // 휴대폰은 공유 창(사진첩에 저장), PC 는 내려받기
  const f = new File([saved.blob], `ep-chill-dubbing.${/webm/.test(saved.blob.type) ? 'webm' : 'mp4'}`, { type: saved.blob.type }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
cv.addEventListener('click', () => { if (S && S.ph === 'end') replay(false); });

// ── 배치 ──
let ctlK = '', lineK = '';
function controls() {
  if (!S) return; const h = S.ph === 'show' ? `<button class="pt-btn gray" data-c="skip">${L('건너뛰고 바로 더빙', 'Skip and start dubbing')}</button>` : S.ph === 'end' ? `<button class="pt-btn gray" data-c="again"${rp ? ' disabled' : ''}>${L('다시 보기', 'Watch again')}</button><button class="pt-btn" data-c="save"${rp || saving ? ' disabled' : ''}>${saving ? L('저장하는 중', 'Saving') : saved ? L('다운로드', 'Download') : L('영상 저장', 'Save video')}</button>` : '';
  if (h !== ctlK) { ctlK = h; ctl.innerHTML = h; }
  const P = S.by.length ? partsOf(S) : [], k = S.id + S.by.join() + S.got.join() + S.i + S.ph; if (k === lineK) return; lineK = k;
  lineEl.innerHTML = '<i class="db-head"></i>' + P.map((p, i) => { const u = S.by[i], c = COL[S.order.indexOf(u) % COL.length] || '#999', on = S.got[i] || S.ph === 'reveal' || S.ph === 'end' || S.ph === 'mix'; return `<span class="${S.cur && S.i === i ? 'on' : ''}" style="flex:${p.d.toFixed(2)};--c:${c};${on ? `background:${c};color:#fff` : ''}">${esc(initial(nm(u)))}</span>`; }).join('');
}
function layout() {
  const pick = !S || S.ph === 'pick'; pickEl.hidden = !pick || !!trim; trimEl.hidden = !pick || !trim; playEl.hidden = pick || S.ph === 'off'; const box = node.closest('.db-panel'); if (box) box.style.display = S && S.ph === 'off' ? 'none' : ''; if (S && S.ph === 'off') { pickEl.hidden = trimEl.hidden = true; return; } if (pick) { paintPick(); drawThumbs(); return; }
  if (trim && !busy) { tv.pause(); trim = null; }
  const st = node.closest('.stage'), W = playEl.clientWidth; if (!st || !W) return; const ar = S.scene ? 16 / 9 : S.ar, room = Math.max(170, st.clientHeight - (cvBox.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 34 - (ctl.childElementCount ? 62 : 0) - (over ? 140 : 62)), w = Math.round(Math.min(W, room * ar)), h = Math.round(w / ar), d = Math.min(2, devicePixelRatio || 1);
  if (cvBox.dataset.k === `${w}:${h}:${d}`) return; cvBox.dataset.k = `${w}:${h}:${d}`; cvBox.style.width = `${w}px`; cvBox.style.height = `${h}px`; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
}
let was = '';
function reset() { hush(); if (cap) cap.stop(); capAt = -1; muteFor(null); rp = null; saving = false; saved = null; was = ''; ctlK = lineK = ''; voices.clear(); vid.pause(); vid.removeAttribute('src'); delete vid.dataset.u; }
export function mount(root, p) {
  if (!A) return; const s = p && p.game === 'dub' && p.s ? { ...p.s } : null, slot = root && root.querySelector('.db-slot'); if (slot && node.parentNode !== slot) slot.appendChild(node); mounted = !!slot;
  if (!s) { if (S) { reset(); S = null; dropHeads(); forget('-'); if (trim && !busy) closeTrim(); } return; }
  if (S && S.id !== s.id) { if (rp && rp.rec) rp.rec.stop(); reset(); forget(s.id); }
  S = s; names = p.names || {}; over = p.phase === 'over'; if (over && s.ph !== 'end') { s.ph = s.got.includes(1) ? 'end' : 'off'; s.cur = null; } // 도중에 그만하면 녹음된 데까지
  const me = A.me.uid;
  // 내 영상 보내기·받았다고 알리기
  if (s.ph === 'load') {
    const k = `${s.id}:v`; if (s.vu === me && !clips.has(k)) { if (mineVid && mineVid.id === s.id) { keep(k, mineVid.blob, me); sendClip(A.call, k, mineVid.blob); mineVid = null; } else if (was !== 'load') A.games.send({ a: 'novid' }); }
    const c = clips.get(k); if (c && c.from === s.vu && !s.ok.includes(me) && was !== 'load-ok') { A.games.send({ a: 'ready' }); was = 'load-ok'; }
  }
  if (cap && !cap.fin && s.cur !== me) cap.stop();
  // 녹음: 준비가 시작되면 마이크를 열어 두고, 녹음이 시작되면 그 시각부터 잘라 쓴다
  if (s.cur === me && s.ph === 'ready' && capAt !== s.i) { capAt = s.i; if (cap) cap.stop(); openCap(s.i); }
  if (s.cur === me && s.ph === 'rec' && !s.got[s.i] && cap && cap.i === s.i && !cap.fin) { cap.fin = true; const c = cap; finishCap(c, s, s.i).catch((e) => { console.warn('dub: rec', e); c.stop(); A.games.send({ a: 'fail', i: s.i }); }); }
  muteFor(!over && s.ph === 'rec' ? s.cur : null);
  // 목소리가 도착하면 미리 풀어 둔다
  if (s.by.length) for (let i = 0; i < s.by.length; i++) if (clips.has(vkey(i))) voiceOf(i, true);
  // 소리: 같이 보기(옹알이)·완성본. 한자리에 모인 방은 시작한 사람 폰에서만
  const want = s.ph === 'show' && s.scene ? 'show' : s.ph === 'reveal' ? `reveal${s.by.filter((_, i) => voices.has(vkey(i))).length}` : '', play = !A.mp || s.dj === me;
  if (!rp) { if (want && play) { if (!snd || snd.key !== want) { const d = lenOf(s) * 1000; startSound(want, s.until - d - (want === 'show' ? 700 : 900), want !== 'show'); } if (snd) snd.vol.gain.value = mounted ? 1 : 0; } else if (snd) hush(); }
  if (s.ph !== 'load') was = s.ph;
  if (mounted) { if (s.ph !== 'pick') controls(); layout(); }
  if (s.ph !== 'pick' && s.ph !== 'off' && !raf) raf = requestAnimationFrame(frame);
}
export const dubState = () => ({ S, cap, voices, snd, rp, saved }); // 테스트용
