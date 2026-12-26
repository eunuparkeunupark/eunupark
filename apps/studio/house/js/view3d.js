// House — 3D 보기. 도면(cm)을 미터 단위 three.js 장면으로 만든다: 평면 x → X, 평면 y → Z.
// Sky = 마우스로 끌면 360도 돌려 보기(OrbitControls), Eyes = 집 안 1인칭(S.walk: WASD + 마우스로 끌기, 벽·가구에 막힘, 키 S.height), 벽 토글(카메라 쪽 벽 숨기기).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { wallGeo, opensOf, openPos } from './plan.js';
import { buildItem, buildOpening, floorTexture, floorBump, FLOORS, M } from './catalog.js';
import { area, centroid, cross, inPoly, segDist, sub } from './util.js';

export function createView3D(host, { onPick, onHeight } = {}) {
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(2, devicePixelRatio)); R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.92;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(R.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#f5f5f5');
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xbfb7aa, 0.55); scene.add(hemi);
  const indoor = (k) => { hemi.intensity = 0.55 + 1.25 * k; scene.environmentIntensity = 0.38 + 0.5 * k; }; // Eyes: 해가 안 드는 방 안도 환하게
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: '#dcd8d1', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; scene.add(ground);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 600);
  const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.09; ctl.maxPolarAngle = Math.PI * 0.495; ctl.minDistance = 1; ctl.maxDistance = 120; ctl.screenSpacePanning = false;
  let root = new THREE.Group(); scene.add(root);
  let walls = []; // { g, a, b } — 벽 토글용
  let doors = [], ceil = null; // 여닫는 문, 천장(Eyes 에서만 보임)
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.28 });
  let centre = new THREE.Vector3(), radius = 6, framed = false, plan = null;
  const S = { wallsOn: true, walk: false, sel: null, height: 170 };

  /* ---------- 장면 만들기 ---------- */
  const geos = [];
  const keep = (geo) => { geos.push(geo); return geo; };
  function faceUp(geo, want) { // 삼각형 방향을 원하는 법선 쪽으로
    const p = geo.attributes.position, i = geo.index;
    const ia = i ? i.getX(0) : 0, ib = i ? i.getX(1) : 1, ic = i ? i.getX(2) : 2;
    const A = new THREE.Vector3().fromBufferAttribute(p, ia), B = new THREE.Vector3().fromBufferAttribute(p, ib), C = new THREE.Vector3().fromBufferAttribute(p, ic);
    const n = B.sub(A).cross(C.sub(A));
    if (n.dot(want) < 0 && i) { const a = i.array; for (let k = 0; k < a.length; k += 3) { const t = a[k + 1]; a[k + 1] = a[k + 2]; a[k + 2] = t; } i.needsUpdate = true; }
    geo.computeVertexNormals(); return geo;
  }
  // 평면 다각형(cm) → 수평 면(높이 y m)
  function flat(pts, y, up = true) {
    const sh = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0] / 100, q[1] / 100)));
    const g = new THREE.ShapeGeometry(sh); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getY(k); p.setXYZ(k, x, y, z); }
    return faceUp(g, new THREE.Vector3(0, up ? 1 : -1, 0));
  }
  function wallMesh(g, info, ops) {
    const w = info.w, A = w.a, d = info.d, n = info.n;
    const y0 = w.z > 0 ? w.z / 100 : -0.06, y1 = (w.z + w.h) / 100;
    const col = M(w.c || '#ffffff', { r: 0.92 }), top = M('#3c3d40', { r: 0.8 });
    const holes = ops.map((o) => { const c = o.at * info.L; return { u0: c - o.w / 2, u1: c + o.w / 2, v0: Math.max(y0 + 0.001, o.s / 100), v1: Math.min(y1 - 0.02, (o.s + o.h) / 100) }; }).filter((h) => h.v1 > h.v0 + 0.02);
    const P = (u, off, y) => new THREE.Vector3((A[0] + d[0] * u + n[0] * off) / 100, y, (A[1] + d[1] * u + n[1] * off) / 100);
    const side = (u0, u1, off, normal) => {
      const s = new THREE.Shape([new THREE.Vector2(u0, y0), new THREE.Vector2(u1, y0), new THREE.Vector2(u1, y1), new THREE.Vector2(u0, y1)]);
      for (const h of holes) { const a = Math.max(h.u0, u0 + 1), b = Math.min(h.u1, u1 - 1); if (b > a + 1) s.holes.push(new THREE.Path([new THREE.Vector2(a, h.v0), new THREE.Vector2(a, h.v1), new THREE.Vector2(b, h.v1), new THREE.Vector2(b, h.v0)])); }
      const geo = new THREE.ShapeGeometry(s); const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const q = P(p.getX(k), off, p.getY(k)); p.setXYZ(k, q.x, q.y, q.z); }
      const m = new THREE.Mesh(keep(faceUp(geo, normal)), col); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    const nl = new THREE.Vector3(n[0], 0, n[1]);
    side(info.left[0], info.left[1], info.hl, nl);
    side(info.right[0], info.right[1], -info.hr, nl.clone().negate());
    const t = new THREE.Mesh(keep(flat(info.poly, y1)), top); t.receiveShadow = true; g.add(t);
    if (w.z > 0) { const b = new THREE.Mesh(keep(flat(info.poly, y0, false)), col); g.add(b); }
    const quad = (a, b, ya, yb, nrm) => {
      const geo = new THREE.BufferGeometry(); const v = [a.x, ya, a.z, b.x, ya, b.z, b.x, yb, b.z, a.x, yb, a.z];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new THREE.Mesh(keep(faceUp(geo, nrm)), col); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    const V = (q) => new THREE.Vector3(q[0] / 100, 0, q[1] / 100);
    if (info.capA) quad(V(info.capA[0]), V(info.capA[1]), y0, y1, new THREE.Vector3(-d[0], 0, -d[1]));
    if (info.capB) quad(V(info.capB[0]), V(info.capB[1]), y0, y1, new THREE.Vector3(d[0], 0, d[1]));
    // 구멍 안쪽 면(문틀 자리)
    for (const h of holes) {
      const a = P(h.u0, info.hl, 0), b = P(h.u0, -info.hr, 0), c = P(h.u1, info.hl, 0), e = P(h.u1, -info.hr, 0);
      quad(a, b, h.v0, h.v1, new THREE.Vector3(d[0], 0, d[1]));
      quad(c, e, h.v0, h.v1, new THREE.Vector3(-d[0], 0, -d[1]));
      const top2 = new THREE.BufferGeometry(); top2.setAttribute('position', new THREE.Float32BufferAttribute([a.x, h.v1, a.z, b.x, h.v1, b.z, e.x, h.v1, e.z, c.x, h.v1, c.z], 3)); top2.setIndex([0, 1, 2, 0, 2, 3]);
      g.add(Object.assign(new THREE.Mesh(keep(faceUp(top2, new THREE.Vector3(0, -1, 0))), col), { receiveShadow: true }));
      if (h.v0 > y0 + 0.01) { const bt = new THREE.BufferGeometry(); bt.setAttribute('position', new THREE.Float32BufferAttribute([a.x, h.v0, a.z, b.x, h.v0, b.z, e.x, h.v0, e.z, c.x, h.v0, c.z], 3)); bt.setIndex([0, 1, 2, 0, 2, 3]); g.add(Object.assign(new THREE.Mesh(keep(faceUp(bt, new THREE.Vector3(0, 1, 0))), col), { receiveShadow: true })); }
    }
  }
  const floorMats = new Map();
  function floorMat(id) { if (!floorMats.has(id)) { const f = FLOORS[id] || FLOORS.oak; floorMats.set(id, new THREE.MeshStandardMaterial({ map: floorTexture(id), bumpMap: floorBump(id), bumpScale: 1.4, roughness: f.rough ?? 0.6 })); } return floorMats.get(id); }

  function build(p) {
    plan = p;
    scene.remove(root); for (const g of geos.splice(0)) g.dispose();
    root.traverse((o) => { if (o.geometry && !geos.includes(o.geometry)) o.geometry.dispose(); });
    root = new THREE.Group(); scene.add(root); walls = []; doors = [];
    // 바닥
    for (const r of p.rooms) {
      const geo = flat(r.pts, 0); const f = FLOORS[r.floor] || FLOORS.oak; const uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) * 100 / f.cm, -pos.getZ(k) * 100 / f.cm);
      const m = new THREE.Mesh(keep(geo), floorMat(r.floor)); m.receiveShadow = true; m.userData = { kind: 'room', id: r.id }; root.add(m);
    }
    // 천장: 방을 두른 벽 높이에 아래만 보이는 면. 그림자를 드리우지 않아 방 안 빛은 그대로다. 낮은 벽만 있으면(발코니) 없음
    ceil = new THREE.Group(); ceil.visible = S.walk; root.add(ceil);
    for (const r of p.rooms) {
      const h = Math.max(0, ...p.walls.filter((w) => { const m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; return r.pts.some((a, i) => segDist(m, a, r.pts[(i + 1) % r.pts.length]).d < 1); }).map((w) => w.z + w.h));
      if (h >= 180) ceil.add(new THREE.Mesh(keep(flat(r.pts, h / 100, false)), ceilMat));
    }
    // 벽 + 문·창
    const G = wallGeo(p);
    for (const [id, info] of G) {
      const g = new THREE.Group(); g.userData = { kind: 'wall', id };
      const ops = opensOf(p, id);
      wallMesh(g, info, ops);
      for (const o of ops) {
        const pos = openPos(p, o, G); if (!pos) continue;
        const m = buildOpening(o, info.w.t); m.position.set(pos.c[0] / 100, 0, pos.c[1] / 100); m.rotation.y = -Math.atan2(info.d[1], info.d[0]);
        m.traverse((x) => { x.userData = { kind: 'open', id: o.id }; }); g.add(m);
        if (m.leaves?.length) doors.push({ x: pos.c[0] / 100, z: pos.c[1] / 100, r: o.w / 200 + 0.9, k: 0, leaves: m.leaves });
      }
      g.traverse((x) => { if (!x.userData.kind) x.userData = { kind: 'wall', id }; });
      root.add(g); walls.push({ g, a: info.w.a, b: info.w.b });
    }
    // 가구
    for (const it of p.items) {
      const g = buildItem(it); g.position.set(it.x / 100, (it.z || 0) / 100, it.y / 100); g.rotation.y = -it.r * Math.PI / 180; if (it.mx) g.scale.x = -1;
      g.traverse((x) => { x.userData = { kind: 'item', id: it.id }; }); root.add(g);
    }
    // 크기·그림자 범위
    const pts = p.walls.flatMap((w) => [w.a, w.b]).concat(p.items.map((i) => [i.x, i.y]));
    if (pts.length) {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 200, cz = (Math.min(...ys) + Math.max(...ys)) / 200;
      centre.set(cx, 0, cz); radius = Math.max(3, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 200);
    } else { centre.set(0, 0, 0); radius = 5; }
    sun.position.set(centre.x + radius * 1.1, radius * 2.2 + 4, centre.z + radius * 0.8); sun.target.position.copy(centre);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -radius * 1.4; sc.right = sc.top = radius * 1.4; sc.near = 0.5; sc.far = radius * 6 + 20; sc.updateProjectionMatrix();
    ground.position.x = centre.x; ground.position.z = centre.z;
    if (!framed) frame();
    if (S.walk) solids = solidsOf(p);
    markSel();
  }
  function frame() {
    framed = true; ctl.target.copy(centre).setY(0.6);
    const dist = radius * 1.9 + 2; cam.position.set(centre.x + dist * 0.55, dist * 0.85, centre.z + dist * 0.8); ctl.update();
  }

  /* ---------- 고른 것 표시 ---------- */
  let selBox = null;
  function markSel() {
    if (selBox) { scene.remove(selBox); selBox.geometry.dispose(); selBox = null; }
    if (!S.sel || S.sel.kind !== 'item') return;
    let obj = null; root.traverse((o) => { if (!obj && o.userData.kind === 'item' && o.userData.id === S.sel.id && o.parent === root) obj = o; });
    if (!obj) return;
    selBox = new THREE.BoxHelper(obj, 0x007ae6); selBox.visible = !S.walk; scene.add(selBox);
  }

  /* ---------- 벽 토글: 카메라와 집 가운데 사이를 막는 벽은 숨김 ---------- */
  function cutaway() {
    if (ceil) ceil.visible = S.walk;
    const c = [cam.position.x * 100, cam.position.z * 100], t = [centre.x * 100, centre.z * 100];
    for (const w of walls) {
      if (S.wallsOn || S.walk) { w.g.visible = true; continue; }
      const sa = Math.sign(cross(sub(w.b, w.a), sub(c, w.a))), sb = Math.sign(cross(sub(w.b, w.a), sub(t, w.a)));
      w.g.visible = !(sa !== sb && sa !== 0);
    }
  }

  /* ---------- Eyes: 집 안에서 사람 눈으로 보기 ---------- */
  // 키(cm)에서 눈높이(m): 정수리에서 11cm 아래
  const eyeOf = (cm) => (cm - 11) / 100;
  const BODY = 0.18; // 몸 반지름(m)
  const keys = new Set(), vel = { x: 0, z: 0 }, stick = { x: 0, y: 0 }, me = { x: 0, z: 0 }; let gait = 0, bob = 0, yaw = 0, pitch = 0, eye = eyeOf(170), solids = [], sky = null, tween = null;
  // 부딪히는 것: 돌아간 직사각형 { x, z, ux, uz(가로 축), hw, hd }. 문 자리는 벽을 끊어 비운다
  function solidsOf(p) {
    const out = [], G = wallGeo(p), top = S.height / 100;
    for (const [id, info] of G) {
      const w = info.w, L = info.L, d = info.d, n = info.n, mid = (info.hl - info.hr) / 2;
      if ((w.z || 0) / 100 >= top || (w.z || 0) + w.h <= 25) continue;
      let parts = [[0, L]];
      for (const o of opensOf(p, id)) {
        if (o.kind !== 'door' || o.s > 25) continue;
        const c = o.at * L; let u0 = c - o.w / 2 + 5; const u1 = c + o.w / 2 - 5; if (o.type === 'door_slide') u0 = c; // 미닫이는 한쪽만 열린다
        parts = parts.flatMap(([s, e]) => u1 <= s || u0 >= e ? [[s, e]] : [[s, u0], [u1, e]].filter(([x, y]) => y > x));
      }
      for (const [s, e] of parts) { const u = (s + e) / 2; out.push({ x: (w.a[0] + d[0] * u + n[0] * mid) / 100, z: (w.a[1] + d[1] * u + n[1] * mid) / 100, ux: d[0], uz: d[1], hw: (e - s) / 200, hd: w.t / 200 }); }
    }
    for (const it of p.items) { // 깔개처럼 낮은 것과 머리 위에 있는 것은 지나간다
      const z = it.z || 0; if (z + it.h <= 25 || z / 100 >= top || it.type === 'curtain') continue;
      const r = it.r * Math.PI / 180; out.push({ x: it.x / 100, z: it.y / 100, ux: Math.cos(r), uz: Math.sin(r), hw: it.w / 200, hd: it.d / 200 });
    }
    return out;
  }
  // 점에서 직사각형까지 거리(안이면 음수)와 밀어낼 방향
  function gap(o, x, z) {
    const dx = x - o.x, dz = z - o.z, u = dx * o.ux + dz * o.uz, v = -dx * o.uz + dz * o.ux;
    const qx = Math.abs(u) - o.hw, qz = Math.abs(v) - o.hd, su = u < 0 ? -1 : 1, sv = v < 0 ? -1 : 1; let d, nu, nv;
    if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz); nu = su * qx / d; nv = sv * qz / d; } else if (qx > qz) { d = qx; nu = su; nv = 0; } else { d = qz; nu = 0; nv = sv; }
    return { d, nx: nu * o.ux - nv * o.uz, nz: nu * o.uz + nv * o.ux };
  }
  const room = (x, z) => solids.reduce((m, o) => Math.min(m, gap(o, x, z).d), 9); // 가장 가까운 것까지
  function step(dx, dz) { // 겹친 만큼 밀어내서 벽을 따라 미끄러지게. 좁은 틈이라 못 밀어내면 제자리. 얇은 벽을 건너뛰지 않게 나눠서 간다
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
    for (let j = 0; j < n; j++) {
      let x = me.x + dx / n, z = me.z + dz / n;
      for (let i = 0; i < 4; i++) for (const o of solids) { const g = gap(o, x, z); if (g.d < BODY) { x += g.nx * (BODY - g.d); z += g.nz * (BODY - g.d); } }
      if (room(x, z) < BODY - 0.02 && room(x, z) < room(me.x, me.z)) return;
      me.x = x; me.z = z;
    }
  }
  // 서는 자리: 보고 있던 방(없으면 가장 큰 방)에서 비어 있으면서 방이 넓게 보이는 곳, 방 가운데를 보고
  function spawn() {
    const t = [ctl.target.x * 100, ctl.target.z * 100], rs = plan ? plan.rooms : [];
    const r = rs.find((q) => inPoly(t, q.pts)) || rs.slice().sort((p, q) => Math.abs(area(q.pts)) - Math.abs(area(p.pts)))[0];
    if (!r) return { x: centre.x, z: centre.z + (plan && plan.walls.length ? radius + 1.5 : 0), yaw: 0 };
    const c = centroid(r.pts), xs = r.pts.map((q) => q[0]), ys = r.pts.map((q) => q[1]); let best = null;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 20) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 20) {
      if (!inPoly([x, y], r.pts)) continue;
      const g = room(x / 100, y / 100), v = Math.min(g, 0.4) * 100 + Math.min(g, 1) + Math.hypot(x - c[0], y - c[1]) / 100;
      if (!best || v > best.v) best = { v, x: x / 100, z: y / 100 };
    }
    best ||= { x: c[0] / 100, z: c[1] / 100 };
    return { x: best.x, z: best.z, yaw: Math.atan2(best.x - c[0] / 100, best.z - c[1] / 100) };
  }
  const lookQ = (p, y) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, 0, 'YXZ'));
  const from = () => ({ p0: cam.position.clone(), q0: cam.quaternion.clone(), f0: cam.fov, t: 0 });
  function walk(v, instant) {
    if (S.walk === v) return;
    keys.clear(); vel.x = vel.z = 0; stick.x = stick.y = 0; const tw = from();
    if (v) {
      if (!tween) sky = { p: cam.position.clone(), q: cam.quaternion.clone() }; // 돌아올 때 쓸 Sky 자리
      S.walk = true; ctl.enabled = false; solids = plan ? solidsOf(plan) : [];
      const s = spawn(); me.x = s.x; me.z = s.z; gait = bob = 0; yaw = s.yaw; pitch = -0.06; eye = eyeOf(S.height);
      Object.assign(tw, { p1: new THREE.Vector3(s.x, eye, s.z), q1: lookQ(pitch, yaw), f1: 70, down: true });
    } else {
      S.walk = false;
      Object.assign(tw, { p1: sky.p, q1: sky.q, f1: 45, end: () => { ctl.enabled = true; } });
    }
    tween = tw; if (selBox) selBox.visible = !v; R.domElement.style.cursor = v ? 'default' : '';
    if (instant) endTween();
  }
  function endTween() { if (!tween) return; const w = tween; tween = null; cam.position.copy(w.p1); cam.quaternion.copy(w.q1); cam.fov = w.f1; indoor(w.f1 === 70 ? 1 : 0); cam.updateProjectionMatrix(); w.end?.(); }
  // 내려갈 때는 옆으로 먼저, 올라갈 때는 위로 먼저 가서 벽을 뚫고 지나가지 않는다
  const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  function runTween(dt) {
    const w = tween; w.t += dt / 1.1; if (w.t >= 1) { endTween(); return; }
    const side = ease(w.down ? w.t / 0.75 : (w.t - 0.25) / 0.75), up = ease(w.down ? (w.t - 0.25) / 0.75 : w.t / 0.75), e = ease(w.t);
    cam.position.set(w.p0.x + (w.p1.x - w.p0.x) * side, w.p0.y + (w.p1.y - w.p0.y) * up, w.p0.z + (w.p1.z - w.p0.z) * side);
    cam.quaternion.slerpQuaternions(w.q0, w.q1, e); cam.fov = w.f0 + (w.f1 - w.f0) * e; indoor((cam.fov - 45) / 25); cam.updateProjectionMatrix();
  }
  // 둘러보기는 로블록스처럼: 마우스는 붙잡지 않고, 오른쪽(또는 왼쪽) 버튼을 누른 채 끌면 고개가 돈다. ←/→ 로도 돈다
  R.domElement.addEventListener('contextmenu', (e) => { if (S.walk) e.preventDefault(); });
  let touch = false; addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; }, true);
  const turn = (dx, dy, k) => { yaw -= dx * k; pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * k)); };
  addEventListener('keydown', (e) => {
    if (!S.walk || e.ctrlKey || e.metaKey || e.altKey || /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && (e.target.type !== 'range' || e.code.startsWith('Arrow'))) || document.querySelector('dialog[open]')) return;
    keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  let drag = null; const touches = new Map(); // 터치: 왼쪽 절반은 걷기, 오른쪽 절반은 둘러보기
  R.domElement.addEventListener('pointerdown', (e) => {
    if (S.walk) {
      const r = R.domElement.getBoundingClientRect(); try { R.domElement.setPointerCapture(e.pointerId); } catch {}
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, move: e.pointerType !== 'mouse' && e.clientX - r.left < r.width / 2 }); return;
    }
    drag = { x: e.clientX, y: e.clientY, moved: false };
  });
  R.domElement.addEventListener('pointermove', (e) => {
    if (S.walk) {
      if (tween) return;
      const t = touches.get(e.pointerId); if (!t) return;
      if (t.move) { stick.x = Math.max(-1, Math.min(1, (e.clientX - t.x0) / 50)); stick.y = Math.max(-1, Math.min(1, (e.clientY - t.y0) / 50)); } else turn(e.clientX - t.x, e.clientY - t.y, 0.004);
      t.x = e.clientX; t.y = e.clientY; return;
    }
    if (drag && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
  });
  const lift = (e) => { const t = touches.get(e.pointerId); if (t?.move) stick.x = stick.y = 0; touches.delete(e.pointerId); };
  R.domElement.addEventListener('pointercancel', (e) => { lift(e); drag = null; });
  R.domElement.addEventListener('pointerup', (e) => {
    lift(e);
    if (!S.walk && drag && !drag.moved && onPick) {
      const r = R.domElement.getBoundingClientRect(); const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
      const hit = ray.intersectObjects(root.children, true).find((h) => h.object.visible && isVisible(h.object));
      onPick(hit ? hit.object.userData : null);
    }
    drag = null;
  });
  let wheelT = 0;
  R.domElement.addEventListener('wheel', (e) => { if (!S.walk) return; e.preventDefault(); const n = performance.now(); if (n - wheelT < 60 || !e.deltaY) return; wheelT = n; onHeight?.(S.height + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function walkTick(dt) {
    const f0 = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y, s0 = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x;
    yaw += ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * 2 * dt;
    const l = Math.max(1, Math.hypot(f0, s0)), sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5 : 2.8) / l, f = f0 * sp, s = s0 * sp;
    const k = 1 - Math.exp(-dt * (f || s ? 14 : 20)); // 멈출 때는 미끄러지지 않고 바로 선다
    vel.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s - vel.x) * k; vel.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s - vel.z) * k;
    const x0 = me.x, z0 = me.z; if (Math.hypot(vel.x, vel.z) > 0.02) step(vel.x * dt, vel.z * dt);
    // 걸음: 실제로 간 거리만큼 발을 내딛는다(벽에 막히면 흔들리지 않음). gait 가 π 늘 때마다 한 발
    const went = Math.hypot(me.x - x0, me.z - z0), v = went / Math.max(dt, 1e-4);
    gait += went / (0.6 + 0.25 * v) * Math.PI; bob += (Math.min(1.25, v / 2.8) * (calm.matches ? 0 : 1) - bob) * (1 - Math.exp(-dt * 9));
    const up = Math.sqrt(Math.sin(gait) ** 2 + 0.02) - 0.65, side = Math.sin(gait); // 발이 닿을 때 툭 내려앉고, 딛는 발 쪽으로 몸이 실린다
    eye += (eyeOf(S.height) - eye) * (1 - Math.exp(-dt * 12));
    cam.position.set(me.x + Math.cos(yaw) * side * 0.022 * bob, eye + up * 0.055 * bob, me.z - Math.sin(yaw) * side * 0.022 * bob);
    cam.rotation.set(pitch - up * 0.006 * bob, yaw, -side * 0.006 * bob, 'YXZ');
  }
  // 문: Eyes 에서 가까이 가면 열리고 멀어지면 닫힌다
  function swing(dt) {
    for (const d of doors) {
      const want = S.walk && !tween && Math.hypot(me.x - d.x, me.z - d.z) < d.r ? 1 : 0; if (d.k === want) continue;
      d.k = want ? Math.min(1, d.k + dt * 2.2) : Math.max(0, d.k - dt * 2.2); const e = ease(d.k);
      for (const [g, ax, v] of d.leaves) { if (ax === 'x') g.position.x = v * e; else g.rotation.y = v * e; }
    }
  }
  const isVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };

  /* ---------- 그리기 ---------- */
  let on = false, last = performance.now();
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(size).observe(host);
  function tick(now) {
    if (!on) return; requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (tween) runTween(dt); else if (S.walk) walkTick(dt); else ctl.update();
    swing(dt);
    cutaway(); if (selBox) selBox.update();
    R.render(scene, cam);
  }
  return {
    S, cam, build, frame, walk, put(x, z, y) { me.x = x; me.z = z; yaw = y; pitch = 0; }, // put: 브라우저 테스트용
    setHeight(cm) { S.height = cm; if (S.walk) { solids = solidsOf(plan); if (tween) tween.p1.y = eyeOf(cm); } }, touching: () => touch,
    show(v) { on = v; if (v) { size(); last = performance.now(); requestAnimationFrame(tick); } },
    setWalls(v) { S.wallsOn = v; },
    select(sel) { S.sel = sel; markSel(); },
    shot() { R.render(scene, cam); return R.domElement.toDataURL('image/png'); },
    view(kind) { // 위·앞·옆에서 보기
      walk(false, true); endTween(); const d = radius * 1.9 + 2; ctl.target.copy(centre).setY(0.6);
      if (kind === 'top') cam.position.set(centre.x, d * 1.4, centre.z + 0.01);
      else if (kind === 'front') cam.position.set(centre.x, d * 0.45, centre.z + d * 1.1);
      else cam.position.set(centre.x + d * 0.55, d * 0.85, centre.z + d * 0.8);
      ctl.update();
    },
  };
}
