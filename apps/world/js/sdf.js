// 거리 함수(SDF)로 모양을 짜서 하나의 닫힌 매끈한 메시로 만든다(머리·수염용).
// 도형은 (x,y,z) → 거리(안쪽 음수). smin 으로 부드럽게 붙이고 smax 로 부드럽게 깎는다.
// mesh() 는 naive surface nets: 부호가 바뀌는 칸마다 정점 하나 → 이웃 칸끼리 사각형. 표면에서 먼 덩어리 칸은 건너뛴다.
import * as THREE from 'three';

export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { return -smin(-a, -b, k); }

// 타원체(iq 근사, 바깥쪽 거리 하한)
export function ellipsoid(cx, cy, cz, rx, ry, rz) {
  return (x, y, z) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = Math.sqrt(px * px + py * py + pz * pz);
    const k1 = Math.sqrt((px * px) / (rx * rx) + (py * py) / (ry * ry) + (pz * pz) / (rz * rz));
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
}
export const sphere = (cx, cy, cz, r) => { const f = (x, y, z) => len3(x - cx, y - cy, z - cz) - r; f.b = [cx, cy, cz, r]; return f; };
// 굵기가 r1 → r2 로 줄어드는 캡슐(iq sdRoundCone): 끝이 둥글게 모이는 다발
export function cone(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const f = (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], yy = px * bx + py * by + pz * bz, zz = yy - l2;
    const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
  f.b = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.sqrt(l2) / 2 + Math.max(r1, r2)];
  return f;
}
// 점들을 잇는 다발(마디마다 굵기): 여러 cone 을 이어 붙임
export function lock(pts, rads) {
  const segs = []; for (let i = 0; i < pts.length - 1; i++) segs.push(cone(pts[i], pts[i + 1], rads[i], rads[i + 1]));
  return group(segs, 0.004);
}
// 도형 여럿을 부드럽게 합침. 도형에 경계 구 .b = [cx,cy,cz,r] 가 있으면 먼 것은 계산하지 않는다
export function group(list, k) {
  if (list.length > 12 && list.every((f) => f.b)) return gridGroup(list, k);
  const out = (x, y, z) => {
    let d = 1e9;
    for (const f of list) {
      if (f.b) { const bd = len3(x - f.b[0], y - f.b[1], z - f.b[2]) - f.b[3]; if (bd > d + k) continue; }
      d = d > 1e8 ? f(x, y, z) : smin(d, f(x, y, z), k);
    }
    return d;
  };
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ok = list.length > 0;
  for (const f of list) { if (!f.b) { ok = false; break; } for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], f.b[i] - f.b[3]); hi[i] = Math.max(hi[i], f.b[i] + f.b[3]); } }
  if (ok) { const c = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2); out.b = [...c, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2]; }
  return out;
}

// 도형이 많을 때: 5cm 격자 칸마다 닿을 수 있는 도형만 모아 두고 그것만 계산(칸에 아무것도 없으면 바깥 = 양수)
function gridGroup(list, k) {
  const C = 0.05, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const f of list) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], f.b[i] - f.b[3] - C); hi[i] = Math.max(hi[i], f.b[i] + f.b[3] + C); }
  const n = [0, 1, 2].map((i) => Math.max(1, Math.ceil((hi[i] - lo[i]) / C))), cells = new Array(n[0] * n[1] * n[2]);
  const reach = C * 0.87 + k * 2 + C; // 칸 중심에서 이만큼 안이면 그 칸의 점에 영향
  for (let a = 0; a < n[0]; a++) for (let b = 0; b < n[1]; b++) for (let c = 0; c < n[2]; c++) {
    const cx = lo[0] + (a + 0.5) * C, cy = lo[1] + (b + 0.5) * C, cz = lo[2] + (c + 0.5) * C, L = [];
    for (const f of list) if (len3(cx - f.b[0], cy - f.b[1], cz - f.b[2]) - f.b[3] < reach) L.push(f);
    cells[(c * n[1] + b) * n[0] + a] = L;
  }
  const out = (x, y, z) => {
    const a = Math.floor((x - lo[0]) / C), b = Math.floor((y - lo[1]) / C), c = Math.floor((z - lo[2]) / C);
    if (a < 0 || b < 0 || c < 0 || a >= n[0] || b >= n[1] || c >= n[2]) return C;
    const L = cells[(c * n[1] + b) * n[0] + a]; if (!L.length) return C;
    let d = L[0](x, y, z); for (let i = 1; i < L.length; i++) d = smin(d, L[i](x, y, z), k);
    return d;
  };
  out.b = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2];
  return out;
}

