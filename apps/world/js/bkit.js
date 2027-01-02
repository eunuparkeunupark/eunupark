// 새 건물(의회 내부·도서관·꽃집·볼링장)이 같이 쓰는 도구: 텍스처·상자·재질, 건물 local ↔ 세계 좌표, 걷기 제한·카메라 상자.
// 건물 local: 앞면 z=0, 안쪽 -z, 앞에서 볼 때 오른쪽 +x. rot 0 = 앞면이 세계 +z(북쪽 줄), rot 1 = 앞면이 세계 -z(남쪽 줄), rot 2 = 앞면이 세계 +x(서쪽 줄), rot 3 = 앞면이 세계 -x(동쪽 줄).
import * as THREE from 'three';
import { mk, lazyTex, boxGeo, surface, toneTex } from './gfx.js';
export { meltKids } from './gfx.js';
import { Q } from './quality.js';

export const tex = (w, h, draw, rep) => {
  if (rep || draw.pat) { const t = toneTex(w, h, draw); if (t) return t; }
  const t = lazyTex(w, h, rep ? surface(draw) : draw); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
};
export const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, ...(o.map ? { map: o.map } : {}),
  ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.side ? { side: o.side } : {}),
  ...(o.transparent ? { transparent: true, opacity: o.opacity, depthWrite: false } : {}), ...(o.tm === false ? { toneMapped: false } : {}) });
// 재질에 userData.wuv = [가로 m, 세로 m] 가 있으면 무늬를 상자 크기에 맞춰 늘리지 않고 실제 크기(m)로 이어 붙인다(벽돌·조각이 벽마다 같은 크기)
const wuv = (g, [tu, tv], x, y, z) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5, a = p.getX(i) + x, b = p.getY(i) + y, c = p.getZ(i) + z; u.setXY(i, (ax ? c : a) / tu, (ay ? c : b) / tv); } return g; };
export const box = (p, w, h, d, m, x, y, z) => { const gm = boxGeo(w, h, d), o = mk(m?.userData?.wuv ? wuv(gm, m.userData.wuv, x, y, z) : gm, m); o.position.set(x, y, z); p.add(o); return o; };
export const cyl = (p, rt, rb, h, m, x, y, z, seg = 16) => { const o = mk(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); p.add(o); return o; };
export const plane = (p, w, h, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// 글자 텍스처(가운데 정렬). font 예: '700 120px "Space Grotesk", Inter, sans-serif'
export const textTex = (t, { w = 1024, h = 192, font, color = '#fff', bg = null, stroke = null, sw = 0, italic = false, align = 'center', x0 = null } = {}) => tex(w, h, (x) => {
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.font = font; x.textAlign = align; x.textBaseline = 'middle';
  const px = x0 ?? (align === 'center' ? w / 2 : 24);
  if (stroke) { x.lineJoin = 'round'; x.strokeStyle = stroke; x.lineWidth = sw; x.strokeText(t, px, h / 2 + 4); }
  x.fillStyle = color; x.fillText(t, px, h / 2 + 4);
});
// 빛나는 점(촛불·전구) 텍스처
export const glowTex = () => tex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });

// 건물 안을 그릴지: 휴대폰은 건물 상자까지의 거리로 lim m 안일 때만(문·유리로 보이는 만큼), 카메라가 다른 건물 안이면 벽에 가려지니 끈다.
// PC 는 각 건물이 정한 거리(base) 그대로
const ROOMS = [];
// 문·간판처럼 밖에 있는 움직이는 묶음: 보는 거리 밖이면 끈다(안개 너머인데 늘 그려지던 것)
export const farOff = (o, cx, cz) => { o.visible = Math.hypot(o.position.x - cx, o.position.z - cz) < (Q.view || 300) + 20; };
export function roomSeen(r, cx, cz, base, lim = 32) {
  void base; if (!Q.touch) lim *= 1.25; // PC 도 안은 가까울 때만(다른 건물 안에 있으면 안 그림)
  if (!ROOMS.includes(r)) ROOMS.push(r);
  for (const o of ROOMS) if (o !== r && cx > o.x0 + 0.6 && cx < o.x1 - 0.6 && cz > o.z0 + 0.6 && cz < o.z1 - 0.6) return false;
  return Math.hypot(Math.max(r.x0 - cx, 0, cx - r.x1), Math.max(r.z0 - cz, 0, cz - r.z1)) < lim;
}

