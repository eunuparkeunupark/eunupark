// 얼굴: 큰 면으로 깎은 잘생긴 네모 턱 머리(로우폴리 게임 캐릭터). 얼굴 반쪽의 꼭짓점 목록을 정면에서 본 들로네 삼각형으로 이어 좌우로 뒤집는다.
// 면마다 평평하고 한 가지 색. 피부색·눈동자색·머리색(눈썹·수염)을 받아 색만 바꾼다. 얼굴 중심(눈 높이)이 0, +z 가 앞.
import * as THREE from 'three';
import { Lump, rng, vec } from './kit.js';
import { MID as MIDDLE, cleanFace, packFace } from './facelook.js';

export const HEAD = { eyeY: 1.172, top: 0.4, half: 0.31, front: 0.315, back: 0.4 };
export const SKINS = ['#f3dcc8', '#fbeade', '#e6bd99', '#cd9468', '#a46d46', '#764a30', '#4d3022'];
export const IRISES = ['#3d6f96', '#5d3c22', '#2a2422', '#4e7c4b', '#74858f', '#a2742f', '#6e5a9c'];
const BASE = new THREE.Color(SKINS[0]), SHADE = new THREE.Color('#c79f86'), BLUSH = new THREE.Color('#e79f8a');
/** 기본 피부로 정한 그늘·붉은 기·입술을 다른 피부색으로 옮긴다 */
const toSkin = (c, skin) => { const s = new THREE.Color(skin); return new THREE.Color(c.r / BASE.r * s.r, c.g / BASE.g * s.g, c.b / BASE.b * s.b); };
export const skinTone = (skin, c) => toSkin(new THREE.Color(c), skin);

