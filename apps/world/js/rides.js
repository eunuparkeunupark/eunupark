// 놀이공원 기구(amuse.js 가 자리를 정해 부른다): 회전목마·바이킹·대관람차·자이로드롭. (롤러코스터·후룹라이드는 coaster.js)
// 사람이 탔을 때만 운행한다: amuse.js 가 기구마다 '세션 시작 시각 t0'(지금 탄 사람들 중 가장 먼저 탄 시각)을 넘겨 준다.
//   t0 == null 이면 멈춘 자세, now - t0 < B 초면 탑승 대기(멈춤), 그다음 RUN 초 운행, 끝나면 정확히 멈춘 자세로 돌아온다.
// 기구마다: { id, name, seats(자리 기준 Object3D: +z 앞, +y 위, 앉는 면), B, RUN, pose(now,t0), update(now,dt,cam,snd,riding,t0),
//             pick(taken,px,pz) → 자리 번호|null, exit(i) → {x,z,ry}, arms(i,now,t0) → 포즈 }
// Date.now() 로만 정하니 모두에게 같다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mk, plainKey, plainMat, fuse } from './gfx.js';
import { Q } from './quality.js';
import { NOW } from './daytime.js';
import { M, tex, glowTex } from './bkit.js';
import { amLV } from './amlayout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const TAU = Math.PI * 2;
export const LOW = Q.tier === 'low' || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
export const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 세션 경과(초): null = 멈춤
export const elapsed = (now, t0) => (t0 == null ? null : (now - t0) / 1000);
// 운행 중 u(0..RUN) 또는 null
export const runU = (r, now, t0) => { const e = elapsed(now, t0); return e == null || e < r.B || e > r.B + r.RUN ? null : e - r.B; };
// 정수 바퀴 회전: 가속 ta 초 → 일정 → 감속 ta 초, 끝나면 정확히 k 바퀴
export function spinAngle(u, RUN, ta, k) {
  if (u == null) return 0;
  const w = (k * TAU) / (RUN - ta);
  if (u < ta) return (w * u * u) / (2 * ta);
  if (u < RUN - ta) return w * (ta / 2 + u - ta);
  const r = RUN - u; return w * (RUN - ta) - (w * r * r) / (2 * ta);
}

// Object3D 의 position·rotation·scale 은 읽기 전용이라 copy 로 넣는다
export function put(o, props) {
  for (const k in props) {
    const v = props[k];
    if (o[k] && typeof o[k].copy === 'function' && v && typeof v === 'object') o[k].copy(v);
    else o[k] = v;
  }
  return o;
}
// 두 점을 잇는 막대
export function rod(p, a, b, r, m, seg = 10) {
  const d = b.clone().sub(a), o = mk(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); p.add(o); return o;
}
export const seatAnchor = (parent, x, y, z, yaw = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = yaw; parent.add(o); return o; };
// 빛나는 점 묶음(전구): 밤에 opacity 를 올린다
let glowT = null; const GLOW = () => (glowT ||= glowTex());
export function bulbs(list, size, color = '#ffd98a') {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(list.length * 3);
  list.forEach((q, i) => { pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: GLOW(), size, color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.renderOrder = 5; p.frustumCulled = false; return p;
}
export const nightK = () => 0.3 + 0.7 * NOW.lamp;
// 웹 글꼴이 늦게 오면 다시 그린다
export function fontTex(w, h, draw, font = '700 100px Outfit') {
  const t = tex(w, h, draw);
  if (document.fonts) Promise.resolve(window.__fonts).then(() => document.fonts.load(font)).then(() => { const c = t.image, x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; }).catch(() => {});
  return t;
}
// 그룹 안 메시를 재질별로 하나씩 합친다(움직이는 기구 부품의 그리기 횟수 줄이기). 돌려줌: 새 그룹
export function mergeGroup(g, name) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), by = new Map();
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const pk = Q.lambert ? plainKey(o.material) : null, mt = pk ? plainMat(pk, o.material) : o.material; // 무늬 없는 단색은 색을 정점으로 옮겨 한 재질로(회전목마 말 24마리 등 그리기 호출이 준다)
    const k = mt.uuid + (pk && o.castShadow && Q.shadow ? 'c' : ''); if (!by.has(k)) by.set(k, { m: mt, list: [], cast: o.castShadow });
    by.get(k).list.push({ g: o.geometry, m: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), c: pk ? o.material.color : null });
  });
  const out = new THREE.Group(); out.name = name || g.name;
  for (const { m, list, cast } of by.values()) { const mm = new THREE.Mesh(fuse(list, { uv: !list[0].c }), m); mm.castShadow = cast; mm.receiveShadow = true; out.add(mm); }
  // 여러 재질 메시(원판 등)는 그대로 옮긴다
  const multi = []; g.traverse((o) => { if (o.isMesh && Array.isArray(o.material)) multi.push(o); });
  for (const o of multi) { const c = o.clone(); c.matrix.multiplyMatrices(inv, o.matrixWorld); c.matrix.decompose(c.position, c.quaternion, c.scale); out.add(c); }
  return out;
}
// 같은 모양(mergeGroup 결과 proto)을 여러 '자리 물체'(holder)에 InstancedMesh 로 그린다: 재질마다 그리기 호출 1번
// (열차 칸·하네스·곤돌라·통나무 배가 칸마다 메시 열몇 개였다). holder 는 예전처럼 움직이고(탄 사람 자리 앵커도 붙음)
// sync() 가 holder 의 자리를 인스턴스 행렬로 옮긴다. holder 나 그 위 그룹이 숨겨지면(놀이공원 거리 숨기기) 0 크기로
const _z0 = new THREE.Vector3(0, 0, 0), _im = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
export class Instancer {
  constructor(name) { this.name = name; this.sets = new Map(); this.meshes = []; this.parent = null; }
  add(proto, holder) { if (!this.sets.has(proto)) this.sets.set(proto, []); this.sets.get(proto).push(holder); return holder; }
  build(parent) {
    this.parent = parent;
    for (const [proto, hs] of this.sets) {
      proto.updateMatrixWorld(true);
      proto.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, hs.length);
        im.castShadow = o.castShadow; im.receiveShadow = o.receiveShadow; im.name = this.name; im.userData.noCull = true;
        im.userData.local = o.matrixWorld.clone(); im.userData.hs = hs; this.meshes.push(im); parent.add(im);
      });
    }
    this.sync(); return this;
  }
  sync() {
    const P = this.parent; if (!P) return;
    P.updateWorldMatrix(true, false); _inv.copy(P.matrixWorld).invert();
    for (const im of this.meshes) {
      const hs = im.userData.hs, L = im.userData.local;
      for (let i = 0; i < hs.length; i++) {
        const h = hs[i];
        h.updateWorldMatrix(true, false); _im.multiplyMatrices(_inv, h.matrixWorld).multiply(L);
        if (!shown(h)) _im.scale(_z0); // 숨김: 자리는 두고 0 크기(경계 구가 원점까지 커지지 않게)
        im.setMatrixAt(i, _im);
      }
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    }
  }
}
// 막대 여러 개를 인스턴스 하나로(받침 기둥·격자)
export class Rods {
  constructor(mat, seg = 8) { this.mat = mat; this.seg = seg; this.list = []; }
  add(a, b, r) { this.list.push([a.clone(), b.clone(), r]); return this; }
  build(scene, name = 'rods', shadow = true, still = false) {
    const g = new THREE.CylinderGeometry(1, 1, 1, this.seg); g.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(g, this.mat, Math.max(1, this.list.length)), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), d = V(0, 0, 0);
    this.list.forEach(([a, b, r], i) => { d.subVectors(b, a); const L = d.length(); q.setFromUnitVectors(UP, d.normalize()); s.set(r, L, r); mt.compose(a, q, s); im.setMatrixAt(i, mt); });
    im.count = this.list.length; im.castShadow = shadow; im.receiveShadow = true; im.name = name; if (still) { im.userData.still = true; im.userData.far = Q.fogFar; } im.computeBoundingSphere(); scene.add(im); return im;
  }
}

// 공용 재질
const MT = {};
export const mats = () => (MT.black ||= M('#1b1c1f', { rough: 0.45, metal: 0.55 }), MT.red ||= M('#cc0000', { rough: 0.42, metal: 0.25 }), MT.white ||= M('#f4f2ec', { rough: 0.5 }),
  MT.gold ||= M('#d6a63a', { rough: 0.3, metal: 0.85 }), MT.steel ||= M('#9aa1a7', { rough: 0.35, metal: 0.8 }), MT.seat ||= M('#26282c', { rough: 0.55 }),
  MT.conc ||= M('#bdb7ab', { rough: 0.9 }), MT.deck ||= M('#8a8f96', { rough: 0.75, metal: 0.3 }), MT.yellow ||= M('#f1c232', { rough: 0.45 }),
  MT.blue ||= M('#0b5394', { rough: 0.45, metal: 0.2 }), MT.glass ||= M('#cfe8ff', { rough: 0.05, metal: 0.1, transparent: true, opacity: 0.28 }),
  MT.pad ||= M('#111214', { rough: 0.8 }), MT.harness ||= M('#f1c232', { rough: 0.4, metal: 0.2 }), MT);

// 버킷 의자(앞 +z, 앉는 면 y 0): 좌판·등받이·머리 받침·양옆 날개 + 위에서 내려오는 어깨 하네스(돌려줌: { g, harness })
// harness.rotation.x: 0 = 내려옴(잠김), OPEN = 올라감(열림)
export function bucketSeat(parent, m, { foot = true, body = null } = {}) {
  const g = new THREE.Group(), sm2 = body || m.seat;
  g.add(put(mk(new THREE.BoxGeometry(0.52, 0.12, 0.5), sm2), { position: V(0, -0.06, 0.02) }));
  g.add(put(mk(new THREE.BoxGeometry(0.52, 0.92, 0.12), sm2), { position: V(0, 0.42, -0.25), rotation: new THREE.Euler(-0.1, 0, 0) }));
  g.add(put(mk(new THREE.BoxGeometry(0.34, 0.3, 0.16), m.pad), { position: V(0, 1.02, -0.27), rotation: new THREE.Euler(-0.1, 0, 0) }));
  for (const s of [-1, 1]) g.add(put(mk(new THREE.BoxGeometry(0.07, 0.5, 0.42), sm2), { position: V(s * 0.27, 0.16, -0.05) }));
  if (foot) { g.add(put(mk(new THREE.BoxGeometry(0.46, 0.04, 0.24), m.steel), { position: V(0, -0.5, 0.38) })); g.add(put(mk(new THREE.BoxGeometry(0.06, 0.45, 0.06), m.steel), { position: V(0, -0.28, 0.27) })); }
  const h = new THREE.Group(); h.position.set(0, 0.96, -0.2); g.add(h);
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.16, 0, 0), V(s * 0.19, -0.04, 0.2), V(s * 0.17, -0.3, 0.33), V(s * 0.08, -0.72, 0.32)]);
    h.add(mk(new THREE.TubeGeometry(c, 10, 0.055, 6), m.harness));
  }
  h.add(put(mk(new THREE.BoxGeometry(0.3, 0.14, 0.16), m.pad), { position: V(0, -0.78, 0.3) }));
  h.add(put(mk(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8), m.steel), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  parent.add(g); return { g, harness: h };
}
// 하네스 잠김 정도(0 열림 ~ 1 잠김): 탑승 대기 끝 3초 전에 내려오고, 운행이 끝나면 올라간다
export function harnessK(r, now, t0) {
  const e = elapsed(now, t0); if (e == null) return 0;
  return Math.min(sm(r.B - 3, r.B - 1.5, e), 1 - sm(r.B + r.RUN + 0.2, r.B + r.RUN + 1.5, e));
}
export const OPEN = -2.1;

