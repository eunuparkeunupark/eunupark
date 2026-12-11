// 공원 고양이: 모두에게 같은 고양이. 접속자 중 uid 가 가장 작은 사람(호스트)이 움직이고 0.5초마다 상태를 P2P 로 보낸다.
// 호스트 상태가 3초 넘게 안 오면(연결이 안 된 경우) 각자 움직인다.
//  · Hit: 앞에 있으면 움찔 뛰고 "하악" 하고 잠깐 달아난다
//  · Shift(가까울 때): 참치캔을 따서 바닥에 놓아 준다 → 고양이가 와서 먹고, 다 먹으면 "냐옹"
// 소리는 파일 없이 Web Audio 로 만든다(거리 따라 작아진다).
import * as THREE from 'three';
import { C, mk, lit, at, textTexture } from './gfx.js';

const HOME = { x0: -30, x1: -2, z0: 6, z1: 30 };
export const CAT_FEED_R = 1.8;
export const CAT_HIT_R = 1.4;

let AC = null;
const ac = () => { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch { AC = null; } return AC; };
function meow(vol, pitch = 1) {
  const a = ac(); if (!a || vol <= 0.01) return;
  const t = a.currentTime, o = a.createOscillator(), f = a.createBiquadFilter(), f2 = a.createBiquadFilter(), g = a.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(520 * pitch, t); o.frequency.linearRampToValueAtTime(820 * pitch, t + 0.16); o.frequency.linearRampToValueAtTime(560 * pitch, t + 0.55);
  f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + 0.18); f.frequency.linearRampToValueAtTime(1100, t + 0.55);
  f2.type = 'lowpass'; f2.frequency.value = 3200;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * vol, t + 0.06); g.gain.setValueAtTime(0.22 * vol, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(f).connect(f2).connect(g).connect(a.destination); o.start(t); o.stop(t + 0.62);
}
function hiss(vol) {
  const a = ac(); if (!a || vol <= 0.01) return;
  const t = a.currentTime, n = Math.floor(a.sampleRate * 0.55), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.min(1, i / 800) * (1 - i / n);
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600;
  const g = a.createGain(); g.gain.value = 0.3 * vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
addEventListener('pointerdown', () => ac(), { once: true });

export function makeCan() {
  const g = new THREE.Group();
  const label = new THREE.MeshStandardMaterial({ map: textTexture([{ t: 'TUNA', size: 46, font: 900 }], { w: 256, h: 64, color: '#ffffff', bg: '#1f6fb2' }), roughness: 0.5 });
  const tin = lit('#c9ced4', { flat: false, rough: 0.25 }); tin.metalness = 0.7;
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 20, 1, true), label), 0, 0.025, 0));
  g.add(at(mk(new THREE.CylinderGeometry(0.075, 0.075, 0.006, 20), tin), 0, 0.003, 0));
  g.add(at(mk(new THREE.CylinderGeometry(0.068, 0.068, 0.004, 20), lit('#e8b9a0', { flat: false, rough: 0.8 })), 0, 0.04, 0)); // 참치
  const lid = new THREE.Group(); lid.position.set(0, 0.05, -0.075); g.add(lid);
  lid.add(at(mk(new THREE.CylinderGeometry(0.075, 0.075, 0.006, 20), tin), 0, 0, 0.075));
  lid.add(at(mk(new THREE.TorusGeometry(0.02, 0.005, 6, 12).rotateX(Math.PI / 2), tin), 0, 0.006, 0.12));
  g.userData.lid = lid;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function makeCatMesh() {
  const g = new THREE.Group(), lift = new THREE.Group(); g.add(lift);
  const orange = lit(C.cat, { flat: false, rough: 0.7 }), dark = lit(C.catDark, { flat: false });
  const body = mk(new THREE.SphereGeometry(1, 20, 14), orange); body.scale.set(0.42, 0.34, 0.62); lift.add(at(body, 0, 0.42, 0));
  const neck = new THREE.Group(); neck.position.set(0, 0.62, 0.4); lift.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.16, 0.1); neck.add(head);
  const hm = mk(new THREE.SphereGeometry(0.36, 20, 14), orange); hm.scale.set(1.15, 0.92, 0.95); head.add(hm);
  for (const s of [-1, 1]) { const ear = mk(new THREE.ConeGeometry(0.12, 0.22, 4), dark); ear.rotation.z = -s * 0.25; head.add(at(ear, s * 0.22, 0.35, -0.02)); }
  const faceMat = (t) => new THREE.MeshStandardMaterial({ map: textTexture([{ t, size: 110, font: 700 }], { w: 256, h: 160, color: '#3a2412' }), transparent: true, roughness: 0.8 });
  const faces = { calm: faceMat('^ ^'), happy: faceMat('> <'), mad: faceMat('` ´') };
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), faces.calm); head.add(at(face, 0, 0.0, 0.345));
  for (const s of [-1, 1]) { const paw = mk(new THREE.SphereGeometry(0.11, 10, 8), orange); lift.add(at(paw, s * 0.22, 0.09, 0.32)); lift.add(at(paw.clone(), s * 0.22, 0.09, -0.32)); }
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.55); lift.add(tail);
  tail.add(at(mk(new THREE.CylinderGeometry(0.06, 0.08, 0.7, 8), orange), 0, 0.35, 0));
  return { g, lift, neck, head, tail, face, faces };
}

