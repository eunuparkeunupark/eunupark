// 머리 모양(look.js 의 HAIRS). 피규어 조각 머리처럼 또렷한 "다발"을 쌓아 만든다:
// 다발 하나 = 두피를 따라 흐르는 곡선을 렌즈 모양 단면으로 쓸어 만든 닫힌 메시(뿌리는 두피 속, 끝은 뾰족).
// 다발끼리 녹여 붙이지 않고 겹쳐 쌓아서 사이 홈이 그대로 보이고, 명암은 정점 색(뿌리 어둡게·아랫면 그림자·끝 밝게).
// 밑에는 머리선에서 깎은 얇은 바탕 모자(shell)를 깔아 다발 틈으로 두피가 보이지 않게 한다.
// buzz 는 점 텍스처 껍데기 + 아래로 흐려지는 Taper Fade(정점 알파), 뽀글은 작은 구슬 송이를 2겹으로 쌓는다.
// 수염(Full Beard·턱수염)만 거리 함수(js/sdf.js)로 빚는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mustacheGeo } from './cat.js';
import { len3, smax, ellipsoid, mesh } from './sdf.js';

const R = 0.21; // 두개골 반지름(머리 그룹 기준, 얼굴 +z, 눈 y 0.02, 눈썹 ≈ 0.075)
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// |φ|(0 = 앞, π = 뒤) → 값 표를 부드럽게 잇는다
const table = (rows) => (p) => {
  p = Math.abs(p);
  for (let i = 1; i < rows.length; i++) if (p <= rows[i][0]) { const [a, va] = rows[i - 1], [b, vb] = rows[i]; const k = ss(0, 1, (p - a) / (b - a)); return va + (vb - va) * k; }
  return rows[rows.length - 1][1];
};
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// 껍데기: P = { hl(φ) 머리선 높이(정규화 y), thick(d, φ), alphaAt(y, φ, h) 있으면 투명하게 흐림(Taper Fade) }
// 구의 세로줄마다 머리선 바로 아래 정점을 머리선 위로 끌어올려 가장자리가 머리선을 따라가게 하고, 그 아래는 버린다.
function shell(P, ws = 200, hs = 120) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const pos = g.attributes.position, n = pos.count, CN = P.alphaAt ? 4 : 3, col = new Float32Array(n * CN), drop = new Uint8Array(n), d = new THREE.Vector3();
  for (let ix = 0; ix <= ws; ix++) {
    const ps = (ix / ws) * Math.PI * 2, sx = -Math.cos(ps), sz = Math.sin(ps), phi = Math.atan2(sx, sz);
    const h = P.hl(phi);
    let snapped = -1;
    for (let iy = 0; iy <= hs; iy++) {
      const i = iy * (ws + 1) + ix, th = (iy / hs) * Math.PI;
      let y = Math.cos(th), edge = false;
      if (y < h) {
        if (snapped >= 0) { drop[i] = 1; pos.setXYZ(i, pos.getX(snapped), pos.getY(snapped), pos.getZ(snapped)); for (let k = 0; k < CN; k++) col[i * CN + k] = col[snapped * CN + k]; continue; }
        snapped = i; edge = true; y = h;
      }
      const rr = Math.sqrt(Math.max(0, 1 - y * y)); d.set(sx * rr, y, sz * rr);
      const t = P.thick(d, phi), r = R + (edge ? Math.max(0.002, t * 0.4) : t);
      pos.setXYZ(i, d.x * r, d.y * r, d.z * r);
      const c = P.shade ?? (0.8 + 0.2 * ss(h, h + 0.22, y));
      col[i * CN] = col[i * CN + 1] = col[i * CN + 2] = c; if (CN === 4) col[i * CN + 3] = P.alphaAt(y, phi, h);
    }
  }
  const idx = g.index.array, out = [];
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (drop[a] + drop[b] + drop[c] < 2) out.push(a, b, c); }
  g.setIndex(out); g.setAttribute('color', new THREE.BufferAttribute(col, CN));
  g.computeVertexNormals();
  return g;
}

