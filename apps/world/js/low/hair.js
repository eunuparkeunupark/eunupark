// 머리: 얼굴과 같은 평평한 면으로 깎는다. 밑에는 머리통 면을 그대로 살짝 띄운 두피(cap, 머리선이 또렷함), 그 위에 결이 있는 머리 판(sweep).
// sweep 은 시작선 → 끝선으로 머리통을 따라 넘어가는 판 하나: 다발마다 등줄기가 솟고 골이 파이고 끝이 뾰족하며, 네 가장자리가 모두 두피까지 닫혀 있어 떠 보이지 않는다.
import * as THREE from 'three';
import { R, skullFacets, skinTone, wrap } from './face.js';
import { rng, vec } from './kit.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- 두피 ----------
// 머리선: 코에서 잰 각도마다 눈 위 높이. 같은 각도에 점 둘이면 직각 모서리
/** 각 잡은 선(edge-up): 이마 일자, 모서리 직각, 네모 구레나룻 */
const SHARP = [[0, .256], [.84, .274], [.84, .126], [1.14, .126], [1.14, -.085], [1.43, -.085], [1.43, .095], [1.98, .095], [2.02, -.09], [2.4, -.2], [PI, -.2]];
const SOFT = [[0, .275], [.6, .262], [.95, .2], [1.16, .1], [1.2, -.04], [1.42, -.05], [1.5, .09], [1.96, .09], [2.1, -.08], [2.45, -.19], [PI, -.21]];
/** 페이드: 높이마다 비치는 살 */
const FADE = [[-.02, .5], [.05, .33], [.122, .16], [9, 0]];
/** 버즈컷: 끝부분만 살짝 */
const LOW = [[-.15, .3], [-.1, .22], [-.055, .15], [-.01, .09], [.035, .04], [9, 0]];
const clip = (poly, g) => {
  const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], u = g(a), v = g(b); if (u >= 0) out.push(a); if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push({ p: a.p.clone().lerp(b.p, t), f: a.f + (b.f - a.f) * t }); } }
  return out;
};
/** 머리통의 면을 조금 띄워 머리선대로 자른다. below = 선 아래쪽을 남긴다(수염) */
export function cap(L, color, skin, line, { lift = 0.04, fade = [[9, .02]], dim = 0.8, below = false, deep = 1 } = {}) {
  const c0 = new THREE.Color(color), sk = new THREE.Color(skin), c = new THREE.Color(), up = (v) => v.clone().multiplyScalar(1 + lift), E = 1e-5, sg = below ? -1 : 1;
  const cell = (t, tone) => {
    const x = t[0].x + t[1].x + t[2].x, tri = t.map((p) => ({ p, f: Math.abs(p.x) < 1e-4 ? (p.z + t[0].z + t[1].z + t[2].z > 0 ? 0 : PI) : Math.abs(Math.atan2(p.x, p.z)) })); if (!x) return;
    for (let i = 1; i < line.length; i++) {
      const [a, u] = line[i - 1], [b, v] = line[i]; if (b - a < E) continue; const at = (f) => u + ((v - u) * (f - a)) / (b - a);
      let q = clip(clip(tri, (k) => k.f - a), (k) => b - k.f); if (q.length < 3) continue; q = clip(q, (k) => sg * (k.p.y - at(k.f))); if (q.length < 3) continue;
      let from = -9; for (const [to, bare] of fade) {
        const lo = from, w = clip(clip(q, (k) => k.p.y - lo), (k) => to - k.p.y); from = to; if (w.length < 3) continue;
        c.copy(c0).lerp(sk, bare).multiplyScalar(tone * dim); for (let j = 1; j < w.length - 1; j++) L.tri(up(w[0].p), up(w[j].p), up(w[j + 1].p), c);
        const k = c.clone().multiplyScalar(0.72); w.forEach((m, j) => { // 잘린 옆면, 살까지
          const n = w[(j + 1) % w.length], on = (z) => Math.abs(z.p.y - at(z.f)) < E, side = (z, h) => Math.abs(m.f - z) < E && Math.abs(n.f - z) < E && (below ? Math.max(m.p.y, n.p.y) > h : Math.min(m.p.y, n.p.y) < h), no = below ? 9 : -9;
          if ((on(m) && on(n)) || (i > 1 && side(a, line[i - 1][0] - line[i - 2][0] < E ? line[i - 2][1] : no)) || (i < line.length - 1 && side(b, line[i + 1][0] - b < E ? line[i + 1][1] : no))) L.quad(up(m.p), m.p, n.p, up(n.p), k);
        });
      }
    }
  };
  const split = (t, d, tone) => { if (!d) { cell(t, tone); return; } const [a, b, e] = t, m = a.clone().lerp(b, 0.5), n = b.clone().lerp(e, 0.5), o = e.clone().lerp(a, 0.5); for (const k of [[a, m, o], [m, b, n], [o, n, e], [m, n, o]]) split(k, d - 1, tone); };
  skullFacets(L.face).forEach(([a, b, d], i) => { const hi = Math.max(a.y, b.y, d.y), lo = Math.min(a.y, b.y, d.y); if (below ? lo > 0.2 : hi < -0.24) return; split([a, b, d], deep, 0.92 + ((i * 7) % 5) * 0.05); });
}

/** 까만 머리도 면이 보이게 어두울수록 조금 띄운다 */
const lit = (c) => { const k = new THREE.Color(c), l = Math.max(k.r, k.g, k.b), a = Math.max(0, 0.045 - l * 0.45); return k.multiplyScalar(1.12).add(new THREE.Color(a, a * 0.92, a * 0.9)); };

// ---------- 머리 판 ----------
/** 방향: a = 코에서 돈 각(왼쪽 +), e = 위로 */
const dir = (a, e) => vec(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
/** 그 방향으로 머리통의 k 배 되는 자리 */
const spot = (d, k) => wrap(d.clone().normalize().multiplyScalar(R)).multiplyScalar(k);
/** 머리통을 따라 한 방향에서 다른 방향으로. rise 는 가운데를 띄움 */
const over = (a, b, k0, k1, rise = 0, n = 5) => { const u = dir(...a), v = dir(...b), g = Math.acos(clamp(u.dot(v), -1, 1)), s = Math.sin(g) || 1; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, d = u.clone().multiplyScalar(Math.sin((1 - t) * g) / s).addScaledVector(v, Math.sin(t * g) / s); return spot(d, k0 + (k1 - k0) * t + Math.sin(Math.min(1, t * 1.02) * PI) * rise); }); };
/** 꺾은선을 길이대로 m 칸으로(앞에서 part 만큼만) */
function walk(p, m, part = 1) {
  const len = [0]; for (let i = 1; i < p.length; i++) len.push(len[i - 1] + p[i].distanceTo(p[i - 1]));
  const T = len[len.length - 1] * part; let k = 1;
  return Array.from({ length: m + 1 }, (_, i) => { const s = (T * i) / m; while (k < p.length - 1 && len[k] < s) k++; const a = len[k - 1], b = len[k]; return p[k - 1].clone().lerp(p[k], b > a ? clamp((s - a) / (b - a), 0, 1) : 0); });
}
/**
 * 결이 있는 머리 판. way(s) = 옆으로 s(0..1)인 자리의 길(점들). n 다발, m 칸.
 * groove 골 깊이, tip 골이 짧은 만큼(끝이 톱니처럼 뾰족), th 두께, wild 다발마다 들쭉날쭉, out(p) 바깥 방향
 */
