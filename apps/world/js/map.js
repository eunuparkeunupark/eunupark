// 공원 맵 (사진 1 배치): 남쪽 광장(분수 + 벤치 4) — 통로 — 북쪽 광장(둥근 책상 3),
// 남쪽 광장 동쪽에서 휘어진 길 4갈래 → 코트 4개(장식만, 아직 플레이 연결 없음).
// 단위는 m, y 가 위. 화면에서 북쪽 = -z, 동쪽 = +x.
import * as THREE from 'three';
import { C, flat, mk, makeBlob, groundMesh, textTexture, roundedBox, at, rng } from './gfx.js';

export const SOUTH = { x: 0, z: 0, r: 12 };
export const NORTH = { x: 0, z: -30, r: 11 };
export const BOUND = 92; // 이 반지름 밖으로는 못 나간다
export const SEATS_PER_BENCH = 3;

const COURTS = [
  { id: 'futsal', name: 'Futsal', sub: 'Coming soon', x: 48, z: -26, w: 15, d: 9.5 },
  { id: 'basketball', name: 'Basketball', x: 48, z: -10.5, w: 15, d: 9.5 },
  { id: 'badminton', name: 'Badminton', x: 48, z: 6, w: 13, d: 7 },
  { id: 'boxing', name: 'Boxing', x: 48, z: 22, w: 9, d: 9 },
];
const PATHS = [
  [[11, -1.5], [20, -4.5], [27, -12], [31, -22], [40.5, -26]],
  [[11.5, -0.6], [22, -3.5], [32, -9.5], [40.5, -10.5]],
  [[11.5, 0.6], [23, 2], [32, 5], [41.5, 6]],
  [[11, 1.5], [20, 4.5], [27, 12], [31, 19], [43.5, 22]],
];