// ── 다발 ──
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 두피 위 방향(정규화 높이 yn, 방위 φ: 0 = 앞, + = +x 쪽)
const U = (yn, phi) => { const q = Math.sqrt(Math.max(0, 1 - yn * yn)); return V(Math.sin(phi) * q, yn, Math.cos(phi) * q); };
// 단위 벡터 u 에서 dir 쪽으로 두피(구면)를 따라 ang 만큼 간 점
function walk(u, dir, ang) {
  const t = dir.clone().addScaledVector(u, -dir.dot(u)); if (t.lengthSq() < 1e-10) return u.clone();
  t.normalize(); return u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t, Math.sin(ang)).normalize();
}
// 두피를 따라 흐르는 경로: 시작 u0, 방향 d(u, t), 길이 L(m), 높이 lift(t)
function flow(u0, d, L, lift, n = 6) {
  const pts = []; let u = u0.clone();
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(u.clone().multiplyScalar(R + lift(t))); if (i < n) u = walk(u, typeof d === 'function' ? d(u, t) : d, L / n / R); }
  return pts;
}
const lin = (a, b) => (t) => a + (b - a) * t;
// 끝을 바깥(+ 아래·옆)으로 튕긴 점 하나를 덧붙인다
function flick(pts, out = 0.03, down = 0, side = V(0, 0, 0)) {
  const a = pts[pts.length - 1], b = pts[pts.length - 2], t = a.clone().sub(b).normalize(), o = a.clone().normalize();
  pts.push(a.clone().addScaledVector(t, 0.03).addScaledVector(o, out).add(V(0, -down, 0)).add(side));
  return pts;
}

// 다발 메시: pts 를 지나는 곡선을 렌즈 단면(폭 w, 두께 th)으로 쓸어 만든다. 끝은 점으로 모인다.
// o: { w, th, seg, rad, pow(끝 좁아지는 빠르기), blunt(0~1, 끝을 뭉툭하게), dark(뿌리 어둡기) }
function lock(pts, o = {}) {
  const W = o.w ?? 0.03, TH = o.th ?? 0.012, seg = o.seg ?? 18, rad = o.rad ?? 10, pw = o.pow ?? 0.9, blunt = o.blunt ?? 0;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const pos = [], col = [], idx = [];
  let prevB = null;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), T = curve.getTangentAt(t), out = p.clone().normalize();
    let B = T.clone().cross(out); if (B.lengthSq() < 1e-8) B = prevB ? prevB.clone() : V(1, 0, 0); B.normalize();
    if (prevB && B.dot(prevB) < 0) B.negate(); prevB = B;
    const N = B.clone().cross(T).normalize(); // 바깥쪽
    const root = 0.55 + 0.45 * ss(0, 0.22, t), tip = Math.pow(Math.max(0, 1 - t), pw), bl = blunt * ss(0.7, 1, t);
    const w = W * root * (tip * (1 - bl) + bl * Math.max(0.35, 1 - t) * 0.6), th = TH * (0.7 + 0.3 * root) * Math.pow(Math.max(0, 1 - t), pw * 0.6) * (1 - bl) + bl * TH * 0.35 * (1 - t);
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * w, y = sa * th * (sa < 0 ? 0.55 : 1);
      pos.push(p.x + B.x * x + N.x * y, p.y + B.y * x + N.y * y, p.z + B.z * x + N.z * y);
      const c = (0.7 + 0.3 * ss(0.05, 0.75, t)) * (0.6 + 0.4 * (0.5 + 0.5 * sa)) * (o.dark ?? 1);
      col.push(c, c, c);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * rad + j, b = i * rad + ((j + 1) % rad), c = a + rad, d = b + rad;
    idx.push(a, c, b, b, c, d);
  }
  // 뿌리 마개
  const p0 = curve.getPointAt(0), T0 = curve.getTangentAt(0), cIdx = pos.length / 3;
  pos.push(p0.x - T0.x * 0.004, p0.y - T0.y * 0.004, p0.z - T0.z * 0.004); col.push(0.5, 0.5, 0.5);
  for (let j = 0; j < rad; j++) idx.push(cIdx, j, (j + 1) % rad);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // 면이 바깥을 보게(가운데 마디 첫 면의 법선이 바깥쪽이 아니면 뒤집는다)
  const m = Math.floor(seg / 2) * rad + Math.floor(rad / 4), nrm = V(g.attributes.normal.getX(m), g.attributes.normal.getY(m), g.attributes.normal.getZ(m));
  const pm = curve.getPointAt(Math.floor(seg / 2) / seg), vm = V(pos[m * 3], pos[m * 3 + 1], pos[m * 3 + 2]).sub(pm);
  if (nrm.dot(vm) < 0) { for (let k = 0; k < idx.length; k += 3) { const s = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = s; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const mirror = (pts) => pts.map((p) => V(-p.x, p.y, p.z));
// 바탕 모자(머리선 표 rows, 두께)
const capOf = (rows, t = 0.008, shade = 0.62) => { const g = shell({ hl: table(rows), thick: () => t, shade }, 120, 72); g.deleteAttribute('uv'); return g; };
const merge = (gs) => mergeGeometries(gs.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }));