// ctx: { scene, busy(x,z,m), me, net, remoteIds() }
export function createCat({ scene, busy, me, net, remoteIds }) {
  const m = makeCatMesh(); scene.add(m.g);
  const can = makeCan(); can.visible = false; scene.add(can);
  // S: 시뮬레이션 상태(호스트이거나 혼자일 때 움직임), V: 그려지는 위치(받은 상태로 보간)
  const S = { x: -14, z: 22, h: 0, tx: -14, tz: 22, wait: 2, mode: 'idle', modeT: 0, can: null, flee: { x: 0, z: 0 } };
  const V = { x: S.x, z: S.z, h: 0 };
  let lastRx = -1e9, sendT = 0, phase = 0, hop = 0, prevMode = 'idle', meowT = 6 + Math.random() * 6, myX = 0, myZ = 0;
  const vol = (x, z) => Math.max(0, Math.min(1, 1.1 - Math.hypot(x - myX, z - myZ) / 26));
  const isHost = () => { for (const id of remoteIds()) if (id < me.uid && net.ready(id)) return false; return true; };
  const following = () => !isHost() && performance.now() - lastRx < 3000;

  function pickWander() {
    let x, z, k = 0;
    do { x = HOME.x0 + Math.random() * (HOME.x1 - HOME.x0); z = HOME.z0 + Math.random() * (HOME.z1 - HOME.z0); } while (busy(x, z, 0.3) && k++ < 20);
    S.tx = x; S.tz = z;
  }
  function setMode(mode, t = 0) { S.mode = mode; S.modeT = t; }

  // 이벤트(누가 했든 모두에게 같은 효과)
  function applyEvent(e) {
    if (e.a === 'hit') {
      hop = 0.35; hiss(vol(S.x, S.z));
      const dx = V.x - e.x, dz = V.z - e.z, d = Math.hypot(dx, dz) || 1;
      S.flee = { x: dx / d, z: dz / d }; setMode('flee', 2); if (S.can) S.can = null;
    } else if (e.a === 'feed') {
      S.can = { x: e.x, z: e.z }; setMode('toCan', 6);
    }
  }
  function sendEvent(e) { applyEvent(e); net.broadcast({ t: 'catE', ...e }); }

  function sim(dt) {
    S.modeT -= dt;
    let sp = 0;
    if (S.mode === 'flee') {
      sp = 3.4; const nx = S.x + S.flee.x * sp * dt, nz = S.z + S.flee.z * sp * dt;
      if (!busy(nx, nz, 0)) { S.x = nx; S.z = nz; } else S.flee = { x: -S.flee.z, z: S.flee.x };
      S.h = Math.atan2(S.flee.x, S.flee.z);
      if (S.modeT <= 0) { setMode('idle'); S.wait = 1.5; pickWander(); }
    } else if (S.mode === 'toCan' && S.can) {
      const tx = S.can.x, tz = S.can.z - 0, dx = tx - S.x, dz = tz - S.z, d = Math.hypot(dx, dz);
      if (d > 0.55) { sp = 1.6; S.x += (dx / d) * sp * dt; S.z += (dz / d) * sp * dt; S.h = Math.atan2(dx, dz); }
      else setMode('eat', 4);
      if (S.modeT <= 0 && S.mode === 'toCan') { S.can = null; setMode('idle'); }
    } else if (S.mode === 'eat') {
      if (S.modeT <= 0) { S.can = null; setMode('happy', 1.2); }
    } else if (S.mode === 'happy') {
      if (S.modeT <= 0) { setMode('idle'); S.wait = 2; }
    } else {
      const dx = S.tx - S.x, dz = S.tz - S.z, d = Math.hypot(dx, dz);
      if (S.wait > 0) S.wait -= dt;
      else if (d < 0.3) { S.wait = 1.5 + Math.random() * 4; pickWander(); }
      else {
        sp = 1.1; S.x += (dx / d) * sp * dt; S.z += (dz / d) * sp * dt;
        const want = Math.atan2(dx, dz); let dh = want - S.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); S.h += dh * Math.min(1, dt * 5);
      }
    }
    return sp;
  }

  return {
    get pos() { return V; },
    get mode() { return S.mode; },
    get busy() { return S.mode === 'toCan' || S.mode === 'eat'; },
    dist(x, z) { return Math.hypot(V.x - x, V.z - z); },
    // 앞(1.4m, ±60°)에 있으면 때린다
    tryHit(x, z, ry) {
      const dx = V.x - x, dz = V.z - z, d = Math.hypot(dx, dz);
      if (d > CAT_HIT_R) return false;
      let a = Math.atan2(dx, dz) - ry; a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > 1.05) return false;
      sendEvent({ a: 'hit', x, z }); return true;
    },
    // 캔을 놓는다(내 앞 0.6m)
    feed(x, z, ry) { sendEvent({ a: 'feed', x: x + Math.sin(ry) * 0.6, z: z + Math.cos(ry) * 0.6 }); },
    onMessage(uid, msg) {
      if (msg.t === 'catE') applyEvent(msg);
      else if (msg.t === 'catS' && uid < me.uid) {
        lastRx = performance.now();
        Object.assign(S, { x: msg.x, z: msg.z, h: msg.h, mode: msg.mode, modeT: msg.mt, can: msg.can || null });
      }
    },
    update(t, dt, px, pz) {
      myX = px; myZ = pz;
      const follow = following();
      let sp = 0;
      if (!follow) sp = sim(dt);
      else sp = S.mode === 'flee' ? 3.4 : S.mode === 'toCan' || (S.mode === 'idle' && Math.hypot(V.x - S.x, V.z - S.z) > 0.1) ? 1.4 : 0;
      if (!follow && isHost() && (sendT -= dt) <= 0) { sendT = 0.5; net.broadcast({ t: 'catS', x: +S.x.toFixed(2), z: +S.z.toFixed(2), h: +S.h.toFixed(2), mode: S.mode, mt: +S.modeT.toFixed(2), can: S.can }); }
      // 그리기(보간)
      const k = follow ? Math.min(1, dt * 4) : 1;
      V.x += (S.x - V.x) * k; V.z += (S.z - V.z) * k;
      let dh = S.h - V.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); V.h += dh * (follow ? Math.min(1, dt * 6) : 1);
      const moving = sp > 0.1;
      phase += dt * (moving ? 4 + sp * 3 : 2);
      hop = Math.max(0, hop - dt);
      m.g.position.set(V.x, 0, V.z); m.g.rotation.y = V.h;
      m.lift.position.y = (moving ? Math.abs(Math.sin(phase)) * 0.05 : 0) + Math.sin((hop / 0.35) * Math.PI) * 0.35;
      // 고개: 먹을 때 까딱, 아니면 가까운 사람 쪽
      if (S.mode === 'eat') { m.neck.rotation.x = 0.55 + Math.abs(Math.sin(t * 7)) * 0.25; m.head.rotation.y = 0; }
      else {
        m.neck.rotation.x += (0 - m.neck.rotation.x) * Math.min(1, dt * 6);
        let a = Math.atan2(px - V.x, pz - V.z) - V.h; a = Math.atan2(Math.sin(a), Math.cos(a));
        const want = Math.hypot(px - V.x, pz - V.z) < 9 ? Math.max(-1.1, Math.min(1.1, a)) : 0;
        m.head.rotation.y += (want - m.head.rotation.y) * Math.min(1, dt * 4);
      }
      const happy = S.mode === 'eat' || S.mode === 'happy' || S.mode === 'toCan';
      m.face.material = S.mode === 'flee' ? m.faces.mad : happy ? m.faces.happy : m.faces.calm;
      m.tail.rotation.x = happy ? -0.15 + Math.sin(t * 6) * 0.1 : S.mode === 'flee' ? -1.4 : -0.9 + Math.sin(t * 2.2) * 0.25;
      m.tail.rotation.z = Math.sin(t * (happy ? 5 : 1.7)) * 0.4;
      // 캔
      can.visible = !!S.can;
      if (S.can) { can.position.set(S.can.x, 0.02, S.can.z); can.userData.lid.rotation.x = -2.2; }
      // 소리: 다 먹으면 냐옹, 가끔 혼자 냐옹
      if (prevMode === 'eat' && S.mode !== 'eat' && S.mode !== 'flee') meow(vol(V.x, V.z), 1.1);
      prevMode = S.mode;
      if ((meowT -= dt) <= 0) { meowT = 12 + Math.random() * 14; if (Math.hypot(px - V.x, pz - V.z) < 6) meow(vol(V.x, V.z) * 0.7, 0.95 + Math.random() * 0.2); }
    },
  };
}
