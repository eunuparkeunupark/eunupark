// EP World 2D(light/) 네트워크·목소리. apps/world/js/net.js 를 옮겨 3D 전용(공연·자전거·그네…)을 뺀 것.
//  · 접속자 목록: lightworld_players/{uid} (10초마다 갱신, 35초 지나면 나간 것으로 본다).
//  · 실시간 위치·목소리 크기: WebRTC mesh P2P 데이터 채널. 신호는 lightworld_signals.
//  · 음성: 같은 연결의 오디오 트랙(Opus 64kbps·FEC, RNNoise + 게이트 + 컴프 + 리미터). 멀수록 작게(mixAudio).
//  · 릴레이: P2P 가 6초 넘게 안 열리면 Realtime Database(lightworld_rt)로 상태·메시지.
//  · 좌표: x = 맵 가로(px), z = 맵 세로(px).
import { parsePeer } from '../../wae/wae-peer.js';
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const FRESH_MS = 35000;
export const NEAR = 80, FAR = 540; // 목소리가 들리는 거리(px, 1m = 20px: 4m 까지 1, 27m 에서 0 — EP World 와 비슷)
export const hearK = (d) => { const t = Math.max(0, Math.min(1, (d - NEAR) / (FAR - NEAR))); return (1 - t) * (1 - t) * (1 + 2 * t); }; // smoothstep 반대
// 접속 표시 행이 살아 있는지: 그 사람 ts 가 마지막으로 바뀐 때를 내 시계로 잰다(기기마다 시계가 달라도 같은 공원으로 보이게).
// 처음 본 행만 ts 로 추정하고, 오래돼 보여도 다음 갱신(10초)에 ts 가 바뀌면 바로 살아 있음. live(rows, now) → (row) => bool
export function liveTracker() {
  const seen = new Map(); // uid → { ts, at }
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
const NOP2P = typeof location !== 'undefined' && /[?&]nop2p\b/.test(location.search); // 시험용: P2P 데이터 채널을 안 쓴 것처럼(릴레이 시험)
const sid = () => Math.random().toString(36).slice(2, 10);

// ── 보간 버퍼: 받은 위치를 보낸 시각(ts, 보낸 쪽 시계)과 함께 쌓는다. 시계 차이 + 가장 빠른 도착을 off 로 맞춰
// 내 시계로 옮기고, 그릴 때는 (최근 샘플 간격 최대 + 가장 늦게 온 정도)만큼 늦춘 시점을 두 샘플 사이로 잇는다.
export function addSample(r, now, ts) {
  const b = r.buf || (r.buf = []);
  if (!Number.isFinite(ts)) ts = now;
  const lag = now - ts, L = r.lags || (r.lags = []);
  L.push(lag); if (L.length > 30) L.shift();
  r.off = Math.min(...L); // 보낸 시각 + off = 가장 빨리 왔을 때의 도착 시각
  const t = ts + r.off, last = b[b.length - 1];
  if (last && t <= last.t) { if (t < last.t - 1000) b.length = 0; else return; } // 순서가 뒤바뀐 것은 버림(시계가 크게 바뀌면 새로)
  if (last) { const G = r.gaps || (r.gaps = []); const g = t - last.t; if (g < 700) { G.push(g); if (G.length > 12) G.shift(); } }
  b.push({ t, x: r.x, y: r.y, z: r.z, ry: r.ry });
  if (b.length > 40) b.splice(0, b.length - 40);
  const late = Math.max(...L) - r.off, gmax = r.gaps && r.gaps.length ? Math.max(...r.gaps) : 100;
  r.dl = Math.max(60, Math.min(500, gmax + late + 15));
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// now(ms) 에 그릴 자리. 버퍼가 없으면(접속 표시로만 받는 사람) null
export function sample(r, now, out) {
  const b = r.buf; if (!b || !b.length) return null;
  const T = now - (r.dl || 150); // 늦춰 그리는 시간 = 최근 받은 간격 중 가장 긴 것 + 30ms
  const n = b.length; let a = b[n - 1];
  if (T >= a.t) { // 다음 샘플이 늦음: 마지막 속도로 0.25초까지만 앞으로
    const q = b[n - 2], e = Math.min(0.25, (T - a.t) / 1000), d = q ? (a.t - q.t) / 1000 : 0;
    out.x = a.x; out.y = a.y; out.z = a.z; out.ry = a.ry;
    if (q && d > 0.02 && d < 0.5) { out.x += ((a.x - q.x) / d) * e; out.z += ((a.z - q.z) / d) * e; }
    return out;
  }
  if (n < 2) { out.x = a.x; out.y = a.y; out.z = a.z; out.ry = a.ry; return out; }
  let i = n - 2; while (i > 0 && b[i].t > T) i--;
  a = b[i]; const c = b[i + 1];
  if (T <= a.t) { out.x = a.x; out.y = a.y; out.z = a.z; out.ry = a.ry; return out; }
  const k = (T - a.t) / Math.max(1, c.t - a.t);
  out.x = a.x + (c.x - a.x) * k; out.y = a.y + (c.y - a.y) * k; out.z = a.z + (c.z - a.z) * k; out.ry = a.ry + wrapA(c.ry - a.ry) * k;
  if (i > 2) b.splice(0, i - 2);
  return out;
}

export function createNet({ store, getState, onChange, onMessage }) {
  const me = store.me;
  const sess = sid();
  const peers = new Map(); // uid → peer
  const tries = new Map(); // uid → 다시 만든 횟수(실패가 이어지면 점점 늦게 다시 한다)
  const remote = new Map(); // uid → {name, handle, x, y, z, ry, sit, hit, lvl(보낸 쪽이 잰 목소리), heard(내가 받은 소리로 잰 목소리), at(받은 시각), p2p}
  const relay = store.relay || null; let rtOn = false; // 릴레이(store.relay)가 켜졌는지
  const p2pOpen = (uid) => { const p = peers.get(uid); return !NOP2P && !!(p && p.dc && p.dc.readyState === 'open'); };
  const rcOpen = (p) => !NOP2P && !!(p && p.rc && p.rc.readyState === 'open');
  const viaRelay = (uid) => rtOn && !p2pOpen(uid) && Date.now() - (remote.get(uid)?.rt || 0) < 4000; // 상대도 릴레이에 상태를 쓰고 있다
  let rows = [], mic = null, micOn = false, actx = null, meter = null, level = 0, closed = false;
  const changed = () => onChange && onChange();

  // ── 신호 ──
  let seq = 0;
  // Opus 설정(디스코드처럼): 패킷 손실 복구 FEC 켬, 묵음 끊기(DTX) 끔, 모노, 48kHz, 받는 쪽 최대 128kbps(실제 크기는 setParameters 가 64k 로)
  //  보내는 SDP 와 받은 SDP 둘 다 고쳐서 상대가 옛 코드여도 같은 설정이 된다
  function tuneOpus(sdp) {
    if (typeof sdp !== 'string') return sdp;
    const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i); if (!m) return sdp;
    const pt = m[1], want = { minptime: '10', useinbandfec: '1', usedtx: '0', stereo: '0', 'sprop-stereo': '0', maxaveragebitrate: '128000', maxplaybackrate: '48000', 'sprop-maxcapturerate': '48000', cbr: '0' };
    const re = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
    const line = (o) => `a=fmtp:${pt} ` + Object.entries(o).map(([k, v]) => `${k}=${v}`).join(';');
    if (re.test(sdp)) return sdp.replace(re, (_, q) => { const o = {}; for (const kv of q.split(';')) { const [k, v] = kv.trim().split('='); if (k) o[k] = v; } return line(Object.assign(o, want)); });
    return sdp.replace(m[0], `${m[0]}\r\n${line(want)}`);
  }
  const tuneDesc = (d) => (d && d.sdp ? { type: d.type, sdp: tuneOpus(d.sdp) } : d);
  const send = (p, data) => store.sendSignal(p.uid, { ...data, ...(data.desc ? { desc: tuneDesc(data.desc) } : {}), sess, to: p.sess, n: ++seq }).catch((e) => console.warn('lightworld signal', e));

  function makePeer(uid, remoteSess) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { uid, sess: remoteSess, pc, polite: me.uid < uid, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), iceWait: [], els: [], dc: null, born: Date.now(), patience: Math.min(120000, (9000 + Math.random() * 6000) * 2 ** (tries.get(uid) || 0)) };
    p.tx = pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (sending()) p.tx.sender.replaceTrack(outTrack()).catch(() => {});
    bitrate(p);
    p.dc = pc.createDataChannel('s', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    p.dc.onmessage = (e) => { if (NOP2P) return; let m; try { m = parsePeer(e.data); } catch { return; } onState(uid, m, true); };
    p.dc.onopen = () => { tries.delete(uid); changed(); }; p.dc.onclose = changed;
    // 놓치면 안 되는 메시지는 순서 있고 다시 보내 주는 채널로
    p.rc = pc.createDataChannel('r', { negotiated: true, id: 1 });
    p.rc.onmessage = (e) => { if (NOP2P) return; let m; try { m = parsePeer(e.data); } catch { return; } onMessage && onMessage(uid, m); };
    pc.onnegotiationneeded = async () => {
      // 처음 제안은 uid 큰 쪽만 한다(양쪽이 동시에 제안하면 한쪽을 버리고 다시 하느라 Firestore 왕복만큼 늦어진다)
      if (p.polite && !pc.remoteDescription) return;
      try { p.makingOffer = true; await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
      catch (e) { console.warn('lightworld offer', e); } finally { p.makingOffer = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) send(p, { type: 'ice', candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track, receiver }) => {
      if (track.kind !== 'audio') return;
      // 받는 쪽 지터 버퍼를 조금 넉넉히(80ms): 네트워크가 잠깐 출렁여도 소리가 뚝뚝 끊기거나 깨지지 않게
      try { if ('jitterBufferTarget' in receiver) receiver.jitterBufferTarget = 80; else if ('playoutDelayHint' in receiver) receiver.playoutDelayHint = 0.08; } catch {}
      const ms = new MediaStream([track]);
      const el = new Audio(); el.autoplay = true; el.srcObject = ms; el.volume = 0;
      el.play().catch(() => {}); p.els.push(el);
      // 받은 목소리 크기를 내 쪽에서도 잰다(데이터 채널로 오는 lvl 이 끊기거나 상대 쪽 측정이 멈춰도 머리가 움직이게)
      try { const c = ctx(); p.src = c.createMediaStreamSource(ms); p.an = c.createAnalyser(); p.an.fftSize = 512; p.src.connect(p.an); } catch {}
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce?.(); if (pc.connectionState === 'connected') bitrate(p); changed(); };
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
    p.chain = p.chain.then(() => handle(p, d)).catch((e) => console.warn('lightworld signal handle', e));
  }
  async function handle(p, d) {
    const pc = p.pc;
    if (d.type === 'sdp') {
      const desc = tuneDesc(d.desc);
      const collision = desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(desc);
      for (const c of p.iceWait.splice(0)) { try { await pc.addIceCandidate(c); } catch (e) { console.warn('lightworld ice', e); } }
      if (desc.type === 'offer') { await pc.setLocalDescription(); send(p, { type: 'sdp', desc: pc.localDescription.toJSON() }); }
    } else if (d.type === 'ice') {
      if (!pc.remoteDescription) { p.iceWait.push(d.candidate); return; } // SDP 보다 먼저 온 후보는 기다렸다가
      try { await pc.addIceCandidate(d.candidate); } catch (e) { if (!p.ignoreOffer) console.warn('lightworld ice', e); }
    }
  }

  // ── 상태 ──
  function onState(uid, m, p2p, via) {
    const r = remote.get(uid) || { x: 0, y: 0, z: 0, ry: 0 };
    if (via === 'relay') { if (p2pOpen(uid)) return; r.rt = Date.now(); } // P2P 가 열려 있으면 릴레이로 온 것은 버린다
    if (!p2p && r.p2p && Date.now() - r.at < 3000) { // P2P 로 받고 있으면 접속 표시 행은 이름만 쓴다
      Object.assign(r, { name: m.name ?? r.name, handle: m.handle ?? r.handle });
      remote.set(uid, r); return;
    }
    Object.assign(r, {
      name: m.name ?? r.name, handle: m.handle ?? r.handle,
      x: +m.x || 0, y: 0, z: +m.z || 0, ry: +m.ry || 0,
      lvl: Math.max(0, Math.min(1, +m.lvl || 0)), moving: !!m.mv, at: Date.now(), p2p,
      sit: p2p && typeof m.st === 'string' ? m.st.slice(0, 24) : null, // 앉은 자리(벤치·의자 id, P2P 로만)
      gp: p2p ? Math.max(0, Math.min(4, m.gp | 0)) : 0, // 0 서기·1 땅에 앉기·2 눕기·3 날아감·4 쓰러짐
      sa: p2p && Number.isFinite(+m.sa) ? Math.max(-40, Math.min(40, +m.sa)) : 0, // 그네·흔들의자 각(rad)
      bk: p2p && Number.isInteger(m.bk) && m.bk >= 0 && m.bk < 200 ? m.bk : null, // 탄 자전거 번호
      sr: p2p && Number.isFinite(+m.sr) ? Math.max(-1, Math.min(1, +m.sr)) : 0, // 자전거 핸들
      ah: p2p && Number.isFinite(+m.ah) ? Math.max(0, Math.min(20, +m.ah)) : 0, // 공중 높이(m)
      wt: p2p ? Math.max(0, Math.min(2, m.wt | 0)) : 0, // 물 안: 1 연못 수영·2 분수
      wet: p2p && m.wet ? 1 : 0, sh: p2p && m.sh ? 1 : 0, // 젖음·털기
      em: p2p && typeof m.em === 'string' && /^[a-z]{2,10}$/.test(m.em) ? m.em : null, // 이모트·댄스·동작(emote.js)
      hd: p2p && typeof m.hd === 'string' && /^[a-z]{2,8}\d?$/.test(m.hd) ? m.hd : null, // 든 과일(fruit.js) + 먹은 입
      via: p2p ? via || 'p2p' : 'presence',
    });
    if (p2p) addSample(r, r.at, +m.ts); else r.buf = null;
    remote.set(uid, r);
  }
  const live = liveTracker();
  function setRows(list) {
    rows = list;
    const now = Date.now();
    const alive = live(list, now);
    const fresh = list.filter((r) => r.id !== me.uid && alive(r));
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
    // P2P 가 6초 넘게 안 열린 사람이 있으면 릴레이를 켠다(한 번 켜면 계속)
    if (relay && !rtOn && !closed && fresh.some((r) => { const q = peers.get(r.id); return !p2pOpen(r.id) && (!q || now - q.born > 6000); })) startRelay();
    changed();
  }

  const presence = (extra) => {
    if (closed) return Promise.resolve();
    const s = getState();
    return store.setPlayer({ sess, name: me.name || '', handle: me.handle || '', photo: me.photo || '', x: round(s.x), z: round(s.z), ry: round(s.ry), ...(extra || {}) }).catch((e) => console.warn('lightworld presence', e));
  };
  const round = (v) => Math.round((+v || 0) * 100) / 100;

  // ── 릴레이(Realtime Database): 상태·메시지 ──
  let rtStarting = false, rtRetry = 0;
  function startRelay() {
    if (rtOn || rtStarting || Date.now() < rtRetry) return; rtStarting = true;
    relay.start().then((ok) => {
      rtStarting = false; if (!ok) rtRetry = Date.now() + 120000; // DB 가 없거나 막히면 2분 뒤에 다시
      if (!ok || closed) return;
      rtOn = true;
      relay.states((uid, j) => { if (uid === me.uid) return; let m; try { m = parsePeer(j); } catch { return; } if (remote.has(uid)) onState(uid, m, true, 'relay'); });
      relay.inbox((uid, j) => { let m; try { m = parsePeer(j); } catch { return; } onMessage && onMessage(uid, m); });
      changed();
    }).catch(() => { rtStarting = false; });
  }
  const needRelay = () => { if (!rtOn) return false; for (const uid of remote.keys()) if (!p2pOpen(uid)) return true; return false; };

  // 데이터 채널로 내 상태를 초당 10번(가만히 있으면 1초에 한 번)
  let lastSent = '', lastAt = 0, tick = 0;
  const tx = setInterval(() => {
    const s = getState();
    if (tick++ % 2) return;
    const m = { ts: 0, x: round(s.x), y: 0, z: round(s.z), ry: round(s.ry), mv: s.moving ? 1 : 0, lvl: Math.round(level * 20) / 20, ...(s.sit ? { st: String(s.sit).slice(0, 24) } : {}), ...(s.gp ? { gp: s.gp | 0 } : {}), ...(s.sa ? { sa: Math.round(s.sa * 100) / 100 } : {}), ...(s.ah ? { ah: Math.round(s.ah * 100) / 100 } : {}), ...(s.bike != null ? { bk: s.bike | 0, sr: Math.round((s.steer || 0) * 100) / 100 } : {}),
      ...(s.water ? { wt: s.water === 'pond' ? 1 : 2 } : {}), ...(s.wet ? { wet: 1 } : {}), ...(s.shakeT > 0 ? { sh: 1 } : {}), ...(s.em ? { em: s.em } : {}), ...(s.hd ? { hd: s.hd + (s.bites || '') } : {}) };
    let j = JSON.stringify(m), now = Date.now();
    if (j === lastSent && now - lastAt < 1000) return;
    lastSent = j; lastAt = now;
    m.ts = now; j = JSON.stringify(m); // 보낸 시각(받는 쪽 보간용). 같은지 비교는 ts 0 으로
    for (const p of peers.values()) if (!NOP2P && p.dc && p.dc.readyState === 'open') { try { p.dc.send(j); } catch {} }
    if (needRelay()) relay.put(j);
  }, 50);

  // ── 마이크 + 목소리 크기(내 것, 그리고 받은 다른 사람들 것) ──
  // AudioContext 는 사용자 동작 안에서 만들고 깨워야 한다(Safari·iOS 는 await 뒤에 만들면 멈춘 채라 크기가 늘 0)
  function ctx() {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; try { actx = new AC({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { actx = new AC(); } } // 48kHz: 마이크·Opus 와 같은 빠르기라 다시 샘플링하지 않음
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
  // 내 목소리: 마이크 → 다듬기(voiceChain) → 크기(GainNode) → 보내는 트랙
  let micSrc = null, micGain = null, micDest = null, micVol = 1, micId = '', voiceVol = 1, nr = 1;
  const sending = () => micOn;
  const outTrack = () => (micDest && micDest.stream.getAudioTracks()[0]) || (mic && mic.getAudioTracks()[0]) || null;
  function ensureDest() {
    const c = ctx();
    if (!micDest) micDest = c.createMediaStreamDestination();
    if (!micGain) { micGain = c.createGain(); micGain.gain.value = micVol; }
  }
  // 목소리 길: micGain → micDest
  function wire() {
    if (!micGain || !micDest) return;
    try { micGain.disconnect(); } catch {}
    micGain.connect(micDest);
  }
  // 보내는 목소리 처리: 고역 통과 90Hz(웅웅·책상 울림) → 부드러운 게이트(voice-worklet.js, 잡음 줄이기 단계)
  //   → 컴프레서(작은 말·큰 말 크기 맞춤) → 보정 → 리미터(찢어짐 방지). 단계 nr: 0 끄기(게이트 없음) · 1 보통(-10dB) · 2 강하게(-20dB)
  let wkLoaded = null, vc = null;
  const NR = [null, { floorDb: -12, openDb: 4, closeDb: 2.5, holdS: 0.45, loud: -36 }, { floorDb: -26, openDb: 6, closeDb: 3.5, holdS: 0.35, loud: -32 }];
  // RNNoise(신경망 잡음 제거, Jitsi 등이 쓰는 것, vendor/rnnoise): 키보드·팬·에어컨·길거리 소리를 말소리와 갈라 지운다. 48kHz 에서만.
  //  켜지면 브라우저 잡음 억제는 끈다(둘을 겹치면 목소리가 물먹은 듯 뭉개짐)
  let rnP = null;
  const simdOK = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
  function prepRn(c) {
    if (!c || c.sampleRate !== 48000 || !c.audioWorklet || typeof WebAssembly === 'undefined') return Promise.resolve(null);
    return (rnP ||= Promise.all([
      fetch(new URL(`../../vendor/rnnoise/${simdOK() ? 'rnnoise_simd' : 'rnnoise'}.wasm`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)),
      c.audioWorklet.addModule(new URL('../../vendor/rnnoise/workletProcessor.js', import.meta.url).href),
    ]).then(([b]) => b).catch((e) => { console.warn('rnnoise', e); return null; }));
  }
  async function voiceChain(c, src, rnBin) {
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
    // 브라우저 자동 크기(AGC)가 이미 크기를 맞추므로 컴프레서는 살짝만(세게 누르면 숨소리·잡음까지 끌어올려 펌핑)
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.knee.value = 10; comp.ratio.value = 2.2; comp.attack.value = 0.005; comp.release.value = 0.25;
    const mk = c.createGain(); mk.gain.value = 1.25;
    let rn = null;
    if (rnBin) { try { rn = new AudioWorkletNode(c, '@sapphi-red/web-noise-suppressor/rnnoise', { processorOptions: { maxChannels: 1, wasmBinary: rnBin.slice(0) }, channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }); } catch (e) { console.warn('rnnoise node', e); rn = null; } }
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    let gate = null;
    if (NR[nr] && c.audioWorklet) {
      try { wkLoaded ||= c.audioWorklet.addModule(new URL('./voice-worklet.js', import.meta.url).href); await wkLoaded;
        gate = new AudioWorkletNode(c, 'voice-gate', { processorOptions: NR[nr], channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
        gate.port.onmessage = (e) => { if (vc) vc.st = e.data; };
      } catch (e) { console.warn('voice gate', e); wkLoaded = null; gate = null; }
    }
    src.connect(hp); let t = hp; if (rn) { hp.connect(rn); t = rn; } if (gate) { t.connect(gate); t = gate; }
    t.connect(comp); comp.connect(mk); mk.connect(lim);
    vc = { hp, rn, gate, comp, mk, lim, st: null };
    return lim;
  }
  function dropMic() {
    if (!mic) return;
    if (vc) { for (const k of ['hp', 'rn', 'gate', 'comp', 'mk', 'lim']) try { vc[k] && vc[k].disconnect(); } catch {} try { vc.rn && vc.rn.port.postMessage('destroy'); } catch {} vc = null; }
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
      // 브라우저 울림 제거 + 자동 크기 + (잡음 줄이기 '끄기'가 아니면) 브라우저 잡음 억제, 모노 48kHz
      const rnBin = nr > 0 ? await prepRn(ctx()) : null;
      const base = { echoCancellation: true, noiseSuppression: nr > 0 && !rnBin, autoGainControl: true, channelCount: 1, sampleRate: 48000 };
      const audio = { ...base, ...(micId ? { deviceId: { exact: micId } } : {}) };
      try { mic = await navigator.mediaDevices.getUserMedia({ audio }); }
      catch {
        if (!micId) { mic = null; return false; }
        try { mic = await navigator.mediaDevices.getUserMedia({ audio: base }); } catch { mic = null; return false; }
      }
      try {
        const c = ctx(); ensureDest(); micSrc = c.createMediaStreamSource(mic);
        micAn = c.createAnalyser(); micAn.fftSize = 512;
        const tail = await voiceChain(c, micSrc, rnBin);
        tail.connect(micAn); tail.connect(micGain); wire();
      } catch { micGain = null; micDest = null; }
    }
    // 끌 때는 마이크 캡처를 아예 닫는다: 열어 두면(트랙만 끈 채) 휴대폰이 '통화 중' 소리 모드로 남아 볼륨 버튼이 통화 볼륨이 된다
    if (!on && mic) dropMic();
    micOn = !!on && !!mic;
    updateSend();
    return micOn;
  }
  // 보내는 음질: 목소리 64kbps(브라우저 기본 약 32kbps 보다 또렷하게), 소리 패킷은 네트워크에서 먼저(priority high)
  function bitrate(p) {
    try {
      const prm = p.tx.sender.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      prm.encodings[0].maxBitrate = 64000; prm.encodings[0].priority = 'high'; prm.encodings[0].networkPriority = 'high';
      p.tx.sender.setParameters(prm).catch(() => {});
    } catch {}
  }
  // 거리 따라 들리는 크기: NEAR px 까지 1, FAR px 에서 0(그 사이는 부드럽게). 브라우저가 자동 재생을 막았으면 첫 터치 때 다시 튼다
  function mixAudio(meX, meZ) {
    for (const [uid, p] of peers) {
      const r = remote.get(uid); if (!r) continue;
      const v = hearK(Math.hypot(r.x - meX, r.z - meZ));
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
    if (rtOn) relay.stop();
    unsigs && unsigs(); unplayers && unplayers();
    for (const uid of [...peers.keys()]) closePeer(uid);
    store.removePlayer();
  };
  addEventListener('pagehide', leave);

  return {
    remote, peers, sample,
    get relayOn() { return rtOn; },
    via(uid) { return p2pOpen(uid) ? 'p2p' : viaRelay(uid) ? 'relay' : 'presence'; },
    get rows() { return rows.length; },
    get level() { return level; },
    get micOn() { return micOn; },
    setMic, presence, mixAudio, leave, ctx,
    // 설정: 사람들 목소리 크기, 내 목소리 크기, 마이크 장치(바뀌면 켜져 있던 마이크를 다시 연다)
    get voice() { return vc ? { gate: !!vc.gate, nr, st: vc.st } : null; }, // 테스트·성능 표시용
    async setAudio({ voice, micVol: mv, micId: id, nr: n }) {
      if (voice != null) voiceVol = voice;
      if (n != null && n !== nr) { nr = n; if (mic) { const was = micOn; dropMic(); micOn = false; if (was) await setMic(true); } }
      if (mv != null) { micVol = mv; if (micGain) micGain.gain.value = mv; }
      if (id != null && id !== micId) {
        micId = id;
        if (mic) { const was = micOn; dropMic(); micOn = false; if (was) await setMic(true); }
      }
    },
    // 믿을 수 있는 채널로 한 사람에게 / 연결된 모두에게
    // P2P 가 안 열린 사람에게는 릴레이로(상대도 릴레이를 쓰고 있을 때)
    send(uid, msg) {
      const p = peers.get(uid);
      if (rcOpen(p)) { try { p.rc.send(JSON.stringify(msg)); return true; } catch { return false; } }
      if (viaRelay(uid)) { relay.send(uid, JSON.stringify(msg)); return true; }
      return false;
    },
    broadcast(msg) {
      const j = JSON.stringify(msg);
      for (const p of peers.values()) if (rcOpen(p)) { try { p.rc.send(j); } catch {} }
      if (rtOn) for (const uid of remote.keys()) if (viaRelay(uid)) relay.send(uid, j);
    },
    ready(uid) { return rcOpen(peers.get(uid)) || viaRelay(uid); },
  };
}