// ── 스타일 ── 각 함수는 { g: 합친 기하, parts?: [[이름, 기하, 위치, 바라볼 점|회전]] } 를 돌려준다
const PI = Math.PI;
const towards = (target) => (u) => target.clone().sub(u); // 두피 위에서 target 쪽으로
const angTo = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
const spread = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
// 아래로 늘어진 긴 다발: 위 yn0 에서 두피를 따라 내려오다 yEnd 까지 곧게 떨어진다(fl: 끝에서 바깥으로 벌어짐, curl: 안으로 말림)
function hang(phi, yn0, yEnd, { r = 0.232, fl = 0.01, curl = 0, lift = 0.012 } = {}) {
  const e = V(Math.sin(phi), 0, Math.cos(phi)), pts = [];
  for (const yn of [yn0, (yn0 + 0.1) / 2, 0.1, -0.15]) if (yn <= yn0) pts.push(U(yn, phi).multiplyScalar(R + lift));
  const y1 = Math.max(yEnd + 0.04, -0.1);
  pts.push(e.clone().multiplyScalar(r).setY(y1));
  if (yEnd < y1 - 0.1) pts.push(e.clone().multiplyScalar(r + fl * 0.5).setY((y1 + yEnd) / 2));
  pts.push(e.clone().multiplyScalar(r + fl - curl).setY(yEnd));
  return pts;
}

