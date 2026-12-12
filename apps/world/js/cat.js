// 공원 고양이들: 모두에게 같은 고양이. 마리마다 접속자 중 uid 가 가장 작은 사람(호스트)이 움직이고 0.5초마다 상태를 P2P 로 보낸다.
// 호스트 상태가 3초 넘게 안 오면(연결이 안 된 경우) 각자 움직인다.
//  · 클릭·Hit(앞에 있을 때): 쓰다듬기 → 냐옹 하고 눈을 감고 꼬리를 세워 흔든다
//  · Shift(가까울 때): 참치캔을 따서 바닥에 놓아 준다 → 고양이가 와서 먹고, 다 먹으면 "냐옹"
// 생김새(WAE Design 그림): 둥근 큰 머리·뾰족한 세모 귀·큰 검은 눈·검은 콧수염·타원 몸·동그란 발 4개·굵게 휜 꼬리.
// 무늬: 주황·고등어·젖소·흰 고양이. 소리는 파일 없이 Web Audio 로 만든다(거리 따라 작아진다).
import * as THREE from 'three';
import { ac, out, purr } from './sound.js';
import { mk, lit, at, textTexture } from './gfx.js';

export const CAT_FEED_R = 1.8;
export const CAT_PET_R = 1.5;
export const PET_S = 3.6; // 쓰다듬기 시간(손으로 머리→등을 2초마다 한 번씩 쓸어내림)
const CAT_S = 0.7; // 고양이 크기

const COATS = [
  { name: 'orange', base: '#f0a04b', ear: '#e58e34', belly: '#f7c48a' },
  { name: 'cow', base: '#f6f4ef', ear: '#1d1d1d', belly: '#ffffff', spots: '#1d1d1d' },
  { name: 'white', base: '#fbfaf7', ear: '#f3d6d6', belly: '#ffffff' },
];
const HOMES = [
  { x: -16, z: 18, r: 13 },
  { x: -58, z: -32, r: 13 },
  { x: 18, z: -36, r: 12 },
  { x: -52, z: 36, r: 12 },
];

function meow(vol, pitch = 1) {
  const a = ac(); if (!a || vol <= 0.01) return;
  const t = a.currentTime, o = a.createOscillator(), f = a.createBiquadFilter(), f2 = a.createBiquadFilter(), g = a.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(520 * pitch, t); o.frequency.linearRampToValueAtTime(820 * pitch, t + 0.16); o.frequency.linearRampToValueAtTime(560 * pitch, t + 0.55);
  f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + 0.18); f.frequency.linearRampToValueAtTime(1100, t + 0.55);
  f2.type = 'lowpass'; f2.frequency.value = 3200;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * vol, t + 0.06); g.gain.setValueAtTime(0.22 * vol, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(f).connect(f2).connect(g).connect(out()); o.start(t); o.stop(t + 0.62);
}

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
// 털 재질: 주황·흰색은 단색, 젖소는 흰 바탕에 큰 검은 얼룩(머리는 한쪽 눈·귀, 몸은 등 안장·엉덩이·옆구리, 꼬리는 검정)
// 캔버스 좌표 = 구의 UV: x 0 왼쪽(-x)·¼ 앞(+z)·½ 오른쪽(+x)·¾ 뒤, y 0 꼭대기 → 끝 바닥
const coatCache = new Map();
function blob(x, cx, cy, rx, ry, seed) {
  let s0 = seed; const r = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
  x.beginPath();
  for (let k = 0; k <= 20; k++) { const a = (k / 20) * Math.PI * 2, q = 0.82 + r() * 0.3; x.lineTo(cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q); }
  x.fill();
}
function spotted(base, spots, draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 256); x.fillStyle = spots; draw(x);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
}
function coatMats(coat) {
  if (coatCache.has(coat.name)) return coatCache.get(coat.name);
  let m;
  if (coat.spots) {
    m = {
      head: spotted(coat.base, coat.spots, (x) => { blob(x, 185, 72, 64, 60, 11); }), // 오른쪽 눈·귀를 덮는 둥근 얼룩
      body: spotted(coat.base, coat.spots, (x) => { blob(x, 380, 70, 95, 55, 21); blob(x, 80, 120, 55, 40, 33); blob(x, 470, 150, 40, 35, 45); blob(x, 300, 140, 30, 22, 57); }),
      tail: lit(coat.spots, { flat: false, rough: 0.75 }),
      earL: lit('#f2d2d2', { flat: false, rough: 0.7 }), earR: lit(coat.spots, { flat: false, rough: 0.7 }),
    };
  } else { const f = lit(coat.base, { flat: false, rough: 0.75 }), e = lit(coat.ear, { flat: false, rough: 0.7 }); m = { head: f, body: f, tail: f, earL: e, earR: e }; }
  coatCache.set(coat.name, m); return m;
}

