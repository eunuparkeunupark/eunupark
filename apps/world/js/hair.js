// 머리 모양(look.js 의 HAIRS). 피규어 조각 머리처럼 또렷한 "다발"을 쌓아 만든다:
// 다발 하나 = 두피를 따라 흐르는 곡선을 렌즈 모양 단면으로 쓸어 만든 닫힌 메시(뿌리는 두피 속, 끝은 뾰족).
// 다발끼리 녹여 붙이지 않고 겹쳐 쌓아서 사이 홈이 그대로 보이고, 명암은 정점 색(뿌리 어둡게·아랫면 그림자·끝 밝게).
// 바탕 모자는 없다: 남자 머리는 볼륨 vol(u) 위를 피보나치로 깐 빼곡한 다발(coat) + 두피에 붙은 어두운 아래 겹(under)이 덮는다.
// 생머리·똥머리·포니테일은 앞머리(홍합 = 두 덩이·가운데 깊은 골인 매끈한 덩어리 hairMass / 세 가닥 = 사각 다발 /|\ / 깐머리)와 길이(단발·긴머리)를 고른다.
// buzz 는 점 텍스처 껍데기(rim 으로 두툼한 가장자리, 밑선은 딱 끊김), 뽀글은 큼직한 공 하나하나로 만든 구름.
// 수염: Full Beard 는 턱 끝으로 모이는 결 다발만, 턱수염만 거리 함수(js/sdf.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mustacheGeo } from './cat.js';
import { len3, smax, ellipsoid, mesh } from './sdf.js';
import { cachedGeo } from './geocache.js';