const STYLES = {
  // 올빽(Kabbit Slicked Back): 이마에서 솟았다가 뒤로 넘어가는 큰 다발, 끝은 뒤통수에서 뾰족하게 튄다. 귀는 드러남
  slick() {
    const rows = [[0, 0.5], [0.5, 0.48], [0.9, 0.32], [1.25, 0.16], [1.5, 0.0], [1.9, -0.3], [2.5, -0.48], [PI, -0.55]], L = [];
    // 앞: 이마 위로 크게 솟았다가 한쪽으로 살짝 돌며 뒤로 넘어가는 넓은 다발, 끝은 정수리 뒤에서 위로 튄다
    spread(-0.62, 0.62, 6).forEach((p, i) => L.push(lock(flick(flow(U(0.5, p), V(0.28 + Math.sin(p) * 0.25, 0.05, -1), 0.31 + 0.02 * (i % 2), (t) => 0.014 + 0.03 * ss(0, 0.22, t) * (1 - ss(0.3, 1, t))), 0.028, -0.008), { w: 0.072, th: 0.03, pow: 0.8 })));
    spread(-0.75, 0.55, 5).forEach((p) => L.push(lock(flick(flow(U(0.86, p), V(0.3 + Math.sin(p) * 0.3, 0, -1), 0.2, (t) => 0.02 + 0.01 * (1 - t)), 0.012, 0), { w: 0.07, th: 0.026, pow: 0.85 })));
    for (const s of [-1, 1]) for (const [p, y] of [[0.85, 0.36], [1.12, 0.22], [1.4, 0.08]]) L.push(lock(flick(flow(U(y + 0.04, s * p), V(0, 0.12, -1), 0.21, (t) => 0.012 + 0.012 * (1 - t)), 0.025, 0.005), { w: 0.055, th: 0.018, pow: 0.75 }));
    for (const p of spread(1.9, 2 * PI - 1.9, 6)) L.push(lock(flick(flow(U(0.5, p), V(0, -1, 0), 0.16, () => 0.013), 0.018), { w: 0.078, th: 0.018, pow: 0.55 }));
    return { g: merge([capOf(rows), ...L]) };
  },
  // 가르마(그림): -x 쪽 가르마에서 넓은 쪽은 이마를 비스듬히 덮는 웨이브, 좁은 쪽은 짧게, 끝은 지그재그
  part() {
    const rows = [[0, 0.46], [0.6, 0.42], [1.1, 0.14], [1.5, -0.15], [2.2, -0.45], [PI, -0.52]], L = [];
    const PP = -0.38;
    [[0.72, 0.3, 0.07], [0.8, 0.29, 0.04], [0.87, 0.27, 0.02], [0.93, 0.25, 0.0], [0.97, 0.24, -0.02]].forEach(([y, len, dz], i) =>
      L.push(lock(flick(flow(U(y, PP + 0.05), V(1, -0.32 - i * 0.05, 0.35 + dz * 3), len, (t) => 0.014 + 0.024 * Math.sin(PI * t) * (1 - t * 0.5)), 0.012, 0.012), { w: 0.056, th: 0.018, pow: 1 })));
    for (const [y, len] of [[0.74, 0.12], [0.82, 0.13], [0.9, 0.12]]) L.push(lock(flick(flow(U(y, PP - 0.05), V(-1, -0.6, 0.15), len, (t) => 0.013 + 0.01 * Math.sin(PI * t)), 0.008, 0.01), { w: 0.042, th: 0.015 }));
    for (const p of spread(-0.9, 1.0, 5)) L.push(lock(flick(flow(U(0.97, PP + 0.1), V(Math.sin(p) * 0.6, 0, -1), 0.3, () => 0.016), 0.02, 0.01), { w: 0.05, th: 0.016 }));
    for (const p of spread(1.4, 2 * PI - 1.4, 7)) L.push(lock(flick(flow(U(0.5, p), V(0, -1, 0), 0.18, () => 0.013), 0.018, 0.008), { w: 0.07, th: 0.017, pow: 0.7 }));
    return { g: merge([capOf(rows), ...L]) };
  },
  // 뾰족머리(그림): 이마로 내려오는 뾰족 다발(M 지그재그) + 정수리·뒤는 바깥으로 뻗친 가시
  spiky() {
    const rows = [[0, 0.42], [0.7, 0.4], [1.1, 0.16], [1.5, -0.1], [2.2, -0.45], [PI, -0.52]], L = [];
    spread(-0.66, 0.66, 7).forEach((p, i) => L.push(lock(flick(flow(U(0.8, p * 0.85), V(p * 0.3, -1, 0.15), i % 2 ? 0.1 : 0.15, (t) => 0.014 + 0.006 * t), 0.02, 0.01), { w: 0.04, th: 0.015, pow: 1.1 })));
    for (const [y, a, b, n] of [[0.9, -2.2, 2.2, 5], [0.62, 0.8, 2 * PI - 0.8, 8], [0.25, 1.25, 2 * PI - 1.25, 8]]) for (const p of spread(a, b, n)) {
      if (y > 0.8 && Math.abs(p) < 0.5) continue;
      L.push(lock(flick(flow(U(y, p), y > 0.8 ? V(Math.sin(p), 0, Math.cos(p)) : V(0, -1, 0), 0.13, (t) => 0.014 + (y > 0.3 ? 0.032 : 0.016) * t * t), y > 0.3 ? 0.04 : 0.014), { w: 0.06, th: 0.02, pow: 1.05 }));
    }
    for (const s of [-1, 1]) L.push(lock(flick(flow(U(0.4, s * 1.15), V(0, -1, 0.2), 0.11, () => 0.012), 0.015), { w: 0.04, th: 0.014 }));
    return { g: merge([capOf(rows), ...L]) };
  },
};
// 똥머리(그림): 이마 위 ^ 가운데 가르마에서 양옆으로 넘긴 머리가 정수리 똥머리로 모인다. long: 뒷머리·옆 머리가 어깨까지
function bun(long) {
  const rows = [[0, 0.74], [0.12, 0.66], [0.5, 0.44], [1.0, 0.2], [1.35, 0.06], [1.6, 0.0], [2.2, -0.42], [PI, -0.5]], hl = table(rows), L = [];
  const top = U(0.97, PI), C = top.clone().multiplyScalar(R + 0.045);
  for (const s of [-1, 1]) for (const p of spread(0.06, long ? 1.65 : 3.05, long ? 8 : 12)) {
    const u = U(Math.min(0.97, hl(p) + 0.03), s * p), ang = angTo(u, top) * 0.92;
    L.push(lock(flow(u, towards(top), ang * R, (t) => 0.008 + 0.008 * t), { w: 0.058, th: 0.012, pow: 0.45 }));
  }
  // 똥머리: 나선으로 감은 다발 + 속
  const ex = V(1, 0, 0), ez = top.clone().cross(ex).normalize(), coil = [];
  for (let i = 0; i <= 28; i++) { const a = i * 0.5, rr = 0.052 - i * 0.0011, h = 0.012 + i * 0.0018; coil.push(C.clone().addScaledVector(ex, Math.cos(a) * rr).addScaledVector(ez, Math.sin(a) * rr).addScaledVector(top, h - 0.02)); }
  L.push(lock(coil, { w: 0.03, th: 0.026, seg: 90, pow: 0.4 }));
  const core = new THREE.SphereGeometry(0.05, 20, 14); core.translate(C.x + top.x * 0.012, C.y + top.y * 0.012, C.z + top.z * 0.012);
  core.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(core.attributes.position.count * 3).fill(0.6), 3)); L.push(core);
  if (long) {
    for (const p of spread(1.75, 2 * PI - 1.75, 10)) L.push(lock(hang(p, 0.55, -0.4 + 0.02 * Math.sin(p * 5), { fl: 0.02 }), { w: 0.06, th: 0.016, pow: 0.7 }));
    for (const s of [-1, 1]) L.push(lock(hang(s * 1.2, 0.35, -0.3, { r: 0.228, fl: 0.012 }), { w: 0.04, th: 0.014, pow: 0.8 }));
    for (const p of [-0.12, 0, 0.12]) L.push(lock(flow(U(0.72, p), V(0, -1, 0.2), 0.075, (t) => 0.01 + 0.006 * t), { w: 0.016, th: 0.008, pow: 0.9 })); // 그림의 가운데 잔머리
  }
  return { g: merge([capOf(rows), ...L]), parts: [['tie', new THREE.TorusGeometry(0.046, 0.011, 8, 22), C.clone().addScaledVector(top, -0.022), C.clone().addScaledVector(top, 1)]] };
}
STYLES.bun = () => bun(false);
STYLES.bunL = () => bun(true);
// 단발 앞머리: 눈썹 위에서 끝이 고른 일자 앞머리 + 턱선에서 안으로 말린 단발(long: 어깨 아래까지)
function bob(long) {
  const rows = [[0, 0.72], [0.8, 0.6], [1.1, 0.3], [1.5, -0.1], [2.2, -0.42], [PI, -0.5]], L = [];
  for (const p of spread(-0.8, 0.8, 12)) { const u = U(0.9, p * 0.75); L.push(lock(flow(u, V(p * 0.15, -1, 0.3), (Math.acos(0.37) - Math.acos(0.9)) * R * (1 - 0.06 * Math.abs(p)), (t) => 0.012 + 0.008 * t), { w: 0.042, th: 0.012, pow: 0.5, blunt: 1 })); }
  for (const p of spread(0.92, 2 * PI - 0.92, long ? 16 : 15)) {
    const pts = long ? hang(p, 0.9, -0.43 + 0.015 * Math.sin(p * 7), { fl: 0.02 }) : hang(p, 0.9, -0.15 - 0.02 * Math.max(0, Math.cos(p)), { r: 0.238, curl: 0.04, fl: 0 });
    L.push(lock(pts, { w: 0.062, th: 0.018, pow: long ? 0.7 : 0.4, blunt: long ? 0.3 : 0.9 }));
  }
  return { g: merge([capOf(rows), ...L]), bow: true };
}
STYLES.bob = () => bob(false);
STYLES.bobL = () => bob(true);
// 포니테일: 모든 머리가 뒤통수 높은 묶음으로 모이고, 묶음에서 끝이 뾰족한 다발들이 휘어 내려온다
STYLES.pony = () => {
  const rows = [[0, 0.58], [0.4, 0.56], [0.8, 0.4], [1.15, 0.06], [1.5, -0.28], [2.2, -0.48], [PI, -0.58]], hl = table(rows), L = [];
  const TIE = V(0, 0.16, -0.18), tu = TIE.clone().normalize();
  for (const p of spread(-PI + 0.05, PI - 0.05, 22)) { const u = U(Math.min(0.97, hl(p) + 0.03), p), ang = angTo(u, tu) * 0.97; L.push(lock(flow(u, towards(tu), ang * R, (t) => 0.007 + 0.009 * t), { w: 0.06, th: 0.011, pow: 0.4 })); }
  const rn = rng(5);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * PI * 2, ox = Math.cos(a) * 0.026, oy = Math.sin(a) * 0.022, len = 0.9 + rn() * 0.2;
    const pts = [V(ox, 0.165 + oy, -0.19), V(ox * 1.3, 0.2 + oy, -0.26), V(ox * 1.8, 0.12 + oy * 0.6, -0.34), V(ox * 2.2, -0.04, -0.36), V(ox * 2.4, -0.18 * len, -0.33), V(ox * 2.6 + (rn() - 0.5) * 0.03, -0.31 * len, -0.27 + (rn() - 0.5) * 0.03)];
    L.push(lock(pts, { w: 0.045, th: 0.03, pow: 0.85, seg: 26 }));
  }
  for (const s of [-1, 1]) L.push(lock(hang(s * 1.0, 0.45, -0.1, { r: 0.222, lift: 0.008 }), { w: 0.014, th: 0.007, pow: 0.9 }));
  return { g: merge([capOf(rows), ...L]), parts: [['ptie', new THREE.TorusGeometry(0.034, 0.012, 8, 20), TIE.clone(), V(0, 0.16 + 0.6, -0.18 - 0.8), 'dark']] };
};
// 뽀글머리: 작은 구슬을 송이로 뭉쳐 2겹(안 겹은 어둡게)으로 쌓는다
STYLES.curly = () => {
  const parts = [], r = rng(17), ga = PI * (3 - Math.sqrt(5));
  const ok = (x, y, z) => !(y < -0.28 || (z > 0.2 && y < 0.5) || (Math.abs(x) > 0.8 && y < 0.05 && z > -0.2));
  const ball = (c, rad, shade) => { const g = new THREE.SphereGeometry(rad, 12, 9); const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / rad; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade * (0.82 + 0.18 * y); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.translate(c.x, c.y, c.z); parts.push(g); };
  const fib = (N, fn) => { for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2, q = Math.sqrt(1 - y * y), a = i * ga; fn(V(Math.cos(a) * q, y, Math.sin(a) * q)); } };
  fib(110, (u) => { if (ok(u.x, u.y, u.z)) ball(u.clone().multiplyScalar(R + 0.006), 0.05, 0.55); }); // 안 겹
  fib(64, (u) => {
    if (!ok(u.x, u.y, u.z)) return;
    const t1 = u.clone().cross(V(0, 1, 0.01)).normalize(), t2 = u.clone().cross(t1), n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const a = (k / n) * PI * 2 + r(), d = 0.024 + r() * 0.01; ball(u.clone().multiplyScalar(R + 0.045 + r() * 0.012).addScaledVector(t1, Math.cos(a) * d).addScaledVector(t2, Math.sin(a) * d), 0.03 + r() * 0.012, 0.82 + r() * 0.18); }
    ball(u.clone().multiplyScalar(R + 0.062), 0.03, 1);
  });
  return { g: mergeGeometries(parts) };
};

