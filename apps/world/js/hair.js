// 머리 모양(look.js 의 HAIRS): 두피에서 띄운 덩어리와 큰 다발을 거리 함수(js/sdf.js)로 부드럽게 합치고 머리선·얼굴 자리를 깎아
// 하나의 닫힌 매끈한 메시로 만든다(장난감 피규어 같은 조각 머리, 구멍 없음). 결은 다발 홈, 명암은 정점 색(오목한 곳 AO + 윤기 띠).
// buzz·bald 는 점 텍스처 껍데기(shell), 땋은 머리 마디·리본·고무줄은 따로 붙는 부품.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mustacheGeo } from './cat.js';
import { len3, smin, smax, ellipsoid, sphere, cone, lock, group, mesh } from './sdf.js';

const R = 0.21;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// |φ|(0 = 앞, π = 뒤) → 값 표를 부드럽게 잇는다
const table = (rows) => (p) => {
  p = Math.abs(p);
  for (let i = 1; i < rows.length; i++) if (p <= rows[i][0]) { const [a, va] = rows[i - 1], [b, vb] = rows[i]; const k = ss(0, 1, (p - a) / (b - a)); return va + (vb - va) * k; }
  return rows[rows.length - 1][1];
};

// 껍데기: P = { hl(φ) 머리선 높이(정규화 y), thick(d), groove(d) -1..1, ga 홈 깊이, cut(φ) 끝이 떠서 두께가 보이는 곳(앞머리), alpha 투명하게 흐림 }
// 구의 세로줄마다 머리선 바로 아래 정점을 머리선 위로 끌어올려(snap) 가장자리가 계단 없이 머리선을 따라가게 하고, 그 아래는 버린다.
function shell(P, ws = 200, hs = 120) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const pos = g.attributes.position, n = pos.count, CN = P.alpha ? 4 : 3, col = new Float32Array(n * CN), drop = new Uint8Array(n), d = new THREE.Vector3();
  for (let ix = 0; ix <= ws; ix++) {
    const ps = (ix / ws) * Math.PI * 2, sx = -Math.cos(ps), sz = Math.sin(ps), phi = Math.atan2(sx, sz);
    const h = P.hl(phi), cut = P.cut ? P.cut(phi) : false;
    let snapped = -1;
    for (let iy = 0; iy <= hs; iy++) {
      const i = iy * (ws + 1) + ix, th = (iy / hs) * Math.PI;
      let y = Math.cos(th), edge = false;
      if (!P.alpha && y < h) {
        // 머리선 아래 정점은 가장자리 정점 자리로 모은다(옆 줄과 사이에 이빨 빠진 틈이 안 생기게)
        if (snapped >= 0) { drop[i] = 1; pos.setXYZ(i, pos.getX(snapped), pos.getY(snapped), pos.getZ(snapped)); for (let k = 0; k < CN; k++) col[i * CN + k] = col[snapped * CN + k]; continue; }
        snapped = i; edge = true; y = h;
      }
      const rr = Math.sqrt(Math.max(0, 1 - y * y)); d.set(sx * rr, y, sz * rr);
      const gv = P.groove ? P.groove(d, phi) : 0, t = P.thick(d, phi);
      const r = R + (edge && !cut ? Math.max(0.0025, t * 0.3) : cut ? Math.max(0.005, t * ss(h, h + 0.16, y)) + gv * (P.ga ?? 0.003) * ss(h, h + 0.1, y) : t + gv * (P.ga ?? 0.003) * (edge ? 0 : 1)); // 앞머리 끝은 얇게
      pos.setXYZ(i, d.x * r, d.y * r, d.z * r);
      const c = (0.86 + 0.14 * gv) * (cut ? 1 : 0.8 + 0.2 * ss(h, h + 0.22, y));
      col[i * CN] = col[i * CN + 1] = col[i * CN + 2] = c; if (P.alpha) col[i * CN + 3] = ss(h - 0.08, h + 0.14, y);
    }
  }
  const idx = g.index.array, out = [];
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (drop[a] + drop[b] + drop[c] < 2) out.push(a, b, c); }
  g.setIndex(out); g.setAttribute('color', new THREE.BufferAttribute(col, CN));
  g.computeVertexNormals();
  return g;
}

