// House — 모델 만들기 도구: 재질 M(색·거칠기·결 텍스처)과 모양(상자·둥근 쿠션·원기둥·돌림·책). 미터 단위, 원점 = 바닥 가운데.
import * as THREE from '../vendor/three.module.min.js';
import { fbm, vnoise, hash, sst, marbleAt, hx, maps, texOf } from './tex.js';

/* ---------- 결(텍스처): 색에 곱해지는 밝기 + 요철. cm = 한 장이 덮는 크기 ---------- */
const V3 = (k) => [255 * k, 255 * k, 255 * k];
const SURF = {
  // 나뭇결: u 가 결 방향. 나이테 띠 + 가는 물관
  wood: { m: 1.3, bump: 0.35, gen: (u, v) => { const w = fbm(u, v * 4, 1, 4, 3, 3), g = fbm(u, v * 15 + 0, 1, 15, 11, 3), r = Math.abs((((g * 0.6 + w * 0.8 + v * 1) * 6) % 1) - 0.5) * 2, f = vnoise(u * 22, v * 460, 22, 460, 4), f2 = vnoise(u * 7, v * 150, 7, 150, 6); return [V3(1.01 - Math.pow(r, 5) * 0.13 - f * 0.08 - f2 * 0.08 - (w - 0.5) * 0.14), 0.8 - f * 0.4 - Math.pow(r, 5) * 0.15, 0]; } },
  // 천: 씨실·날실이 번갈아 위로
  fabric: { m: 0.16, bump: 0.9, bake: 0.6, gen: (u, v) => { const n = 48, a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), o = (i + j) % 2, h = Math.sin(Math.PI * (o ? b - j : a - i)) * Math.pow(Math.sin(Math.PI * (o ? a - i : b - j)), 0.4), t = hash(o ? j : i, o, 5); return [V3(0.87 + h * 0.13 + (t - 0.5) * 0.05 + (fbm(u * 5, v * 5, 5, 5, 8, 3) - 0.5) * 0.05), h, 0]; } },
  // 가죽: 작은 알갱이 사이 주름
  leather: { m: 0.22, bump: 1.1, gen: (u, v) => { const n = 34, a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const x = (i + p + n) % n, y = (j + q + n) % n, d = Math.hypot(i + p + hash(x, y, 3) - a, j + q + hash(x, y, 4) - b); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } const e = sst(0, 0.28, d2 - d1), c = fbm(u * 4, v * 4, 4, 4, 9, 4); return [V3(0.78 + e * 0.12 + c * 0.2), e, 0]; } },
  marble: { m: 1.6, bump: 0, gen: (u, v) => [marbleAt(u, v, 61, hx('#fbfaf8'), hx('#8f9097')), 1, 0] },
  // 잎: u 가로, v 밑→끝. 가운데 잎맥 + 옆 잎맥
  leaf: { m: 0, bump: 0.6, gen: (u, v) => { const a = Math.abs(u - 0.5), s = Math.abs((((v - a * 0.9) * 9) % 1 + 1) % 1 - 0.5) * 2, k = 0.8 + (fbm(u * 6, v * 6, 6, 6, 3, 3) - 0.5) * 0.3 + (1 - sst(0, 0.03, a)) * 0.35 + (1 - sst(0, 0.12, s)) * 0.12; return [V3(k), 0.5 + s * 0.3, 0]; } },
  wicker: { m: 0.2, bump: 3, gen: (u, v) => { const n = 12, a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), o = (i + j) % 2, h = Math.sin(Math.PI * (o ? b - j : a - i)); return [V3(0.55 + h * 0.4 + (hash(i, j, 3) - 0.5) * 0.14), h, 0]; } },
};
const matCache = new Map();
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
// 결을 따로 안 정하면 알아서: 거친 것 = 천, 반쯤 매끈한 갈색 = 나무, 나머지 = 칠
function guess(c, o) {
  if (o.t != null || o.op != null || (o.m ?? 0) > 0.05) return o.t || '';
  const r = o.r ?? 0.72; if (r >= 0.92) return 'fabric';
  if (r >= 0.4 && r <= 0.65) { const h = hsl(c); if (h.h > 0.02 && h.h < 0.13 && h.s > 0.14 && h.l > 0.08 && h.l < 0.8) return 'wood'; }
  return '';
}
export function M(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!matCache.has(k)) {
    const t = guess(c, o), T = SURF[t], P = { color: c, roughness: o.r ?? 0.72, metalness: o.m ?? 0, transparent: o.op != null, opacity: o.op ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: o.env ?? 1 };
    if (o.em) { P.emissive = o.em; P.emissiveIntensity = o.ei ?? 1; }
    if (T) { P.map = texOf('s:' + t, () => maps('s:' + t, T, 512).col, true); if (T.bump) { P.bumpMap = texOf('sh:' + t, () => maps('s:' + t, T, 512).h, false); P.bumpScale = T.bump; } }
    if (t === 'fabric') { P.sheen = 0.35; P.sheenRoughness = 0.55; P.sheenColor = new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35); }
    const m = new THREE[t === 'fabric' ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](P);
    if (T?.m) m.userData.uv = T.m; if (t === 'wood' || o.grain) m.userData.grain = true; m.userData.soft = t === 'fabric' || t === 'leather';
    if (o.op != null) m.depthWrite = false;
    matCache.set(k, m);
  }
  return matCache.get(k);
}
// 그림을 그린 재질(액자·책·러그…). key 마다 한 번만 그린다
export function pic(key, w, h, draw, o = {}) {
  const k = 'pic|' + key;
  if (!matCache.has(k)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const P = { map: t, roughness: o.r ?? 0.8, metalness: o.m ?? 0, envMapIntensity: o.env ?? 1 };
    if (o.em) { P.emissive = '#ffffff'; P.emissiveMap = t; P.emissiveIntensity = o.em; }
    if (o.ds) P.side = THREE.DoubleSide; if (o.cut) P.alphaTest = 0.5;
    if (o.bump) { P.bumpMap = texOf('sh:' + o.bump, () => maps('s:' + o.bump, SURF[o.bump], 512).h, false); P.bumpScale = 1; }
    matCache.set(k, new THREE.MeshStandardMaterial(P));
  }
  return matCache.get(k);
}
export const shade = (hex, k) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + k))); return '#' + c.getHexString(); };
export const WOOD = '#8a5a3b', WALNUT = '#4a2b1c', OAK = '#c9a273', METAL = '#c8c8cc', BLACK = '#26262a', WHITE = '#f4f4f2', CHROME = '#e6e6ea', BRASS = '#b9935a';
export const metal = (c = METAL) => M(c, { r: 0.28, m: 0.85 });
// 거울: 3D 보기가 방에서 찍은 큐브맵을 입힌다(userData.mirror)
export const mirrorM = () => { const m = M('#f2f6f7', { r: 0.02, m: 0.92, env: 1.8, mir: 1 }); m.userData.mirror = true; return m; };
export const clear = () => M('#d3e6ec', { r: 0.03, op: 0.3, env: 2, ds: true });
export const glass = () => M('#d9ebf0', { r: 0.03, m: 0.1, op: 0.2, env: 1.8 });
export const glow = (c = '#fff3da', e = '#ffe2ae', k = 1.2) => M(c, { r: 0.6, em: e, ei: k, t: '' });

