// 머리 모양(look.js 의 HAIRS)을 실제 머리처럼: 두개골(반지름 0.21, 얼굴 +z, 눈 (±0.075, 0.02, 0.19))을 감싸는 머리 껍데기를
// 방향마다 두께·머리선·머리결 홈으로 빚는다. 머리선 아래는 두개골 속으로 파고들게 해(껍데기 반지름 < 0.21) 이마·구레나룻 선이 깔끔하게 남고,
// 앞머리처럼 끝이 떠 있어야 하는 곳은 잘라서 두께가 보이게 한다. 긴 머리·땋은 머리·뽀글 컬은 따로 붙는 부품.
// 머리결 명암은 정점 색(홈은 어둡게, 머리선 쪽은 살짝 어둡게)이라 머리 색(재질 color)과 곱해진다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mustacheGeo } from './cat.js';

const R = 0.21;
// 지그재그(앞머리 끝이 뾰족하게 갈라짐): 0..1, 정수에서 0
const zig = (x) => { const f = x - Math.floor(x); return Math.abs(f - 0.5) * 2 * (0.75 + 0.25 * Math.sin(Math.floor(x) * 12.9898)); };
// 머리결 홈: 굵은 결 + 가는 결을 섞어 고르지 않게(-1..1)
const wav = (a, n) => 0.6 * Math.sin(a * n) + 0.4 * Math.sin(a * n * 2.37 + 1.7);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// |φ|(0 = 앞, π = 뒤) → 값 표를 부드럽게 잇는다
const table = (rows) => (p) => {
  p = Math.abs(p);
  for (let i = 1; i < rows.length; i++) if (p <= rows[i][0]) { const [a, va] = rows[i - 1], [b, vb] = rows[i]; const k = ss(0, 1, (p - a) / (b - a)); return va + (vb - va) * k; }
  return rows[rows.length - 1][1];
};
// 점 c 를 축으로 도는 각(그 점에서 퍼져 나가는 머리결): 홈 = sin(각 × n)
function around(c) {
  c = new THREE.Vector3(...c).normalize();
  const e1 = new THREE.Vector3(0, 1, 0).cross(c); if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0); e1.normalize();
  const e2 = c.clone().cross(e1);
  return (d) => Math.atan2(d.dot(e1), d.dot(e2));
}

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