// 세 가닥 땋은 머리: 좌우로 기운 마디가 번갈아 겹치며 내려가고, 끝은 고무줄 + 풀린 꼬리
function braid() {
  const parts = [], n = 10;
  const at = (i) => { const k = i / n; return new THREE.Vector3(0, -0.13 - i * 0.043, -0.222 - 0.02 * Math.sin(k * 1.6)); };
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, w = 1 - (i / n) * 0.35, p = at(i);
    const g = new THREE.SphereGeometry(0.036, 14, 10); g.scale(0.95 * w, 1.25 * w, 0.72 * w); g.rotateZ(s * 0.62); g.translate(p.x + s * 0.014 * w, p.y, p.z);
    const c = new Float32Array(g.attributes.position.count * 3).fill(i % 2 ? 0.92 : 1); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  }
  const e = at(n - 0.4), tail = new THREE.ConeGeometry(0.032, 0.085, 12, 1, true); tail.scale(1, 1, 0.7); tail.translate(e.x, e.y - 0.0425, e.z); // 꼭짓점이 위 = 아래로 퍼지는 꼬리
  tail.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tail.attributes.position.count * 3).fill(0.9), 3));
  tail.computeVertexNormals(); parts.push(tail);
  return { g: mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), tie: at(n - 0.35) };
}

const STYLES = {
  buzz: { hl: table([[0, 0.56], [0.45, 0.52], [0.7, 0.44], [1.1, 0.05], [1.45, -0.32], [2.1, -0.45], [Math.PI, -0.56]]), thick: () => 0.006, ga: 0 },
  bald: { hl: table([[0, 0.6], [0.6, 0.5], [1.1, 0.05], [1.5, -0.3], [2.2, -0.45], [Math.PI, -0.56]]), thick: () => 0.003, ga: 0 },
};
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