function nearest(seats, taken, px, pz) {
  let best = null, bd = 1e9; const p = new THREE.Vector3();
  seats.forEach((s, i) => { if (taken(i)) return; amLV(s.getWorldPosition(p)); const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = i; } });
  return best;
}

// ──────────────── 회전목마 ────────────────
// 두 줄 말 24 + 마차 2, 거울 기둥·그림 판 두른 지붕·전구·크랭크 봉. 탑승 10초 → 48초 동안 세 바퀴(천천히 출발·정지), 말이 오르내림.
function horseModel(m, body, mane, saddle) {
  const g = new THREE.Group();
  const torso = mk(new THREE.CapsuleGeometry(0.24, 0.62, 6, 12), body); torso.rotation.x = Math.PI / 2; torso.position.set(0, 1.0, 0); torso.scale.set(0.92, 1, 1.05); g.add(torso);
  const chest = mk(new THREE.SphereGeometry(0.27, 12, 10), body); chest.position.set(0, 1.04, 0.32); g.add(chest);
  const rump = mk(new THREE.SphereGeometry(0.26, 12, 10), body); rump.position.set(0, 1.02, -0.36); g.add(rump);
  const neck = mk(new THREE.CylinderGeometry(0.11, 0.17, 0.62, 10), body); neck.position.set(0, 1.36, 0.5); neck.rotation.x = 0.62; g.add(neck);
  const head = mk(new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), body); head.position.set(0, 1.58, 0.74); head.rotation.x = 1.95; g.add(head);
  const muzzle = mk(new THREE.SphereGeometry(0.105, 10, 8), body); muzzle.position.set(0, 1.47, 0.9); g.add(muzzle);
  for (const sx of [-0.06, 0.06]) { const e = mk(new THREE.ConeGeometry(0.035, 0.13, 6), body); e.position.set(sx, 1.78, 0.62); e.rotation.x = -0.3; g.add(e); }
  for (const sx of [-0.09, 0.09]) { const e = mk(new THREE.SphereGeometry(0.025, 8, 6), m.black); e.position.set(sx, 1.63, 0.79); g.add(e); }
  const mn = mk(new THREE.BoxGeometry(0.06, 0.14, 0.62), mane); mn.position.set(0, 1.5, 0.48); mn.rotation.x = 0.62; g.add(mn);
  const tail = mk(new THREE.ConeGeometry(0.09, 0.55, 8), mane); tail.position.set(0, 0.92, -0.62); tail.rotation.x = -2.3; g.add(tail);
  const leg = (x, z, a1, a2) => {
    const u = mk(new THREE.CylinderGeometry(0.05, 0.065, 0.36, 8), body); u.position.set(x, 0.8, z); u.rotation.x = a1; g.add(u);
    const kn = V(x, 0.8 - Math.cos(a1) * 0.18, z - Math.sin(a1) * 0.18);
    const l = mk(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 8), body); l.position.set(x, kn.y - Math.cos(a2) * 0.17, kn.z - Math.sin(a2) * 0.17); l.rotation.x = a2; g.add(l);
    const h = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), m.gold); h.position.set(x, kn.y - Math.cos(a2) * 0.34, kn.z - Math.sin(a2) * 0.34); h.rotation.x = a2; g.add(h); };
  leg(-0.12, 0.3, -0.9, 0.6); leg(0.12, 0.3, -0.5, 0.9); leg(-0.12, -0.32, 0.7, 0.3); leg(0.12, -0.32, 0.45, 0.15);
  const sd = mk(new THREE.CylinderGeometry(0.3, 0.3, 0.42, 16, 1, false, -Math.PI / 2, Math.PI), saddle); sd.rotation.x = Math.PI / 2; sd.position.set(0, 1.04, -0.02); sd.scale.set(0.9, 1, 0.32); g.add(sd);
  const blanket = mk(new THREE.BoxGeometry(0.54, 0.03, 0.52), saddle); blanket.position.set(0, 1.2, -0.02); g.add(blanket);
  for (const sx of [-0.28, 0.28]) { const fr = mk(new THREE.BoxGeometry(0.02, 0.16, 0.5), m.gold); fr.position.set(sx, 1.12, -0.02); g.add(fr); }
  const strap = mk(new THREE.TorusGeometry(0.12, 0.015, 6, 14), m.gold); strap.position.set(0, 1.54, 0.8); strap.rotation.y = Math.PI / 2; g.add(strap);
  for (const sx of [-0.27, 0.27]) { const st = mk(new THREE.TorusGeometry(0.05, 0.012, 6, 10), m.gold); st.position.set(sx, 0.86, 0); st.rotation.y = Math.PI / 2; g.add(st); }
  return g;
}
function chariotModel(m) {
  const g = new THREE.Group(), body = M('#7a1f2b', { rough: 0.4 }), trim = m.gold;
  const sh = new THREE.Shape(); sh.moveTo(-0.7, 0); sh.lineTo(0.7, 0); sh.quadraticCurveTo(0.95, 0.5, 0.75, 1.15); sh.lineTo(0.45, 0.62); sh.lineTo(-0.45, 0.62); sh.lineTo(-0.75, 1.3); sh.quadraticCurveTo(-1.0, 0.6, -0.7, 0);
  const sideG = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false, curveSegments: 10 }); sideG.rotateY(Math.PI / 2);
  for (const s of [-0.62, 0.62]) { const o = mk(sideG, body); o.position.set(s - 0.04, 0.05, 0); g.add(o); const t = mk(new THREE.TorusGeometry(0.25, 0.03, 6, 16), trim); t.position.set(s + (s > 0 ? 0.06 : -0.06), 0.45, 0.1); t.rotation.y = Math.PI / 2; g.add(t); }
  g.add(put(mk(new THREE.BoxGeometry(1.24, 0.1, 1.5), body), { position: V(0, 0.08, 0) }));
  g.add(put(mk(new THREE.BoxGeometry(1.2, 0.12, 0.5), M('#e7c97a', { rough: 0.5 })), { position: V(0, 0.5, -0.25) }));
  g.add(put(mk(new THREE.BoxGeometry(1.2, 0.8, 0.12), body), { position: V(0, 0.9, -0.55) }));
  g.add(put(mk(new THREE.BoxGeometry(1.26, 0.06, 0.16), trim), { position: V(0, 1.32, -0.55) }));
  const neck = new THREE.CatmullRomCurve3([V(0, 0.5, 0.7), V(0, 1.0, 0.95), V(0, 1.45, 0.8), V(0, 1.55, 0.55)]);
  g.add(mk(new THREE.TubeGeometry(neck, 14, 0.09, 8), m.white)); g.add(put(mk(new THREE.SphereGeometry(0.14, 12, 10), m.white), { position: V(0, 1.58, 0.52) }));
  g.add(put(mk(new THREE.ConeGeometry(0.05, 0.2, 8), M('#e69138')), { position: V(0, 1.55, 0.4), rotation: new THREE.Euler(-Math.PI / 2, 0, 0) }));
  return g;
}
export function* carousel(add, scene, cx, cz) {
  const m = mats(), live = new THREE.Group(); live.name = 'live-carousel'; live.position.set(cx, 0, cz); scene.add(live);
  const R = 9, H = 0.6, ROOF = 6.2;
  const st = new THREE.Group(); st.position.set(cx, 0, cz); add(st);
  st.add(put(mk(new THREE.CylinderGeometry(R + 0.6, R + 0.8, 0.32, 56), m.conc), { position: V(0, 0.16, 0) }));
  let prev = null; // 바깥 놋쇠 난간: 북쪽(탑승 원 쪽)만 비움
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU; if (Math.cos(a) < -0.97) { prev = null; continue; } const p = V(Math.sin(a) * (R + 1.7), 0, Math.cos(a) * (R + 1.7)); st.add(put(mk(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), m.gold), { position: V(p.x, 0.5, p.z) })); st.add(put(mk(new THREE.SphereGeometry(0.08, 8, 6), m.gold), { position: V(p.x, 1.02, p.z) })); if (prev) rod(st, V(prev.x, 0.95, prev.z), V(p.x, 0.95, p.z), 0.035, m.gold, 6); prev = p; yield; } yield;
  const rot = new THREE.Group();
  const floorTex = tex(512, 512, (x, w) => { x.fillStyle = '#7a4b2a'; x.fillRect(0, 0, w, w); x.translate(w / 2, w / 2); for (let i = 0; i < 48; i++) { x.rotate(TAU / 48); x.fillStyle = i % 2 ? '#8a5732' : '#6e4224'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w / 2, -w / 2 * Math.tan(TAU / 96)); x.lineTo(w / 2, w / 2 * Math.tan(TAU / 96)); x.fill(); } x.strokeStyle = '#d6a63a'; x.lineWidth = 6; for (const r of [60, 150, 245]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); } }); yield;
  live.add(put(mk(new THREE.CylinderGeometry(R, R, H - 0.3, 64), [M('#e7c97a', { rough: 0.5 }), M('#fff', { map: floorTex, rough: 0.6 }), M('#7a4b2a')]), { position: V(0, 0.3 + (H - 0.3) / 2, 0) }));
  const skirt = tex(1024, 64, (x, w, h) => { x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { x.fillStyle = '#ffe599'; x.beginPath(); x.arc((i + 0.5) * w / 32, h / 2, 12, 0, TAU); x.fill(); } });
  rot.add(put(mk(new THREE.CylinderGeometry(R + 0.02, R + 0.02, H - 0.3, 64, 1, true), M('#fff', { map: skirt, rough: 0.5 })), { position: V(0, 0.3 + (H - 0.3) / 2, 0) })); yield;
  const mirror = tex(256, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#e9f3ff'); g.addColorStop(0.5, '#9fb7cf'); g.addColorStop(1, '#f6fbff'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = '#d6a63a'; x.lineWidth = 18; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 4; x.strokeRect(40, 40, w - 80, h - 80); });
  rot.add(put(mk(new THREE.CylinderGeometry(2.3, 2.5, ROOF - H, 12), M('#fff', { map: mirror, rough: 0.08, metal: 0.85 })), { position: V(0, H + (ROOF - H) / 2, 0) })); yield;
  for (const y of [H + 0.15, ROOF - 0.15, H + (ROOF - H) / 2]) { rot.add(put(mk(new THREE.CylinderGeometry(2.55, 2.55, 0.18, 12), m.gold), { position: V(0, y, 0) })); yield; } yield;
  const stripes = tex(512, 64, (x, w, h) => { for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#cc0000'; x.fillRect(i * w / 24, 0, w / 24 + 1, h); } });
  rot.add(put(mk(new THREE.ConeGeometry(R + 0.7, 3.0, 24, 1, true), M('#fff', { map: stripes, rough: 0.55, side: THREE.DoubleSide })), { position: V(0, ROOF + 1.9, 0) }));
  rot.add(put(mk(new THREE.CircleGeometry(R + 0.65, 24), M('#2a3d6b', { rough: 0.7, side: THREE.DoubleSide })), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, ROOF + 0.4, 0) })); yield;
  const boards = tex(1024, 128, (x, w, h) => { x.fillStyle = '#1f3b70'; x.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { const px = i * w / 12; x.strokeStyle = '#d6a63a'; x.lineWidth = 6; x.strokeRect(px + 6, 8, w / 12 - 12, h - 16); x.fillStyle = ['#ffe599', '#ff9ec4', '#b8e2ff'][i % 3]; x.beginPath(); x.ellipse(px + w / 24, h / 2, 22, 30, 0, 0, TAU); x.fill(); x.fillStyle = '#d6a63a'; x.beginPath(); x.arc(px + w / 24, h / 2, 9, 0, TAU); x.fill(); } });
  rot.add(put(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.7, R + 0.7, 1.0, 48, 1, true), M('#fff', { map: boards, rough: 0.5 })), { position: V(0, ROOF + 0.4, 0) })); yield;
  for (const y of [ROOF + 0.92, ROOF - 0.1]) { rot.add(put(mk(new THREE.TorusGeometry(R + 0.72, 0.07, 6, 64), m.gold), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, y, 0) })); yield; } yield;
  const val = tex(1024, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h * 0.55); for (let i = 0; i < 24; i++) { x.beginPath(); x.arc((i + 0.5) * w / 24, h * 0.55, w / 48, 0, Math.PI); x.fill(); } x.fillStyle = '#ffe599'; x.fillRect(0, h * 0.08, w, 6); x.fillRect(0, h * 0.42, w, 6); });
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.72, R + 0.72, 0.8, 48, 1, true), M('#fff', { map: val, side: THREE.DoubleSide })); valance.material.alphaTest = 0.5; yield; valance.position.y = ROOF - 0.5; rot.add(valance);
  rot.add(put(mk(new THREE.CylinderGeometry(0.55, 0.75, 0.9, 12), m.gold), { position: V(0, ROOF + 3.5, 0) }));
  rot.add(put(mk(new THREE.SphereGeometry(0.4, 12, 10), m.gold), { position: V(0, ROOF + 4.2, 0) }));
  const per = [14, 12], radii = [7.3, 5.0];
  for (const [ri, r] of radii.entries()) for (let k = 0; k < per[ri]; k++) { const a = ((k + ri * 0.5) / per[ri]) * TAU; rod(rot, V(Math.sin(a) * 2.6, ROOF - 0.45, Math.cos(a) * 2.6), V(Math.sin(a) * r, ROOF - 0.45, Math.cos(a) * r), 0.045, m.gold, 6); } yield;
  live.add(mergeGroup(rot, 'live-carousel-body'));
  const bl = [], nb = LOW ? 40 : 80;
  for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; bl.push(V(Math.sin(a) * (R + 0.78), ROOF + 0.92, Math.cos(a) * (R + 0.78)), V(Math.sin(a) * (R + 0.78), ROOF - 0.1, Math.cos(a) * (R + 0.78))); yield; } yield;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; for (let j = 1; j < (LOW ? 4 : 8); j++) { const f = j / (LOW ? 4 : 8); bl.push(V(Math.sin(a) * (R + 0.7) * (1 - f), ROOF + 0.45 + 3 * f, Math.cos(a) * (R + 0.7) * (1 - f))); } yield; } yield;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; bl.push(V(Math.sin(a) * 2.6, ROOF - 0.3, Math.cos(a) * 2.6)); yield; } yield;
  const lights = bulbs(bl, 0.55); live.add(lights);
  const bodies = [M('#fbf8f2', { rough: 0.35 }), M('#3b2a20', { rough: 0.4 }), M('#d9c3a0', { rough: 0.4 }), M('#9a6a44', { rough: 0.4 })];
  const manes = [M('#d6a63a', { rough: 0.4, metal: 0.6 }), M('#f4f2ec', { rough: 0.5 })];
  const saddles = [M('#cc0000', { rough: 0.45 }), M('#0b5394', { rough: 0.45 }), M('#6aa84f', { rough: 0.45 }), M('#674ea7', { rough: 0.45 })];
  const horses = [], seats = [], protoH = [];
  const horseOf = (i) => { const key = i % 16; if (!protoH[key]) protoH[key] = mergeGroup(horseModel(m, bodies[key % 4], manes[key % 2], saddles[(key >> 2) % 4]), 'horse'); return protoH[key].clone(); };
  const poleM = M('#e8d08a', { rough: 0.2, metal: 0.9 }), poles = new THREE.Group(); yield; // 봉 24개는 메시 하나로
  for (const [ri, r] of radii.entries()) for (let k = 0; k < per[ri]; k++) {
    const a = ((k + ri * 0.5) / per[ri]) * TAU, i = horses.length;
    if (ri === 1 && (k === 0 || k === 6)) {
      const c = mergeGroup(chariotModel(m), 'chariot'); c.position.set(Math.sin(a) * r, H, Math.cos(a) * r); c.rotation.y = a + Math.PI / 2; live.add(c);
      for (const sx of [-0.3, 0.3]) seats.push(seatAnchor(c, sx, 0.56, -0.2, 0));
      horses.push({ g: null }); continue;
    }
    const pole = mk(new THREE.CylinderGeometry(0.04, 0.04, ROOF - H, 8), poleM); pole.position.set(Math.sin(a) * r, H + (ROOF - H) / 2, Math.cos(a) * r); poles.add(pole);
    const h = horseOf(i); h.position.set(Math.sin(a) * r, H, Math.cos(a) * r); h.rotation.y = a + Math.PI / 2; live.add(h);
    horses.push({ g: h, ph: (k % 2) * Math.PI });
    seats.push(seatAnchor(h, 0, 1.22, -0.04, 0));
  }
  live.add(mergeGroup(poles, 'live-carousel-poles')); yield;
  let lastBeat = -1;
  const out = {
    id: 'ca', name: '회전목마', seats, center: { x: cx, z: cz }, R, B: 10, RUN: 48,
    pose(now, t0) {
      const u = runU(out, now, t0); live.rotation.y = spinAngle(u, out.RUN, 5, 3);
      const k = u == null ? 0 : sm(0, 4, u) * (1 - sm(out.RUN - 4, out.RUN, u)), t = now / 1000;
      for (const h of horses) if (h.g) h.g.position.y = H + 0.18 + Math.sin(t * 2.4 + h.ph) * 0.22 * k;
    },
    update(now, dt, cam, snd, riding, t0) {
      lights.material.opacity = 0.4 + 0.6 * NOW.lamp;
      const u = runU(out, now, t0), d = Math.hypot(cam.x - cx, cam.z - cz);
      if (u != null && d < 45 && snd?.musicBox) { const beat = Math.floor(now / 1000 / 0.42); if (beat !== lastBeat) { lastBeat = beat; snd.musicBox(cx, 3, cz, beat); } }
    },
    pick: (taken, px, pz) => nearest(seats, taken, px, pz),
    exit(i) { const p = new THREE.Vector3(); amLV(seats[i].getWorldPosition(p)); const a = Math.atan2(p.x - cx, p.z - cz); return { x: cx + Math.sin(a) * (R + 2.6), z: cz + Math.cos(a) * (R + 2.6), ry: a }; },
    arms: () => 'ride',
  };
  return out;
}

