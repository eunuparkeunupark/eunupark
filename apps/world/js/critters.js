// 작은 생물(WAE Design 그림): 나비(꽃밭 주변 + 공원을 자유롭게)·벌(꽃밭)·애벌레·지렁이(잔디). 모두 큰 동그란 검은 눈과 검은 팔자 수염.
// 평소에는 네트워크로 보내지 않는다: Date.now() 로 움직여서 모두에게 대체로 같게 보인다. 멀면(32m) 숨기고 갱신하지 않는다.
// 애벌레·지렁이는 클릭으로 주워(손에 들림) 다시 클릭으로 던진다(꾹 누르면 멀리). 줍기·던지기만 P2P 이벤트 crit 로 모두에게 보낸다.
import * as THREE from 'three';
import { lit, melt } from './gfx.js';
import { addFace } from './cat.js';
import { NOW } from './daytime.js';
import { tap, buzz } from './sound.js';

const FAR = 32;
const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const noShadow = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); return g; };
const black = lit('#151515', { flat: false, rough: 0.4 });

// 부품 열아홉 개를 메시 셋(몸 + 날개 둘)으로. 모양은 종류마다 한 번만 만들어 같이 쓴다
const ONE = new Map();
function oneMesh(k, g, body, wings) {
  let q = ONE.get(k); if (!q) { const w = wings.map((p) => melt(p)); ONE.set(k, (q = { w, b: melt(body, wings) })); }
  const put = (o, m) => { for (const c of [...o.children]) if (!wings.includes(c)) o.remove(c); o.add(new THREE.Mesh(m.geometry, m.material)); };
  wings.forEach((p, i) => put(p, q.w[i])); put(body, q.b); body.children.unshift(body.children.pop()); return { g: noShadow(g), body, wings }; // 몸 메시가 children[0](화난 벌이 재질을 바꿈)
}

// ── 나비: 흰 캡슐 몸, 검은 더듬이, 날개 4장(안쪽까지 꽉 찬 색 + 조금 진한 테두리) ──
const WING = ['#f5c518', '#3d7bff', '#ff6fae'];
const wingCache = new Map();
function wingParts(color) {
  if (wingCache.has(color)) return wingCache.get(color);
  const ell = (rx, ry, cx, cy) => { const s = new THREE.Shape(); s.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0); return s; };
  // 테두리는 꽉 찬 날개보다 조금 크고 살짝 아래(겹치는 면이 깜빡이지 않게 2mm 떨어뜨림)
  const mkWing = (rx, ry, cx, cy) => ({ fill: new THREE.ShapeGeometry(ell(rx * 0.86, ry * 0.86, cx, cy), 24), rim: new THREE.ShapeGeometry(ell(rx, ry, cx, cy), 24).translate(0, 0, -0.002) });
  const dark = new THREE.Color(color).multiplyScalar(0.62);
  const parts = {
    up: mkWing(0.13, 0.1, 0.13, 0.05), lo: mkWing(0.09, 0.075, 0.09, -0.07),
    rim: lit('#' + dark.getHexString(), { flat: false, rough: 0.5 }),
    fill: lit(color, { flat: false, rough: 0.55 }),
  };
  parts.rim.side = THREE.DoubleSide; parts.fill.side = THREE.DoubleSide;
  wingCache.set(color, parts); return parts;
}
function makeButterfly(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const white = lit('#fbfbf8', { flat: false, rough: 0.5 });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.13, 4, 10), white); b.rotation.x = Math.PI / 2; body.add(b);
  const head = new THREE.Group(); head.position.set(0, 0.01, 0.1); body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), white));
  addFace(head, { r: 0.017, gap: 0.022, y: 0.008, z: 0.043, mus: 0.9 });
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 4), black); ant.position.set(s * 0.02, 0.07, 0.02); ant.rotation.set(0.5, 0, -s * 0.35); head.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), black); tip.position.set(s * 0.04, 0.115, 0.045); head.add(tip);
  }
  const P = wingParts(color), wings = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(s * 0.02, 0.012, 0.0); body.add(pv);
    for (const w of [P.up, P.lo]) {
      const rim = new THREE.Mesh(w.rim, P.rim), fill = new THREE.Mesh(w.fill, P.fill);
      for (const m of [rim, fill]) { m.rotation.x = Math.PI / 2; m.scale.x = s; pv.add(m); }
    }
    pv.userData.s = s; wings.push(pv);
  }
  return oneMesh('f' + color, g, body, wings);
}