// 긴 머리 커튼: 얼굴 앞(|θ| < θa)을 비우고 어깨 아래까지 곧게 떨어지는 결 있는 면
function curtain() {
  const nT = 120, nV = 30, ta = 0.82, y0 = 0.04, pos = [], col = [], idx = [];
  for (let i = 0; i <= nT; i++) {
    const th = ta + (i / nT) * (Math.PI * 2 - 2 * ta), s = Math.sin(th), c = Math.cos(th);
    const front = 1 - ss(0, 1.1, Math.min(th - ta, Math.PI * 2 - ta - th)); // 앞쪽 가닥은 얼굴 옆으로 조금 짧게
    const yb = -0.36 + 0.025 * Math.sin(th * 7.3) + 0.015 * Math.sin(th * 17.1) + 0.05 * front;
    const gr = 0.0045 * Math.sin(th * 34) + 0.0025 * Math.sin(th * 81 + 1.3);
    for (let j = 0; j <= nV; j++) {
      const v = j / nV, y = y0 + (yb - y0) * v;
      const r = R + 0.024 + gr * ss(0, 0.3, v) + 0.004 * ss(0.05, 0.5, v) - 0.014 * ss(0.85, 1, v) - 0.03 * front * ss(0.15, 0.7, v);
      pos.push(s * r, y, c * r);
      const sh = (0.84 + 0.16 * (gr / 0.007)) * (1 - 0.12 * ss(0.85, 1, v));
      col.push(sh, sh, sh);
    }
  }
  for (let i = 0; i < nT; i++) for (let j = 0; j < nV; j++) { const a = i * (nV + 1) + j, b = a + nV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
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

// 모양 정의(머리선 hl 은 정규화 높이: 눈 위 끝 ≈ 0.3, 귀 자리 ≈ -0.1, 목 ≈ -0.6)
const STYLES = {
  buzz: { hl: table([[0, 0.56], [0.45, 0.52], [0.7, 0.44], [1.1, 0.05], [1.45, -0.32], [2.1, -0.45], [Math.PI, -0.56]]), thick: () => 0.006, ga: 0 },
  slick: {
    hl: table([[0, 0.6], [0.32, 0.66], [0.55, 0.6], [0.9, 0.35], [1.4, -0.22], [2.2, -0.45], [Math.PI, -0.55]]),
    thick: (d) => 0.016 + 0.03 * ss(-0.4, 0.9, d.z) * ss(0.2, 0.8, d.y), // 앞이 살짝 솟음
    groove: (d) => wav(d.x * 7, 7) * ss(-0.1, 0.4, d.y), ga: 0.003,
  },
  bangs: { // 덮머리: 눈썹 위까지 덮는 앞머리(끝이 떠 있고 갈라짐), 위가 둥글게 부풂
    hl: (p) => Math.abs(p) < 1.05 ? 0.36 + 0.075 * zig(p * 2.4 + 0.25) + 0.14 * ss(0.55, 1.05, Math.abs(p)) : table([[1.05, 0.55], [1.25, 0.1], [1.5, -0.22], [2.2, -0.42], [Math.PI, -0.55]])(p),
    cut: (p) => Math.abs(p) < 1.05,
    thick: (d) => 0.02 + 0.026 * ss(-0.3, 0.8, d.y) + 0.008 * ss(0.3, 0.9, d.z),
    groove: (() => { const a = around([0, 0.7, -0.7]); return (d) => wav(a(d), 34); })(), ga: 0.0028,
  },
  part: { // 가르마: 왼쪽(캐릭터 기준 오른쪽, x<0) 가르마에서 반대쪽으로 넘긴 머리, 큰 쪽이 이마를 비스듬히
    hl: (p) => { const b = table([[0, 0.58], [0.5, 0.56], [0.9, 0.3], [1.4, -0.22], [2.2, -0.45], [Math.PI, -0.55]])(p); return p > 0 ? Math.min(b, 0.62 - 0.38 * ss(0.05, 0.75, p) * ss(1.25, 0.75, p) - 0.1 * ss(-0.3, 0.3, p)) : b; },
    thick: (d) => (0.02 + 0.028 * ss(-0.45, 0.6, d.x) * ss(0.1, 0.8, d.y)) * (1 - 0.85 * Math.exp(-(((d.x + 0.32) / 0.05) ** 2)) * ss(0.2, 0.5, d.y) * ss(-0.5, 0, d.z)),
    groove: (d) => wav(d.z * 5 - (d.x + 0.32) * 1.6, 6) * ss(0.0, 0.5, d.y), ga: 0.003,
  },
  braid: { // 뒤로 바짝 넘겨 땋음: 결이 목덜미로 모인다
    hl: table([[0, 0.56], [0.35, 0.58], [0.7, 0.44], [1.1, 0.08], [1.5, -0.28], [2.2, -0.48], [Math.PI, -0.58]]),
    thick: () => 0.013,
    groove: (() => { const a = around([0, -0.5, -0.85]); return (d) => wav(a(d), 36); })(), ga: 0.0024,
  },
  long: { // 가운데 가르마 긴 생머리
    hl: table([[0, 0.5], [0.5, 0.42], [0.85, 0.05], [1.2, -0.25], [Math.PI, -0.35]]),
    thick: (d) => 0.024 * (1 - 0.8 * Math.exp(-((d.x / 0.035) ** 2)) * ss(0.25, 0.55, d.y) * ss(-0.4, 0.1, d.z)),
    groove: (d, p) => wav(p, 34) * ss(0.95, 0.4, d.y), ga: 0.003,
  },
  curly: { hl: table([[0, 0.5], [0.6, 0.45], [1.1, 0.0], [1.5, -0.25], [2.2, -0.45], [Math.PI, -0.5]]), thick: () => 0.026, ga: 0 },
  bald: { hl: table([[0, 0.6], [0.6, 0.5], [1.1, 0.05], [1.5, -0.3], [2.2, -0.45], [Math.PI, -0.56]]), thick: () => 0.003, ga: 0 },
  // 아래 셋은 껍데기(바탕) 위에 가닥(lock)·컬을 얹는다
  shag: { hl: table([[0, 0.5], [0.6, 0.46], [1.1, 0.1], [1.5, -0.2], [2.2, -0.42], [Math.PI, -0.5]]), thick: () => 0.016, groove: (() => { const a = around([0.1, 0.8, -0.55]); return (d) => wav(a(d), 30); })(), ga: 0.002 },
  wolf: { hl: table([[0, 0.6], [0.3, 0.62], [0.55, 0.55], [0.95, 0.25], [1.35, -0.3], [2.2, -0.5], [Math.PI, -0.6]]), thick: (d) => 0.02 + 0.012 * ss(0, 0.8, d.y), groove: (() => { const a = around([0, 0.55, 0.83]); return (d) => wav(a(d), 30); })(), ga: 0.002 },
  bob: { // 단발 + 일자 앞머리(눈썹 위에서 반듯하게 잘림, 끝이 살짝 갈라짐), 정수리는 가르마
    hl: (p) => Math.abs(p) < 0.95 ? 0.31 + 0.012 * zig(p * 7 + 0.3) + 0.2 * ss(0.62, 0.95, Math.abs(p)) : table([[0.95, 0.5], [1.2, 0.2], [1.6, -0.2], [Math.PI, -0.3]])(p),
    cut: (p) => Math.abs(p) < 0.95,
    thick: (d) => 0.024 + 0.02 * ss(-0.2, 0.8, d.y) * (1 - 0.8 * Math.exp(-((d.x / 0.03) ** 2)) * ss(0.7, 0.85, d.y) * ss(0.1, -0.4, d.z)),
    groove: (d, p) => Math.abs(p) < 0.95 && d.y < 0.62 ? wav(d.x * 9, 9) : wav(p, 34) * ss(0.98, 0.5, d.y), ga: 0.0026,
  },
  pony: { // 하이 포니테일: 가운데 가르마에서 정수리 뒤로 바짝 모은다
    hl: table([[0, 0.58], [0.4, 0.55], [0.8, 0.38], [1.15, 0.05], [1.5, -0.3], [2.2, -0.5], [Math.PI, -0.58]]),
    thick: (d) => (0.014 + 0.008 * ss(0.4, 0.9, d.y)) * (1 - 0.8 * Math.exp(-((d.x / 0.03) ** 2)) * ss(0.4, 0.7, d.y) * ss(-0.2, 0.3, d.z)),
    groove: (() => { const a = around([0, 0.62, -0.78]); return (d) => wav(a(d), 40); })(), ga: 0.0022,
  },
  perm: { hl: table([[0, 0.52], [0.6, 0.45], [1.1, 0.05], [1.5, -0.22], [2.2, -0.42], [Math.PI, -0.5]]), thick: () => 0.026, ga: 0 },
};

// ── 가닥(lock): 뿌리에서 머리를 따라 흐르다(두개골 밖으로 밀려남) 중력으로 떨어지고 끝이 바깥으로 뻗친다 ──
// o = { u 뿌리 방향(단위), t 처음 흐르는 방향, L 길이, w 폭, th 두께, lift 뜬 높이, g 중력, flick 끝 뻗침, swirl 휘감김(rad), wave 물결 }
const V3 = THREE.Vector3;
function lockGeo(list, S = 16) {
  const pos = [], col = [], uv = [], idx = [];
  // 단면: 위는 둥글고 아래는 납작한 초승달(가닥 다발). 마지막 점 = 첫 점(UV 이음매)
  const SH = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI * 2; SH.push([Math.cos(a), Math.sin(a) > 0 ? Math.sin(a) : Math.sin(a) * 0.35]); }
  const K = SH.length, down = new V3(0, -1, 0);
  for (const o of list) {
    const lift = o.lift ?? 0.016, p = new V3().copy(o.u).normalize().multiplyScalar(R + lift);
    let v = new V3().copy(o.t).normalize(); v.addScaledVector(p.clone().normalize(), -v.dot(p.clone().normalize())).normalize();
    const ds = o.L / S, base = pos.length / 3, tip = o.tip ?? 0.45, shade = o.shade ?? 1;
    for (let i = 0; i <= S; i++) {
      const s = i / S, n = p.clone().normalize();
      const T = v.clone(), B = new V3().crossVectors(T, n).normalize(), N = new V3().crossVectors(B, T).normalize();
      // 폭: 뿌리에서 살짝 좁다가 몸통은 넓게, 끝(tip 이후)에서 뾰족하게 모인다
      const body = 1 - Math.pow(ss(tip, 1, s), 0.8);
      const w = o.w * (0.75 + 0.25 * ss(0, 0.18, s)) * body + 0.0006, th = (o.th ?? 0.012) * (0.4 + 0.6 * body) * (1 - 0.6 * s) + 0.0005;
      const wv = (o.wave || 0) * Math.sin(s * Math.PI * (o.wn ?? 2.2) + (o.ph || 0)) * ss(0, 0.25, s);
      for (let k = 0; k < K; k++) {
        const [a, b] = SH[k];
        pos.push(p.x + B.x * a * w + N.x * (b * th + wv), p.y + B.y * a * w + N.y * (b * th + wv), p.z + B.z * a * w + N.z * (b * th + wv));
        const c = shade * (0.62 + 0.38 * ss(0, 0.5, s)) * (b > 0 ? 1 : 0.72); col.push(c, c, c);
        uv.push(k / (K - 1) * (o.w / 0.05), s * o.L * 6);
      }
      if (i === S) break;
      v.addScaledVector(down, (o.g ?? 0.8) * ds * 6).addScaledVector(n, (o.flick ?? 0) * ss(0.5, 1, s) * ds * 14);
      if (o.swirl) v.applyAxisAngle(n, (o.swirl * ds) / o.L);
      v.normalize(); const prev = p.clone(); p.addScaledVector(v, ds);
      const rmin = R + lift * (1 - (o.sink ?? 0.25) * s); if (p.length() < rmin || s < (o.hug || 0)) p.setLength(rmin); // hug 동안은 두피를 따라 눕는다, 머리 속으로는 안 들어감
      v.copy(p).sub(prev).normalize();
    }
    for (let i = 0; i < S; i++) for (let k = 0; k < K - 1; k++) { const a = base + i * K + k, b = a + 1, c = a + K, d = b + K; idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// 머리카락 결 텍스처: 세로(가닥 방향 = v)로 가는 밝고 어두운 줄. 색(map)과 요철(bumpMap)에 같이 쓴다
let strandTex = null;
function strands() {
  if (strandTex) return strandTex;
  const W = 256, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, W, H); let sd = 3; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 520; i++) { const px = r() * W, v = 175 + r() * 70 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(px, 0, 0.6 + r() * 1.6, H); }
  strandTex = new THREE.CanvasTexture(c); strandTex.wrapS = strandTex.wrapT = THREE.RepeatWrapping; strandTex.anisotropy = 4; strandTex.colorSpace = THREE.NoColorSpace;
  return strandTex;
}
// 가닥 재질: 결 텍스처 + 가닥 방향으로 늘어난 반사(anisotropy) = 머리카락 윤기 띠
function lockMat(color, o = {}) {
  const t = strands();
  return new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: o.r ?? 0.5, map: t, bumpMap: t, bumpScale: 0.2, anisotropy: 0.5, anisotropyRotation: Math.PI / 2, side: o.side ?? THREE.DoubleSide, envMapIntensity: 0.6 });
}
// 구면 위 점: 높이 y(정규화)·방위 φ(0 = 앞)
const onS = (y, phi) => { const r = Math.sqrt(Math.max(0, 1 - y * y)); return new V3(Math.sin(phi) * r, y, Math.cos(phi) * r); };
// 그 점에서 아래로 흐르는 접선(side 만큼 옆으로 기울임)
function downT(u, side = 0) { const n = u.clone().normalize(), down = new V3(0, -1, 0).addScaledVector(n, n.y).normalize(); const B = new V3().crossVectors(n, down).normalize(); return down.multiplyScalar(Math.cos(side)).addScaledVector(B, Math.sin(side)).normalize(); }
// 점 c 에서 멀어지는 접선
function awayT(u, c) { const n = u.clone().normalize(), a = n.clone().sub(c.clone().normalize()); a.addScaledVector(n, -a.dot(n)); return a.lengthSq() < 1e-6 ? downT(u) : a.normalize(); }
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// 뻗친 레이어드(사진 1): 정수리 소용돌이에서 비늘처럼 겹겹이 흘러내리는 넓은 다발. 위쪽 뿌리 다발일수록 높이 떠서
// 아래 다발을 덮는다(= 볼륨). 끝만 뾰족하게 갈라지고 옆·뒤 끝은 살짝 바깥으로, 앞머리는 이마로 내려와 눈썹 위에서 멈춘다
function shagLocks() {
  const r = rng(11), L = [], c = new V3(0.05, 0.86, -0.5).normalize(), N = 180, ga = Math.PI * (3 - Math.sqrt(5)), hl = STYLES.shag.hl;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.7, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * ga, u = new V3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const phi = Math.atan2(u.x, u.z); if (y < hl(phi) + 0.12) continue;
    const ang = Math.acos(Math.min(1, u.dot(c))), k = ang / Math.PI; // 0 = 소용돌이, 1 = 반대편
    const front = ss(0.2, 0.9, u.z) * ss(0.25, 0.6, y), side = 1 - ss(0.5, 0.9, Math.abs(u.z));
    let t = awayT(u, c); if (front > 0) t.lerp(downT(u, -0.25), front).normalize();
    L.push({
      u, t, L: (0.15 + 0.13 * k + 0.03 * r()) * (1 - 0.25 * front), w: 0.042 + 0.014 * r(), th: 0.02, wave: 0.004 * r(), ph: r() * 6,
      lift: 0.022 + 0.036 * (1 - k) + 0.004 * r(), hug: 0.55 + 0.15 * front, g: 0.25 + 0.6 * k, flick: (0.22 + 0.3 * side) * (1 - front) * (0.7 + 0.6 * r()),
      swirl: (r() - 0.5) * 0.5, tip: 0.32, shade: 0.9 + 0.12 * r(),
    });
  }
  for (let k = 0; k < 9; k++) { // 소용돌이 자리: 짧은 다발로 덮는다(정수리에 구멍이 안 보이게)
    const a = (k / 9) * Math.PI * 2, e1 = new V3(0, 1, 0).cross(c).normalize(), e2 = c.clone().cross(e1), u = c.clone().addScaledVector(e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)), 0.08).normalize();
    L.push({ u, t: awayT(u, c), L: 0.12, w: 0.05, th: 0.018, lift: 0.062, hug: 0.6, g: 0.2, tip: 0.35, swirl: 0.6 });
  }
  for (let k = 0; k < 11; k++) { // 앞머리 끝: 이마 위에 한 겹 더, 끝이 눈썹 위에서 갈라짐
    const phi = -0.8 + (k / 10) * 1.6, u = onS(0.62 - Math.abs(phi) * 0.1, phi);
    L.push({ u, t: downT(u, -0.3 + (r() - 0.5) * 0.25), L: 0.085 + r() * 0.02 - Math.abs(phi) * 0.02, w: 0.05, th: 0.012, lift: 0.03, hug: 0.6, g: 0.3, flick: 0.04, tip: 0.45, shade: 1.05 });
  }
  return lockGeo(L);
}
// 웨이브 울프컷(사진 2): 이마 위에서 솟아 뒤·옆으로 넘긴 물결 + 귀를 덮고 목덜미에서 바깥으로 뻗친 꼬리
function wolfLocks() {
  const r = rng(23), L = [], N = 170, ga = Math.PI * (3 - Math.sqrt(5)), hl = STYLES.wolf.hl, F = new V3(0, 0.3, 1).normalize();
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.6, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * ga, u = new V3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const phi = Math.atan2(u.x, u.z); if (y < hl(phi) + 0.06) continue;
    const top = ss(0.1, 0.7, y) * ss(-0.6, 0.4, u.z), sd = Math.sign(u.x) || 1; // 위·앞: 뒤로 넘김, 옆·뒤: 아래로
    const t = awayT(u, F).lerp(downT(u, sd * 0.35), 1 - top).normalize();
    const fr = ss(0.3, 0.9, u.z) * ss(0.2, 0.6, y); // 이마 위 다발은 높이 떠서 볼륨
    L.push({ u, t, L: 0.2 + 0.12 * (1 - top) + 0.03 * r(), w: 0.046 + 0.014 * r(), th: 0.02, lift: 0.026 + 0.04 * fr + 0.02 * top + 0.004 * r(),
      hug: 0.35 + 0.4 * top, g: 0.4 + 0.6 * (1 - top), flick: 0.4 * (1 - top) * (0.7 + 0.6 * r()), swirl: sd * 0.5 * top + (r() - 0.5) * 0.4,
      wave: 0.008, wn: 2.4, ph: r() * 6, tip: 0.4, shade: 0.9 + 0.12 * r() });
  }
  for (let k = 0; k < 10; k++) { // 목덜미 꼬리(멀릿): 길게 내려와 끝이 바깥으로
    const phi = 2.3 + (k / 9) * (2 * Math.PI - 4.6), u = onS(0.25, phi);
    L.push({ u, t: downT(u, (r() - 0.5) * 0.3), L: 0.26 + r() * 0.05, w: 0.05, th: 0.016, lift: 0.03, g: 1.2, flick: 0.5 + r() * 0.2, wave: 0.006, ph: r() * 6, tip: 0.4 });
  }
  return lockGeo(L);
}
// 곱슬 펌(사진 3): 굵은 스프링 컬(나선 관)이 바깥·아래로 촘촘히, 이마 위로 내려온 컬 앞머리
function helix(p, ax, rc, tube, turns, len, r) {
  const a = ax.clone().normalize(), e1 = new V3(0, 1, 0).cross(a); if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0); e1.normalize(); const e2 = a.clone().cross(e1);
  const pts = [], n = Math.round(turns * 10), ph = r() * 6.28;
  for (let i = 0; i <= n; i++) { const s = i / n, th = ph + s * turns * Math.PI * 2, rad = rc * (1 - 0.25 * s); pts.push(p.clone().addScaledVector(a, s * len).addScaledVector(e1, Math.cos(th) * rad).addScaledVector(e2, Math.sin(th) * rad)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, tube, 5, false);
  const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3), uvs = g.attributes.uv;
  for (let i = 0; i < cnt; i++) { const c = 0.7 + 0.3 * uvs.getX(i); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c; } // 안쪽(뿌리 쪽)은 어둡게
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function permCurls(hl, k = 1) { // k < 1: 더 작고 촘촘한 뽀글
  const parts = [], r = rng(5), N = Math.round(300 / k), ga = Math.PI * (3 - Math.sqrt(5)), down = new V3(0, -1, 0);
  const coil = (u, out, rc, droop) => {
    const n = u.clone().normalize(), p = n.clone().multiplyScalar(R + out), ax = downT(n, (r() - 0.5) * 0.8).multiplyScalar(0.5 + droop).addScaledVector(n, 0.35).add(new V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.3));
    parts.push(helix(p, ax, rc * k, rc * k * 0.72, 2.2 + r() * 0.6, (0.045 + r() * 0.015) * k, r));
  };
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, rr = Math.sqrt(1 - y * y), a = i * ga, u = new V3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    if (y < hl(Math.atan2(u.x, u.z)) + 0.02) continue;
    coil(u, (0.026 + ss(-0.2, 0.9, y) * 0.02) * (0.6 + 0.4 * k) + r() * 0.006, 0.014 + r() * 0.003, 0.25 + 0.4 * (1 - y));
  }
  for (let k = 0; k < 13; k++) { const phi = -0.9 + (k / 12) * 1.8; coil(onS(0.5 + r() * 0.05, phi), 0.028, 0.016, 0.85); } // 앞머리 컬(이마 위로 늘어짐)
  for (let k = 0; k < 24; k++) { const phi = 1.3 + (k / 23) * (2 * Math.PI - 2.6); coil(onS(hl(phi) + 0.03, phi), 0.024, 0.017, 0.9); } // 아래 가장자리
  return mergeGeometries(parts);
}
// 단발 커튼: 귀를 덮고 턱 아래에서 반듯하게 잘린 층, 끝은 안으로 살짝 말림, 얼굴 옆은 가는 가닥
function bobCurtain() {
  const nT = 140, nV = 22, ta = 0.62, y0 = 0.06, pos = [], col = [], idx = [];
  for (let i = 0; i <= nT; i++) {
    const th = ta + (i / nT) * (Math.PI * 2 - 2 * ta), s = Math.sin(th), c = Math.cos(th);
    const front = 1 - ss(0, 0.7, Math.min(th - ta, Math.PI * 2 - ta - th));
    const yb = -0.25 + 0.008 * Math.sin(th * 23.1) + 0.006 * Math.sin(th * 51.7) - 0.03 * front; // 앞쪽이 조금 길다(턱선을 감쌈)
    const gr = 0.004 * Math.sin(th * 40) + 0.0022 * Math.sin(th * 93 + 1.3);
    for (let j = 0; j <= nV; j++) {
      const v = j / nV, y = y0 + (yb - y0) * v;
      const r = R + 0.03 + gr * ss(0, 0.3, v) + 0.012 * ss(0.05, 0.6, v) - 0.026 * ss(0.78, 1, v) - 0.035 * front * ss(0.1, 0.6, v);
      pos.push(s * r, y, c * r);
      const sh = (0.84 + 0.16 * (gr / 0.0062)) * (1 - 0.18 * ss(0.8, 1, v));
      col.push(sh, sh, sh);
    }
  }
  for (let i = 0; i < nT; i++) for (let j = 0; j < nV; j++) { const a = i * (nV + 1) + j, b = a + nV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const L = []; // 얼굴 옆 가는 가닥(사진처럼 앞머리 양끝에서 볼을 따라)
  for (const sd of [-1, 1]) for (const [phi, len] of [[0.72, 0.2], [0.85, 0.24]]) { const u = onS(0.42, sd * phi); L.push({ u, t: downT(u, sd * 0.05), L: len, w: 0.02, th: 0.006, lift: 0.03, g: 1.4, flick: -0.1, tp: 0.5 }); }
  const lk = lockGeo(L, 12); lk.deleteAttribute('uv'); return mergeGeometries([g, lk]);
}
// 하이 포니테일: 정수리 뒤에서 위로 솟았다가 등 뒤로 떨어지는 굵은 다발 + 얼굴 옆 잔머리
function ponyTail() {
  const L = [], r = rng(31);
  for (let k = 0; k < 7; k++) { // 여러 다발을 겹쳐 굵고 결 있게
    const a = (k / 7) * Math.PI * 2, off = new V3(Math.cos(a) * 0.08, Math.sin(a) * 0.06, 0);
    const u = new V3(0, 0.72, -0.69).add(off).normalize();
    L.push({ u, t: new V3(Math.cos(a) * 0.15, 0.5, -0.87).normalize(), L: 0.5 + r() * 0.06, w: 0.062, th: 0.036, lift: 0.04, g: 1.25, flick: 0.04, tp: 0.55, tp2: 0.5, wave: 0.004, ph: r() * 6 });
  }
  for (const sd of [-1, 1]) for (const [phi, len] of [[0.78, 0.22], [0.9, 0.27]]) { const u = onS(0.5, sd * phi); L.push({ u, t: downT(u, sd * 0.25), L: len, w: 0.018, th: 0.005, lift: 0.022, g: 1.3, flick: 0.05, swirl: -sd * 0.4, tp: 0.6 }); }
  return lockGeo(L, 16);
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

// ── 수염 ── 얼굴 아래(정규화 높이 top(φ) 아래)를 덮는 껍데기는 위아래를 뒤집어 같은 shell 로 만든다
export const BEARDS = [{ k: 'none', n: '없음' }, { k: 'mous', n: '인중수염' }, { k: 'goatee', n: '인중+턱수염' }, { k: 'full', n: 'Full Beard' }];
function lowShell(top, thick, ws = 140, hs = 90) {
  const f = new V3();
  const g = shell({ hl: (p) => -top(p), thick: (d, p) => thick(f.set(d.x, -d.y, d.z), p), groove: (d, p) => wav(p, 40) * 0.6, ga: 0.0015 }, ws, hs);
  g.scale(1, -1, 1); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; }
  g.computeVertexNormals(); return g;
}
const FULL_TOP = table([[0, -0.6], [0.35, -0.57], [0.7, -0.49], [1.05, -0.38], [1.35, -0.25], [1.5, -0.15], [1.6, -1.3]]); // 귀 밑(정규화 -0.1)에서 턱까지
const CHIN_TOP = table([[0, -0.5], [0.22, -0.53], [0.42, -0.7], [0.55, -1.3]]);
// 인중 수염: 고양이·생물 얼굴(cat.js addFace)과 같은 팔자 수염, 눈 크기·간격에 맞춰 같은 비율로
const MUS = (() => { const r = 0.038, gap = 0.075, w = (gap + r) * 1.08; return { w, y: 0.02 - r * 1.75 - w * 0.05 - 0.028, depth: r * 0.35 }; })();
const mustache = () => mustacheGeo(MUS.w, MUS.depth, MUS.y, (x, y) => Math.sqrt(Math.max(0, (R + 0.004) ** 2 - x * x - y * y)));
export function beardMeshes(i, color) {
  const out = [], k = (BEARDS[i] || BEARDS[0]).k; if (k === 'none') return out;
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.75, vertexColors: o.vc ?? true });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'full') add(keepGeo('b:full', () => lowShell(FULL_TOP, (d) => 0.008 + 0.026 * ss(-0.55, -0.95, d.y) * ss(-0.2, 0.7, d.z))), mat());
  if (k === 'goatee') add(keepGeo('b:chin', () => lowShell(CHIN_TOP, (d) => 0.012 + 0.03 * ss(-0.55, -0.95, d.y))), mat());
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
  const out = [], S = STYLES[k]; if (!S) return out;
  const mat = (o = {}) => new THREE.MeshStandardMaterial({ color: o.color ?? color, roughness: o.r ?? 0.55, metalness: 0, vertexColors: o.vc ?? true, side: o.side ?? THREE.FrontSide, ...(o.extra || {}) });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); out.push(o); return o; };
  if (k === 'bald') {
    // 민 머리: 머리색이 살짝 비치는 파르스름한 두피 + 점점이(얼굴보다 조금 어둡게)
    const c = new THREE.Color('#f3f5f8').lerp(new THREE.Color(color), 0.1);
    add(keepGeo('h:bald', () => shell(S, 140, 90)), mat({ color: '#' + c.getHexString(), r: 0.9, extra: { map: stubble() } }));
    return out;
  }
  const sh = keepGeo('h:' + k, () => shell(S));
  if (k === 'buzz') { add(sh, mat({ r: 0.95, extra: { map: stubble() } })); return out; }
  if (k === 'shag' || k === 'wolf') { add(sh, mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.8).getHexString(), r: 0.6 })); add(keepGeo('h:' + k + 'L', k === 'shag' ? shagLocks : wolfLocks), lockMat(color)); return out; }
  if (k === 'perm') { add(sh, mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.72).getHexString(), r: 0.9 })); add(keepGeo('h:permC', () => permCurls(S.hl)), lockMat(color, { r: 0.5, side: THREE.FrontSide })); return out; }
  if (k === 'bob') {
    add(sh, mat({ side: THREE.DoubleSide })); add(keepGeo('h:bobC', bobCurtain), mat({ side: THREE.DoubleSide }));
    const bow = add(keepGeo('h:bow', bowGeo), new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.6 })); // 사진의 흰 리본
    bow.position.copy(onS(0.6, -0.95).multiplyScalar(R + 0.04)); bow.lookAt(bow.position.clone().multiplyScalar(2)); bow.rotateZ(0.4);
    return out;
  }
  if (k === 'pony') {
    add(sh, mat({ r: 0.4 })); add(keepGeo('h:ponyT', ponyTail), lockMat(color));
    const tie = add(keepGeo('h:ptie', () => new THREE.TorusGeometry(0.03, 0.011, 8, 18)), mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.6).getHexString(), r: 0.5, vc: false }));
    tie.position.copy(new V3(0, 0.72, -0.69).normalize().multiplyScalar(R + 0.035)); tie.lookAt(0, 0.72, -0.69); tie.rotateX(0.3);
    return out;
  }
  if (k === 'curly') { // 뽀글: 작은 스프링 컬이 빽빽이(곱슬 펌의 0.7배)
    add(sh, mat({ color: '#' + new THREE.Color(color).multiplyScalar(0.7).getHexString(), r: 0.9 }));
    add(keepGeo('h:curls', () => permCurls(S.hl, 0.7)), lockMat(color, { r: 0.55, side: THREE.FrontSide }));
    return out;
  }
  add(sh, mat({ r: k === 'slick' ? 0.28 : 0.55, side: k === 'bangs' ? THREE.DoubleSide : THREE.FrontSide }));
  if (k === 'long') add(keepGeo('h:curtain', curtain), mat({ side: THREE.DoubleSide }));
  if (k === 'braid') {
    const b = keepGeo('h:braidRope', braid);
    add(b.g, mat({ r: 0.6 }));
    const tie = add(keepGeo('h:btie', () => new THREE.TorusGeometry(0.022, 0.008, 8, 18)), new THREE.MeshStandardMaterial({ color: '#d33b3b', roughness: 0.5 }));
    tie.position.copy(b.tie); tie.rotation.x = Math.PI / 2;
    const tie2 = add(keepGeo('h:btie2', () => new THREE.TorusGeometry(0.03, 0.009, 8, 18)), new THREE.MeshStandardMaterial({ color: '#d33b3b', roughness: 0.5 }));
    tie2.position.set(0, -0.115, -0.212); tie2.rotation.x = Math.PI / 2 + 0.5;
  }
  return out;
}