const R = 0.21; // 두개골 반지름(머리 그룹 기준, 얼굴 +z, 눈 y 0.02, 눈썹 ≈ 0.075)
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// |φ|(0 = 앞, π = 뒤) → 값 표를 부드럽게 잇는다
const table = (rows) => (p) => {
  p = Math.abs(p);
  for (let i = 1; i < rows.length; i++) if (p <= rows[i][0]) { const [a, va] = rows[i - 1], [b, vb] = rows[i]; const k = ss(0, 1, (p - a) / (b - a)); return va + (vb - va) * k; }
  return rows[rows.length - 1][1];
};
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// 껍데기: P = { hl(φ) 머리선 높이(정규화 y), thick(d, φ), alphaAt(y, φ, h) 있으면 투명하게 흐림(Taper Fade),
//   shadeAt(d, φ, h, y) 정점 밝기, rim 있으면 머리선 가장자리를 두께 그대로 두고 둥근 띠로 두피 속까지 닫는다(뭉툭한 덩어리 단면) }
// 구의 세로줄마다 머리선 바로 아래 정점을 머리선 위로 끌어올려 가장자리가 머리선을 따라가게 하고, 그 아래는 버린다.
function shell(P, ws = 200, hs = 120) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const pos = g.attributes.position, n = pos.count, CN = P.alphaAt ? 4 : 3, col = new Float32Array(n * CN), drop = new Uint8Array(n), d = new THREE.Vector3(), edges = [];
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
      const t = P.thick(d, phi), r = R + (edge ? (P.rim != null ? t * P.rim : Math.max(0.002, t * 0.4)) : t);
      pos.setXYZ(i, d.x * r, d.y * r, d.z * r);
      const c = P.shadeAt ? P.shadeAt(d, phi, h, y) : P.shade ?? (0.8 + 0.2 * ss(h, h + 0.22, y));
      col[i * CN] = col[i * CN + 1] = col[i * CN + 2] = c; if (CN === 4) col[i * CN + 3] = P.alphaAt(y, phi, h);
      if (edge) edges[ix] = { i, d: d.clone(), t, c };
    }
  }
  const idx = g.index.array, out = [];
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (drop[a] + drop[b] + drop[c] < 2) out.push(a, b, c); }
  if (P.rim == null) {
    g.setIndex(out); g.setAttribute('color', new THREE.BufferAttribute(col, CN));
    g.computeVertexNormals();
    return g;
  }
  // 가장자리 띠: 머리선 점(바깥) → 가운데(조금 아래·안) → 두피 속
  const P2 = Array.from(pos.array), C2 = Array.from(col), uv = g.attributes.uv, T2 = uv ? Array.from(uv.array) : null, rows = [];
  for (let ix = 0; ix <= ws; ix++) {
    const e = edges[ix]; if (!e) { rows.push(null); continue; }
    const dn = V(0, -1, 0).addScaledVector(e.d, e.d.y); if (dn.lengthSq() < 1e-8) dn.set(0, 0, 1); dn.normalize();
    const row = [e.i];
    for (const [rk, dk, ck] of [[0.55, 0.5, 0.78], [-0.02, 0.45, 0.55]]) {
      const p = e.d.clone().multiplyScalar(R + e.t * (P.rim * rk) + (rk < 0 ? -0.004 : 0)).addScaledVector(dn, e.t * dk);
      row.push(P2.length / 3); P2.push(p.x, p.y, p.z);
      for (let k = 0; k < CN; k++) C2.push(k < 3 ? e.c * ck : col[e.i * CN + 3]);
      if (T2) T2.push(uv.getX(e.i), uv.getY(e.i));
    }
    row.hint = dn.clone().addScaledVector(e.d, 0.5);
    rows.push(row);
  }
  const at = (i) => V(P2[i * 3], P2[i * 3 + 1], P2[i * 3 + 2]);
  const tri = (a, b, c, hint) => { const n = at(b).sub(at(a)).cross(at(c).sub(at(a))); if (n.dot(hint) < 0) out.push(a, c, b); else out.push(a, b, c); };
  for (let ix = 0; ix < ws; ix++) {
    const A = rows[ix], B = rows[ix + 1]; if (!A || !B) continue;
    const hint = A.hint.clone().add(B.hint);
    for (let k = 0; k < 2; k++) { tri(A[k], A[k + 1], B[k], hint); tri(B[k], A[k + 1], B[k + 1], hint); }
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); ng.setAttribute('color', new THREE.Float32BufferAttribute(C2, CN)); ng.setIndex(out);
  if (T2) ng.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2));
  ng.computeVertexNormals();
  return ng;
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
// 두피를 따라 흐르는 경로: 시작 u0, 방향 d(u, t), 길이 L(m), 높이 lift(t, u)
function flow(u0, d, L, lift, n = 6) {
  const pts = []; let u = u0.clone();
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(u.clone().multiplyScalar(R + lift(t, u))); if (i < n) u = walk(u, typeof d === 'function' ? d(u, t) : d, L / n / R); }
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
// box: 둥근 모서리 사각 단면(끝까지 굵기 유지, 끝은 평평하게 닫음)
function lock(pts, o = {}) {
  const W = o.w ?? 0.03, TH = o.th ?? 0.012, seg = o.seg ?? 18, rad = o.rad ?? 10, pw = o.box ? 0 : o.pow ?? 0.9, blunt = o.blunt ?? 0;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const pos = [], col = [], idx = [];
  let prevB = null;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), T = curve.getTangentAt(t), out = p.clone().normalize();
    let B = T.clone().cross(out); if (B.lengthSq() < 1e-8) B = prevB ? prevB.clone() : V(1, 0, 0); B.normalize();
    if (prevB && B.dot(prevB) < 0) B.negate(); prevB = B;
    const N = B.clone().cross(T).normalize(); // 바깥쪽
    const root = 0.55 + 0.45 * ss(0, 0.22, t), tip = Math.pow(Math.max(0, 1 - t), pw), bl = blunt * ss(0.7, 1, t);
    const bx = o.box ? 1 - 0.18 * ss(0.8, 1, t) : 1;
    const w = W * bx * (o.box ? 1 : root * (tip * (1 - bl) + bl * Math.max(0.35, 1 - t) * 0.6)), th = o.box ? TH * bx : TH * (0.7 + 0.3 * root) * Math.pow(Math.max(0, 1 - t), pw * 0.6) * (1 - bl) + bl * TH * 0.35 * (1 - t);
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2 + (o.box ? Math.PI / rad : 0), ca = Math.cos(a), sa = Math.sin(a);
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), o.box ? 0.22 : 0.75) * w, y = o.box ? Math.sign(sa) * Math.pow(Math.abs(sa), 0.22) * th : sa * th * (sa < 0 ? 0.55 : 1);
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
  if (o.box) { const p1 = curve.getPointAt(1), e = pos.length / 3, l0 = seg * rad; pos.push(p1.x, p1.y, p1.z); col.push(0.85, 0.85, 0.85); for (let j = 0; j < rad; j++) idx.push(e, l0 + (j + 1) % rad, l0 + j); } // 끝 마개
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // 면이 바깥을 보게(가운데 마디 첫 면의 법선이 바깥쪽이 아니면 뒤집는다)
  const m = Math.floor(seg / 2) * rad + Math.floor(rad / 4), nrm = V(g.attributes.normal.getX(m), g.attributes.normal.getY(m), g.attributes.normal.getZ(m));
  const pm = curve.getPointAt(Math.floor(seg / 2) / seg), vm = V(pos[m * 3], pos[m * 3 + 1], pos[m * 3 + 2]).sub(pm);
  if (nrm.dot(vm) < 0) { for (let k = 0; k < idx.length; k += 3) { const s = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = s; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
// 속 채움: 다발 밑, 머리선보다 0.2 위에서 시작하는 얇고 어두운 껍데기(가장자리로 갈수록 0). 다발이 갈라지는 정수리의 틈만 막고 밖에서는 보이지 않는다
const core = (hl, vol) => { const g = shell({ hl: (p) => hl(p) + 0.2, thick: (d, p) => vol(d) * 0.55 * ss(hl(p) + 0.2, hl(p) + 0.45, d.y), shade: 0.36 }, 72, 44); if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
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

// 빼곡한 다발: 머리선(hl) 위에 피보나치로 뿌리를 깔고 방향장 dir(u) 로 흘린다.
// 다발은 볼륨 vol(u) 위를 흐르고 끝은 rise 만큼 들린다. 폭이 이웃 간격보다 넓어 서로 겹치므로 바탕이 비어 보이지 않는다
// clamp: 아래로 흐르는 다발이 머리선 밑으로 clamp(m) 넘게 내려가지 않게 길이를 줄인다(목덜미에 가시가 몰리지 않게)
// under: { N, w, len 배율 … } 있으면 그 밑에 두피에 붙은 어두운 아래 겹을 한 번 더 깐다(바탕 모자 없이 두피가 비쳐 보이지 않게)
function coat(o) {
  const { hl, vol, dir, len, N = 300, skip, w = 0.034, th = 0.014, rise = () => 0.01, out = 0.012, pow = 0.9, dark = 1, seed = 1, steps = 4, clamp = null, low = false } = o;
  const margin = o.margin ?? (low ? 0.004 : 0.03);
  const L = [], r = rng(seed), ga = PI * (3 - Math.sqrt(5));
  if (o.under) L.push(...coat({ ...o, under: null, low: true, rise: () => 0, out: 0, dark: 0.62, seed: seed + 50, ...o.under }));
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 2, q = Math.sqrt(1 - y * y), a = i * ga, u = V(Math.cos(a) * q, y, Math.sin(a) * q), p = Math.atan2(u.x, u.z);
    if (y < hl(p) + margin || (skip && skip(u, p))) continue;
    let ln = len(u, p) * (0.85 + 0.3 * r()) * (o.lenK ?? 1); const up = r() * 0.005, rs = rise(u, p) * (0.7 + 0.6 * r());
    if (clamp != null && y < 0.75) ln = Math.min(ln, Math.max(0.05, (Math.acos(Math.max(-1, hl(p))) - Math.acos(y)) * R + clamp));
    const lift = low ? (t, uu) => -0.003 + (vol(uu) * 0.55 + 0.003) * ss(0, 0.4, t) + th * 0.2 : (t, uu) => vol(uu) + th * 0.3 + up + rs * t * t;
    const pts = flow(u, (uu) => dir(uu), ln, lift, steps);
    if (out) flick(pts, out * (0.5 + r()), 0);
    L.push(lock(pts, { w: w * (0.85 + 0.3 * r()), th, seg: 8, rad: 6, pow, dark: dark * (0.9 + 0.15 * r()) }));
  }
  return L;
}

const STYLES = {
  // 올빽(Kabbit Slicked Back): 이마 위로 크게 부풀었다가 뒤로 넘어가는 다발이 빼곡하다. 귀는 드러남. 앞 이마 위는 큰 다발 두 줄로 풍성하게
  slick() {
    const hl = table([[0, 0.5], [0.5, 0.48], [0.9, 0.32], [1.25, 0.16], [1.5, 0.0], [1.9, -0.3], [2.5, -0.48], [PI, -0.55]]);
    const vol = (u) => 0.01 + 0.026 * ss(0.2, 0.85, u.y) + 0.016 * ss(0.1, 0.7, u.z) * ss(0.3, 0.75, u.y);
    const B = V(0, -0.45, -1).normalize(), down = V(0, -1, -0.25);
    const dir = (u) => { const k = ss(-0.1, -0.55, u.z); return B.clone().sub(u).multiplyScalar(1 - k).addScaledVector(down, k); };
    // 다발은 크게(폭·길이 약 2배)·드문드문, 그래도 비지 않게 아래 겹도 큰 다발로
    const L = coat({ hl, vol, dir, len: (u) => 0.26 + 0.08 * ss(0.2, 0.8, u.z), N: 84, w: 0.084, th: 0.02, rise: (u) => 0.006 * ss(0, -0.6, u.z), out: 0.008, pow: 0.8, seed: 3, clamp: 0.03, under: { N: 70, w: 0.1, th: 0.014, lenK: 0.8 } });
    // 앞 이마 위: 한 줄만, 얇게(두피에 붙어 뒤로 넘어감)
    spread(-0.8, 0.8, 8).forEach((p) => L.push(lock(flick(flow(U(hl(p) + 0.015, p), towards(B), 0.3, (t, u) => vol(u) * 0.75 + 0.006 + 0.008 * Math.sin(PI * t)), 0.012, -0.004), { w: 0.07, th: 0.016, pow: 0.8 })));
    L.push(core(hl, vol));
    return { g: merge(L) };
  },
  // 가르마(그림): -x 쪽 가르마에서 양쪽으로 흐른다. 넓은 쪽은 이마를 비스듬히 덮는 웨이브, 뒤는 아래로
  part() {
    const hl = table([[0, 0.46], [0.6, 0.42], [1.1, 0.14], [1.5, -0.15], [2.2, -0.45], [PI, -0.52]]), PP = -0.38;
    const vol = (u) => 0.012 + 0.032 * ss(0.2, 0.85, u.y);
    const Bw = V(1, -0.9, 0.1).normalize(), Bn = V(-1, -0.9, 0.1).normalize(), Bb = V(0, -1, -0.5).normalize();
    const dir = (u) => { const p = Math.atan2(u.x, u.z), side = (Math.abs(p) < 1.6 ? p > PP : u.x > 0) ? Bw : Bn, k = ss(0.05, -0.45, u.z); return side.clone().sub(u).multiplyScalar(1 - k).add(Bb.clone().sub(u).multiplyScalar(k)); };
    const L = coat({ hl, vol, dir, len: () => 0.24, N: 86, w: 0.08, th: 0.02, rise: (u) => 0.006 * ss(0, -0.6, u.z), out: 0.01, pow: 0.85, seed: 5, clamp: 0.035, under: { N: 70, w: 0.1, th: 0.014, lenK: 0.8 } });
    [[0.72, 0.27, 0.07], [0.8, 0.27, 0.04], [0.87, 0.25, 0.02], [0.93, 0.24, 0.0], [0.97, 0.23, -0.02]].forEach(([y, len, dz], i) =>
      L.push(lock(flick(flow(U(y, PP + 0.05), V(1, -0.32 - i * 0.05, 0.35 + dz * 3), len, (t, u) => vol(u) + 0.012 + 0.022 * Math.sin(PI * t) * (1 - t * 0.5)), 0.012, 0.012), { w: 0.056, th: 0.02, pow: 1 })));
    for (const [y, len] of [[0.74, 0.12], [0.82, 0.13], [0.9, 0.12]]) L.push(lock(flick(flow(U(y, PP - 0.05), V(-1, -0.6, 0.15), len, (t, u) => vol(u) + 0.01 + 0.01 * Math.sin(PI * t)), 0.008, 0.01), { w: 0.042, th: 0.016 }));
    // 다발이 양쪽으로 갈라지는 선(정수리 꼭대기·뒤 가운데)을 덮는다: 꼭대기는 넓은 쪽으로, 뒤 가운데는 아래로
    for (const [y, p] of [[0.995, 0], [0.97, PP], [0.97, 1.2], [0.96, PI], [0.93, PI + 0.25], [0.93, PI - 0.25]]) L.push(lock(flick(flow(U(y, p), (u) => Bw.clone().sub(u), 0.14, (t, uu) => vol(uu) + 0.006 + 0.006 * t), 0.008), { w: 0.055, th: 0.016, seg: 8, rad: 6, pow: 0.85 }));
    for (const y of [0.88, 0.6, 0.32]) L.push(lock(flick(flow(U(y, PI), (u) => Bb.clone().sub(u), 0.2, (t, uu) => vol(uu) + 0.004 + 0.006 * t), 0.008), { w: 0.09, th: 0.018, seg: 8, rad: 6, pow: 0.85, dark: 0.95 }));
    L.push(core(hl, vol));
    return { g: merge(L) };
  },
  // 뾰족머리(그림): 큰 가시를 덜 촘촘히. 정수리에서 사방으로 뻗치고(뒤·옆까지), 앞 이마는 앞으로 내려오는 가시 줄 + 가운데 굵은 세 갈래 /|\, 위로 솟은 가시로 부스스하게
  spiky() {
    const hl = table([[0, 0.5], [0.7, 0.42], [1.1, 0.16], [1.5, -0.1], [2.2, -0.45], [PI, -0.52]]);
    const vol = (u) => 0.014 + 0.04 * ss(0.15, 0.85, u.y);
    const C = U(0.85, PI);
    const dir = (u) => { const a = u.clone().sub(C); if (u.z > 0.2) a.add(V(0, -0.35, 0.6)); return a; };
    // 앞(얼굴 쪽)은 짧게 앞으로 뻗쳐 눈을 가리지 않고, 뒤는 조금 짧게
    const len = (u) => (0.13 + 0.05 * ss(-0.2, 0.8, u.y)) * (1 - 0.5 * ss(0.15, 0.65, u.z)) * (1 - 0.2 * ss(0, -0.7, u.z));
    const L = coat({ hl, vol, dir, len, N: 140, w: 0.064, th: 0.026, rise: (u) => 0.018 + 0.03 * ss(0.2, 0.9, u.y) + 0.03 * ss(0.2, 0.7, u.z), out: 0.028, pow: 1.15, seed: 7, clamp: 0.06, under: { N: 200, w: 0.055, th: 0.016, lenK: 0.7 } });
    // 뒤·옆은 가시 한 겹을 더(앞 겹 사이 틈에 엇갈려) 박고, 목덜미 머리선을 따라 아래로 뻗는 가시 줄로 끝을 채운다
    L.push(...coat({ hl, vol: (u) => vol(u) * 0.75, dir, len: (u) => len(u) * 0.85, N: 120, skip: (u) => u.z > 0.05, w: 0.06, th: 0.022, rise: (u) => 0.012 + 0.02 * ss(0.2, 0.9, u.y), out: 0.02, pow: 1.15, seed: 23, clamp: 0.05, dark: 0.85 }));
    for (const p of spread(1.2, 2 * PI - 1.2, 15)) { const u = U(hl(p) + 0.06, p); L.push(lock(flick(flow(u, V(Math.sin(p) * 0.3, -1, Math.cos(p) * 0.3), 0.09, (t, uu) => vol(uu) * 0.6 + 0.008 + 0.02 * t, 4), 0.02), { w: 0.056, th: 0.02, seg: 10, rad: 8, pow: 1.1, dark: 0.9 })); }
    const r = rng(11);
    for (let k = 0; k < 12; k++) { // 정수리에서 위로 솟은 가시
      const u = U(0.66 + r() * 0.3, (r() - 0.5) * 2 * PI), a = r() * PI * 2;
      L.push(lock(flick(flow(u, V(Math.cos(a), 0.25, Math.sin(a)), 0.08 + r() * 0.04, (t, uu) => vol(uu) + 0.01 + 0.05 * t * t, 3), 0.02), { w: 0.046, th: 0.022, seg: 10, rad: 8, pow: 1.2 }));
    }
    for (let k = 0; k < 7; k++) { // 정수리 소용돌이 가운데(C)를 메우는 솟은 뭉치
      const a = (k / 7) * PI * 2, u = walk(C, V(Math.cos(a), 0, Math.sin(a)), k ? 0.12 : 0);
      L.push(lock(flick(flow(u, V(Math.cos(a), 0.6, Math.sin(a)), 0.07, (t, uu) => vol(uu) * 0.6 + 0.01 + 0.05 * t, 3), 0.02), { w: 0.05, th: 0.024, seg: 10, rad: 8, pow: 1.2 }));
    }
    // 앞 이마 가시 줄: 머리선 위에서 앞으로 뻗어 나와 눈썹 위에서 끝난다(두 줄, 끝은 바깥으로 튐)
    for (const [y0, n, w, len] of [[0.05, 11, 0.042, 0.075], [0.18, 9, 0.05, 0.09]]) for (const p of spread(-1.05, 1.05, n)) {
      if (y0 < 0.1 && Math.abs(p) < 0.3) continue; // 가운데는 세 갈래
      L.push(lock(flick(flow(U(hl(p) + y0, p), V(p * 0.5, -1, 0.5), len, (t, u) => vol(u) + 0.014 + 0.035 * t, 4), 0.03, 0, V(Math.sin(p) * 0.015, 0, 0)), { w, th: 0.022, seg: 10, rad: 8, pow: 1.1 }));
    }
    // 가운데 굵은 세 갈래 /|\ (눈 위에서 끝남)
    for (const [p, tilt, len] of [[-0.24, -0.55, 0.11], [0, 0, 0.12], [0.24, 0.55, 0.11]]) L.push(lock(flick(flow(U(0.84, p), V(tilt * 0.5, -1, 0.3), len, (t, u) => vol(u) + 0.02 + 0.02 * t, 6), 0.014), { w: 0.036, th: 0.026, pow: 1.0, dark: 1.08 }));
    for (const s of [-1, 1]) for (const [y, p] of [[0.35, 1.0], [0.2, 1.25], [0.15, 1.5]]) L.push(lock(flick(flow(U(y + 0.12, s * p), V(0, -1, 0), 0.1, (t, u) => vol(u) + 0.012), 0.045, 0, V(s * 0.025, 0, 0)), { w: 0.044, th: 0.018, pow: 1.1 })); // 옆머리는 바깥으로 튄다
    L.push(core(hl, vol));
    return { g: merge(L) };
  },
};

// 풀은 머리 밑단: prof(yn) = 옆 폭(머리 반지름 배), bot 밑단, aE(yn) 앞쪽 끝 각, curl 밑단 안으로 말림, waves 밑단 둥근 물결 수
const prof = (rows) => (y) => {
  if (y >= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (y >= rows[i][0]) { const [a, va] = rows[i - 1], [b, vb] = rows[i]; return va + (vb - va) * ss(0, 1, (a - y) / (a - b)); }
  return rows[rows.length - 1][1];
};
// 그림: 긴머리는 턱·목 높이에서 안으로 살짝 들어가는 커브 뒤 아래로 벌어지고, 단발은 그 짧은 버전(아래로 넓어짐)
const LONG = { prof: prof([[0.6, 0.6], [0.3, 1.05], [0, 1.2], [-0.42, 1.23], [-0.62, 1.14], [-0.85, 1.19], [-1.4, 1.36], [-2.1, 1.42]]), bot: -2.05, aE: (y) => 1.52 - 0.12 * ss(0, -1, y), curl: 0.04, waves: 8 };
const SHORT = { prof: prof([[0.6, 0.6], [0.3, 1.05], [0, 1.2], [-0.55, 1.32], [-1.0, 1.45], [-1.2, 1.48]]), bot: -1.15, aE: (y) => 1.5 - 0.16 * ss(0, -1, y), curl: 0.1, waves: 7 };
// 앞머리 선(얼굴 쪽 머리 경계, a = 가르마에서 잰 |φ| → 정규화 높이). 꺾은선을 그대로 잇는다(꼭짓점이 뾰족하게)
const lerpTab = (rows) => (a) => { a = Math.abs(a); for (let i = 1; i < rows.length; i++) if (a <= rows[i][0]) { const [x0, y0] = rows[i - 1], [x1, y1] = rows[i]; return y0 + ((y1 - y0) * (a - x0)) / (x1 - x0); } return rows[rows.length - 1][1]; };
// 홍합(그림): 가운데 ^ 꼭짓점이 높고, 두 덩이가 둥글게 내려와 볼 옆까지 덮는다(눈썹은 드러남)
const MUSSEL = lerpTab([[0, 0.63], [0.04, 0.51], [0.1, 0.43], [0.2, 0.37], [0.35, 0.33], [0.55, 0.28], [0.75, 0.19], [0.95, 0.06], [1.15, -0.09], [1.32, -0.2], [1.7, -0.3]]);
// 깐머리: 이마가 드러나는 머리선(포니테일 앞)
const SWEPT = lerpTab([[0, 0.6], [0.4, 0.57], [0.8, 0.42], [1.05, 0.22], [1.25, 0.02], [1.4, -0.12], [1.7, -0.22]]);
// 묶은 머리의 뒤 머리선(귀 위로 올라갔다 목덜미로)
const BUN_UP = table([[0, 0.6], [1.0, 0.2], [1.35, 0.06], [1.6, 0.0], [2.2, -0.42], [PI, -0.5]]);
const PONY_UP = table([[0, 0.58], [0.8, 0.4], [1.15, 0.06], [1.5, -0.28], [2.2, -0.48], [PI, -0.58]]);

// 매끈한 한 덩어리 머리: 얼굴 구멍만 뚫린 두께 있는 껍데기. 앞 경계는 o.front(앞머리 선), 그 옆·뒤는
//   o.hem(풀은 머리: LONG/SHORT 의 밑단, 옆·뒤가 폭 표대로 벌어짐) 또는 o.up(묶은 머리: 머리선을 따라 두피에 붙음).
// o.lumps: 홍합 두 덩이 — 덩이마다 둥글게 부풀고 가운데 가르마는 깊은 V 골(그림자도 어둡게)
function hairMass(o) {
  const S = o.hem, NC = 160, NR = 46, TH = 0.03 / R, pos = [], col = [], idx = [], off = o.off ?? 0;
  const hemY = (p) => S.bot - 0.07 * Math.sqrt(Math.abs(Math.cos((S.waves / 2) * (p - PI))));
  const upK = (a) => (S ? 0 : ss(1.15, 1.5, a));
  const yLow = (p) => { const a = Math.abs(p + off); if (S) { const k = ss(1.28, 1.62, a); return o.front(a) * (1 - k) + hemY(p) * k; } const k = upK(a); return o.front(a) * (1 - k) + o.up(p) * k; };
  const hug0 = (y) => 0.018 + 0.024 * ss(0.2, 0.95, y);
  const put = (p, c) => { pos.push(p.x, p.y, p.z); col.push(c, c, c); return pos.length / 3 - 1; };
  const yTop = 1 + hug0(1) / R - 0.002; // 볼륨 껍데기의 꼭대기(정규화)
  const lump = (p, y) => {
    if (!o.lumps) return [0, 0];
    const a = Math.abs(p + off), fy = o.front(a);
    const gr = Math.exp(-(((p + off) / 0.1) ** 2)) * (1 - ss(0.75, 0.97, y)); // 가운데 골
    const bl = Math.exp(-(((a - 0.55) / 0.42) ** 2)) * ss(fy - 0.12, fy + 0.16, y) * (1 - ss(0.5, 0.9, y)); // 덩이 부풀림
    return [gr, bl];
  };
  const pt = (p, y, inset, v, yl) => {
    const a = Math.abs(p + off), side = S ? ss(0.8, 1.35, a) : 0, back = ss(0, -0.5, Math.cos(p));
    const hug = hug0(y) * (S ? 1 : 1 - 0.55 * upK(a) * (1 - ss(yl, yl + 0.2, y))); // 묶은 머리: 머리선 쪽은 얇게
    const rho = 1 + hug / R, hr = Math.sqrt(Math.max(0, rho * rho - y * y));
    const W = S ? hr + (Math.max(y < 0.6 ? S.prof(y) : 0, hr) - hr) * side : hr, D = S ? Math.max(W * 0.92, hr, y < -0.5 ? 0.9 : 0) : W, Z = W * (1 - back) + D * back;
    const [gr, bl] = lump(p, y), cu = S ? 1 - S.curl * ss(0.8, 1, v) * side : 1, k = (1 - 0.17 * gr + 0.11 * bl) * cu;
    return V(Math.sin(p) * Math.max(0, W * k - inset), y, Math.cos(p) * Math.max(0, Z * k - inset)).multiplyScalar(R);
  };
  // 행: 겉(위→아래) · 밑단 가운데 · 속(아래→위). 한 띠로 이어 감김 방향이 저절로 맞는다
  const rows = [], mid = [], inner = [];
  for (let j = 0; j <= NR; j++) { rows.push([]); inner.push([]); }
  for (let i = 0; i < NC; i++) {
    const p = -PI + (i / NC) * 2 * PI, yl = yLow(p);
    for (let j = 0; j <= NR; j++) {
      const v = j / NR, y = yTop - (yTop - yl) * Math.pow(v, 1.6); // 정수리 쪽을 촘촘하게
      const [gr, bl] = lump(p, y);
      rows[j].push(put(pt(p, y, 0, v, yl), (0.74 + 0.22 * ss(yl, yTop, y)) * (1 - 0.5 * gr) * (1 + 0.1 * bl)));
      inner[j].push(put(pt(p, y - TH * 0.1, TH, v, yl), 0.34));
    }
    const o2 = pt(p, yl, 0, 1, yl), n = pt(p, yl, TH, 1, yl), m = o2.clone().add(n).multiplyScalar(0.5).add(V(0, -TH * R * 0.45, 0)).addScaledVector(o2.clone().sub(n).setY(0).normalize(), TH * R * 0.15);
    mid.push(put(m, 0.5 * (1 - 0.4 * lump(p, yl)[0])));
  }
  const strip = [...rows, mid, ...inner.slice().reverse()];
  for (let j = 0; j < strip.length - 1; j++) for (let i = 0; i < NC; i++) {
    const a = strip[j][i], b = strip[j][(i + 1) % NC], c = strip[j + 1][i], d = strip[j + 1][(i + 1) % NC];
    idx.push(a, c, b, b, c, d);
  }
  // 바깥을 보게(뒤 가운데 겉면 한 칸으로 확인)
  const at = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const j0 = Math.floor(NR / 2), a0 = rows[j0][0], nrm = at(rows[j0 + 1][0]).sub(at(a0)).cross(at(rows[j0][1]).sub(at(a0)));
  if (nrm.dot(at(a0).setY(0)) < 0) for (let k = 0; k < idx.length; k += 3) { const s = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = s; }
  // 정수리 구멍 막기
  const top = put(V(0, (yTop + 0.002) * R, 0), 0.96);
  for (let i = 0; i < NC; i++) { const a = rows[0][i], b = rows[0][(i + 1) % NC], n = at(a).sub(at(top)).cross(at(b).sub(at(top))); if (n.y > 0) idx.push(top, a, b); else idx.push(top, b, a); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const hugVol = (u) => 0.018 + 0.024 * ss(0.2, 0.95, u.y); // hairMass 겉면 높이(두피 위)
// 앞머리 세 가닥(그림 /|\): 정수리 쪽 머리 속에서 뿌리가 시작해 겉면을 따라 나오며 굵어지고, 이마 위로 내려와 뭉툭하게 끝난다.
// 잘라 붙인 것처럼 보이지 않게 뿌리는 머리 겉면(vol) 밑에 묻히고 폭도 뿌리에서 점점 넓어진다. 양옆은 바깥 아래로 기운다
function strands(vol = hugVol) {
  return [[-0.26, -0.6, 0.2], [0, 0, 0.21], [0.26, 0.6, 0.2]].map(([p, tilt, len]) =>
    lock(flick(flow(U(0.93, p * 0.6), (u, t) => V(tilt * (0.15 + 0.85 * t), -1, 0.3 * (1 - t)), len, (t, u) => vol(u) - 0.013 * (1 - ss(0, 0.32, t)) + 0.005 * ss(0, 0.32, t) + 0.006 * ss(0.55, 1, t), 10), 0.006, 0.004),
      { w: 0.042, th: 0.022, seg: 22, rad: 12, pow: 0.45, blunt: 0.55, dark: 1.04 }));
}
// 정수리 쪽 한 점(top, 단위 벡터)으로 모이는 깐머리 다발(바탕 없이: 위 겹 + 두피에 붙은 아래 겹)
function sweptTo(top, hl, vol, n, stop = 0.92, wTop = 0.05) {
  const L = [];
  for (const [k, ph, lo] of [[0, 0, false], [1, 0.5, true]]) for (let i = 0; i < n; i++) {
    const p = -PI + ((i + ph) / n) * 2 * PI, u = U(Math.min(0.97, hl(p) + (lo ? 0.005 : 0.03)), p), ang = angTo(u, top) * stop;
    L.push(lock(flow(u, towards(top), ang * R, lo ? (t, uu) => -0.003 + (vol(uu) * 0.6 + 0.003) * ss(0, 0.35, t) : (t, uu) => -0.002 + (vol(uu) + 0.005) * ss(0, 0.22, t) + 0.004 * t), { w: lo ? wTop * 1.15 : wTop, th: lo ? 0.01 : 0.012, pow: 0.4, dark: lo ? 0.62 : 1 }));
  }
  return L;
}

// 생머리: 앞머리(홍합·세 가닥·깐머리) + 한 덩어리 뒷머리(단발 = 턱 아래·아래로 넓어짐, 긴머리 = 등까지·목 높이 커브). 홍합이면 흰 리본
function straight(fr, ln) {
  const hem = ln ? LONG : SHORT, L = [fr === 0 ? hairMass({ front: MUSSEL, off: 0.06, lumps: true, hem }) : hairMass({ front: SWEPT, hem })];
  if (fr === 1) L.push(...strands());
  return { g: merge(L), bow: fr === 0 };
}
// 똥머리: 정수리 똥머리 + 앞머리. 단발 = 다 올림, 긴머리 = 반묶음(뒷머리가 한 덩어리로 등까지)
function bun(fr, ln) {
  const top = U(0.97, PI), C = top.clone().multiplyScalar(R + 0.06), L = [];
  const vol = (u) => 0.01 + 0.022 * ss(0.3, 0.92, u.y);
  // 긴머리: 생머리처럼 한 덩어리로 등까지 풀고(반묶음) 정수리에 똥머리만 얹는다
  if (ln) L.push(fr === 0 ? hairMass({ front: MUSSEL, off: 0.06, lumps: true, hem: LONG }) : hairMass({ front: SWEPT, hem: LONG }));
  else if (fr === 0) L.push(hairMass({ front: MUSSEL, off: 0.06, lumps: true, up: BUN_UP }));
  else { const hl = (p) => { const a = Math.abs(p); return a < 1.3 ? SWEPT(a) * (1 - ss(1.0, 1.3, a)) + BUN_UP(p) * ss(1.0, 1.3, a) : BUN_UP(p); }; L.push(...sweptTo(top, hl, vol, 36)); }
  if (fr === 1) L.push(...strands(ln ? hugVol : vol));
  // 똥머리: 나선으로 감은 다발 + 속
  const ex = V(1, 0, 0), ez = top.clone().cross(ex).normalize(), coil = [];
  for (let i = 0; i <= 28; i++) { const a = i * 0.5, rr = 0.056 - i * 0.0011, h = 0.012 + i * 0.0019; coil.push(C.clone().addScaledVector(ex, Math.cos(a) * rr).addScaledVector(ez, Math.sin(a) * rr).addScaledVector(top, h - 0.02)); }
  L.push(lock(coil, { w: 0.032, th: 0.028, seg: 90, pow: 0.4 }));
  const core = new THREE.SphereGeometry(0.054, 20, 14); core.translate(C.x + top.x * 0.012, C.y + top.y * 0.012, C.z + top.z * 0.012);
  core.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(core.attributes.position.count * 3).fill(0.6), 3)); L.push(core);
  return { g: merge(L), parts: [['tie', new THREE.TorusGeometry(0.05, 0.012, 8, 22), C.clone().addScaledVector(top, -0.022), C.clone().addScaledVector(top, 1)]] };
}
// 포니테일: 뒤통수 높은 묶음 + 앞머리. 꼬리는 끝이 뾰족한 굵은 다발들이 휘어 내려온다(단발 = 짧게, 긴머리 = 길게)
function pony(fr, ln) {
  const TIE = V(0, 0.17, -0.19), tu = TIE.clone().normalize(), L = [];
  const vol = (u) => 0.01 + 0.022 * ss(0.3, 0.92, u.y);
  if (fr === 0) L.push(hairMass({ front: MUSSEL, off: 0.06, lumps: true, up: PONY_UP }));
  else { const hl = (p) => { const a = Math.abs(p); return a < 1.3 ? SWEPT(a) * (1 - ss(1.0, 1.3, a)) + PONY_UP(p) * ss(1.0, 1.3, a) : PONY_UP(p); }; L.push(...sweptTo(tu, hl, vol, 36, 0.97)); }
  if (fr === 1) L.push(...strands(vol));
  const rn = rng(5), k = ln ? 1 : 0.55;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2, ox = Math.cos(a) * 0.028, oy = Math.sin(a) * 0.024, len = (0.9 + rn() * 0.2) * k;
    const pts = [V(ox, 0.175 + oy, -0.2), V(ox * 1.3, 0.21 + oy, -0.27), V(ox * 1.8, 0.13 + oy * 0.6, -0.35), V(ox * 2.2, 0.17 - 0.21 * k, -0.37), V(ox * 2.4, 0.17 - 0.35 * len, -0.34), V(ox * 2.6 + (rn() - 0.5) * 0.03, 0.17 - 0.48 * len, -0.28 + (rn() - 0.5) * 0.03)];
    L.push(lock(pts, { w: 0.055, th: 0.034, pow: 0.85, seg: 26 }));
  }
  if (fr === 2) for (const s of [-1, 1]) L.push(lock(hang(s * 1.0, 0.45, -0.1, { r: 0.226, lift: 0.012 }), { w: 0.014, th: 0.007, pow: 0.9 }));
  return { g: merge(L), parts: [['ptie', new THREE.TorusGeometry(0.036, 0.013, 8, 20), TIE.clone(), V(0, 0.17 + 0.6, -0.19 - 0.8), 'dark']] };
}
STYLES.straight = straight; STYLES.bun = bun; STYLES.pony = pony;
// 뽀글머리(그림): 머리보다 큰 구름을 큼직한 공 하나하나로. 공마다 바깥은 밝고 이웃과 맞닿는 쪽은 어두워 하나씩 또렷하다
STYLES.curly = () => {
  const parts = [], r = rng(17), ga = PI * (3 - Math.sqrt(5)), n = new THREE.Vector3();
  const ok = (u) => !(u.y < -0.35 || (u.z > 0.3 && u.y < 0.46 && Math.abs(u.x) < 0.8));
  const ball = (c, rad, shade) => {
    const g = new THREE.SphereGeometry(rad, 14, 10), P = g.attributes.position, col = new Float32Array(P.count * 3), out = c.clone().normalize();
    for (let i = 0; i < P.count; i++) { n.fromBufferAttribute(P, i).divideScalar(rad); const k = shade * (0.42 + 0.58 * ss(-0.5, 0.85, n.dot(out))) * (0.9 + 0.1 * n.y); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.translate(c.x, c.y, c.z); parts.push(g);
  };
  const fib = (N, fn) => { for (let i = 0; i < N; i++) { const y = 1 - ((i + 0.5) / N) * 2, q = Math.sqrt(1 - y * y), a = i * ga; const u = V(Math.cos(a) * q, y, Math.sin(a) * q); if (ok(u)) fn(u); } };
  const rc = (u) => R + 0.02 + 0.07 * ss(0, 1, u.y);
  fib(46, (u) => ball(u.clone().multiplyScalar(rc(u) - 0.035), 0.075, 0.55)); // 속 공(틈 메우기)
  fib(64, (u) => ball(u.clone().multiplyScalar(rc(u)), 0.07 + 0.02 * ss(-0.2, 1, u.y) + r() * 0.01, 0.82 + r() * 0.12)); // 큰 공
  for (const p of spread(-0.9, 0.9, 6)) ball(U(0.52 + 0.06 * Math.abs(p), p).multiplyScalar(R + 0.03), 0.055, 0.85); // 이마 위 줄
  return { g: mergeGeometries(parts) };
};

// Buzz(그림): 헬멧처럼 두께가 뚜렷하다. 이마가 넓게 드러나는 곧은 수평 이마 선, 관자놀이에서 직각으로 꺾인 구레나룻 블록, 귀 위는 파이고 뒤로 비스듬히 내려간다.
// 앞 이마 끝은 뭉툭한 턱, 밑선은 흐리지 않고 딱 끊는다
const BUZZ_HL = table([[0, 0.52], [0.88, 0.5], [0.97, -0.1], [1.3, -0.12], [1.36, 0.05], [1.75, 0.04], [2.3, -0.08], [PI, -0.16]]);
const buzzShell = () => shell({
  hl: BUZZ_HL, rim: 0.9,
  thick: (d) => 0.011 + 0.008 * ss(0.2, 0.8, d.y) + 0.004 * ss(0.4, 0.9, d.z) * ss(0.2, 0.6, d.y),
  shade: 1,
}, 180, 110);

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



// ── 수염 ── 인중 수염은 고양이·생물 얼굴과 같은 팔자 수염, 턱수염은 SDF 덩어리,
// Full Beard 는 바탕 없이 턱 끝으로 모이는 결 다발을 여러 줄 겹친다(맨 아래 줄은 피부에 붙어 틈을 메움, 조각 수염)
export const BEARDS = [{ k: 'none', n: '없음' }, { k: 'mous', n: '인중수염' }, { k: 'goatee', n: '인중+턱수염' }, { k: 'full', n: 'Full Beard' }];
// 인중 수염: 고양이·생물 얼굴(cat.js addFace)과 같은 팔자 수염, 눈 크기·간격에 맞춰 같은 비율로
const MUS = (() => { const r = 0.038, gap = 0.075, w = (gap + r) * 1.08; return { w, y: 0.02 - r * 1.75 - w * 0.05 - 0.028, depth: r * 0.35 }; })();
const mustache = () => mustacheGeo(MUS.w, MUS.depth, MUS.y, (x, y) => Math.sqrt(Math.max(0, (R + 0.004) ** 2 - x * x - y * y)));
const inner = (x, y, z) => R - 0.006 - len3(x, y, z);
const close = (hair) => (x, y, z) => smax(hair(x, y, z), inner(x, y, z), 0.006);
const H = 0.0072;
const beardSDF = { goatee: () => close(ellipsoid(0, -0.13, 0.168, 0.042, 0.05, 0.034)) };
// 윗선(정규화 y): 가운데는 입술 자리를 비우고, 입꼬리(인중 수염 끝)에서 볼을 비스듬히 올라가 구레나룻(귀 앞)에서 머리와 만난다. 뒤는 턱 밑만
const BEARD_TOP = table([[0, -0.56], [0.3, -0.52], [0.45, -0.46], [0.62, -0.36], [0.9, -0.2], [1.2, -0.06], [1.42, 0.06], [1.56, 0.06], [1.66, -0.12], [1.9, -0.55], [2.2, -0.9], [2.5, -0.97], [PI, -0.97]]);
function fullBeard() {
  const thick = (d) => 0.009 + 0.008 * ss(-0.3, -0.8, d.y) + 0.022 * ss(-0.55, -0.95, d.y) * ss(0.1, 0.7, d.z);
  const Cu = V(0, -0.96, 0.28).normalize(), r = rng(31), L = [];
  // 줄마다 윗선(BEARD_TOP)보다 dy 아래에서 시작해 턱 끝(Cu)으로 모인다. lo: 두피 위 높이 배율(아래 겹은 피부에 붙는다)
  const row = (n, a, b, dy, k, lo, w, dark = 1) => { for (const p of spread(a, b, n)) { const y0 = BEARD_TOP(p) + dy; if (y0 < -0.93) continue; const u0 = U(y0, p); L.push(lock(flow(u0, towards(Cu), angTo(u0, Cu) * R * (k + 0.1 * r()), (t, u) => -0.002 + (thick(u) * lo + 0.004) * ss(0, 0.3, t) + 0.004 * t, 5), { w: w + 0.004 * r(), th: 0.011, seg: 8, rad: 6, pow: 1, dark: dark * (0.9 + 0.15 * r()) })); } };
  row(22, -1.5, 1.5, -0.02, 0.9, 0.35, 0.03, 0.62); // 아래 겹(피부에 붙어 틈을 메움)
  row(16, -1.25, 1.25, -0.26, 0.85, 0.5, 0.032, 0.62);
  row(26, -1.45, 1.45, -0.04, 0.8, 0.85, 0.024);
  row(20, -1.3, 1.3, -0.18, 0.75, 1, 0.026);
  row(14, -1.05, 1.05, -0.34, 0.7, 1.05, 0.026);
  row(8, -0.7, 0.7, -0.5, 0.6, 1.1, 0.024);
  L.push(lock(flow(U(-0.6, 0), V(0, -1, 0.25), 0.035, (t, u) => thick(u) + 0.004), { w: 0.013, th: 0.007, seg: 8, rad: 8, pow: 1 })); // 아랫입술 밑
  return merge(L);
}
export function beardMeshes(i, color) {
  const out = [], k = (BEARDS[i] || BEARDS[0]).k; if (k === 'none') return out;
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, vertexColors: o.vc ?? true });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'full') add(keepGeo('b:full', fullBeard), mat({ r: 0.6 }));
  if (beardSDF[k]) add(keepGeo('b:' + k, () => mesh(beardSDF[k](), [-0.28, -0.3, -0.1, 0.28, 0.1, 0.3], H, { ring: 0 })), mat());
  add(keepGeo('b:mous', mustache), mat({ r: 0.9, vc: false })).position.y = MUS.y;
  return out;
}