// ── 벌: 노란 타원 몸 + 검은 줄 셋, 꽉 찬 흰 타원 날개 둘(연회색 테두리) ──
let beeM = null, beeWing = null;
function makeBee() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const yel = lit('#f7c62f'), R = [0.02, 0.05, 0.064, 0.06, 0.048, 0.018]; // 노랑·검정 마디 다섯
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(R[i + 1], R[i], 0.036, 7), i % 2 ? black : yel); c.rotation.x = Math.PI / 2; c.position.z = -0.072 + i * 0.036; body.add(c); }
  const head = new THREE.Group(); head.position.set(0, 0.005, 0.07); body.add(head);
  // 벌 얼굴은 몸(타원체) 앞쪽: 머리 좌표 = 몸 좌표 - (0, 0.005, 0.07)
  addFace(head, { r: 0.016, gap: 0.024, y: 0.012, z: 0.022, mus: 0.9, surf: (x, y) => 0.09 * Math.sqrt(Math.max(0, 1 - (x / 0.065) ** 2 - ((y + 0.005) / 0.062) ** 2)) - 0.07 });
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.035, 6), black); sting.rotation.x = -Math.PI / 2; sting.position.z = -0.1; body.add(sting);
  beeWing = beeWing || {
    fill: new THREE.CircleGeometry(0.04, 20), rim: new THREE.CircleGeometry(0.047, 20).translate(0, 0, -0.002),
    fm: Object.assign(lit('#ffffff', { flat: false, rough: 0.35 }), { side: THREE.DoubleSide }), rm: Object.assign(lit('#cfd3d8', { flat: false, rough: 0.4 }), { side: THREE.DoubleSide }),
  };
  const wings = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(s * 0.02, 0.05, -0.005); body.add(pv);
    const w = new THREE.Group(); w.position.set(s * 0.035, 0.025, 0); w.rotation.set(Math.PI / 2 - 0.3, 0, s * 0.5); w.scale.set(1, 0.8, 1); pv.add(w);
    w.add(new THREE.Mesh(beeWing.fill, beeWing.fm), new THREE.Mesh(beeWing.rim, beeWing.rm));
    pv.userData.s = s; wings.push(pv);
  }
  return oneMesh('b', g, body, wings);
}

// ── 애벌레(초록)·지렁이(갈핑크): 마디 구를 이은 몸, 앞 마디에 눈·콧수염 ──
function makeCrawler(kind) {
  const worm = kind === 'worm', n = worm ? 8 : 6;
  const c1 = lit(worm ? '#c98b80' : '#6cc04a', { flat: false, rough: 0.6 }), c2 = lit(worm ? '#b87569' : '#8fd65f', { flat: false, rough: 0.6 });
  const g = new THREE.Group(), segs = [];
  for (let i = 0; i < n; i++) {
    const r = worm ? 0.036 * (i === 0 ? 1.15 : 1 - i * 0.04) : 0.05 * (i === 0 ? 1.35 : 1 - i * 0.05);
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), i % 2 ? c2 : c1); m.userData.r = r; g.add(m); segs.push(m);
  }
  const head = segs[0];
  addFace(head, { r: worm ? 0.011 : 0.016, gap: worm ? 0.015 : 0.024, y: worm ? 0.012 : 0.018, z: head.userData.r * 0.85, mus: 0.9 });
  if (!worm) for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 4), black); a.position.set(s * 0.025, 0.07, 0.01); a.rotation.z = -s * 0.3; head.add(a); }
  return { g: noShadow(g), segs, worm };
}