function sweep(q, way, { n = 5, m = 5, groove = 0.03, tip = 0.14, th = 0.05, wild = 0.05, tone = 1, out, root = 0.35, cut = 0.35 } = {}) {
  const C = 2 * n, O = [], I = [], r = q.r, t = vec(0, 0, 0), part = Array.from({ length: n }, () => 1 - r() * wild * 2), hue = Array.from({ length: n }, () => 0.92 + r() * 0.17);
  for (let c = 0; c <= C; c++) {
    const ridge = c % 2 === 1, s = c / C, p = walk(way(s), m, ridge ? part[c >> 1] : (part[Math.min(n - 1, c >> 1)] + part[Math.max(0, (c - 1) >> 1)]) / 2 - tip), o = [], i = [];
    p.forEach((v, j) => {
      const k = j / m, u = out ? out(v, k) : vec(v.x, v.y * 0.75 + 0.03, v.z); u.normalize(); t.subVectors(p[Math.min(m, j + 1)], p[Math.max(0, j - 1)]).normalize(); u.addScaledVector(t, -u.dot(t)).normalize();
      const h = ridge ? 0 : groove * (root + (1 - root) * ss(0, 0.5, k)), w = th * (k > 0.55 ? 1 - (1 - cut) * ss(0.55, 1, k) : 1);
      const a = v.clone().addScaledVector(u, -h); o.push(a); i.push(a.clone().addScaledVector(u, -w * (ridge ? 1 : 0.8)));
    });
    O.push(o); I.push(i);
  }
  const c0 = lit(q.c), col = (c, j, k) => c0.clone().multiplyScalar(tone * k * hue[c >> 1] * (0.86 + 0.3 * Math.sin(PI * clamp((j + 0.5) / m, 0, 1) ** 0.8)) * (c % 2 ? 0.93 : 1.05));
  // 어느 쪽이 바깥인지는 길이 옆으로 가는 방향에 따라 다르니 첫 칸에서 정한다
  const mid = Math.floor(m / 2), a = O[0][mid], b = O[2][mid], d = O[0][Math.min(m, mid + 1)], nrm = b.clone().sub(a).cross(d.clone().sub(a)), face = nrm.dot(a.clone().sub(I[0][mid])) > 0;
  const quad = (a, b, d, e, k) => { if (face) q.L.quad(a, b, d, e, k); else q.L.quad(a, e, d, b, k); };
  for (let c = 0; c < C; c++) {
    for (let j = 0; j < m; j++) { quad(O[c][j], O[c + 1][j], O[c + 1][j + 1], O[c][j + 1], col(c, j, 1)); quad(I[c][j], I[c][j + 1], I[c + 1][j + 1], I[c + 1][j], col(c, j, 0.5)); }
    quad(O[c][m], O[c + 1][m], I[c + 1][m], I[c][m], col(c, m, 0.6)); quad(O[c + 1][0], O[c][0], I[c][0], I[c + 1][0], col(c, 0, 0.7));
  }
  for (let j = 0; j < m; j++) { quad(O[0][j + 1], I[0][j + 1], I[0][j], O[0][j], col(0, j, 0.62)); quad(O[C][j], I[C][j], I[C][j + 1], O[C][j + 1], col(C - 1, j, 0.62)); }
}
const mix = (a, b, t) => a + (b - a) * t, mix2 = (A, B, t) => [mix(A[0], B[0], t), mix(A[1], B[1], t)];
/** 점 목록을 s 로 잇는 선 */
const along = (pts) => (s) => { const x = clamp(s, 0, 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)); return pts[i].map((v, k) => mix(v, pts[i + 1][k], x - i)); };
const both = (f) => { f(1); f(-1); };
const val = (v, s) => { const x = typeof v === 'function' ? v(s) : v; return Array.isArray(x) ? x[0] : x; };
/** 머리통 위를 from(s) → to(s) 로 덮는 판 + ext 로 늘어뜨림 */
const drape = (q, from, to, o = {}) => sweep(q, (s) => { const p = over(from(s), to(s), val(o.k0 ?? 1.04, s), val(o.k1 ?? 1.1, s), val(o.rise ?? 0.06, s), 6); return o.ext ? [...p, ...o.ext(p[p.length - 1], s)] : p; }, o);
/** 가마에서 옆·뒤로 내려오는 머리 전체: a0 부터 뒤통수까지, 끝 높이 hem(각) */
const around = (q, a0, hem, o = {}) => both((sd) => drape(q, (s) => o.crown ? o.crown(sd, s) : [PI * sd * mix(0.3, 1, s), mix(1.44, 1.5, s)], (s) => { const a = mix(a0, PI * 1.005, s); return [sd * a, hem(a)]; }, { n: 6, ...o, ext: o.ext && ((p, s) => o.ext(p, s, sd)) }));
/** 묶은 자리로 바짝 빗어 넘긴 머리 */
const comb = (q, knot, o = {}) => {
  const line = (a) => { const f = Math.abs(a); return f < 0.95 ? 0.7 - f * 0.1 : f < 1.3 ? mix(0.6, 0.18, (f - 0.95) / 0.35) : f < 2 ? 0.24 : mix(0.0, -0.44, ss(2, 2.5, f)); };
  drape(q, (s) => { const a = mix(-PI * 0.995, PI * 0.995, s); return [a, line(a)]; }, () => knot, { n: 15, m: 5, k0: 1.035, k1: 1.06, rise: o.rise ?? 0.03, groove: 0.016, tip: 0, wild: 0, th: 0.05, root: 0.8, cut: 1 });
};
/** 뿌리에서 끝까지 한 다발(3~4면), 꼬리·옆머리·잔머리에 */
const tail = (q, p, w, th, o = {}) => { const m = p.length * 2 - 2, c = new THREE.CatmullRomCurve3(p).getPoints(m * 2), N = o.sides ?? 6, c0 = lit(q.c), t = vec(0, 0, 0), b = vec(0, 0, 0), prof = o.prof ?? ((k) => (k < 0.35 ? mix(0.55, 1, k / 0.35) : mix(1, o.end ?? 0.06, ((k - 0.35) / 0.65) ** 1.4)));
  const pts = walk(c, m), rings = pts.map((v, i) => { const k = i / m, g = prof(k); t.subVectors(pts[Math.min(m, i + 1)], pts[Math.max(0, i - 1)]).normalize(); const u = (o.out ?? vec(v.x, v.y * 0.4, v.z)).clone(); u.addScaledVector(t, -u.dot(t)).normalize(); b.crossVectors(t, u); return Array.from({ length: N }, (_, j) => { const a = ((j + (i % 2) * 0.5 * (o.twist ?? 0)) / N) * 2 * PI, e = j % 2 ? 1 : 0.84; return v.clone().addScaledVector(b, Math.sin(a) * w * g * e).addScaledVector(u, Math.cos(a) * th * g * e); }); });
  const hue = Array.from({ length: N }, () => 0.88 + q.r() * 0.24);
  for (let i = 0; i < m; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N, c = c0.clone().multiplyScalar(hue[j] * (0.88 + 0.26 * Math.sin(PI * (i + 0.5) / m))); q.L.quad(rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k], c); }
  const capc = c0.clone().multiplyScalar(0.7); for (let j = 1; j < N - 1; j++) { q.L.tri(rings[0][0], rings[0][j], rings[0][j + 1], capc); q.L.tri(rings[m][0], rings[m][j + 1], rings[m][j], capc); } };