export function buildMap(scene) {
  const colliders = []; // {x, z, r}
  const updaters = [];
  const add = (o) => (scene.add(o), o);
  const R = rng(7);

  // ── 바닥: 잔디 → 얼룩 → 길 → 광장 → 코트 순서로 겹친다 ──
  add(groundMesh(new THREE.CircleGeometry(420, 64), C.grass, -10, 0));
  {
    const geo = new THREE.CircleGeometry(1, 14);
    for (let i = 0; i < 220; i++) {
      const m = groundMesh(geo, C.patch, -9.5, 0.004);
      m.position.x = (R() - 0.5) * 220; m.position.z = (R() - 0.5) * 220;
      const k = 0.6 + R() * 1.8; m.scale.set(k * 1.7, k * 0.7, 1); m.rotation.z = R() * Math.PI;
      add(m);
    }
  }
  // 길: 곡선을 따라 띠를 만든다(local 좌표 (x, -z) 로 두고 바닥에 눕힌다)
  const pathPts = [];
  for (const pts of PATHS) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, -z, 0)));
    const N = 60, w = 1.35, pos = [], idx = [];
    const P = curve.getSpacedPoints(N);
    for (let i = 0; i <= N; i++) {
      const p = P[i], q = P[Math.min(N, i + 1)], o = P[Math.max(0, i - 1)];
      const t = new THREE.Vector3().subVectors(q, o).normalize();
      const n = new THREE.Vector3(-t.y, t.x, 0).multiplyScalar(w);
      pos.push(p.x + n.x, p.y + n.y, 0, p.x - n.x, p.y - n.y, 0);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      pathPts.push([p.x, -p.y]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    add(groundMesh(g, C.path, -9));
    for (const e of [P[0], P[N]]) { const cap = groundMesh(new THREE.CircleGeometry(w, 20), C.path, -9); cap.position.set(e.x, 0.01, -e.y); add(cap); }
  }
  // 광장 + 통로
  for (const p of [SOUTH, NORTH]) { const m = groundMesh(new THREE.CircleGeometry(p.r, 72), C.plaza, -8); m.position.set(p.x, 0.01, p.z); add(m); }
  { const m = groundMesh(new THREE.PlaneGeometry(6, 9.5), C.plaza, -8); m.position.set(0, 0.01, -15.2); add(m); }
  // 광장 테두리(살짝 어두운 띠)
  for (const p of [SOUTH, NORTH]) { const m = groundMesh(new THREE.RingGeometry(p.r, p.r + 0.35, 72), 0xe6ddcc, -8.5); m.position.set(p.x, 0.012, p.z); add(m); }

  // ── 코트(장식): 빨간 바닥 + 흰 선 + 이름, 입구에 표지판 ──
  for (const c of COURTS) {
    const tex = courtTexture(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.d), flat(0xffffff, { map: tex, depthWrite: false, depthTest: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.02, c.z); m.renderOrder = -7; add(m);
    const edge = groundMesh(new THREE.PlaneGeometry(c.w + 1.2, c.d + 1.2), 0xa30000, -7.5, 0.015); edge.position.set(c.x, 0.015, c.z); add(edge);
    courtProps(c);
    sign(c);
  }

  function courtProps(c) {
    if (c.id === 'basketball') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(c.x + s * (c.w / 2 - 0.6), 0, c.z); g.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(at(mk(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 10), 0x777777), 0, 1.6, -0.5));
        g.add(at(mk(new THREE.BoxGeometry(1.8, 1.05, 0.08), 0xffffff), 0, 3.1, -0.3));
        const rim = mk(new THREE.TorusGeometry(0.23, 0.03, 6, 20), 0xe69138); rim.rotation.x = Math.PI / 2; g.add(at(rim, 0, 2.85, 0.02));
        add(g); colliders.push({ x: g.position.x, z: c.z, r: 0.4 });
      }
    } else if (c.id === 'badminton') {
      for (const s of [-1, 1]) { add(at(mk(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 8), 0x555555), c.x, 0.78, c.z + s * (c.d / 2 + 0.2))); colliders.push({ x: c.x, z: c.z + s * (c.d / 2 + 0.2), r: 0.25 }); }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(c.d + 0.4, 0.7), flat(0xffffff, { transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      net.rotation.y = Math.PI / 2; add(at(net, c.x, 1.2, c.z));
      add(at(mk(new THREE.BoxGeometry(0.04, 0.06, c.d + 0.4), 0xffffff, false), c.x, 1.55, c.z));
    } else if (c.id === 'boxing') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = c.x + sx * (c.w / 2 - 0.2), z = c.z + sz * (c.d / 2 - 0.2);
        add(at(mk(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 10), sx * sz > 0 ? 0xcc0000 : 0x3d85c6), x, 0.75, z)); colliders.push({ x, z, r: 0.3 });
      }
      for (const h of [0.6, 0.95, 1.3]) for (let k = 0; k < 4; k++) {
        const along = k % 2 === 0, len = along ? c.w - 0.4 : c.d - 0.4;
        const rope = mk(new THREE.CylinderGeometry(0.025, 0.025, len, 6), 0xffffff, false);
        rope.rotation.z = Math.PI / 2; if (!along) rope.rotation.y = Math.PI / 2;
        const off = k < 2 ? -1 : 1;
        add(at(rope, along ? c.x : c.x + off * (c.w / 2 - 0.2), h, along ? c.z + off * (c.d / 2 - 0.2) : c.z));
      }
    } else if (c.id === 'futsal') {
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(c.x + s * (c.w / 2 - 0.1), 0, c.z);
        for (const z of [-1.5, 1.5]) g.add(at(mk(new THREE.BoxGeometry(0.1, 2, 0.1), 0xffffff), 0, 1, z));
        g.add(at(mk(new THREE.BoxGeometry(0.1, 0.1, 3.1), 0xffffff), 0, 2, 0));
        add(g);
      }
    }
  }
  function sign(c) {
    const g = new THREE.Group(); g.position.set(c.x - c.w / 2 - 1.6, 0, c.z + c.d / 2 - 0.8); g.rotation.y = -Math.PI / 2;
    g.add(at(mk(new THREE.BoxGeometry(0.14, 1.6, 0.14), C.wood), 0, 0.8, 0));
    const lines = c.sub ? [{ t: c.name, size: 70 }, { t: c.sub, size: 40, font: 600 }] : [{ t: c.name, size: 80 }];
    const tex = textTexture(lines, { bg: '#cc0000' });
    const board = mk(new THREE.BoxGeometry(2.4, 1.2, 0.08), 0xcc0000); g.add(at(board, 0, 2.1, 0));
    for (const s of [1, -1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.1), flat(0xffffff, { map: tex }));
      face.position.set(0, 2.1, s * 0.045); if (s < 0) face.rotation.y = Math.PI; g.add(face);
    }
    add(g); colliders.push({ x: g.position.x, z: g.position.z, r: 0.3 });
  }

  // ── 분수 ──
  const fountain = new THREE.Group(); fountain.position.set(SOUTH.x, 0, SOUTH.z); add(fountain);
  fountain.add(at(mk(new THREE.CylinderGeometry(2.55, 2.7, 0.55, 48), C.stone), 0, 0.27, 0));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.25, 48), flat(C.water)); pool.rotation.x = -Math.PI / 2; fountain.add(at(pool, 0, 0.56, 0));
  fountain.add(at(mk(new THREE.CylinderGeometry(0.28, 0.4, 1.3, 20), C.stone), 0, 1.1, 0));
  fountain.add(at(mk(new THREE.CylinderGeometry(0.95, 0.6, 0.22, 28), C.stone), 0, 1.78, 0));
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.82, 28), flat(C.waterDeep)); top.rotation.x = -Math.PI / 2; fountain.add(at(top, 0, 1.9, 0));
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), flat(0xffffff, { transparent: true, opacity: 0.5 }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.57; r.userData.ph = i / 3; fountain.add(r); ripples.push(r);
  }
  const drops = [];
  { const geo = new THREE.SphereGeometry(0.07, 8, 6), mat = flat(0xdcecf9);
    for (let i = 0; i < 28; i++) { const d = new THREE.Mesh(geo, mat); d.userData = { a: (i / 28) * Math.PI * 2, ph: R() }; fountain.add(d); drops.push(d); } }
  colliders.push({ x: SOUTH.x, z: SOUTH.z, r: 2.95 });
  updaters.push((t) => {
    for (const d of drops) {
      const u = (t * 0.55 + d.userData.ph) % 1, rr = 0.7 + u * 1.25;
      d.position.set(Math.cos(d.userData.a) * rr, 1.95 + u * 1.4 - u * u * 2.75, Math.sin(d.userData.a) * rr);
    }
    for (const r of ripples) { const u = (t * 0.35 + r.userData.ph) % 1, s = 0.6 + u * 1.5; r.scale.set(s, s, 1); r.material.opacity = 0.5 * (1 - u); }
  });

  // ── 벤치 4개 (남쪽 광장, 대각선) — 앉는 자리 3개씩, 분수를 바라본다 ──
  const benches = [];
  [45, 135, 225, 315].forEach((deg, bi) => {
    const a = (deg * Math.PI) / 180, rr = 8.2;
    const g = new THREE.Group(); g.position.set(SOUTH.x + Math.cos(a) * rr, 0, SOUTH.z + Math.sin(a) * rr);
    g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); // local +z 가 분수 쪽
    g.add(at(mk(roundedBox(3.5, 0.14, 0.75, 0.05), C.wood), 0, 0.5, 0));
    const back = mk(roundedBox(3.5, 0.5, 0.1, 0.04), C.wood); back.rotation.x = -0.12; g.add(at(back, 0, 0.92, -0.36));
    for (const x of [-1.5, 1.5]) for (const z of [-0.28, 0.28]) g.add(at(mk(new THREE.BoxGeometry(0.1, 0.45, 0.1), C.woodDark), x, 0.22, z));
    add(g);
    const seats = [-1.15, 0, 1.15].map((lx, si) => {
      const v = new THREE.Vector3(lx, 0, 0.12).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
      return { id: `${bi}:${si}`, x: v.x, z: v.z, ry: g.rotation.y };
    });
    benches.push({ x: g.position.x, z: g.position.z, ry: g.rotation.y, seats });
    for (const lx of [-1.2, 0, 1.2]) { const v = new THREE.Vector3(lx, 0, -0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position); colliders.push({ x: v.x, z: v.z, r: 0.55, bench: true }); }
  });

  // ── 북쪽 광장: 둥근 책상 3개 ──
  for (const [x, z] of [[-4.6, -33.6], [4.6, -33.6], [0, -27.4]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(at(mk(new THREE.CylinderGeometry(1.2, 1.2, 0.12, 36), C.wood), 0, 0.78, 0));
    g.add(at(mk(new THREE.CylinderGeometry(0.12, 0.16, 0.74, 12), C.woodDark), 0, 0.37, 0));
    g.add(at(mk(new THREE.CylinderGeometry(0.5, 0.55, 0.06, 20), C.woodDark), 0, 0.03, 0));
    add(g); colliders.push({ x, z, r: 1.35 });
    const b = makeBlob(1.3, 1.3); b.position.set(x + 0.25, 0.03, z + 0.2); add(b);
  }

  // ── 바닥이 포장됐는지(풀·나무를 두지 않는 곳) ──
  function paved(x, z, m = 0) {
    for (const p of [SOUTH, NORTH]) if (Math.hypot(x - p.x, z - p.z) < p.r + 0.6 + m) return true;
    if (Math.abs(x) < 3.4 + m && z > -21 && z < -10) return true;
    for (const c of COURTS) if (Math.abs(x - c.x) < c.w / 2 + 1.4 + m && Math.abs(z - c.z) < c.d / 2 + 1.4 + m) return true;
    for (const [px, pz] of pathPts) if ((x - px) ** 2 + (z - pz) ** 2 < (2 + m) ** 2) return true;
    return false;
  }

  // ── 나무와 덤불 ──
  const trees = [];
  const tree = (x, z, k) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k);
    g.add(at(mk(new THREE.CylinderGeometry(0.22, 0.32, 2.2, 10), C.trunk), 0, 1.1, 0));
    const crown = new THREE.Group(); crown.position.y = 3;
    crown.add(at(mk(new THREE.SphereGeometry(1.5, 18, 14), C.crown), 0, 0, 0));
    crown.add(at(mk(new THREE.SphereGeometry(1.0, 16, 12), C.crown2), 0.9, 0.5, 0.3));
    crown.add(at(mk(new THREE.SphereGeometry(1.05, 16, 12), C.crown), -0.85, 0.35, -0.2));
    g.add(crown); add(g); trees.push(g);
    const b = makeBlob(1.7 * k, 1.5 * k); b.position.set(x + 0.4, 0.03, z + 0.3); add(b);
    colliders.push({ x, z, r: 0.45 * k });
  };
  let tries = 0;
  while (trees.length < 70 && tries++ < 2000) {
    const a = R() * Math.PI * 2, rr = 22 + R() * 66, x = Math.cos(a) * rr + 15, z = Math.sin(a) * rr - 8;
    if (Math.hypot(x, z) > BOUND - 2 || paved(x, z, 2.5) || trees.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < 5)) continue;
    tree(x, z, 0.85 + R() * 0.5);
  }
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, rr = 15 + R() * 50, x = Math.cos(a) * rr + 10, z = Math.sin(a) * rr - 6;
    if (paved(x, z, 1.2)) continue;
    const g = new THREE.Group(); g.position.set(x, 0, z);
    for (let k = 0; k < 3; k++) g.add(at(mk(new THREE.SphereGeometry(0.55 + R() * 0.3, 14, 10), k ? C.crown2 : C.bush), (k - 1) * 0.55, 0.35 + R() * 0.15, (R() - 0.5) * 0.4));
    add(g); colliders.push({ x, z, r: 1 });
  }

  // ── 바람에 흔들리는 잔디(InstancedMesh, 셰이더로 흔든다) ──
  const uTime = { value: 0 };
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0, 0, 0.07, 0, 0, 0, 0.55, 0], 3));
    const mat = flat(0xffffff, { side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        vec4 ip = instanceMatrix[3];
        float sway = sin(uTime * 1.9 + ip.x * 0.35 + ip.z * 0.22) + 0.5 * sin(uTime * 3.1 + ip.x * 0.9);
        transformed.x += sway * position.y * 0.32;
        transformed.z += cos(uTime * 1.4 + ip.z * 0.3) * position.y * 0.12;`);
    };
    const N = 9000, inst = new THREE.InstancedMesh(geo, mat, N);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const shades = [0x2f6a2e, 0x2a6129, 0x4a8a3f, 0x3f8238];
    let n = 0, guard = 0;
    while (n < N && guard++ < N * 8) {
      const x = (R() - 0.5) * 150 + 12, z = (R() - 0.5) * 150 - 6;
      if (Math.hypot(x, z) > BOUND || paved(x, z, 0.2)) continue;
      // 덤불처럼 뭉쳐 나게: 낮은 주파수 무늬가 높은 곳에만
      const clump = Math.sin(x * 0.21) * Math.cos(z * 0.17) + Math.sin((x + z) * 0.09);
      if (clump < 0.15 && R() > 0.12) continue;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * Math.PI);
      const k = 0.7 + R() * 0.9; s.set(k, k * (0.8 + R() * 0.7), k); p.set(x, 0, z);
      M.compose(p, q, s); inst.setMatrixAt(n, M); inst.setColorAt(n, col.setHex(shades[(R() * shades.length) | 0])); n++;
    }
    inst.count = n; inst.frustumCulled = false; add(inst);
  }

  // ── 구름 ──
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R(), rr = 170 + R() * 60;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * rr, 38 + R() * 25, Math.sin(a) * rr);
    for (let k = 0; k < 4; k++) g.add(at(new THREE.Mesh(new THREE.SphereGeometry(5 + R() * 4, 14, 10), flat(0xffffff)), (k - 1.5) * 6, R() * 2, R() * 3));
    g.scale.y = 0.55; add(g);
  }

  // ── 고양이(주황 둥근 몸 + ^ ^ 얼굴) ──
  const cat = makeCat(); add(cat.g); const catBlob = makeBlob(0.6, 0.8); add(catBlob);
  const CAT = { x: 18, z: 7, h: 0, tx: 18, tz: 7, wait: 2, phase: 0 };
  updaters.push((t, dt, people) => {
    const dx = CAT.tx - CAT.x, dz = CAT.tz - CAT.z, d = Math.hypot(dx, dz);
    let moving = false;
    if (CAT.wait > 0) CAT.wait -= dt;
    else if (d < 0.3) { CAT.wait = 1.5 + R() * 4; let x, z, k = 0; do { x = 12 + R() * 22; z = -6 + R() * 22; } while (paved(x, z, 0.3) && k++ < 20); CAT.tx = x; CAT.tz = z; }
    else {
      moving = true; const sp = 1.1 * dt; CAT.x += (dx / d) * sp; CAT.z += (dz / d) * sp;
      const want = Math.atan2(dx, dz); let dh = want - CAT.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); CAT.h += dh * Math.min(1, dt * 5);
    }
    CAT.phase += dt * (moving ? 9 : 2);
    let look = 0, best = 9;
    for (const p of people) { const dd = Math.hypot(p.x - CAT.x, p.z - CAT.z); if (dd < best) { best = dd; let a = Math.atan2(p.x - CAT.x, p.z - CAT.z) - CAT.h; a = Math.atan2(Math.sin(a), Math.cos(a)); look = Math.max(-1.1, Math.min(1.1, a)); } }
    cat.g.position.set(CAT.x, moving ? Math.abs(Math.sin(CAT.phase)) * 0.05 : 0, CAT.z); cat.g.rotation.y = CAT.h;
    cat.head.rotation.y += (look - cat.head.rotation.y) * Math.min(1, dt * 4);
    cat.tail.rotation.x = -0.9 + Math.sin(t * 2.2) * 0.25; cat.tail.rotation.z = Math.sin(t * 1.7) * 0.4;
    catBlob.position.set(CAT.x + 0.2, 0.03, CAT.z + 0.15);
  });

  // ── 나비 ──
  const flies = [];
  [0xffffff, 0xf2c232, 0xffffff, 0xe69138, 0xf2c232, 0xffffff, 0xfde3d8].forEach((col, i) => {
    const g = new THREE.Group(), wingGeo = new THREE.CircleGeometry(0.16, 12);
    const wings = [-1, 1].map((s) => { const w = new THREE.Group(); const m = new THREE.Mesh(wingGeo, flat(col, { side: THREE.DoubleSide })); m.scale.set(1, 0.75, 1); m.rotation.x = -Math.PI / 2; m.position.x = s * 0.15; w.add(m); g.add(w); return w; });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5).rotateX(Math.PI / 2), flat(0x222222)));
    const f = { g, wings, x: 14 + R() * 18, z: -8 + R() * 22, y: 1, tx: 0, tz: 0, ph: R() * 10, sp: 1.3 + R() * 0.8 };
    f.tx = f.x; f.tz = f.z; add(g); flies.push(f);
  });
  updaters.push((t, dt) => {
    for (const f of flies) {
      const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
      if (d < 0.5) { f.tx = f.x + (R() - 0.5) * 14; f.tz = f.z + (R() - 0.5) * 14; if (Math.hypot(f.tx - 18, f.tz - 4) > 26) { f.tx = 14 + R() * 18; f.tz = -8 + R() * 22; } }
      else { f.x += (dx / d) * f.sp * dt; f.z += (dz / d) * f.sp * dt; }
      f.y = 0.9 + Math.sin(t * 1.3 + f.ph) * 0.45 + Math.sin(t * 3.7 + f.ph) * 0.12;
      f.g.position.set(f.x, f.y, f.z); f.g.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(t * 16 + f.ph) * 0.9; f.wings[0].rotation.z = flap; f.wings[1].rotation.z = -flap;
    }
  });

  return {
    benches, colliders, courts: COURTS, trees,
    spawn: () => ({ x: -9 + (Math.random() - 0.5) * 2, z: 1.5 + (Math.random() - 0.5) * 3, ry: Math.PI / 2 }),
    update(t, dt, people) { uTime.value = t; for (const u of updaters) u(t, dt, people || []); },
  };
}

function courtTexture(c) {
  const W = 512, H = Math.round((512 * c.d) / c.w);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.fillStyle = '#cc0000'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 4;
  const m = 14; x.strokeRect(m, m, W - 2 * m, H - 2 * m);
  if (c.id !== 'boxing') { x.beginPath(); x.moveTo(W / 2, m); x.lineTo(W / 2, H - m); x.stroke(); }
  if (c.id === 'futsal' || c.id === 'basketball') { x.beginPath(); x.arc(W / 2, H / 2, H * 0.17, 0, Math.PI * 2); x.stroke(); }
  if (c.id === 'basketball') for (const s of [0, 1]) { x.beginPath(); x.arc(s ? W - m : m, H / 2, H * 0.36, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2); x.stroke(); }
  if (c.id === 'badminton') for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W / 2 + s * W * 0.12, m); x.lineTo(W / 2 + s * W * 0.12, H - m); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,.95)'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `800 ${Math.round(H * (c.sub ? 0.17 : 0.2))}px Inter, system-ui, sans-serif`;
  x.fillText(c.name, W / 2, H / 2 - (c.sub ? H * 0.08 : 0));
  if (c.sub) { x.font = `600 ${Math.round(H * 0.09)}px Inter, system-ui, sans-serif`; x.fillText(c.sub, W / 2, H / 2 + H * 0.13); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCat() {
  const g = new THREE.Group();
  const body = mk(new THREE.SphereGeometry(1, 20, 14), C.cat); body.scale.set(0.42, 0.34, 0.62); g.add(at(body, 0, 0.42, 0));
  const head = new THREE.Group(); head.position.set(0, 0.78, 0.5); g.add(head);
  const hm = mk(new THREE.SphereGeometry(0.36, 20, 14), C.cat); hm.scale.set(1.15, 0.92, 0.95); head.add(hm);
  for (const s of [-1, 1]) { const ear = mk(new THREE.ConeGeometry(0.12, 0.22, 4), C.catDark); ear.rotation.z = -s * 0.25; head.add(at(ear, s * 0.22, 0.35, -0.02)); }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), flat(0xffffff, { map: textTexture([{ t: '^ ^', size: 110, font: 700 }], { w: 256, h: 160, color: '#3a2412' }), transparent: true }));
  head.add(at(face, 0, 0.0, 0.345));
  for (const s of [-1, 1]) { const paw = mk(new THREE.SphereGeometry(0.11, 10, 8), C.cat); g.add(at(paw, s * 0.22, 0.09, 0.32)); g.add(at(paw.clone(), s * 0.22, 0.09, -0.32)); }
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.55); g.add(tail);
  tail.add(at(mk(new THREE.CylinderGeometry(0.06, 0.08, 0.7, 8), C.cat), 0, 0.35, 0));
  return { g, head, tail };
}
