// 작은 생물(WAE Design 그림): 나비·벌(꽃밭 주변)·애벌레·지렁이(잔디). 모두 큰 검은 눈 두 개와 검은 콧수염.
// 네트워크로 보내지 않는다: Date.now() 로 움직여서 모두에게 대체로 같게 보인다. 멀면(32m) 숨기고 갱신하지 않는다.
import * as THREE from 'three';
import { lit } from './gfx.js';
import { addFace } from './cat.js';

const FAR = 32;
const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const noShadow = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); return g; };
const black = lit('#151515', { flat: false, rough: 0.4 });

// ── 나비: 흰 캡슐 몸, 검은 더듬이, 날개 4장(굵은 색 테두리 + 반투명 안쪽) ──
const WING = ['#f5c518', '#1f1f1f', '#3d7bff', '#ff6fae'];
const wingCache = new Map();
function wingParts(color) {
  if (wingCache.has(color)) return wingCache.get(color);
  const ell = (rx, ry, cx, cy) => { const p = new THREE.Path(); p.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0); return p; };
  const mkWing = (rx, ry, cx, cy) => {
    const s = new THREE.Shape(); s.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0);
    s.holes.push(ell(rx * 0.62, ry * 0.62, cx, cy));
    return { rim: new THREE.ShapeGeometry(s, 24), fill: new THREE.ShapeGeometry(new THREE.Shape(ell(rx * 0.64, ry * 0.64, cx, cy).getPoints(24)), 24) };
  };
  const parts = {
    up: mkWing(0.13, 0.1, 0.13, 0.05), lo: mkWing(0.09, 0.075, 0.09, -0.07),
    rim: lit(color, { flat: false, rough: 0.5 }),
    fill: new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.55), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }),
  };
  parts.rim.side = THREE.DoubleSide;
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
  return { g: noShadow(g), body, wings };
}

