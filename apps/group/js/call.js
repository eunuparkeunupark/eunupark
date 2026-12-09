// 그룹 통화: Firestore 로 신호를 주고받는 P2P(mesh) WebRTC. 소규모(~6명)용, TURN 없음(STUN 만).
// 참가 표시는 group_groups/{gid}/call/{uid}(10초마다 갱신, 35초 지나면 나간 것으로 본다),
// 신호는 call_signals(받는 사람만 읽고, 처리한 뒤 지운다). 협상은 "perfect negotiation" 패턴.
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const FRESH_MS = 35000;
const sid = () => Math.random().toString(36).slice(2, 10);

export function createCall({ store, gid, onChange, onSpeaking }) {
  const me = store.me;
  const S = { joined: false, mic: true, noMic: false, cam: false, screen: false, deaf: false, master: 1 };
  const peers = new Map(); // uid → peer
  const vols = new Map(); // uid → 0..1 (개별 볼륨, 통화를 다시 들어와도 유지)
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
  const send = (p, data) => store.sendSignal(gid, p.uid, { ...data, sess, to: p.sess }).catch((e) => console.warn('signal', e));

  function makePeer(uid, remoteSess) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { uid, sess: remoteSess, pc, polite: me.uid < uid, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), audio: null, video: null, el: null, videoSender: null, state: {} };
    const at = local && local.getAudioTracks()[0];
    if (at) pc.addTrack(at, local); else pc.addTransceiver('audio', { direction: 'recvonly' });
    const vt = video && video.getVideoTracks()[0];
    if (vt) p.videoSender = pc.addTrack(vt, video);
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
      catch (e) { console.warn('offer', e); } finally { p.makingOffer = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) send(p, { type: 'ice', candidate: candidate.toJSON() }); };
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
  function closePeer(uid) {
    const p = peers.get(uid); if (!p) return;
    try { p.pc.close(); } catch {}
    if (p.el) { p.el.srcObject = null; }
    unanalyse(uid); peers.delete(uid); changed();
  }
  async function onSignal(sig) {
    store.dropSignal(gid, sig.id);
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
      if (desc.type === 'offer') { await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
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
        if (!peers.get(r.id)) makePeer(r.id, r.sess);
        peers.get(r.id).state = r;
      }
      for (const uid of [...peers.keys()]) if (!others.find((r) => r.id === uid)) closePeer(uid);
    }
    changed();
  }

  const presence = () => store.setCall(gid, { sess, mic: S.mic && !S.noMic, cam: S.cam, screen: S.screen, deaf: S.deaf }).catch(() => {});
  function applyVolume(p) { if (p.el) { p.el.volume = Math.max(0, Math.min(1, (vols.get(p.uid) ?? 1) * S.master)); p.el.muted = S.deaf; } }

  async function join() {
    if (S.joined) return;
    sess = sid();
    try {
      local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      S.noMic = false; S.mic = true; analyse(me.uid, local);
    } catch { local = null; S.noMic = true; S.mic = false; }
    S.joined = true;
    unsigs = store.signals(gid, onSignal);
    await presence();
    hb = setInterval(presence, 10000);
    addEventListener('pagehide', leave);
    setMembers(members);
    store.log(gid, 'call', 'joined the call');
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
    await store.setCall(gid, null);
    changed();
  }

  // 영상(카메라 또는 화면 공유) — 한 번에 하나
  function setVideo(stream) {
    video = stream;
    const t = stream && stream.getVideoTracks()[0];
    for (const p of peers.values()) {
      if (p.videoSender) p.videoSender.replaceTrack(t || null).catch(() => {});
      else if (t) p.videoSender = p.pc.addTrack(t, stream);
    }
  }
  function stopVideo() {
    if (video) video.getTracks().forEach((t) => t.stop());
    setVideo(null); S.cam = false; S.screen = false;
  }
  async function toggleCam() {
    if (!S.joined) return;
    if (S.cam) { stopVideo(); }
    else {
      try {
        const v = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
        stopVideo(); setVideo(v); S.cam = true;
      } catch { return; }
    }
    presence(); changed();
  }
  async function toggleScreen() {
    if (!S.joined) return;
    if (S.screen) { stopVideo(); }
    else {
      try {
        const v = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        stopVideo(); setVideo(v); S.screen = true;
        v.getVideoTracks()[0].addEventListener('ended', () => { if (video === v) { stopVideo(); presence(); changed(); } });
      } catch { return; }
    }
    presence(); changed();
  }
  function toggleMic() {
    if (!S.joined || S.noMic || !local) return;
    S.mic = !S.mic;
    local.getAudioTracks().forEach((t) => { t.enabled = S.mic; });
    presence(); changed();
  }
  function toggleDeaf() { S.deaf = !S.deaf; for (const p of peers.values()) applyVolume(p); presence(); changed(); }
  function setMaster(v) { S.master = v; for (const p of peers.values()) applyVolume(p); changed(); }
  function setPeerVolume(uid, v) { vols.set(uid, v); const p = peers.get(uid); if (p) applyVolume(p); changed(); }

  return {
    S, peers, vols, speaking,
    get members() { return members; },
    get localVideo() { return video; },
    setMembers, join, leave, toggleMic, toggleCam, toggleScreen, toggleDeaf, setMaster, setPeerVolume,
    destroy() { leave(); clearInterval(recheck); clearInterval(meter); meter = null; if (actx) actx.close().catch(() => {}); actx = null; },
  };
}
