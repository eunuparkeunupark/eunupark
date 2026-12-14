// 접속한 모두가 같은 공원에 있다.
//  · 접속자 목록: world_players/{uid} (10초마다 갱신, 35초 지나면 나간 것으로 본다). 위치도 함께 적지만 자주 쓰지 않는다.
//  · 실시간 위치·동작·목소리 크기: WebRTC mesh P2P 데이터 채널(초당 10번). 신호는 world_signals(받는 사람만 읽고 지운다).
//  · 음성: 같은 연결의 오디오 트랙. 마이크를 켜면 replaceTrack 으로 보낸다(재협상 없음). 멀수록 작게 들린다.
// 협상은 "perfect negotiation"(apps/group/js/call.js 와 같은 방식). TURN 이 없어 일부 네트워크에서는 P2P 가 안 된다
// (그때는 Firestore 위치로 10초마다만 움직인다). mesh 라서 동시 접속 ~10명 정도가 적당하다.
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const FRESH_MS = 35000;
const lookStr = (v) => (typeof v === 'string' && /^[0-9]{1,24}$/.test(v) ? v : null); // 꾸미기(look.js 의 encode)
const sid = () => Math.random().toString(36).slice(2, 10);

export function createNet({ store, getState, onChange, onMessage }) {
  const me = store.me;
  const sess = sid();
  const peers = new Map(); // uid → peer
  const tries = new Map(); // uid → 다시 만든 횟수(실패가 이어지면 점점 늦게 다시 한다)
  const remote = new Map(); // uid → {name, handle, x, y, z, ry, sit, hit, lvl(보낸 쪽이 잰 목소리), heard(내가 받은 소리로 잰 목소리), at(받은 시각), p2p}
  let rows = [], mic = null, micOn = false, actx = null, meter = null, level = 0, closed = false;
  const changed = () => onChange && onChange();

  // ── 신호 ──
  let seq = 0;
  const send = (p, data) => store.sendSignal(p.uid, { ...data, sess, to: p.sess, n: ++seq }).catch((e) => console.warn('world signal', e));

  function makePeer(uid, remoteSess) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { uid, sess: remoteSess, pc, polite: me.uid < uid, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), iceWait: [], els: [], dc: null, born: Date.now(), patience: Math.min(120000, (9000 + Math.random() * 6000) * 2 ** (tries.get(uid) || 0)) };
    p.tx = pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (sending()) p.tx.sender.replaceTrack(outTrack()).catch(() => {});
    if (stageOn) bitrate(p, true);
    p.dc = pc.createDataChannel('s', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    p.dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onState(uid, m, true); };
    p.dc.onopen = () => { tries.delete(uid); changed(); }; p.dc.onclose = changed;
    // 놓치면 안 되는 메시지(농구 시작·슛·점수 등)는 순서 있고 다시 보내 주는 채널로
    p.rc = pc.createDataChannel('r', { negotiated: true, id: 1 });
    p.rc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMessage && onMessage(uid, m); };
    pc.onnegotiationneeded = async () => {
      // 처음 제안은 uid 큰 쪽만 한다(양쪽이 동시에 제안하면 한쪽을 버리고 다시 하느라 Firestore 왕복만큼 늦어진다)
      if (p.polite && !pc.remoteDescription) return;
      try { p.makingOffer = true; await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
      catch (e) { console.warn('world offer', e); } finally { p.makingOffer = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) send(p, { type: 'ice', candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track }) => {
      if (track.kind !== 'audio') return;
      const ms = new MediaStream([track]);
      const el = new Audio(); el.autoplay = true; el.srcObject = ms; el.volume = 0;
      el.play().catch(() => {}); p.els.push(el);
      // 받은 목소리 크기를 내 쪽에서도 잰다(데이터 채널로 오는 lvl 이 끊기거나 상대 쪽 측정이 멈춰도 머리가 움직이게)
      try { const c = ctx(); p.src = c.createMediaStreamSource(ms); p.an = c.createAnalyser(); p.an.fftSize = 512; p.src.connect(p.an); } catch {}
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce?.(); changed(); };
    peers.set(uid, p);
    return p;
  }
  function closePeer(uid) {
    const p = peers.get(uid); if (!p) return;
    try { p.dc && p.dc.close(); p.rc && p.rc.close(); } catch {}
    try { p.pc.close(); } catch {}
    for (const el of p.els) el.srcObject = null;
    try { p.src && p.src.disconnect(); } catch {}
    const r = remote.get(uid); if (r) r.heard = 0;
    peers.delete(uid); changed();
  }
  function onSignal(sig) {
    store.dropSignal(sig.id);
    if (closed) return;
    let d; try { d = JSON.parse(sig.data); } catch { return; }
    if (d.to !== sess) return; // 지난 접속의 신호
    let p = peers.get(sig.from);
    if (!p || p.sess !== d.sess) { if (p) closePeer(sig.from); p = makePeer(sig.from, d.sess); }
    p.chain = p.chain.then(() => handle(p, d)).catch((e) => console.warn('world signal handle', e));
  }
  async function handle(p, d) {
    const pc = p.pc;
    if (d.type === 'sdp') {
      const desc = d.desc;
      const collision = desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(desc);
      for (const c of p.iceWait.splice(0)) { try { await pc.addIceCandidate(c); } catch (e) { console.warn('world ice', e); } }
      if (desc.type === 'offer') { await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
    } else if (d.type === 'ice') {
      if (!pc.remoteDescription) { p.iceWait.push(d.candidate); return; } // SDP 보다 먼저 온 후보는 기다렸다가
      try { await pc.addIceCandidate(d.candidate); } catch (e) { if (!p.ignoreOffer) console.warn('world ice', e); }
    }
  }

  // ── 상태 ──
  function onState(uid, m, p2p) {
    const r = remote.get(uid) || { x: 0, y: 0, z: 0, ry: 0 };
    if (!p2p && r.p2p && Date.now() - r.at < 3000) { // P2P 로 받고 있으면 Firestore 위치는 이름만 쓴다
      Object.assign(r, { name: m.name ?? r.name, handle: m.handle ?? r.handle, look: lookStr(m.look ?? m.lk) ?? r.look });
      remote.set(uid, r); return;
    }
    Object.assign(r, {
      name: m.name ?? r.name, handle: m.handle ?? r.handle, look: lookStr(m.look ?? m.lk) ?? r.look,
      x: +m.x || 0, y: +m.y || 0, z: +m.z || 0, ry: +m.ry || 0, sit: m.sit || null,
      hit: m.hit || 0, lvl: Math.max(0, Math.min(1, +m.lvl || 0)), moving: !!m.mv, pose: m.pz || null, hand: m.hd || 1, swing: +m.sw || 0, pitch: +m.pt || 0, wet: Math.max(0, Math.min(1, +m.wt || 0)), shake: +m.sk || 0, at: Date.now(), p2p,
      sa: p2p && m.sa != null ? +m.sa || 0 : null, sv: p2p ? +m.sv || 0 : 0, // 그네 각·각속도(날 때는 도는 각)
      iv: !!m.iv, // 관리자 /invisible(P2P 상태와 접속 표시 행 둘 다)
      bk: p2p && Number.isInteger(m.bk) && m.bk >= 0 && m.bk < 64 ? m.bk : null, bc: +m.bc || 0, ln: Math.max(-0.6, Math.min(0.6, +m.ln || 0)), // 자전거(bikes.js): 번호·크랭크 각·기울기
      bp: p2p && Number.isInteger(m.bp) && m.bp >= 0 && m.bp < 64 ? m.bp : null, // 자전거 뒷자리
      py: p2p && typeof m.py === 'string' ? m.py.slice(0, 64) : null, // 파티 id(party.js)
      cc: p2p ? (m.cc && typeof m.cc === 'object' ? { b: String(m.cc.b || ''), on: !!m.cc.on } : null) : r.cc || null, // 콘서트 공연 중(P2P 로만)
    });
    remote.set(uid, r);
  }
  function setRows(list) {
    rows = list;
    const now = Date.now();
    const fresh = list.filter((r) => r.id !== me.uid && now - (r.ts || 0) < FRESH_MS);
    for (const r of fresh) {
      onState(r.id, r, false);
      const p = peers.get(r.id);
      if (p && p.sess !== r.sess) closePeer(r.id);
      if (r.sess && !peers.get(r.id)) makePeer(r.id, r.sess);
      // 협상이 멈춘 연결은 버리고 다시 만든다(양쪽이 같은 순간에 다시 하지 않게 기다리는 시간은 제각각)
      const q = peers.get(r.id);
      if (q && !(q.dc && q.dc.readyState === 'open') && now - q.born > q.patience) { tries.set(r.id, (tries.get(r.id) || 0) + 1); closePeer(r.id); makePeer(r.id, r.sess); }
    }
    for (const uid of [...remote.keys()]) if (!fresh.find((r) => r.id === uid)) { remote.delete(uid); closePeer(uid); }
    changed();
  }

  let noLook = false, noIv = false;
  const presence = (extra) => {
    if (closed) return Promise.resolve();
    const s = getState();
    const row = { sess, name: me.name || '', handle: me.handle || '', photo: me.photo || '', ...(me.look && !noLook ? { look: me.look } : {}), ...(s.iv && !noIv ? { iv: true } : {}), x: round(s.x), z: round(s.z), ry: round(s.ry), sit: s.sit || null, ...(extra || {}) };
    // 게시된 규칙이 아직 look·iv 를 모르면 거부된다: 빼고 다시 쓰고(P2P 로만 알림), 이후로도 빼고 쓴다
    return store.setPlayer(row).catch((e) => {
      if (('look' in row || 'iv' in row) && /permission/i.test(String(e?.code || e?.message || e))) { if ('iv' in row) { noIv = true; delete row.iv; } else { noLook = true; delete row.look; } return presence(extra); }
      console.warn('world presence', e);
    });
  };
  const round = (v) => Math.round((+v || 0) * 100) / 100;

  // 데이터 채널로 내 상태를 초당 10번(농구 중에는 20번, 가만히 있으면 1초에 한 번)
  let lastSent = '', lastAt = 0, tick = 0;
  const tx = setInterval(() => {
    const s = getState();
    if (!s.fast && tick++ % 2) return;
    const m = { x: round(s.x), y: round(s.y), z: round(s.z), ry: round(s.ry), sit: s.sit || null, hit: s.hit || 0, mv: s.moving ? 1 : 0, lvl: Math.round(level * 20) / 20, pz: s.pose || null, hd: s.hand || 1, sw: s.swing || 0, pt: Math.round((s.pitch || 0) * 20) / 20, wt: Math.round((s.wet || 0) * 10) / 10, sk: s.shake || 0, lk: me.look || null, cc: s.cc || null, ...(s.iv ? { iv: 1 } : {}), ...(s.sa != null ? { sa: s.sa, sv: s.sv || 0 } : {}), ...(s.bk != null ? { bk: s.bk, bc: s.bc, ln: s.ln } : {}), ...(s.bp != null ? { bp: s.bp, ln: s.ln } : {}), ...(s.py ? { py: s.py } : {}) };
    const j = JSON.stringify(m), now = Date.now();
    if (j === lastSent && now - lastAt < 1000) return;
    lastSent = j; lastAt = now;
    for (const p of peers.values()) if (p.dc && p.dc.readyState === 'open') { try { p.dc.send(j); } catch {} }
  }, 50);

  // ── 마이크 + 목소리 크기(내 것, 그리고 받은 다른 사람들 것) ──
  // AudioContext 는 사용자 동작 안에서 만들고 깨워야 한다(Safari·iOS 는 await 뒤에 만들면 멈춘 채라 크기가 늘 0)
  function ctx() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  const buf = new Uint8Array(512);
  const loud = (an) => {
    an.getByteTimeDomainData(buf);
    let s = 0; for (const v of buf) { const x = (v - 128) / 128; s += x * x; }
    return Math.max(0, Math.min(1, (Math.sqrt(s / buf.length) - 0.02) * 9));
  };
  let micAn = null;
  meter = setInterval(() => {
    if (actx && actx.state === 'suspended') return;
    level = micOn && micAn ? loud(micAn) : 0;
    for (const [uid, p] of peers) { const r = remote.get(uid); if (r && p.an) r.heard = loud(p.an); }
  }, 60);
  // 내 목소리: 마이크 → 크기(GainNode) → [공연 중이면 오토튠] → 보내는 트랙. 장치는 설정에서 고른다
  // 콘서트(js/concert.js): 공연 중에는 비트도 같은 트랙에 섞어 보낸다(듣는 사람에게 목소리와 비트가 늘 맞는다)
  let micSrc = null, micGain = null, micDest = null, micVol = 1, micId = '', voiceVol = 1;
  let stageOn = false, stFx = null, stOut = null, stBeat = null, stageEC = true;
  const sending = () => micOn || stageOn;
  const outTrack = () => (micDest && micDest.stream.getAudioTracks()[0]) || (mic && mic.getAudioTracks()[0]) || null;
  function ensureDest() {
    const c = ctx();
    if (!micDest) micDest = c.createMediaStreamDestination();
    if (!micGain) { micGain = c.createGain(); micGain.gain.value = micVol; }
  }
  // 목소리 길: micGain → (오토튠) → micDest
  function wire() {
    if (!micGain || !micDest) return;
    try { micGain.disconnect(); } catch {}
    if (stageOn && stFx) micGain.connect(stFx); else micGain.connect(micDest);
  }
  function dropMic() {
    if (!mic) return;
    for (const t of mic.getTracks()) t.stop();
    try { micSrc && micSrc.disconnect(); } catch {}
    mic = null; micAn = null; micSrc = null;
  }
  function updateSend() {
    const raw = mic && mic.getAudioTracks()[0], track = outTrack(), on = sending();
    if (raw) raw.enabled = micOn;
    if (track) track.enabled = on;
    for (const p of peers.values()) p.tx.sender.replaceTrack(on ? track : null).catch(() => {});
    if (!micOn) level = 0;
    changed();
  }
  async function setMic(on) {
    if (on) { try { ctx(); } catch {} }
    if (on && !mic) {
      // 공연 중에는 노래가 뭉개지지 않게 잡음 억제·자동 크기를 끈다(울림 제거는 그대로)
      // Listen(내 목소리를 내 스피커로 들음) 중에는 울림 제거도 끈다: 켜 두면 들리는 내 목소리를 지우려다 끊긴다
      const base = { echoCancellation: stageOn ? stageEC : true, noiseSuppression: !stageOn, autoGainControl: !stageOn };
      const audio = { ...base, ...(micId ? { deviceId: { exact: micId } } : {}) };
      try { mic = await navigator.mediaDevices.getUserMedia({ audio }); }
      catch {
        if (!micId) { mic = null; return false; }
        try { mic = await navigator.mediaDevices.getUserMedia({ audio: base }); } catch { mic = null; return false; }
      }
      try {
        const c = ctx(); ensureDest(); micSrc = c.createMediaStreamSource(mic);
        micAn = c.createAnalyser(); micAn.fftSize = 512; micSrc.connect(micAn);
        micSrc.connect(micGain); wire();
      } catch { micGain = null; micDest = null; }
    }
    micOn = !!on && !!mic;
    updateSend();
    return micOn;
  }
  // 보내는 음질: 공연 중에는 128kbps 까지(평소 목소리는 브라우저 기본)
  function bitrate(p, hi) {
    try {
      const prm = p.tx.sender.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      if (hi) prm.encodings[0].maxBitrate = 128000; else delete prm.encodings[0].maxBitrate;
      p.tx.sender.setParameters(prm).catch(() => {});
    } catch {}
  }
  // 공연 시작·끝: fxIn → (오토튠·보컬 이펙트·비트 섞기·리미터) → fxOut 을 보내는 트랙으로. beat 는 따로 섞을 때만
  async function stage(on, { fxIn = null, fxOut = null, beat = null } = {}) {
    on = !!on;
    if (on === stageOn && fxIn === stFx && fxOut === stOut && beat === stBeat) return micOn;
    ensureDest();
    if (stOut) { try { stOut.disconnect(micDest); } catch {} }
    if (stBeat) { try { stBeat.disconnect(micDest); } catch {} }
    const modeChanged = on !== stageOn;
    stageOn = on; stFx = on ? fxIn : null; stOut = on ? fxOut || fxIn : null; stBeat = on ? beat : null;
    if (!on) stageEC = true;
    if (stOut) stOut.connect(micDest);
    if (stBeat) stBeat.connect(micDest);
    wire();
    for (const p of peers.values()) bitrate(p, stageOn);
    let want = on && !mic;
    if (modeChanged && mic) { want = micOn || on; dropMic(); micOn = false; } // 마이크 설정(잡음 억제)이 바뀌어 다시 연다
    if (want) { const ok = await setMic(true); if (!ok) updateSend(); return ok; }
    updateSend();
    return micOn;
  }
  // 공연 중 울림 제거 켜고 끄기(마이크를 다시 연다)
  async function setStageEC(on) {
    on = !!on; if (!stageOn || on === stageEC) { stageEC = on; return micOn; }
    stageEC = on;
    if (mic) { dropMic(); micOn = false; }
    const ok = await setMic(true); if (!ok) updateSend(); return ok;
  }
  // 거리 따라 들리는 크기(0~28m), 브라우저가 자동 재생을 막았으면 첫 터치 때 다시 튼다
  // far(uid, r): 콘서트 공연자처럼 따로 정한 크기(없으면 null)
  function mixAudio(meX, meZ, far) {
    for (const [uid, p] of peers) {
      const r = remote.get(uid); if (!r) continue;
      const d = Math.hypot(r.x - meX, r.z - meZ), f = far ? far(uid, r, d) : null, v = f != null ? f : Math.max(0, Math.min(1, 1.15 - d / 24));
      for (const el of p.els) el.volume = Math.max(0, Math.min(1, v * voiceVol));
    }
  }
  const unlock = () => { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); for (const p of peers.values()) for (const el of p.els) el.paused && el.play().catch(() => {}); };
  addEventListener('pointerdown', unlock);

  // ── 시작 ──
  const unsigs = store.signals(onSignal);
  const unplayers = store.players(setRows);
  presence();
  const hb = setInterval(() => presence(), 10000);
  const recheck = setInterval(() => setRows(rows), 5000);
  const leave = () => {
    if (closed) return; closed = true;
    clearInterval(hb); clearInterval(tx); clearInterval(recheck); clearInterval(meter);
    unsigs && unsigs(); unplayers && unplayers();
    for (const uid of [...peers.keys()]) closePeer(uid);
    store.removePlayer();
  };
  addEventListener('pagehide', leave);

  return {
    remote, peers,
    get rows() { return rows.length; },
    get level() { return level; },
    get micOn() { return micOn; },
    setMic, stage, setStageEC, presence, mixAudio, leave, ctx,
    get staging() { return stageOn; },
    // 설정: 사람들 목소리 크기, 내 목소리 크기, 마이크 장치(바뀌면 켜져 있던 마이크를 다시 연다)
    async setAudio({ voice, micVol: mv, micId: id }) {
      if (voice != null) voiceVol = voice;
      if (mv != null) { micVol = mv; if (micGain) micGain.gain.value = mv; }
      if (id != null && id !== micId) {
        micId = id;
        if (mic) { const was = micOn; dropMic(); micOn = false; if (was || stageOn) await setMic(true); }
      }
    },
    // 믿을 수 있는 채널로 한 사람에게 / 연결된 모두에게
    send(uid, msg) { const p = peers.get(uid); if (!p || !p.rc || p.rc.readyState !== 'open') return false; try { p.rc.send(JSON.stringify(msg)); return true; } catch { return false; } },
    broadcast(msg) { const j = JSON.stringify(msg); for (const p of peers.values()) if (p.rc && p.rc.readyState === 'open') { try { p.rc.send(j); } catch {} } },
    ready(uid) { const p = peers.get(uid); return !!(p && p.rc && p.rc.readyState === 'open'); },
  };
}
