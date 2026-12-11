// 공원 고양이들: 모두에게 같은 고양이. 마리마다 접속자 중 uid 가 가장 작은 사람(호스트)이 움직이고 0.5초마다 상태를 P2P 로 보낸다.
// 호스트 상태가 3초 넘게 안 오면(연결이 안 된 경우) 각자 움직인다.
//  · 클릭·Hit(앞에 있을 때): 쓰다듬기 → 눈을 감고 꼬리를 세워 흔들며 그르렁, 끝나면 가끔 냐옹
//  · Shift(가까울 때): 참치캔을 따서 바닥에 놓아 준다 → 고양이가 와서 먹고, 다 먹으면 "냐옹"
// 생김새(WAE Design 그림): 둥근 큰 머리·뾰족한 세모 귀·큰 검은 눈·검은 콧수염·타원 몸·동그란 발 4개·굵게 휜 꼬리.
// 무늬: 주황·고등어·젖소·흰 고양이. 소리는 파일 없이 Web Audio 로 만든다(거리 따라 작아진다).
import * as THREE from 'three';
import { mk, lit, at, textTexture } from './gfx.js';

export const CAT_FEED_R = 1.8;
export const CAT_PET_R = 1.7;

const COATS = [
  { name: 'orange', base: '#f0a04b', ear: '#e58e34', belly: '#f7c48a' },
  { name: 'tabby', base: '#9a8f82', ear: '#7d7266', belly: '#d8d0c4', stripe: '#4b4239' },
  { name: 'cow', base: '#f6f4ef', ear: '#1d1d1d', belly: '#ffffff', spots: '#1d1d1d' },
  { name: 'white', base: '#fbfaf7', ear: '#f3d6d6', belly: '#ffffff' },
];
const HOMES = [
  { x: -16, z: 18, r: 13 },
  { x: -58, z: -32, r: 13 },
  { x: 18, z: -36, r: 12 },
  { x: -52, z: 36, r: 12 },
];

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
// 그르렁: 낮은 톱니파를 25Hz 로 떨게 한다
function purr(vol, dur = 3) {
  const a = ac(); if (!a || vol <= 0.01) return;
  const t = a.currentTime, o = a.createOscillator(), lp = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain(), env = a.createGain();
  o.type = 'sawtooth'; o.frequency.value = 48;
  lp.type = 'lowpass'; lp.frequency.value = 380;
  lfo.frequency.value = 25; lg.gain.value = 0.5; g.gain.value = 0.5;
  lfo.connect(lg).connect(g.gain);
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.32 * vol, t + 0.3); env.gain.setValueAtTime(0.32 * vol, t + dur - 0.5); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp).connect(g).connect(env).connect(a.destination);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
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

// 무늬 텍스처(구의 u 방향 = 몸 둘레). 고등어: 세로 줄무늬(옆에서 보면 등에서 배로 내려오는 줄), 젖소: 큰 얼룩
const coatCache = new Map();
function coatMat(coat) {
  if (coatCache.has(coat.name)) return coatCache.get(coat.name);
  let m;
  if (coat.stripe || coat.spots) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = coat.base; x.fillRect(0, 0, 256, 128);
    let seed = coat.name.length * 97 + 13; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    if (coat.stripe) {
      x.strokeStyle = coat.stripe; x.lineCap = 'round';
      for (let i = 0; i < 18; i++) { const u = (i / 18) * 256 + r() * 4; x.lineWidth = 4 + r() * 4; x.beginPath(); x.moveTo(u, 24); x.bezierCurveTo(u + 6, 50, u - 6, 80, u + 2, 98 + r() * 14); x.stroke(); }
      x.fillStyle = coat.belly; x.fillRect(0, 110, 256, 18);
    } else {
      x.fillStyle = coat.spots;
      for (let i = 0; i < 9; i++) { const cx = r() * 256, cy = 10 + r() * 90, rr = 12 + r() * 20; x.beginPath(); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, q = rr * (0.7 + r() * 0.5); x.lineTo(cx + Math.cos(a) * q * 1.3, cy + Math.sin(a) * q); } x.fill(); }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
  } else m = lit(coat.base, { flat: false, rough: 0.75 });
  coatCache.set(coat.name, m); return m;
}

