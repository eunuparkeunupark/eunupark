// 방 통화: Firestore 로 신호를 주고받는 P2P(mesh) WebRTC. apps/group/js/call.js 를 옮겨 와 DataChannel 을 더했다.
// 참가 표시는 chill_rooms/{rid}/call/{uid}(10~20초마다 갱신, 35초 지나면 나간 것으로 본다), 신호는 call_signals
// (받는 사람만 읽고, 처리한 뒤 지운다). 협상은 "perfect negotiation" 패턴. STUN + TURN(store.ice() = api/turn.js, 없으면 STUN 만).
// 캠 화질은 사람 수·연결 상태에 따라 단계(CAM)로 낮추고, 연결 상태는 2초마다 getStats 로 재서 quality(uid) 0 나쁨·1 양호·2 좋음.
// DataChannel(양쪽이 미리 정한 id 0)로 게임 상태·끝말잇기 글자·사진을 주고받는다: send(uid, m)·broadcast(m)·onData(uid, m).
// 목소리: 잡음 줄이기 끄기·보통은 마이크 트랙을 그대로 보낸다(울림 제거·잡음 억제·자동 크기는 브라우저가). 예전처럼 AudioContext 로
// 다시 다듬으면(RNNoise·게이트·컴프레서) 음질이 떨어졌다. '강하게'만 RNNoise → 게이트 → 리미터.
// Opus 64kbps·FEC·DTX 끔 + RED(소리 패킷마다 앞 소리를 한 번 더 실음: 하나 사라져도 안 끊김), 받는 쪽 지터 버퍼 80~240ms.
// 캠은 목소리에 길을 양보한다: 상대가 보는 크기만큼만(WANT_RATE), 모두 합쳐 UP_MAX 까지만 올려 보낸다.
import { parsePeer } from '../wae/wae-peer.js';
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// 캠 보내기 단계: 연결한 사람이 많을수록(mesh 라 사람마다 따로 올려 보냄) 낮게, 그 사람과 연결이 나쁘면 더(p.down, adapt).
// 낮출 때는 해상도를 먼저 줄이고 프레임은 지킨다(12fps 까지 내리니 캠이 느려 보였다)
const CAM = [
  { maxBitrate: 1200000, scaleResolutionDownBy: 1, maxFramerate: 30 },
  { maxBitrate: 700000, scaleResolutionDownBy: 1.5, maxFramerate: 24 },
  { maxBitrate: 400000, scaleResolutionDownBy: 2, maxFramerate: 24 },
  { maxBitrate: 250000, scaleResolutionDownBy: 2.5, maxFramerate: 20 },
  { maxBitrate: 150000, scaleResolutionDownBy: 3, maxFramerate: 15 },
];
// Plus(내가 보내는 캠): px = 긴 변. 나빠지면 똑같이 단계를 내림. 중계(TURN)로 이어지면 요금 때문에 위의 CAM 을 그대로 쓴다
const CAM_HQ = [
  { maxBitrate: 3500000, px: 1920, maxFramerate: 30 },
  { maxBitrate: 2200000, px: 1600, maxFramerate: 30 },
  { maxBitrate: 1300000, px: 1280, maxFramerate: 30 },
  { maxBitrate: 800000, px: 960, maxFramerate: 30 },
  { maxBitrate: 450000, px: 640, maxFramerate: 24 },
  { maxBitrate: 250000, px: 480, maxFramerate: 20 },
  { maxBitrate: 150000, px: 320, maxFramerate: 15 },
];
// 상대가 보는 크기(긴 변 px)에 넉넉한 비트레이트. 작은 칸에 1080p 몫(3.5Mbps)을 보내면 느린 업로드가 막혀 목소리까지 늦거나 사라질 수 있다
const WANT_RATE = { 180: 200000, 270: 350000, 360: 600000, 480: 900000, 720: 1800000 };
const UP_MAX = 5000000, UP_MAX_M = 2500000; // 캠 업로드 합계(PC·휴대폰), 사람 수로 나눔
const camTier = (n) => (n <= 1 ? 0 : n <= 3 ? 1 : n <= 5 ? 2 : 3);
export const FRESH_MS = 35000;
// 직접 연결(DataChannel)로 받은 소식이 이만큼 안이면 서버 참가 표시가 늦어도 방에 있는 것으로 본다
const P2P_FRESH = 45000;
// 끊긴(failed) 연결은 ICE 재시작을 기다렸다가 이만큼 지나도 안 살아나면 새 연결로 다시 잇는다(거는 쪽 = uid 작은 쪽)
const REBUILD_MS = 10000;
// 한 번도 못 이어진 연결(신호가 사라졌거나 후보가 안 맞음)은 이만큼 뒤 새 연결로. 계속 안 되면 두 배씩 늦춤(최대 1분)
const STUCK_MS = 15000, RETRY_MAX = 60000;
// 'disconnected'(와이파이↔데이터 전환·잠깐 끊김)는 'failed'(15~30초)까지 기다리지 않고 이만큼 뒤 길을 다시 찾는다
const DISC_MS = 2500;
// 첫 후보들을 SDP 에 함께 실으려고 기다리는 시간: Firestore 쓰기가 줄고 한 번에 이어진다
const GATHER_MS = 200;
// 중계(TURN) 연결의 캠 최고 단계: 400kbps(영상 하나에 시간당 약 0.18GB, Cloudflare 는 달마다 1,000GB 무료)
const RELAY_TIER = 2;
const PRESENCE_MS = 10000, PRESENCE_CALM = 20000;
const sid = () => Math.random().toString(36).slice(2, 10);

// 살아 있는 참가자: 그 사람 ts 가 바뀐 순간을 내 시계로 잰다(기기 시계가 서로 달라도 된다). apps/world/js/net.js 의 liveTracker
export function liveTracker() {
  const seen = new Map(); // id → { ts, at }
  return (list, now = Date.now()) => {
    for (const r of list) {
      const s = seen.get(r.id);
      if (!s) seen.set(r.id, { ts: r.ts, at: now - Math.min(FRESH_MS, Math.max(0, now - (r.ts || 0))) });
      else if (s.ts !== r.ts) { s.ts = r.ts; s.at = now; }
    }
    for (const id of [...seen.keys()]) if (!list.find((r) => r.id === id)) seen.delete(id);
    return (r) => { const s = seen.get(r.id); return !!s && now - s.at < FRESH_MS; };
  };
}