/** 땋은 줄: 매듭이 번갈아 좌우로 */
const plait = (q, p, w, h, o = {}) => { const n = o.n ?? 8, c = walk(new THREE.CatmullRomCurve3(p).getPoints(40), n * 2); for (let i = 0; i < n * 2; i++) { const m = c[i].clone().add(c[i + 1]).multiplyScalar(0.5), t = c[i + 1].clone().sub(c[i]), l = t.length(); t.normalize(); const u = (o.out ?? m).clone(); u.addScaledVector(t, -u.dot(t)).normalize(); const b = t.clone().cross(u), s = i % 2 ? 1 : -1, k = 1 - (o.taper ?? 0.3) * (i / (n * 2)); m.addScaledVector(b, s * w * 0.36 * k); const M = new THREE.Matrix4().makeBasis(b, t, u), Q = new THREE.Quaternion().setFromRotationMatrix(M).multiply(new THREE.Quaternion().setFromAxisAngle(vec(0, 0, 1), s * 0.62)); q.L.ico(1, 0, q.c, { at: [m.x, m.y, m.z], q: Q, s: [w * 0.62 * k, l * 1.3, h * k], tint: 0.16 }); } };
const band = (q, at, r, c = '#c9483b', o = {}) => q.L.ico(r, 0, c, { at: [at.x, at.y, at.z], tint: 0.05, ...o });
/** 앞머리: 이마 위에서 눈썹 쪽으로. half 폭, e 끝 높이(각), lean 쏠림 */
const fringe = (q, n, half, e, o = {}) => drape(q, (s) => [mix(-half, half, s) * (o.fan ?? 1.25) + (o.part ?? 0), o.from ?? 1.36], (s) => { const a = mix(-half, half, s); return [a + (o.lean ?? 0), val(e, s * 2 - 1)]; }, { n, m: 5, k0: 1.07, k1: 1.085, rise: 0.1, th: 0.075, tip: 0.1, groove: 0.03, ...o });

/** 이마 가운데에서 갈라져 양옆으로 넘어가는 앞머리 */
const curtain = (q, o = {}) => both((sd) => drape(q, (s) => [sd * (s < 0.7 ? 0.05 : 2.4), s < 0.7 ? mix(0.84, 1.52, s / 0.7) : 1.5], (s) => [sd * mix(0.8, 1.42, s), mix(o.e0 ?? 0.3, o.e1 ?? -0.12, s)], { n: 4, m: 6, k0: 1.05, k1: 1.14, rise: (s) => mix(0.17, 0.12, s), th: 0.06, groove: 0.035, tip: 0.16, ...o }));

/** 똑바로 늘어뜨린 뒷머리 */
const hang = (len, o = {}) => (p, s, sd) => { const n = o.n ?? 3; return Array.from({ length: n }, (_, i) => { const k = (i + 1) / n, f = 1 + (o.flare ?? 0.02) * k; return vec(p.x * f + (o.wave ? Math.sin(k * o.waves + s * 9) * o.wave * sd : 0), p.y - len * k, p.z * f + (o.wave ? Math.cos(k * o.waves + s * 7) * o.wave * 0.7 : 0)); }); };
/** 곱슬: 울퉁불퉁한 덩이를 겉면에 고르게 깔고, 머리선에는 작은 덩이로 줄을 맞춘다 */
function curls(q, { n = 60, size = 0.1, thick = 0.1, hem = (f) => (f < 1.45 ? 0.04 : -0.25), front = 0.28, tall = 1, drop = 0 } = {}) {
  const put = (v, r) => q.L.blob(r, 1, 0.13, q.c, { at: [v.x, v.y, v.z], rot: [q.r() * 6, q.r() * 6, q.r() * 6], s: [1, 0.94, 1], tint: 0.13 });
  for (let i = 0; i < n; i++) { // 피보나치로 고르게
    const y = 1 - (i + 0.5) / n * 1.62, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)), d = vec(Math.sin(a) * r, y, Math.cos(a) * r), f = Math.abs(Math.atan2(d.x, d.z)), s = spot(d, 1);
    if (s.y < (f < 1.0 ? front + 0.05 : f < 1.3 ? mix(front + 0.05, 0.08, (f - 1) / 0.3) : hem(f))) continue;
    const up = ss(-0.1, 0.35, s.y), v = s.addScaledVector(vec(s.x, Math.max(0, s.y) * 1.1, s.z).normalize(), thick * mix(0.45, 1, up)); v.y *= tall; put(v, size * mix(0.82, 1.12, up) * (0.92 + q.r() * 0.16));
  }
  for (let i = 0; i < 9; i++) { const a = mix(-0.95, 0.95, i / 8), s = spot(dir(a, 0.5), 1); s.y = front + 0.035 + (i % 2) * 0.02; s.x *= 1.04; s.z += 0.03; put(s, size * 0.72); } // 이마 줄
  both((sd) => { for (let i = 0; i < 3; i++) { const s = spot(dir(sd * (1.28 + (i % 2) * 0.1), 0.5), 1); s.y = 0.2 - i * 0.085; s.x = sd * 0.325; put(s, size * (0.72 - i * 0.07)); } }); // 구레나룻
  if (drop) for (let i = 0; i < 26; i++) { const a = mix(1.5, 2 * PI - 1.5, ((i * 7) % 26) / 25), k = Math.floor(i / 9) / 2; const s = spot(dir(a, -0.35), 1.13); put(vec(s.x, -0.2 - k * drop, s.z), size * 1.12); }
}
/** 소프트 머리선 두피 */
const scalp = (q, o = {}) => cap(q.L, q.c, q.skin, o.line ?? SOFT, { lift: 0.035, dim: 0.8, ...o });
const shaved = (q, lift = 0.03) => cap(q.L, q.c, q.skin, SHARP, { lift, fade: FADE, dim: 1 });
const ball = (q, x, y, z, r) => { q.L.blob(r, 1, 0.05, q.c, { at: [x, y, z], s: [1, 0.9, 1], tint: 0.1 }); // 감아 올린 똥머리: 둘레를 도는 가닥
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI; q.L.ico(1, 0, q.c, { at: [x + Math.cos(a) * r * 0.72, y - r * 0.28 + Math.sin(i * 1.3) * 0.01, z + Math.sin(a) * r * 0.72], rot: [0, -a, 0.35], s: [r * 0.42, r * 0.34, r * 0.5], tint: 0.16 }); } };