// 큰 검은 눈(+작은 흰 반짝임)과 검은 콧수염. 나비·애벌레·벌도 같이 쓴다(critters.js)
const eyeMat = lit('#151515', { flat: false, rough: 0.3 }), shineMat = lit('#ffffff', { flat: false, emissive: '#ffffff' });
export function addFace(head, { r = 0.07, gap = 0.1, y = 0.03, z = 0.3, mus = 1 } = {}) {
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * gap, y, z); head.add(e);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), eyeMat); ball.scale.set(0.85, 1.1, 0.45); e.add(ball);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 8, 6), shineMat); sh.position.set(r * 0.25, r * 0.4, r * 0.4); e.add(sh);
    eyes.push(e);
  }
  // 콧수염: 납작한 타원 둘을 V 자로(그림처럼 가운데가 붙은 팔자 수염)
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), eyeMat);
    m.scale.set(r * 1.25 * mus, r * 0.42 * mus, r * 0.3); m.rotation.z = s * 0.38;
    m.position.set(s * r * 1.05 * mus, y - r * 1.85, z - r * 0.05); head.add(m);
  }
  return eyes;
}

function makeCatMesh(coat) {
  const g = new THREE.Group(), lift = new THREE.Group(); g.add(lift);
  const fur = coatMat(coat), earM = lit(coat.ear, { flat: false, rough: 0.7 }), pawM = lit(coat.name === 'cow' ? '#ffffff' : coat.base, { flat: false, rough: 0.75 });
  const body = mk(new THREE.SphereGeometry(1, 24, 16), fur); body.scale.set(0.36, 0.33, 0.56); lift.add(at(body, 0, 0.4, 0));
  const neck = new THREE.Group(); neck.position.set(0, 0.62, 0.36); lift.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.2, 0.12); neck.add(head);
  const hm = mk(new THREE.SphereGeometry(0.38, 24, 16), fur); hm.scale.set(0.95, 1.12, 0.95); hm.rotation.z = Math.PI / 2; head.add(hm); // 무늬의 극을 귀 옆으로
  // 세모 귀: 납작한 삼각뿔
  for (const s of [-1, 1]) {
    const ear = mk(new THREE.ConeGeometry(0.15, 0.3, 3), earM); ear.scale.z = 0.45; ear.rotation.z = -s * 0.32;
    head.add(at(ear, s * 0.23, 0.36, -0.02));
  }
  const eyes = addFace(head, { r: 0.085, gap: 0.14, y: 0.04, z: 0.33, mus: 1 });
  for (const s of [-1, 1]) { const paw = mk(new THREE.SphereGeometry(0.11, 12, 8), pawM); paw.scale.y = 0.75; lift.add(at(paw, s * 0.2, 0.08, 0.3)); lift.add(at(paw.clone(), s * 0.2, 0.08, -0.3)); }
  // 굵게 휜 꼬리(뒤에서 위로 말려 올라감)
  const tail = new THREE.Group(); tail.position.set(0, 0.42, -0.5); lift.add(tail);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.12, -0.22), new THREE.Vector3(0.14, 0.4, -0.28), new THREE.Vector3(0.18, 0.62, -0.12), new THREE.Vector3(0.1, 0.72, 0.02)]);
  const tm = mk(new THREE.TubeGeometry(curve, 20, 0.075, 10), fur); tail.add(tm);
  const tip = mk(new THREE.SphereGeometry(0.075, 10, 8), fur); tip.position.copy(curve.getPoint(1)); tail.add(tip);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return { g, lift, neck, head, tail, eyes, body };
}