// map: { beds:[{x,z,flowers:[{x,y,z}]}], busy(x,z,m), park }
// handPos(uid, out): 그 사람 오른손의 월드 위치(없으면 null)
// hitTest(x,y,z) → 던진 애벌레가 부딪힌 것 {kind:'wall'|'tree'|'cat'|'person', x,y,z, uid?, ci?} 또는 null (던진 사람 쪽에서만 판정)
// anchor(st, out) → 붙은 대상(고양이·사람)의 지금 위치 + 오프셋. onStick(k, st) 내가 판정한 붙기를 다른 사람에게 알린다
// meUid: 나. 내 몸에 붙으면 1인칭 화면 앞을 기어가다 떨어진다(overlay)
export function createCritters({ scene, map, mobile, handPos = () => null, hitTest = () => null, anchor = () => null, onStick = () => {}, meUid = null, camera = null, headOf = () => null, onSting = () => {} }) {
  const R = rng(4242);
  // 나비·벌이 모이는 무더기: 5송이 넘는 것 중 고루(PC 10곳, 모바일 4곳)
  const big = (map.beds || []).filter((b) => b.flowers.length >= 5), beds = [];
  for (let i = 0, n = Math.min(big.length, mobile ? 10 : 34); i < n; i++) beds.push(big[Math.floor((i * big.length) / n)]);
  const flies = [], bees = [], crawlers = [];
  beds.forEach((bed, bi) => {
    const nb = mobile ? 1 + (bi % 2) : 2 + (bi % 2), nf = mobile ? 1 : 1 + ((bi + 1) % 2);
    for (let i = 0; i < nb; i++) { const m = makeBee(); scene.add(m.g); bees.push({ ...m, bed, off: R() * 100, sp: 0.8 + R() * 0.5, prev: null }); }
    for (let i = 0; i < nf; i++) { const m = makeButterfly(WING[Math.floor(R() * WING.length)]); scene.add(m.g); flies.push({ ...m, bed, off: R() * 100, a: 0.23 + R() * 0.1, b: 0.31 + R() * 0.1, prev: null }); }
  });
  // 꽃밭과 상관없이 공원 위를 자유롭게 나는 나비: 넓은 Lissajous 경로
  const free = [];
  for (let i = 0; i < (mobile ? 9 : 24); i++) {
    const m = makeButterfly(WING[i % WING.length]); scene.add(m.g);
    const ax = 8 + R() * 10, az = 6 + R() * 8;
    free.push({ ...m, cx: -90 + ax + R() * (165 - 2 * ax), cz: -75 + az + R() * (150 - 2 * az), ax, az, fa: 0.035 + R() * 0.03, fb: 0.045 + R() * 0.03, off: R() * 1000, prev: null });
  }
  // 기어다니는 것: 잔디 위 원 궤도(궤도 전체가 빈 곳인지 확인)
  const P = map.park || { x0: -80, x1: 40, z0: -60, z1: 60 };
  let tries = 0;
  while (crawlers.length < (mobile ? 6 : 12) && tries++ < 3000) {
    const cx = P.x0 + 6 + R() * (Math.min(80, P.x1) - P.x0 - 12), cz = P.z0 + 6 + R() * (P.z1 - P.z0 - 12), rad = 1.6 + R() * 1.6;
    let ok = true;
    for (let k = 0; k < 16 && ok; k++) { const a = (k / 16) * Math.PI * 2; if (map.busy(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad, 0.2)) ok = false; }
    if (!ok) continue;
    const m = makeCrawler(crawlers.length % 3 === 2 ? 'worm' : 'cat'); scene.add(m.g);
    crawlers.push({ ...m, k: crawlers.length, cx, cz, rad, dir: R() < 0.5 ? 1 : -1, off: R() * 1000, sp: m.worm ? 0.07 : 0.1, hold: null, fly: null });
  }
  const tmp = new THREE.Vector3();
  const near = (cam, x, z) => !cam || (cam.position.x - x) ** 2 + (cam.position.z - z) ** 2 < FAR * FAR;
  const ease = (u) => u * u * (3 - 2 * u);
  const face = (o, x, y, z) => {
    if (o.prev) { const dx = x - o.prev.x, dz = z - o.prev.z, dy = y - o.prev.y, h = Math.hypot(dx, dz); if (h > 1e-4) { const want = Math.atan2(dx, dz); let d = want - o.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.g.rotation.y += d * 0.25; o.body.rotation.x = -Math.atan2(dy, h) * 0.5; } }
    o.prev = { x, y, z };
  };

  // ── 반딧불(밤): 내 주변 잔디 위 노란 점들이 천천히 떠다니며 깜빡인다 ──
  const NF = mobile ? 16 : 40, ffPos = new Float32Array(NF * 3), ffSeed = [];
  for (let i = 0; i < NF; i++) ffSeed.push({ x: R() * 24 - 12, z: R() * 24 - 12, o: R() * 100, s: 0.15 + R() * 0.2 });
  const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,200,1)'); g.addColorStop(0.3, 'rgba(230,255,120,.7)'); g.addColorStop(1, 'rgba(200,255,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); return t; })();
  const ffMat = new THREE.PointsMaterial({ map: ffTex, size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 });
  const ffPts = new THREE.Points(ffGeo, ffMat); ffPts.frustumCulled = false; ffPts.visible = false; scene.add(ffPts);
  function fireflies(now, cam) {
    const k = Math.max(0, (NOW.night - 0.6) / 0.4); ffPts.visible = k > 0.02 && !!cam; if (!ffPts.visible) return;
    // 반짝임은 점마다 다르게 할 수 없어(PointsMaterial) 전체 밝기 + 위치 흔들림으로, 12m 격자로 감싸 내 주변에 늘 있게
    ffMat.opacity = k * (0.75 + 0.25 * Math.sin(now * 2.3));
    const cx = cam.position.x, cz = cam.position.z;
    for (let i = 0; i < NF; i++) {
      const f = ffSeed[i], T = now * f.s + f.o;
      let x = f.x + Math.sin(T * 1.3) * 1.5, z = f.z + Math.cos(T * 1.1) * 1.5;
      x = cx + ((((x - cx) % 24) + 36) % 24) - 12; z = cz + ((((z - cz) % 24) + 36) % 24) - 12;
      const blink = Math.sin(T * 7 + f.o) > 0.2 ? 1 : 0;
      ffPos[i * 3] = x; ffPos[i * 3 + 1] = blink ? 0.35 + Math.sin(T * 2) * 0.3 : -5; ffPos[i * 3 + 2] = z;
    }
    ffGeo.attributes.position.needsUpdate = true;
  }

  // ── 줍기·던지기 ──
  const GRAV = 9.8, hv = new THREE.Vector3();
  const angleAt = (c, T) => c.dir * (T * c.sp) / c.rad;
  // ── 화난 벌: 빨갛게 깜빡이며 때린 사람 머리 둘레를 2초 맴돌다 날아가 쏜다. 쏘임은 맞은 사람이 판정(onSting) ──
  const angryM = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#ff5a3a', emissive: '#ff1a00', emissiveIntensity: 0.6, roughness: 0.5 });
  const HOVER = 2.6, DASH = 0.35;
  function anger(k, uid) {
    const b = bees[k]; if (!b) return;
    if (b.angry && b.angry.buzz) b.angry.buzz.stop();
    const p = b.g.position;
    b.angry = { uid, t0: performance.now() / 1000, from: { x: p.x, y: p.y, z: p.z }, buzz: buzz() };
    beeM = b.body.children[0].material;
    b.body.children[0].material = angryM;
  }
  function calm(k) {
    const b = bees[k]; if (!b || !b.angry) return;
    if (b.angry.buzz) b.angry.buzz.stop();
    const p = b.g.position;
    b.angry = null; b.calm = performance.now() / 1000 + 30; b.back = { x: p.x, y: p.y, z: p.z, t0: performance.now() / 1000 };
    b.body.children[0].material = beeM;
  }
  const hp = new THREE.Vector3();
  function angryStep(b, k, pn) {
    const A = b.angry, T = pn - A.t0, h = headOf(A.uid, hp);
    if (!h || T > HOVER + DASH + 1.5) { calm(k); return; }
    let x, y, z;
    const orb = (tt) => [h.x + Math.cos(tt * 3.4) * 0.55, h.y + 0.12 + Math.sin(tt * 6.1) * 0.12, h.z + Math.sin(tt * 3.4) * 0.55];
    if (T < 0.6) { const u = ease(T / 0.6), [ox, oy, oz] = orb(T); x = A.from.x + (ox - A.from.x) * u; y = A.from.y + (oy - A.from.y) * u; z = A.from.z + (oz - A.from.z) * u; }
    else if (T < HOVER) [x, y, z] = orb(T);
    else { const u = Math.min(1, (T - HOVER) / DASH), [ox, oy, oz] = orb(HOVER); x = ox + (h.x - ox) * u * 0.8; y = oy + (h.y - oy) * u * 0.8; z = oz + (h.z - oz) * u * 0.8;
      if (u >= 1 && !A.stung) { A.stung = true; if (A.uid === meUid) onSting(k); } }
    b.g.visible = true;
    b.g.position.set(x + (Math.random() - 0.5) * 0.02, y, z + (Math.random() - 0.5) * 0.02); face(b, x, y, z);
    angryM.emissiveIntensity = 0.3 + (Math.sin(pn * 18) * 0.5 + 0.5) * 0.9;
    for (const w of b.wings) w.rotation.z = w.userData.s * (0.2 + Math.sin(pn * 140) * 0.7);
    if (A.buzz) A.buzz.set(x, y, z, true);
  }
  function pick(k, uid) { const c = crawlers[k]; if (!c) return; c.hold = uid; c.fly = null; c.stick = null; c.g.visible = true; }
  function toss(k, p, v, mine = false) {
    const c = crawlers[k]; if (!c) return;
    c.hold = null; c.stick = null; c.fly = { x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], b: 0, mine, age: 0 };
  }
  // 붙기: 벽·나무는 그 자리, 고양이·사람은 따라다닌다. 3.5초 뒤 떨어진다
  const STICK_S = 3.5;
  function stick(k, st) {
    const c = crawlers[k]; if (!c) return;
    c.fly = null; c.hold = null; c.stick = { ...st, t0: performance.now() / 1000 };
    if (st.kind === 'person' && st.uid === meUid) ov.t0 = performance.now() / 1000;
    tap(st.x, st.y, st.z, 0.8);
  }
  function stickPos(c, out) {
    const st = c.stick;
    if (st.kind === 'wall' || st.kind === 'tree') return out.set(st.x, st.y, st.z);
    return anchor(st, out);
  }
  // 1인칭 화면 앞을 기어 지나가는 애벌레(내 몸에 붙었을 때)
  const ov = { g: null, t0: -99 };
  if (camera) { const m = makeCrawler('cat'); ov.g = m.g; ov.segs = m.segs; m.g.visible = false; m.g.scale.setScalar(0.55); camera.add(m.g); m.g.traverse((o) => { o.castShadow = false; if (o.material) o.renderOrder = 5; }); }
  function overlay(now, first) {
    if (!ov.g) return;
    const u = (now - ov.t0) / STICK_S;
    ov.g.visible = first && u >= 0 && u < 1.15;
    if (!ov.g.visible) return;
    // 왼쪽 위에서 오른쪽으로 꿈틀꿈틀 기어가다가, 마지막엔 아래로 툭 떨어진다
    const x = -0.32 + Math.min(1, u / 0.85) * 0.5, fall = Math.max(0, u - 0.85) / 0.3, y = 0.1 - fall * fall * 0.6;
    ov.g.position.set(x, y, -0.5); ov.g.rotation.set(Math.PI / 2 - 0.3, 0, -Math.PI / 2 + Math.sin(now * 3) * 0.1);
    ov.segs.forEach((m, i) => { m.position.set(0, Math.sin(now * 9 - i * 0.9) * 0.012, -i * 0.07); });
  }
  // 떨어진 자리에서 다시 원을 돈다: 지금 시각의 각도에서 머리가 그 자리에 오도록 중심을 옮긴다
  function land(c, x, z) {
    x = Math.max(P.x0 + 2.5, Math.min(P.x1 - 2.5, x)); z = Math.max(P.z0 + 2.5, Math.min(P.z1 - 2.5, z));
    const a = angleAt(c, Date.now() / 1000 + c.off);
    c.cx = x - Math.cos(a) * c.rad; c.cz = z - Math.sin(a) * c.rad; c.fly = null;
  }
  function headPos(c) { return c.segs[0].position; }
  // 들고 있을 때: 머리는 손에, 나머지 마디는 아래로 늘어져 꿈틀
  function chainHang(c, T, x, y, z) {
    let s = 0;
    for (let i = 0; i < c.segs.length; i++) {
      const m = c.segs[i];
      if (i) s += (c.segs[i - 1].userData.r + m.userData.r) * 0.85;
      m.position.set(x + Math.sin(T * 6 - i * 0.9) * 0.025 * Math.min(1, i), y - s, z + Math.cos(T * 5 - i * 0.7) * 0.015 * Math.min(1, i));
    }
    c.segs[0].rotation.set(0, 0, 0);
  }
  // 나는 중: 속도 반대쪽으로 마디가 따라온다
  function chainTrail(c, T) {
    const f = c.fly, sp = Math.hypot(f.vx, f.vy, f.vz) || 1, dx = -f.vx / sp, dy = -f.vy / sp, dz = -f.vz / sp;
    let s = 0;
    for (let i = 0; i < c.segs.length; i++) {
      const m = c.segs[i];
      if (i) s += (c.segs[i - 1].userData.r + m.userData.r) * 0.85;
      m.position.set(f.x + dx * s, Math.max(m.userData.r * 0.9, f.y + dy * s) + Math.sin(T * 8 - i) * 0.01, f.z + dz * s);
    }
    c.segs[0].rotation.y = Math.atan2(f.vx, f.vz);
  }

  return {
    count: () => ({ bees: bees.length, flies: flies.length, free: free.length, crawlers: crawlers.length }),
    crawlers, flies, free,
    // 앞(ry 방향) 1.5m 안의 애벌레·지렁이
    tryPick(x, z, ry) {
      const fx = x + Math.sin(ry) * 0.75, fz = z + Math.cos(ry) * 0.75;
      let best = -1, bd = 1.5;
      for (const c of crawlers) {
        if (c.hold || c.fly || c.stick || !c.g.visible) continue;
        const h = headPos(c), d = Math.min(Math.hypot(h.x - fx, h.z - fz), Math.hypot(h.x - x, h.z - z));
        if (d < bd) { bd = d; best = c.k; }
      }
      return best;
    },
    heldBy(uid) { const c = crawlers.find((c) => c.hold === uid); return c ? c.k : -1; },
    pick, toss,
    // 손에서 놓는 자리(던질 때 출발점)
    handOf(k) { const h = headPos(crawlers[k]); return [h.x, h.y, h.z]; },
    onMessage(uid, m) {
      if (m.a === 'anger' && bees[m.k] && typeof m.uid === 'string') anger(m.k, m.uid);
      else if (m.a === 'pick') pick(m.k, uid);
      else if (m.a === 'throw' && Array.isArray(m.p) && Array.isArray(m.v)) toss(m.k, m.p, m.v);
      else if (m.a === 'stick' && Array.isArray(m.p) && ['wall', 'tree', 'cat', 'person'].includes(m.kind)) stick(m.k, { kind: m.kind, uid: m.uid, ci: m.ci, x: m.p[0], y: m.p[1], z: m.p[2], o: m.o });
    },
    // Hit 앞 1.5m 안의 벌(화난 적 없거나 30초 지난 것)
    tryHitBee(x, y, z, ry) {
      const pn = performance.now() / 1000; let best = -1, bd = 1.5;
      bees.forEach((b, k) => {
        if (b.angry || pn < (b.calm || 0) || !b.g.visible) return;
        const p = b.g.position, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
        let da = Math.atan2(dx, dz) - ry; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (d < bd && (Math.abs(da) < 1.1 || d < 0.5) && p.y > y - 0.2 && p.y < y + 2.4) { bd = d; best = k; }
      });
      return best;
    },
    anger, calm,
    stuckOn(uid) { return crawlers.some((c) => c.stick && c.stick.kind === 'person' && c.stick.uid === uid); },
    update(t, dt, cam, first = false) {
      const now = Date.now() / 1000;
      fireflies(now, cam); overlay(performance.now() / 1000, first);
      // 밤에는 나비·벌이 쉬러 가고(안 보임), 반딧불이 뜬다
      const day = NOW.night < 0.55;
      if (!day) { for (const f of flies) f.g.visible = false; for (const f of free) { f.g.visible = false; f.prev = null; } bees.forEach((b, k) => { if (b.angry) calm(k); b.g.visible = false; }); }
      else {
      // 나비: 12초마다 7초는 꽃에 앉아 날개를 천천히 접었다 편다
      for (const f of flies) {
        const vis = near(cam, f.bed.x, f.bed.z); f.g.visible = vis; if (!vis) continue;
        const T = now + f.off, cyc = Math.floor(T / 12), u = T - cyc * 12;
        const fl = f.bed.flowers[(cyc * 7 + Math.floor(f.off)) % f.bed.flowers.length];
        const fly = (tt) => [f.bed.x + Math.sin(tt * f.a * 2.1 + f.off) * 1.4, 0.7 + Math.sin(tt * 1.3 + f.off) * 0.2, f.bed.z + Math.sin(tt * f.b * 2.4 + f.off * 0.7) * 1.2];
        let x, y, z, flap;
        if (u < 7) { x = fl.x; y = fl.y + 0.02; z = fl.z; flap = 0.25 + Math.sin(T * 2.5) * 0.25; }
        else {
          [x, y, z] = fly(T);
          const k = u < 8 ? ease(u - 7) : u > 11 ? ease(12 - u) : 1;
          if (k < 1) { x = fl.x + (x - fl.x) * k; y = fl.y + 0.02 + (y - fl.y - 0.02) * k; z = fl.z + (z - fl.z) * k; }
          flap = 0.15 + (0.5 + 0.5 * Math.sin(T * 19)) * 1.1;
        }
        f.g.position.set(x, y + (u >= 3 ? Math.sin(T * 19) * 0.015 : 0), z); face(f, x, y, z);
        for (const w of f.wings) w.rotation.z = w.userData.s * flap;
      }
      // 자유 나비: 공원 위 넓은 경로, 높이 1~2.5m
      for (const f of free) {
        const T = now + f.off;
        const x = f.cx + Math.sin(T * f.fa * 2 * Math.PI) * f.ax + Math.sin(T * 0.7) * 0.6;
        const z = f.cz + Math.sin(T * f.fb * 2 * Math.PI + f.off) * f.az + Math.cos(T * 0.9) * 0.6;
        const y = 1.7 + Math.sin(T * 0.45 + f.off) * 0.6 + Math.sin(T * 2.3) * 0.15;
        const vis = near(cam, x, z); f.g.visible = vis; if (!vis) { f.prev = null; continue; }
        f.g.position.set(x, y + Math.sin(T * 19) * 0.015, z); face(f, x, y, z);
        const flap = 0.15 + (0.5 + 0.5 * Math.sin(T * 19)) * 1.1;
        for (const w of f.wings) w.rotation.z = w.userData.s * flap;
      }
      // 벌: 꽃 하나 둘레를 8자로 돌다가 6초마다 다른 꽃으로
      const pn = performance.now() / 1000;
      for (let bk = 0; bk < bees.length; bk++) {
        const b = bees[bk];
        if (b.angry) { angryStep(b, bk, pn); continue; }
        const vis = near(cam, b.bed.x, b.bed.z); b.g.visible = vis; if (!vis) continue;
        const T = now * b.sp + b.off, cyc = Math.floor(T / 6), u = T - cyc * 6, fs = b.bed.flowers;
        const A = fs[(cyc * 5 + Math.floor(b.off)) % fs.length], B = fs[((cyc + 1) * 5 + Math.floor(b.off)) % fs.length];
        const eight = (c, tt) => [c.x + Math.sin(tt * 2.2) * 0.16, c.y + 0.09 + Math.sin(tt * 3.1) * 0.03, c.z + Math.sin(tt * 4.4) * 0.08];
        let [x, y, z] = eight(A, T);
        // 주기 1~2.8초는 꽃 위에 내려앉아 머문다
        if (u > 1 && u < 2.8) { const k = Math.min(1, (u - 1) * 4, (2.8 - u) * 4); x += (A.x - x) * k; y += (A.y + 0.035 - y) * k; z += (A.z - z) * k; }
        if (u > 5) { const [x2, y2, z2] = eight(B, T), k = ease(u - 5); x += (x2 - x) * k; y += (y2 - y) * k + Math.sin(k * Math.PI) * 0.25; z += (z2 - z) * k; }
        if (b.back) { const u = (pn - b.back.t0) / 1.5; if (u >= 1) b.back = null; else { const e = ease(u); x = b.back.x + (x - b.back.x) * e; y = b.back.y + (y - b.back.y) * e; z = b.back.z + (z - b.back.z) * e; } }
        b.g.position.set(x, y, z); face(b, x, y, z);
        const fl = Math.sin(now * 90 + b.off) * 0.6;
        for (const w of b.wings) w.rotation.z = w.userData.s * (0.2 + fl);
      }
      }
      // 애벌레·지렁이: 원 궤도를 꿈틀대며 천천히(마디가 차례로 들썩인다). 손에 있거나 날아가는 중이면 그쪽
      const step = Math.min(dt, 0.05);
      for (const c of crawlers) {
        const T = now + c.off;
        if (c.hold) {
          const h = handPos(c.hold, hv);
          if (!h) { const p = headPos(c); toss(c.k, [p.x, p.y, p.z], [0, 0, 0]); }
          else { c.g.visible = near(cam, h.x, h.z); chainHang(c, T, h.x, h.y - 0.03, h.z); continue; }
        }
        if (c.stick) {
          const st = c.stick, pn = performance.now() / 1000, h = stickPos(c, hv);
          if (!h || pn - st.t0 > STICK_S) { const p = h || headPos(c); c.stick = null; toss(c.k, [p.x, p.y, p.z], [0, -0.5, 0]); }
          else {
            // 내 몸에 붙어 1인칭이면 3D 애벌레는 숨기고 화면 앞 overlay 가 대신
            c.g.visible = near(cam, h.x, h.z) && !(st.kind === 'person' && st.uid === meUid && first);
            chainHang(c, T, h.x, h.y, h.z); continue;
          }
        }
        if (c.fly) {
          const f = c.fly;
          for (let left = step; left > 1e-6;) {
            const h = Math.min(left, 0.01); left -= h;
            f.vy -= GRAV * h; f.x += f.vx * h; f.y += f.vy * h; f.z += f.vz * h; f.age += h;
            if (f.mine && f.age > 0.08 && f.y > 0.15) { // 던진 사람만 부딪힘을 판정하고 알린다
              const hit = hitTest(f.x, f.y, f.z);
              if (hit) { const st = { kind: hit.kind, uid: hit.uid, ci: hit.ci, x: hit.x, y: hit.y, z: hit.z, o: hit.o }; stick(c.k, st); onStick(c.k, st); break; }
            }
            const floor = c.segs[0].userData.r * 0.9;
            if (f.y <= floor && f.vy < 0) {
              f.y = floor;
              if (f.b === 0 && f.vy < -1.2) { f.vy = -f.vy * 0.3; f.vx *= 0.55; f.vz *= 0.55; f.b = 1; }
              else { f.vx = f.vy = f.vz = 0; land(c, f.x, f.z); tap(f.x, 0.05, f.z, 0.5); break; }
            }
          }
          if (c.stick) continue;
          if (c.fly) { c.g.visible = near(cam, f.x, f.z); chainTrail(c, T); continue; }
        }
        const vis = near(cam, c.cx, c.cz); c.g.visible = vis; if (!vis) continue;
        const a0 = angleAt(c, T);
        let s = 0;
        for (let i = 0; i < c.segs.length; i++) {
          const m = c.segs[i], r = m.userData.r;
          if (i) s += (c.segs[i - 1].userData.r + r) * 0.85;
          const a = a0 - c.dir * s / c.rad, wig = Math.sin(T * 4 - i * 0.9) * (c.worm ? 0.03 : 0.015);
          const rr = c.rad + wig, x = c.cx + Math.cos(a) * rr, z = c.cz + Math.sin(a) * rr;
          const lift = c.worm ? 0 : Math.max(0, Math.sin(T * 3 - i * 0.8)) * 0.03;
          m.position.set(x, r * 0.9 + lift, z);
          if (i === 0) m.rotation.set(0, Math.atan2(-Math.sin(a) * c.dir, Math.cos(a) * c.dir), 0);
        }
      }
      void tmp;
    },
  };
}
