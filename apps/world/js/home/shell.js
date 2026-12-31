// 집의 벽·바닥·천장·문·창 메시. EP Studio House 의 view3d.js 에서 모양 만드는 부분만 옮긴 것(도면 cm → 미터, x → X, y → Z).
import * as THREE from 'three';
import { Q } from '../quality.js';
import { lambertize } from '../gfx.js';
import { wallGeo, opensOf, openPos, finishOf, sideRoom } from '../house/plan.js';
import { buildOpening, floorTexture, floorBump, FLOORS, WALLS, wallTexture, wallBump, M } from '../house/catalog.js';
import { rb, fuse } from '../house/kit.js';
import { CEIL, W, H } from './plan.js';
import { inPoly } from '../house/util.js';

const V3 = THREE.Vector3;
// 삼각형 방향을 원하는 법선 쪽으로
function faceUp(geo, want) {
  const p = geo.attributes.position, i = geo.index, at = (k) => new V3().fromBufferAttribute(p, i.getX(k)), A = at(0);
  if (at(1).sub(A).cross(at(2).sub(A)).dot(want) < 0) { const a = i.array; for (let k = 0; k < a.length; k += 3) { const t = a[k + 1]; a[k + 1] = a[k + 2]; a[k + 2] = t; } }
  geo.computeVertexNormals(); return geo;
}
// 평면 다각형(cm) → 높이 y(m) 의 수평 면
function flat(pts, y, up = true) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0] / 100, q[1] / 100)))), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k), y, p.getY(k));
  return faceUp(g, new V3(0, up ? 1 : -1, 0));
}
const mats = new Map(), rich = !Q.lambert; // Lambert 단계에서는 요철 무늬를 만들지 않는다
const once = (k, f) => { if (!mats.has(k)) mats.set(k, f()); return mats.get(k); };
const wallMat = ({ f, c }) => once('w' + f + c, () => { const w = WALLS[f] || WALLS.paint; return new THREE.MeshStandardMaterial({ color: c, map: wallTexture(f), bumpMap: rich ? wallBump(f) : null, bumpScale: w.bump ?? 1.4, roughness: w.rough ?? 0.85 }); });
const floorMat = (id) => once('f' + id, () => new THREE.MeshStandardMaterial({ map: floorTexture(id), bumpMap: rich ? floorBump(id) : null, bumpScale: 1.4, roughness: FLOORS[id].rough ?? 0.6 }));
const ceilMat = () => once('ceil', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.12 }));

// 걸레받이·천장 몰딩: 방을 보는 벽 면을 따라, 문 자리는 끊어서
function trims(g, info, ops, k, room) {
  if (!room) return;
  const { w, d, n } = info, sg = k === 'sl' ? 1 : -1, off = sg > 0 ? info.hl : info.hr, [u0, u1] = (sg > 0 ? info.left : info.right).slice().sort((a, b) => a - b), top = w.h / 100, m = M('#f6f4ef', { r: 0.5, t: '' });
  const box = (a, b, h, t, y, r = 0.004) => { if (b - a < 1.5) return; const u = (a + b) / 2, z = off + t * 50; rb(g, m, (b - a) / 100, h, t, (w.a[0] + d[0] * u + n[0] * sg * z) / 100, y, (w.a[1] + d[1] * u + n[1] * sg * z) / 100, r).rotation.y = -Math.atan2(d[1], d[0]); };
  const gaps = ops.filter((o) => o.s < 9).reduce((P, o) => { const c = o.at * info.L, a = c - o.w / 2 - 5.7, b = c + o.w / 2 + 5.7; return P.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([x, y]) => y - x > 1.5))); }, [[u0, u1]]);
  if (room.trim.b) for (const [a, b] of gaps) { box(a, b, 0.09, 0.013, 0.045); box(a, b, 0.014, 0.018, 0.091, 0.005); }
  if (room.trim.c) { box(u0, u1, 0.1, 0.018, top - 0.05); box(u0, u1, 0.045, 0.05, top - 0.0225, 0.012); }
}
function wallMesh(g, info, ops) {
  const { w, d, n } = info, A = w.a, y0 = 0, y1 = w.h / 100, col = M('#f6f4ef', { r: 0.7, t: '' });
  const holes = ops.map((o) => { const c = o.at * info.L; return { u0: c - o.w / 2, u1: c + o.w / 2, v0: Math.max(y0 + 0.001, o.s / 100), v1: (o.s + o.h) / 100 }; });
  const P = (u, off, y) => new V3((A[0] + d[0] * u + n[0] * off) / 100, y, (A[1] + d[1] * u + n[1] * off) / 100), along = A[0] * d[0] + A[1] * d[1];
  const put = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); };
  const side = (u0, u1, off, nrm, F) => {
    const V = (a, b) => new THREE.Vector2(a, b), s = new THREE.Shape([V(u0, y0), V(u1, y0), V(u1, y1), V(u0, y1)]);
    for (const h of holes) { const a = Math.max(h.u0, u0 + 1), b = Math.min(h.u1, u1 - 1); if (b > a + 1) s.holes.push(new THREE.Path([V(a, h.v0), V(a, h.v1), V(b, h.v1), V(b, h.v0)])); }
    const geo = new THREE.ShapeGeometry(s), cm = (WALLS[F.f] || WALLS.paint).cm, p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { geo.attributes.uv.setXY(k, (p.getX(k) + along) / cm, p.getY(k) * 100 / cm); const q = P(p.getX(k), off, p.getY(k)); p.setXYZ(k, q.x, q.y, q.z); }
    put(faceUp(geo, nrm), wallMat(F));
  };
  const nl = new V3(n[0], 0, n[1]);
  side(...info.left, info.hl, nl, finishOf(w, 'sl')); side(...info.right, -info.hr, nl.clone().negate(), finishOf(w, 'sr'));
  put(flat(info.poly, y1), M('#3c3d40', { r: 0.8 }));
  const quad = (v, nrm) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap((q) => [q.x, q.y, q.z]), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); put(faceUp(geo, nrm), col); };
  // 다른 벽에 닿지 않은 끝 마구리
  for (const [c, e] of [[info.capA, -1], [info.capB, 1]]) if (c) { const q = c.map((v) => [v[0] / 100, v[1] / 100]); quad([new V3(q[0][0], 0, q[0][1]), new V3(q[1][0], 0, q[1][1]), new V3(q[1][0], y1, q[1][1]), new V3(q[0][0], y1, q[0][1])], new V3(d[0] * e, 0, d[1] * e)); }
  // 구멍 안쪽 면(문틀·창틀 자리)
  for (const h of holes) {
    const c = (u, s, y) => P(u, s ? info.hl : -info.hr, y), D = new V3(d[0], 0, d[1]);
    quad([c(h.u0, 1, h.v0), c(h.u0, 0, h.v0), c(h.u0, 0, h.v1), c(h.u0, 1, h.v1)], D); quad([c(h.u1, 1, h.v0), c(h.u1, 0, h.v0), c(h.u1, 0, h.v1), c(h.u1, 1, h.v1)], D.clone().negate());
    quad([c(h.u0, 1, h.v1), c(h.u0, 0, h.v1), c(h.u1, 0, h.v1), c(h.u1, 1, h.v1)], new V3(0, -1, 0));
    if (h.v0 > 0.01) quad([c(h.u0, 1, h.v0), c(h.u0, 0, h.v0), c(h.u1, 0, h.v0), c(h.u1, 1, h.v0)], new V3(0, 1, 0));
  }
}