/* ---------- UV: 결 크기를 실제 크기에 맞춘다(상자처럼 면마다 펴기, 결은 긴 쪽으로) ---------- */
function fitUV(geo, m) {
  const T = m.userData.uv; if (!T || geo.userData.uvd) return; geo.userData.uvd = true;
  geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3()), sz = [s.x, s.y, s.z], g = m.userData.grain;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; if (!p || !n || !uv) return;
  const L = sz.indexOf(Math.max(...sz)), off = ((sz[0] * 7.13 + sz[1] * 3.77 + sz[2] * 5.31) * 13) % 1;
  if (/^(Cylinder|Sphere|Torus|Lathe)/.test(geo.type)) { const a = Math.PI * (sz[0] + sz[2]) / 2, b = sz[1]; for (let i = 0; i < uv.count; i++) { const x = uv.getX(i) * a / T, y = uv.getY(i) * b / T; if (g) uv.setXY(i, y + off, x); else uv.setXY(i, x, y); } return; }
  const ax = geo.userData.ax;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], nn = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const a = ax ? ax[i] : nn[0] > nn[1] && nn[0] > nn[2] ? 0 : nn[1] > nn[2] ? 1 : 2; let [u, v] = a === 0 ? [2, 1] : a === 1 ? [0, 2] : [0, 1];
    if (g && v === L) [u, v] = [v, u]; else if (g && u !== L && sz[v] > sz[u]) [u, v] = [v, u];
    uv.setXY(i, q[u] / T + off, q[v] / T + off * 3.7 % 1);
  }
}

