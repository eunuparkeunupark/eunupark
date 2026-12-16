// 놀이공원(EP WORLD PARK): 공원 동문 건너편, 동쪽 건물 줄 틈(lots.js 'amuse')으로 들어가는 둥근 사각형 땅.
// 롤러코스터가 둘레를 돌고, 가운데 회전목마, 북쪽 바이킹, 동쪽 대관람차, 남동 자이로드롭, 남쪽 후룹라이드,
// 북서 귀신의 집(앞면만), 북동 범퍼카 자리(준비 중), 포차 둘, 입구 옆 식당·굿즈샵.
// main.js 의 houses 와 같은 모양(colliders·rects·seats·labels·clampWalk·camBox·showNear·update)에 탑승(isRide·board·mountOf …)을 더했다.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { NOW } from './daytime.js';
import { M, tex, box, cyl } from './bkit.js';
import { CITY_WALK } from './aquarium.js';
import { put, mats, rod, bulbs, fontTex, carousel, viking, ferris, dropTower, LOW } from './rides.js';
import { coaster, flume } from './coaster.js';

export const AM = { x0: 158, x1: 274, z0: -57, z1: 57, r: 16, cx: 216, cz: 0 };
const PASS = 7.5; // 건물 틈 통로 반폭
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 둥근 사각형 안으로(여백 m)
function inRR(x, z, m = 0) {
  const x0 = AM.x0 + m, x1 = AM.x1 - m, z0 = AM.z0 + m, z1 = AM.z1 - m, r = AM.r;
  const cx = clamp(x, x0 + r, x1 - r), cz = clamp(z, z0 + r, z1 - r), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && d <= r) return null;
  if (d > r || x < x0 || x > x1 || z < z0 || z > z1) { const k = d > 1e-6 ? r / d : 0; return { x: cx + dx * Math.min(1, k), z: cz + dz * Math.min(1, k) }; }
  return null;
}
const rrPath = (p, x0, z0, x1, z1, r) => { p.moveTo(x0 + r, z0); p.lineTo(x1 - r, z0); p.quadraticCurveTo(x1, z0, x1, z0 + r); p.lineTo(x1, z1 - r); p.quadraticCurveTo(x1, z1, x1 - r, z1); p.lineTo(x0 + r, z1); p.quadraticCurveTo(x0, z1, x0, z1 - r); p.lineTo(x0, z0 + r); p.quadraticCurveTo(x0, z0, x0 + r, z0); };

// 탑승 원(초록): 기구마다
const STATIONS = { co: { x: 171.4, z: -22 }, ca: { x: 203.2, z: 0 }, vk: { x: 214, z: -34.2 }, fw: { x: 250.6, z: 0 }, dt: { x: 243.4, z: 36 }, lf: { x: 192, z: 32.6 } };
// 가게: 조준 대신 카운터 앞에서 클릭
const SHOPS = [
  { id: 'churro', x: 196, z: -21.6, item: 'churro', name: 'Churros', msg: '츄러스 나왔어요. Shift 로 한 입씩' },
  { id: 'cotton', x: 238, z: 21.4, item: 'cotton', name: 'Cotton Candy', msg: '솜사탕 나왔어요. Shift 로 한 입씩' },
  { id: 'diner', x: 184, z: 10.2, item: 'corndog', name: 'Corn Dog', msg: '핫도그 나왔어요. Shift 로 한 입씩' },
  { id: 'goods', x: 199, z: 10.2, item: 'balloon', name: 'Balloon', msg: '풍선이에요. 꾹 눌러 던질 수 있어요' },
];