// Buzz: 각진 라인업 머리선(곧은 이마·90° 관자놀이·곧은 구레나룻) + 위가 조금 납작하고 모난 실루엣 + 옆·뒤 Taper Fade
const BUZZ_HL = table([[0, 0.52], [0.52, 0.53], [0.6, 0.5], [0.64, 0.24], [0.96, 0.2], [1.0, -0.12], [1.12, -0.16], [1.55, -0.22], [1.9, -0.34], [2.4, -0.45], [PI, -0.5]]);
const buzzShell = (long) => shell({
  hl: BUZZ_HL,
  thick: (d) => ((long ? 0.009 : 0.0055) + 0.011 * ss(0.3, 0.68, d.y) * (1 - ss(0.8, 0.97, d.y)) + 0.005 * ss(0.85, 1, d.y)) * (0.35 + 0.65 * ss(-0.25, 0.3, d.y)),
  alphaAt: (y, phi, h) => { const p = Math.abs(phi), fw = 0.025 + (long ? 0.3 : 0.42) * ss(0.55, 1.05, p); return ss(h, h + fw, y) * (p > 0.9 ? 0.35 + 0.65 * ss(h, h + fw * 0.6, y) : 1); },
  shade: 1,
}, 220, 150);
// Long Buzz: 짧고 삐죽한 송곳 다발이 정수리에서 이마 쪽으로 눕고 끝은 들린다(사진 2)
function tufts() {
  const L = [], r = rng(23), ga = PI * (3 - Math.sqrt(5)), N = 260;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, q = Math.sqrt(1 - y * y), a = i * ga, u = V(Math.cos(a) * q, y, Math.sin(a) * q), p = Math.atan2(u.x, u.z);
    if (y < BUZZ_HL(p) + (Math.abs(p) < 0.6 ? 0.04 : 0.4)) continue;
    const back = u.z < -0.15, d = back ? V(0, -1, 0) : V((r() - 0.5) * 0.8 + u.x * 0.5, -0.25, 1), len = 0.05 + r() * 0.025, up = 0.006 + r() * 0.012;
    L.push(lock(flow(u, d, len, (t) => 0.005 + up * t * t, 3), { w: 0.032 + r() * 0.008, th: 0.0065, seg: 8, rad: 8, pow: 0.8 }));
  }
  return mergeGeometries(L);
}