// ---------- 커스텀을 더한 얼굴 ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SX = .157, SY = .014, SC = .8; // 눈 가운데와 크기
/** 얼굴 아래쪽 면: 볼에서 턱까지 둥글게 이어지는 한 덩어리(기본 턱 모양일 때) */
const puff = (x, y) => .346 * Math.max(0, 1 - Math.abs(x / .32) ** 3) ** .5 * Math.max(0, 1 - Math.abs((y + .11) / .352) ** 5) ** .5;
/** 정면 윤곽(z 0)의 아래쪽: 높이마다 반너비. 턱 모양은 같은 높이의 다른 너비 */
const JAW_Y = [-.07, -.19, -.3, -.388], JAW = [[.311, .288, .222, .12], [.308, .272, .188, .082], [.311, .3, .264, .178], [.312, .306, .258, .158], [.31, .282, .178, .046]], LONG = [1, 1.05, 1, .97, 1.08];
/** 눈 모양: 가로·세로 배, 기울기, 윗눈꺼풀이 열린 정도 */
const EYES = [[1, 1, 0, 1], [.88, 1.3, 0, 1.15], [1.08, .8, .24, .9], [1, .98, -.24, 1], [1.04, .98, -.06, .42], [1.24, .76, .06, 1]];
/** 눈썹 모양: 안쪽·둘째·셋째·바깥 점을 올리는 만큼 + 길이 */
const BROWS = [[0, 0, 0, 0, 1], [-.01, .006, .014, -.016, 1], [.012, .009, -.002, -.026, 1], [-.016, -.006, .01, .024, 1], [0, 0, 0, 0, .72]];
const MODELS = new Map();
/** 얼굴 값(facelook.js) → 그릴 때 쓰는 자리들. 비었으면 기본 얼굴 */
export function model(face) {
  const key = packFace(face), had = MODELS.get(key); if (had) { if (key) { MODELS.delete(key); MODELS.set(key, had); } return had; }
  const f = cleanFace(face), v = (k) => (f[k] - MIDDLE) / MIDDLE;
  // 턱
  const J = JAW[f.jc], cl = (1 + .2 * v('jl')) * LONG[f.jc], jw = v('jw'), ck = v('ck');
  const wide = (y) => { let k = J[3] / JAW[0][3]; if (y >= JAW_Y[0]) k = 1; else for (let i = 1; i < 4; i++) if (y >= JAW_Y[i]) { const t = (y - JAW_Y[i - 1]) / (JAW_Y[i] - JAW_Y[i - 1]), a = J[i - 1] / JAW[0][i - 1], b = J[i] / JAW[0][i]; k = a + (b - a) * t; break; } return k * (1 + .2 * jw * ss(-.06, -.3, y)); };
  const down = (y) => (y < -.15 ? -.15 + (y + .15) * cl : y), back = (y) => (y < -.15 ? -.15 + (y + .15) / cl : y);
  const surf = (x, y) => { const q = back(y); return puff(x / wide(q), q); };
  const rim = [[0, .4], [.17, .378], [.284, .25], [.312, .05], ...JAW_Y.map((y, i) => [Math.min(.322, JAW[0][i] * wide(y) + (i === 1 ? .01 * ck : 0)), down(y)]), [0, down(-.418)]];
  // 눈
  const [ex, eyy, et, lid] = EYES[f.ec], big = SC * (1 + .25 * v('es')), sx = Math.min(1.06, big * (1 + .2 * v('ew')) * ex), sy = clamp(big * (1 + .32 * v('eo')) * eyy, .36, 1.3), tilt = .2 * v('et') + et;
  const cx = clamp(SX + .026 * v('eg'), .034 + .117 * sx, Math.max(.034 + .117 * sx, .304 - .131 * sx)), cy = SY + .034 * v('ey'), zz = (z) => .318 + (z - .318) * .85 - .3 * (cx - SX);
  const eye = ([x, y, z]) => [cx + (x - SX) * sx, cy + (y > 0 && y < .055 ? y * lid : y) * sy + tilt * (x - SX) * sx, zz(z)];
  const ir = Math.min(1.1, Math.sqrt(sx * sy) * .5 + big * .5), iris = ([x, y, z]) => [cx + (x - SX) * ir, cy + y * ir, zz(z)], lean = Math.abs(tilt) * .1 * sx, hi = .092 * sy + lean + cy, lo = -.086 * sy - lean + cy;
  // 코: 미간은 그대로 두고 코끝 쪽만 움직인다
  const nl = 1 - .17 * v('ny') + .06 * v('ns'), nx = (1 + .34 * v('ns')) * (1 + .45 * v('nw')), nz = (1 + .3 * v('ns')) * (1 + .5 * v('nh')), nose = ([x, y, z]) => [x * nx, y < .088 ? .088 + (y - .088) * nl : y, z > .34 ? .33 + (z - .33) * nz : z], under = .088 - .251 * nl;
  // 입: 코 밑에 부딪히지 않게
  const mh = 1 + .7 * v('mh'), [tu, tl, peak, dip] = [[1, 1, 1, 1], [1.1, 1.15, 1.35, .72], [1.5, 1.6, 1, 1], [.45, .42, 1, 1], [.85, .9, 1, 1]][f.mc], ly = Math.min(-.231 + .03 * v('my'), under - .014 - .0227 * tu * peak * mh), mw = 1 + .32 * v('mw'), mt = .02 * v('mt') + (f.mc === 4 ? .016 : 0);
  const bend = (x) => (.0175 + mt) * (x / .113) ** 1.75, thick = (k, x) => (x > .1 ? 1 : k * mh);
  /** 입술 점: 입선에서 h 만큼(두께 k 배) */
  const lip = (up, k, ...q) => q.map(([x, h, a = 1]) => { const X = x * mw, Y = ly + bend(x) + h * a * thick(k, x); return [X, Y, surf(X, Y) + up * Math.max(.3, 1 - x * 5)]; });
  const lips = { up: lip(.017, tu, [0, 0], [.058, 0], [.113, 0], [f.mc === 1 ? .034 : .046, .0228, peak], [0, .0205, dip]), low: lip(.02, tl, [0, -.0275], [.052, -.0265], [.113, 0], [.058, .002], [0, .002]), line: lip(.025, 1 / mh, [0, -.003], [.058, -.0025], [.12, 0], [.058, .004], [0, .003]) };
  // 눈썹
  let brow = null; if (f.bc < BROWS.length) {
    const b = BROWS[f.bc], n = (.024 / 2) * (1 + .75 * v('bh')), len = b[4] * (1 + .13 * v('bw')), y0 = .03 * v('by') + Math.max(0, hi - .098) * .8 + (b[3] === .024 ? .004 : 0), q = [[.055, .09, .382, 1.25], [.115, .0995, .388, 1.4], [.169, .1075, .389, 1.55], [.27, .085, .304, 1.25]];
    brow = q.map(([x, y, z, k], i) => { const X = .055 - .007 * v('bw') + (x - .055) * len, Y = y + .01 + y0 + b[i] + .026 * v('bt') * ((X - .162) / .108), Z = (X < .169 ? z : .389 - (X - .169) * .842) - Math.max(0, Y - .13) * .5; return [[X, Y - n * k, Z], [X - (i === 3 ? .009 : 0), Y + n * k, Z + (i === 3 ? .008 : -.005)]]; });
  }
  // 머리통의 점: 가운데 줄, 그다음 왼쪽 반을 위에서 턱까지
  const low = (x, y) => [x * wide(y), down(y), puff(x, y)], cheek = (x, y, k) => { const p = low(x, y); return [p[0], p[1], p[2] + ck * (ck < 0 ? .045 : .026) * k]; };
  const mid = [[0, .35, .18], [0, .25, .285], [0, .115, .33], [0, .045, .32], [0, -.12, .33], [0, -.168, .338], low(0, -.232), low(0, -.32), low(0, -.39)];
  const pts = [
    [.1, .33, .19], [.205, .285, .17], [.125, .195, .305], [.235, .185, .235], [.288, .16, .11], // 이마·관자놀이
    [.055, .085, .345], [.16, Math.max(.118, hi + .012), .345], [.252, Math.max(.1, hi - .004), .275], [.293, .06, .15], // 눈두덩
    ...[[.16, .05, .268], [.15, .0, .258], [.21, .002, .25], [.12, -.052, .27], [.2, -.05, .252]].map(([x, y, z]) => [cx + (x - SX) * sx, cy + y * sy + tilt * (x - SX) * sx, z]), // 눈구멍 안(눈알보다 깊게)
    [.034, .02, .322], [Math.min(.066, cx - .1 * sx), -.01, .28], [.268, .0, .226], [.16, Math.min(-.088, lo - .012), .304], // 콧대 옆·눈구멍
    [.062, -.135, .334], [.044, -.168, .336], // 코 옆
    [.118, Math.min(-.1, lo - .022), .322], [.228, Math.min(-.088, lo - .008), .288], [.296, -.06, .172], // 광대
    cheek(.125, -.19, .3), cheek(.215, -.185, 1), cheek(.285, -.165, .8), // 볼
    low(.09, -.3), low(.175, -.28), low(.245, -.225), low(.07, -.372), low(.15, -.34), // 턱
  ];
  const m = { key, hair: key && [f.jc, f.jw, f.jl, f.ck].join() !== '0,5,5,5' ? [f.jc, f.jw, f.jl, f.ck].join() : '', rim, mid, pts, eye, iris, cx, cy, lidY: cy + .05 * lid * sy, nose, shape: f.nc, lips, brow, mouth: [0, ly - .012, surf(0, ly - .012) + .012], mouthW: mw, blush: .45 * (1 + v('bl')), hollow: Math.max(0, -ck), cheekY: Math.min(-.12, lo - .03), facets: null };
  if (key && MODELS.size > 60) for (const k of MODELS.keys()) if (k) { MODELS.delete(k); break; }
  MODELS.set(key, m); return m;
}
/** 면 가운데로 정하는 색: 팬 곳은 어둡게(+), 볼은 붉게(-) */
const tone = (m, x, y, z) => {
  const near = (a, b, r) => Math.max(0, 1 - Math.hypot(x - a, y - b) / r); if (z < 0.08) return 0;
  return -m.blush * near(0.2, m.cheekY, 0.11) + 0.42 * near(m.cx, m.cy - .004, 0.1) + 0.2 * near(0.04, -0.19, 0.05) + 0.4 * m.hollow * near(0.2, -0.2, 0.09);
};
/** 보이어-왓슨(점 몇십 개, 한 번만) */
function delaunay(pts) {
  const n = pts.length, all = [...pts, [-50, -50], [50, -50], [0, 80]];
  let tris = [[n, n + 1, n + 2]];
  const inCircle = ([a, b, c], p) => {
    const ax = all[a][0] - p[0], ay = all[a][1] - p[1], bx = all[b][0] - p[0], by = all[b][1] - p[1], cx = all[c][0] - p[0], cy = all[c][1] - p[1];
    return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0;
  };
  for (let i = 0; i < n; i++) {
    const bad = tris.filter((t) => inCircle(t, all[i])), edge = new Map();
    for (const t of bad) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (!edge.delete(b + ',' + a)) edge.set(a + ',' + b, [a, b]); }
    tris = tris.filter((t) => !bad.includes(t)); for (const [a, b] of edge.values()) tris.push([a, b, i]);
  }
  return tris.filter((t) => t.every((v) => v < n));
}
const V = (p, s = 1) => vec(p[0] * s, p[1], p[2]);