// 큰 동그란 검은 눈(반짝임 없음)과 굵은 검은 팔자 수염. 나비·애벌레·벌·오리도 같이 쓴다(critters.js, map.js)
const eyeMat = lit('#151515', { flat: false, rough: 0.95 }); eyeMat.envMapIntensity = 0.1;
// 수염 윤곽(가로 반폭 1 기준): 코 밑 가운데가 두껍고 위아래가 두 갈래로 볼록, 양끝은 가늘어지며 아래로 처진다
// 오른쪽 반과 왼쪽 반을 따로 그린 뒤 합친다(한 경로로 그리면 가운데에서 꼬인다)
// surf(x, y) → 그 자리 얼굴 앞면의 z(머리 좌표). 수염을 얼굴 곡면에 얹는다(가운데·끝 모두 묻히지 않게)
export function mustacheGeo(w, depth, y0, surf) {
  const parts = [];
  for (const sx of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0.26);
    sh.bezierCurveTo(sx * 0.18, 0.4, sx * 0.42, 0.44, sx * 0.62, 0.3);
    sh.bezierCurveTo(sx * 0.8, 0.17, sx * 0.94, -0.08, sx * 1.0, -0.42);
    sh.bezierCurveTo(sx * 0.86, -0.18, sx * 0.74, -0.12, sx * 0.5, -0.16);
    sh.bezierCurveTo(sx * 0.24, -0.2, sx * 0.08, -0.1, 0, 0.04);
    sh.lineTo(0, 0.26);
    parts.push(sh);
  }
  const g = new THREE.ExtrudeGeometry(parts, { depth: depth / w, bevelEnabled: true, bevelThickness: depth * 0.4 / w, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  g.scale(w, w, w);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, surf(x, y0 + y) + p.getZ(i) - depth * 0.45); }
  g.computeVertexNormals();
  return g;
}
// surf 를 안 주면 눈 자리를 지나는 구(머리 중심이 원점)로 본다
export function addFace(head, { r = 0.07, gap = 0.1, y = 0.03, z = 0.3, mus = 1, surf = null } = {}) {
  const R = Math.hypot(gap, y, z);
  surf = surf || ((x, yy) => Math.sqrt(Math.max(0, R * R - x * x - yy * yy)));
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * gap, y, z); head.add(e);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), eyeMat); ball.scale.set(1, 1, 0.45); e.add(ball);
    eyes.push(e);
  }
  if (!mus) return eyes;
  const w = (gap + r) * 1.08 * mus;
  const my = y - r * 1.75 - w * 0.05;
  const m = new THREE.Mesh(mustacheGeo(w, r * 0.35, my, surf), eyeMat);
  m.position.set(0, my, 0); head.add(m);
  return eyes;
}

