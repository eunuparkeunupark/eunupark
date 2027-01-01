// 얼굴: 큰 면으로 깎은 잘생긴 네모 턱 머리(로우폴리 게임 캐릭터). 얼굴 반쪽의 꼭짓점 목록을 정면에서 본 들로네 삼각형으로 이어 좌우로 뒤집는다.
// 면마다 평평하고 한 가지 색. 피부색·눈동자색·머리색(눈썹·수염)을 받아 색만 바꾼다. 얼굴 중심(눈 높이)이 0, +z 가 앞.
import * as THREE from 'three';
import { Lump, rng, vec } from './kit.js';

export const HEAD = { eyeY: 1.172, top: 0.4, half: 0.31, front: 0.315, back: 0.4 };
export const SKINS = ['#f3dcc8', '#fbeade', '#e6bd99', '#cd9468', '#a46d46', '#764a30', '#4d3022'];
export const IRISES = ['#3d6f96', '#5d3c22', '#2a2422', '#4e7c4b', '#74858f', '#a2742f', '#6e5a9c'];
const BASE = new THREE.Color(SKINS[0]), SHADE = new THREE.Color('#c79f86'), BLUSH = new THREE.Color('#e79f8a');
/** 기본 피부로 정한 그늘·붉은 기·입술을 다른 피부색으로 옮긴다 */
const toSkin = (c, skin) => { const s = new THREE.Color(skin); return new THREE.Color(c.r / BASE.r * s.r, c.g / BASE.g * s.g, c.b / BASE.b * s.b); };
export const skinTone = (skin, c) => toSkin(new THREE.Color(c), skin);