// 리본: 고리 둘 + 매듭 + 늘어진 꼬리 둘(로컬 z 가 바깥)
function bowGeo() {
  const parts = [];
  for (const sd of [-1, 1]) {
    const lp = new THREE.SphereGeometry(0.03, 12, 8); lp.scale(1.2, 0.75, 0.45); lp.rotateZ(sd * 0.25); lp.translate(sd * 0.034, 0.004, 0); parts.push(lp);
    const tl = new THREE.BoxGeometry(0.016, 0.045, 0.006); tl.rotateZ(sd * 0.45); tl.translate(sd * 0.014, -0.026, -0.002); parts.push(tl);
  }
  const kn = new THREE.SphereGeometry(0.012, 10, 8); kn.scale(1, 1.1, 0.8); parts.push(kn);
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }));
}



// ── 수염 ── 인중 수염은 고양이·생물 얼굴과 같은 팔자 수염, 턱·Full Beard 는 같은 SDF 덩어리
export const BEARDS = [{ k: 'none', n: '없음' }, { k: 'mous', n: '인중수염' }, { k: 'goatee', n: '인중+턱수염' }, { k: 'full', n: 'Full Beard' }];
const FULL_TOP = table([[0, -0.6], [0.35, -0.57], [0.7, -0.49], [1.05, -0.38], [1.35, -0.25], [1.5, -0.15], [1.6, -1.3]]); // 귀 밑(정규화 -0.1)에서 턱까지
// 인중 수염: 고양이·생물 얼굴(cat.js addFace)과 같은 팔자 수염, 눈 크기·간격에 맞춰 같은 비율로
const MUS = (() => { const r = 0.038, gap = 0.075, w = (gap + r) * 1.08; return { w, y: 0.02 - r * 1.75 - w * 0.05 - 0.028, depth: r * 0.35 }; })();
const mustache = () => mustacheGeo(MUS.w, MUS.depth, MUS.y, (x, y) => Math.sqrt(Math.max(0, (R + 0.004) ** 2 - x * x - y * y)));
const inner = (x, y, z) => R - 0.006 - len3(x, y, z);
const close = (hair) => (x, y, z) => smax(hair(x, y, z), inner(x, y, z), 0.006);
const cut = (f, c, k = 0.012) => (x, y, z) => smax(f(x, y, z), c(x, y, z), k);
const phiOf = (x, z) => Math.atan2(x, z);
const H = 0.0072;
const beardSDF = {
  full: () => { const top = (x, y, z) => y - FULL_TOP(phiOf(x, z)) * R; return close(cut(ellipsoid(0, -0.03, 0.015, R + 0.02, R + 0.034, R + 0.03), top, 0.01)); },
  goatee: () => close(ellipsoid(0, -0.13, 0.168, 0.042, 0.05, 0.034)),
};
export function beardMeshes(i, color) {
  const out = [], k = (BEARDS[i] || BEARDS[0]).k; if (k === 'none') return out;
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, vertexColors: o.vc ?? true });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (beardSDF[k]) add(keepGeo('b:' + k, () => mesh(beardSDF[k](), [-0.28, -0.3, -0.1, 0.28, 0.1, 0.3], H, { ring: 0 })), mat());
  add(keepGeo('b:mous', mustache), mat({ r: 0.9, vc: false })).position.y = MUS.y;
  return out;
}


