// House — 3D 보기. 도면(cm)을 미터 단위 three.js 장면으로 만든다: 평면 x → X, 평면 y → Z.
// 마우스로 끌면 360도 돌려 보기(OrbitControls), 걷기 모드(WASD + 끌어서 둘러보기), 벽 토글(카메라 쪽 벽 숨기기).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { wallGeo, opensOf, openPos } from './plan.js';
import { buildItem, buildOpening, floorTexture, floorBump, FLOORS, M } from './catalog.js';
import { centroid, cross, sub } from './util.js';

export function createView3D(host, { onPick } = {}) {
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(2, devicePixelRatio)); R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.92;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(R.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#f5f5f5');
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xbfb7aa, 0.55));
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: '#dcd8d1', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; scene.add(ground);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 600);
  const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.09; ctl.maxPolarAngle = Math.PI * 0.495; ctl.minDistance = 1; ctl.maxDistance = 120; ctl.screenSpacePanning = false;
  let root = new THREE.Group(); scene.add(root);
  let walls = []; // { g, a, b } — 벽 토글용
  let centre = new THREE.Vector3(), radius = 6, framed = false, plan = null;
  const S = { wallsOn: true, walk: false, sel: null };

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
    root = new THREE.Group(); scene.add(root); walls = [];
    // 바닥
    for (const r of p.rooms) {
      const geo = flat(r.pts, 0); const f = FLOORS[r.floor] || FLOORS.oak; const uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) * 100 / f.cm, -pos.getZ(k) * 100 / f.cm);
      const m = new THREE.Mesh(keep(geo), floorMat(r.floor)); m.receiveShadow = true; m.userData = { kind: 'room', id: r.id }; root.add(m);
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
    selBox = new THREE.BoxHelper(obj, 0x007ae6); scene.add(selBox);
  }

  /* ---------- 벽 토글: 카메라와 집 가운데 사이를 막는 벽은 숨김 ---------- */
  function cutaway() {
    const c = [cam.position.x * 100, cam.position.z * 100], t = [centre.x * 100, centre.z * 100];
    for (const w of walls) {
      if (S.wallsOn || S.walk) { w.g.visible = true; continue; }
      const sa = Math.sign(cross(sub(w.b, w.a), sub(c, w.a))), sb = Math.sign(cross(sub(w.b, w.a), sub(t, w.a)));
      w.g.visible = !(sa !== sb && sa !== 0);
    }
  }

  /* ---------- 걷기 ---------- */
  const keys = new Set(); let yaw = 0, pitch = 0;
  function walk(on) {
    S.walk = on; ctl.enabled = !on;
    if (on) {
      const ins = plan && plan.rooms.length ? centroid(plan.rooms[0].pts) : [centre.x * 100, centre.z * 100];
      cam.position.set(ins[0] / 100, 1.6, ins[1] / 100); yaw = Math.atan2(centre.x - cam.position.x, centre.z - cam.position.z) + Math.PI; pitch = 0; cam.fov = 70;
    } else { cam.fov = 45; frame(); }
    cam.updateProjectionMatrix();
  }
  addEventListener('keydown', (e) => { if (S.walk && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  let drag = null;
  R.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; });
  R.domElement.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (S.walk && drag.moved) { yaw -= dx * 0.004; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.004)); drag.x = e.clientX; drag.y = e.clientY; }
  });
  R.domElement.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved && onPick) {
      const r = R.domElement.getBoundingClientRect(); const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
      const hit = ray.intersectObjects(root.children, true).find((h) => h.object.visible && isVisible(h.object));
      onPick(hit ? hit.object.userData : null);
    }
    drag = null;
  });
  const isVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };

  /* ---------- 그리기 ---------- */
  let on = false, last = performance.now();
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(size).observe(host);
  function tick(now) {
    if (!on) return; requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (S.walk) {
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const sp = (keys.has('ShiftLeft') ? 3 : 1.6) * dt;
      cam.position.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s) * sp; cam.position.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s) * sp;
      cam.rotation.set(pitch, yaw, 0, 'YXZ');
    } else ctl.update();
    cutaway(); if (selBox) selBox.update();
    R.render(scene, cam);
  }
  return {
    S, build, frame, walk,
    show(v) { on = v; if (v) { size(); last = performance.now(); requestAnimationFrame(tick); } },
    setWalls(v) { S.wallsOn = v; },
    select(sel) { S.sel = sel; markSel(); },
    shot() { R.render(scene, cam); return R.domElement.toDataURL('image/png'); },
    view(kind) { // 위·앞·옆에서 보기
      const d = radius * 1.9 + 2; ctl.target.copy(centre).setY(0.6);
      if (kind === 'top') cam.position.set(centre.x, d * 1.4, centre.z + 0.01);
      else if (kind === 'front') cam.position.set(centre.x, d * 0.45, centre.z + d * 1.1);
      else cam.position.set(centre.x + d * 0.55, d * 0.85, centre.z + d * 0.8);
      ctl.update();
    },
  };
}