// 생머리·똥머리·포니테일의 앞머리(fr): 0 홍합(이마 가운데 꼭짓점에서 두 덩이), 1 굵은 세 가닥, 2 깐머리
const FR = [
  (q) => both((sd) => drape(q, (s) => [sd * (s < 0.7 ? 0.03 : 1.7), s < 0.7 ? mix(0.76, 1.5, s / 0.7) : 1.5], (s) => [sd * mix(0.62, 1.3, s), mix(0.34, 0.1, s)], { n: 3, m: 6, k0: 1.05, k1: 1.13, rise: 0.17, th: 0.07, groove: 0.018, tip: 0.05, wild: 0.02 })),
  (q) => fringe(q, 3, 0.6, (x) => 0.37 - Math.abs(x) * 0.06, { groove: 0.045, tip: 0.24, th: 0.06, wild: 0.01 }),
  (q) => drape(q, (s) => [mix(-0.98, 0.98, s), 0.68], (s) => [mix(PI + 0.9, PI - 0.9, s), 1.0], { n: 7, m: 6, k0: 1.05, k1: 1.07, rise: 0.1, groove: 0.028, tip: 0.02, wild: 0.03, cut: 1, root: 0 }),
];
const side = (q, len, o = {}) => both((sd) => tail(q, [...over([sd * 0.9, 1.0], [sd * 1.12, 0.06], 1.06, 1.12, 0.06, 2), vec(sd * 0.345, -0.16, 0.12), vec(sd * 0.34, -0.18 - len, 0.13)], o.w ?? 0.06, 0.035, { end: o.end ?? 0.1 }));