function createCat({ k, scene, busy, me, net, remoteIds }) {
  const coat = COATS[k % COATS.length], home = HOMES[k % HOMES.length];
  const m = makeCatMesh(coat); scene.add(m.g);
  const can = makeCan(); can.visible = false; scene.add(can);
  let seed = 7 + k * 131; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function spot(rand) { for (let i = 0; i < 30; i++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * home.r, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d; if (!busy(x, z, 0.3)) return { x, z }; } return { x: home.x, z: home.z }; }
  const p0 = spot(rr);
  // S: 시뮬레이션 상태(호스트이거나 혼자일 때 움직임), V: 그려지는 위치(받은 상태로 보간)
  const S = { x: p0.x, z: p0.z, h: 0, tx: p0.x, tz: p0.z, wait: 2, mode: 'idle', modeT: 0, can: null, pet: null };
  const V = { x: S.x, z: S.z, h: 0 };
  let lastRx = -1e9, sendT = k * 0.12, phase = 0, prevMode = 'idle', meowT = 6 + Math.random() * 10, myX = 0, myZ = 0;
  const blink = { next: 1 + Math.random() * 3, t: 0 };
  const vol = (x, z) => Math.max(0, Math.min(1, 1.1 - Math.hypot(x - myX, z - myZ) / 26));
  const isHost = () => { for (const id of remoteIds()) if (id < me.uid && net.ready(id)) return false; return true; };
  const following = () => !isHost() && performance.now() - lastRx < 3000;
  function pickWander() { const p = spot(Math.random); S.tx = p.x; S.tz = p.z; }
  function setMode(mode, t = 0) { S.mode = mode; S.modeT = t; }

  // 이벤트(누가 했든 모두에게 같은 효과)
  function applyEvent(e) {
    if (e.a === 'pet') {
      purr(vol(V.x, V.z), 3);
      if (S.mode === 'eat' || S.mode === 'toCan') return; // 먹는 중이면 그르렁만
      S.pet = { x: e.x, z: e.z }; setMode('pet', 3);
    } else if (e.a === 'feed') {
      S.can = { x: e.x, z: e.z }; setMode('toCan', 6);
    }
  }
  function sendEvent(e) { applyEvent(e); net.broadcast({ t: 'catE', k, ...e }); }

  function sim(dt) {
    S.modeT -= dt;
    let sp = 0;
    if (S.mode === 'pet') {
      if (S.pet) S.h += Math.atan2(Math.sin(Math.atan2(S.pet.x - S.x, S.pet.z - S.z) - S.h), Math.cos(Math.atan2(S.pet.x - S.x, S.pet.z - S.z) - S.h)) * Math.min(1, dt * 4);
      if (S.modeT <= 0) { S.pet = null; setMode('happy', 1.2); }
    } else if (S.mode === 'toCan' && S.can) {
      const dx = S.can.x - S.x, dz = S.can.z - S.z, d = Math.hypot(dx, dz);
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
    k, coat: coat.name,
    get pos() { return V; },
    get mode() { return S.mode; },
    get busy() { return S.mode === 'toCan' || S.mode === 'eat'; },
    dist(x, z) { return Math.hypot(V.x - x, V.z - z); },
    // 앞(±70°) 가까이 있으면 쓰다듬을 수 있다
    canPet(x, z, ry) {
      const dx = V.x - x, dz = V.z - z, d = Math.hypot(dx, dz);
      if (d > CAT_PET_R) return false;
      let a = Math.atan2(dx, dz) - ry; a = Math.atan2(Math.sin(a), Math.cos(a));
      return Math.abs(a) < 1.25 || d < 0.8;
    },
    pet(x, z) { sendEvent({ a: 'pet', x, z }); },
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
      else sp = S.mode === 'toCan' || (S.mode === 'idle' && Math.hypot(V.x - S.x, V.z - S.z) > 0.1) ? 1.4 : 0;
      if (!follow && isHost() && (sendT -= dt) <= 0) { sendT = 0.5; net.broadcast({ t: 'catS', k, x: +S.x.toFixed(2), z: +S.z.toFixed(2), h: +S.h.toFixed(2), mode: S.mode, mt: +S.modeT.toFixed(2), can: S.can }); }
      // 그리기(보간)
      const kk = follow ? Math.min(1, dt * 4) : 1;
      V.x += (S.x - V.x) * kk; V.z += (S.z - V.z) * kk;
      let dh = S.h - V.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); V.h += dh * (follow ? Math.min(1, dt * 6) : 1);
      can.visible = !!S.can;
      if (S.can) { can.position.set(S.can.x, 0.02, S.can.z); can.userData.lid.rotation.x = -2.2; }
      const far = Math.hypot(px - V.x, pz - V.z) > 70;
      m.g.position.set(V.x, 0, V.z); m.g.rotation.y = V.h;
      if (far) { prevMode = S.mode; return; }
      const moving = sp > 0.1;
      phase += dt * (moving ? 4 + sp * 3 : 2);
      const petting = S.mode === 'pet';
      m.lift.position.y = moving ? Math.abs(Math.sin(phase)) * 0.05 : 0;
      // 쓰다듬으면 몸을 좌우로 비빈다
      m.lift.rotation.z = petting ? Math.sin(t * 3.2) * 0.12 : 0;
      // 고개: 먹을 때 까딱, 쓰다듬을 때 위로 들고 기울임, 아니면 가까운 사람 쪽
      if (S.mode === 'eat') { m.neck.rotation.x = 0.55 + Math.abs(Math.sin(t * 7)) * 0.25; m.head.rotation.y = 0; m.head.rotation.z = 0; }
      else {
        m.neck.rotation.x += ((petting ? -0.3 : 0) - m.neck.rotation.x) * Math.min(1, dt * 6);
        m.head.rotation.z += ((petting ? Math.sin(t * 3.2) * 0.25 : 0) - m.head.rotation.z) * Math.min(1, dt * 6);
        let a = Math.atan2(px - V.x, pz - V.z) - V.h; a = Math.atan2(Math.sin(a), Math.cos(a));
        const want = !petting && Math.hypot(px - V.x, pz - V.z) < 9 ? Math.max(-1.1, Math.min(1.1, a)) : 0;
        m.head.rotation.y += (want - m.head.rotation.y) * Math.min(1, dt * 4);
      }
      // 눈: 좋아하면(쓰다듬기·먹기) 감고, 아니면 가끔 깜빡
      const happy = petting || S.mode === 'eat' || S.mode === 'happy';
      blink.next -= dt; if (blink.next <= 0) { blink.t = 0.14; blink.next = 2.5 + Math.random() * 3.5; }
      if (blink.t > 0) blink.t = Math.max(0, blink.t - dt);
      const ey = happy ? 0.14 : blink.t > 0 ? 0.12 : 1;
      for (const e of m.eyes) e.scale.y += (ey - e.scale.y) * Math.min(1, dt * 18);
      // 꼬리: 좋아하면 곧게 세우고 끝을 흔든다
      m.tail.rotation.x += ((happy ? 0.25 : S.mode === 'toCan' ? 0.15 : -0.1 + Math.sin(t * 1.6) * 0.12) - m.tail.rotation.x) * Math.min(1, dt * 5);
      m.tail.rotation.z = Math.sin(t * (happy ? 6 : 1.7)) * (happy ? 0.35 : 0.25);
      // 소리: 다 먹으면 냐옹, 쓰다듬기가 끝나면 가끔 냐옹, 가끔 혼자 냐옹
      if (prevMode === 'eat' && S.mode !== 'eat') meow(vol(V.x, V.z), 1.1);
      if (prevMode === 'pet' && S.mode !== 'pet' && Math.random() < 0.6) meow(vol(V.x, V.z) * 0.8, 1.2);
      prevMode = S.mode;
      if ((meowT -= dt) <= 0) { meowT = 14 + Math.random() * 16; if (Math.hypot(px - V.x, pz - V.z) < 6) meow(vol(V.x, V.z) * 0.7, 0.95 + Math.random() * 0.2); }
    },
  };
}

// 고양이 여러 마리. main 은 가장 가까운 고양이에게 먹이를 주고 쓰다듬는다
export function createCats(ctx) {
  const cats = COATS.map((_, k) => createCat({ ...ctx, k }));
  const nearest = (x, z) => { let b = cats[0], bd = Infinity; for (const c of cats) { const d = c.dist(x, z); if (d < bd) { bd = d; b = c; } } return b; };
  return {
    cats, nearest,
    get pos() { return cats[0].pos; },
    // 앞에 있는 고양이를 쓰다듬는다(있으면 true)
    tryPet(x, z, ry) { const c = cats.filter((q) => q.canPet(x, z, ry)).sort((a, b) => a.dist(x, z) - b.dist(x, z))[0]; if (!c) return false; c.pet(x, z); return true; },
    canPet(x, z, ry) { return cats.some((q) => q.canPet(x, z, ry)); },
    onMessage(uid, m) { const c = cats[m.k | 0]; if (c) c.onMessage(uid, m); },
    update(t, dt, px, pz) { for (const c of cats) c.update(t, dt, px, pz); },
  };
}