/** 머리통의 면 [a, b, c, 색 섞기, 밝기] */
function skull(M) {
  if (M.facets) return M.facets;
  const r = rng(8), RIM = M.rim, rim = RIM.map(([x, y]) => [x, y, 0]), pts = [...rim, ...M.mid, ...M.pts], out = [];
  // 머리 둘레로 펼쳐서 옆면도 고른 세모가 되게. 곧은 줄은 머리카락만큼 부풀려 윤곽에 남긴다
  const flat = pts.map(([x0, y, z], i) => { const x = Math.atan2(x0, z + 0.15) * 0.35; return i > 0 && i < rim.length - 1 ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.42) ** 2), y] : [x, y]; });
  const face = (a, b, d) => {
    const k = tone(M, (a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3), m = 0.975 + r() * 0.05;
    for (const s of [1, -1]) { const t = [V(a, s), V(s > 0 ? b : d, s), V(s > 0 ? d : b, s)]; if (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).length() > 1e-6) out.push([...t, k, m]); }
  };
  for (const [a, b, d] of delaunay(flat)) face(pts[a], pts[b], pts[d]);
  // 뒤통수: 넓은 띠 셋, 목덜미는 안으로 말림
  const rows = [0, 0.5, 1, Math.PI / 2], mid = 0.04;
  const at = (i, t) => { const [px, py] = RIM[i], k = t > 1.5 ? 0 : Math.pow(Math.cos(t), 0.6), y = py - mid; return [px * k, mid + y * (y < 0 ? k * (1 - 0.24 * Math.sin(t)) : k), -HEAD.back * Math.sin(t)]; };
  for (let j = 1; j < rows.length; j++) for (let i = 1; i < RIM.length; i++) {
    const a = at(i - 1, rows[j - 1]), b = at(i, rows[j - 1]), d = at(i - 1, rows[j]), e = at(i, rows[j]);
    if (j === rows.length - 1) face(a, b, d); else if ((i + j) % 2) { face(a, b, d); face(b, e, d); } else { face(a, b, e); face(a, e, d); }
  }
  return (M.facets = out);
}
/** 머리 면들(머리카락·수염이 이 면을 살짝 띄워 쓴다) */
export const skullFacets = (M) => skull(M ?? model(null));