// ──────────────── 바이킹 ────────────────
// 검은 A자 틀에 매단 큰 배(1.4배): 판재 선체·방패·노·용머리·꼬리, 줄마다 내려오는 랩바. 탑승 15초 → 50초 흔들기(최대 80°) → 멈춤.
// 테이퍼 관: 곡선을 따라 반지름이 r(f) 로 변하는 관(용 목·꼬리·뿔)
function taper(curve, seg, rad, rf) {
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = rf(i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); return g;
}
// 바이킹 흔들기 프로그램(운행 u초 → 각도, 펼친 각이라 360° 를 넘어도 이어짐): 점점 크게 흔들다(149°) → 꼭대기를 넘어 한 바퀴
// → 크게 한 번 되돌아 → 두 바퀴 연속 → 잦아들며 제자리(6π). 꼭짓점 사이 각속도 = √(sin 포락선) × (2.4 + cos θ)/3.4
// (끝에서 멈추고, 바닥에서 가장 빠르고, 꼭대기에서 살짝 느려져 매달리는 느낌), 최고 1.45 rad/s(바닥에서 자리 약 34 m/s).
const VK_SEG = [0.9, -1.6, 2.2, -2.6, 2 * Math.PI + 2.4, 2 * Math.PI - 2.2, 6 * Math.PI + 2.2, 6 * Math.PI - 1.6, 6 * Math.PI + 0.8, 6 * Math.PI];
const VK = (() => {
  const segs = []; let t = 0.6, a0 = 0; const N = 240;
  for (const a1 of VK_SEG) {
    const d = a1 - a0, ws = [];
    for (let i = 0; i <= N; i++) { const f = i / N; ws.push(Math.sqrt(Math.max(1e-6, Math.sin(Math.PI * f))) * (2.4 + Math.cos(a0 + d * f)) / 3.4); }
    const k = Math.min(1.45, 0.6 + 0.4 * Math.abs(d)) / Math.max(...ws), tt = new Float32Array(N + 1);
    for (let i = 1; i <= N; i++) tt[i] = tt[i - 1] + Math.abs(d) / N / (k * Math.max(0.02, (ws[i] + ws[i - 1]) / 2));
    segs.push({ t0: t, a0, d, tt }); t += tt[N]; a0 = a1;
  }
  return { segs, end: t };
})();
export const VK_RUN = VK.end + 0.8;
export function vikingAngle(u) {
  if (u == null || u <= 0.6) return 0;
  for (const g of VK.segs) {
    const tt = g.tt, N = tt.length - 1, e = u - g.t0; if (e > tt[N]) continue;
    let lo = 0, hi = N; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tt[mid] <= e) lo = mid; else hi = mid; }
    const f = (lo + (e - tt[lo]) / Math.max(1e-6, tt[hi] - tt[lo])) / N; return g.a0 + g.d * f;
  }
  return VK_SEG[VK_SEG.length - 1];
}
export function* viking(add, scene, cx, cz) {
  // 2.3배 크기 용 배: 축 27.6m, 배 바닥이 땅 바로 위, 남쪽 승강장(높이 3.6m)에 계단으로 올라가 배 옆에서 Shift.
  // 흔들기는 vikingAngle: 149°까지 → 한 바퀴 → 두 바퀴. 다리는 배 날개 밖(축에서 z ±4, 땅에서 ±5.2)으로 벌려 돌아도 안 닿음.
  const m = mats(), K = 2.3, PYu = 12, PY = PYu * K;
  const fr = new THREE.Group(); fr.position.set(cx, 0, cz); fr.scale.setScalar(K); add(fr);
  for (const sz of [-4, 4]) {
    for (const sx of [-7.2, 7.2]) { rod(fr, V(sx, 0, sz * 1.3), V(0, PYu, sz), 0.32, m.black, 12); fr.add(put(mk(new THREE.BoxGeometry(1.4, 0.4, 1.4), m.conc), { position: V(sx, 0.2, sz * 1.3) })); } yield;
    for (const f of [0.3, 0.6]) { const y = PYu * f, w = 7.2 * (1 - f); rod(fr, V(-w, y, sz * (1.3 - 0.3 * f)), V(w, y, sz * (1.3 - 0.3 * f)), 0.14, m.black); } yield;
    fr.add(put(mk(new THREE.CylinderGeometry(0.75, 0.75, 0.9, 16), m.black), { position: V(0, PYu, sz), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  } yield;
  rod(fr, V(0, PYu, -4.5), V(0, PYu, 4.5), 0.28, m.steel, 14);
  // 승강장(세계 크기): 배 남쪽 z +7.0~9.6, 높이 3.6 + 남쪽 계단 + 바깥 난간(계단 자리만 비움) + 안쪽 낮은 난간
  { const dg = new THREE.Group(); dg.position.set(cx, 0, cz); add(dg); const DY = 3.6;
    dg.add(put(mk(new THREE.BoxGeometry(22, 0.3, 2.6), m.deck), { position: V(0, DY - 0.15, 8.3) }));
    for (const x of [-10.5, -5, 5, 10.5]) for (const z of [7.2, 9.4]) dg.add(put(mk(new THREE.BoxGeometry(0.3, DY - 0.3, 0.3), m.black), { position: V(x, (DY - 0.3) / 2, z) })); yield;
    for (let k = 0; k < 12; k++) { const h = DY * (1 - (k + 0.5) / 12); dg.add(put(mk(new THREE.BoxGeometry(4, 0.12, 0.55), m.conc), { position: V(0, h - 0.06, 9.6 + (k + 0.5) * (6.4 / 12)) })); dg.add(put(mk(new THREE.BoxGeometry(4, h - 0.12, 0.1), m.black), { position: V(0, (h - 0.12) / 2, 9.6 + (k + 1) * (6.4 / 12)) })); yield; } yield;
    for (const sx of [-2.05, 2.05]) { rod(dg, V(sx, DY + 1.0, 9.6), V(sx, 1.0, 16), 0.04, m.steel, 6); yield; } yield;
    for (const [x0, x1] of [[-11, -2.05], [2.05, 11]]) { rod(dg, V(x0, DY + 1.0, 9.6), V(x1, DY + 1.0, 9.6), 0.04, m.gold, 6); for (let x = x0; x <= x1 + 0.01; x += 1.5) rod(dg, V(x, DY, 9.6), V(x, DY + 1.0, 9.6), 0.025, m.gold, 5); yield; } yield;
    rod(dg, V(-11, DY + 0.75, 7.05), V(11, DY + 0.75, 7.05), 0.045, m.gold, 6); for (let x = -11; x <= 11.01; x += 2.2) { rod(dg, V(x, DY, 7.05), V(x, DY + 0.75, 7.05), 0.03, m.gold, 5); yield; } yield;
    for (const sx of [-11, 11]) { rod(dg, V(sx, DY + 1.0, 7.05), V(sx, DY + 1.0, 9.6), 0.04, m.gold, 6); yield; } yield;
  } yield;
  const ship = new THREE.Group(); const hullY = -11.4;
  const plank = tex(512, 256, (x, w, h) => { x.fillStyle = '#5e2f22'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 21) { x.fillStyle = `rgba(0,0,0,${0.2 + (y % 42 ? 0.05 : 0)})`; x.fillRect(0, y, w, 2); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(255,200,150,.06)'; x.fillRect((k * 97 + y * 3) % w, y + 4, 60, 3); } } for (let i = 0; i < 20; i++) { x.fillStyle = 'rgba(30,10,5,.5)'; x.beginPath(); x.arc((i * 61) % w, 10 + (i * 37) % h, 2, 0, TAU); x.fill(); } }, [2, 1]); yield;
  // 용 비늘: 반원 비늘을 엇갈려 그린 텍스처
  const scaleT = tex(256, 256, (x, w, h) => { x.fillStyle = '#1d4a2a'; x.fillRect(0, 0, w, h); for (let r = -1; r < 9; r++) for (let c = -1; c < 10; c++) { const sx = c * 32 + (r % 2 ? 16 : 0), sy = r * 30 + 6; const g = x.createRadialGradient(sx, sy + 4, 2, sx, sy + 8, 22); g.addColorStop(0, '#7cc77a'); g.addColorStop(0.6, '#2f7a3e'); g.addColorStop(1, '#173d22'); x.fillStyle = g; x.beginPath(); x.arc(sx, sy, 17, 0, Math.PI); x.closePath(); x.fill(); x.strokeStyle = 'rgba(8,25,12,.7)'; x.lineWidth = 2; x.stroke(); } }, [4, 2]); yield;
  const hullM = M('#fff', { map: plank, rough: 0.7 }), trim = M('#e2b04a', { rough: 0.3, metal: 0.7 }), dark = M('#3e2617', { rough: 0.8 });
  const drag = M('#fff', { map: scaleT, rough: 0.42, metal: 0.25 }), belly = M('#e3c873', { rough: 0.5 }), horn = M('#f3ead2', { rough: 0.35 }), mouth = M('#7a1010', { rough: 0.6 }), tooth = M('#fffbe8', { rough: 0.25 }), memb = M('#b8262a', { rough: 0.6, side: THREE.DoubleSide }), eyeM = M('#ffd21a', { emissive: '#ffb000', ei: 0.9, rough: 0.2 }), black = M('#111'); yield;
  const prof = new THREE.Shape();
  prof.moveTo(-7.6, 2.6); prof.quadraticCurveTo(-6.8, 0.2, -4.6, -0.25); prof.lineTo(4.6, -0.25); prof.quadraticCurveTo(6.8, 0.2, 7.6, 2.6); prof.lineTo(6.9, 2.75); prof.quadraticCurveTo(5.4, 1.1, 3.6, 1.05); prof.lineTo(-3.6, 1.05); prof.quadraticCurveTo(-5.4, 1.1, -6.9, 2.75); prof.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(prof, { depth: 3.6, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 3, curveSegments: 18 }); hullGeo.translate(0, 0, -1.8); yield;
  ship.add(put(mk(hullGeo, hullM), { position: V(0, hullY, 0) }));
  ship.add(put(mk(new THREE.BoxGeometry(7.6, 0.1, 3.5), dark), { position: V(0, hullY + 0.9, 0) }));
  // 용골: 배 밑을 따라 금 띠 + 비늘 띠
  { const kc = new THREE.CatmullRomCurve3([V(-7.3, hullY + 2.2, 0), V(-6.2, hullY + 0.2, 0), V(-4.4, hullY - 0.45, 0), V(4.4, hullY - 0.45, 0), V(6.2, hullY + 0.2, 0), V(7.3, hullY + 2.2, 0)]); ship.add(mk(new THREE.TubeGeometry(kc, 60, 0.18, 8), trim)); }
  for (const sz of [-1, 1]) {
    const lip = new THREE.Shape(); lip.moveTo(-6.95, 2.8); lip.quadraticCurveTo(-5.4, 1.15, -3.6, 1.1); lip.lineTo(3.6, 1.1); lip.quadraticCurveTo(5.4, 1.15, 6.95, 2.8); lip.lineTo(6.95, 3.0); lip.quadraticCurveTo(5.4, 1.35, 3.6, 1.3); lip.lineTo(-3.6, 1.3); lip.quadraticCurveTo(-5.4, 1.35, -6.95, 3.0); lip.closePath();
    ship.add(put(mk(new THREE.ExtrudeGeometry(lip, { depth: 0.12, bevelEnabled: false, curveSegments: 12 }), trim), { position: V(0, hullY + 0.55, sz * 2.05 - 0.06) }));
    // 옆구리 비늘 띠(용 몸통)
    const band = new THREE.Shape(); yield; band.moveTo(-6.6, 1.7); band.quadraticCurveTo(-5.2, -0.05, -3.6, -0.1); band.lineTo(3.6, -0.1); band.quadraticCurveTo(5.2, -0.05, 6.6, 1.7); band.lineTo(6.3, 2.1); band.quadraticCurveTo(5.0, 0.55, 3.6, 0.5); band.lineTo(-3.6, 0.5); band.quadraticCurveTo(-5.0, 0.55, -6.3, 2.1); band.closePath();
    ship.add(put(mk(new THREE.ExtrudeGeometry(band, { depth: 0.08, bevelEnabled: false, curveSegments: 12 }), drag), { position: V(0, hullY, sz * 2.0 - (sz < 0 ? 0.08 : 0)) }));
    for (let k = -3; k <= 3; k++) {
      const sh = mk(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 18), [m.red, trim, m.blue || dark][(k + 3) % 3]); sh.rotation.x = Math.PI / 2; sh.position.set(k * 1.05, hullY + 0.55, sz * 2.07); ship.add(sh);
      ship.add(put(mk(new THREE.SphereGeometry(0.11, 10, 8), trim), { position: V(k * 1.05, hullY + 0.55, sz * 2.13) }));
    } yield;
    ship.add(put(mk(new THREE.BoxGeometry(14, 0.07, 0.04), trim), { position: V(0, hullY - 0.05, sz * 2.08) }));
    // 날개: 손가락 뼈 셋 + 붉은 막, 배 옆구리에서 위·뒤로 펼침
    const wg = new THREE.Group(); wg.position.set(-0.6, hullY + 1.3, sz * 2.15); wg.rotation.set(sz * -0.25, 0, 0); ship.add(wg);
    const tips = [V(-1.6, 2.9, 0), V(-3.4, 2.3, 0), V(-4.6, 1.1, 0), V(-4.9, 0, 0)];
    const ws = new THREE.Shape(); ws.moveTo(1.2, 0); ws.lineTo(0.6, 2.2); ws.lineTo(tips[0].x, tips[0].y); ws.quadraticCurveTo(-2.2, 2.0, tips[1].x, tips[1].y); ws.quadraticCurveTo(-3.6, 1.3, tips[2].x, tips[2].y); yield; ws.quadraticCurveTo(-4.2, 0.4, tips[3].x, tips[3].y); ws.closePath();
    wg.add(put(mk(new THREE.ShapeGeometry(ws, 10), memb), { scale: V(1, 1, sz) }));
    rod(wg, V(1.2, 0, 0), V(0.6, 2.2, 0), 0.09, drag, 8);
    for (const t of tips) rod(wg, V(0.6, 2.2, 0), t, 0.06, drag, 6); yield;
    for (const t of tips) wg.add(put(mk(new THREE.ConeGeometry(0.07, 0.3, 6), horn), { position: t.clone(), rotation: new THREE.Euler(0, 0, Math.atan2(t.y - 2.2, t.x - 0.6) - Math.PI / 2) })); yield;
  } yield;
  for (const sz of [-2.55, 2.55]) for (const sx of [-4.3, 0, 4.3]) rod(ship, V(0, 0, sz), V(sx, hullY + 1.25, sz * 0.75), sx ? 0.16 : 0.22, m.black, 10); yield;
  const seats = [], benchM = M('#5a3a22', { rough: 0.7 }), cushion = M('#8b1a1a', { rough: 0.6 }), rowX = [-4.9, -3.1, -1.3, 1.3, 3.1, 4.9], bars = [];
  const live = new THREE.Group(); live.name = 'live-viking'; live.position.set(cx, PY, cz); live.scale.setScalar(K); scene.add(live);
  for (const rx of rowX) {
    const fy = hullY + 1.0 + Math.max(0, Math.abs(rx) - 1.3) * 0.32, face = rx < 0 ? Math.PI / 2 : -Math.PI / 2, sgn = rx < 0 ? 1 : -1;
    ship.add(put(mk(new THREE.BoxGeometry(0.6, 0.48, 3.3), benchM), { position: V(rx, fy + 0.2, 0) }));
    ship.add(put(mk(new THREE.BoxGeometry(0.12, 0.8, 3.3), benchM), { position: V(rx - sgn * 0.33, fy + 0.8, 0) }));
    for (const sz of [-1.2, -0.4, 0.4, 1.2]) { ship.add(put(mk(new THREE.BoxGeometry(0.5, 0.06, 0.62), cushion), { position: V(rx, fy + 0.47, sz) })); seats.push(seatAnchor(live, rx, fy + 0.5, sz, face)); } yield;
    const piv = new THREE.Group(); piv.position.set(rx + sgn * 0.15, fy + 1.15, 0); live.add(piv); // 랩바
    const bar = mk(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 10), m.gold); bar.rotation.x = Math.PI / 2; bar.position.set(sgn * 0.45, -0.45, 0); piv.add(bar);
    for (const sz of [-1.45, 1.45]) rod(piv, V(0, 0, sz), V(sgn * 0.45, -0.45, sz), 0.04, m.steel, 6); yield;
    piv.userData.sgn = sgn; bars.push(piv);
  } yield;
  // ── 용머리: 굵어지는 S 목 → 길쭉한 주둥이·벌린 턱·이빨·노란 눈·뒤로 휜 뿔·볏·수염
  const neckC = new THREE.CatmullRomCurve3([V(6.9, hullY + 2.2, 0), V(7.9, hullY + 3.2, 0), V(8.6, hullY + 4.6, 0), V(8.2, hullY + 5.9, 0), V(8.5, hullY + 6.6, 0)]);
  ship.add(mk(taper(neckC, 40, 14, (f) => 0.62 - f * 0.24), drag));
  { const bc = new THREE.CatmullRomCurve3(neckC.points.map((p) => p.clone().add(V(0.28, -0.05, 0)))); ship.add(mk(taper(bc, 40, 10, (f) => 0.42 - f * 0.17), belly)); }
  for (let k = 0; k < 11; k++) { const f = k / 11, p = neckC.getPointAt(f), tn = neckC.getTangentAt(f), n = V(-tn.y, tn.x, 0).negate(); const r = 0.62 - f * 0.24; ship.add(put(mk(new THREE.ConeGeometry(0.16 - f * 0.05, 0.6 - f * 0.15, 6), memb), { position: p.clone().addScaledVector(n, r + 0.18), rotation: new THREE.Euler(0, 0, Math.atan2(n.y, n.x) - Math.PI / 2) })); yield; } yield;
  const head = new THREE.Group(); head.position.set(8.7, hullY + 6.85, 0); head.rotation.z = -0.12; ship.add(head);
  head.add(put(mk(new THREE.SphereGeometry(0.62, 18, 14), drag), { scale: V(1.15, 0.85, 0.9) }));
  head.add(put(mk(new THREE.CylinderGeometry(0.3, 0.5, 1.5, 14), drag), { position: V(0.95, 0.02, 0), rotation: new THREE.Euler(0, 0, -Math.PI / 2), scale: V(1, 1, 0.85) }));
  head.add(put(mk(new THREE.SphereGeometry(0.34, 14, 10), drag), { position: V(1.68, 0.05, 0), scale: V(1, 0.75, 0.95) }));
  for (const sz of [-0.13, 0.13]) { head.add(put(mk(new THREE.SphereGeometry(0.06, 8, 6), black), { position: V(1.95, 0.14, sz) })); yield; } yield; // 콧구멍
  const jaw = new THREE.Group(); jaw.position.set(0.15, -0.3, 0); jaw.rotation.z = -0.42; head.add(jaw);
  jaw.add(put(mk(new THREE.CylinderGeometry(0.2, 0.36, 1.6, 12), drag), { position: V(0.85, -0.05, 0), rotation: new THREE.Euler(0, 0, -Math.PI / 2), scale: V(1, 1, 0.75) }));
  jaw.add(put(mk(new THREE.BoxGeometry(1.35, 0.06, 0.42), mouth), { position: V(0.8, 0.12, 0) }));
  head.add(put(mk(new THREE.BoxGeometry(1.4, 0.06, 0.5), mouth), { position: V(1.0, -0.26, 0) }));
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 6; k++) { const big = k === 4; head.add(put(mk(new THREE.ConeGeometry(big ? 0.07 : 0.045, big ? 0.34 : 0.17, 5), tooth), { position: V(0.45 + k * 0.25, -0.33 - (big ? 0.09 : 0), sz * (0.3 - k * 0.025)), rotation: new THREE.Euler(0, 0, Math.PI) })); jaw.add(put(mk(new THREE.ConeGeometry(big ? 0.065 : 0.04, big ? 0.3 : 0.15, 5), tooth), { position: V(0.35 + k * 0.24, 0.2 + (big ? 0.07 : 0), sz * (0.25 - k * 0.02)) })); } yield;
    // 눈: 노랗게 빛나는 눈알 + 세로 동공 + 튀어나온 눈썹 뼈
    head.add(put(mk(new THREE.SphereGeometry(0.17, 14, 10), eyeM), { position: V(0.42, 0.24, sz * 0.46) }));
    head.add(put(mk(new THREE.BoxGeometry(0.05, 0.22, 0.03), black), { position: V(0.5, 0.24, sz * 0.6) }));
    head.add(put(mk(new THREE.SphereGeometry(0.24, 12, 8), drag), { position: V(0.35, 0.42, sz * 0.4), scale: V(1.4, 0.5, 0.8), rotation: new THREE.Euler(0, 0, -0.25) }));
    // 뿔: 뒤로 휘며 가늘어짐
    const hc = new THREE.CatmullRomCurve3([V(0.05, 0.45, sz * 0.3), V(-0.6, 0.95, sz * 0.55), V(-1.45, 1.05, sz * 0.7), V(-2.0, 0.7, sz * 0.62)]); yield;
    head.add(mk(taper(hc, 16, 8, (f) => 0.17 * (1 - f) + 0.01), horn));
    const hc2 = new THREE.CatmullRomCurve3([V(0.25, 0.2, sz * 0.48), V(-0.3, 0.25, sz * 0.85), V(-0.8, 0.05, sz * 1.0)]);
    head.add(mk(taper(hc2, 10, 6, (f) => 0.08 * (1 - f) + 0.01), horn));
    // 볼 지느러미(막)
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-0.9, 0.5); fin.quadraticCurveTo(-0.7, 0.1, -1.1, -0.2); fin.quadraticCurveTo(-0.6, -0.25, -0.95, -0.6); fin.lineTo(0, -0.2); fin.closePath();
    head.add(put(mk(new THREE.ShapeGeometry(fin, 6), memb), { position: V(-0.25, 0.0, sz * 0.5), rotation: new THREE.Euler(0, sz * 0.45, 0) })); yield;
    // 수염: 주둥이에서 늘어지는 가는 관
    const wc = new THREE.CatmullRomCurve3([V(1.75, -0.02, sz * 0.25), V(1.9, -0.3, sz * 0.7), V(1.5, -0.75, sz * 1.0), V(1.0, -0.95, sz * 1.05), V(0.6, -0.75, sz * 1.15)]);
    head.add(mk(taper(wc, 20, 5, (f) => 0.04 * (1 - f) + 0.008), trim));
  } yield;
  for (let k = 0; k < 5; k++) { head.add(put(mk(new THREE.ConeGeometry(0.1, 0.42 - k * 0.04, 6), memb), { position: V(0.2 - k * 0.32, 0.6 - k * 0.04, 0), rotation: new THREE.Euler(0, 0, 0.5) })); yield; } yield;
  // ── 꼬리: 고물에서 말려 올라가며 가늘어지고 끝은 창 모양 지느러미
  const tailC = new THREE.CatmullRomCurve3([V(-6.9, hullY + 2.2, 0), V(-8.0, hullY + 3.4, 0), V(-8.4, hullY + 4.9, 0), V(-7.6, hullY + 5.8, 0), V(-6.8, hullY + 5.3, 0), V(-6.9, hullY + 4.5, 0), V(-7.5, hullY + 4.4, 0)]);
  ship.add(mk(taper(tailC, 60, 10, (f) => 0.55 * (1 - f) + 0.06), drag));
  for (let k = 1; k < 12; k++) { const f = k / 12, p = tailC.getPointAt(f), tn = tailC.getTangentAt(f), n = V(-tn.y, tn.x, 0); ship.add(put(mk(new THREE.ConeGeometry(0.13 * (1 - f) + 0.04, 0.45 * (1 - f) + 0.15, 6), memb), { position: p.clone().addScaledVector(n, 0.55 * (1 - f) + 0.12), rotation: new THREE.Euler(0, 0, Math.atan2(n.y, n.x) - Math.PI / 2) })); yield; } yield;
  { const e = tailC.getPointAt(1), sp = new THREE.Shape(); sp.moveTo(0, 0); sp.quadraticCurveTo(0.5, 0.5, 0, 1.1); sp.quadraticCurveTo(-0.5, 0.5, 0, 0); ship.add(put(mk(new THREE.ShapeGeometry(sp, 8), memb), { position: V(e.x, e.y, 0), rotation: new THREE.Euler(0, 0, 2.2) })); }
  live.add(mergeGroup(ship, 'live-viking-ship'));
  const bl = []; for (let i = 0; i < 22; i++) { const f = i / 21; for (const z of [2.15, -2.15]) bl.push(V(-7 + f * 14, hullY + 1.32 + Math.pow(Math.abs(f - 0.5) * 2, 2.2) * 1.5, z)); yield; } yield;
  const lights = bulbs(bl, 0.45, '#ffe7a8'); live.add(lights);
  const out = { id: 'vk', name: '바이킹', seats, center: { x: cx, z: cz }, B: 15, RUN: VK_RUN, K };
  const th = (now, t0) => vikingAngle(runU(out, now, t0));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  out.angle = th;
  let prevSide = 0, prevTop = false;
  Object.assign(out, {
    pose(now, t0) {
      live.rotation.z = th(now, t0);
      const k = harnessK(out, now, t0); for (const b of bars) b.rotation.z = b.userData.sgn * (1 - k) * 1.6;
    },
    update(now, dt, cam, snd, riding, t0) {
      lights.material.opacity = 0.35 + 0.65 * NOW.lamp;
      const a = wrap(th(now, t0)), side = Math.sign(a) * (Math.abs(a) > 1.0 ? 1 : 0), top = Math.abs(a) > 2.7;
      if (snd && Math.hypot(cam.x - cx, cam.z - cz) < 90) {
        if (side && side !== prevSide) { snd.whoosh?.(cx + side * 22, 12, cz, true); if (Math.abs(a) > 1.2) snd.screams?.(cx + side * 22, 28, cz, 5, riding ? 1.4 : 0.9); }
        if (top && !prevTop) { snd.whoosh?.(cx, PY + 22, cz, true); snd.screams?.(cx, PY + 24, cz, 6, riding ? 1.5 : 1); }
      }
      prevSide = side; prevTop = top;
    },
    pick(taken) { for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return null; },
    // 승강장으로 내림(자리 x 그대로, 배 남쪽)
    exit(i) { const rx = rowX[Math.floor(i / 4)] * K; return { x: cx + Math.max(-9.5, Math.min(9.5, rx)), z: cz + 8.3, ry: 0 }; },
    arms(i, now, t0) { const a = wrap(th(now, t0)); return Math.abs(a) > 0.8 ? 'rideUp' : 'ride'; },
    rush(now, t0) { const u = runU(out, now, t0); if (u == null) return 0; const w = Math.abs(vikingAngle(u + 0.05) - vikingAngle(u - 0.05)) / 0.1; return Math.min(1, w / 3.2); },
  });
  return out;
}