export function buildAmuse(statics, scene) {
  const m = mats(), colliders = [], rects = [], seats = [], labels = [];
  const st = new THREE.Group(); statics.add(st);
  const add = (o) => (st.add(o), o);

  // ── 바닥: 잔디 + 길을 한 장의 캔버스로(1024², 11cm/px) ──
  const W = AM.x1 - AM.x0, H = AM.z1 - AM.z0, PX = 1024 / Math.max(W, H);
  const groundT = tex(1024, 1024, (x, w, h) => {
    const X = (wx) => (wx - AM.x0) * PX, Z = (wz) => (wz - AM.z0) * PX;
    x.fillStyle = '#6aa84f'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '40,90,30' : '150,200,110'},${0.08 + Math.random() * 0.1})`; x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    const pave = (draw, base = '#e9d9bf') => { x.save(); x.beginPath(); draw(); x.clip(); x.fillStyle = base; x.fillRect(0, 0, w, h); for (let yy = 0; yy < h; yy += 9) for (let xx = (yy / 9) % 2 ? 0 : 9; xx < w; xx += 18) { x.fillStyle = `rgba(150,110,80,${0.08 + Math.random() * 0.08})`; x.fillRect(xx, yy, 17, 8); } x.restore(); };
    const road = (pts, wd) => { x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#7d6a52'; x.lineWidth = (wd + 0.5) * PX; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.stroke(); x.strokeStyle = '#e9d9bf'; x.lineWidth = wd * PX; x.stroke(); x.restore(); };
    // 큰길: 입구 → 회전목마 광장 → 대관람차, 가로길: 바이킹 ↔ 후룹라이드, 둘레 산책길
    road([[AM.x0, 0], [240, 0], [252, 0]], 8.5);
    road([[214, -32], [214, 26]], 6);
    road([[170, -22], [196, -22], [214, -22]], 5); road([[214, -22], [236, -22], [250, -36]], 5);
    road([[180, 24], [214, 24], [236, 24], [244, 36]], 5);
    road([[176, -10], [182, -24], [184, -30]], 4);
    road([[236, -22], [244, -6]], 4); road([[236, 24], [244, 6]], 4);
    // 회전목마 광장(동심원 무늬)
    x.save(); x.translate(X(214), Z(0)); for (let r = 16; r > 0; r -= 2) { x.fillStyle = r % 4 ? '#ead8bb' : '#d9b98f'; x.beginPath(); x.arc(0, 0, r * PX, 0, TAU); x.fill(); } x.restore();
    // 범퍼카 자리
    x.fillStyle = '#5b5f66'; x.fillRect(X(244), Z(-46), 20 * PX, 16 * PX);
    // 기구 바닥: 바이킹·관람차·드롭은 콘크리트
    for (const [cx, cz, rw, rh] of [[214, -40, 24, 12], [256, 0, 10, 28], [250, 36, 13, 13]]) { x.fillStyle = '#c8c2b6'; x.fillRect(X(cx - rw / 2), Z(cz - rh / 2), rw * PX, rh * PX); }
    // 귀신의 집 앞 검은 자갈
    x.save(); x.translate(X(184), Z(-30)); x.rotate(-0.63); x.fillStyle = '#3a3a3a'; x.fillRect(-9 * PX, -2 * PX, 18 * PX, 9 * PX); x.restore();
    // 테두리 화단
    x.lineWidth = 3 * PX; x.strokeStyle = '#4f8a3a'; x.beginPath(); rrPath(x, X(AM.x0) + 1.5 * PX, Z(AM.z0) + 1.5 * PX, X(AM.x1) - 1.5 * PX, Z(AM.z1) - 1.5 * PX, AM.r * PX); x.stroke();
  });
  groundT.anisotropy = 8;
  {
    const sh = new THREE.Shape(); rrPath(sh, AM.x0, -AM.z1, AM.x1, -AM.z0, AM.r); // ShapeGeometry 는 xy → 눕히면 y → -z
    const g = new THREE.ShapeGeometry(sh, 24), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - AM.x0) * PX / 1024, 1 - (-p.getY(i) - AM.z0) * PX / 1024);
    const gm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: groundT, roughness: 0.95 })); gm.rotation.x = -Math.PI / 2; gm.position.y = 0.012; gm.receiveShadow = true; gm.name = 'live-amground'; scene.add(gm);
    // 건물 틈 통로(건너편 인도 → 공원 땅)
    const pt = tex(256, 256, (x, w, h) => { x.fillStyle = '#e9d9bf'; x.fillRect(0, 0, w, h); for (let yy = 0; yy < h; yy += 16) for (let xx = (yy / 16) % 2 ? 0 : 16; xx < w; xx += 32) { x.fillStyle = `rgba(150,110,80,${0.08 + Math.random() * 0.1})`; x.fillRect(xx, yy, 31, 15); } x.fillStyle = '#6aa84f'; x.fillRect(0, 0, w, 20); x.fillRect(0, h - 20, w, 20); }, [6, 1]);
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(AM.x0 + 2 - 144, PASS * 2 + 2), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 })); pg.rotation.x = -Math.PI / 2;
    pg.position.set((144 + AM.x0 + 2) / 2, 0.014, 0); pg.receiveShadow = true; pg.name = 'live-ampass'; scene.add(pg);
  }
  // ── 울타리(흰 난간 + 빨간 기둥 머리) + 산울타리 ──
  {
    const pts = []; const c = new THREE.Path(); rrPath(c, AM.x0 + 0.4, AM.z0 + 0.4, AM.x1 - 0.4, AM.z1 - 0.4, AM.r - 0.4);
    const sp = c.getSpacedPoints(Math.round(((W + H) * 2) / 2.6));
    for (const q of sp) { if (q.x < AM.x0 + 1 && Math.abs(q.y) < PASS + 1) continue; pts.push(q); }
    const postG = new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8), capG = new THREE.SphereGeometry(0.11, 10, 8);
    const pm = new THREE.InstancedMesh(postG, m.white, pts.length), cm = new THREE.InstancedMesh(capG, m.red, pts.length), mt = new THREE.Matrix4();
    pts.forEach((q, i) => { mt.makeTranslation(q.x, 0.6, q.y); pm.setMatrixAt(i, mt); mt.makeTranslation(q.x, 1.25, q.y); cm.setMatrixAt(i, mt); });
    pm.castShadow = true; scene.add(pm, cm);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (Math.hypot(a.x - b.x, a.y - b.y) > 4) continue; for (const y of [0.45, 1.05]) rod(st, V(a.x, y, a.y), V(b.x, y, b.y), 0.035, m.white, 6); }
    // 산울타리(둥근 덤불) 안쪽
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 1), M('#3f7d34', { rough: 0.9 }), pts.length);
    const c2 = new THREE.Path(); rrPath(c2, AM.x0 + 1.4, AM.z0 + 1.4, AM.x1 - 1.4, AM.z1 - 1.4, AM.r - 1.4); const bp = c2.getSpacedPoints(pts.length); let bi = 0;
    for (const q of bp) { if (q.x < AM.x0 + 3 && Math.abs(q.y) < PASS + 1.5) continue; if (bi >= pts.length) break; const s = 0.8 + ((bi * 37) % 10) / 25; mt.compose(V(q.x, 0.45 * s, q.y), new THREE.Quaternion(), V(s, s * 0.75, s)); bush.setMatrixAt(bi++, mt); }
    bush.count = bi; bush.castShadow = true; bush.receiveShadow = true; scene.add(bush);
  }
  const glowList = []; // 밤에 밝아지는 전구 묶음
  // ── 입구 게이트(파란 탑 둘 + 아치 + 간판) ──
  {
    const gx = AM.x0 + 1.5, g = new THREE.Group(); g.position.set(gx, 0, 0); add(g);
    const blue = M('#0b5394', { rough: 0.4, metal: 0.2 }), tipM = M('#cc0000', { rough: 0.4 });
    for (const s of [-1, 1]) {
      g.add(put(mk(new THREE.CylinderGeometry(1.3, 1.5, 9, 16), blue), { position: V(0, 4.5, s * (PASS + 1.2)) }));
      for (const y of [2.5, 6, 8.8]) g.add(put(mk(new THREE.CylinderGeometry(1.42, 1.42, 0.3, 16), m.white), { position: V(0, y, s * (PASS + 1.2)) }));
      g.add(put(mk(new THREE.ConeGeometry(1.7, 3.2, 16), tipM), { position: V(0, 10.6, s * (PASS + 1.2)) }));
      g.add(put(mk(new THREE.SphereGeometry(0.3, 12, 10), m.gold), { position: V(0, 12.4, s * (PASS + 1.2)) }));
      // 깃발
      rod(g, V(0, 12.5, s * (PASS + 1.2)), V(0, 14.5, s * (PASS + 1.2)), 0.04, m.gold, 6);
      g.add(put(mk(new THREE.BoxGeometry(0.03, 0.7, 1.1), [M('#e69138'), M('#6aa84f')][(s + 1) / 2]), { position: V(0, 14.1, s * (PASS + 1.2) + 0.58) }));
      colliders.push({ x: gx, z: s * (PASS + 1.2), r: 1.6 });
      // 매표 부스
      const bx = gx + 3.2, bz = s * (PASS + 4.4);
      g.add(put(mk(new THREE.BoxGeometry(2.6, 2.6, 2.6), m.white), { position: V(3.2, 1.3, bz) }));
      g.add(put(mk(new THREE.ConeGeometry(2.2, 1.4, 4), m.red), { position: V(3.2, 3.3, bz), rotation: new THREE.Euler(0, Math.PI / 4, 0) }));
      g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), m.glass), { position: V(3.2, 1.6, bz - s * 1.31), rotation: new THREE.Euler(0, s > 0 ? Math.PI : 0, 0) }));
      colliders.push({ x: bx, z: bz, r: 1.6 });
    }
    // 아치
    const arc = new THREE.CatmullRomCurve3([V(0, 8.2, -(PASS + 0.5)), V(0, 10.4, -PASS * 0.5), V(0, 11, 0), V(0, 10.4, PASS * 0.5), V(0, 8.2, PASS + 0.5)]);
    g.add(mk(new THREE.TubeGeometry(arc, 40, 0.32, 10), blue));
    // 간판: 검정 EP + 초록 리본 WORLD PARK(EP 배너 모양)
    const sign = fontTex(1024, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.font = '900 170px Montserrat, Outfit, sans-serif'; x.textBaseline = 'middle';
      const ep = x.measureText('EP').width; x.fillStyle = '#111'; x.fillText('EP', 24, h / 2 + 8);
      const rx = 24 + ep + 18, rw = w - rx - 20; x.fillStyle = '#6aa84f'; x.beginPath(); x.moveTo(rx, 40); x.lineTo(rx + rw, 40); x.lineTo(rx + rw - 36, h / 2); x.lineTo(rx + rw, h - 40); x.lineTo(rx, h - 40); x.lineTo(rx + 30, h / 2); x.closePath(); x.fill();
      x.fillStyle = '#fff'; x.font = '900 104px Montserrat, Outfit, sans-serif'; x.textAlign = 'center'; x.fillText('WORLD PARK', rx + rw / 2 - 6, h / 2 + 6);
    }, '900 100px Montserrat');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshStandardMaterial({ map: sign, transparent: true, alphaTest: 0.4, roughness: 0.5, side: THREE.DoubleSide }));
    board.position.set(-0.4, 9.2, 0); board.rotation.y = -Math.PI / 2; g.add(board);
    const board2 = board.clone(); board2.position.set(0.02, 9.2, 0); board2.rotation.y = Math.PI / 2; g.add(board2);
    const backB = mk(new THREE.BoxGeometry(0.2, 2.9, 10.6), m.white); backB.position.set(-0.2, 9.2, 0); g.add(backB);
    const gl = []; for (let i = 0; i <= 40; i++) { const q = arc.getPoint(i / 40); gl.push(V(gx - 0.35, q.y + 0.35, q.z)); }
    const gLights = bulbs(gl, 0.55); scene.add(gLights); glowList.push(gLights);
  }
  // ── 가로등·벤치·쓰레기통·꽃밭·나무(동그란 토피어리) ──
  {
    const lampPts = [[170, -6], [186, -6], [202, -6], [186, 6], [170, 6], [228, -6], [228, 6], [208, -26], [220, -26], [208, 26], [220, 26], [244, -10], [244, 10], [236, 30], [232, -28], [198, -28]];
    const poleM = M('#1b1c1f', { rough: 0.5, metal: 0.5 }), globeM = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffd27a', emissiveIntensity: 0.2, roughness: 0.3 });
    const gp = [];
    for (const [x, z] of lampPts) {
      add(put(mk(new THREE.CylinderGeometry(0.08, 0.12, 4, 8), poleM), { position: V(x, 2, z) }));
      for (const s of [-1, 1]) { rod(st, V(x, 3.7, z), V(x + s * 0.6, 3.9, z), 0.04, poleM, 6); add(put(mk(new THREE.SphereGeometry(0.22, 12, 10), globeM), { position: V(x + s * 0.6, 3.75, z) })); gp.push(V(x + s * 0.6, 3.75, z)); }
      colliders.push({ x, z, r: 0.18 });
    }
    const lg = bulbs(gp, 1.6, '#ffd890'); scene.add(lg); glowList.push(lg);
    (amuse.globe = globeM);
    // 벤치(공원 벤치와 같은 앉기)
    const benchM = M('#cc0000', { rough: 0.5 }), legM = M('#1b1c1f', { metal: 0.5, rough: 0.5 });
    const benches = [[178, -6.5, 0], [194, -6.5, 0], [226, -30, 0], [202, 29.5, Math.PI], [222, 18, Math.PI], [206, -18, 0], [240, -14, -Math.PI / 2], [240, 14, -Math.PI / 2]];
    benches.forEach(([x, z, ry], bi) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; add(g);
      for (let k = 0; k < 4; k++) g.add(put(mk(new THREE.BoxGeometry(1.8, 0.05, 0.1), benchM), { position: V(0, 0.46, -0.1 + k * 0.12 - 0.12) }));
      for (let k = 0; k < 3; k++) g.add(put(mk(new THREE.BoxGeometry(1.8, 0.1, 0.04), benchM), { position: V(0, 0.65 + k * 0.14, -0.33), rotation: new THREE.Euler(-0.1, 0, 0) }));
      for (const sx of [-0.8, 0.8]) g.add(put(mk(new THREE.BoxGeometry(0.06, 0.46, 0.5), legM), { position: V(sx, 0.23, -0.1) }));
      for (const [k, sx] of [[0, -0.5], [1, 0.5]]) { const c = Math.cos(ry), s = Math.sin(ry); seats.push({ id: `am:b:${bi}:${k}`, x: x + sx * c, z: z - sx * s, ry, out: 0.75 }); }
      colliders.push({ x, z, r: 0.7 });
    });
    // 토피어리 나무
    const trunkM = M('#6b4a2a', { rough: 0.9 }), leafM = M('#4f8f3c', { rough: 0.85 }), leafM2 = M('#6aa84f', { rough: 0.85 });
    for (const [x, z, s] of [[176, -14, 1], [176, 14, 1.1], [200, -12, 0.9], [230, -12, 1], [230, 12, 0.9], [206, 34, 1], [244, 20, 1.1], [244, -20, 1], [198, -46, 1.2], [236, -46, 1], [180, 48, 1], [262, 30, 0.9], [262, -28, 1], [226, 46, 0.9], [168, 46, 1.1], [168, -48, 1]]) {
      add(put(mk(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 2.2 * s, 8), trunkM), { position: V(x, 1.1 * s, z) }));
      add(put(mk(new THREE.IcosahedronGeometry(1.4 * s, 2), (x + z) % 2 ? leafM : leafM2), { position: V(x, 2.9 * s, z) }));
      colliders.push({ x, z, r: 0.35 });
    }
    // 꽃밭(동그란 화단 + 꽃 점)
    const bedM = M('#7a5a3a', { rough: 0.9 }), petals = ['#ff6fa3', '#ffd34d', '#ffffff', '#c86bff', '#ff8a3d'].map((c) => M(c, { rough: 0.6 }));
    for (const [x, z] of [[205, -10], [223, -10], [205, 10], [223, 10], [168, 18], [168, -2.5 + 20]]) {
      add(put(mk(new THREE.CylinderGeometry(1.5, 1.6, 0.3, 20), bedM), { position: V(x, 0.15, z) }));
      for (let k = 0; k < (LOW ? 12 : 26); k++) { const a = k * 2.4, r = 0.2 + ((k * 7) % 12) / 9; add(put(mk(new THREE.SphereGeometry(0.12, 6, 5), petals[k % 5]), { position: V(x + Math.cos(a) * r, 0.42, z + Math.sin(a) * r) })); }
      colliders.push({ x, z, r: 1.6 });
    }
    // 쓰레기통
    for (const [x, z] of [[188, -7], [204, 7], [226, -7], [246, 4], [214, -30], [214, 22]]) { add(put(mk(new THREE.CylinderGeometry(0.32, 0.28, 0.9, 12), M('#0b5394')), { position: V(x, 0.45, z) })); colliders.push({ x, z, r: 0.35 }); }
    // 풍선 다발(굿즈샵 옆, 입구 쪽)
  }

  // ── 기구들 ──
  const rides = {
    ca: carousel(add, scene, 214, 0),
    vk: viking(add, scene, 214, -40),
    fw: ferris(add, scene, 258, 0),
    dt: dropTower(add, scene, 250, 36),
    co: coaster(add, scene),
    lf: flume(add, scene, fxRef),
  };
  // 기구 둘레 충돌
  colliders.push({ x: 214, z: 0, r: 9.9 }); // 회전목마 난간
  rects.push({ x0: 205, x1: 223, z0: -44.3, z1: -35.7 }); // 바이킹 배·발판
  for (const sx of [-7.2, 7.2]) for (const sz of [-4.05, 4.05]) colliders.push({ x: 214 + sx, z: -40 + sz, r: 0.6 });
  for (const sx of [-2.9, 2.9]) for (const sz of [-11.5, 11.5]) colliders.push({ x: 258 + sx, z: sz, r: 0.9 });
  rects.push({ x0: 252.5, x1: 262, z0: -3.3, z1: 3.3 }); // 관람차 탑승장
  colliders.push({ x: 250, z: 36, r: 3.05 }); // 드롭 링·탑
  colliders.push(...rides.co.colliders, ...rides.lf.colliders); rects.push(...rides.co.rects);
  // 탑승 원
  const ringM = new THREE.MeshBasicMaterial({ color: '#6aa84f', transparent: true, opacity: 0.85, depthWrite: false });
  for (const s of Object.values(STATIONS)) { const r = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 40).rotateX(-Math.PI / 2), ringM); r.position.set(s.x, 0.04 + (s === STATIONS.co ? 0.1 : 0), s.z); r.name = 'live-ring'; scene.add(r); }

  // ── 포차 둘(빨간 줄무늬 차양 수레) ──
  const stall = (x, z, ry, title, color, items) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; add(g);
    const body = M(color, { rough: 0.45 }), wood = M('#8a5a32', { rough: 0.8 });
    g.add(put(mk(new THREE.BoxGeometry(3.6, 1.1, 1.6), body), { position: V(0, 0.75, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(3.8, 0.08, 1.9), wood), { position: V(0, 1.34, 0.12) }));
    for (const sx of [-1.4, 1.4]) { const w = mk(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16), M('#222')); w.rotation.x = Math.PI / 2; w.position.set(sx, 0.32, 0.82); g.add(w); }
    for (const sx of [-1.7, 1.7]) g.add(put(mk(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), m.white), { position: V(sx, 2.3, -0.6) }));
    const aw = tex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0000'; c.fillRect((i * w) / 8, 0, w / 8 + 1, h); } });
    const awn = mk(new THREE.BoxGeometry(4.0, 0.06, 2.2), M('#fff', { map: aw, rough: 0.6 })); awn.position.set(0, 3.25, 0.1); awn.rotation.x = 0.22; g.add(awn);
    const scal = tex(512, 64, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0000'; c.beginPath(); c.arc((i + 0.5) * w / 10, 0, w / 20, 0, Math.PI); c.fill(); } });
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.45), new THREE.MeshStandardMaterial({ map: scal, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })); sc.position.set(0, 2.87, 1.22); g.add(sc);
    const sg = fontTex(512, 128, (c, w, h) => { c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cc0000'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#cc0000'; c.font = '700 70px Outfit, Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, w / 2, h / 2 + 4); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5 })); sgn.position.set(0, 3.75, 0.25); sgn.rotation.x = -0.1; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(2.7, 0.7, 0.06), m.white), { position: V(0, 3.75, 0.2) }));
    items(g);
    const bl = []; for (let i = 0; i <= 10; i++) { const u = i / 10, wx = -1.8 + u * 3.6, wy = 2.75 - Math.sin(u * Math.PI) * 0.18; const p = V(wx, wy, 1.25).applyAxisAngle(V(0, 1, 0), ry).add(V(x, 0, z)); bl.push(p); }
    const lb = bulbs(bl, 0.4, '#ffe9a8'); scene.add(lb); glowList.push(lb);
    const c = Math.cos(ry), s = Math.sin(ry); rects.push({ x0: x - 2.1 * Math.abs(c) - 1.0 * Math.abs(s), x1: x + 2.1 * Math.abs(c) + 1.0 * Math.abs(s), z0: z - 2.1 * Math.abs(s) - 1.0 * Math.abs(c), z1: z + 2.1 * Math.abs(s) + 1.0 * Math.abs(c) });
  };
  stall(196, -24, 0, 'CHURROS', '#cc0000', (g) => { const ch = M('#c98a3a', { rough: 0.7 }); for (let k = 0; k < 7; k++) { const o = mk(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), ch); o.position.set(-1.2 + k * 0.12, 1.66, 0.2); o.rotation.z = 0.2; g.add(o); } g.add(put(mk(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 12), m.white), { position: V(-0.85, 1.53, 0.2) })); });
  stall(238, 24, Math.PI, 'COTTON CANDY', '#e88fb6', (g) => { const pinks = [M('#ffb3d1', { rough: 0.95 }), M('#b8e2ff', { rough: 0.95 }), M('#fff1a8', { rough: 0.95 })]; for (let k = 0; k < 6; k++) { const s = mk(new THREE.IcosahedronGeometry(0.2, 1), pinks[k % 3]); s.position.set(-1.1 + k * 0.42, 1.85, 0.25); g.add(s); g.add(put(mk(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), m.white), { position: V(-1.1 + k * 0.42, 1.55, 0.25) })); } g.add(put(mk(new THREE.CylinderGeometry(0.45, 0.3, 0.35, 20), m.steel), { position: V(0.9, 1.55, 0) })); });

  // ── 식당(EP DINER)·굿즈샵: 큰길 남쪽, 앞면이 북쪽(큰길) ──
  const shop = (x, z, w, d, h, title, bodyC, roofC) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); add(g);
    const body = M(bodyC, { rough: 0.6 }), trim = M('#ffffff', { rough: 0.5 });
    // 뒤·옆 벽 + 앞은 큰 유리
    g.add(put(mk(new THREE.BoxGeometry(w, h, 0.3), body), { position: V(0, h / 2, d / 2) }));
    for (const s of [-1, 1]) g.add(put(mk(new THREE.BoxGeometry(0.3, h, d), body), { position: V(s * (w / 2 - 0.15), h / 2, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(w, 0.9, 0.3), body), { position: V(0, 0.45, -d / 2) }));
    g.add(put(mk(new THREE.BoxGeometry(w, h - 3.1, 0.3), body), { position: V(0, 3.1 + (h - 3.1) / 2, -d / 2) }));
    g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, 2.2), m.glass), { position: V(0, 2.0, -d / 2 - 0.02), rotation: new THREE.Euler(0, Math.PI, 0) }));
    for (let k = -2; k <= 2; k++) g.add(put(mk(new THREE.BoxGeometry(0.08, 2.2, 0.1), trim), { position: V((k * (w - 0.6)) / 4, 2.0, -d / 2) }));
    g.add(put(mk(new THREE.BoxGeometry(w + 0.4, 0.4, d + 0.4), M(roofC, { rough: 0.5 })), { position: V(0, h + 0.2, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(w - 0.4, 0.2, d - 0.4), M('#e9e2d4')), { position: V(0, 0.1, 0) }));
    const aw = tex(256, 64, (c, ww, hh) => { for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#fff' : roofC; c.fillRect((i * ww) / 10, 0, ww / 10 + 1, hh); } });
    const awn = mk(new THREE.BoxGeometry(w, 0.06, 1.6), M('#fff', { map: aw, rough: 0.6 })); awn.position.set(0, 3.35, -d / 2 - 0.7); awn.rotation.x = -0.3; g.add(awn);
    const sg = fontTex(1024, 192, (c, ww, hh) => { c.fillStyle = roofC; c.fillRect(0, 0, ww, hh); c.fillStyle = '#fff'; c.font = '700 130px Outfit, Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, ww / 2, hh / 2 + 6); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, w * 0.8 * 0.1875), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5, emissive: '#fff', emissiveMap: sg, emissiveIntensity: 0.1 })); sgn.position.set(0, h + 0.9, -d / 2 + 0.2); sgn.rotation.y = Math.PI; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(w * 0.82, w * 0.82 * 0.1875 + 0.15, 0.12), trim), { position: V(0, h + 0.9, -d / 2 + 0.28) }));
    // 계산대(창 안쪽)
    g.add(put(mk(new THREE.BoxGeometry(w - 1.2, 1.0, 0.6), trim), { position: V(0, 0.7, -d / 2 + 0.7) }));
    rects.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    return g;
  };
  const diner = shop(184, 15, 9, 7, 4.4, 'EP DINER', '#f4f2ec', '#cc0000');
  // 식당 안: 빨간 부스·주방 후드·메뉴판
  diner.add(put(mk(new THREE.BoxGeometry(7, 1.6, 0.1), M('#222')), { position: V(0, 2.6, 3.2) }));
  const menu = fontTex(512, 256, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe599'; c.font = '700 44px Outfit, sans-serif'; c.textAlign = 'left'; ['CORN DOG  3', 'BURGER  6', 'FRIES  3', 'SODA  2'].forEach((t, i) => c.fillText(t, 30, 50 + i * 55)); });
  diner.add(put(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshStandardMaterial({ map: menu, emissive: '#fff', emissiveMap: menu, emissiveIntensity: 0.3 })), { position: V(-1.6, 2.6, 3.14), rotation: new THREE.Euler(0, Math.PI, 0) }));
  const cd = new THREE.Group(); cd.position.set(2.6, 4.4 + 1.6, 0); diner.add(cd); // 지붕 위 큰 핫도그
  cd.add(put(mk(new THREE.CapsuleGeometry(0.42, 2.2, 6, 14), M('#d9993f', { rough: 0.7 })), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), M('#e8d6b0')), { position: V(1.5, 0, 0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.TorusGeometry(0.4, 0.05, 6, 20, Math.PI * 1.6), M('#cc0000')), { position: V(-0.4, 0.3, 0.1), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  // 테라스: 파라솔 테이블 3 × 의자 4
  const tblM = M('#ffffff', { rough: 0.5 }), chairM = M('#cc0000', { rough: 0.5 });
  [[178.5, 7.6], [184, 7.6], [189.5, 7.6]].forEach(([tx, tz], ti) => {
    add(put(mk(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 18), tblM), { position: V(tx, 0.74, tz) }));
    add(put(mk(new THREE.CylinderGeometry(0.05, 0.08, 0.74, 8), m.steel), { position: V(tx, 0.37, tz) }));
    add(put(mk(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), m.steel), { position: V(tx, 1.2, tz) }));
    const pt = tex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0000'; c.fillRect((i * w) / 8, 0, w / 8 + 1, h); } });
    add(put(mk(new THREE.ConeGeometry(1.5, 0.6, 8, 1, true), M('#fff', { map: pt, side: THREE.DoubleSide, rough: 0.6 })), { position: V(tx, 2.3, tz) }));
    colliders.push({ x: tx, z: tz, r: 0.5 });
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, sx = tx + Math.sin(a) * 0.95, sz = tz + Math.cos(a) * 0.95, ry = a + Math.PI;
      const ch = new THREE.Group(); ch.position.set(sx, 0, sz); ch.rotation.y = ry; add(ch);
      ch.add(put(mk(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 14), chairM), { position: V(0, 0.46, 0) }));
      ch.add(put(mk(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6), m.steel), { position: V(0, 0.23, 0) }));
      ch.add(put(mk(new THREE.BoxGeometry(0.42, 0.35, 0.04), chairM), { position: V(0, 0.68, -0.2) }));
      seats.push({ id: `am:t:${ti}:${k}`, x: sx, z: sz, ry, out: 0.7 });
    }
  });
  const goods = shop(199, 15, 8, 7, 4.2, 'GOODS', '#ffe599', '#0b5394');
  // 굿즈: 진열창 안 고양이 인형·머리띠·풍선 다발
  const plushC = ['#e69138', '#ffffff', '#3b3b3b', '#f1c232'];
  for (let k = 0; k < 6; k++) { const p = new THREE.Group(); p.position.set(-2.6 + k * 1.05, 1.45, -2.6); goods.add(p); const c = M(plushC[k % 4], { rough: 0.9 }); p.add(put(mk(new THREE.SphereGeometry(0.3, 12, 10), c), { scale: V(1, 0.9, 0.9) })); p.add(put(mk(new THREE.SphereGeometry(0.24, 12, 10), c), { position: V(0, 0.38, 0) })); for (const s of [-0.13, 0.13]) { p.add(put(mk(new THREE.ConeGeometry(0.08, 0.14, 4), c), { position: V(s, 0.6, 0) })); p.add(put(mk(new THREE.SphereGeometry(0.03, 6, 5), M('#111')), { position: V(s * 0.6, 0.42, -0.21) })); } }
  const balloonCols = ['#cc0000', '#e69138', '#f1c232', '#6aa84f', '#1474c8', '#674ea7', '#ff6fa3'].map((c) => M(c, { rough: 0.2, metal: 0.05 }));
  const bun = new THREE.Group(); bun.position.set(204.6, 0, 11.2); add(bun);
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 0.25 + (k % 4) * 0.18, y = 3.3 + (k % 5) * 0.32; const b = mk(new THREE.SphereGeometry(0.34, 14, 12), balloonCols[k % 7]); b.scale.set(1, 1.18, 1); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); bun.add(b); rod(bun, V(0, 1.1, 0), V(b.position.x, y - 0.4, b.position.z), 0.006, m.white, 3); }
  bun.add(put(mk(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), m.steel), { position: V(0, 0.55, 0) }));
  colliders.push({ x: 204.6, z: 11.2, r: 0.3 });

  // ── 귀신의 집(앞면만, 안은 다음에): 북서, 회전목마 쪽(남동)을 봄 ──
  {
    const HX = 182, HZ = -36;
    const g = new THREE.Group(); g.position.set(HX, 0, HZ); g.rotation.y = 0.63; add(g); // 로컬 +z 가 (sin .63, cos .63) = 남동(회전목마 쪽)
    const FW = 13, FH = 8.4, D = 9;
    const wall = M('#2a2a2c', { rough: 0.85 });
    g.add(put(mk(new THREE.BoxGeometry(FW - 0.4, FH - 1, D), wall), { position: V(0, (FH - 1) / 2, -D / 2) }));
    // 앞면: 검정 → #434343 그라데이션 + 흰 SCARYSCARY HOUSE + 어두운 아치 통로
    const face = fontTex(1024, 680, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000000'); gr.addColorStop(1, '#434343'); x.fillStyle = gr;
      x.beginPath(); x.moveTo(0, h); x.lineTo(0, 90); for (let i = 0; i <= 12; i++) x.lineTo((i / 12) * w, 70 + (i % 2 ? 40 : 0) + Math.sin(i * 1.7) * 14); x.lineTo(w, h); x.closePath(); x.fill();
      for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; x.fillRect(Math.random() * w, 90 + Math.random() * (h - 90), 30 + Math.random() * 90, 2); }
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 132px Outfit, Montserrat, sans-serif';
      x.fillText('SCARYSCARY', w / 2, 200); x.fillText('HOUSE', w / 2, 330);
      // 흘러내림
      for (let i = 0; i < 16; i++) { const px = 150 + i * 46 + (i % 3) * 7; x.fillRect(px, 258 + (i % 2) * 6, 6, 18 + (i * 13) % 26); x.beginPath(); x.arc(px + 3, 278 + (i % 2) * 6 + (i * 13) % 26, 5, 0, TAU); x.fill(); }
      // 아치 통로(그림으로 테두리, 실제 구멍은 메시)
      x.fillStyle = '#000'; x.beginPath(); x.moveTo(w / 2 - 120, h); x.lineTo(w / 2 - 120, h - 190); x.arc(w / 2, h - 190, 120, Math.PI, 0); x.lineTo(w / 2 + 120, h); x.closePath(); x.fill();
      x.strokeStyle = '#6aa84f'; x.lineWidth = 10; x.stroke();
    }, '800 100px Outfit');
    const facade = new THREE.Mesh(new THREE.PlaneGeometry(FW, FW * 680 / 1024), new THREE.MeshStandardMaterial({ map: face, transparent: true, alphaTest: 0.5, roughness: 0.8 })); facade.position.set(0, (FW * 680 / 1024) / 2, 0.02); facade.castShadow = true; g.add(facade);
    g.add(put(mk(new THREE.BoxGeometry(FW, FW * 680 / 1024 - 1, 0.3), M('#1a1a1a')), { position: V(0, (FW * 680 / 1024 - 1) / 2, -0.17) }));
    // 통로 안쪽 어둠
    const dark = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.2, 3), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide })); dark.position.set(0, 1.6, -1.45); g.add(dark);
    // 유령(왼쪽 위): 둥근 머리 + 물결 밑단 + 검은 눈·입
    const ghost = new THREE.Group(); ghost.position.set(-4.6, FW * 680 / 1024 + 0.8, -0.3); g.add(ghost);
    const gM = M('#fbfbfb', { rough: 0.6 });
    const gp = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = 1.1 - t * 2.4, r = t < 0.45 ? Math.sin((t / 0.45) * Math.PI / 2) * 1.0 : 1.0 + (t - 0.45) * 0.25; gp.push(new THREE.Vector2(Math.max(0.01, r), y)); }
    const gb = new THREE.LatheGeometry(gp, 24), gpos = gb.attributes.position; for (let i = 0; i < gpos.count; i++) { const y = gpos.getY(i); if (y < -1.1) { const a = Math.atan2(gpos.getZ(i), gpos.getX(i)); gpos.setY(i, y + Math.sin(a * 6) * 0.18); } } gb.computeVertexNormals();
    ghost.add(mk(gb, gM));
    for (const s of [-0.32, 0.32]) ghost.add(put(mk(new THREE.SphereGeometry(0.17, 10, 8), M('#111')), { position: V(s, 0.55, 0.88), scale: V(0.8, 1.2, 0.5) }));
    ghost.add(put(mk(new THREE.SphereGeometry(0.16, 10, 8), M('#111')), { position: V(0, 0.05, 0.95), scale: V(1, 1.3, 0.5) }));
    for (const s of [-1, 1]) ghost.add(put(mk(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), gM), { position: V(s * 1.05, -0.1, 0.1), rotation: new THREE.Euler(0, 0, s * 1.1) }));
    ghost.name = 'live-ghost'; // 둥실
    // 좀비 머리(오른쪽 위) + 분홍 뇌
    const zom = new THREE.Group(); zom.position.set(4.4, FW * 680 / 1024 + 0.6, -0.3); g.add(zom);
    const zM = M('#7fb069', { rough: 0.7 }), brainM = M('#ff9ec4', { rough: 0.5 });
    zom.add(put(mk(new THREE.SphereGeometry(1.15, 20, 16), zM), { scale: V(1, 1.05, 0.95) }));
    for (let k = 0; k < 12; k++) { const a = k * 0.9, b = mk(new THREE.SphereGeometry(0.34, 10, 8), brainM); b.position.set(Math.cos(a) * 0.5 * (k % 3 ? 1 : 0.5), 0.95 + (k % 2) * 0.12, Math.sin(a) * 0.45 - 0.05); b.scale.set(1.3, 0.7, 0.8); zom.add(b); }
    for (const s of [-0.42, 0.42]) { zom.add(put(mk(new THREE.SphereGeometry(0.26, 12, 10), M('#fffbe6')), { position: V(s, 0.15, 0.95) })); zom.add(put(mk(new THREE.SphereGeometry(0.1, 8, 6), M('#b00')), { position: V(s * 1.05, 0.12, 1.18) })); }
    zom.add(put(mk(new THREE.BoxGeometry(0.9, 0.22, 0.2), M('#2a1010')), { position: V(0, -0.45, 1.0), rotation: new THREE.Euler(0, 0, 0.12) }));
    for (let k = 0; k < 4; k++) zom.add(put(mk(new THREE.BoxGeometry(0.12, 0.16, 0.08), M('#fffbe6')), { position: V(-0.3 + k * 0.2, -0.36, 1.08) }));
    zom.add(put(mk(new THREE.BoxGeometry(0.06, 0.6, 0.06), M('#3a2a20')), { position: V(-0.7, 0.5, 0.85), rotation: new THREE.Euler(0, 0, 0.5) })); // 꿰맨 자국
    // 해골 손: 양 옆 가장자리를 손바닥으로 붙잡고 손가락이 앞면으로 감김
    const bone = M('#ece6d4', { rough: 0.6 });
    for (const s of [-1, 1]) {
      const hg = new THREE.Group(); hg.position.set(s * (FW / 2 + 0.15), 4.2, -0.6); hg.rotation.y = s > 0 ? 0 : Math.PI; g.add(hg); hg.scale.setScalar(1.7);
      // 손바닥 뼈(옆면에 붙음) + 팔뚝 두 뼈(뒤로)
      for (let k = 0; k < 4; k++) rod(hg, V(0.12, -0.35 + k * 0.08, -0.1), V(0.12, -0.15 + k * 0.23, 0.25), 0.035, bone, 6);
      rod(hg, V(0.16, -0.45, -0.1), V(0.3, -1.6, -1.2), 0.07, bone, 8); rod(hg, V(0.08, -0.4, -0.05), V(0.18, -1.55, -1.25), 0.055, bone, 8);
      hg.add(put(mk(new THREE.SphereGeometry(0.1, 8, 6), bone), { position: V(0.12, -0.42, -0.08) }));
      for (let k = 0; k < 4; k++) { // 손가락: 앞면 가장자리를 넘어 앞쪽으로 구부러짐
        const y = -0.15 + k * 0.23, a = V(0.12, y, 0.25), b = V(0.05, y + 0.03, 0.55), c = V(-0.22, y, 0.62), d = V(-0.42, y - 0.06, 0.55);
        rod(hg, a, b, 0.035, bone, 6); rod(hg, b, c, 0.03, bone, 6); rod(hg, c, d, 0.026, bone, 6);
        for (const p of [a, b, c]) hg.add(put(mk(new THREE.SphereGeometry(0.045, 6, 5), bone), { position: p }));
      }
      rod(hg, V(0.15, -0.4, 0.05), V(0.3, -0.5, 0.45), 0.035, bone, 6); rod(hg, V(0.3, -0.5, 0.45), V(0.05, -0.55, 0.6), 0.03, bone, 6); // 엄지
    }
    // 앞 초록 등(밤)
    const gl = bulbs([V(-2.2, 3.6, 0.3), V(2.2, 3.6, 0.3)].map((p) => p.applyAxisAngle(V(0, 1, 0), 0.63).add(V(HX, 0, HZ))), 2.2, '#8dff7a'); scene.add(gl); glowList.push(gl);
    // 걷기: 건물 덩어리(돌린 사각형을 원 세 개로) + 통로 1.5m 에서 막힘
    for (const lx of [-4.2, 0, 4.2]) { const p = V(lx, 0, -D / 2).applyAxisAngle(V(0, 1, 0), 0.63); colliders.push({ x: HX + p.x, z: HZ + p.z, r: 4.6 }); }
    amuse.ghost = ghost;
  }
  // ── 범퍼카 자리(준비 중): 낮은 펜스 + 안내판 ──
  {
    const g = new THREE.Group(); g.position.set(254, 0, -38); add(g);
    const fM = M('#f1c232', { rough: 0.5 }), dM = M('#1b1c1f');
    for (const [x0, z0, x1, z1] of [[-10, -8, 10, -8], [10, -8, 10, 8], [10, 8, -10, 8], [-10, 8, -10, 1.5], [-10, -1.5, -10, -8]]) { rod(g, V(x0, 0.5, z0), V(x1, 0.5, z1), 0.12, fM, 8); rod(g, V(x0, 0.9, z0), V(x1, 0.9, z1), 0.06, dM, 6); }
    const sg = fontTex(1024, 384, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { c.fillStyle = i % 2 ? '#f1c232' : '#1b1c1f'; c.beginPath(); c.moveTo(i * 60, 0); c.lineTo(i * 60 + 30, 0); c.lineTo(i * 60 - 10, 40); c.lineTo(i * 60 - 40, 40); c.fill(); c.beginPath(); c.moveTo(i * 60, h - 40); c.lineTo(i * 60 + 30, h - 40); c.lineTo(i * 60 - 10, h); c.lineTo(i * 60 - 40, h); c.fill(); } c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 110px Outfit, sans-serif'; c.fillText('BUMPER CARS', w / 2, h / 2 - 40); c.fillStyle = '#f1c232'; c.font = '700 70px Outfit, sans-serif'; c.fillText('COMING SOON', w / 2, h / 2 + 70); });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.875), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.6 })); board.position.set(-10.3, 2.2, 0); board.rotation.y = -Math.PI / 2; g.add(board);
    for (const s of [-2.2, 2.2]) g.add(put(mk(new THREE.BoxGeometry(0.1, 3.2, 0.1), dM), { position: V(-10.25, 1.6, s) }));
    rects.push({ x0: 244, x1: 264, z0: -46, z1: -30 });
  }

  // ── 라벨(미니맵) ──
  labels.push({ n: '놀이공원', x: 172, z: 0 }, { n: '회전목마', x: 214, z: 0 }, { n: '바이킹', x: 214, z: -40 }, { n: '대관람차', x: 258, z: 0 }, { n: '자이로드롭', x: 250, z: 36 }, { n: '후룹라이드', x: 204, z: 42 }, { n: '롤러코스터', x: 171, z: -26 }, { n: '귀신의 집', x: 182, z: -36 });

  // ── 탑승 ──
  const tmpP = V(0, 0, 0), tmpQ = new THREE.Quaternion(), upV = V(0, 1, 0), fwdV = V(0, 0, 1);
  let posedAt = -1;
  const poseAll = (now) => { if (Math.abs(now - posedAt) < 2) return; posedAt = now; for (const r of Object.values(rides)) r.pose(now); };
  const parse = (sit) => { if (typeof sit !== 'string' || !sit.startsWith('am:')) return null; const [, rid, i] = sit.split(':'); const r = rides[rid]; const n = +i; return r && Number.isInteger(n) && n >= 0 && n < r.seats.length ? { r, i: n, rid } : null; };
  const out = { colliders, rects, seats, labels, rides };
  out.isRide = (sit) => !!parse(sit);
  out.mountOf = (sit, now, pos, quat, eye) => {
    const p = parse(sit); if (!p) return false; poseAll(now);
    const a = p.r.seats[p.i]; a.getWorldPosition(pos); a.getWorldQuaternion(quat);
    tmpP.copy(upV).applyQuaternion(quat);
    if (eye) { eye.copy(pos).addScaledVector(tmpP, 1.3); eye.addScaledVector(fwdV.set(0, 0, 1).applyQuaternion(quat), 0.12); }
    pos.addScaledVector(tmpP, -0.46);
    return true;
  };
  out.arms = (sit, now) => { const p = parse(sit); return p ? p.r.arms(p.i, now) : null; };
  out.canLeave = (sit, now, at) => { const p = parse(sit); return !p || p.r.canLeave(p.i, now, at); };
  out.done = (sit, now, at) => { const p = parse(sit); return !!p && p.r.done(p.i, now, at); };
  out.exit = (sit) => { const p = parse(sit); return p ? p.r.exit(p.i) : null; };
  out.nameOf = (sit) => parse(sit)?.r.name || '';
  // 탑승 원 안이면 { rid, name }
  out.station = (x, z) => { for (const [rid, s] of Object.entries(STATIONS)) if (Math.hypot(x - s.x, z - s.z) < 1.5) return { rid, name: rides[rid].name }; return null; };
  // taken: Set(자리 id). 탈 자리 id 또는 { msg }
  out.board = (x, z, now, taken) => {
    const s = out.station(x, z); if (!s) return null; const r = rides[s.rid]; poseAll(now);
    const res = r.board(now, (i) => taken.has(`am:${s.rid}:${i}`), x, z);
    if (typeof res === 'number') return { id: `am:${s.rid}:${res}`, name: r.name };
    return res || { msg: '지금은 탈 수 없어요' };
  };
  // 가게: 카운터 앞 2.2m 안
  out.shopAt = (x, z) => SHOPS.find((s) => Math.hypot(x - s.x, z - s.z) < 2.4) || null;
  // 걷기: 통로·공원 땅. 이 일이면 true
  out.inWalk = (x, z) => (x > CITY_WALK.x1 - 0.01 && x < AM.x0 + 1 && Math.abs(z) < PASS + 0.2) || (x >= AM.x0 && x <= AM.x1 && z >= AM.z0 && z <= AM.z1 && !inRR(x, z, 0));
  out.clampWalk = (P) => {
    if (P.x <= CITY_WALK.x1) return false;
    if (P.x < AM.x0 + 1.2) { // 통로: 가장 가까운 경계로(한 프레임 움직임은 작다)
      const az = Math.abs(P.z); if (az <= PASS) return true;
      const dW = P.x - CITY_WALK.x1, dS = az - PASS, dE = AM.x0 + 1.2 - P.x;
      if (dW <= dS && dW <= dE) P.x = CITY_WALK.x1; else if (dE <= dS) P.x = AM.x0 + 1.2; else P.z = Math.sign(P.z) * PASS;
      return true;
    }
    const q = inRR(P.x, P.z, 1.2); if (q) { P.x = q.x; P.z = q.z; }
    return true;
  };
  out.camBox = () => null;
  // 매 프레임: 기구 모양·빛·소리. 멀면(카메라가 서쪽 공원 깊숙이) 움직이는 부품 갱신을 건너뛴다
  let fxSnd = null, farT = 0;
  out.setFx = (o) => { fxRef.water = o.water; fxSnd = o.sound; };
  out.showNear = () => {};
  out.tick = (t, dt, P, cam, riderSit) => {
    const now = Date.now(), far = cam.x < 60;
    farT += dt; if (far && farT < 0.25) return; farT = 0;
    poseAll(now);
    const rr = parse(riderSit);
    for (const [rid, r] of Object.entries(rides)) r.update?.(now, dt, cam, far ? null : fxSnd, rr?.rid === rid);
    const k = 0.25 + 0.75 * NOW.lamp; for (const g of glowList) g.material.opacity = k;
    if (amuse.globe) amuse.globe.emissiveIntensity = 0.2 + NOW.lamp * 2.2;
    if (amuse.ghost) { const gh = amuse.ghost; gh.userData.y0 ??= gh.position.y; gh.position.y = gh.userData.y0 + Math.sin(now / 900) * 0.25; }
  };
  out.hint = (P, holding) => {
    const s = out.station(P.x, P.z); if (s && !P.sit) return 'Shift  Ride ' + ({ co: 'Roller coaster', ca: 'Carousel', vk: 'Viking', fw: 'Ferris wheel', dt: 'Gyro drop', lf: 'Log flume' }[s.rid]);
    const sh = !P.sit && !holding && out.shopAt(P.x, P.z); if (sh) return 'Click  Buy ' + sh.name;
    return null;
  };
  return out;
}
const fxRef = {}; // 후룹라이드 물보라(main 이 water 를 넘겨줌)
const amuse = {}; // 모듈 안 공유(유령·전등 재질)