/* ---------- 모양 도우미 ---------- */
export function add(g, geo, m, x = 0, y = 0, z = 0, ry = 0) { fitUV(geo, m); const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.y = ry; me.castShadow = !m.transparent; me.receiveShadow = true; g.add(me); return me; }
// 상자(가운데 기준)
export const bx = (g, m, w, h, d, x, y, z, ry) => add(g, new THREE.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)), m, x, y, z, ry);
// 모서리가 둥근 상자. 천·가죽이면 면이 살짝 부풀어 쿠션처럼 보인다(puff 로 조절)
export function roundBox(w, h, d, r, puff = 0) {
  r = Math.max(0.0005, Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005));
  const H = [w / 2, h / 2, d / 2], cs = r < 0.012 ? 1 : r < 0.035 ? 2 : 3, fs = puff ? 6 : 1;
  const line = (L) => { const o = [], f = L - r; for (let i = cs; i > 0; i--) o.push(-f - r * Math.tan(i / cs * Math.PI / 4)); for (let i = 0; i <= fs; i++) o.push(-f + 2 * f * i / fs); for (let i = 1; i <= cs; i++) o.push(f + r * Math.tan(i / cs * Math.PI / 4)); return o; };
  const ls = H.map(line), pos = [], nor = [], uv = [], ax = [], idx = [], cl = (v, a) => Math.max(-a, Math.min(a, v));
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, U = ls[u], V = ls[v], b0 = pos.length / 3;
    for (const pv of V) for (const pu of U) {
      const p = [0, 0, 0]; p[a] = s * H[a]; p[u] = pu; p[v] = pv;
      const q = p.map((e, i) => cl(e, H[i] - r)), n = p.map((e, i) => e - q[i]), l = Math.hypot(...n) || 1; for (let i = 0; i < 3; i++) { n[i] /= l; p[i] = q[i] + n[i] * r; }
      if (puff) { const A = 1 - (pu / H[u]) ** 2, B = 1 - (pv / H[v]) ** 2; p[a] += s * puff * A * A * B * B; n[u] += puff * 4 * A * pu / H[u] ** 2 * B * B; n[v] += puff * 4 * B * pv / H[v] ** 2 * A * A; const k = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= k; }
      pos.push(...p); nor.push(...n); uv.push(pu / w + 0.5, pv / h + 0.5); ax.push(a);
    }
    const nu = U.length; for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < nu; i++) { const q = b0 + j * nu + i; s > 0 ? idx.push(q, q + 1, q + nu + 1, q, q + nu + 1, q + nu) : idx.push(q, q + nu + 1, q + 1, q, q + nu, q + nu + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.ax = ax; return g;
}
export const rb = (g, m, w, h, d, x, y, z, r = 0.04, ry = 0, puff) => add(g, roundBox(w, h, d, r, puff ?? (m.userData.soft && Math.min(w, h, d) > 0.03 ? Math.min(0.022, Math.min(w, h, d) * 0.14) : 0)), m, x, y, z, ry);
export const cy = (g, m, r1, r2, h, x, y, z, seg = 24) => add(g, new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
export const sp = (g, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const me = add(g, new THREE.SphereGeometry(r, 24, 16), m, x, y, z); me.scale.set(sx, sy, sz); return me; };
// 돌림 모양: 옆선 [[반지름, 높이], …]
export const lt = (g, m, pts, x = 0, y = 0, z = 0, seg = 32) => add(g, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(Math.max(a, 0.0001), b)), seg), m, x, y, z);
// 옆선을 부드럽게 이은 돌림 모양
export const lts = (g, m, pts, x, y, z, seg = 44) => lt(g, m, new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal').getPoints(pts.length * 7).map((p) => [p.x, p.y]), x, y, z, seg);
export const tor = (g, m, r, t, x, y, z, arc = Math.PI * 2, seg = 32) => add(g, new THREE.TorusGeometry(r, t, 8, seg, arc), m, x, y, z);
// 두 점을 잇는 막대
export function rod(g, m, a, b, r = 0.01, r2 = r, seg = 8) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), me = cy(g, m, r2, r, d.length(), 0, 0, 0, seg); me.position.copy(A.add(B).multiplyScalar(0.5)); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return me; }
// 점을 따라가는 관
export const tube = (g, m, pts, r = 0.01, n = 24, seg = 8) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, seg), m);
// 한쪽 면만 보이는 그림 판(+z 를 봄)
export const plane = (g, m, w, h, x, y, z, ry) => { const e = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z, ry); e.castShadow = false; return e; };
// 휘어진 잎 하나: 밑이 원점, 위(+y)로 자라 +z 로 휜다. fold = 가운데로 접힌 정도, k = 가장 넓은 자리(작을수록 밑쪽)
export function leaf(g, m, [x, y, z], az, tilt, L, W, bend = 0.6, o = {}) {
  const n = o.n || 6, pos = [], uv = [], idx = []; let py = 0, pz = 0, a = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = o.flat ? W / 2 : W / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, o.k || 0.8) * 0.97 + 0.03)), 0.85), f = (o.fold ?? 0.25) * w;
    for (const s of [-1, 0, 1]) { pos.push(s * w, py + Math.sin(a) * (s ? f : 0), pz - Math.cos(a) * (s ? -f : 0)); uv.push(s / 2 + 0.5, t); }
    a = bend * (i + 1) / n; py += Math.cos(a) * L / n; pz += Math.sin(a) * L / n;
    if (i < n) { const b = i * 3; idx.push(b, b + 1, b + 4, b, b + 4, b + 3, b + 1, b + 2, b + 5, b + 1, b + 5, b + 4); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const me = add(g, geo, m, x, y, z); me.rotation.set(tilt, az, 0, 'YXZ'); return me;
}
// 같은 재질끼리 메시 하나로 합친다(그리기 횟수를 줄임). 움직이는 부분은 넣지 않는다
export function fuse(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), out = new THREE.Group();
  g.traverse((o) => { if (!o.isMesh) return; const k = o.material.uuid + (o.castShadow ? 1 : 0) + (o.renderOrder || 0); if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
  for (const l of by.values()) {
    let nv = 0, ni = 0; for (const o of l) { const q = o.geometry; nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(), mt = new THREE.Matrix4(); let a = 0, b = 0;
    for (const o of l) {
      const q = o.geometry, p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv; mt.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(mt); const flip = mt.determinant() < 0;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mt).toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } }
      const c = q.index ? q.index.count : p.count; for (let i = 0; i < c; i += 3) { const x = q.index ? q.index.getX(i) : i, y = q.index ? q.index.getX(i + 1) : i + 1, z = q.index ? q.index.getX(i + 2) : i + 2; I[b + i] = a + x; I[b + i + 1] = a + (flip ? z : y); I[b + i + 2] = a + (flip ? y : z); }
      a += p.count; b += c; q.dispose();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(geo, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = true; m.renderOrder = l[0].renderOrder; out.add(m);
  }
  return out;
}
// 다리 넷(가늘어지는 다리)
export function legs(g, m, w, d, h, ins = 0.04, r = 0.02, r2) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(g, m, r, r2 ?? r, h, sx * (w / 2 - ins), h / 2, sz * (d / 2 - ins), 12); }
// 손잡이: 양 끝 받침 + 둥근 막대
export const handle = (g, x, y, z, wl = 0.12, vert = false) => { const m = metal('#b7b2a8'), h = wl / 2, v = vert ? [0, 1] : [1, 0]; for (const s of [-1, 1]) bx(g, m, 0.007, 0.007, 0.022, x + v[0] * s * h * 0.8, y + v[1] * s * h * 0.8, z); return rod(g, m, [x - v[0] * h, y - v[1] * h, z + 0.012], [x + v[0] * h, y + v[1] * h, z + 0.012], 0.0055); };
// 앞면에서 본 서랍장 서랍 줄
export function drawers(g, m, w, h0, h1, z, cols = 1, rows = 3) {
  const gap = 0.004, cw = w / cols, rh = (h1 - h0) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + cw * (i + 0.5), y = h0 + rh * (j + 0.5);
    rb(g, m, cw - gap * 2, rh - gap * 2, 0.02, x, y, z, 0.003);
    handle(g, x, y + rh * 0.18, z + 0.02, Math.min(0.14, cw * 0.35));
  }
}
// 문짝 판: 테두리(선틀)와 안으로 들어간 판
export function shaker(g, m, w, h, x, y, z, f = 0.06) {
  const t = 0.02; f = Math.min(f, w * 0.25, h * 0.25);
  bx(g, m, w - f, h - f, 0.008, x, y, z - 0.005);
  for (const s of [-1, 1]) { bx(g, m, f, h, t, x + s * (w - f) / 2, y, z); bx(g, m, w - 2 * f, f, t, x, y + s * (h - f) / 2, z); }
}
// P(부분, 기본색) = 그 부분 색(사용자가 바꿨으면 그 색). 고르지 않은 부분은 기본색
export const pd = (k, def) => def;
export function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/* ---------- 책: 책등 48가지를 한 장에 그려 두고, 책장 하나의 책을 메시 하나로 ---------- */
const TITLES = ['Moby Dick', 'Emma', 'Walden', 'Dracula', 'Ulysses', 'Faust', 'Hamlet', 'The Odyssey', 'Jane Eyre', 'Middlemarch', 'Persuasion', 'Candide', 'The Iliad', 'Don Quixote', 'Frankenstein', 'War and Peace', 'Great Expectations', 'Kim', 'Utopia', 'Meditations', 'The Republic', 'Leaves of Grass', 'Macbeth', 'The Prince', 'Architecture', 'Gardens', 'Atlas', 'Cooking', 'Light', 'Houses', 'Botany', 'Cinema'];
const BOOKC = ['#7d2b25', '#23405e', '#c59a45', '#2f5642', '#e9e1d0', '#4d3357', '#c4643d', '#24262b', '#8a9aa3', '#d8c9ad', '#93503c', '#3e6b72', '#f0ece2', '#5f6b3c', '#b8483f', '#16314a'];
const NB = 48, CW = 40, CH = 300;
const bookMat = () => pic('spines', NB * CW, CH + 24, (x, W) => {
  const r = rng(77);
  for (let i = 0; i < NB; i++) {
    const c = BOOKC[(i * 7) % BOOKC.length], l = hsl(c).l, ink = l > 0.6 ? '#3a2f26' : ['#e8d3a0', '#f1ece0', '#d9b96c'][i % 3], X = i * CW; x.fillStyle = c; x.fillRect(X, 0, CW, CH);
    const gr = x.createLinearGradient(X, 0, X + CW, 0); gr.addColorStop(0, 'rgba(0,0,0,.34)'); gr.addColorStop(0.25, 'rgba(255,255,255,.1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.36)'); x.fillStyle = gr; x.fillRect(X, 0, CW, CH);
    x.fillStyle = ink; const st = i % 4;
    if (st === 0) for (const y of [16, 22, 74, 80, 262, 268]) x.fillRect(X + 3, y, CW - 6, 1.6);
    if (st === 1) { x.fillStyle = shade(c, l > 0.5 ? -0.25 : 0.25); x.fillRect(X, 36, CW, 60); x.fillStyle = ink; }
    if (st === 2) { x.fillRect(X, 250, CW, 3); x.beginPath(); x.arc(X + CW / 2, 274, 6, 0, 7); x.fill(); }
    x.save(); x.translate(X + CW / 2, 170); x.rotate(Math.PI / 2); x.font = `${i % 3 ? 600 : 700} ${17 + (i % 3) * 2}px ${i % 2 ? 'Georgia,serif' : 'Inter,sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(TITLES[i % TITLES.length], 0, 0, 150); x.restore();
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.07})`; x.fillRect(X + r() * CW, r() * CH, 1 + r() * 2, 2 + r() * 16); }
  }
  x.fillStyle = '#efe6d2'; x.fillRect(0, CH, W, 24); for (let k = 0; k < W; k += 2) { x.fillStyle = `rgba(120,95,60,${0.08 + r() * 0.22})`; x.fillRect(k, CH, 1, 24); } // 종이 옆면
}, { r: 0.75 });
// list: [{ x, y, z(가운데), w 두께, h 키, d 깊이, i 책 번호, a 기울기(z축), lay 눕힘 }]
export function booksMesh(g, list) {
  const pos = [], nor = [], uv = [], idx = [], TH = CH + 24;
  const F = [[[0, 0, 1], [1, 0, 0], [0, 1, 0], 's'], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 'p'], [[1, 0, 0], [0, 0, -1], [0, 1, 0], 'c'], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 'c'], [[0, 1, 0], [1, 0, 0], [0, 0, -1], 'p'], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 'p']];
  for (const b of list) {
    const c = Math.cos(b.a || 0), s = Math.sin(b.a || 0), rot = ([x, y, z]) => b.lay ? [y, -x, z] : [x * c - y * s, x * s + y * c, z], H = [b.w / 2, b.h / 2, b.d / 2], i = ((b.i % NB) + NB) % NB, U0 = i / NB, dU = 1 / NB, yp = 24 / TH, ry = b.ry || 0, cr = Math.cos(ry), sr = Math.sin(ry);
    for (const [n, e, u, k] of F) {
      const b0 = pos.length / 3, spin = ([x, y, z]) => [x * cr + z * sr, y, -x * sr + z * cr], N = spin(rot(n));
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = spin(rot([0, 1, 2].map((a) => (n[a] + e[a] * p + u[a] * q) * H[a]))); pos.push(b.x + v[0], b.y + v[1], b.z + v[2]); nor.push(...N); const a = (p + 1) / 2, t = (q + 1) / 2; if (k === 's') uv.push(U0 + a * dU, yp + t * (1 - yp)); else if (k === 'c') uv.push(U0 + dU * (0.42 + a * 0.02), 0.94 + t * 0.01); else uv.push(U0 + a * dU, t * yp); }
      idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  return add(g, geo, bookMat());
}
// 선반 한 칸(x0~x1, 바닥 y, 안 높이 sh)에 책을 꽂는다. fill = 채우는 정도
export function shelfBooks(list, x0, x1, y, sh, d, r, fill = 0.9) {
  let x = x0 + 0.006, run = Math.floor(r() * NB); const cap = Math.min(sh * 0.94, 0.33);
  while (x < x1 - 0.02) {
    const k = r();
    if (k > fill) { // 빈 곳 또는 눕힌 책 더미
      const w = 0.17 + r() * 0.06; if (x + w > x1 || r() < 0.4) { x += 0.05 + r() * 0.08; continue; }
      let yy = y; const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const t = 0.018 + r() * 0.022; if (yy + t > y + sh * 0.85) break; list.push({ x: x + w / 2 + (r() - 0.5) * 0.012, y: yy + t / 2, z: 0.004, w: t, h: w - i * 0.008, d: d * 0.78, i: run++ * 5, lay: true }); yy += t; } x += w + 0.012; continue;
    }
    const set = r() < 0.18 ? 3 + Math.floor(r() * 4) : 1, w = 0.014 + r() * r() * 0.034, h = cap * (0.66 + r() * 0.34), dd = d * (0.68 + r() * 0.16), id = run += 3; // 가끔 같은 책이 이어지는 전집
    for (let j = 0; j < set && x + w < x1; j++) { list.push({ x: x + w / 2, y: y + h / 2, z: (d - dd) / 2 - 0.022 + (r() - 0.5) * 0.008, w: w - 0.0008, h, d: dd, i: id }); x += w; }
    if (r() < 0.07 && x + 0.07 < x1) { const h2 = cap * (0.7 + r() * 0.2), a = 0.2; list.push({ x: x + 0.012 + Math.sin(a) * h2 / 2 + 0.006, y: y + Math.cos(a) * h2 / 2 + 0.003, z: 0, w: 0.02, h: h2, d: d * 0.74, i: ++run * 3, a: a }); x += Math.sin(a) * h2 + 0.035; }
  }
}
// 책 표지(책상 위 책)
export const cover = (i) => pic('cover' + i, 180, 256, (x, w, h) => {
  const c = BOOKC[(i * 5 + 1) % BOOKC.length], l = hsl(c).l, ink = l > 0.6 ? '#2d2620' : '#f3ead6'; x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 9, h);
  x.strokeStyle = x.fillStyle = ink; x.lineWidth = 2; if (i % 3 === 0) x.strokeRect(20, 14, w - 34, h - 28); if (i % 3 === 1) { x.globalAlpha = 0.85; x.beginPath(); x.arc(w / 2 + 4, 165, 46, 0, 7); x.fill(); x.globalAlpha = 1; } if (i % 3 === 2) for (let k = 0; k < 7; k++) x.fillRect(24, 140 + k * 13, w - 44 - k * 14, 5);
  x.font = '700 24px Georgia,serif'; x.textAlign = 'center'; x.fillText(TITLES[(i * 3) % TITLES.length], w / 2 + 4, 66, w - 44); x.font = '500 11px Inter,sans-serif'; x.fillText('EP LIBRARY', w / 2 + 4, 92);
}, { r: 0.55 });