// ── 조각한 덩어리 머리(SDF) ── 좌표는 머리 그룹 기준(두개골 중심 0, 얼굴 +z, 눈 y 0.02, 눈썹 ≈ 0.075)
// 머리 = 두피에서 띄운 덩어리 + 큰 다발들을 부드럽게 합치고, 머리선 아래·얼굴 자리를 깎은 뒤 두개골 안쪽을 깎아 닫힌 껍질로
const phiOf = (x, z) => Math.atan2(x, z);
const yTable = (rows) => table(rows.map(([a, v]) => [a, v * R])); // 정규화 높이 표 → 절대 높이
const cutBy = (tb) => (x, y, z) => tb(phiOf(x, z)) - y; // 양수 = 머리선 아래(깎임)
const inner = (x, y, z) => R - 0.006 - len3(x, y, z);
const close = (hair) => (x, y, z) => smax(hair(x, y, z), inner(x, y, z), 0.006);
const cut = (f, c, k = 0.012) => (x, y, z) => smax(f(x, y, z), c(x, y, z), k);
const join = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };
const minus = (f, g, k = 0.006) => (x, y, z) => smax(f(x, y, z), -g(x, y, z), k);
const groove = (a, b, r) => cone(a, b, r, r); // 가르마 홈
// 둥근 상자(앞 얼굴 자리 깎기)
const rbox = (cx, cy, cz, hx, hy, hz, r) => (x, y, z) => {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
// 아래로 늘어진 머리 기둥(긴 머리·단발): xz 타원 단면, 위는 열림(덩어리와 합쳐짐), 아래 끝선 yb(φ)
const drape = (rx, rz, yb, curl = 0, flare = 0) => (x, y, z) => {
  const k = (1 - curl * Math.min(1, Math.max(0, (yb(phiOf(x, z)) + 0.09 - y) / 0.09))) * (1 + flare * Math.min(1, Math.max(0, -y / 0.3)));
  const dxz = (Math.sqrt((x / (rx * k)) ** 2 + (z / (rz * k)) ** 2) - 1) * Math.min(rx, rz) * k;
  return Math.max(dxz, yb(phiOf(x, z)) - y, y - 0.03);
};
// 얼굴 자리 아치(위는 둥근 타원, 아래는 곧게): 앞(z > z0)만 깎는다
const arch = (rx, ytop, ry = 0.09, z0 = -0.02) => (x, y, z) => {
  const cy = ytop - ry, d = y > cy ? (Math.sqrt((x / rx) ** 2 + ((y - cy) / ry) ** 2) - 1) * Math.min(rx, ry) : Math.abs(x) - rx;
  return Math.max(d, z0 - z);
};
// 결 다발 홈: 늘어진 부분은 방위각 따라, 위쪽은 정수리 점 c 둘레 각 따라
const clumpsDown = (f, n, a, y0 = 0.04) => (x, y, z) => f(x, y, z) + a * Math.sin(phiOf(x, z) * n + 0.6 * Math.sin(phiOf(x, z) * 3.1)) * Math.min(1, Math.max(0, (y0 - y) / 0.05));
function clumpsAround(f, c, n, a) {
  const C = new THREE.Vector3(...c).normalize(), e1 = new THREE.Vector3(0, 1, 0).cross(C).normalize(), e2 = C.clone().cross(e1);
  return (x, y, z) => { const l = len3(x, y, z) || 1, cd = (x * C.x + y * C.y + z * C.z) / l, w = Math.min(1, (1 + cd) / 0.5) * Math.min(1, (1 - cd) / 0.3); const t = Math.atan2(x * e1.x + y * e1.y + z * e1.z, x * e2.x + y * e2.y + z * e2.z); return f(x, y, z) + a * w * w * (0.65 * Math.sin(t * n) + 0.35 * Math.sin(t * n * 2.3 + 1.1)); }; // 모이는 점 근처는 흐리게
}
const cap = (tx, ty, tz, dy = 0.012, dz = -0.008) => ellipsoid(0, dy, dz, R + tx, R + ty, R + tz);
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const dirAt = (yn, phi, r) => { const q = Math.sqrt(Math.max(0, 1 - yn * yn)); return [Math.sin(phi) * q * r, yn * r, Math.cos(phi) * q * r]; };
// 머리 위 점 a 에서 b 방향으로 두피를 따라 가는 점들(구면 보간) — 다발이 머리 둘레를 감싸며 흐르게
function arc(a, b, n, r0, r1) {
  const A = new THREE.Vector3(...a).normalize(), B = new THREE.Vector3(...b).normalize(), out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, v = A.clone().lerp(B, t).normalize().multiplyScalar(r0 + (r1 - r0) * t); out.push([v.x, v.y, v.z]); }
  return out;
}

