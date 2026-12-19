// 방 통화: Firestore 로 신호를 주고받는 P2P(mesh) WebRTC. apps/group/js/call.js 를 옮겨 와 DataChannel 을 더했다.
// 참가 표시는 chill_rooms/{rid}/call/{uid}(10초마다 갱신, 35초 지나면 나간 것으로 본다), 신호는 call_signals
// (받는 사람만 읽고, 처리한 뒤 지운다). 협상은 "perfect negotiation" 패턴. STUN 만(TURN 없음).
// DataChannel(양쪽이 미리 정한 id 0)로 게임 상태·끝말잇기 글자·사진을 주고받는다: send(uid, m)·broadcast(m)·onData(uid, m).
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const FRESH_MS = 35000;
const sid = () => Math.random().toString(36).slice(2, 10);

export function createCall({ store, rid, onChange, onSpeaking, onData }) {
  const me = store.me;
  const S = { joined: false, mic: true, noMic: false, cam: false, at: 0, master: 1 };
  const peers = new Map(); // uid → peer
  const vols = new Map(); // uid → 0..1
  let sess = null, local = null, video = null, hb = null, unsigs = null, members = [];
  let actx = null, meter = null;
  const speaking = new Set(), levels = new Map();
  const changed = () => onChange && onChange();

  // ── 말하는 사람 표시 (RMS) ──
  function analyse(key, stream) {
    if (!stream || !stream.getAudioTracks().length) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      const src = actx.createMediaStreamSource(stream);
      const an = actx.createAnalyser(); an.fftSize = 512;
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
  const signal = (p, data) => store.sendSignal(rid, p.uid, { ...data, sess, to: p.sess }).catch((e) => console.warn('signal', e));

  // 거는 쪽(uid 가 작은 쪽)이 소리·영상 자리와 DataChannel 을 만들고, 받는 쪽은 offer 를 받은 뒤 그 자리를 그대로 쓴다(adopt).
  function makePeer(uid, remoteSess) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { uid, sess: remoteSess, pc, polite: me.uid < uid, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), audio: null, video: null, el: null, audioSender: null, videoSender: null, state: {}, dc: null, adopted: false };
    if (me.uid < uid) {
      p.audioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      p.videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
      attach(p); openDc(p); p.adopted = true;
    }
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; await pc.setLocalDescription(); signal(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
      catch (e) { console.warn('offer', e); } finally { p.makingOffer = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) signal(p, { type: 'ice', candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track }) => {
      if (track.kind === 'audio') {
        p.audio = new MediaStream([track]);
        if (!p.el) { p.el = new Audio(); p.el.autoplay = true; }
        p.el.srcObject = p.audio; applyVolume(p); p.el.play().catch(() => {});
        unanalyse(uid); analyse(uid, p.audio);
      } else {
        p.video = new MediaStream([track]);
        track.onunmute = changed; track.onmute = changed; track.onended = changed;
      }
      changed();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') pc.restartIce?.();
      changed();
    };
    peers.set(uid, p);
    return p;
  }
  function attach(p) {
    const at = local && local.getAudioTracks()[0], vt = video && video.getVideoTracks()[0];
    if (p.audioSender) p.audioSender.replaceTrack(at || null).catch(() => {});
    if (p.videoSender) p.videoSender.replaceTrack(vt || null).catch(() => {});
  }
  function openDc(p) {
    p.dc = p.pc.createDataChannel('d', { negotiated: true, id: 0 });
    p.dc.onopen = () => { changed(); onData && onData(p.uid, { t: 'open' }); };
    p.dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onData && onData(p.uid, m); };
  }
  function adopt(p) {
    if (p.adopted) return; p.adopted = true;
    for (const t of p.pc.getTransceivers()) {
      const k = t.receiver.track && t.receiver.track.kind;
      if (k === 'audio' && !p.audioSender) { t.direction = 'sendrecv'; p.audioSender = t.sender; }
      if (k === 'video' && !p.videoSender) { t.direction = 'sendrecv'; p.videoSender = t.sender; }
    }
    attach(p); openDc(p);
  }
  function closePeer(uid) {
    const p = peers.get(uid); if (!p) return;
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
    let p = peers.get(sig.from);
    if (!p || p.sess !== d.sess) { if (p) closePeer(sig.from); p = makePeer(sig.from, d.sess); }
    p.chain = p.chain.then(() => handle(p, d)).catch((e) => console.warn('signal handle', e));
  }
  async function handle(p, d) {
    const pc = p.pc;
    if (d.type === 'sdp') {
      const desc = d.desc;
      const collision = desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(desc);
      if (desc.type === 'offer') adopt(p);
      if (desc.type === 'offer') { await pc.setLocalDescription(); signal(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
    } else if (d.type === 'ice') {
      try { await pc.addIceCandidate(d.candidate); } catch (e) { if (!p.ignoreOffer) console.warn('ice', e); }
    }
  }

  // ── 참가자 목록이 바뀔 때 ──
  let raw = [];
  const recheck = setInterval(() => setMembers(raw), 10000); // 갱신이 끊긴 참가자를 내보낸다
  function setMembers(rows) {
    raw = rows;
    const now = Date.now();
    members = rows.filter((r) => now - (r.ts || 0) < FRESH_MS);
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
    }
    changed();
  }

  const presence = () => store.setCall(rid, { sess, mic: S.mic && !S.noMic, cam: S.cam, at: S.at }).catch(() => {});
  function applyVolume(p) { if (p.el) p.el.volume = Math.max(0, Math.min(1, (vols.get(p.uid) ?? 1) * S.master)); }

  async function join({ mic = true, cam = false } = {}) {
    if (S.joined) return;
    sess = sid(); S.at = Date.now();
    try {
      local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      S.noMic = false; S.mic = !!mic; local.getAudioTracks().forEach((t) => { t.enabled = S.mic; }); analyse(me.uid, local);
    } catch { local = null; S.noMic = true; S.mic = false; }
    if (cam) await startCam();
    S.joined = true;
    unsigs = store.signals(rid, onSignal);
    await presence();
    hb = setInterval(presence, 10000);
    addEventListener('pagehide', leave);
    setMembers(raw);
  }
  async function leave() {
    if (!S.joined) return;
    S.joined = false;
    clearInterval(hb); hb = null;
    removeEventListener('pagehide', leave);
    if (unsigs) { unsigs(); unsigs = null; }
    for (const uid of [...peers.keys()]) closePeer(uid);
    stopVideo();
    if (local) { local.getTracks().forEach((t) => t.stop()); local = null; }
    unanalyse(me.uid);
    await store.setCall(rid, null);
    changed();
  }

  // ── 캠 ──
  function setVideo(stream) {
    video = stream;
    const t = stream && stream.getVideoTracks()[0];
    for (const p of peers.values()) if (p.videoSender) p.videoSender.replaceTrack(t || null).catch(() => {});
  }
  function stopVideo() {
    if (video) video.getTracks().forEach((t) => t.stop());
    setVideo(null); S.cam = false;
  }
  async function startCam() {
    try {
      const v = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 960 }, facingMode: 'user' } });
      stopVideo(); setVideo(v); S.cam = true; return true;
    } catch { return false; }
  }
  async function toggleCam() {
    if (S.cam) stopVideo(); else if (!(await startCam())) return false;
    if (S.joined) presence();
    changed(); return true;
  }
  function toggleMic() {
    if (S.noMic || !local) return false;
    S.mic = !S.mic;
    local.getAudioTracks().forEach((t) => { t.enabled = S.mic; });
    if (S.joined) presence();
    changed(); return true;
  }
  function setMaster(v) { S.master = v; for (const p of peers.values()) applyVolume(p); changed(); }
  function setPeerVolume(uid, v) { vols.set(uid, v); const p = peers.get(uid); if (p) applyVolume(p); changed(); }

  // ── 데이터 ──
  function send(uid, m) {
    const p = peers.get(uid);
    if (!p || !p.dc || p.dc.readyState !== 'open') return false;
    try { p.dc.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; } catch { return false; }
  }
  function broadcast(m) { const j = JSON.stringify(m); for (const uid of peers.keys()) send(uid, j); }
  const ready = (uid) => { const p = peers.get(uid); return !!(p && p.dc && p.dc.readyState === 'open'); };

  return {
    S, peers, vols, speaking,
    get members() { return members; },
    get localVideo() { return video; },
    setMembers, join, leave, toggleMic, toggleCam, setMaster, setPeerVolume, send, broadcast, ready,
    // 브라우저가 소리 재생을 막았을 때 사용자 입력 뒤에 다시
    resume() { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); for (const p of peers.values()) if (p.el) p.el.play().catch(() => {}); },
    destroy() { leave(); clearInterval(recheck); clearInterval(meter); meter = null; if (actx) actx.close().catch(() => {}); actx = null; },
  };
}