const DRAW = {
  bald: () => {},
  buzz: (q) => cap(q.L, q.c, q.skin, SHARP, { lift: 0.038, fade: LOW, dim: 1 }), // 구레나룻 끝과 목덜미만 살짝 페이드
  hightop: (q) => { // 옆은 페이드, 위는 평평하게 자른 기둥
    shaved(q, 0.033); const N = 16, rows = [[.2, 1.07, 1.03], [.34, 1.16, 1.14], [.47, 1.17, 1.15], [.555, 1.1, 1.08]], c = new THREE.Color(), p = (v) => Math.sign(v) * Math.abs(v) ** 0.62;
    const ring = rows.map(([y, kx, kz], j) => Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * PI, b = 1 + (q.r() - 0.5) * 0.05; return vec(p(Math.sin(a)) * 0.262 * kx * b, y + (j === 3 ? (q.r() - 0.5) * 0.02 : 0) + (j === 0 && Math.cos(a) > 0.5 ? 0.06 : 0), p(Math.cos(a)) * (Math.cos(a) > 0 ? 0.272 : 0.33) * kz * b); }));
    const tone = () => c.set(q.c).multiplyScalar(0.9 + q.r() * 0.26);
    for (let j = 1; j < 4; j++) for (let i = 0; i < N; i++) { const k = (i + 1) % N; tone(); q.L.tri(ring[j - 1][i], ring[j - 1][k], ring[j][i], c); tone(); q.L.tri(ring[j - 1][k], ring[j][k], ring[j][i], c); }
    for (let i = 0; i < N; i++) { tone(); c.multiplyScalar(1.1); q.L.tri(ring[3][i], ring[3][(i + 1) % N], vec(0, 0.58, -0.03), c); }
  },
  spiky: (q) => { // 뿌리가 이어진 가시 줄을 앞→정수리→뒤·옆으로 겹겹이
    scalp(q); const row = (a0, a1, e, len, n, lift, lean, o = {}) => sweep(q, (s) => { const a = mix(a0, a1, s), d = dir(a, val(e, s)), b = spot(d, 1.0), t = vec(d.x * 0.8, d.y * 0.6 + lift, d.z * 0.8 + lean).normalize(), l = val(len, s); return [b, b.clone().addScaledVector(t, l * 0.5), b.clone().addScaledVector(t, l).add(vec(0, l * 0.12 * (lift > 0 ? 1 : -1), lean * 0.06))]; }, { n, m: 3, tip: 0.55, groove: 0.05, th: 0.11, cut: 0.05, wild: 0.1, root: 0.7, out: (p) => vec(p.x, Math.max(0, 0.3 - lift * 0.4) + p.y * 0.3, p.z + 0.1), ...o });
    row(-0.98, 0.98, 0.64, (s) => 0.27 + 0.09 * Math.sin(PI * s), 5, 0.75, 0.25); row(-1.35, 1.35, 0.95, 0.36, 5, 0.9, 0.05); row(-1.9, 1.9, 1.22, 0.38, 5, 1, -0.1); // 앞에서 정수리까지
    both((s) => { row(s * 1.0, s * 1.95, 0.52, 0.3, 3, 0.35, -0.12); row(s * 1.2, s * 2.3, 0.28, 0.24, 3, 0.0, -0.22); });
    row(1.75, 2 * PI - 1.75, 0.85, 0.36, 6, 0.6, -0.25); row(1.6, 2 * PI - 1.6, 1.15, 0.38, 5, 0.9, -0.2); row(1.9, 2 * PI - 1.9, 0.62, 0.34, 6, 0.35, -0.3); row(1.9, 2 * PI - 1.9, 0.42, 0.32, 6, 0.1, -0.3); row(2.0, 2 * PI - 2.0, 0.02, 0.26, 6, -0.45, -0.12); drape(q, (s) => [mix(2.0, 2 * PI - 2.0, s), -0.05], (s) => [mix(2.1, 2 * PI - 2.1, s), -0.5], { n: 6, m: 3, k0: 1.04, k1: 1.07, rise: 0.02, tip: 0.2 });
  },
  bob: (q) => { scalp(q); around(q, 1.02, () => -0.34, { k1: 1.17, rise: 0.11, n: 7, m: 6, tip: 0.05, groove: 0.022, th: 0.07, cut: 0.9, ext: (p) => [vec(p.x * 1.03, p.y - 0.1, p.z * 1.03), vec(p.x * 0.96, p.y - 0.2, p.z * 0.97)] }); fringe(q, 8, 1.06, (x) => 0.37 - Math.abs(x) * 0.05, { tip: 0.05, groove: 0.02, wild: 0.02, cut: 0.8 }); },
  curly: (q) => { cap(q.L, q.c, q.skin, SHARP, { lift: 0.05, dim: 0.7 }); curls(q, { n: 104, size: 0.084, thick: 0.088, tall: 1.03 }); },
  part: (q) => { scalp(q); around(q, 1.5, (a) => mix(-0.08, -0.48, ss(1.5, 2.4, a)), { k1: 1.07, rise: 0.08, n: 5 }); curtain(q, { e0: 0.27, e1: -0.1 }); },
  slick: (q) => { // 올빽: 이마에서 한 번에 뒤로, 옆도 뒤로
    scalp(q, { dim: 0.8 }); both((s) => drape(q, (t) => [s * mix(1.02, 1.32, t), mix(0.5, 0.08, t)], (t) => [s * mix(2.75, 2.45, t), mix(0.12, -0.36, t)], { n: 4, m: 5, k0: 1.035, k1: 1.06, rise: 0.035, groove: 0.02, tip: 0.05 }));
    drape(q, (s) => [mix(-1.0, 1.0, s), 0.64], (s) => [mix(PI + 0.72, PI - 0.72, s), -0.02], { n: 7, m: 7, k0: 1.05, k1: 1.07, rise: 0.14, groove: 0.032, tip: 0.07, wild: 0.03, root: 0 }); drape(q, (s) => [mix(PI - 0.8, PI + 0.8, s), 0.1], (s) => [mix(PI - 0.7, PI + 0.7, s), -0.5], { n: 4, m: 3, k0: 1.05, k1: 1.06, rise: 0.02, tip: 0.15 });
  },
  dandy: (q) => { // 댄디컷: 눈썹까지 내린 앞머리가 한쪽으로 살짝, 옆뒤는 단정
    scalp(q); around(q, 1.12, (a) => mix(0.02, -0.46, ss(1.5, 2.5, a)), { k1: 1.07, rise: 0.11, n: 6, tip: 0.12 }); fringe(q, 7, 1.02, (x) => 0.36 + 0.06 * Math.cos(x * 1.6) - 0.02, { lean: -0.1, part: 0.16, rise: 0.13, m: 5 });
  },
  wolf: (q) => { // 울프컷: 위는 층층이, 목덜미는 길게 뻗침
    scalp(q); around(q, 1.9, () => -0.42, { k1: 1.1, rise: 0.05, n: 4, tip: 0.2, ext: (p) => [vec(p.x * 1.04, p.y - 0.12, p.z * 1.02), vec(p.x * 1.2, p.y - 0.24, p.z * 1.14)] }); around(q, 1.05, (a) => mix(-0.18, 0.0, ss(1.1, 2, a)), { k1: 1.17, rise: 0.15, n: 5, tip: 0.2, groove: 0.045, th: 0.06 });
    fringe(q, 7, 1.04, (x) => 0.35 - Math.abs(x) * 0.08, { tip: 0.22, groove: 0.04, wild: 0.08, rise: 0.13, m: 5 }); side(q, 0.1);
  },
  mush: (q) => { scalp(q); const e = (f) => mix(0.36, 0.1, ss(0.85, 1.6, f)); drape(q, (s) => [mix(-PI, PI, s), 1.48], (s) => { const a = mix(-PI, PI, s); return [a, e(Math.abs(a))]; }, { n: 18, m: 6, k0: 1.16, k1: 1.24, rise: 0.1, groove: 0.018, tip: 0.02, wild: 0.01, th: 0.08, cut: 1.2 }); }, // 버섯
  dread: (q) => { // 드레드: 매듭진 굵은 줄, 머리선은 각지게
    cap(q.L, q.c, q.skin, SHARP, { lift: 0.045, dim: 0.75 }); const rope = (p, r, bead) => { const c = walk(new THREE.CatmullRomCurve3(p).getPoints(30), 8); tail(q, c.filter((_, i) => i % 2 === 0), r, r, { sides: 5, twist: 1, prof: (k) => (Math.round(k * 8) % 2 ? 1.12 : 0.88) * (k > 0.96 ? 0.7 : 1) }); const e = c[8]; if (bead && q.r() < 0.35) q.L.cyl(r * 1.2, r * 1.2, 0.035, 6, '#e0b04a', { at: [e.x, e.y + 0.05, e.z], tint: 0.04 }); };
    for (let i = 0; i < 10; i++) both((s) => { const a = 1.08 + i * 0.215, p = over([s * a * 0.7, 1.3], [s * a, a < 1.9 ? 0.02 : -0.12], 1.06, 1.15, 0.09, 3), z = p[3]; rope([...p, vec(z.x * 1.06, z.y - 0.15, z.z * 1.04), vec(z.x * 1.02, z.y - 0.32 - (i % 3) * 0.05, z.z * 1.0)], 0.05, true); });
    for (let i = 0; i < 6; i++) { const a = -0.78 + i * 0.312; rope(over([a * 1.05, 0.8], [a * 2.2, 1.25], 1.06, 1.13, 0.06, 4), 0.056); }
  },
  corn: (q) => { // 콘로우
    cap(q.L, q.c, q.skin, SHARP, { lift: 0.022, fade: [[9, .32]], dim: 1 }); const row = (lane, f0, f1, n) => { const p = Array.from({ length: 13 }, (_, i) => { const f = mix(f0, f1, i / 12); return spot(vec(Math.sin(lane), Math.cos(lane) * Math.sin(f), Math.cos(lane) * Math.cos(f)), 1.055); }), z = p[12]; plait(q, [...p, vec(z.x * 1.06, z.y - 0.1, z.z * 1.04), vec(z.x * 1.06, z.y - 0.26, z.z * 1.0)], 0.066, 0.034, { n, taper: 0.25 }); };
    for (let r = -3; r <= 3; r++) row(r * 0.215, 0.76, PI + 0.5, 15); both((s) => { row(s * 0.87, 0.62, PI + 0.5, 13); row(s * 1.1, 0.75, PI + 0.3, 10); });
  },
  long: (q) => { scalp(q); around(q, 1.18, () => -0.4, { k1: 1.11, rise: 0.09, n: 7, m: 8, tip: 0.06, th: 0.07, groove: 0.024, ext: hang(0.5, { flare: 0.02 }) }); curtain(q, { e0: 0.2, e1: -0.3, n: 3, ext: (p, s) => [vec(p.x * 1.03, p.y - 0.16, p.z), vec(p.x * 1.0, p.y - mix(0.4, 0.52, s), p.z * 0.95)], m: 8 }); },
  wave: (q) => { scalp(q); around(q, 1.18, () => -0.3, { k1: 1.18, rise: 0.13, n: 6, m: 10, tip: 0.08, th: 0.09, groove: 0.045, ext: hang(0.55, { n: 8, flare: 0.08, wave: 0.045, waves: 11 }) }); curtain(q, { e0: 0.22, e1: -0.2, n: 3, rise: 0.2, k1: 1.19, m: 10, th: 0.08, ext: (p, s) => Array.from({ length: 6 }, (_, i) => vec(p.x * 1.02 + Math.sin(i * 1.9 + s * 3) * 0.035 * Math.sign(p.x), p.y - 0.085 * (i + 1), p.z + Math.cos(i * 1.9) * 0.03)) }); },
  hipony: (q) => { pony(q, 1); fringe(q, 6, 0.86, (x) => 0.36 - Math.abs(x) * 0.05, { tip: 0.16 }); side(q, 0.14); },
  hime: (q) => { scalp(q); around(q, 1.42, () => -0.4, { k1: 1.11, rise: 0.09, n: 6, m: 8, tip: 0, wild: 0, th: 0.07, groove: 0.02, cut: 1, ext: hang(0.55) }); fringe(q, 8, 0.96, 0.345, { tip: 0, wild: 0, groove: 0.018, cut: 1 }); both((sd) => drape(q, (s) => [sd * mix(0.62, 1.2, s), 1.1], (s) => [sd * mix(0.94, 1.36, s), 0.0], { n: 2, m: 7, k0: 1.06, k1: 1.14, rise: 0.08, tip: 0, wild: 0, groove: 0.018, th: 0.06, cut: 1, ext: (p) => [vec(p.x * 1.02, p.y - 0.16, p.z), vec(p.x * 1.0, p.y - 0.3, p.z)] })); },
  braids: (q) => { // 양갈래: 가운데 가르마에서 귀 뒤로 빗고 두 줄로 땋음
    scalp(q, { dim: 0.8 }); both((sd) => { drape(q, (s) => { const f = s * PI; return [sd * (f < PI / 2 ? 0.02 : PI - 0.02), f < PI / 2 ? mix(0.72, 1.5, f / (PI / 2)) : mix(1.5, -0.3, (f - PI / 2) / (PI / 2))]; }, () => [sd * 1.95, -0.2], { n: 7, m: 5, k0: 1.045, k1: 1.07, rise: 0.05, groove: 0.018, tip: 0, wild: 0, cut: 1 }); const x = sd * 0.34; band(q, vec(x, -0.11, -0.12), 0.07); plait(q, [vec(x, -0.13, -0.12), vec(x * 1.12, -0.26, -0.06), vec(x * 1.14, -0.42, 0.0), vec(x * 1.1, -0.6, 0.02)], 0.1, 0.062, { n: 5, out: vec(sd, 0, 0.3) }); band(q, vec(x * 1.1, -0.63, 0.02), 0.045); tail(q, [vec(x * 1.1, -0.63, 0.02), vec(x * 1.1, -0.7, 0.03), vec(x * 1.08, -0.79, 0.03)], 0.045, 0.045); });
    fringe(q, 6, 0.86, (x) => 0.36 - Math.abs(x) * 0.05, { tip: 0.16 });
  },
  undercut: (q) => { // 투블럭: 옆·뒤는 각지게 밀고, 윗머리는 이마 머리선에서 바로 일어나 한쪽 뒤로 넘어간다(두피에서 떨어진 데 없음)
    shaved(q, 0.028);
    drape(q, along([[-0.9, 0.64], [-1.5, 0.62], [-2.1, 0.66], [-2.75, 0.62]]), along([[1.5, 0.5], [1.85, 0.44], [2.25, 0.4], [2.75, 0.32]]), { n: 6, m: 7, k0: 1.03, k1: 1.055, rise: (s) => mix(0.17, 0.09, s), groove: 0.035, tip: 0.1, wild: 0.04, th: 0.1, root: 0.15 });
    drape(q, along([[-0.96, 0.6], [-0.5, 0.665], [0, 0.68], [0.5, 0.665], [0.86, 0.6]]), along([[2.75, 1.2], [2.3, 1.0], [1.95, 0.8], [1.65, 0.62], [1.42, 0.46]]), { n: 7, m: 8, k0: 1.045, k1: 1.07, rise: along([[0.2], [0.25], [0.24], [0.17], [0.09]]), groove: 0.05, tip: 0.1, wild: 0.05, th: 0.11, root: 0.25 });
    drape(q, (s) => [mix(2.35, 2 * PI - 2.35, s), 0.8], (s) => [mix(2.4, 2 * PI - 2.4, s), 0.3], { n: 4, m: 3, k0: 1.07, k1: 1.045, rise: 0.04, tip: 0.2, th: 0.07 });
  },
  shag: (q) => { scalp(q); around(q, 1.1, (a) => mix(-0.25, -0.5, ss(1.3, 2.2, a)), { k1: 1.13, rise: 0.07, n: 5, tip: 0.24, groove: 0.045, wild: 0.09, ext: (p) => [vec(p.x * 1.1, p.y - 0.1, p.z * 1.08)] }); around(q, 1.0, (a) => 0.18, { k1: 1.2, rise: 0.14, n: 5, tip: 0.28, groove: 0.05, wild: 0.1, th: 0.06 }); fringe(q, 8, 1.06, (x) => 0.36 - Math.abs(x) * 0.06, { tip: 0.24, wild: 0.1, groove: 0.04, rise: 0.14, m: 5 }); },
  midbang: (q) => { scalp(q); around(q, 1.05, () => -0.36, { k1: 1.12, rise: 0.09, n: 7, m: 7, tip: 0.1, th: 0.07, ext: hang(0.26, { flare: 0.06 }) }); fringe(q, 7, 1.02, (x) => 0.36 - Math.abs(x) * 0.07, { tip: 0.12 }); },
  longside: (q) => { // 긴 옆가르마
    scalp(q); around(q, 1.2, () => -0.4, { k1: 1.11, rise: 0.09, n: 7, m: 8, tip: 0.06, th: 0.07, groove: 0.024, ext: hang(0.5) });
    const F = (a0, a1, e0, e1, n, rise) => drape(q, (s) => [mix(-0.42, a0, ss(0.5, 1, s)), mix(0.78, 1.5, s)], (s) => [mix(a1[0], a1[1], s), mix(e0, e1, s)], { n, m: 8, k0: 1.05, k1: 1.14, rise, th: 0.07, groove: 0.03, tip: 0.1, ext: (p, s) => [vec(p.x * 1.03, p.y - 0.15, p.z), vec(p.x, p.y - mix(0.3, 0.5, s), p.z * 0.95)] }); F(2.6, [0.86, 1.4], 0.06, -0.3, 4, 0.18); F(-2.4, [-1.0, -1.42], 0.02, -0.3, 2, 0.08);
  },
  fullbang: (q) => { scalp(q); around(q, 1.08, () => -0.4, { k1: 1.12, rise: 0.09, n: 7, m: 8, tip: 0.05, th: 0.07, groove: 0.022, ext: hang(0.48) }); fringe(q, 8, 1.04, 0.345, { tip: 0.02, wild: 0.01, groove: 0.02, cut: 0.9 }); },
  curlmid: (q) => { cap(q.L, q.c, q.skin, SOFT, { lift: 0.05, dim: 0.7 }); curls(q, { n: 62, size: 0.115, thick: 0.12, hem: () => -0.24, front: 0.27 }); },
  curllong: (q) => { cap(q.L, q.c, q.skin, SOFT, { lift: 0.05, dim: 0.7 }); curls(q, { n: 62, size: 0.115, thick: 0.11, hem: () => -0.24, front: 0.27, drop: 0.34 }); },
  bangpony: (q) => { pony(q, 0); fringe(q, 7, 0.9, 0.345, { tip: 0.04, groove: 0.02, wild: 0.02, cut: 0.8 }); side(q, 0.12); },
  twinwave: (q) => { twin(q, (sd) => { const x = sd * 0.36; tail(q, [vec(x, 0.16, -0.1), vec(x * 1.42, 0.08, -0.1), vec(x * 1.62, -0.12, -0.06), vec(x * 1.36, -0.28, -0.04), vec(x * 1.66, -0.44, -0.02), vec(x * 1.38, -0.62, 0.0)], 0.125, 0.11, { sides: 6, out: vec(sd, 0.2, 0.2) }); band(q, vec(x * 1.02, 0.17, -0.1), 0.075); }); fringe(q, 6, 0.86, (x) => 0.36 - Math.abs(x) * 0.05, { tip: 0.14 }); side(q, 0.14); },
  twinbun: (q) => { twin(q, (sd) => { ball(q, sd * 0.27, 0.42, -0.06, 0.15); band(q, vec(sd * 0.235, 0.33, -0.06), 0.1, '#c9483b', { s: [1, 0.5, 1] }); }, [0.95, 1.52]); fringe(q, 6, 0.86, (x) => 0.36 - Math.abs(x) * 0.05, { tip: 0.14 }); side(q, 0.12); },
  topbun: (q) => { bun(q); side(q, 0.14, { w: 0.035 }); },
  sidebraid: (q) => { // 한쪽 어깨로 내린 땋은머리
    scalp(q); around(q, 1.45, (a) => mix(-0.05, -0.5, ss(1.45, 2.2, a)), { k1: 1.07, rise: 0.06, n: 6, tip: 0.05, groove: 0.02 }); const x = 0.33; band(q, vec(0.27, -0.24, -0.2), 0.08); plait(q, [vec(0.25, -0.22, -0.22), vec(x * 1.12, -0.32, -0.06), vec(x * 1.06, -0.46, 0.12), vec(x * 0.8, -0.64, 0.2)], 0.115, 0.07, { n: 6, out: vec(0.6, 0, 1) }); band(q, vec(x * 0.79, -0.65, 0.19), 0.05); tail(q, [vec(x * 0.79, -0.65, 0.19), vec(x * 0.77, -0.72, 0.2), vec(x * 0.75, -0.82, 0.2)], 0.05, 0.05); drape(q, (s) => [mix(-0.5, 1.5, s), mix(0.76, 1.2, s)], (s) => [mix(0.72, 1.3, s), mix(0.34, 0.06, s)], { n: 3, m: 5, k0: 1.05, k1: 1.12, rise: 0.14, th: 0.06, tip: 0.12 }); side(q, 0.1, { w: 0.04 });
  },
  // 앞머리·길이를 고르는 셋(EP World)
  straight: (q) => { scalp(q); around(q, q.fr === 2 ? 1.3 : 1.1, () => (q.ln ? -0.4 : -0.34), { k1: 1.11, rise: 0.09, n: 7, m: q.ln ? 8 : 6, tip: 0.05, th: 0.07, groove: 0.024, cut: 0.7, ext: hang(q.ln ? 0.5 : 0.16) }); FR[q.fr](q); },
  bunopt: (q) => { if (q.ln) { scalp(q); around(q, 1.2, () => -0.4, { k1: 1.1, rise: 0.07, n: 7, m: 8, tip: 0.05, th: 0.07, groove: 0.024, ext: hang(0.48) }); ball(q, 0, 0.53, -0.12, 0.17); band(q, vec(0, 0.42, -0.11), 0.12, '#c9483b', { s: [1, 0.45, 1] }); } else bun(q); FR[q.fr](q); },
  ponyopt: (q) => { pony(q, 0, q.ln ? 1 : 0.5); FR[q.fr](q); },
};
DRAW.bun = (q) => { bun(q); fringe(q, 3, 0.5, (x) => 0.42 - Math.abs(x) * 0.1, { tip: 0.24, wild: 0.08 }); side(q, 0.1, { w: 0.04 }); };
DRAW.pony = (q) => { pony(q, 0); both((s) => drape(q, (t) => [s * mix(0.06, 1.0, t), mix(0.82, 1.1, t)], (t) => [s * mix(0.86, 1.22, t), mix(0.3, 0.02, t)], { n: 2, m: 5, k0: 1.05, k1: 1.11, rise: 0.12, tip: 0.2 })); };
function bun(q) { scalp(q, { dim: 0.8 }); comb(q, [PI, 1.42]); ball(q, 0, 0.56, -0.1, 0.18); band(q, vec(0, 0.43, -0.09), 0.13, '#c9483b', { s: [1, 0.45, 1] }); }
/** 포니테일: hi 1 높게, len 길이 */
function pony(q, hi, len = 1) {
  scalp(q, { dim: 0.8 }); comb(q, hi ? [PI, 0.95] : [PI, 0.35]); const K = spot(dir(PI, hi ? 0.95 : 0.35), 1.02), y = K.y, z = K.z;
  for (const [x, w, k] of [[0, .125, 1], [-.075, .09, .86], [.075, .09, .9]]) tail(q, hi ? [vec(x * 0.2, y, z), vec(x * 0.8, y + 0.13, z - 0.14), vec(x * 1.3, y, z - 0.28), vec(x * 1.3, y - 0.3 * len * k, z - 0.3), vec(x * 0.9, y - 0.68 * len * k, z - 0.2)] : [vec(x * 0.2, y, z), vec(x, y + 0.02, z - 0.14), vec(x * 1.3, y - 0.18, z - 0.2), vec(x * 1.1, y - 0.42 * len * k, z - 0.16), vec(x * 0.6, y - 0.76 * len * k, z - 0.08)], w, 0.085, { out: vec(0, 0.3, -1) });
  band(q, vec(0, y + (hi ? 0.035 : 0.005), z - 0.035), 0.085, '#c9483b', { s: [1.15, 1, 0.8] });
}
/** 양갈래: 가르마에서 양쪽 묶음으로 */
function twin(q, knot, to = [1.75, 0.35]) { scalp(q, { dim: 0.8 }); both((sd) => { drape(q, (s) => { const f = s * PI; return [sd * (f < PI / 2 ? 0.02 : PI - 0.02), f < PI / 2 ? mix(0.72, 1.5, f / (PI / 2)) : mix(1.5, -0.44, (f - PI / 2) / (PI / 2))]; }, () => [sd * to[0], to[1]], { n: 7, m: 5, k0: 1.045, k1: 1.07, rise: 0.04, groove: 0.018, tip: 0, wild: 0, cut: 1 }); drape(q, (s) => [sd * mix(1.2, 2.6, s), mix(0.1, -0.42, s)], () => [sd * to[0], to[1]], { n: 4, m: 3, k0: 1.04, k1: 1.07, rise: 0.02, groove: 0.016, tip: 0, wild: 0, cut: 1 }); knot(sd); }); }

