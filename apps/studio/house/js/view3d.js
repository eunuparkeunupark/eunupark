// House — 3D 보기. 도면(cm)을 미터 단위 three.js 장면으로 만든다: 평면 x → X, 평면 y → Z.
// Sky = 마우스로 끌면 360도 돌려 보기(OrbitControls), Eyes = 집 안 1인칭(S.walk: WASD + 마우스로 끌기, 벽·가구에 막힘, 키 S.height), 벽 토글(카메라 쪽 벽 숨기기).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { wallGeo, opensOf, openPos, finishOf, sideRoom } from './plan.js';
import { buildItem, buildOpening, floorTexture, floorBump, FLOORS, WALLS, OPENINGS, ITEMS, wallTexture, wallBump, lawnTexture, skyTexture, onTexture, M } from './catalog.js';
import { rb, fuse } from './kit.js';
import { area, centroid, cross, inPoly, segDist, sub } from './util.js';

// 그리기는 필요할 때만(on-demand): 화면이 달라지는 일은 모두 invalidate()/kick() 을 부르고, 움직임이 끝나면 rAF 도 멈춘다. 움직이는 동안에도 초당 60번까지.
const STEP = 1000 / 60;
const software = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|software|basic render/i.test(n); } catch { return false; } })();

export function createView3D(host, { onPick, onHeight, ratio = 1 } = {}) {
  // 후처리(그늘)·큰 그림자는 좋은 기기에서만. ?hq=0|1 로 고정, 느리면 그늘만 스스로 끈다
  const forced = new URLSearchParams(location.search).get('hq'), hq = forced ? forced === '1' : !software && matchMedia('(pointer:fine)').matches;
  const R = new THREE.WebGLRenderer({ antialias: !hq }); // 후처리는 자기 버퍼에서 계단을 없애므로 캔버스에는 필요 없다
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.92;
  let post = null, ao = true, slow = 0;
  const postP = hq ? import('./post.js').then((m) => { post = m.createPost(R, scene, cam); if (S.walk && !tween) indoor(1); }).catch((e) => console.warn('post', e)) : Promise.resolve();
  onTexture((t) => { R.initTexture(t); invalidate(); }); // 뒤에서 그린 큰 무늬로 바뀜
  const stats = { frames: 0, shadows: 0 }; // 지금까지 그린 횟수(브라우저 테스트·확인용)
  const draw = () => { stats.frames++; if (R.shadowMap.needsUpdate) stats.shadows++; if (post) post.render(ao); else R.render(scene, cam); };
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; // 해나 물건이 바뀔 때만 다시(invalidate(true))
  host.appendChild(R.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#f5f5f5');
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xbfb7aa, 0.55); scene.add(hemi);
  // Eyes: 천장이 해를 막아 햇빛은 창으로만 들어온다. 대신 하늘빛·반사광과 등을 올려 방 안을 환하게, 창밖은 하늘과 잔디
  const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ffdcae', 0, 6, 1.6); l.userData.on = 0; scene.add(l); return l; });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, fog: false })); dome.visible = false; scene.add(dome);
  let lawn = null;
  function indoor(k) {
    hemi.intensity = 0.55 + 0.95 * k; scene.environmentIntensity = 0.38 + 0.34 * k; R.toneMappingExposure = 0.92 + 0.14 * k; for (const l of lamps) l.intensity = l.userData.on * k;
    if (k > 0 && !lawn) { dome.material.map = skyTexture(); dome.material.needsUpdate = true; const t = lawnTexture().clone(); t.repeat.set(260, 260); t.needsUpdate = true; lawn = new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); }
    dome.visible = k > 0.35; dome.material.color.setScalar(post ? 0.62 : 1); /* 후처리는 하늘도 톤매핑한다 */ dome.position.set(centre.x, 0, centre.z); ground.material = k > 0.35 ? lawn : plainGround;
  }
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(hq ? 4096 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: '#dcd8d1', roughness: 1 })), plainGround = ground.material;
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
  const wallMats = new Map();
  function wallMat({ f, c }) { const k = f + c; if (!wallMats.has(k)) { const W = WALLS[f] || WALLS.paint; wallMats.set(k, new THREE.MeshStandardMaterial({ color: c, map: wallTexture(f), bumpMap: wallBump(f), bumpScale: W.bump ?? 1.4, roughness: W.rough ?? 0.85, envMapIntensity: W.rough < 0.3 ? 1.3 : 1 })); } return wallMats.get(k); }
  // 걸레받이·천장 몰딩·징두리판: 방을 보는 벽 면을 따라, 문·창 자리는 끊어서
  function trims(g, info, ops, k, room) {
    const T = room?.trim || {}, w = info.w, d = info.d, n = info.n, sg = k === 'sl' ? 1 : -1, off = sg > 0 ? info.hl : info.hr, [u0, u1] = (sg > 0 ? info.left : info.right).slice().sort((a, b) => a - b), y0 = (w.z || 0) / 100, top = y0 + w.h / 100;
    if (!room || w.z > 0 || w.h < 40) return;
    const q = new THREE.Group(), m = M('#f6f4ef', { r: 0.5, t: '' });
    const box = (a, b, h, t, y, r = 0.004) => { if (b - a < 1.5) return; const u = (a + b) / 2, z = off + t * 50; const e = rb(q, m, (b - a) / 100, h, t, (w.a[0] + d[0] * u + n[0] * sg * z) / 100, y, (w.a[1] + d[1] * u + n[1] * sg * z) / 100, r); e.rotation.y = -Math.atan2(d[1], d[0]); };
    const cut = (lo, hi, pad) => ops.filter((o) => o.s < hi && o.s + o.h > lo).reduce((P, o) => { const c = o.at * info.L, a = c - o.w / 2 - pad, b = c + o.w / 2 + pad; return P.flatMap(([s, e]) => b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([x, y]) => y - x > 1.5)); }, [[u0, u1]]);
    if (T.b !== false) for (const [a, b] of cut(0, 9, 5.7)) { box(a, b, 0.08, 0.013, 0.04); box(a, b, 0.014, 0.018, 0.081, 0.005); }
    if (T.c && w.h >= 180) { box(u0, u1, 0.1, 0.018, top - 0.05); box(u0, u1, 0.045, 0.05, top - 0.0225, 0.012); box(u0, u1, 0.022, 0.03, top - 0.058, 0.009); }
    if (T.w) for (const [a, b] of cut(0, 100, 5.7)) {
      box(a, b, 0.86, 0.008, 0.52, 0.002); box(a, b, 0.03, 0.032, 0.955, 0.009); box(a, b, 0.05, 0.016, 0.915, 0.005);
      const N = Math.max(1, Math.round((b - a) / 55)), pw = (b - a) / N; if (pw < 20) continue;
      for (let i = 0; i < N; i++) { const s = a + i * pw + 6, e = a + (i + 1) * pw - 6; for (const y of [0.19, 0.82]) box(s, e, 0.022, 0.018, y, 0.008); for (const x of [s, e - 2.2]) box(x, x + 2.2, 0.652, 0.018, 0.505, 0.008); }
    }
    if (q.children.length) for (const e of fuse(q).children.slice()) g.add(e);
  }
  function wallMesh(g, info, ops) {
    const w = info.w, A = w.a, d = info.d, n = info.n;
    const y0 = w.z > 0 ? w.z / 100 : -0.06, y1 = (w.z + w.h) / 100;
    const fl = finishOf(w, 'sl'), fr = finishOf(w, 'sr'), mats = { sl: wallMat(fl), sr: wallMat(fr) }, col = M('#f6f4ef', { r: 0.7, t: '' }), top = M('#3c3d40', { r: 0.8 });
    const holes = ops.map((o) => { const c = o.at * info.L; return { u0: c - o.w / 2, u1: c + o.w / 2, v0: Math.max(y0 + 0.001, o.s / 100), v1: Math.min(y1 - 0.02, (o.s + o.h) / 100) }; }).filter((h) => h.v1 > h.v0 + 0.02);
    const P = (u, off, y) => new THREE.Vector3((A[0] + d[0] * u + n[0] * off) / 100, y, (A[1] + d[1] * u + n[1] * off) / 100);
    const along = A[0] * d[0] + A[1] * d[1];
    const side = (u0, u1, off, normal, F, mat) => {
      const s = new THREE.Shape([new THREE.Vector2(u0, y0), new THREE.Vector2(u1, y0), new THREE.Vector2(u1, y1), new THREE.Vector2(u0, y1)]);
      for (const h of holes) { const a = Math.max(h.u0, u0 + 1), b = Math.min(h.u1, u1 - 1); if (b > a + 1) s.holes.push(new THREE.Path([new THREE.Vector2(a, h.v0), new THREE.Vector2(a, h.v1), new THREE.Vector2(b, h.v1), new THREE.Vector2(b, h.v0)])); }
      const geo = new THREE.ShapeGeometry(s), cm = (WALLS[F.f] || WALLS.paint).cm; const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { geo.attributes.uv.setXY(k, (p.getX(k) + along) / cm, p.getY(k) * 100 / cm); const q = P(p.getX(k), off, p.getY(k)); p.setXYZ(k, q.x, q.y, q.z); }
      const m = new THREE.Mesh(keep(faceUp(geo, normal)), mat); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    const nl = new THREE.Vector3(n[0], 0, n[1]);
    side(info.left[0], info.left[1], info.hl, nl, fl, mats.sl);
    side(info.right[0], info.right[1], -info.hr, nl.clone().negate(), fr, mats.sr);
    const t = new THREE.Mesh(keep(flat(info.poly, y1)), top); t.receiveShadow = true; g.add(t);
    if (w.z > 0) { const b = new THREE.Mesh(keep(flat(info.poly, y0, false)), col); g.add(b); }
    const quad = (a, b, ya, yb, nrm, mat = col) => {
      const geo = new THREE.BufferGeometry(); const v = [a.x, ya, a.z, b.x, ya, b.z, b.x, yb, b.z, a.x, yb, a.z];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      if (mat !== col) { const cm = (WALLS[fl.f] || WALLS.paint).cm / 100, L = a.distanceTo(b); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, ya / cm, L / cm, ya / cm, L / cm, yb / cm, 0, yb / cm], 2)); }
      const m = new THREE.Mesh(keep(faceUp(geo, nrm)), mat); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    const V = (q) => new THREE.Vector3(q[0] / 100, 0, q[1] / 100);
    if (info.capA) quad(V(info.capA[0]), V(info.capA[1]), y0, y1, new THREE.Vector3(-d[0], 0, -d[1]), mats.sl);
    if (info.capB) quad(V(info.capB[0]), V(info.capB[1]), y0, y1, new THREE.Vector3(d[0], 0, d[1]), mats.sl);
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

  let builds = 0;
  function build(p) {
    plan = p; builds++;
    scene.remove(root); for (const g of geos.splice(0)) g.dispose();
    root.traverse((o) => { if (o.geometry && !geos.includes(o.geometry)) o.geometry.dispose(); });
    root = new THREE.Group(); scene.add(root); walls = []; doors = [];
    // 바닥
    for (const r of p.rooms) {
      const geo = flat(r.pts, 0); const f = FLOORS[r.floor] || FLOORS.oak; const uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) * 100 / f.cm, -pos.getZ(k) * 100 / f.cm);
      const m = new THREE.Mesh(keep(geo), floorMat(r.floor)); m.receiveShadow = true; m.userData = { kind: 'room', id: r.id }; root.add(m);
    }
    // 천장: 방을 두른 벽 높이에 아래만 보이는 면. 해를 막아 햇빛이 창으로만 들어온다. 낮은 벽만 있으면(발코니) 없음
    ceil = new THREE.Group(); ceil.visible = S.walk; root.add(ceil);
    for (const r of p.rooms) {
      const h = Math.max(0, ...p.walls.filter((w) => { const m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; return r.pts.some((a, i) => segDist(m, a, r.pts[(i + 1) % r.pts.length]).d < 1); }).map((w) => w.z + w.h));
      if (h >= 180) { const m = new THREE.Mesh(keep(flat(r.pts, h / 100, false)), ceilMat); m.castShadow = m.receiveShadow = true; ceil.add(m); }
    }
    // 벽 + 문·창
    const G = wallGeo(p);
    for (const [id, info] of G) {
      const g = new THREE.Group(); g.userData = { kind: 'wall', id };
      const ops = opensOf(p, id);
      wallMesh(g, info, ops); for (const k of ['sl', 'sr']) trims(g, info, ops, k, sideRoom(p, info.w, k));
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
    // 등: 6개까지 실제로 비춘다(Eyes 에서만)
    const L = p.items.filter((i) => ITEMS[i.type]?.cat === 'Light'); lamps.forEach((l, i) => { const it = L[i]; l.userData.on = it ? 2.2 : 0; if (it) l.position.set(it.x / 100, Math.min(((it.z || 0) + it.h * ((it.z || 0) > 100 ? 0.05 : 0.8)) / 100, 2.5), it.y / 100); l.intensity = S.walk ? l.userData.on : 0; });
    // 크기·그림자 범위
    const pts = p.walls.flatMap((w) => [w.a, w.b]).concat(p.items.map((i) => [i.x, i.y]));
    if (pts.length) {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 200, cz = (Math.min(...ys) + Math.max(...ys)) / 200;
      centre.set(cx, 0, cz); radius = Math.max(3, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 200);
    } else { centre.set(0, 0, 0); radius = 5; }
    sun.position.set(centre.x + radius * 1.6 + 3, radius * 1.9 + 3.5, centre.z + radius * 1.1 + 2); sun.target.position.copy(centre);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -radius * 1.4; sc.right = sc.top = radius * 1.4; sc.near = 0.5; sc.far = radius * 6 + 20; sc.updateProjectionMatrix();
    ground.position.x = centre.x; ground.position.z = centre.z;
    if (!framed) frame();
    if (S.walk) solids = solidsOf(p);
    markSel(); mirrors(350); invalidate(true);
  }
  // 거울: 거울 자리에서 방을 한 번 찍어 비춘다(넷까지)
  let mirT = 0, mirLater = false; const cubes = [];
  const mirrors = (ms) => { clearTimeout(mirT); mirT = setTimeout(reflect, ms); };
  const hasMirror = () => { let m = false; root.traverse((o) => { m ||= !!(o.isMesh && (o.material.userData.mirror || o.userData.mir)); }); return m; };
  function reflect() {
    if (!awake()) { mirLater = true; return; } // 안 보이는 동안은 미뤘다가 다시 보일 때
    mirLater = false; const sh = R.shadowMap.needsUpdate;
    const ms = []; root.traverse((o) => { if (o.isMesh && (o.material.userData.mirror || o.userData.mir)) ms.push(o); });
    ms.slice(0, 4).forEach((o, i) => {
      if (!cubes[i]) { const rt = new THREE.WebGLCubeRenderTarget(hq ? 1024 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); cubes[i] = { rt, cam: new THREE.CubeCamera(0.05, 60, rt), m: null }; scene.add(cubes[i].cam); }
      const C = cubes[i]; o.updateWorldMatrix(true, false); o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.getCenter(new THREE.Vector3()); b.z = o.geometry.boundingBox.max.z + 0.12; C.cam.position.copy(b.applyMatrix4(o.matrixWorld));
      const it = o.parent, vis = it.visible; it.visible = false; if (selBox) selBox.visible = false; C.cam.update(R, scene); it.visible = vis; if (selBox) selBox.visible = !S.walk;
      C.m?.dispose(); C.m = new THREE.MeshBasicMaterial({ color: '#e6eded', envMap: C.rt.texture }); o.material = C.m; o.userData = { ...o.userData, mir: true };
    });
    if (ms.length) invalidate(sh);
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
  function cutaway() { // 보이는 벽·천장이 달라졌으면 true
    let ch = false; const set = (o, v) => { if (o.visible !== v) { o.visible = v; ch = true; } };
    if (ceil) set(ceil, S.walk);
    const c = [cam.position.x * 100, cam.position.z * 100], t = [centre.x * 100, centre.z * 100];
    for (const w of walls) {
      if (S.wallsOn || S.walk) { set(w.g, true); continue; }
      const sa = Math.sign(cross(sub(w.b, w.a), sub(c, w.a))), sb = Math.sign(cross(sub(w.b, w.a), sub(t, w.a)));
      set(w.g, !(sa !== sb && sa !== 0));
    }
    return ch;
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
        const c = o.at * L; let u0 = c - o.w / 2 + 5; const u1 = c + o.w / 2 - 5; if (OPENINGS[o.type]?.leaf === 'slide') u0 = c; // 미닫이는 한쪽만 열린다
        parts = parts.flatMap(([s, e]) => u1 <= s || u0 >= e ? [[s, e]] : [[s, u0], [u1, e]].filter(([x, y]) => y > x));
      }
      for (const [s, e] of parts) { const u = (s + e) / 2; out.push({ x: (w.a[0] + d[0] * u + n[0] * mid) / 100, z: (w.a[1] + d[1] * u + n[1] * mid) / 100, ux: d[0], uz: d[1], hw: (e - s) / 200, hd: w.t / 200 }); }
    }
    for (const it of p.items) { // 깔개처럼 낮은 것과 머리 위에 있는 것은 지나간다
      const z = it.z || 0; if (z + it.h <= 25 || z / 100 >= top || ITEMS[it.type]?.cat === 'Windows') continue;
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
    tween = tw; mirrors(1500); invalidate(); if (selBox) selBox.visible = !v; R.domElement.style.cursor = v ? 'default' : '';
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
  const turn = (dx, dy, k) => { yaw -= dx * k; pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * k)); kick(); };
  addEventListener('keydown', (e) => {
    if (!S.walk || e.ctrlKey || e.metaKey || e.altKey || /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && (e.target.type !== 'range' || e.code.startsWith('Arrow'))) || document.querySelector('dialog[open]')) return;
    keys.add(e.code); kick(); if (e.code.startsWith('Arrow')) e.preventDefault();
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
      if (t.move) { stick.x = Math.max(-1, Math.min(1, (e.clientX - t.x0) / 50)); stick.y = Math.max(-1, Math.min(1, (e.clientY - t.y0) / 50)); kick(); } else turn(e.clientX - t.x, e.clientY - t.y, 0.004);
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
    const x0 = me.x, z0 = me.z, go = Math.hypot(vel.x, vel.z) > 0.02; if (!go) vel.x = vel.z = 0; else step(vel.x * dt, vel.z * dt);
    // 걸음: 실제로 간 거리만큼 발을 내딛는다(벽에 막히면 흔들리지 않음). gait 가 π 늘 때마다 한 발
    const went = Math.hypot(me.x - x0, me.z - z0), v = went / Math.max(dt, 1e-4);
    gait += went / (0.6 + 0.25 * v) * Math.PI; bob += (Math.min(1.25, v / 2.8) * (calm.matches ? 0 : 1) - bob) * (1 - Math.exp(-dt * 9));
    const up = Math.sqrt(Math.sin(gait) ** 2 + 0.02) - 0.65, side = Math.sin(gait); // 발이 닿을 때 툭 내려앉고, 딛는 발 쪽으로 몸이 실린다
    eye += (eyeOf(S.height) - eye) * (1 - Math.exp(-dt * 12)); if (Math.abs(eyeOf(S.height) - eye) < 4e-4) eye = eyeOf(S.height);
    if (!go && bob < 0.004) bob = 0; // 다 가라앉으면 딱 멈춘다
    cam.position.set(me.x + Math.cos(yaw) * side * 0.022 * bob, eye + up * 0.055 * bob, me.z - Math.sin(yaw) * side * 0.022 * bob);
    cam.rotation.set(pitch - up * 0.006 * bob, yaw, -side * 0.006 * bob, 'YXZ');
    return !!(f0 || s0 || go || bob || eye !== eyeOf(S.height) || keys.has('ArrowLeft') || keys.has('ArrowRight')); // 아직 움직이는 중인가
  }
  // 문: Eyes 에서 가까이 가면 열리고 멀어지면 닫힌다
  function swing(dt) {
    let ch = false;
    for (const d of doors) {
      const want = S.walk && !tween && Math.hypot(me.x - d.x, me.z - d.z) < d.r ? 1 : 0; if (d.k === want) continue; ch = true;
      d.k = want ? Math.min(1, d.k + dt * 2.2) : Math.max(0, d.k - dt * 2.2); const e = ease(d.k);
      for (const [g, ax, v] of d.leaves) { if (ax === 'x') g.position.x = v * e; else if (ax === 'up') g.scale.y = 1 + (v - 1) * e; else g.rotation.y = v * e; }
    }
    return ch;
  }
  const isVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };

  /* ---------- 그리기 ---------- */
  let on = false, raf = 0, last = 0, due = 0, run = 0, dirty = true, sized = true, busy = false;
  const seen = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 0 }, p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(); // seen: 마지막으로 그린 카메라
  let ready = false, warming = null, warmed = -1;
  const awake = () => ready && on && !document.hidden;
  // 준비: 셰이더를 뒤에서 컴파일하고(화면이 멈추지 않게) 텍스처·모양을 GPU 에 올려 한 장 그려 둔다. 2D 를 보는 동안 미리 불러 두면 3D 가 바로 뜬다
  const compile = async (rt) => { const old = R.getRenderTarget(); R.setRenderTarget(rt); const p = R.compileAsync(scene, cam); R.setRenderTarget(old); await p; };
  function warm() {
    if (warming && warmed === builds) return warming; warmed = builds;
    return warming = (async () => {
      try {
        await postP; const rt = new THREE.WebGLRenderTarget(1, 1); // 버퍼에 그릴 때와 화면에 바로 그릴 때 셰이더가 다르다(톤매핑·색 공간)
        if (post) await compile(rt); else { await compile(null); if (hasMirror()) await compile(rt); }
        rt.dispose();
      } catch (e) { console.warn('warm', e); }
      ready = true; if (on) wake(); else if (!document.hidden) { size(); cutaway(); draw(); }
    })();
  }
  function kick() { if (!raf && !busy && awake()) raf = requestAnimationFrame(tick); } // 멈춰 있으면 깨운다(달라진 게 없으면 그리지 않고 다시 잔다)
  function invalidate(shadow) { dirty = true; if (shadow) R.shadowMap.needsUpdate = true; kick(); }
  function sleep() { cancelAnimationFrame(raf); raf = run = 0; keys.clear(); touches.clear(); stick.x = stick.y = 0; }
  function wake() { if (!awake()) return; invalidate(); if (mirLater) mirrors(100); }
  function size() { const el = host.clientWidth ? host : host.parentElement, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; sized = false; R.setPixelRatio(ratio > 1 ? ratio : Math.min(1, devicePixelRatio)); R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(() => { sized = true; invalidate(); }).observe(host); // 크기는 그리기 직전에 바꾼다(캔버스가 비어 깜빡이지 않게)
  ctl.addEventListener('change', () => kick());
  document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else wake(); });
  R.domElement.addEventListener('webglcontextrestored', () => invalidate(true));
  THREE.DefaultLoadingManager.onLoad = () => invalidate(true); // 텍스처·모델을 나중에 받게 되면
  function tick(now) {
    raf = 0; if (!awake()) return;
    if (now < due - 1) { raf = requestAnimationFrame(tick); return; } // 60fps 까지만: 고주사율 모니터의 남는 프레임은 건너뛴다
    due = now - due < STEP ? due + STEP : now + STEP;
    const gone = run ? now - last : STEP, dt = Math.min(0.05, gone / 1000); last = now; run++; busy = true;
    let live = false; // 다음 프레임도 필요한가
    try {
      if (sized) { size(); dirty = true; }
      if (tween) { runTween(dt); live = true; } else if (S.walk) live = walkTick(dt);
      else { p0.copy(cam.position); q0.copy(cam.quaternion); ctl.update(); live = p0.distanceTo(cam.position) > 2e-5 * ctl.getDistance() || 1 - Math.abs(q0.dot(cam.quaternion)) > 1e-10; } // 관성이 0.1px 아래로 줄면 끝
      const door = swing(dt); live = live || door;
      if (cutaway() || door) { dirty = true; R.shadowMap.needsUpdate = true; }
      if (dirty || cam.fov !== seen.f || !seen.p.equals(cam.position) || !seen.q.equals(cam.quaternion)) {
        dirty = false; draw(); seen.p.copy(cam.position); seen.q.copy(cam.quaternion); seen.f = cam.fov;
        if (post && ao && !forced && run > 1) { slow = gone > 42 ? slow + 1 : Math.max(0, slow - 2); if (slow > 45) { ao = false; dirty = true; } } // 버거우면 그늘을 끈다
      }
    } finally { busy = false; }
    if (live || dirty) raf = requestAnimationFrame(tick); else run = 0;
  }
  return {
    S, cam, build, frame, walk, put(x, z, y) { me.x = x; me.z = z; yaw = y; pitch = 0; kick(); }, stats, get ready() { return ready; }, get running() { return !!raf; }, // put·stats·running: 브라우저 테스트용
    setHeight(cm) { S.height = cm; if (S.walk) { solids = solidsOf(plan); if (tween) tween.p1.y = eyeOf(cm); kick(); } }, touching: () => touch,
    warm, show(v) { on = v; if (v) { sized = true; if (!ready) warm(); wake(); } else sleep(); },
    setRatio(v) { ratio = v; sized = true; invalidate(); }, // 선명도: 1 · 1.5 · 2
    setWalls(v) { S.wallsOn = v; kick(); },
    select(sel) { S.sel = sel; markSel(); invalidate(); },
    async shot() { // 저장하는 그림은 화면 설정과 상관없이 2배로 또렷하게
      await warm(); const k = ratio; ratio = 2; size(); draw(); const url = R.domElement.toDataURL('image/png'); ratio = k; size(); draw(); return url;
    },
    view(kind) { // 위·앞·옆에서 보기
      walk(false, true); endTween(); const d = radius * 1.9 + 2; ctl.target.copy(centre).setY(0.6);
      if (kind === 'top') cam.position.set(centre.x, d * 1.4, centre.z + 0.01);
      else if (kind === 'front') cam.position.set(centre.x, d * 0.45, centre.z + d * 1.1);
      else cam.position.set(centre.x + d * 0.55, d * 0.85, centre.z + d * 0.8);
      ctl.update(); invalidate();
    },
  };
}