export const OPT = new Set(['straight', 'bun', 'pony']); // 앞머리·길이를 고르는 머리
const GEO = new Map();
const keepGeo = (k, make) => { let g = GEO.get(k); if (!g) { g = cachedGeo('h:' + k, make); // 메시 하나면 브라우저 저장본(geocache.js)
 const mark = (x) => { if (x && x.isBufferGeometry) x.userData.shared = true; else if (Array.isArray(x)) x.forEach(mark); else if (x && typeof x === 'object') Object.values(x).forEach(mark); }; mark(g); GEO.set(k, g); } return g; };
let stubTex = null;
function stubble() { // 짧게 민 머리의 점점이 박힌 결
  if (stubTex) return stubTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = 110 + Math.random() * 110; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1.2, 1.2); }
  stubTex = new THREE.CanvasTexture(c); stubTex.wrapS = stubTex.wrapT = THREE.RepeatWrapping; stubTex.repeat.set(6, 3); stubTex.colorSpace = THREE.SRGBColorSpace; stubTex.userData.keep = true;
  return stubTex;
}


// ── 머리 라이브러리(data/hair/<key>.bin) ── 받은 머리 메시(DummyHair.fbx·nv+toufa.obj 에서 고른 것)를 그대로 쓴다.
// 파일: 머리 반지름 1·중심 0·얼굴 +z 로 맞춘 Int16 좌표(÷8000) + 정점 밝기(바깥일수록 밝게) + 삼각형,
// 그리고 방위 36칸의 두피 머리선(그 위를 어두운 얇은 껍데기로 덮어 다발 사이로 두피가 비치지 않게). 필요할 때 받아 한 번만 만든다
const LIB = new Map(), EMPTY = new THREE.BufferGeometry(); EMPTY.userData.shared = true;
const LIB_K = R * 1.035; // 정규화 → 머리 그룹(두피 바로 위에 얹힘)
export function loadLib(k) {
  let p = LIB.get(k); if (p) return p;
  p = fetch(new URL(`../data/hair/${k}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('hair ' + k); return r.arrayBuffer(); }).then((buf) => {
    const [nv, ni, nc, big] = new Uint32Array(buf, 0, 4); let o = 16;
    const cap = new Float32Array(buf.slice(o, o + nc * 4)); o += nc * 4;
    const q = new Int16Array(buf.slice(o, o + nv * 6)); o += nv * 6;
    const cb = new Uint8Array(buf, o, nv); o += nv + ((4 - (nv % 4)) % 4);
    const idx = big ? new Uint32Array(buf.slice(o, o + ni * 4)) : new Uint16Array(buf.slice(o, o + ni * 2));
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    // 원본 머리는 우리 머리처럼 완전한 공이 아니라(옆이 좁고 앞뒤로 긺) 그대로 얹으면 옆·뒤에서 머리통·두피 덮개가 머리카락을 뚫고 나오고,
    // 정수리는 납작해 보인다. 정점마다 중심에서 잰 거리를 바꾼다: 정수리 쪽은 바깥으로 밀어 볼륨을 살리고(층 간격은 그대로),
    // 두피 덮개(정규화 ≈0.98)보다 안쪽은 1.01 바로 아래 얇은 층으로 모아 언제나 덮개·머리통 바깥에 있게 한다
    for (let i = 0; i < nv; i++) {
      let x = q[i * 3] / 8000, y = q[i * 3 + 1] / 8000, z = q[i * 3 + 2] / 8000;
      const r = Math.hypot(x, y, z) || 1;
      let ny = y / r;
      // 얼굴 앞에서 눈썹(ny 0.36) 아래로 내려온 앞머리는 눈썹 위 짧은 띠로 모은다(눈을 가리지 않게)
      const fw = ss(0.3, 0.55, z / r) * ss(0.85, 0.6, Math.abs(x) / r) * ss(-0.6, -0.4, ny);
      if (fw > 0 && ny < 0.36) {
        const ny2 = ny + (0.36 - (0.36 - ny) * 0.12 - ny) * fw, h = Math.sqrt(Math.max(1e-6, 1 - ny2 * ny2) / Math.max(1e-6, 1 - ny * ny));
        x *= h; z *= h; y = ny2 * r; ny = ny2;
      }
      const face = ss(0.35, 0.8, z / r) * ss(0.5, 0.15, ny); // 얼굴 앞(눈 높이)은 밀지 않음
      let r2 = r + (0.12 * ss(0.05, 0.85, ny) * ss(1.7, 1.15, r) + 0.03 * ss(-0.2, 0.3, ny) * ss(1.5, 1.1, r)) * (1 - face);
      if (r2 < 1.01) r2 = Math.max(0.992, 1.01 - (1.01 - r2) * 0.15);
      const k = (r2 / r) * LIB_K; pos[i * 3] = x * k; pos[i * 3 + 1] = y * k; pos[i * 3 + 2] = z * k;
    }
    for (let i = 0; i < nv; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = cb[i] / 255;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); g.userData.shared = true;
    // 두피 덮개: 방위 칸의 머리선(앞 이마는 너무 내려오지 않게)
    const hl = (phi) => { const f = ((phi + PI) / (2 * PI)) * nc - 0.5, i0 = Math.floor(f), t = f - i0, a = cap[((i0 % nc) + nc) % nc], b = cap[(((i0 + 1) % nc) + nc) % nc]; const h = a + (b - a) * t; const w = ss(1.35, 0.75, Math.abs(phi)); return h + (Math.max(h, 0.75) - h) * w; }; // 앞(이마 쪽)은 껍질을 높이 올려 앞머리 사이로 어두운 띠가 안 보이게
    const c = shell({ hl: (p) => hl(p) + 0.04, thick: () => 0.0015, shade: 0.55 }, 64, 40); // 머리통 바로 위(머리카락은 위 변환으로 늘 이보다 바깥)
    if (c.attributes.uv) c.deleteAttribute('uv'); c.userData.shared = true;
    const G = { g, cap: c }; LIB.set(k, G); return G;
  });
  p.catch(() => LIB.delete(k));
  LIB.set(k, p); return p;
}
export const libReady = (k) => { const v = LIB.get(k); return !!v && !(v instanceof Promise); };

// 머리 부품 [Mesh…] (머리 그룹에 붙는다). 재질은 사람마다 새로
export function hairMeshes(k, color, fr = 0, ln = 0) {
  const out = [];
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color: o.color ?? color, roughness: o.r ?? 0.5, metalness: 0, vertexColors: o.vc ?? true, ...(o.extra || {}) });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'bald') return out; // 빡빡이: 아무것도 없다
  if (k.startsWith('lib:')) {
    const key = k.slice(4), hm = add(EMPTY, mat({ r: 0.55, extra: { side: THREE.DoubleSide } })), cm = add(EMPTY, mat({ r: 0.7 }));
    const put = (G) => { hm.geometry = G.g; cm.geometry = G.cap; };
    const v = LIB.get(key); if (v && !(v instanceof Promise)) put(v); else loadLib(key).then(put, () => {});
    return out;
  }
  if (k === 'buzz') { add(keepGeo('h:buzz', buzzShell), mat({ r: 0.95, extra: { map: stubble() } })); return out; }
  if (!STYLES[k]) return out;
  const opt = OPT.has(k), S = keepGeo('h:' + k + (opt ? fr + '' + ln : ''), () => STYLES[k](fr, ln));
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