// 고양이 얼굴: 동그란 검은 눈 + 흰 동그라미 두 개 주둥이(OO) + 양쪽 = = 털 수염
const muzzleM = lit('#ffffff', { flat: false, rough: 0.6 }), whiskM = lit('#2b2b2b', { flat: false, rough: 0.5 });
const HEAD_R = 0.38;
function catFace(head) {
  const R = HEAD_R, zAt = (x, y) => Math.sqrt(Math.max(0, R * R - x * x - y * y));
  const eyes = addFace(head, { r: 0.085, gap: 0.14, y: 0.05, z: zAt(0.14, 0.05), mus: 0 });
  for (const s of [-1, 1]) { // OO
    const mz = mk(new THREE.SphereGeometry(0.085, 16, 12), muzzleM); mz.scale.set(1, 0.9, 0.55);
    mz.position.set(s * 0.075, -0.11, zAt(0.075, -0.11) - 0.005); head.add(mz);
    for (const k of [0, 1]) { // = 수염 두 가닥
      const w = mk(new THREE.CylinderGeometry(0.008, 0.006, 0.22, 6), whiskM);
      w.rotation.z = Math.PI / 2 + s * (k ? -0.12 : 0.04); w.rotation.y = -s * 0.35;
      const x = s * 0.26, y = -0.09 - k * 0.05;
      w.position.set(x, y, zAt(x * 0.85, y) + 0.01); head.add(w);
    }
  }
  return eyes;
}
function makeCatMesh(coat) {
  const g = new THREE.Group(), lift = new THREE.Group(); g.add(lift);
  const M = coatMats(coat), pawM = lit(coat.name === 'cow' ? '#ffffff' : coat.base, { flat: false, rough: 0.75 });
  const body = mk(new THREE.SphereGeometry(1, 24, 16), M.body); body.scale.set(0.36, 0.33, 0.56); lift.add(at(body, 0, 0.4, 0));
  const neck = new THREE.Group(); neck.position.set(0, 0.62, 0.36); lift.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.2, 0.12); neck.add(head);
  head.add(mk(new THREE.SphereGeometry(HEAD_R, 28, 20), M.head)); // 완전한 공 모양 머리
  // 세모 귀: 납작한 삼각뿔
  for (const s of [-1, 1]) {
    const ear = mk(new THREE.ConeGeometry(0.15, 0.3, 3), s < 0 ? M.earL : M.earR); ear.scale.z = 0.45; ear.rotation.z = -s * 0.32;
    head.add(at(ear, s * 0.22, 0.33, -0.02));
  }
  const eyes = catFace(head);
  for (const s of [-1, 1]) { const paw = mk(new THREE.SphereGeometry(0.11, 12, 8), pawM); paw.scale.y = 0.75; lift.add(at(paw, s * 0.2, 0.08, 0.3)); lift.add(at(paw.clone(), s * 0.2, 0.08, -0.3)); }
  // 굵게 휜 꼬리(뒤에서 위로 말려 올라감)
  const tail = new THREE.Group(); tail.position.set(0, 0.42, -0.5); lift.add(tail);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.12, -0.22), new THREE.Vector3(0.14, 0.4, -0.28), new THREE.Vector3(0.18, 0.62, -0.12), new THREE.Vector3(0.1, 0.72, 0.02)]);
  const tm = mk(new THREE.TubeGeometry(curve, 20, 0.075, 10), M.tail); tail.add(tm);
  const tip = mk(new THREE.SphereGeometry(0.075, 10, 8), M.tail); tip.position.copy(curve.getPoint(1)); tail.add(tip);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.scale.setScalar(CAT_S);
  return { g, lift, neck, head, tail, eyes, body };
}