// ──────────────── 대관람차 ────────────────
// 바퀴 면이 서쪽(큰길)을 본다. 반지름 22m, 곤돌라 16(안에 마주 보는 벤치 둘), 돌지 않는 WORLD 로고. 탑승 12초 → 150초 동안 한 바퀴.
// 아래 곤돌라(0번) 하나만 탄다(4자리).
export function* ferris(add, scene, cx, cz) {
  const m = mats(), R = 22, HY = R + 4.2, N = 16, PL = 2.0;
  const legs = new THREE.Group(); legs.position.set(cx, 0, cz); add(legs);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) { rod(legs, V(sx * 3.6, 0, sz * 14.5), V(sx * 2.6, HY, 0), 0.5, m.black, 12); legs.add(put(mk(new THREE.BoxGeometry(2, 0.6, 2), m.conc), { position: V(sx * 3.6, 0.3, sz * 14.5) })); } yield;
    for (const f of [0.25, 0.5, 0.75]) { const y = HY * f, w = 14.5 * (1 - f); rod(legs, V(sx * (3.6 - f), y, -w), V(sx * (3.6 - f), y, w), 0.2, m.black); } yield;
    for (const f of [0, 0.25, 0.5]) { const y0 = HY * f, y1 = HY * (f + 0.25), w0 = 14.5 * (1 - f), w1 = 14.5 * (1 - f - 0.25); rod(legs, V(sx * (3.6 - f), y0, -w0), V(sx * (3.6 - f - 0.25), y1, w1), 0.12, m.black); rod(legs, V(sx * (3.6 - f), y0, w0), V(sx * (3.6 - f - 0.25), y1, -w1), 0.12, m.black); } yield;
  } yield;
  legs.add(put(mk(new THREE.CylinderGeometry(0.7, 0.7, 6.4, 18), m.steel), { position: V(0, HY, 0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  legs.add(put(mk(new THREE.BoxGeometry(8, 0.6, 7), m.deck), { position: V(-1.8, 0.3, 0) }));
  for (let k = 0; k < 3; k++) { legs.add(put(mk(new THREE.BoxGeometry(0.45, 0.2 * (k + 1), 4.5), m.conc), { position: V(-6.2 + k * 0.45, 0.1 * (k + 1), 0) })); yield; } yield;
  legs.add(put(mk(new THREE.BoxGeometry(5.5, 0.22, 7.6), m.red), { position: V(-4.4, 3.8, 0) }));
  for (const sz of [-3.5, 3.5]) { legs.add(put(mk(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), m.white), { position: V(-6.8, 2.2, sz) })); yield; } yield;
  const wg = new THREE.Group();
  for (const sx of [-PL, PL]) {
    wg.add(put(mk(new THREE.TorusGeometry(R, 0.26, 8, 140), m.black), { rotation: new THREE.Euler(0, Math.PI / 2, 0), position: V(sx, 0, 0) }));
    wg.add(put(mk(new THREE.TorusGeometry(R - 1.6, 0.14, 6, 120), m.black), { rotation: new THREE.Euler(0, Math.PI / 2, 0), position: V(sx, 0, 0) }));
    wg.add(put(mk(new THREE.TorusGeometry(7, 0.22, 8, 64), m.black), { rotation: new THREE.Euler(0, Math.PI / 2, 0), position: V(sx, 0, 0) }));
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, a2 = a + (i % 2 ? 0.07 : -0.07); rod(wg, V(sx * 0.7, Math.cos(a) * 1.5, Math.sin(a) * 1.5), V(sx, Math.cos(a2) * R, Math.sin(a2) * R), 0.08, m.black, 6); } yield;
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, b = ((i + 0.5) / N) * TAU; rod(wg, V(sx, Math.cos(a) * R, Math.sin(a) * R), V(sx, Math.cos(b) * (R - 1.6), Math.sin(b) * (R - 1.6)), 0.08, m.black, 6); rod(wg, V(sx, Math.cos(b) * (R - 1.6), Math.sin(b) * (R - 1.6)), V(sx, Math.cos(a + TAU / N) * R, Math.sin(a + TAU / N) * R), 0.08, m.black, 6); } yield;
  } yield;
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU; rod(wg, V(-PL - 0.1, -Math.cos(a) * R, Math.sin(a) * R), V(PL + 0.1, -Math.cos(a) * R, Math.sin(a) * R), 0.14, m.steel, 8); yield; } yield;
  wg.add(put(mk(new THREE.CylinderGeometry(1.6, 1.6, 4.4, 24), m.black), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  const wheel = mergeGroup(wg, 'live-ferris'); wheel.position.set(cx, HY, cz); scene.add(wheel);
  const logoDraw = (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 6, 0, TAU); x.fill();
    x.lineWidth = 14; x.strokeStyle = '#1b1c1f'; x.stroke();
    x.font = '700 236px Outfit, Montserrat, sans-serif'; x.textBaseline = 'middle';
    const Lt = [['W', '#CC0000'], ['O', '#E69138'], ['R', '#6AA84F'], ['L', '#1474C8'], ['D', '#674EA7']];
    const ws = Lt.map(([c]) => x.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) - 8 * 4; let px = (w - tot) / 2;
    Lt.forEach(([c, col], i) => { x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = 'rgba(0,0,0,.18)'; x.strokeText(c, px + 4, h / 2 + 8); x.lineWidth = 12; x.strokeStyle = '#fff'; x.strokeText(c, px, h / 2 + 4); x.fillStyle = col; x.fillText(c, px, h / 2 + 4); px += ws[i] - 8; });
  };
  const logoT = fontTex(1024, 1024, logoDraw); yield;
  const logoM = new THREE.MeshStandardMaterial({ map: logoT, emissive: '#ffffff', emissiveMap: logoT, emissiveIntensity: 0.35, transparent: true, alphaTest: 0.5, roughness: 0.5 });
  const logoG = new THREE.Group(); logoG.name = 'live-ferris-logo'; logoG.position.set(cx, HY, cz); scene.add(logoG);
  for (const sx of [-1, 1]) { const lg = new THREE.Mesh(new THREE.CircleGeometry(6.7, 64), logoM); lg.position.x = sx * 3.1; lg.rotation.y = sx * Math.PI / 2; logoG.add(lg); yield; } yield;
  const bl = []; const nb = LOW ? 64 : 128; for (const sx of [-PL - 0.3, PL + 0.3]) for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; bl.push(V(sx, Math.cos(a) * R, Math.sin(a) * R)); } yield;
  for (const sx of [-PL - 0.3, PL + 0.3]) for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; for (const f of [0.45, 0.65, 0.85]) bl.push(V(sx, Math.cos(a) * R * f, Math.sin(a) * R * f)); } yield;
  const lights = bulbs(bl, 1.4, '#fff0c0'); wheel.add(lights);
  const cols = ['#cc0000', '#e69138', '#f1c232', '#6aa84f', '#1474c8', '#674ea7', '#ff6fa3', '#0b5394'];
  // 곤돌라: 육각 단면(축 x 방향 길이 2·DX, 단면 반폭 HR) 속이 빈 캐빈. 바깥 판(앞면이 밖)·안쪽 마감 판(앞면이 안, 5cm 안쪽)을 따로 두어
  //  한 면만 보이므로 겹쳐 깜빡이지 않는다. 아래 절반은 색 판, 위 절반은 유리(위 경사면·양 끝 창). 안: 마주 보는 누빔 소파 둘·가운데 탁자·천장 등·놋쇠 손잡이·커튼·카펫
  const HR = 1.75, s3 = Math.sqrt(3) / 2, DX = 1.4, HH = s3 * HR, HANG = HH + 0.35;
  const zs = (y) => HR / 2 + (HR / 2) * (y + HH) / HH; // 아래 경사면의 z(높이 y, -HH..0)
  const quad = (pts, want, mat) => { // pts: 4개 [x,y,z], want: 보이는 쪽 법선
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    const [p0, p1, p2] = pts.map((q) => V(...q)), n = p1.clone().sub(p0).cross(p2.clone().sub(p0));
    g.setIndex(n.dot(want) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); return mk(g, mat);
  };
  // 단면의 한 변(a→b, [z,y])을 x 방향으로 쓴 띠. inward 면 5cm 안쪽에서 안을 보는 판
  const strip = (a, b, mat, inward = false, x0 = -DX, x1 = DX) => {
    let nz = -(b[1] - a[1]), ny = b[0] - a[0]; const L = Math.hypot(nz, ny); nz /= L; ny /= L; if (nz * (a[0] + b[0]) + ny * (a[1] + b[1]) < 0) { nz = -nz; ny = -ny; }
    const k = inward ? 0.05 : 0, A = [a[0] - nz * k, a[1] - ny * k], B = [b[0] - nz * k, b[1] - ny * k];
    return quad([[x0, A[1], A[0]], [x1, A[1], A[0]], [x1, B[1], B[0]], [x0, B[1], B[0]]], V(0, ny, nz).multiplyScalar(inward ? -1 : 1), mat);
  };
  // 양 끝 육각 반쪽 판(x = sx·DX): up = 위 절반(유리) / 아래 절반
  const cap = (sx, up, mat, inward = false) => {
    const sh = new THREE.Shape(), k = inward ? 0.05 : 0, h = HH - k, r = HR - k * 1.15;
    if (up) { sh.moveTo(r, 0); sh.lineTo(r / 2, h); sh.lineTo(-r / 2, h); sh.lineTo(-r, 0); } else { sh.moveTo(r, 0); sh.lineTo(r / 2, -h); sh.lineTo(-r / 2, -h); sh.lineTo(-r, 0); }
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh); g.rotateY(-Math.PI / 2); // 앞면 -x
    const out = sx < 0 ? !inward : inward; // 앞면이 -x 를 봐야 하면 그대로
    if (!out) { g.scale(-1, 1, 1); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    g.translate(sx * (DX - (inward ? 0.05 : 0)), 0, 0); return mk(g, mat);
  };
  const GM = { cush: M('#7a1f2b', { rough: 0.78 }), wood: M('#6b4428', { rough: 0.45 }), floor: M('#8a5a36', { rough: 0.55 }), lining: M('#efe6d6', { rough: 0.8 }), ceil: M('#fbf6ea', { rough: 0.7 }),
    carpet: M('#2b3448', { rough: 0.95 }), flower: M('#ff6fa3', { rough: 0.6 }), leaf: M('#3f8a4a', { rough: 0.7 }), curtain: M('#c9a46a', { rough: 0.85 }), cup: M('#ffffff', { rough: 0.3 }),
    lamp: M('#fff3c8', { emissive: '#ffe2a0', ei: 1.4 }), led: M('#ffd9a0', { emissive: '#ffc070', ei: 1.6 }), gold: m.gold }; yield;
  const glassD = M('#cfe8ff', { rough: 0.05, metal: 0.1, transparent: true, opacity: 0.24, side: THREE.DoubleSide });
  // 곤돌라 번호판(1..16): 숫자 칸 4×4 아틀라스 한 장
  const numT = fontTex(512, 512, (x, w, h) => { x.clearRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const cx2 = (i % 4) * 128, cy = Math.floor(i / 4) * 128; x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(cx2 + 10, cy + 22, 108, 84, 16); x.fill(); x.strokeStyle = '#1b1c1f'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#1b1c1f'; x.font = '700 64px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx2 + 64, cy + 66); } }); yield;
  const numM = new THREE.MeshStandardMaterial({ map: numT, transparent: true, alphaTest: 0.5, roughness: 0.5 });
  const gond = [], seats = [], proto = {}, gInst = new Instancer('live-gondolas'), glassP = new THREE.Group();
  { // 유리: 위 경사면 둘 + 양 끝 위 절반(양면 한 장씩)
    glassP.add(strip([HR - 0.02, 0.02], [HR / 2, HH - 0.02], glassD), strip([-HR + 0.02, 0.02], [-HR / 2, HH - 0.02], glassD));
    for (const sx of [-1, 1]) glassP.add(cap(sx, true, glassD)); yield;
    const gp = mergeGroup(glassP, 'gondola-glass'); glassP.clear(); glassP.add(...gp.children);
  } yield;
  // 안 가구(모든 곤돌라 공용 재질)
  const furnish = (g) => {
    const fy = -HH + 0.05, y0 = fy, y1 = -HH + 0.42;
    // 바닥: 원목 판 + 가운데 카펫 + 바닥 가장자리 LED 줄
    g.add(put(mk(new THREE.BoxGeometry(DX * 2 - 0.12, 0.04, HR - 0.1), GM.floor), { position: V(0, fy - 0.0, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(DX * 2 - 0.5, 0.015, 0.62), GM.carpet), { position: V(0, fy + 0.03, 0) }));
    for (const sz of [-1, 1]) {
      // 소파 받침(경사면을 따라 깎은 쐐기) + 방석 + 앞 말림
      const sh = new THREE.Shape(); sh.moveTo(0.6, y0); sh.lineTo(zs(y0) - 0.09, y0); sh.lineTo(zs(y1) - 0.09, y1); sh.lineTo(0.6, y1); sh.closePath();
      const base = new THREE.ExtrudeGeometry(sh, { depth: DX * 2 - 0.34, bevelEnabled: false }); base.translate(0, 0, -(DX * 2 - 0.34) / 2); base.rotateY(-sz * Math.PI / 2); // 단면 x → ±z
      g.add(mk(base, GM.wood));
      const cz0 = 0.56, cz1 = zs(y1) - 0.12;
      g.add(put(mk(new THREE.BoxGeometry(DX * 2 - 0.42, 0.11, cz1 - cz0), GM.cush), { position: V(0, y1 + 0.055, sz * (cz0 + cz1) / 2) }));
      g.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, DX * 2 - 0.42, 10), GM.cush), { position: V(0, y1 + 0.05, sz * cz0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
      // 누빔 등받이(경사면과 나란히, 4×2 칸 + 금 단추)
      const rx = sz * Math.PI / 6;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const bx = -0.84 + i * 0.56, t = 0.2 + j * 0.32, y = y1 + 0.12 + t * 0.866, z = zs(y) - 0.15;
        g.add(put(mk(new THREE.BoxGeometry(0.52, 0.3, 0.1), GM.cush), { position: V(bx, y, sz * z), rotation: new THREE.Euler(rx, 0, 0) }));
        if (j === 0 || i < 3) g.add(put(mk(new THREE.SphereGeometry(0.022, 6, 4), GM.gold), { position: V(bx + 0.28, y + 0.16, sz * (z - 0.06)) }));
      }
      // 팔걸이(양 끝)
      for (const ax of [-DX + 0.2, DX - 0.2]) {
        g.add(put(mk(new THREE.BoxGeometry(0.1, 0.26, cz1 - cz0 + 0.05), GM.wood), { position: V(ax, y1 + 0.13, sz * (cz0 + cz1) / 2) }));
        g.add(put(mk(new THREE.BoxGeometry(0.14, 0.05, cz1 - cz0 + 0.1), GM.cush), { position: V(ax, y1 + 0.28, sz * (cz0 + cz1) / 2) }));
      }
      // 놋쇠 손잡이(창 아래 경사면 꼭대기 따라) + 창 옆 묶은 커튼
      rod(g, V(-DX + 0.25, 0.05, sz * (HR - 0.17)), V(DX - 0.25, 0.05, sz * (HR - 0.17)), 0.025, GM.gold, 8);
      for (const ax of [-DX + 0.16, DX - 0.16]) g.add(put(mk(new THREE.CylinderGeometry(0.07, 0.11, 0.85, 8), GM.curtain), { position: V(ax, HH * 0.42, sz * (HR * 0.73 - 0.12)), rotation: new THREE.Euler(-sz * Math.PI / 6, 0, 0) }));
      // 천장 LED 줄
      g.add(put(mk(new THREE.BoxGeometry(DX * 2 - 0.3, 0.03, 0.05), GM.led), { position: V(0, HH - 0.09, sz * (HR / 2 - 0.12)) }));
    }
    // 탁자: 놋쇠 기둥 + 둥근 원목 판 + 꽃병·꽃·잔 둘
    g.add(put(mk(new THREE.CylinderGeometry(0.18, 0.24, 0.04, 16), GM.gold), { position: V(0, fy + 0.05, 0) }));
    g.add(put(mk(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 10), GM.gold), { position: V(0, fy + 0.32, 0) }));
    g.add(put(mk(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 28), GM.wood), { position: V(0, fy + 0.6, 0), scale: V(1.35, 1, 0.8) }));
    g.add(put(mk(new THREE.TorusGeometry(0.36, 0.012, 6, 28), GM.gold), { position: V(0, fy + 0.62, 0), rotation: new THREE.Euler(Math.PI / 2, 0, 0), scale: V(1.35, 0.8, 1) }));
    g.add(put(mk(new THREE.CylinderGeometry(0.045, 0.06, 0.18, 12), glassD), { position: V(-0.15, fy + 0.71, 0) }));
    for (const [dx, dy, dz] of [[0, 0.22, 0], [0.05, 0.19, 0.04], [-0.05, 0.2, -0.03]]) { rod(g, V(-0.15, fy + 0.7, 0), V(-0.15 + dx, fy + 0.6 + dy, dz), 0.006, GM.leaf, 4); g.add(put(mk(new THREE.SphereGeometry(0.04, 8, 6), GM.flower), { position: V(-0.15 + dx, fy + 0.6 + dy, dz) })); }
    for (const sz of [-1, 1]) g.add(put(mk(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 10), GM.cup), { position: V(0.22, fy + 0.66, sz * 0.13) }));
    // 천장: 둥근 등 + 금 테
    g.add(put(mk(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 20), GM.lamp), { position: V(0, HH - 0.1, 0) }));
    g.add(put(mk(new THREE.TorusGeometry(0.25, 0.015, 6, 24), GM.gold), { position: V(0, HH - 0.1, 0), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
    // 문(-x 끝): 문틀·손잡이
    for (const dz of [-0.45, 0.45]) rod(g, V(-DX - 0.02, -HH + 0.08, dz), V(-DX - 0.02, -0.05, dz), 0.03, m.steel, 6);
    rod(g, V(-DX - 0.02, -0.05, -0.45), V(-DX - 0.02, -0.05, 0.45), 0.03, m.steel, 6);
    rod(g, V(-DX - 0.07, -0.65, 0.3), V(-DX - 0.07, -0.3, 0.3), 0.02, GM.gold, 6);
    rod(g, V(-DX + 0.08, -0.6, -0.34), V(-DX + 0.08, -0.15, -0.34), 0.02, GM.gold, 6);
  };
  for (let i = 0; i < N; i++) {
    const ci = i % cols.length;
    if (!proto[ci]) {
      const g = new THREE.Group(), cm = M(cols[ci], { rough: 0.38, metal: 0.15 });
      // 바깥: 아래 세 면 + 지붕 + 양 끝 아래 절반 / 안: 마감 판
      const lo = [[[HR, 0], [HR / 2, -HH]], [[HR / 2, -HH], [-HR / 2, -HH]], [[-HR / 2, -HH], [-HR, 0]]], roof = [[HR / 2, HH], [-HR / 2, HH]];
      for (const [a, b] of lo) { g.add(strip(a, b, cm)); g.add(strip(a, b, GM.lining, true)); }
      g.add(strip(...roof, cm)); g.add(strip(...roof, GM.ceil, true));
      for (const sx of [-1, 1]) { g.add(cap(sx, false, cm)); g.add(cap(sx, false, GM.lining, true)); }
      // 테두리: 양 끝 육각 + 길이 방향 모서리 6
      const hv = [[HR, 0], [HR / 2, HH], [-HR / 2, HH], [-HR, 0], [-HR / 2, -HH], [HR / 2, -HH]];
      for (const sx of [-DX, DX]) for (let k = 0; k < 6; k++) { const a = hv[k], b = hv[(k + 1) % 6]; rod(g, V(sx, a[1], a[0]), V(sx, b[1], b[0]), 0.045, cm, 6); }
      for (const [z, y] of hv) rod(g, V(-DX, y, z), V(DX, y, z), 0.045, cm, 6);
      for (const sx of [-DX, DX]) rod(g, V(sx, 0, HR), V(sx, 0, -HR), 0.03, cm, 6); // 창 가로 띠
      // 지붕 위 금 모자·매다는 막대, 아래 용골
      g.add(put(mk(new THREE.CylinderGeometry(0.28, 0.38, 0.22, 12), m.gold), { position: V(0, HH + 0.11, 0) }));
      rod(g, V(0, HH + 0.2, 0), V(0, HANG, 0), 0.09, m.steel, 8);
      g.add(put(mk(new THREE.BoxGeometry(DX * 2 + 0.1, 0.08, 0.3), m.gold), { position: V(0, -HH - 0.04, 0) }));
      furnish(g);
      proto[ci] = mergeGroup(g, 'gondola');
    } yield;
    const g = new THREE.Group(); g.name = 'live-gondola'; scene.add(g);
    gInst.add(proto[ci], g); gInst.add(glassP, g);
    if (!LOW) { const pg = new THREE.PlaneGeometry(0.42, 0.3), uv = pg.attributes.uv, u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 4; for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / 4, v0 + uv.getY(k) / 4); for (const sx of [-1, 1]) g.add(put(new THREE.Mesh(pg, numM), { position: V(sx * (DX + 0.1), -0.4, 0), rotation: new THREE.Euler(0, sx * Math.PI / 2, 0) })); }
    if (i === 0) for (const [sx, sz, yaw] of [[-0.55, 0.84, Math.PI], [0.55, 0.84, Math.PI], [-0.55, -0.84, 0], [0.55, -0.84, 0]]) seats.push(seatAnchor(g, sx, -HH + 0.53, sz, yaw)); yield;
    gond.push(g);
  } yield;
  gInst.build(scene);
  const lamp = bulbs(Array.from({ length: N }, () => V(0, 0, 0)), 1.0, '#fff3c8'); lamp.name = 'live-gondola-lamps'; scene.add(lamp);
  const out = { id: 'fw', name: '대관람차', seats, center: { x: cx, z: cz }, B: 12, RUN: 100 };
  const ang = (now, t0) => spinAngle(runU(out, now, t0), out.RUN, 5, 2); // 100초에 두 바퀴(예전 150초 한 바퀴의 3배 빠르기)
  const lp = lamp.geometry.attributes.position;
  Object.assign(out, {
    pose(now, t0) {
      const a = ang(now, t0); wheel.rotation.x = a;
      for (let i = 0; i < N; i++) { const b = (i / N) * TAU - a; gond[i].position.set(cx, HY - Math.cos(b) * R - HANG, cz + Math.sin(b) * R); gond[i].rotation.x = Math.sin(now / 1000 * 0.8 + i) * 0.02; lp.setXYZ(i, cx, gond[i].position.y + HH + 0.5, gond[i].position.z); }
      lp.needsUpdate = true; gInst.sync();
    },
    update() { lights.material.opacity = 0.3 + 0.7 * NOW.lamp; lamp.material.opacity = 0.2 + 0.8 * NOW.lamp; },
    pick(taken) { for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return null; },
    exit(i) { return { x: cx - 3.6, z: cz + ((i & 1) ? 1.6 : -1.6), ry: -Math.PI / 2 }; }, // 승강장 위
    arms: () => null,
  });
  return out;
}