// SDF → BufferGeometry. box = [x0,y0,z0,x1,y1,z1], h = 칸 크기. 정점 색 = 오목한 곳 어둡게(AO) + 위쪽 둥근 면 밝은 띠(윤기)
export function mesh(f, box, h, o = {}) {
  const [x0, y0, z0] = box, nx = Math.ceil((box[3] - x0) / h) + 1, ny = Math.ceil((box[4] - y0) / h) + 1, nz = Math.ceil((box[5] - z0) / h) + 1;
  const V = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  // 4칸 덩어리마다 가운데를 먼저 재서, 표면에서 멀면 덩어리 전체를 그 값으로 채운다
  const B = 4, far = B * h * 0.9 * 1.5;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const cv = f(x0 + (bi + B / 2) * h, y0 + (bj + B / 2) * h, z0 + (bk + B / 2) * h), skip = Math.abs(cv) > far;
    for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++)
      V[id(i, j, k)] = skip ? cv : f(x0 + i * h, y0 + j * h, z0 + k * h) || 1e-7;
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { cv[c] = V[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (cv[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++;
    }
    vid[id(i, j, k)] = pos.length / 3; pos.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  }
  const idx = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = V[id(i, j, k)] < 0;
    if (v0 !== (V[id(i + 1, j, k)] < 0)) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !v0);
    if (v0 !== (V[id(i, j + 1, k)] < 0)) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !v0);
    if (v0 !== (V[id(i, j, k + 1)] < 0)) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !v0);
  }
  // 법선 = 기울기, 색 = AO·윤기 띠. 둘 다 이미 잰 격자 값을 삼선형으로 읽어서(다시 계산하지 않음)
  const nv = pos.length / 3, nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), e = h;
  f = (x, y, z) => {
    let gx = (x - x0) / h, gy = (y - y0) / h, gz = (z - z0) / h;
    gx = Math.min(nx - 1.001, Math.max(0, gx)); gy = Math.min(ny - 1.001, Math.max(0, gy)); gz = Math.min(nz - 1.001, Math.max(0, gz));
    const i = gx | 0, j = gy | 0, k = gz | 0, u = gx - i, v = gy - j, w = gz - k;
    const c00 = V[id(i, j, k)] * (1 - u) + V[id(i + 1, j, k)] * u, c10 = V[id(i, j + 1, k)] * (1 - u) + V[id(i + 1, j + 1, k)] * u;
    const c01 = V[id(i, j, k + 1)] * (1 - u) + V[id(i + 1, j, k + 1)] * u, c11 = V[id(i, j + 1, k + 1)] * (1 - u) + V[id(i + 1, j + 1, k + 1)] * u;
    return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w;
  };
  const ring = o.ring ?? 0.14, aoK = o.ao ?? 1;
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    let occ = 0; for (const [d, w] of [[0.008, 0.5], [0.018, 0.3], [0.032, 0.2]]) occ += (w * Math.max(0, d - f(x + gx * d, y + gy * d, z + gz * d))) / d;
    const shine = ring * ss(0.35, 0.6, gy) * (1 - ss(0.75, 0.95, gy)) * (o.shineAt ? o.shineAt(x, y, z) : 1);
    const c = Math.max(0.35, 1 - 0.9 * aoK * occ) * (1 + shine) * (o.tint ? o.tint(x, y, z) : 1);
    col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = c;
  }
  // 면 방향을 기울기에 맞춘다(FrontSide 로 그려도 뒤집힌 면 없음)
  const P = (q) => [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]];
  for (let t = 0; t < idx.length; t += 3) {
    const a = P(idx[t]), b = P(idx[t + 1]), c = P(idx[t + 2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx, q = idx[t];
    if (cx * nor[q * 3] + cy * nor[q * 3 + 1] + cz * nor[q * 3 + 2] < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