// 건물 하나의 좌표계 + 걷기·카메라
export function frame({ x, Z0, rot = 0, W, D, doors = [], ceil = 4 }) {
  // rot 0 북쪽 줄(앞이 +z)·1 남쪽 줄(앞이 -z)·2 서쪽 줄(앞이 +x)·3 동쪽 줄(앞이 -x). 세계 = 그룹 rotation.y = ANG[rot] 로 local 을 돌린 것
  const ang = [0, Math.PI, Math.PI / 2, -Math.PI / 2][rot], ca = Math.round(Math.cos(ang)), sa = Math.round(Math.sin(ang));
  const toW = (lx, lz) => ({ x: x + lx * ca + lz * sa, z: Z0 - lx * sa + lz * ca });
  const toL = (wx, wz) => { const dx = wx - x, dz = wz - Z0; return { lx: dx * ca - dz * sa, lz: dx * sa + dz * ca }; };
  const rectW = (lx0, lx1, lz0, lz1) => { const a = toW(lx0, lz0), b = toW(lx1, lz1); return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) }; };
  const ryW = (lry) => lry + ang; // local 방향 → 세계 방향(rotation.y)
  const F = { toW, toL, rectW, ryW, W, D, x, Z0, rot, ang, box: rectW(-W, W, -D, 0) };
  // 벽: 앞(문 자리 비움)·옆·뒤
  F.wallRects = () => {
    const out = [], ds = [...doors].sort((a, b) => a.lx - b.lx); let a = -W - 0.1;
    for (const d of ds) { out.push(rectW(a, d.lx - d.hw, -0.42, 0.25)); a = d.lx + d.hw; }
    out.push(rectW(a, W + 0.1, -0.42, 0.25), rectW(-W - 0.1, -W + 0.4, -D - 0.1, 0), rectW(W - 0.4, W + 0.1, -D - 0.1, 0), rectW(-W, W, -D - 0.1, -D + 0.4));
    return out;
  };
  F.inDoor = (lx) => doors.some((d) => Math.abs(lx - d.lx) < d.hw - 0.3);
  // 앞 인도(lz 0.3..1.6)와 안쪽만 걷게: 문으로만 드나듦. 이 건물 일이면 true
  F.clampWalk = (P) => {
    const L = toL(P.x, P.z);
    if (L.lz >= 1.6 || Math.abs(L.lx) > W + 0.6 || L.lz < -D - 1) return false;
    let { lx, lz } = L; const inD = F.inDoor(lx);
    if (lz < 0.3) {
      if (inD || lz < -0.6) { lx = Math.max(-(W - 0.75), Math.min(W - 0.75, lx)); lz = Math.max(-(D - 0.8), Math.min(lz, inD ? 0.3 : -0.9)); }
      else lz = 0.3;
    }
    const w = toW(lx, lz); P.x = w.x; P.z = w.z; return true;
  };
  F.inside = (wx, wz) => { const L = toL(wx, wz); return L.lz < -0.6 && L.lz > -D && Math.abs(L.lx) < W; };
  F.camBox = (wx, wz) => F.inside(wx, wz) ? { ...rectW(-(W - 0.55), W - 0.55, -(D - 0.6), -0.8), ceil } : null;
  return F;
}
// 모서리 둥근 상자(쿠션·소파): 상자 정점을 안쪽 상자에 붙인 뒤 반지름 r 만큼 바깥으로
// 모서리를 한 번 깎은 상자(면 26개): 둥근 상자 대신
export function rboxGeo(w, h, d, r = 0.05) {
  const c = Math.min(Math.max(r * 0.8, Math.min(w, h, d) * 0.16), Math.min(w, h, d) * 0.3), H = [w / 2, h / 2, d / 2], P = [], V = (s, k) => s.map((q, i) => q * (H[i] - (i === k ? 0 : c)));
  const face = (pts) => { const [a, b, e] = pts, u = b.map((q, i) => q - a[i]), v = e.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], out = n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0; const q = out ? pts : [...pts].reverse(); for (let i = 2; i < q.length; i++) P.push(...q[0], ...q[i - 1], ...q[i]); };
  for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3, S = (x, y, z) => { const s = [0, 0, 0]; s[k] = x; s[a] = y; s[b] = z; return s; };
    for (const x of [-1, 1]) face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => V(S(x, y, z), k)));
    for (const y of [-1, 1]) for (const z of [-1, 1]) face([V(S(-1, y, z), a), V(S(1, y, z), a), V(S(1, y, z), b), V(S(-1, y, z), b)]); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face([0, 1, 2].map((k) => V([x, y, z], k)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
export const rbox = (p, w, h, d, r, m, x, y, z) => { const o = mk(rboxGeo(w, h, d, r), m); o.position.set(x, y, z); p.add(o); return o; };