const SHORT = [-0.3, -0.22, -0.3, 0.3, 0.33, 0.3];
const SD = {
  slick: () => {
    const tb = yTable([[0, 0.56], [0.4, 0.58], [0.7, 0.48], [1.0, 0.28], [1.35, -0.1], [1.6, -0.28], [2.3, -0.48], [Math.PI, -0.55]]);
    const vol = join(0.045, cap(0.02, 0.028, 0.03), ellipsoid(0, 0.13, 0.095, 0.12, 0.075, 0.11));
    const lined = (x, y, z) => vol(x, y, z) + 0.003 * Math.sin(x * 70) * Math.min(1, Math.max(0, y / 0.15)); // 뒤로 넘긴 굵은 결
    return { f: close(cut(lined, cutBy(tb))), box: SHORT };
  },
  bangs: () => {
    const tb = yTable([[0, 0.6], [0.95, 0.58], [1.2, 0.15], [1.5, -0.2], [2.2, -0.43], [Math.PI, -0.53]]);
    const c = (x, y, z) => { const p = Math.abs(phiOf(x, z)); return p < 1.0 ? 0.066 + 0.017 * Math.abs(Math.sin((x * Math.PI) / 0.064)) + 0.06 * Math.max(0, (p - 0.7) / 0.3) ** 2 - y : tb(p) - y; };
    return { f: close(cut(clumpsAround(cap(0.034, 0.044, 0.036, 0.018, -0.004), [0, 0.8, -0.6], 24, 0.0025), c, 0.008)), box: SHORT };
  },
  part: () => {
    const tb = yTable([[0, 0.55], [0.5, 0.52], [0.9, 0.3], [1.35, -0.12], [1.6, -0.28], [2.2, -0.45], [Math.PI, -0.55]]);
    const sweep = cone([-0.06, 0.19, 0.1], [0.12, 0.12, 0.165], 0.05, 0.034);
    const vol = minus(join(0.035, cap(0.028, 0.034, 0.032), sweep), groove([-0.072, 0.235, 0.06], [-0.072, 0.2, -0.08], 0.006), 0.008);
    const c = (x, y, z) => { const p = phiOf(x, z); return tb(p) - y - (p > 0 ? 0.045 * Math.min(1, p / 0.35) * Math.max(0, Math.min(1, (1.05 - p) / 0.4)) : 0); };
    return { f: close(cut(clumpsAround(vol, [0.4, 0.75, 0.3], 18, 0.0025), c)), box: SHORT };
  },
  long: () => {
    const yb = (p) => -0.35 + 0.026 * Math.abs(Math.sin(p * 3.5)); // 끝이 둥근 다발 몇 개
    const dr = clumpsDown(drape(0.236, 0.23, yb, 0, 0.06), 15, 0.0045);
    const vol = minus(join(0.05, clumpsAround(cap(0.026, 0.03, 0.03), [0, 1, -0.15], 26, 0.0022), dr), groove([0, 0.25, 0.09], [0, 0.21, -0.06], 0.005));
    return { f: close(minus(vol, arch(0.155, 0.112, 0.1), 0.022)), box: [-0.32, -0.4, -0.32, 0.32, 0.33, 0.32] };
  },
  bob: () => {
    const yb = (p) => -0.212 - 0.022 * Math.max(0, Math.cos(p)); // 앞쪽이 조금 길다(턱선을 감쌈)
    const dr = clumpsDown(drape(0.25, 0.244, yb, 0.11), 20, 0.0035);
    const fr = (x, y, z) => (z > 0.12 && y < 0.15 ? 0.0028 * Math.sin(x * 95) : 0); // 앞머리 결
    const vol = minus(join(0.05, cap(0.034, 0.042, 0.034, 0.01, -0.004), dr), groove([0.06, 0.25, 0.05], [0.06, 0.21, -0.06], 0.005));
    const face = rbox(0, -0.25, 0.32, 0.153, 0.326, 0.33, 0.028); // 위 끝 = 눈썹 위 y 0.076 에서 반듯한 앞머리
    return { f: close(minus((x, y, z) => vol(x, y, z) + fr(x, y, z), face, 0.01)), box: [-0.3, -0.28, -0.3, 0.3, 0.33, 0.3] };
  },
  pony: () => {
    const tb = yTable([[0, 0.58], [0.4, 0.56], [0.8, 0.4], [1.15, 0.06], [1.5, -0.28], [2.2, -0.48], [Math.PI, -0.58]]);
    const capF = minus(cap(0.016, 0.02, 0.02, 0.008, -0.006), groove([0, 0.24, 0.07], [0, 0.22, -0.06], 0.004));
    const tail = lock([[0, 0.15, -0.165], [0, 0.205, -0.245], [0, 0.175, -0.31], [0, 0.03, -0.335], [0, -0.15, -0.3], [0, -0.27, -0.27]], [0.04, 0.047, 0.046, 0.04, 0.026, 0.006]);
    const side = [-1, 1].map((s) => lock([[s * 0.142, 0.12, 0.13], [s * 0.168, 0.03, 0.126], [s * 0.172, -0.085, 0.104]], [0.013, 0.011, 0.004]));
    return { f: close(join(0.02, cut(capF, cutBy(tb)), tail, ...side)), box: [-0.3, -0.32, -0.38, 0.3, 0.3, 0.3] };
  },
  braid: () => {
    const tb = yTable([[0, 0.56], [0.35, 0.58], [0.7, 0.44], [1.1, 0.08], [1.5, -0.28], [2.2, -0.48], [Math.PI, -0.58]]);
    return { f: close(cut(cap(0.014, 0.018, 0.018, 0.006, -0.006), cutBy(tb))), box: SHORT };
  },
  curly: () => puffs(0.034, 0.02, 300, 0.03, 0.011, 7),
  perm: () => puffs(0.048, 0.03, 130, 0.034, 0.015, 5),
  shag: () => {
    const tb = yTable([[0, 0.5], [0.6, 0.48], [1.1, 0.12], [1.5, -0.2], [2.2, -0.43], [Math.PI, -0.5]]);
    const r = rng(11), W = new THREE.Vector3(0.05, 0.86, -0.5).normalize(), L = [];
    for (let k = 0; k < 16; k++) { // 정수리 소용돌이에서 사방으로 흐르는 큰 다발, 옆·뒤 끝은 살짝 바깥으로
      const az = (k / 16) * Math.PI * 2 + r() * 0.2, e1 = new THREE.Vector3(1, 0, 0), e2 = W.clone().cross(e1).normalize();
      const dir = W.clone().multiplyScalar(Math.cos(1.15)).addScaledVector(e1.clone().multiplyScalar(Math.cos(az)).addScaledVector(e2, Math.sin(az)), Math.sin(1.15)).normalize();
      if (dir.z > 0.45 && dir.y < 0.75) continue; // 얼굴 쪽은 앞머리가 맡음
      const end = dir.clone().multiplyScalar(R + 0.02); end.y -= 0.03; const tip = end.clone().add(new THREE.Vector3(end.x, -0.25, end.z).normalize().multiplyScalar(0.05));
      const pts = arc([W.x, W.y, W.z], [dir.x, dir.y, dir.z], 3, R + 0.045, R + 0.03); pts.push([tip.x, tip.y, tip.z]);
      L.push(lock(pts, [0.05, 0.05, 0.046, 0.034, 0.009]));
    }
    for (let k = 0; k < 5; k++) { const x = -0.12 + k * 0.06; L.push(lock([[x * 0.6, 0.2, 0.1], [x * 0.95, 0.15, 0.19], [x, 0.095, 0.226], [x * 1.05, 0.072, 0.218]], [0.036, 0.034, 0.024, 0.008])); }
    return { f: close(join(0.016, cut(cap(0.03, 0.038, 0.034, 0.02, -0.01), cutBy(tb)), group(L, 0.014))), box: [-0.32, -0.24, -0.32, 0.32, 0.34, 0.32] };
  },
  wolf: () => { // 이마 위로 솟아 뒤로 넘긴 웨이브 + 귀를 덮고 목덜미에서 바깥으로 뻗친 꼬리(늘어진 덩어리 하나)
    const yb = (p) => -0.12 - 0.07 * Math.max(0, -Math.cos(p)) + 0.028 * Math.abs(Math.sin(p * 4)); // 뒤가 더 길고 끝은 몇 갈래
    const dr = clumpsDown(drape(0.238, 0.236, yb, 0.03, 0.05), 13, 0.006, 0.08);
    const vol = join(0.05, clumpsAround(join(0.05, cap(0.03, 0.04, 0.036, 0.02, -0.012), ellipsoid(0, 0.14, 0.09, 0.14, 0.08, 0.11)), [0, 0.35, 1], 14, 0.005), dr);
    const wavy = (x, y, z) => vol(x, y, z) + 0.004 * Math.sin(y * 50 + x * 16);
    return { f: close(minus(wavy, arch(0.168, 0.125, 0.1), 0.02)), box: [-0.33, -0.3, -0.32, 0.33, 0.34, 0.3] };
  },
};
// 뽀글·곱슬: 바탕 덩어리 + 동글동글한 구를 부드럽게(구름처럼)
function puffs(rad, k, N, out, jitter, seed) {
  const tb = yTable([[0, 0.5], [0.6, 0.46], [1.1, 0.06], [1.5, -0.22], [2.2, -0.43], [Math.PI, -0.5]]), r = rng(seed), list = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const yn = 1 - (i / (N - 1)) * 1.8, q = Math.sqrt(Math.max(0, 1 - yn * yn)), a = i * ga, x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (yn * R < tb(phiOf(x, z)) + rad * 0.4) continue;
    const rr = R + out + 0.012 * Math.max(0, yn) + r() * jitter * 0.5;
    list.push(sphere(x * rr, yn * rr, z * rr, rad * (0.85 + 0.3 * r())));
  }
  return { f: close(join(k, cut(cap(out * 0.8, out, out * 0.85, 0.01, -0.005), cutBy(tb)), group(list, k))), box: [-0.34, -0.24, -0.34, 0.34, 0.35, 0.34] };
}
const H = 0.0072;
const sculpt = (k) => keepGeo('s:' + k, () => { const S = SD[k](); return mesh(S.f, S.box, H); });