// ──────────────── 자이로드롭 ────────────────
// 150m 탑(멀리서도 보이게 bake 안 함), 바깥을 보는 버킷 좌석 12(어깨 하네스·발 매달림).
// 탑승 15초 → 27초 동안 한 바퀴 돌며 140m 까지 → 꼭대기 5초 → 2.6초 동안 108m 를 3.3g 로 내리꽂음(최고 약 83 m/s) → 자석 브레이크 → 천천히 내려옴.
export function* dropTower(add, scene, cx, cz) {
  const m = mats(), H = 150, TOP = 140;
  const base = new THREE.Group(); base.position.set(cx, 0, cz); add(base);
  base.add(put(mk(new THREE.CylinderGeometry(6.2, 6.6, 0.5, 48), m.conc), { position: V(0, 0.25, 0) }));
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; if (Math.cos(a) < -0.94) continue; base.add(put(mk(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), m.gold), { position: V(Math.sin(a) * 6.0, 1.0, Math.cos(a) * 6.0) })); yield; } yield;
  base.add(put(mk(new THREE.TorusGeometry(6.0, 0.04, 6, 64), m.gold), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, 1.5, 0) }));
  const tw = new THREE.Group();
  const stripe = tex(64, 1024, (x, w, h) => { x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, y, w, 2); } x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(w * 0.15, 0, w * 0.1, h); for (let y = 0; y < h; y += 128) { x.fillStyle = '#ffffff'; x.fillRect(0, y, w, 10); } }, [6, 4]); yield;
  tw.add(put(mk(new THREE.CylinderGeometry(1.5, 1.9, H, 24), M('#fff', { map: stripe, rough: 0.4, metal: 0.2 })), { position: V(0, H / 2, 0) }));
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; tw.add(put(mk(new THREE.BoxGeometry(0.28, H - 3, 0.28), m.steel), { position: V(Math.sin(a) * 1.75, H / 2, Math.cos(a) * 1.75) })); yield; } yield;
  tw.add(put(mk(new THREE.CylinderGeometry(3.2, 2.6, 4, 24), m.red), { position: V(0, H + 2, 0) }));
  const band = fontTex(1024, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#cc0000'; x.font = '700 92px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GYRO DROP 150   ·   GYRO DROP 150', w / 2, h / 2 + 4); });
  tw.add(put(new THREE.Mesh(new THREE.CylinderGeometry(3.22, 3.22, 1.4, 40, 1, true), new THREE.MeshStandardMaterial({ map: band, roughness: 0.5, emissive: '#ffffff', emissiveMap: band, emissiveIntensity: 0.2 })), { position: V(0, H + 2.2, 0) })); yield;
  tw.add(put(mk(new THREE.ConeGeometry(1.6, 3, 16), m.white), { position: V(0, H + 5.5, 0) }));
  tw.add(put(mk(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), m.steel), { position: V(0, H + 9, 0) }));
  const tower = mergeGroup(tw, 'live-dt-tower'); tower.position.set(cx, 0, cz); scene.add(tower);
  const beaconPts = [V(cx, H + 12, cz)]; for (const y of [50, 100]) for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; beaconPts.push(V(cx + Math.sin(a) * 2.1, y, cz + Math.cos(a) * 2.1)); } yield;
  const beacon = bulbs(beaconPts, 3.2, '#ff3030'); beacon.name = 'live-beacon'; scene.add(beacon);
  const ringG = new THREE.Group();
  ringG.add(put(mk(new THREE.CylinderGeometry(2.6, 2.6, 1.2, 40, 1, true), M('#f4f2ec', { rough: 0.35, side: THREE.DoubleSide })), { position: V(0, 0.3, 0) }));
  ringG.add(put(mk(new THREE.RingGeometry(1.95, 2.62, 40), M('#f4f2ec', { rough: 0.35, side: THREE.DoubleSide })), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(0, 0.9, 0) }));
  ringG.add(put(mk(new THREE.RingGeometry(1.95, 2.62, 40), M('#d8d4c8', { side: THREE.DoubleSide })), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, -0.3, 0) })); yield;
  for (const y of [0.9, -0.3]) { ringG.add(put(mk(new THREE.TorusGeometry(2.65, 0.09, 8, 56), m.red), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, y, 0) })); yield; } yield;
  const ring = new THREE.Group(); ring.name = 'live-drop'; ring.position.set(cx, 1, cz); scene.add(ring);
  ring.add(mergeGroup(ringG, 'live-drop-ring'));
  const seats = [], harness = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU, sg = new THREE.Group(); sg.position.set(Math.sin(a) * 3.0, 0.1, Math.cos(a) * 3.0); sg.rotation.y = a; ring.add(sg);
    const s = bucketSeat(sg, m, { foot: true }); harness.push(s.harness);
    seats.push(seatAnchor(sg, 0, 0, 0.02, 0));
    yield;
  } yield;
  const rl = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; rl.push(V(Math.sin(a) * 2.7, 0.92, Math.cos(a) * 2.7)); yield; } yield;
  const lights = bulbs(rl, 0.55, '#ffffff'); ring.add(lights);
  const UP1 = 27, HOLD = 5, FALL = 2.6, A = 32, YF = TOP - 0.5 * A * FALL * FALL, VF = A * FALL, YB = 4, DB = (VF * VF) / (2 * (YF - YB)), TB = VF / DB, SET = 4;
  const T1 = UP1, T2 = T1 + HOLD, T3 = T2 + FALL, T4 = T3 + TB, RUN = T4 + SET;
  const out = { id: 'dt', name: '자이로드롭', seats, center: { x: cx, z: cz }, B: 15, RUN, TOP, VMAX: VF };
  const state = (now, t0) => {
    const u = runU(out, now, t0);
    if (u == null) return { y: 1, r: 0, u: -1 };
    if (u < T1) { const f = u / T1; return { y: 1 + (TOP - 1) * sm(0, 1, f), r: TAU * sm(0, 1, f), u }; }
    if (u < T2) return { y: TOP + Math.sin((u - T1) * 3) * 0.05, r: TAU, u, top: true };
    if (u < T3) { const s = u - T2; return { y: TOP - 0.5 * A * s * s, r: TAU, u, fall: true, v: A * s }; }
    if (u < T4) { const s = u - T3; return { y: YF - (VF * s - 0.5 * DB * s * s), r: TAU, u, fall: true, v: VF - DB * s }; }
    const s = (u - T4) / SET; return { y: YB + (1 - YB) * sm(0, 1, s), r: TAU, u };
  };
  out.state = state; yield;
  let lastU = -1;
  Object.assign(out, {
    pose(now, t0) {
      const s = state(now, t0); ring.position.y = s.y; ring.rotation.y = s.r * 0.5;
      const k = harnessK(out, now, t0); for (const h of harness) h.rotation.x = OPEN * (1 - k);
    },
    update(now, dt, cam, snd, riding, t0) {
      const s = state(now, t0); lights.material.opacity = 0.35 + 0.65 * NOW.lamp;
      beacon.material.opacity = (Math.sin(now / 350) > 0 ? 1 : 0.2) * (0.35 + 0.65 * NOW.lamp);
      if (snd && s.u >= 0 && Math.hypot(cam.x - cx, cam.z - cz) < 160) {
        if (lastU < T2 && s.u >= T2) snd.whoosh?.(cx, TOP, cz, true);
        if (lastU < T2 + 0.15 && s.u >= T2 + 0.15) snd.screams?.(cx, s.y, cz, 6, riding ? 1.4 : 1);
        if (lastU < T3 && s.u >= T3) { snd.koThump?.(cx, YF, cz); snd.whoosh?.(cx, YF, cz, true); }
      }
      lastU = s.u;
    },
    pick: (taken, px, pz) => nearest(seats, taken, px, pz),
    exit(i) { const p = new THREE.Vector3(); amLV(seats[i].getWorldPosition(p)); const a = Math.atan2(p.x - cx, p.z - cz); return { x: cx + Math.sin(a) * 4.8, z: cz + Math.cos(a) * 4.8, ry: a }; },
    arms(i, now, t0) { const s = state(now, t0); return s.fall || s.top ? 'rideUp' : 'ride'; },
    // 탄 사람 화면 흔들림·바람(0..1): 낙하 속도에 비례, 브레이크 순간 가장 셈
    rush(now, t0) { const s = state(now, t0); if (!s.fall) return 0; return Math.min(1, (s.v || 0) / VF) * (s.u >= T3 ? 1.3 : 1); },
  });
  return out;
}