// → { g, walls: [{ g, a, b }], doors: [{ x, z, r, k, leaves }], ceil, dispose() }
export function buildShell(p) {
  const g = new THREE.Group(), walls = [], doors = [], ceil = new THREE.Group(), G = wallGeo(p);
  const floors = new THREE.Group(); g.add(floors, ceil);
  for (const r of p.rooms) {
    const isle = p.rooms.some((o) => o !== r && p.rooms.indexOf(o) > p.rooms.indexOf(r) && inPoly(r.at, o.pts)) ? 0.004 : 0; // 큰 방 한가운데 따로 선 칸: 큰 방 바닥·천장과 같은 면이 되지 않게
    const geo = flat(r.pts, isle), uv = geo.attributes.uv, pos = geo.attributes.position, cm = FLOORS[r.floor].cm;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) * 100 / cm, -pos.getZ(k) * 100 / cm);
    const m = new THREE.Mesh(geo, floorMat(r.floor)); m.receiveShadow = true; floors.add(m);
    const c = new THREE.Mesh(flat(r.pts, CEIL / 100 - isle, false), ceilMat()); c.castShadow = c.receiveShadow = true; ceil.add(c);
  }
  // 3인칭에서 벽을 숨겼을 때 벽 두께만큼 비는 자리: 바닥 밑·천장 위 한 장과, 벽이 만나는 곳의 기둥(만난 벽 가운데 일부만 숨겼을 때만 보인다)
  const fill = M('#d9d4ca', { r: 0.9, t: '' }), all = [[0, 0], [W, 0], [W, H], [0, H]], posts = new Map(); floors.add(new THREE.Mesh(flat(all, -0.03), fill)); ceil.add(new THREE.Mesh(flat(all, CEIL / 100 + 0.03, false), fill));
  for (const [id, info] of G) {
    const ops = opensOf(p, id), raw = new THREE.Group();
    wallMesh(raw, info, ops); for (const k of ['sl', 'sr']) trims(raw, info, ops, k, sideRoom(p, info.w, k));
    const w = fuse(raw);
    for (const o of ops) {
      const pos = openPos(p, o, G), m = buildOpening(o, info.w.t); m.position.set(pos.c[0] / 100, 0, pos.c[1] / 100); m.rotation.y = -Math.atan2(info.d[1], info.d[0]); w.add(m);
      if (m.leaves?.length) doors.push({ x: pos.c[0] / 100, z: pos.c[1] / 100, k: 0, leaves: m.leaves, entry: o.type === 'door_front' });
    }
    g.add(w); walls.push({ g: w, a: info.w.a, b: info.w.b, src: info.w.src });
    for (const e of [info.w.a, info.w.b]) { const k = e.map(Math.round).join(); let q = posts.get(k); if (!q) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, CEIL / 100, 0.11), fill); m.position.set(e[0] / 100, CEIL / 200, e[1] / 100); m.visible = false; g.add(m); posts.set(k, q = { m, gs: [] }); } q.gs.push(w); }
  }
  if (Q.lambert) lambertize(g);
  return { g, walls, doors, posts: [...posts.values()], ceil, geo: G, dispose() { g.removeFromParent(); g.traverse((o) => o.geometry?.dispose()); } };
}