// ── 수염 ── 인중 수염은 고양이·생물 얼굴과 같은 팔자 수염, 턱·Full Beard 는 같은 SDF 덩어리
export const BEARDS = [{ k: 'none', n: '없음' }, { k: 'mous', n: '인중수염' }, { k: 'goatee', n: '인중+턱수염' }, { k: 'full', n: 'Full Beard' }];
const FULL_TOP = table([[0, -0.6], [0.35, -0.57], [0.7, -0.49], [1.05, -0.38], [1.35, -0.25], [1.5, -0.15], [1.6, -1.3]]); // 귀 밑(정규화 -0.1)에서 턱까지
// 인중 수염: 고양이·생물 얼굴(cat.js addFace)과 같은 팔자 수염, 눈 크기·간격에 맞춰 같은 비율로
const MUS = (() => { const r = 0.038, gap = 0.075, w = (gap + r) * 1.08; return { w, y: 0.02 - r * 1.75 - w * 0.05 - 0.028, depth: r * 0.35 }; })();
const mustache = () => mustacheGeo(MUS.w, MUS.depth, MUS.y, (x, y) => Math.sqrt(Math.max(0, (R + 0.004) ** 2 - x * x - y * y)));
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
const keepGeo = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); const mark = (x) => { if (x && x.isBufferGeometry) x.userData.shared = true; }; if (g.isBufferGeometry) mark(g); else Object.values(g).forEach(mark); GEO.set(k, g); } return g; };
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
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color: o.color ?? color, roughness: o.r ?? 0.52, metalness: 0, vertexColors: o.vc ?? true, ...(o.extra || {}) });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'bald') { // 민 머리: 머리색이 살짝 비치는 파르스름한 두피 + 점점이
    const c = new THREE.Color('#f3f5f8').lerp(new THREE.Color(color), 0.1);
    add(keepGeo('h:bald', () => shell(STYLES.bald, 140, 90)), mat({ color: '#' + c.getHexString(), r: 0.9, extra: { map: stubble() } }));
    return out;
  }
  if (k === 'buzz') { add(keepGeo('h:buzz', () => shell(STYLES.buzz)), mat({ r: 0.95, extra: { map: stubble() } })); return out; }
  if (!SD[k]) return out;
  add(sculpt(k), mat({ r: k === 'slick' ? 0.35 : 0.52 }));
  if (k === 'bob') {
    const bow = add(keepGeo('h:bow', bowGeo), new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.6 })); // 사진의 흰 리본
    bow.position.set(...dirAt(0.62, -0.95, R + 0.048)); bow.lookAt(bow.position.clone().multiplyScalar(2)); bow.rotateZ(0.4);
  }
  if (k === 'pony') {
    const tie = add(keepGeo('h:ptie', () => new THREE.TorusGeometry(0.036, 0.012, 8, 20)), mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.55).getHexString(), r: 0.5, vc: false }));
    tie.position.set(0, 0.16, -0.18); tie.lookAt(0, 0.16 + 0.6, -0.18 - 0.8);
  }
  if (k === 'braid') {
    const b = keepGeo('h:braidRope', braid);
    add(b.g, mat({ r: 0.55 }));
    const tie = add(keepGeo('h:btie', () => new THREE.TorusGeometry(0.022, 0.008, 8, 18)), new THREE.MeshStandardMaterial({ color: '#d33b3b', roughness: 0.5 }));
    tie.position.copy(b.tie); tie.rotation.x = Math.PI / 2;
    const tie2 = add(keepGeo('h:btie2', () => new THREE.TorusGeometry(0.03, 0.009, 8, 18)), new THREE.MeshStandardMaterial({ color: '#d33b3b', roughness: 0.5 }));
    tie2.position.set(0, -0.115, -0.212); tie2.rotation.x = Math.PI / 2 + 0.5;
  }
  return out;
}