/** 모든 머리: 열쇠 → 이름. ear = 귀를 덮는 머리 */
export const HAIR = {
  bald: '빡빡이', buzz: '버즈컷', hightop: '하이탑 페이드', spiky: '뾰족머리', bob: '단발', bun: '똥머리', pony: '포니테일', curly: '뽀글머리', part: '가르마', slick: '올빽', dandy: '댄디컷', wolf: '울프컷', mush: '버섯머리', dread: '드레드', corn: '콘로우',
  long: '긴 생머리', wave: '긴 웨이브', hipony: '하이 포니', hime: '히메컷', braids: '양갈래 땋은머리', undercut: '투블럭', shag: '샤기컷', midbang: '중단발', longside: '긴 옆가르마', fullbang: '일자 앞머리', curlmid: '중간 곱슬', curllong: '긴 곱슬', bangpony: '앞머리 포니', twinwave: '양갈래 웨이브', twinbun: '양쪽 똥머리', topbun: '올림 똥머리', sidebraid: '옆 땋은머리',
};
const EARLESS = new Set(['bob', 'long', 'wave', 'hime', 'wolf', 'shag', 'midbang', 'longside', 'fullbang', 'curly', 'curlmid', 'curllong', 'dread', 'straight']);
export const coversEars = (k, o = {}) => EARLESS.has(k) || (k === 'bunopt' && !!o.ln);
/** L 에 머리를 그린다. o = {fr 앞머리, ln 길이}(고르는 셋만) */
export function drawHair(L, kind, color, skin, o = {}) { (DRAW[kind] ?? DRAW.buzz)({ L, c: color, skin, r: rng(kind.length * 97 + kind.charCodeAt(0)), fr: o.fr ?? 0, ln: o.ln ?? 0 }); }