const GEO = new Map();
const keepGeo = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); const mark = (x) => { if (x && x.isBufferGeometry) x.userData.shared = true; else if (Array.isArray(x)) x.forEach(mark); else if (x && typeof x === 'object') Object.values(x).forEach(mark); }; mark(g); GEO.set(k, g); } return g; };
let stubTex = null;
function stubble() { // 짧게 민 머리의 점점이 박힌 결
  if (stubTex) return stubTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = 110 + Math.random() * 110; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1.2, 1.2); }
  stubTex = new THREE.CanvasTexture(c); stubTex.wrapS = stubTex.wrapT = THREE.RepeatWrapping; stubTex.repeat.set(6, 3); stubTex.colorSpace = THREE.SRGBColorSpace; stubTex.userData.keep = true;
  return stubTex;
}


// 머리 부품 [Mesh…] (머리 그룹에 붙는다). 재질은 사람마다 새로
export function hairMeshes(k, color) {
  const out = [];
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color: o.color ?? color, roughness: o.r ?? 0.5, metalness: 0, vertexColors: o.vc ?? true, ...(o.extra || {}) });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'bald') return out; // 빡빡이: 아무것도 없다
  if (k === 'buzz' || k === 'lbuzz') {
    add(keepGeo('h:' + k, () => buzzShell(k === 'lbuzz')), mat({ r: 0.95, extra: { map: stubble(), transparent: true, depthWrite: false } }));
    if (k === 'lbuzz') add(keepGeo('h:tufts', tufts), mat({ r: 0.6 }));
    return out;
  }
  if (!STYLES[k]) return out;
  const S = keepGeo('h:' + k, STYLES[k]);
  add(S.g, mat({ r: k === 'slick' ? 0.38 : 0.5 }));
  for (const [, g, p, look, tint] of S.parts || []) {
    const o = add(g, tint === 'dark' ? mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.55).getHexString(), r: 0.5, vc: false }) : new THREE.MeshStandardMaterial({ color: '#d33b3b', roughness: 0.5 }));
    o.position.copy(p); o.lookAt(look);
  }
  if (S.bow) {
    const bow = add(keepGeo('h:bow', bowGeo), new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.6 })); // 흰 리본
    bow.position.copy(U(0.62, -0.95).multiplyScalar(R + 0.05)); bow.lookAt(bow.position.clone().multiplyScalar(2)); bow.rotateZ(0.4);
  }
  return out;
}