// Opus: 패킷 손실 복구 FEC 켬, 묵음 끊기(DTX) 끔, 모노, 48kHz. 보내는 SDP 와 받은 SDP 둘 다 고친다(world 의 tuneOpus)
export function tuneOpus(sdp) {
  if (typeof sdp !== 'string') return sdp;
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i); if (!m) return sdp;
  const pt = m[1], want = { minptime: '10', useinbandfec: '1', usedtx: '0', stereo: '0', 'sprop-stereo': '0', maxaveragebitrate: '128000', maxplaybackrate: '48000', 'sprop-maxcapturerate': '48000', cbr: '0' };
  const re = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
  const line = (o) => `a=fmtp:${pt} ` + Object.entries(o).map(([k, v]) => `${k}=${v}`).join(';');
  if (re.test(sdp)) return sdp.replace(re, (_, q) => { const o = {}; for (const kv of q.split(';')) { const [k, v] = kv.trim().split('='); if (k) o[k] = v; } return line(Object.assign(o, want)); });
  return sdp.replace(m[0], `${m[0]}\r\n${line(want)}`);
}
// 영상은 H.264 를 먼저: 휴대폰(특히 아이폰)·맥·윈도우는 H.264 를 하드웨어 칩으로 압축·풀어서 CPU·발열이 훨씬 적다
// (VP8 은 휴대폰에서 대개 소프트웨어라 버벅임). 못 쓰는 브라우저는 뒤의 VP8 등으로 그대로 이어짐
function preferH264(tr) {
  try {
    if (!tr || !tr.setCodecPreferences || !RTCRtpReceiver.getCapabilities) return;
    const cs = RTCRtpReceiver.getCapabilities('video').codecs;
    const h = cs.filter((c) => /h264/i.test(c.mimeType) && /packetization-mode=1/.test(c.sdpFmtpLine || ''));
    if (!h.length) return;
    const rank = (c) => (/42e01f/i.test(c.sdpFmtpLine) ? 0 : /42001f/i.test(c.sdpFmtpLine) ? 1 : 2);
    h.sort((a, b) => rank(a) - rank(b));
    tr.setCodecPreferences([...h, ...cs.filter((c) => !h.includes(c))]);
  } catch (e) { console.warn('chill: codec', e); }
}
// 소리는 RED 를 먼저(크롬·엣지·안드로이드). 못 쓰는 브라우저와는 저절로 Opus 로 이어짐
function preferRed(tr) {
  try {
    if (!tr || !tr.setCodecPreferences || !RTCRtpReceiver.getCapabilities) return;
    const cs = RTCRtpReceiver.getCapabilities('audio').codecs, red = cs.filter((c) => /\/red$/i.test(c.mimeType));
    if (red.length) tr.setCodecPreferences([...red, ...cs.filter((c) => !red.includes(c))]);
  } catch (e) { console.warn('chill: red', e); }
}
// 받는 쪽이 원하는 영상 크기(긴 변 px) 단계: 0 = 안 보임(보내지 않음)
const WANT = [0, 180, 270, 360, 480, 720];
const wantOf = (px) => (px <= 0 ? 0 : WANT.find((w) => w >= px) || 9999);
// 화면 밖에서 남의 영상을 쓰는 video(얼굴 바꾸기 등): 이것도 '보는 중'으로 셈
export const offscreen = new Set();
export const pinned = new Set(); // 작은 창(PiP, js/float.js)에 뜬 영상: 앱이 뒤로 가도 계속 받는다
const tuneDesc = (d) => (d && d.sdp ? { type: d.type, sdp: tuneOpus(d.sdp) } : d);
// 잡음 줄이기 단계 S.nr: 0 끄기 · 1 보통(브라우저 잡음 억제) · 2 강하게(RNNoise + 게이트 -26dB)
const GATE = { floorDb: -26, openDb: 6, closeDb: 3.5, holdS: 0.35, loud: -32 };
const simdOK = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };

export function createCall({ store, rid, onChange, onSpeaking, onData, onError, nr: nr0 = 1 }) {
  const me = store.me;
  const S = { joined: false, mic: true, noMic: false, cam: false, at: 0, master: 1, nr: nr0, hq: false, face: 'user', micErr: '', camErr: '' }; // face: 앞 'user'·뒤 'environment' 카메라, *Err: 못 연 까닭(getUserMedia 오류 이름)
  const peers = new Map(); // uid → peer
  let blocked = new Set(); // 방장이 내보낸 사람: 목록에서 빼고 연결을 끊음
  const vols = new Map(); // uid → 0..1
  let sess = null, local = null, out = null, dest = null, scrSrc = null, mixSrc = null, mixing = false, video = null, screen = null, hb = null, unsigs = null, members = [];
  let ICE = STUN, iceAt = 0;
  const tries = new Map(); // uid → 이어지지 못하고 다시 만든 횟수
  let actx = null, meter = null;
  const speaking = new Set(), levels = new Map();
  const changed = () => onChange && onChange();
  const live = liveTracker();

  // AudioContext 는 사용자 동작 안에서 만든다(Safari·iOS). PC 는 48kHz: 마이크·Opus 와 같은 빠르기라 다시 샘플링하지 않음.
  // 휴대폰은 기기 기본 빠르기: 에어팟 같은 블루투스 이어폰은 통화 모드(HFP)에서 16·24kHz 라, 48kHz 를 강제하면
  // iOS·안드로이드에서 마이크가 무음이 되거나 소리가 이어폰으로 안 갔다(그때는 RNNoise 없이 게이트만).
  const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  function ctx() {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; try { actx = new AC(MOBILE ? { latencyHint: 'balanced' } : { sampleRate: 48000, latencyHint: 'balanced' }); } catch { actx = new AC(); } }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }

  // ── 보내는 목소리 처리('강하게'만) ──
  let rnP = null, wkLoaded = null, vc = null;
  function prepRn(c) {
    if (!c || c.sampleRate !== 48000 || !c.audioWorklet || typeof WebAssembly === 'undefined') return Promise.resolve(null);
    return (rnP ||= Promise.all([
      fetch(new URL(`../vendor/rnnoise/${simdOK() ? 'rnnoise_simd' : 'rnnoise'}.wasm`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)),
      c.audioWorklet.addModule(new URL('../vendor/rnnoise/workletProcessor.js', import.meta.url).href),
    ]).then(([b]) => b).catch((e) => { console.warn('rnnoise', e); return null; }));
  }
  async function voiceChain(c, src, rnBin) {
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
    let rn = null;
    if (rnBin) { try { rn = new AudioWorkletNode(c, '@sapphi-red/web-noise-suppressor/rnnoise', { processorOptions: { maxChannels: 1, wasmBinary: rnBin.slice(0) }, channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }); } catch (e) { console.warn('rnnoise node', e); rn = null; } }
    // 리미터만: 크기는 브라우저 자동 크기(AGC)가 맞춘다. 컴프레서를 겹치면 웹 컴프레서의 숨은 증폭까지 더해 소리가 눌리고 거칠어짐
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    let gate = null;
    if (c.audioWorklet) {
      try { wkLoaded ||= c.audioWorklet.addModule(new URL('./voice-worklet.js', import.meta.url).href); await wkLoaded;
        gate = new AudioWorkletNode(c, 'voice-gate', { processorOptions: GATE, channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
      } catch (e) { console.warn('voice gate', e); wkLoaded = null; gate = null; }
    }
    src.connect(hp); let t = hp; if (rn) { hp.connect(rn); t = rn; } if (gate) { t.connect(gate); t = gate; }
    t.connect(lim);
    vc = { src, hp, rn, gate, lim };
    return lim;
  }
  async function openMic() {
    const c = ctx();
    const rnBin = S.nr > 1 ? await prepRn(c) : null;
    // RNNoise 가 켜지면 브라우저 잡음 억제는 끈다(둘을 겹치면 목소리가 물먹은 듯 뭉개짐)
    const a = { echoCancellation: true, noiseSuppression: S.nr > 0 && !rnBin, autoGainControl: true };
    if (!MOBILE) Object.assign(a, { channelCount: 1, sampleRate: 48000 });
    local = await navigator.mediaDevices.getUserMedia({ audio: a });
    out = local; dest = null;
    if (S.nr > 1) try {
      const tail = await voiceChain(c, c.createMediaStreamSource(local), rnBin);
      dest = c.createMediaStreamDestination(); tail.connect(dest); out = dest.stream;
    } catch (e) { console.warn('voice chain', e); out = local; dest = null; }
    const voice = out;
    mixScreen(); enableMic();
    analyse(me.uid, voice);
  }
  // 마이크 켬/끔. 화면 소리를 섞는 동안은 내보내는 트랙은 켜 두고 마이크만 끈다
  function enableMic() {
    for (const t of local ? local.getAudioTracks() : []) t.enabled = S.mic;
    if (out && out !== local) for (const t of out.getAudioTracks()) t.enabled = S.mic || !!scrSrc;
  }
  // 화면 공유의 탭 소리(Plus)를 내 목소리 트랙에 섞는다: 새 연결 협상이 없어 옛 버전 탭과도 그대로 통한다
  function mixScreen() {
    if (scrSrc) { try { scrSrc.disconnect(); } catch {} scrSrc = null; }
    const at = screen && screen.getAudioTracks()[0];
    if (!at || at.readyState === 'ended') { // 섞기가 끝나면 다시 마이크 트랙 그대로
      if (mixing) { mixing = false; if (mixSrc) { try { mixSrc.disconnect(); } catch {} mixSrc = null; } out.getTracks().forEach((t) => t.stop()); dest = null; out = local; for (const p of peers.values()) sendVoice(p); }
      return;
    }
    try {
      const c = ctx();
      if (!dest) { dest = c.createMediaStreamDestination(); if (local) { mixSrc = c.createMediaStreamSource(local); mixSrc.connect(dest); } out = dest.stream; mixing = true; } // 마이크를 그대로 보내던 때
      scrSrc = c.createMediaStreamSource(new MediaStream([at])); scrSrc.connect(dest);
    } catch (e) { console.warn('chill: screen sound', e); }
  }
  function closeMic() {
    if (scrSrc) { try { scrSrc.disconnect(); } catch {} scrSrc = null; }
    if (mixSrc) { try { mixSrc.disconnect(); } catch {} mixSrc = null; } mixing = false;
    if (vc) { for (const k of ['src', 'hp', 'rn', 'gate', 'lim']) try { vc[k] && vc[k].disconnect(); } catch {} try { vc.rn && vc.rn.port.postMessage('destroy'); } catch {} vc = null; }
    if (local) local.getTracks().forEach((t) => t.stop());
    if (out && out !== local) out.getTracks().forEach((t) => t.stop());
    local = null; out = null; dest = null; unanalyse(me.uid);
  }

  // ── 말하는 사람 표시 (RMS) ──
  function analyse(key, stream) {
    if (!stream || !stream.getAudioTracks().length) return;
    try {
      const c = ctx();
      const src = c.createMediaStreamSource(stream);
      const an = c.createAnalyser(); an.fftSize = 512;
      src.connect(an);
      levels.set(key, { an, buf: new Uint8Array(an.fftSize), hold: 0, src });
    } catch {}
    if (!meter) meter = setInterval(tick, 90);
  }
  function tick() {
    let diff = false;
    const now = performance.now();
    for (const [k, L] of levels) {
      L.an.getByteTimeDomainData(L.buf);
      let s = 0; for (const v of L.buf) { const x = (v - 128) / 128; s += x * x; }
      const rms = Math.sqrt(s / L.buf.length);
      const muted = k === me.uid ? !S.mic : (peers.get(k)?.state?.mic === false);
      if (rms > 0.035 && !muted) L.hold = now + 350;
      const on = L.hold > now;
      if (on !== speaking.has(k)) { on ? speaking.add(k) : speaking.delete(k); diff = true; }
    }
    if (diff && onSpeaking) onSpeaking(new Set(speaking));
  }
  function unanalyse(key) { const L = levels.get(key); if (L) { try { L.src.disconnect(); } catch {} levels.delete(key); speaking.delete(key); } }

  // ── 신호 ──
  // 못 보낸 신호는 다시(0.5·1·2·4초): 하나만 사라져도 그 사람과 영영 안 이어졌다
  async function signal(p, data) {
    const m = { ...data, ...(data.desc ? { desc: tuneDesc(data.desc) } : {}), sess, to: p.sess, g: p.gen };
    for (let k = 0; ; k++) {
      try { await store.sendSignal(rid, p.uid, m); return; }
      catch (e) { console.warn('signal', e); if (k >= 4) return; }
      await wait(500 * 2 ** k);
      if (!S.joined || peers.get(p.uid) !== p) return;
    }
  }
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // SDP 보내기: 후보를 잠깐 모아 함께 싣고(p.hold), 그 뒤에 나온 후보만 따로 보낸다
  async function sendDesc(p, type) {
    const pc = p.pc;
    for (const end = Date.now() + GATHER_MS; pc.iceGatheringState !== 'complete' && Date.now() < end;) await wait(20);
    const held = p.hold || []; p.hold = null;
    // 기다리는 사이 상대 제안에 밀려 되돌려졌으면(rollback) 보내지 않는다
    const d = type === 'offer' ? pc.pendingLocalDescription : pc.currentLocalDescription;
    if (peers.get(p.uid) !== p || !d || d.type !== type) return;
    signal(p, { type: 'sdp', desc: { type: d.type, sdp: d.sdp } });
    const core = (c) => c.replace(/^(a=)?candidate:/, '').split(' ').slice(0, 6).join(' '), has = new Set(d.sdp.split('\r\n').filter((l) => l.startsWith('a=candidate:')).map(core));
    for (const c of held) if (c.candidate && !has.has(core(c.candidate))) signal(p, { type: 'ice', candidate: c });
  }

  // 거는 쪽(uid 가 작은 쪽)이 소리·영상 자리와 DataChannel 을 만들고, 받는 쪽은 offer 를 받은 뒤 그 자리를 그대로 쓴다(adopt).
  function makePeer(uid, remoteSess, gen) {
    const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' }); // 소리·캠·화면이 길 하나를 같이 씀(후보 수가 줄어 빨리 이어짐)
    const p = { uid, sess: remoteSess, pc, polite: me.uid < uid, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), audio: null, video: null, el: null, audioSender: null, videoSender: null, screenSender: null, screen: null, state: {}, dc: null, adopted: false, q: null, qs: null, tier: -1, relay: false, vip: false, gen: gen || (me.uid < uid ? Date.now() : 0), seen: Date.now(), failAt: 0, born: Date.now(), up: false, discT: 0, iceTry: 0, iceWait: [], hold: null, down: 0, badN: 0, goodN: 0, need: 5, upAt: 0, rx: null, jb: 80, rtt0: 9 };
    if (me.uid < uid) {
      const au = pc.addTransceiver('audio', { direction: 'sendrecv' }); preferRed(au); p.audioSender = au.sender;
      const vt = pc.addTransceiver('video', { direction: 'sendrecv' }); preferH264(vt); p.videoSender = vt.sender;
      const st = pc.addTransceiver('video', { direction: 'sendrecv' }); preferH264(st); p.screenSender = st.sender; // 화면 공유 자리
      attach(p); openDc(p); p.adopted = true;
    }
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; p.hold = []; await pc.setLocalDescription(); }
      catch (e) { p.hold = null; console.warn('offer', e); return; } finally { p.makingOffer = false; }
      sendDesc(p, 'offer').catch((e) => console.warn('offer', e));
    };
    pc.onicecandidate = ({ candidate }) => { if (!candidate) return; if (p.hold) p.hold.push(candidate.toJSON()); else signal(p, { type: 'ice', candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track, receiver, transceiver }) => {
      if (track.kind === 'audio') {
        // 받는 쪽 지터 버퍼를 조금 넉넉히(80ms): 네트워크가 잠깐 출렁여도 소리가 뚝뚝 끊기거나 깨지지 않게
        p.rx = receiver; jitterBuf(p, 80);
        p.audio = new MediaStream([track]);
        if (!p.el) { p.el = new Audio(); p.el.autoplay = true; }
        p.el.srcObject = p.audio; applyVolume(p); p.el.play().catch(() => {});
        unanalyse(uid); analyse(uid, p.audio);
      } else if (videoSlot(p, transceiver) === 1) {
        p.screen = new MediaStream([track]);
        track.onunmute = changed; track.onmute = changed; track.onended = changed;
      } else {
        p.video = new MediaStream([track]);
        track.onunmute = changed; track.onmute = changed; track.onended = changed;
      }
      changed();
    };
    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      clearTimeout(p.discT);
      if (cs === 'connected') { p.seen = Date.now(); p.failAt = 0; p.up = true; tries.delete(uid); }
      // 거는 쪽이 먼저, 받는 쪽은 그래도 안 살아나면(두 쪽이 한꺼번에 제안해 엇갈리지 않게)
      if (cs === 'disconnected') p.discT = setTimeout(() => { if (pc.connectionState === 'disconnected') reIce(p); }, me.uid < uid ? DISC_MS : DISC_MS * 2.5);
      if (cs === 'failed') { if (!p.failAt) p.failAt = Date.now(); reIce(p, true); }
      changed();
    };
    peers.set(uid, p);
    return p;
  }
  // 길을 다시 찾기(ICE 재시작). 짧은 사이에 여러 번 하지 않음
  function reIce(p, force) {
    if (peers.get(p.uid) !== p || !p.pc.remoteDescription || (!force && Date.now() - p.iceTry < 6000)) return;
    p.iceTry = Date.now(); try { p.pc.restartIce(); } catch {}
  }
  function jitterBuf(p, ms) {
    p.jb = ms;
    try { if ('jitterBufferTarget' in p.rx) p.rx.jitterBufferTarget = ms; else if ('playoutDelayHint' in p.rx) p.rx.playoutDelayHint = ms / 1000; } catch {}
  }
  // 영상 자리 순서: 0 = 캠, 1 = 화면 공유
  function videoSlot(p, tr) { return p.pc.getTransceivers().filter((t) => (t.receiver.track && t.receiver.track.kind) === 'video').indexOf(tr); }
  function sendVoice(p) { if (p.audioSender) { p.audioSender.replaceTrack((out && out.getAudioTracks()[0]) || null).catch(() => {}); p.vr = 0; voiceTick(p); } }
  function attach(p) {
    const vt = video && video.getVideoTracks()[0], st = screen && screen.getVideoTracks()[0];
    sendVoice(p);
    if (p.videoSender) { p.videoSender.replaceTrack(vt || null).catch(() => {}); p.tier = -1; camRate(p); }
    if (p.screenSender) { p.screenSender.replaceTrack(st || null).catch(() => {}); if (st) screenRate(p.screenSender); }
  }
  // RED 때문에 실제로는 이 두 배가 나간다. 사람이 많으면(mesh) 64kbps 까지만
  const voiceRate = (p) => (p.down >= 3 ? 32000 : p.down === 2 ? 48000 : S.hq && peers.size <= 3 ? 96000 : 64000);
  function voiceTick(p) { if (p.audioSender && p.vr !== voiceRate(p)) { p.vr = voiceRate(p); bitrate(p.audioSender, p.vr); } }
  // 화면 공유: 글자가 뭉개지지 않게 해상도 유지·넉넉한 비트레이트
  function screenRate(sender) {
    try {
      const prm = sender.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      prm.encodings[0].maxBitrate = S.hq ? 6000000 : 2500000; prm.degradationPreference = 'maintain-resolution';
      sender.setParameters(prm).catch(() => {});
    } catch {}
  }
  // 캠 화질 단계를 바꿈(같은 단계면 그대로)
  function camRate(p) {
    if (!p.videoSender || !video) return;
    // 휴대폰은 한 단계 낮게: 사람마다 따로 인코딩하는 mesh 라 휴대폰 CPU·발열로 화면·소리가 버벅였다
    // TURN 중계로 이어진 연결은 중계 요금이 드니 RELAY_TIER 보다 높게는 안 보냄
    // p.vip = 받는 사람이 Plus: 한 단계 또렷하게 보냄
    const L = S.hq && !p.relay ? CAM_HQ : CAM;
    const t = Math.min(L.length - 1, Math.max(p.relay ? RELAY_TIER : 0, camTier(peers.size) + (MOBILE ? 1 : 0) - (p.vip ? 1 : 0)) + p.down);
    const ss = video.getVideoTracks()[0]?.getSettings?.() || {}, big = Math.max(ss.width || 0, ss.height || 0);
    // 받는 쪽이 작은 칸으로만 보면 그만큼 작게, 안 보고 있으면(칸이 숨었거나 앱이 뒤에 있음) 아예 안 보냄: 내 압축·상대 풀기 둘 다 줄어듦
    const enc = { maxBitrate: L[t].maxBitrate, maxFramerate: L[t].maxFramerate, scaleResolutionDownBy: L === CAM_HQ ? Math.max(1, (big || 960) / L[t].px) : CAM[t].scaleResolutionDownBy * Math.max(1, big / 960), active: p.want !== 0 };
    if (p.want > 0 && big) enc.scaleResolutionDownBy = Math.min(8, Math.max(enc.scaleResolutionDownBy, big / p.want));
    enc.maxBitrate = Math.round(Math.min(enc.maxBitrate, WANT_RATE[p.want] || Infinity, (MOBILE ? UP_MAX_M : UP_MAX) / Math.max(1, peers.size)));
    const key = `${enc.maxBitrate}:${L === CAM_HQ ? 'h' : ''}${t}:${enc.active}:${enc.scaleResolutionDownBy.toFixed(2)}`;
    if (key === p.tier) return;
    try {
      const prm = p.videoSender.getParameters(); if (!prm.encodings || !prm.encodings.length) return; // 협상 전: 다음 기회에
      Object.assign(prm.encodings[0], enc); prm.degradationPreference = 'maintain-framerate';
      p.tier = key; p.videoSender.setParameters(prm).catch(() => { p.tier = -1; });
    } catch {}
  }
  // 연결 상태에 맞춰 캠 단계 조절(2초마다): 연속 2번 나쁘면 한 단계 내리고, 한참(p.need 번) 좋으면 한 단계 올린다.
  // 올리자마자 다시 나빠지면 다음엔 두 배 더 기다림(화질이 계속 오르내리며 끊기지 않게)
  function adapt(p, bad) {
    if (bad) { p.badN++; p.goodN = 0; } else { p.goodN++; p.badN = 0; }
    const now = Date.now(), was = p.down;
    if (p.badN >= 2 && p.down < (S.hq ? 5 : 3)) { if (p.upAt && now - p.upAt < 20000) p.need = Math.min(40, p.need * 2); p.down++; p.badN = 0; }
    else if (p.goodN >= p.need && p.down > 0) { p.down--; p.goodN = 0; p.upAt = now; }
    if (p.goodN > 60) p.need = 5;
    if (p.down !== was) voiceTick(p); // 아주 나쁘면 소리도 가볍게
  }
  // 보내는 음질: 64kbps(브라우저 기본 약 32kbps 보다 또렷하게), 소리 패킷은 네트워크에서 먼저(priority high)
  function bitrate(sender, bps = 64000) {
    try {
      const prm = sender.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      prm.encodings[0].maxBitrate = bps; prm.encodings[0].priority = 'high'; prm.encodings[0].networkPriority = 'high';
      sender.setParameters(prm).catch(() => {});
    } catch {}
  }
  function openDc(p) {
    p.dc = p.pc.createDataChannel('d', { negotiated: true, id: 0 });
    p.dc.onopen = () => { p.seen = Date.now(); if (MOBILE && document.hidden) send(p.uid, { t: 'aw', v: 1 }); changed(); onData && onData(p.uid, { t: 'open' }); };
    p.dc.binaryType = 'arraybuffer';
    p.dc.onmessage = (e) => {
      p.seen = Date.now();
      if (typeof e.data !== 'string') { onData && onData(p.uid, { t: 'bin', b: e.data }); return; }
      let m; try { m = parsePeer(e.data); } catch { return; }
      if (m && m.t === 'hb') return; // 살아 있음 표시만
      if (m && m.t === 'vw') { p.want = m.w | 0; p.vip = !!m.q; camRate(p); return; } // 상대가 원하는 내 영상 크기
      if (m && m.t === 'aw') { p.away = m.v === 1; changed(); return; } // 다른 앱을 보는 중: 캠이 멈춰 있다
      onData && onData(p.uid, m);
    };
  }
  function adopt(p) {
    if (p.adopted) return; p.adopted = true;
    for (const t of p.pc.getTransceivers()) {
      const k = t.receiver.track && t.receiver.track.kind;
      if (k === 'audio' && !p.audioSender) { t.direction = 'sendrecv'; preferRed(t); p.audioSender = t.sender; }
      if (k === 'video' && !p.videoSender) { t.direction = 'sendrecv'; preferH264(t); p.videoSender = t.sender; }
      else if (k === 'video' && !p.screenSender) { t.direction = 'sendrecv'; preferH264(t); p.screenSender = t.sender; }
    }
    attach(p); openDc(p);
  }
  function closePeer(uid) {
    const p = peers.get(uid); if (!p) return;
    clearTimeout(p.discT);
    try { p.dc && p.dc.close(); } catch {}
    try { p.pc.close(); } catch {}
    if (p.el) { p.el.srcObject = null; }
    unanalyse(uid); peers.delete(uid); changed();
  }
  async function onSignal(sig) {
    store.dropSignal(rid, sig.id);
    if (!S.joined) return;
    let d; try { d = JSON.parse(sig.data); } catch { return; }
    if (d.to !== sess) return; // 지난 통화의 신호
    if (blocked.has(sig.from)) return;
    let p = peers.get(sig.from);
    // 다시 이은 연결(gen 이 더 새것)이면 옛 연결을 버리고 새로 받는다. 더 옛것의 늦은 신호는 버림
    if (p && p.sess === d.sess && d.g && p.gen && d.g < p.gen) return;
    if (!p || p.sess !== d.sess || (d.g && d.g !== p.gen && sig.from < me.uid)) { if (p) closePeer(sig.from); p = makePeer(sig.from, d.sess, me.uid < sig.from ? 0 : d.g); }
    p.chain = p.chain.then(() => handle(p, d)).catch((e) => console.warn('signal handle', e));
  }
  async function handle(p, d) {
    const pc = p.pc;
    if (d.type === 'sdp') {
      const desc = d.desc;
      const collision = desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(tuneDesc(desc));
      for (const c of p.iceWait.splice(0)) try { await pc.addIceCandidate(c); } catch (e) { console.warn('ice', e); }
      if (desc.type === 'offer') { adopt(p); p.hold = []; await pc.setLocalDescription(); await sendDesc(p, 'answer'); }
    } else if (d.type === 'ice') {
      if (!pc.remoteDescription) { p.iceWait.push(d.candidate); return; } // SDP 보다 먼저 온 후보: 버리지 않고 기다렸다가 넣는다
      try { await pc.addIceCandidate(d.candidate); } catch (e) { if (!p.ignoreOffer) console.warn('ice', e); }
    }
  }

  // ── 참가자 목록이 바뀔 때 ──
  let raw = [];
  const recheck = setInterval(() => setMembers(raw), 10000); // 갱신이 끊긴 참가자를 내보낸다
  function setMembers(rows) {
    raw = rows;
    const alive = live(rows), now = Date.now();
    // 서버 참가 표시가 늦어도(네트워크가 나쁠 때) 직접 연결이 살아 있으면 내보내지 않는다
    const p2p = (r) => { const p = peers.get(r.id); return !!p && r.sess === p.sess && now - p.seen < P2P_FRESH; };
    members = rows.filter((r) => !blocked.has(r.id) && (alive(r) || p2p(r)));
    if (S.joined) {
      const others = members.filter((r) => r.id !== me.uid && r.sess);
      for (const r of others) {
        const p = peers.get(r.id);
        if (p && p.sess !== r.sess) closePeer(r.id);
        // 연결은 uid 가 작은 쪽이 먼저 건다(동시에 걸어 엇갈리지 않게). 상대 신호가 오면 그쪽에서도 만들어진다.
        if (!peers.get(r.id) && me.uid < r.id) makePeer(r.id, r.sess);
        if (peers.get(r.id)) peers.get(r.id).state = r;
      }
      for (const uid of [...peers.keys()]) if (!others.find((r) => r.id === uid)) closePeer(uid);
      for (const p of peers.values()) camRate(p);
    }
    changed();
  }

  // ── 연결 상태: 2초마다. 왕복 시간·소리 패킷 손실(양쪽에서 잰 것 중 큰 쪽)·지터 → 0 나쁨·1 양호·2 좋음 ──
  async function measure(p) {
    if (p.pc.connectionState !== 'connected') { p.q = ['failed', 'disconnected'].includes(p.pc.connectionState) ? 0 : null; return; }
    let st; try { st = await p.pc.getStats(); } catch { return; }
    let rtt = null, lost = 0, recv = 0, jit = 0, rloss = 0, vloss = 0, cpu = false, pairId = null, pair = null;
    st.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pairId = r.selectedCandidatePairId; });
    st.forEach((r) => {
      if (r.type === 'candidate-pair' && (pairId ? r.id === pairId : r.nominated && r.state === 'succeeded')) { pair = r; if (r.currentRoundTripTime != null) rtt = r.currentRoundTripTime; }
      else if (r.type === 'inbound-rtp' && r.kind === 'audio') { lost = r.packetsLost || 0; recv = r.packetsReceived || 0; jit = r.jitter || 0; }
      else if (r.type === 'remote-inbound-rtp' && r.kind === 'audio' && r.fractionLost != null) rloss = r.fractionLost;
      else if (r.type === 'remote-inbound-rtp' && r.kind === 'video' && r.fractionLost != null) vloss = Math.max(vloss, r.fractionLost);
      else if (r.type === 'outbound-rtp' && r.kind === 'video' && r.qualityLimitationReason === 'cpu') cpu = true;
    });
    // 내 쪽이든 상대 쪽이든 relay 후보면 TURN 중계로 이어진 것
    if (pair) { const lc = st.get(pair.localCandidateId), rc = st.get(pair.remoteCandidateId); p.relay = (lc && lc.candidateType === 'relay') || (rc && rc.candidateType === 'relay') || false; }
    const o = p.qs || { lost, recv, loss: 0, rtt: rtt || 0, jit };
    const dl = lost - o.lost, dr = recv - o.recv;
    const loss = Math.max(dl + dr > 0 ? Math.max(0, dl) / (dl + dr) : 0, rloss);
    // 출렁임을 줄이려고 지난 값과 섞음
    const n = { lost, recv, loss: o.loss * 0.5 + loss * 0.5, rtt: rtt == null ? o.rtt : o.rtt * 0.5 + rtt * 0.5, jit: o.jit * 0.5 + jit * 0.5 };
    p.qs = n;
    p.q = n.rtt > 0.4 || n.loss > 0.08 || n.jit > 0.08 ? 0 : n.rtt > 0.2 || n.loss > 0.02 || n.jit > 0.03 ? 1 : 2;
    // 캠은 내가 보내는 쪽 상태로: 상대가 못 받는 소리·영상, 평소보다 늘어난 왕복 시간(길이 막힘. 원래 먼 사람은 아님), 내 기기 CPU
    if (rtt) p.rtt0 = Math.min(p.rtt0, rtt);
    adapt(p, cpu || rloss > 0.04 || vloss > 0.1 || (n.rtt > 0.4 && n.rtt > p.rtt0 * 2) || n.rtt > p.rtt0 + 0.2);
    // 받는 소리: 출렁임이 크면 지터 버퍼를 늘려(최대 240ms) 끊김을 막고, 잦아들면 다시 줄임
    const jb = Math.round(Math.min(240, Math.max(80, n.jit * 3000)) / 40) * 40;
    if (p.rx && (jb > p.jb || jb < p.jb - 40)) jitterBuf(p, jb);
  }
  const qTimer = setInterval(async () => {
    if (!S.joined) return;
    const before = [...peers.values()].map((p) => p.q).join();
    await Promise.all([...peers.values()].map(measure));
    const now = Date.now();
    for (const p of [...peers.values()]) {
      // 직접 연결로 살아 있음을 알림(4초마다): 서버가 늦어도 상대가 나를 내보내지 않게
      if (p.dc && p.dc.readyState === 'open' && now - (p.hbAt || 0) > 4000) { p.hbAt = now; send(p.uid, '{"t":"hb"}'); }
      // 끊긴 채 안 살아나면 내가 거는 쪽일 때 새 연결로 다시 잇는다(상대도 새 gen 을 보고 새로 받음)
      const k = 2 ** (tries.get(p.uid) || 0), dead = p.failAt ? now - p.failAt > Math.min(RETRY_MAX, REBUILD_MS * k) : !p.up && now - p.born > Math.min(RETRY_MAX, STUCK_MS * k);
      if (dead && me.uid < p.uid && peers.get(p.uid) === p) {
        tries.set(p.uid, Math.min(4, (tries.get(p.uid) || 0) + 1));
        const sessOf = p.sess, st = p.state; closePeer(p.uid);
        const np = makePeer(p.uid, sessOf); np.state = st;
      }
    }
    for (const p of peers.values()) { camRate(p); voiceTick(p); }
    if ([...peers.values()].map((p) => p.q).join() !== before) changed();
  }, 2000);
  // 내가 보는 영상 크기를 1초마다 재서 바뀌면 그 사람에게 알림(10초마다 한 번은 다시: 새로 이어진 연결)
  function viewTick() {
    if (!S.joined) return;
    const now = Date.now(), vids = document.hidden ? [...pinned] : [...document.querySelectorAll('video'), ...offscreen], dpr = Math.min(1.5, devicePixelRatio || 1);
    for (const p of peers.values()) {
      if (!p.dc || p.dc.readyState !== 'open') continue;
      let px = 0;
      if (p.video) for (const v of vids) {
        if (v.srcObject !== p.video) continue;
        if (!v.isConnected || pinned.has(v)) { px = Math.max(px, 480); continue; } // 화면 밖에서 쓰는 영상(얼굴 바꾸기)
        const r = v.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth) {
          // 잘라서 채운 칸(cover)은 화면에 보이는 것보다 원본이 더 크게 깔려 있다: 그 긴 변만큼 받아야 가로 캠을 세로로 잘라도 흐리지 않음
          const vw = v.videoWidth, vh = v.videoHeight, crop = vw && vh && getComputedStyle(v).objectFit === 'cover' ? Math.max(r.width / vw, r.height / vh) * Math.max(vw, vh) : 0;
          px = Math.max(px, (crop || Math.max(r.width, r.height)) * dpr);
        }
      }
      // 아직 영상이 안 왔으면 일단 받음(칸이 그려지기 전)
      const w = p.video ? wantOf(px) : 720;
      const k = w + (S.hq ? 'q' : '');
      if (k !== p.sentWant || now - (p.wantAt || 0) > 10000) { p.sentWant = k; p.wantAt = now; send(p.uid, S.hq ? { t: 'vw', w, q: 1 } : { t: 'vw', w }); }
    }
  }
  const vwTimer = setInterval(viewTick, 1000);
  function quality(uid) {
    if (uid !== me.uid) { const p = peers.get(uid); return p ? p.q : null; }
    // 나: 내 연결들의 가운데 값(한 사람만 나쁘면 그 사람 쪽 문제로 봄)
    const qs = [...peers.values()].map((p) => p.q).filter((q) => q != null).sort();
    return qs.length ? qs[Math.floor((qs.length - 1) / 2)] : null;
  }

  // 참가 표시: 실패하면 3초 뒤 다시(다음 10초를 기다리다 35초를 넘겨 남들에게서 사라지지 않게), 네트워크가 돌아오면 바로
  let warned = false, retryT = 0, presAt = 0;
  const presence = () => { if (!S.joined) return Promise.resolve(); clearTimeout(retryT); presAt = Date.now(); return store.setCall(rid, { sess, mic: S.mic && !S.noMic, cam: S.cam, at: S.at })
    .then(() => { warned = false; })
    .catch((e) => { console.warn('chill: presence', e); if (!warned && onError) onError(e); warned = true; retryT = setTimeout(presence, 3000); }); };
  // 모두와 직접 연결돼 있으면 살아 있음은 DataChannel hb 로 알리니 서버 갱신은 20초마다(Firestore 하루 무료 한도를 아낌: 쓰기 한 번이 사람 수만큼 읽기)
  const beat = () => { const calm = members.every((r) => r.id === me.uid || ready(r.id)); if (!calm || Date.now() - presAt > PRESENCE_CALM - 1000) presence(); };
  // 네트워크가 돌아왔거나 와이파이↔데이터로 바뀌면 옛 길은 끊긴 것: 기다리지 않고 바로 새 길을 찾는다
  const rePath = () => { if (!S.joined) return; tries.clear(); presence(); for (const p of peers.values()) reIce(p, true); };
  const onOnline = () => rePath();
  addEventListener('online', onOnline);
  const conn = navigator.connection; let netType = conn && conn.type;
  const onNet = () => { const t = conn.type; if (t === netType) return; netType = t; if (t && t !== 'none') rePath(); }; // 속도 추정만 바뀐 change 는 무시
  if (conn && conn.addEventListener && 'type' in conn) conn.addEventListener('change', onNet);
  function applyVolume(p) { if (p.el) p.el.volume = Math.max(0, Math.min(1, (vols.get(p.uid) ?? 1) * S.master)); }

  async function join({ mic = true, cam = false, voice = true } = {}) {
    if (S.joined) return;
    sess = sid(); S.at = Date.now();
    try { ctx(); } catch {}
    const iceP = loadIce();
    S.mic = !!mic; S.voice = voice; // voice: false = 마이크를 아예 안 여는 방(Multi-Phone)
    if (!voice) { S.noMic = true; S.mic = false; }
    else try { await openMic(); S.noMic = false; } catch (e) { S.micErr = e?.name || ''; closeMic(); S.noMic = true; S.mic = false; }
    if (cam) await startCam();
    devSig = await sigOf(); // 권한을 받은 뒤의 장치 목록이 기준
    await iceP;
    // 첫 참가 표시가 거절되면(잠긴 방·비밀번호 틀림) 들어가지 않고 에러를 넘긴다
    try { await store.setCall(rid, { sess, mic: S.mic && !S.noMic, cam: S.cam, at: S.at }); }
    catch (e) { stopVideo(); closeMic(); throw e; }
    S.joined = true;
    unsigs = store.signals(rid, onSignal);
    hb = setInterval(beat, PRESENCE_MS);
    addEventListener('pagehide', leave);
    setMembers(raw);
  }
  // TURN 인증 정보(2시간짜리)는 90분마다 새로. 들어올 때 3초 안에 못 받으면 STUN 만으로 시작하고, 늦게라도 오면 그때 넣는다.
  // 실패(null)면 5분 뒤 다시
  const ICE_REFRESH = 90 * 60e3;
  async function fetchIce() {
    if (!store.ice || (iceAt && Date.now() - iceAt < ICE_REFRESH)) return;
    let x = null; try { x = await store.ice(); } catch (e) { console.warn('chill: turn', e); }
    if (!x) return;
    iceAt = Date.now();
    ICE = x.length ? [...STUN, ...x] : STUN; // 하루 상한에 걸렸으면 STUN 만
    // 이미 만든 연결에도 넣고, 중계로 이어졌거나(옛 정보가 끝나기 전에) 아직 못 이어진 연결은 새 정보로 길을 다시 찾는다
    for (const p of peers.values()) {
      try { p.pc.setConfiguration({ ...p.pc.getConfiguration(), iceServers: ICE }); } catch (e) { console.warn('chill: ice config', e); continue; }
      if (p.relay || p.pc.connectionState !== 'connected') reIce(p, true);
    }
  }
  const loadIce = () => Promise.race([fetchIce(), wait(3000)]);
  const iceTimer = setInterval(() => { if (S.joined) fetchIce(); }, 5 * 60e3);
  async function leave() {
    if (!S.joined) return;
    S.joined = false;
    clearInterval(hb); hb = null; clearTimeout(retryT);
    removeEventListener('pagehide', leave);
    if (unsigs) { unsigs(); unsigs = null; }
    for (const uid of [...peers.keys()]) closePeer(uid);
    stopVideo(); stopScreen();
    closeMic();
    await store.setCall(rid, null);
    changed();
  }

  // ── 캠 ──
  // camRaw = 원래 캠, proc = 보정·필터를 거친 영상(js/beauty.js). 보내는 것·내 칸은 video(= proc 가 있으면 proc)
  let camRaw = null, proc = null, vfx = null;
  function setVideo(stream) {
    video = stream;
    const t = stream && stream.getVideoTracks()[0];
    try { if (t) t.contentHint = 'motion'; } catch {} // 움직임이 부드러운 쪽으로 압축
    for (const p of peers.values()) if (p.videoSender) { p.videoSender.replaceTrack(t || null).catch(() => {}); p.tier = -1; camRate(p); }
  }
  function applyFx() {
    if (!camRaw) return;
    const old = proc, on = !!(vfx && vfx.active());
    if (on && old) return; // 켜진 채 설정만 바뀜: 그리는 쪽이 바로 따름
    proc = on ? vfx.wrap(camRaw) : null;
    setVideo(proc ? proc.stream : camRaw);
    if (old) old.stop();
    changed();
  }
  function stopVideo() {
    if (camRaw) camRaw.getTracks().forEach((t) => t.stop());
    if (proc) proc.stop();
    camRaw = proc = null;
    setVideo(null); S.cam = false;
  }
  // 카메라 원래 비율로(PC 16:9·휴대폰 4:3). 화면에서 세로 9:16 으로 자르는 것은 보는 쪽(app.js)이 한다: 손을 쓰는 캠 게임·필터는 넓은 원본이 필요
  const camWish = () => (S.hq
    ? { width: { ideal: MOBILE ? 1280 : 1920 }, height: { ideal: MOBILE ? 720 : 1080 }, frameRate: { ideal: 30, max: 30 } }
    : MOBILE ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } });
  // Plus 화질 켬/끔(통화 중에도): 캠 해상도·보내는 단계·목소리 비트레이트가 바로 바뀐다
  function setHq(v) {
    if (S.hq === !!v) return; S.hq = !!v;
    const t = camRaw && camRaw.getVideoTracks()[0];
    if (t && t.applyConstraints) t.applyConstraints(camWish()).catch(() => {});
    for (const p of peers.values()) { p.down = Math.min(p.down, 3); voiceTick(p); if (screen && p.screenSender) screenRate(p.screenSender); p.tier = -1; camRate(p); }
    viewTick();
  }
  async function startCam() {
    try {
      const v = await navigator.mediaDevices.getUserMedia({ video: { ...camWish(), facingMode: S.face } });
      stopVideo(); camRaw = v; S.cam = true; S.camErr = '';
      v.getVideoTracks()[0].onended = () => { if (camRaw === v && !document.hidden) reviveCam(); }; // 뒤에 있을 때 끊긴 것은 돌아오면(onVis)
      proc = vfx && vfx.active() ? vfx.wrap(camRaw) : null;
      setVideo(proc ? proc.stream : camRaw); return true;
    } catch (e) { S.camErr = e?.name || ''; return false; }
  }
  // 다른 앱(전화·카메라)이 가져가서 끊긴 캠을 다시 연다. 안 되면 꺼진 것으로(친구에게 멈춘 얼굴이 남지 않게)
  let reviving = false;
  async function reviveCam() {
    if (reviving || !camRaw) return;
    reviving = true;
    try { if (!(await startCam())) { stopVideo(); S.face = 'user'; } if (S.joined) presence(); changed(); } finally { reviving = false; }
  }
  // 앞·뒤 카메라 바꾸기. 휴대폰은 카메라를 한 번에 하나만 열 수 있어 먼저 끄고, 못 열면 원래 것으로 돌아온다
  async function flipCam() {
    if (!camRaw || reviving) return false;
    reviving = true;
    try {
      const old = S.face; S.face = old === 'user' ? 'environment' : 'user';
      camRaw.getTracks().forEach((t) => t.stop());
      let ok = await startCam();
      if (!ok) { S.face = old; if (!(await startCam())) { stopVideo(); S.face = 'user'; } }
      if (S.joined) presence();
      changed(); return ok;
    } finally { reviving = false; }
  }
  // ── 화면 공유: 내가 보는 화면(탭·창·전체 화면). 브라우저가 "공유 중지"를 누르면 onEnd ──
  async function startScreen(onEnd) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return false;
    let s;
    // Plus: 30fps·1440p + 탭 소리(탭 소리만: 전체 화면 소리는 친구들 목소리가 되돌아감)
    const n = S.hq ? 2560 : 1920;
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: S.hq ? { ideal: 30, max: 60 } : { ideal: 15, max: 30 }, width: { max: n }, height: { max: n } }, ...(S.hq ? { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'exclude' } : { audio: false }) }); }
    catch { return false; }
    stopScreen();
    screen = s;
    const t = s.getVideoTracks()[0];
    try { t.contentHint = 'detail'; } catch {}
    t.onended = () => { if (screen === s) { stopScreen(); onEnd && onEnd(); } };
    mixScreen(); enableMic();
    for (const p of peers.values()) attach(p);
    changed(); return true;
  }
  function stopScreen() {
    if (!screen) return;
    const s = screen; screen = null;
    s.getTracks().forEach((t) => t.stop());
    mixScreen(); enableMic();
    for (const p of peers.values()) if (p.screenSender) p.screenSender.replaceTrack(null).catch(() => {});
    changed();
  }
  async function toggleCam() {
    if (S.cam) { stopVideo(); S.face = 'user'; } else if (!(await startCam())) return false; // 다시 켜면 늘 앞 카메라
    if (S.joined) presence();
    changed(); return true;
  }
  // 들어올 때 마이크를 못 열었으면(권한 거절 등) 누를 때 다시 열어 본다: 설정에서 허용하고 오면 새로고침 없이 켜짐
  async function toggleMic() {
    if (S.noMic || !local) {
      if (!S.joined || S.voice === false) return false;
      await reopenMic(); if (S.noMic) return false;
      S.mic = true; enableMic(); presence(); changed(); return true;
    }
    S.mic = !S.mic;
    enableMic();
    if (S.joined) presence();
    changed(); return true;
  }
  // 잡음 줄이기 단계를 바꾸면 마이크를 다시 열어 새 체인으로 보낸다
  async function setNr(n) {
    if (n === S.nr) return;
    S.nr = n;
    if (!S.joined || S.noMic) return;
    closeMic();
    try { await openMic(); } catch { S.noMic = true; S.mic = false; }
    for (const p of peers.values()) attach(p);
    changed();
  }
  // 이어폰·블루투스(에어팟)를 끼우거나 빼면 마이크를 다시 연다: 안 그러면 빠진 장치를 계속 잡고 있어 무음이 되거나
  // 소리가 엉뚱한 곳으로 나갔다. 휴대폰은 AudioContext 도 새로(블루투스 통화 모드는 빠르기가 달라짐), 받는 소리도 다시 재생.
  let devT = 0, reopening = false;
  async function reopenMic() {
    if (!S.joined || reopening || S.voice === false) return;
    reopening = true;
    try {
      closeMic();
      if (MOBILE && actx) {
        for (const k of [...levels.keys()]) unanalyse(k);
        try { await actx.close(); } catch {}
        actx = null; rnP = null; wkLoaded = null; ctx();
        for (const p of peers.values()) if (p.audio) analyse(p.uid, p.audio);
      }
      try { await openMic(); S.noMic = false; } catch (e) { S.micErr = e?.name || ''; S.noMic = true; S.mic = false; }
      for (const p of peers.values()) { attach(p); if (p.el) { const so = p.el.srcObject; p.el.srcObject = null; p.el.srcObject = so; p.el.play().catch(() => {}); } }
      if (S.joined) presence();
      changed();
    } finally { reopening = false; }
  }
  // 장치 목록이 정말 바뀐 때만(권한을 받을 때도 devicechange 가 와서 계속 다시 열던 것을 막음)
  let devSig = null;
  const sigOf = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind !== 'videoinput').map((d) => d.kind + d.deviceId + d.label).sort().join('|'); } catch { return ''; } };
  sigOf().then((x) => { devSig ??= x; });
  const onDevice = () => { clearTimeout(devT); devT = setTimeout(async () => { const x = await sigOf(); if (x === devSig) return; devSig = x; reopenMic(); }, 700); };
  try { navigator.mediaDevices && navigator.mediaDevices.addEventListener && navigator.mediaDevices.addEventListener('devicechange', onDevice); } catch {}
  // 휴대폰에서 다른 앱에 갔다 오면(특히 iOS) 마이크 트랙이 끝나 있거나 AudioContext 가 멈춰 있다: 돌아오면 되살림
  const onVis = () => {
    viewTick(); // 뒤로 가면 바로 '안 봄', 돌아오면 바로 다시 받음
    // 휴대폰은 앱을 나가면 카메라가 멈춘다: 친구 화면에 멈춘 얼굴 대신 프로필과 '다른 앱 보는 중'이 뜨게 알린다(소리는 이어짐)
    if (MOBILE && S.joined) broadcast({ t: 'aw', v: document.hidden ? 1 : 0 });
    if (document.hidden || !S.joined) return;
    presence(); // 돌아오면 바로 참가 표시(뒤에 있는 동안 타이머가 느려졌을 수 있음)
    if (actx && actx.state !== 'running') actx.resume().catch(() => {});
    for (const p of peers.values()) if (p.el && p.el.paused) p.el.play().catch(() => {});
    const t = local && local.getAudioTracks()[0];
    if (!S.noMic && (!t || t.readyState === 'ended' || (actx && actx.state === 'interrupted'))) reopenMic();
    const v = camRaw && camRaw.getVideoTracks()[0]; if (v && v.readyState === 'ended') reviveCam();
  };
  document.addEventListener('visibilitychange', onVis);
  function setBlocked(ids) { const n = new Set(ids); if ([...n].join() === [...blocked].join()) return; blocked = n; for (const u of n) closePeer(u); setMembers(raw); }
  function setMaster(v) { S.master = v; for (const p of peers.values()) applyVolume(p); changed(); }
  function setPeerVolume(uid, v) { vols.set(uid, v); const p = peers.get(uid); if (p) applyVolume(p); changed(); }

  // ── 데이터 ──
  function send(uid, m) {
    const p = peers.get(uid);
    if (!p || !p.dc || p.dc.readyState !== 'open') return false;
    try { p.dc.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; } catch { return false; }
  }
  function broadcast(m) { const j = JSON.stringify(m); for (const uid of peers.keys()) send(uid, j); }
  function broadcastBin(buf) { for (const p of peers.values()) if (p.dc && p.dc.readyState === 'open') try { p.dc.send(buf); } catch {} }
  // 큰 데이터(영상 조각)를 보낼 때: DataChannel 보낼 줄이 max 바이트 아래로 줄 때까지 기다림
  async function drain(max = 262144) {
    for (let k = 0; k < 600; k++) {
      let hi = false; for (const p of peers.values()) if (p.dc && p.dc.readyState === 'open' && p.dc.bufferedAmount > max) hi = true;
      if (!hi) return; await new Promise((r) => setTimeout(r, 40));
    }
  }
  const ready = (uid) => { const p = peers.get(uid); return !!(p && p.dc && p.dc.readyState === 'open'); };

  return {
    S, peers, vols, speaking,
    get members() { return members; },
    get localVideo() { return video; },
    // 게임이 목소리를 녹음할 때(더빙): 처리 전 마이크의 사본. 마이크를 꺼 뒀어도 사본만 켜진다
    micCopy() { const t = local && local.getAudioTracks()[0]; if (!t || t.readyState === 'ended') return null; const c = t.clone(); c.enabled = true; return new MediaStream([c]); },
    get rawCam() { return vfx && vfx.forced && vfx.forced() ? (proc ? proc.stream : null) : camRaw; }, get masked() { return !!(proc && vfx && vfx.forced && vfx.forced()); }, // 촬영용 가리기 중이면 게임이 찍는 사진도 가린 영상에서
    // 보정·필터 전 원래 캠(표정 따라하기 채점)
    get localScreen() { return screen; },
    startScreen, stopScreen, canScreen: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !MOBILE,
    setMembers, join, leave, toggleMic, toggleCam, flipCam, setMaster, setNr, setHq,
    setVideoFx(f) { vfx = f; applyFx(); }, applyFx,
    get voice() { return local ? { direct: out === local, rn: !!(vc && vc.rn), gate: !!(vc && vc.gate) } : null; }, setPeerVolume, setBlocked, send, broadcast, broadcastBin, ready, drain, quality,
    // 브라우저가 소리 재생을 막았을 때 사용자 입력 뒤에 다시
    resume() { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); for (const p of peers.values()) if (p.el) p.el.play().catch(() => {}); },
    destroy() { try { navigator.mediaDevices.removeEventListener('devicechange', onDevice); } catch {} document.removeEventListener('visibilitychange', onVis); removeEventListener('online', onOnline); if (conn && conn.removeEventListener) conn.removeEventListener('change', onNet); clearInterval(qTimer); clearInterval(vwTimer); clearInterval(iceTimer); leave(); clearInterval(recheck); clearInterval(meter); meter = null; if (actx) actx.close().catch(() => {}); actx = null; },
  };
}