// ── 벌: 노란 타원 몸 + 검은 줄 셋, 흰 고리 날개 둘 ──
let beeTex = null;
function beeMat() {
  if (!beeTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#f7c62f'; x.fillRect(0, 0, 64, 128); x.fillStyle = '#1b1b1b';
    for (const v of [0.36, 0.53, 0.7]) x.fillRect(0, v * 128 - 8, 64, 15);
    beeTex = new THREE.CanvasTexture(c); beeTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: beeTex, roughness: 0.55 });
}
let beeM = null;
function makeBee() {
  beeM = beeM || beeMat();
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const geo = new THREE.SphereGeometry(1, 16, 12).rotateX(-Math.PI / 2); // 극이 앞뒤 → 줄무늬가 몸을 두른다
  const b = new THREE.Mesh(geo, beeM); b.scale.set(0.065, 0.062, 0.09); body.add(b);
  const head = new THREE.Group(); head.position.set(0, 0.005, 0.07); body.add(head);
  addFace(head, { r: 0.016, gap: 0.024, y: 0.012, z: 0.022, mus: 0.9 });
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.035, 6), black); sting.rotation.x = -Math.PI / 2; sting.position.z = -0.1; body.add(sting);
  const ringM = lit('#ffffff', { flat: false, rough: 0.3 }), wings = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(s * 0.02, 0.05, -0.005); body.add(pv);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.007, 6, 18), ringM); r.position.set(s * 0.035, 0.025, 0); r.rotation.set(Math.PI / 2 - 0.3, 0, s * 0.5); pv.add(r);
    pv.userData.s = s; wings.push(pv);
  }
  return { g: noShadow(g), body, wings };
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
export function createCritters({ scene, map, mobile }) {
  const R = rng(4242), beds = map.beds || [];
  const flies = [], bees = [], crawlers = [];
  beds.forEach((bed, bi) => {
    const nb = mobile ? 1 : 2 + (bi % 2), nf = mobile ? 1 : 1 + ((bi + 1) % 2);
    for (let i = 0; i < nb; i++) { const m = makeBee(); scene.add(m.g); bees.push({ ...m, bed, off: R() * 100, sp: 0.8 + R() * 0.5, prev: null }); }
    for (let i = 0; i < nf; i++) { const m = makeButterfly(WING[Math.floor(R() * WING.length)]); scene.add(m.g); flies.push({ ...m, bed, off: R() * 100, a: 0.23 + R() * 0.1, b: 0.31 + R() * 0.1, prev: null }); }
  });
  // 기어다니는 것: 잔디 위 원 궤도(궤도 전체가 빈 곳인지 확인)
  const P = map.park || { x0: -80, x1: 40, z0: -60, z1: 60 };
  let tries = 0;
  while (crawlers.length < (mobile ? 5 : 8) && tries++ < 3000) {
    const cx = P.x0 + 6 + R() * (Math.min(40, P.x1) - P.x0 - 12), cz = P.z0 + 6 + R() * (P.z1 - P.z0 - 12), rad = 1.6 + R() * 1.6;
    let ok = true;
    for (let k = 0; k < 16 && ok; k++) { const a = (k / 16) * Math.PI * 2; if (map.busy(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad, 0.2)) ok = false; }
    if (!ok) continue;
    const m = makeCrawler(crawlers.length % 3 === 2 ? 'worm' : 'cat'); scene.add(m.g);
    crawlers.push({ ...m, cx, cz, rad, dir: R() < 0.5 ? 1 : -1, off: R() * 1000, sp: m.worm ? 0.07 : 0.1 });
  }
  const tmp = new THREE.Vector3();
  const near = (cam, x, z) => !cam || (cam.position.x - x) ** 2 + (cam.position.z - z) ** 2 < FAR * FAR;
  const ease = (u) => u * u * (3 - 2 * u);
  const face = (o, x, y, z) => {
    if (o.prev) { const dx = x - o.prev.x, dz = z - o.prev.z, dy = y - o.prev.y, h = Math.hypot(dx, dz); if (h > 1e-4) { const want = Math.atan2(dx, dz); let d = want - o.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.g.rotation.y += d * 0.25; o.body.rotation.x = -Math.atan2(dy, h) * 0.5; } }
    o.prev = { x, y, z };
  };

  return {
    count: () => ({ bees: bees.length, flies: flies.length, crawlers: crawlers.length }),
    update(t, dt, cam) {
      const now = Date.now() / 1000;
      // 나비: 12초마다 3초는 꽃에 앉아 날개를 천천히 접었다 편다
      for (const f of flies) {
        const vis = near(cam, f.bed.x, f.bed.z); f.g.visible = vis; if (!vis) continue;
        const T = now + f.off, cyc = Math.floor(T / 12), u = T - cyc * 12;
        const fl = f.bed.flowers[(cyc * 7 + Math.floor(f.off)) % f.bed.flowers.length];
        const fly = (tt) => [f.bed.x + Math.sin(tt * f.a * 2.1 + f.off) * 2.4, 0.95 + Math.sin(tt * 1.3 + f.off) * 0.35, f.bed.z + Math.sin(tt * f.b * 2.4 + f.off * 0.7) * 2.0];
        let x, y, z, flap;
        if (u < 3) { x = fl.x; y = fl.y + 0.02; z = fl.z; flap = 0.25 + Math.sin(T * 2.5) * 0.25; }
        else {
          [x, y, z] = fly(T);
          const k = u < 4 ? ease(u - 3) : u > 11 ? ease(12 - u) : 1;
          if (k < 1) { x = fl.x + (x - fl.x) * k; y = fl.y + 0.02 + (y - fl.y - 0.02) * k; z = fl.z + (z - fl.z) * k; }
          flap = 0.15 + (0.5 + 0.5 * Math.sin(T * 19)) * 1.1;
        }
        f.g.position.set(x, y + (u >= 3 ? Math.sin(T * 19) * 0.015 : 0), z); face(f, x, y, z);
        for (const w of f.wings) w.rotation.z = w.userData.s * flap;
      }
      // 벌: 꽃 하나 둘레를 8자로 돌다가 6초마다 다른 꽃으로
      for (const b of bees) {
        const vis = near(cam, b.bed.x, b.bed.z); b.g.visible = vis; if (!vis) continue;
        const T = now * b.sp + b.off, cyc = Math.floor(T / 6), u = T - cyc * 6, fs = b.bed.flowers;
        const A = fs[(cyc * 5 + Math.floor(b.off)) % fs.length], B = fs[((cyc + 1) * 5 + Math.floor(b.off)) % fs.length];
        const eight = (c, tt) => [c.x + Math.sin(tt * 2.2) * 0.28, c.y + 0.16 + Math.sin(tt * 3.1) * 0.05, c.z + Math.sin(tt * 4.4) * 0.14];
        let [x, y, z] = eight(A, T);
        if (u > 5) { const [x2, y2, z2] = eight(B, T), k = ease(u - 5); x += (x2 - x) * k; y += (y2 - y) * k + Math.sin(k * Math.PI) * 0.25; z += (z2 - z) * k; }
        b.g.position.set(x, y, z); face(b, x, y, z);
        const fl = Math.sin(now * 90 + b.off) * 0.6;
        for (const w of b.wings) w.rotation.z = w.userData.s * (0.2 + fl);
      }
      // 애벌레·지렁이: 원 궤도를 꿈틀대며 천천히(마디가 차례로 들썩인다)
      for (const c of crawlers) {
        const vis = near(cam, c.cx, c.cz); c.g.visible = vis; if (!vis) continue;
        const T = now + c.off, a0 = c.dir * (T * c.sp) / c.rad;
        let s = 0;
        for (let i = 0; i < c.segs.length; i++) {
          const m = c.segs[i], r = m.userData.r;
          if (i) s += (c.segs[i - 1].userData.r + r) * 0.85;
          const a = a0 - c.dir * s / c.rad, wig = Math.sin(T * 4 - i * 0.9) * (c.worm ? 0.03 : 0.015);
          const rr = c.rad + wig, x = c.cx + Math.cos(a) * rr, z = c.cz + Math.sin(a) * rr;
          const lift = c.worm ? 0 : Math.max(0, Math.sin(T * 3 - i * 0.8)) * 0.03;
          m.position.set(x, r * 0.9 + lift, z);
          if (i === 0) m.rotation.y = Math.atan2(-Math.sin(a) * c.dir, Math.cos(a) * c.dir);
        }
      }
      void tmp; void dt;
    },
  };
}