function createCat({ k, scene, busy, solid, me, net, remoteIds }) {
  const hard = solid || ((x, z) => busy(x, z, 0)); // 따라갈 때는 길·광장도 걷고, 진짜 장애물만 피한다
  const coat = COATS[k % COATS.length], home = HOMES[k % HOMES.length];
  const m = makeCatMesh(coat); scene.add(m.g);
  const can = makeCan(); can.visible = false; scene.add(can);
  let seed = 7 + k * 131; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function spot(rand) { for (let i = 0; i < 30; i++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * home.r, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d; if (!busy(x, z, 0.3)) return { x, z }; } return { x: home.x, z: home.z }; }
  const p0 = spot(rr);
  // S: 시뮬레이션 상태(호스트이거나 혼자일 때 움직임), V: 그려지는 위치(받은 상태로 보간)
  const S = { x: p0.x, z: p0.z, h: 0, tx: p0.x, tz: p0.z, wait: 2, mode: 'idle', modeT: 0, can: null, pet: null, fu: null, v: 0 };
  const V = { x: S.x, z: S.z, h: 0 };
  let lastRx = -1e9, sendT = k * 0.12, phase = 0, prevMode = 'idle', meowT = 6 + Math.random() * 10, myX = 0, myZ = 0;
  const blink = { next: 1 + Math.random() * 3, t: 0 };
  const vol = (x, z) => Math.max(0, Math.min(1, 1.1 - Math.hypot(x - myX, z - myZ) / 26));
  const isHost = () => { for (const id of remoteIds()) if (id < me.uid && net.ready(id)) return false; return true; };
  const following = () => !isHost() && performance.now() - lastRx < 3000;
  function pickWander() { const p = spot(Math.random); S.tx = p.x; S.tz = p.z; }
  function setMode(mode, t = 0) { S.mode = mode; S.modeT = t; }
  // 쓰다듬어 준 사람을 한동안(25~40초) 따라다닌다
  function startFollow() { if (S.fu) setMode('follow', 25 + Math.random() * 15); else setMode('happy', 1.2); }
  const posOf = (u) => { if (u === me.uid) return { x: myX, z: myZ }; const r = net.remote.get?.(u); return r && Date.now() - (r.at || 0) < 8000 ? r : null; };
  // 부드럽게 가속·감속하며 목표로 걷는다. 돌 때는 속도를 줄인다
  // 길이 막히면 길찾기: 고양이 둘레 ±20m 를 0.5m 칸으로 나눠 A*(막힌 칸은 map.busy), 경로의 점을 차례로 따라간다
  const clear = (x0, z0, x1, z1) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3)); for (let i = 1; i <= n; i++) { const f = i / n; if (hard(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, 0.22)) return false; } return true; };
  function findPath(tx, tz) {
    const C = 0.5, R = 40, N = R * 2 + 1, ox = Math.round(S.x / C) - R, oz = Math.round(S.z / C) - R;
    const gx = Math.round(tx / C) - ox, gz = Math.round(tz / C) - oz;
    if (gx < 0 || gz < 0 || gx >= N || gz >= N) return null;
    const blocked = new Int8Array(N * N).fill(-1), g = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N);
    const isB = (i) => { if (blocked[i] < 0) blocked[i] = hard((ox + (i % N)) * C, (oz + ((i / N) | 0)) * C, 0.22) ? 1 : 0; return blocked[i] === 1; };
    const start = R * N + R, goal = gz * N + gx, h = (i) => Math.hypot((i % N) - gx, ((i / N) | 0) - gz);
    const open = [start]; g[start] = 0;
    for (let it = 0; open.length && it < 5000; it++) {
      let bi = 0; for (let j = 1; j < open.length; j++) if (g[open[j]] + h(open[j]) < g[open[bi]] + h(open[bi])) bi = j;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (done[cur]) continue; done[cur] = 1;
      if (cur === goal || h(cur) < 2) {
        const pts = []; for (let i = cur; i >= 0 && i !== start; i = from[i]) pts.push({ x: (ox + (i % N)) * C, z: (oz + ((i / N) | 0)) * C });
        pts.reverse();
        // 곧게 갈 수 있는 점은 건너뛴다
        const out = []; let px = S.x, pz = S.z;
        for (let i = 0; i < pts.length; i++) { const nx = pts[i + 1]; if (nx && clear(px, pz, nx.x, nx.z)) continue; out.push(pts[i]); px = pts[i].x; pz = pts[i].z; }
        return out.length ? out : null;
      }
      const cx = cur % N, cz = (cur / N) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const i = z * N + x; if (done[i] || isB(i)) continue;
        const ng = g[cur] + (dx && dz ? 1.414 : 1); if (ng < g[i]) { g[i] = ng; from[i] = cur; open.push(i); }
      }
    }
    return null;
  }
  function walkTo(tx, tz, stop, want, dt) {
    if (S.path) {
      S.pathT -= dt;
      while (S.path.length && Math.hypot(S.path[0].x - S.x, S.path[0].z - S.z) < 0.45) S.path.shift();
      if (!S.path.length || S.pathT <= 0 || Math.hypot(S.pathGoal.x - tx, S.pathGoal.z - tz) > 3) S.path = null;
    }
    if (!S.path && (S.blk || 0) > 0.4 && !clear(S.x, S.z, tx, tz)) {
      S.path = findPath(tx, tz); S.pathT = 8; S.pathGoal = { x: tx, z: tz }; S.blk = 0;
      if (!S.path) S.lost = (S.lost || 0) + 1;
    }
    const wp = S.path && S.path[0], gx = wp ? wp.x : tx, gz = wp ? wp.z : tz, dx = gx - S.x, dz = gz - S.z, d = Math.hypot(dx, dz);
    const ox = S.x, oz = S.z, v = walk(dx, dz, Math.max(0, wp ? d : d - stop), want, dt);
    const moved = Math.hypot(S.x - ox, S.z - oz), dirOk = moved > 0 && ((S.x - ox) * dx + (S.z - oz) * dz) / (moved * (d || 1)) > 0.6;
    S.blk = dirOk || (!wp && d <= stop + 0.05) ? 0 : (S.blk || 0) + dt;
    return v;
  }
  function walk(dx, dz, d, want, dt) {
    const hw = Math.atan2(dx, dz); let dh = hw - S.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    S.h += dh * Math.min(1, dt * 5);
    const turn = Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(dh))));
    S.v += (want * turn - S.v) * Math.min(1, dt * (want > S.v ? 2.5 : 4));
    const st = Math.min(d, S.v * dt);
    // 막히면(벤치·나무…) 옆으로 비켜 돌아간다
    for (const o of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
      const a = S.h + o * (S.side || 1), nx = S.x + Math.sin(a) * st, nz = S.z + Math.cos(a) * st;
      if (!hard(nx, nz, 0.22)) { S.x = nx; S.z = nz; if (o) { S.h += o * (S.side || 1) * Math.min(1, dt * 3); } return S.v; }
    }
    S.side = -(S.side || 1); S.v *= 0.5;
    return S.v;
  }
  function brake(dt) { S.v += (0 - S.v) * Math.min(1, dt * 5); if (S.v > 0.05) { S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt; } return S.v; }

  // 이벤트(누가 했든 모두에게 같은 효과)
  function applyEvent(e) {
    if (e.a === 'pet') {
      meow(vol(V.x, V.z), 1.05 + Math.random() * 0.15);
      if (S.mode === 'eat' || S.mode === 'toCan') return; // 먹는 중이면 냐옹만
      S.pet = { x: e.x, z: e.z }; S.fu = e.u || null; setMode('pet', PET_S); purr(V.x, 0.3, V.z, PET_S);
    } else if (e.a === 'unpet') {
      if (S.mode === 'pet') { S.pet = null; startFollow(); }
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
      if (S.modeT <= 0) { S.pet = null; startFollow(); }
    } else if (S.mode === 'follow') {
      const p = posOf(S.fu);
      if (!p || S.modeT <= 0 || (S.lost || 0) > 6 || Math.hypot(p.x - S.x, p.z - S.z) > 30) { S.fu = null; S.lost = 0; S.path = null; setMode('idle'); S.wait = 1; pickWander(); return brake(dt); }
      // 사람 옆 조금 뒤(고양이마다 자리가 다름)로. 멀면 뛰고, 가까우면 멈춰 앉아 올려다본다
      const side = k % 2 ? 1 : -1, ox = p.x + Math.cos(S.h) * 0.6 * side, oz = p.z - Math.sin(S.h) * 0.6 * side;
      const dx = ox - S.x, dz = oz - S.z, d = Math.hypot(dx, dz);
      if (d > 1.2) sp = walkTo(ox, oz, 0.9, Math.min(4.2, 0.9 + d * 0.55), dt);
      else { sp = brake(dt); const a = Math.atan2(p.x - S.x, p.z - S.z) - S.h; S.h += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 3); }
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
      if (S.wait > 0) { S.wait -= dt; sp = brake(dt); }
      else if (d < 0.3) { S.wait = 1.5 + Math.random() * 4; pickWander(); sp = brake(dt); }
      else sp = walk(dx, dz, d, d < 1.2 ? 0.6 : 1.1, dt); // 다 와 가면 천천히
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
    pet(x, z) { sendEvent({ a: 'pet', x, z, u: me.uid }); },
    get followU() { return S.mode === 'follow' ? S.fu : null; },
    unpet() { if (S.mode === 'pet') sendEvent({ a: 'unpet' }); },
    get petting() { return S.mode === 'pet'; },
    // 캔을 놓는다(내 앞 0.6m)
    feed(x, z, ry) { sendEvent({ a: 'feed', x: x + Math.sin(ry) * 0.6, z: z + Math.cos(ry) * 0.6 }); },
    onMessage(uid, msg) {
      if (msg.t === 'catE') applyEvent(msg);
      else if (msg.t === 'catS' && uid < me.uid) {
        lastRx = performance.now();
        Object.assign(S, { x: msg.x, z: msg.z, h: msg.h, mode: msg.mode, modeT: msg.mt, can: msg.can || null, fu: msg.fu || null });
      }
    },
    update(t, dt, px, pz) {
      myX = px; myZ = pz;
      const follow = following();
      let sp = 0;
      if (!follow) sp = sim(dt);
      else { const gap = Math.hypot(V.x - S.x, V.z - S.z); sp = S.mode === 'toCan' || ((S.mode === 'idle' || S.mode === 'follow') && gap > 0.1) ? Math.min(4, 1 + gap * 2) : 0; }
      if (!follow && isHost() && (sendT -= dt) <= 0) { sendT = S.mode === 'follow' ? 0.25 : 0.5; net.broadcast({ t: 'catS', k, x: +S.x.toFixed(2), z: +S.z.toFixed(2), h: +S.h.toFixed(2), mode: S.mode, mt: +S.modeT.toFixed(2), can: S.can, fu: S.fu }); }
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
      // 쓰다듬기: 손이 등을 지날 때(주기 2초의 0.25~0.6) 등을 들어 올리고, 머리를 손에 비빈다
      const pu = petting ? ((PET_S - S.modeT) % 2) / 2 : 0, arch = petting ? Math.max(0, Math.sin(Math.min(1, Math.max(0, (pu - 0.2) / 0.45)) * Math.PI)) : 0;
      m.archK = (m.archK || 0) + (arch - (m.archK || 0)) * Math.min(1, dt * 10);
      m.lift.position.y = (moving ? Math.abs(Math.sin(phase)) * 0.05 : 0) + m.archK * 0.06;
      m.lift.rotation.x = -m.archK * 0.08;
      m.lift.rotation.z = petting ? Math.sin(t * 2.2) * 0.05 : 0;
      // 고개: 먹을 때 까딱, 쓰다듬을 때 위로 들고 기울임, 아니면 가까운 사람 쪽
      if (S.mode === 'eat') { m.neck.rotation.x = 0.55 + Math.abs(Math.sin(t * 7)) * 0.25; m.head.rotation.y = 0; m.head.rotation.z = 0; }
      else {
        // 쓰다듬으면 고개를 한껏 들어 쓰다듬는 사람 얼굴을 올려다본다
        m.neck.rotation.x += ((petting ? -0.75 : 0) - m.neck.rotation.x) * Math.min(1, dt * 6);
        m.head.rotation.z += ((petting ? Math.sin(t * 2.4) * 0.12 : 0) - m.head.rotation.z) * Math.min(1, dt * 6);
        let a = Math.atan2(px - V.x, pz - V.z) - V.h; a = Math.atan2(Math.sin(a), Math.cos(a));
        const want = !petting && Math.hypot(px - V.x, pz - V.z) < 9 ? Math.max(-1.1, Math.min(1.1, a)) : 0;
        m.head.rotation.y += (want - m.head.rotation.y) * Math.min(1, dt * 4);
      }
      // 눈: 좋아하면(쓰다듬기·먹기) 감고, 아니면 가끔 깜빡
      const happy = petting || S.mode === 'eat' || S.mode === 'happy';
      blink.next -= dt; if (blink.next <= 0) { blink.t = 0.14; blink.next = 2.5 + Math.random() * 3.5; }
      if (blink.t > 0) blink.t = Math.max(0, blink.t - dt);
      // 쓰다듬는 동안은 눈을 뜨고 바라보다가 손이 머리에 닿는 순간만 가늘게
      const ey = petting ? (pu < 0.22 ? 0.35 : blink.t > 0 ? 0.12 : 1) : happy ? 0.14 : blink.t > 0 ? 0.12 : 1;
      for (const e of m.eyes) e.scale.y += (ey - e.scale.y) * Math.min(1, dt * 18);
      // 꼬리: 좋아하면 곧게 세우고 끝을 흔든다
      m.tail.rotation.x += ((happy || S.mode === 'follow' ? 0.25 : S.mode === 'toCan' ? 0.15 : -0.1 + Math.sin(t * 1.6) * 0.12) - m.tail.rotation.x) * Math.min(1, dt * 5);
      m.tail.rotation.z = Math.sin(t * (happy ? 6 : 1.7)) * (happy ? 0.35 : 0.25);
      // 소리: 쓰다듬으면 냐옹(applyEvent), 다 먹으면 냐옹, 가끔 혼자 냐옹
      if (prevMode === 'eat' && S.mode !== 'eat') meow(vol(V.x, V.z), 1.1);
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