// 가운데 줄, 그다음 왼쪽 반을 위에서 턱까지
const MID = [[0, .35, .18], [0, .25, .285], [0, .115, .33], [0, .045, .32], [0, -.12, .33], [0, -.168, .338], [0, -.222, .338], [0, -.262, .345], [0, -.302, .348], [0, -.334, .315], [0, -.402, .35]];
const FACE = [
  [.1, .33, .19], [.205, .285, .17], [.125, .195, .305], [.235, .185, .235], [.288, .16, .11], // 이마·관자놀이
  [.055, .085, .345], [.16, .118, .345], [.252, .1, .275], [.293, .06, .15], // 눈두덩
  [.034, .02, .322], [.066, -.01, .285], [.258, .0, .228], [.16, -.062, .298], // 콧대 옆·눈구멍
  [.062, -.135, .334], [.044, -.168, .336], // 코 옆
  [.118, -.1, .322], [.232, -.082, .3], [.298, -.06, .17], // 광대
  [.14, -.2, .292], [.226, -.21, .205], [.292, -.19, .07], // 팬 볼
  [.05, -.232, .34], [.108, -.264, .3], [.062, -.308, .335], // 입술
  [.118, -.335, .305], [.104, -.404, .335], [.2, -.368, .24], [.262, -.302, .13], // 네모 턱
];
/** 정면 윤곽(z 0): 평평한 정수리, 곧은 옆, 턱 모서리 */
const RIM = [[0, .4], [.17, .378], [.284, .25], [.312, .05], [.312, -.12], [.306, -.27], [.2, -.392], [0, -.42]];
/** 면 가운데로 정하는 색: 팬 곳은 어둡게(+), 볼은 붉게(-) */
const tone = (x, y, z) => {
  const near = (a, b, r) => Math.max(0, 1 - Math.hypot(x - a, y - b) / r); if (z < 0.08) return 0;
  return -0.55 * near(0.2, -0.1, 0.09) + 0.42 * near(0.16, 0.01, 0.1) + 0.5 * near(0.2, -0.22, 0.09) + 0.3 * near(0.04, -0.19, 0.05) + 0.3 * near(0.05, -0.34, 0.06);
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

let facets = null; // [a, b, c, 색 섞기, 밝기] — 모두가 같이 쓰는 모양
function skull() {
  if (facets) return facets;
  const r = rng(8), rim = RIM.map(([x, y]) => [x, y, 0]), pts = [...rim, ...MID, ...FACE], out = [];
  // 머리 둘레로 펼쳐서 옆면도 고른 세모가 되게. 곧은 줄은 머리카락만큼 부풀려 윤곽에 남긴다
  const flat = pts.map(([x0, y, z], i) => { const x = Math.atan2(x0, z + 0.15) * 0.35; return i > 0 && i < rim.length - 1 ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.42) ** 2), y] : [x, y]; });
  const face = (a, b, d) => {
    const k = tone((a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3), m = 0.975 + r() * 0.05;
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
  return (facets = out);
}
/** 머리 면들(머리카락·수염이 이 면을 살짝 띄워 쓴다) */
export const skullFacets = () => skull();

/** 맨머리 + 코 */
export function drawHead(L, skin) {
  const s = new THREE.Color(skin), sh = toSkin(SHADE, skin), bl = toSkin(BLUSH, skin), c = new THREE.Color();
  for (const [a, b, d, k, m] of skull()) { c.copy(s).lerp(k < 0 ? bl : sh, Math.min(1, Math.abs(k))).multiplyScalar(m); L.tri(a, b, d, c); }
  // 코: 눈썹에서 코끝까지 일자로 떨어지는 좁고 평평한 콧대, 양옆 한 면씩
  const quad = (a, b, d, e, k, sd) => { c.copy(s); if (k < 0) c.lerp(sh, -k); else c.multiplyScalar(1 + k); const q = [a, b, d, e].map((p) => V(p, sd)); if (sd > 0) L.quad(q[0], q[1], q[2], q[3], c); else L.quad(q[0], q[3], q[2], q[1], c); };
  for (const sd of [1, -1]) {
    quad([0, -.108, .456], [.027, -.108, .454], [.019, .088, .364], [0, .088, .365], 0.05, sd); // 콧대
    quad([0, .088, .365], [.019, .088, .364], [.03, .118, .334], [0, .118, .334], 0.02, sd); // 미간
    quad([.027, -.108, .454], [.057, -.12, .33], [.034, .06, .322], [.019, .088, .364], -0.42, sd); // 옆
    quad([0, -.138, .448], [.023, -.138, .446], [.027, -.108, .454], [0, -.108, .456], 0, sd); // 코끝
    quad([.023, -.138, .446], [.05, -.16, .33], [.057, -.12, .33], [.027, -.108, .454], -0.5, sd); // 콧방울
    quad([0, -.163, .334], [.05, -.16, .33], [.023, -.138, .446], [0, -.138, .448], -0.85, sd); // 밑
  }
  // 입: 윗입술은 그늘, 아랫입술은 밝게, 꼬리가 살짝 올라간 어두운 선
  const lip = (pts, col, sd) => plate(L, pts, toSkin(new THREE.Color(col), skin), sd);
  for (const sd of [1, -1]) {
    lip([[0, -.262, .361], [.112, -.258, .309], [.046, -.236, .353], [0, -.243, .354]], '#c98373', sd);
    lip([[0, -.304, .36], [.056, -.3, .347], [.112, -.258, .309], [0, -.266, .361]], '#dd9a86', sd);
    lip([[0, -.271, .363], [.118, -.256, .311], [.06, -.258, .35], [0, -.263, .363]], '#4a2624', sd);
  }
}
/** 평평한 조각(정면에서 반시계 꼭짓점). s = -1 은 좌우 뒤집기 */
function plate(L, pts, color, s) { const c = color.isColor ? color : new THREE.Color(color), q = pts.map((p) => V(p, s)); for (let i = 1; i < q.length - 1; i++) { if (s > 0) L.tri(q[0], q[i], q[i + 1], c); else L.tri(q[0], q[i + 1], q[i], c); } }
/** 옆면까지 있는 조각(두께 deep) */
export function slab(L, pts, deep, color, s) {
  plate(L, pts, color, s); const c = new THREE.Color(color).multiplyScalar(0.8);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], a = V(p, s), b = V(q, s), d = V([p[0], p[1], p[2] - deep], s), e = V([q[0], q[1], q[2] - deep], s); if (s > 0) L.quad(a, d, e, b, c); else L.quad(a, b, e, d, c); });
}
/** 눈썹 한쪽(두껍고 거의 일자). 가운데(BROW)를 축으로 돌릴 수 있게 그 자리를 0 으로 */
export const BROW = [.162, .098, .35];
const BROW_P = [[.048, .068, .378], [.17, .083, .386], [.28, .066, .288], [.266, .108, .3], [.168, .132, .378], [.052, .11, .374]];
export function drawBrow(L, s, hair) { slab(L, BROW_P.map(([x, y, z]) => [x - BROW[0], y - BROW[1], z - BROW[2]]), 0.06, browColor(hair), s); }
/** 눈썹은 머리색보다 진하게 */
const browColor = (hair) => '#' + new THREE.Color(hair).multiplyScalar(0.5).lerp(new THREE.Color('#1b1a1d'), 0.45).getHexString();
export function drawEars(L, skin) {
  const c = toSkin(new THREE.Color('#eeddcd'), skin);
  for (const s of [1, -1]) L.ico(1, 0, c, { at: [s * (HEAD.half + 0.014), -0.025, -0.04], rot: [0.12, s * 0.35, 0], s: [0.034, 0.096, 0.064], tint: 0.03 });
}
const EYE = [[.072, -.012, .312], [.118, -.037, .324], [.2, -.034, .306], [.246, .006, .272], [.208, .037, .305], [.118, .032, .326]];
/** 눈 하나: 눈썹 밑 좁은 아몬드 모양 + 속눈썹 줄 */
export function drawEye(L, s, iris) {
  const hex = (r, z, x = .158, y = .002) => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.52; return [x + Math.cos(a) * r, y + Math.max(-.034, Math.min(.033, Math.sin(a) * r)), z - Math.cos(a) * r * 0.25]; });
  plate(L, EYE, '#ffffff', s); plate(L, hex(.04, .3275), iris, s); plate(L, hex(.021, .3305), '#0f1014', s);
  plate(L, [[.158 - s * .018, .012, .334], [.158 - s * .018 + .012, .012, .334], [.158 - s * .018 + .012, .024, .334], [.158 - s * .018, .024, .334]], '#ffffff', s);
  slab(L, [[.064, .0, .33], [.118, .03, .34], [.21, .036, .318], [.262, .008, .274], [.214, .052, .318], [.116, .046, .342]], 0.02, '#1b1a1d', s);
}
/** 내려오는 눈꺼풀: LID_Y 에 두고 scale.y 0..1 로 감는다 */
export const LID_Y = .042;
export function drawLid(L, s, skin) { plate(L, EYE.map(([x, y, z]) => [x, y * 1.12 - .04, z + .0085]), toSkin(new THREE.Color('#e4cdbb'), skin), s); }

/** 머리카락은 반지름 R 공 위에서 생각하고, 이 함수가 실제 머리에 감싼다 */
export const R = 0.43;
export const wrap = (v) => {
  const k = v.length() / R; if (k < 1e-4) return v;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.7;
  const t = Math.pow(Math.abs(x / HEAD.half) ** n + Math.abs(y / HEAD.top) ** n + Math.abs(z / (z > 0 ? HEAD.front : HEAD.back)) ** n, -1 / n);
  return v.set(x * t * k, y * t * k, z * t * k);
};