// ──────────────── 곡선 위 시간표(롤러코스터·후룹라이드) ────────────────
// s: 점마다 누적 거리(n+1), v: 점마다 속도 → t: 점에 도착하는 시각. timeAt(s)·sAt(t) 는 서로 역함수.
export function timeTable(s, v) {
  const n = v.length, t = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) t[i + 1] = t[i] + (s[i + 1] - s[i]) / Math.max(0.3, (v[i] + v[(i + 1) % n]) / 2);
  const L = s[n], total = t[n];
  const find = (arr, x) => { let lo = 0, hi = n; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arr[mid] <= x) lo = mid; else hi = mid; } return lo; };
  return {
    s, v, t, L, total,
    timeAt(d) { d = ((d % L) + L) % L; const i = find(s, d), k = (d - s[i]) / Math.max(1e-9, s[i + 1] - s[i]); return t[i] + (t[i + 1] - t[i]) * k; },
    sAt(tt) { tt = ((tt % total) + total) % total; const i = find(t, tt), k = (tt - t[i]) / Math.max(1e-9, t[i + 1] - t[i]); return s[i] + (s[i + 1] - s[i]) * k; },
    vAt(d) { d = ((d % L) + L) % L; return v[find(s, d)]; },
    idx(d) { d = ((d % L) + L) % L; return find(s, d); },
  };
}