// ---------- 수염 ----------
export const BEARDS = [{ k: 'none', n: '없음' }, { k: 'mustache', n: '인중수염' }, { k: 'goatee', n: '인중+턱수염' }, { k: 'full', n: 'Full Beard' }];
export function drawBeard(L, kind, color, skin) {
  if (!kind) return; const q = { L, c: color, r: rng(3) };
  both((s) => tail(q, [vec(s * 0.004, -0.183, 0.362), vec(s * 0.06, -0.19, 0.358), vec(s * 0.118, -0.211, 0.328), vec(s * 0.15, -0.192, 0.3)], 0.02, 0.022, { sides: 4, out: vec(0, 0, 1), prof: (k) => (k < 0.25 ? 0.9 : mix(1.05, 0.08, (k - 0.25) / 0.75)) }));
  if (kind === 2) { for (const s of [1, -1]) tail(q, [vec(s * 0.04, -0.29, 0.325), vec(s * 0.045, -0.37, 0.325), vec(s * 0.03, -0.47, 0.3)], 0.05, 0.03, { sides: 5, out: vec(0, 0, 1) }); }
  if (kind === 3) {
    cap(L, color, skin, [[0, -.325], [.3, -.318], [.34, -.235], [.52, -.2], [.9, -.17], [1.2, -.1], [1.3, .02], [1.52, .06], [1.56, -9]], { lift: 0.05, dim: 0.95, below: true });
    sweep(q, (s) => { const a = mix(-1.15, 1.15, s), x = Math.sin(a) * 0.31, z = 0.06 + Math.cos(a) * 0.3, h = Math.cos(a * 1.1); return [vec(x * 0.9, -0.33, z), vec(x * 0.97, -0.4 - h * 0.02, z + 0.02 * h), vec(x * 0.62, -0.46 - h * 0.1, z * 0.92)]; }, { n: 7, m: 3, groove: 0.025, tip: 0.16, th: 0.05, out: (p) => vec(p.x, -0.1, p.z) });
  }
}