/** 맨머리 + 코 */
export function drawHead(L, skin, M = model(null)) {
  const s = new THREE.Color(skin), sh = toSkin(SHADE, skin), bl = toSkin(BLUSH, skin), c = new THREE.Color();
  for (const [a, b, d, k, m] of skull(M)) { c.copy(s).lerp(k < 0 ? bl : sh, Math.min(1, Math.abs(k))).multiplyScalar(m); L.tri(a, b, d, c); }
  // 코: 눈썹에서 코끝까지 떨어지는 좁고 평평한 콧대, 양옆 한 면씩. 기본은 일자, 모양은 콧등 가운데와 코끝이 다르다
  const n = M.shape, quad = (a, b, d, e, k, sd) => { c.copy(s); if (k < 0) c.lerp(sh, -k); else c.multiplyScalar(1 + k); const q = [a, b, d, e].map((p) => V(M.nose(p), sd)); if (sd > 0) L.quad(q[0], q[1], q[2], q[3], c); else L.quad(q[0], q[3], q[2], q[1], c); };
  const hump = [0, -.026, .034, -.006][n], w = n === 3 ? 1.8 : 1, out = n === 3 ? -.012 : 0, lift = [0, .026, -.014, 0][n], top = [[0, .088, .365], [.019, .088, .364]], mid = [[0, -.01, .411 + hump], [.023, -.01, .409 + hump]], tip = [[0, -.108, .456 + out], [.027 * w, -.108, .454 + out]], end = [[0, -.138 + lift, .448 + out], [.023 * w, -.138 + lift, .446 + out]], base = [[0, -.163, .334], [.05 * (w > 1 ? 1.16 : 1), -.16, .33]], side = [.057 * (w > 1 ? 1.14 : 1), -.12, .33], half = [.0455, -.03, .326], root = [.034, .06, .322];
  for (const sd of [1, -1]) {
    quad(tip[0], tip[1], mid[1], mid[0], 0.05, sd); quad(mid[0], mid[1], top[1], top[0], 0.05, sd); // 콧대
    quad(top[0], top[1], [.03, .118, .334], [0, .118, .334], 0.02, sd); // 미간
    quad(tip[1], side, half, mid[1], -0.42, sd); quad(mid[1], half, root, top[1], -0.42, sd); // 옆
    quad(end[0], end[1], tip[1], tip[0], 0, sd); // 코끝
    quad(end[1], base[1], side, tip[1], -0.5, sd); // 콧방울
    quad(base[0], base[1], end[1], end[0], -0.85, sd); // 밑
  }
  for (const sd of [1, -1]) drawHood(L, sd, skin, M);
  // 입: 윗입술은 그늘, 아랫입술은 밝게, 그 사이 어두운 선
  const lip = (pts, col, sd) => plate(L, pts, toSkin(new THREE.Color(col), skin), sd);
  for (const sd of [1, -1]) { lip(M.lips.up, '#c98373', sd); lip(M.lips.low, '#dd9a86', sd); lip(M.lips.line, '#4a2624', sd); }
}
/** 평평한 조각(정면에서 반시계 꼭짓점). s = -1 은 좌우 뒤집기 */
function plate(L, pts, color, s) { const c = color.isColor ? color : new THREE.Color(color), q = pts.map((p) => V(p, s)); for (let i = 1; i < q.length - 1; i++) { if (s > 0) L.tri(q[0], q[i], q[i + 1], c); else L.tri(q[0], q[i + 1], q[i], c); } }
/** 옆면까지 있는 조각(두께 deep) */
export function slab(L, pts, deep, color, s) {
  plate(L, pts, color, s); const c = new THREE.Color(color).multiplyScalar(0.8);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], a = V(p, s), b = V(q, s), d = V([p[0], p[1], p[2] - deep], s), e = V([q[0], q[1], q[2] - deep], s); if (s > 0) L.quad(a, d, e, b, c); else L.quad(a, b, e, d, c); });
}
/** 눈썹 한쪽(두껍고 거의 일자). 가운데(BROW)를 축으로 돌릴 수 있게 그 자리를 0 으로 */
export const BROW = [.162, .116, .35];
export function drawBrow(L, s, hair, M = model(null)) { if (!M.brow) return; const at = (k) => M.brow.map((p) => p[k]).map(([x, y, z]) => [x - BROW[0], y - BROW[1], z - BROW[2]]); strip(L, at(1), at(0), 0.06, browColor(hair), s); }
/** 눈썹은 머리색보다 진하게 */
const browColor = (hair) => '#' + new THREE.Color(hair).multiplyScalar(0.5).lerp(new THREE.Color('#1b1a1d'), 0.45).getHexString();
export function drawEars(L, skin) {
  const c = toSkin(new THREE.Color('#eeddcd'), skin);
  for (const s of [1, -1]) L.ico(1, 0, c, { at: [s * (HEAD.half + 0.014), -0.025, -0.04], rot: [0.12, s * 0.35, 0], s: [0.034, 0.096, 0.064], tint: 0.03 });
}
// 눈알은 눈구멍 안에 들어가 있고 윗눈꺼풀이 윗부분을 덮는다(튀어나와 부릅뜬 눈처럼 보이지 않게). 흰자는 양옆과 눈동자 밑에도 보인다
const IN = 0.022, EYE = [[.06, -.014, .308], [.112, -.064, .32], [.204, -.062, .303], [.262, .0, .262], [.212, .05, .304], [.116, .046, .325]].map(([x, y, z]) => [x, y, z - IN]);
/** 휘어진 띠(눈꺼풀·속눈썹): 안쪽에서 바깥쪽으로 짝지은 위·아래 점. 오목한 모양이라 한 조각으로 그리면 눈을 덮어 버린다 */
function strip(L, top, low, deep, color, s) { for (let i = 1; i < top.length; i++) slab(L, [low[i - 1], low[i], top[i], top[i - 1]], deep, color, s); }
/** 눈두덩에서 내려와 눈알을 덮는 윗눈꺼풀과 받치는 아랫눈꺼풀(살) */
function drawHood(L, s, skin, M) {
  const up = '#' + toSkin(new THREE.Color('#e6cbb7'), skin).getHexString(), low = '#' + toSkin(new THREE.Color('#ecd3c1'), skin).getHexString(), go = (a, b, ...r) => strip(L, a.map(M.eye), b.map(M.eye), ...r);
  go([[.04, .066, .336], [.114, .086, .34], [.212, .08, .318], [.282, .06, .262]], [[.046, -.004, .324], [.112, .022, .337], [.208, .026, .318], [.272, .002, .256]], 0.05, up, s);
  go([[.05, -.012, .31], [.112, -.056, .315], [.206, -.054, .297], [.272, -.002, .248]], [[.046, -.034, .31], [.11, -.086, .32], [.212, -.084, .3], [.278, -.024, .24]], 0.03, low, s);
}
/** 눈 하나: 흰자 + 눈동자 + 눈꺼풀 끝의 속눈썹 줄 */
export function drawEye(L, s, iris, M = model(null)) {
  const X = SX, Y = -.003, oct = (r, z, n = 8) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return M.iris([X + Math.cos(a) * r, Y + Math.sin(a) * r, z - IN - Math.cos(a) * r * 0.22]); });
  plate(L, EYE.map(M.eye), '#ffffff', s); plate(L, oct(.047, .3235), '#' + new THREE.Color(iris).multiplyScalar(0.45).getHexString(), s); plate(L, oct(.04, .325), iris, s); plate(L, oct(.02, .3275, 6), '#0c0d11', s);
  const gx = X - s * .016, g = .331 - IN, go = (a, b, ...r) => strip(L, a.map(M.eye), b.map(M.eye), ...r); plate(L, [[gx, .002, g], [gx + .014, .002, g], [gx + .014, .016, g], [gx, .016, g]].map(M.iris), '#ffffff', s);
  go([[.042, .002, .328], [.112, .035, .3415], [.21, .041, .3225], [.288, .019, .256]], [[.048, -.01, .328], [.112, .0185, .342], [.209, .023, .323], [.27, -.002, .262]], 0.02, '#1b1a1d', s);
}
/** 내려오는 눈꺼풀: 높이 lidY(얼굴마다 다름)에 두고 scale.y 0..1 로 감는다 */
export const LID_Y = model(null).lidY;
export function drawLid(L, s, skin, M = model(null)) { plate(L, EYE.map(M.eye).map(([x, y, z]) => [x, (y - M.cy) * 1.06 + M.cy - M.lidY, z + .0085]), toSkin(new THREE.Color('#e4cdbb'), skin), s); }

/** 머리카락은 반지름 R 공 위에서 생각하고, 이 함수가 실제 머리에 감싼다 */
export const R = 0.43;
export const wrap = (v) => {
  const k = v.length() / R; if (k < 1e-4) return v;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.7;
  const t = Math.pow(Math.abs(x / HEAD.half) ** n + Math.abs(y / HEAD.top) ** n + Math.abs(z / (z > 0 ? HEAD.front : HEAD.back)) ** n, -1 / n);
  return v.set(x * t * k, y * t * k, z * t * k);
};
