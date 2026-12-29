// 선글라스·안경 3D 모델(cm). 자리·축은 facetrack.js 의 표준 얼굴과 같다: x 화면 오른쪽, y 위, z 카메라 쪽.
// 뿔테는 진짜 모델 파일(data/glasses/way.bin 각진 뿔테·tor.bin 둥근 뿔테, tools/make-glasses.py 가 사용자가 준 모델에서 만듦)을 받아 쓰고,
//   warp 가 있으면 그 모델의 렌즈 윤곽을 inn 모양으로 부드럽게 옮긴다(동그란 뿔테·슬림 오벌·캣아이: 모서리·경첩·다리는 그대로).
// 금속 테와 하트는 코드로 만든다(에비에이터 윤곽도 사용자가 준 모델에서).
// 꼭짓점 = 위치 3 + 노멀 3 + 재질 1 + 보조 1. 재질: 0 앞테, 1 금속, 2 렌즈(보조 = 가운데 0 → 가장자리 1), 3 다리(귀 쪽으로 사라짐), 4 코 받침(투명 실리콘). 렌즈가 아니면 보조 = 구석 그늘 0~1.
// 인덱스 차례: 테·금속 → 코 받침 → 렌즈 → 머리통(깊이만).
import { L as tr } from './i18n.js';
const CX = 3.45, CY = 2.15, ZF = 6.15; // 렌즈 가운데, 앞면 z
const wrapZ = (x) => ZF - 0.022 * x * x - 0.0003 * x * x * x * x; // 얼굴을 살짝 감싸는 앞면
const TILT = -0.1; // 아래가 얼굴 쪽으로 기운 각
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const loop = (pts, sub) => { const o = [], n = pts.length; for (let i = 0; i < n; i++) for (let k = 0; k < sub; k++) o.push([0, 1].map((a) => cr(pts[(i + n - 1) % n][a], pts[i][a], pts[(i + 1) % n][a], pts[(i + 2) % n][a], k / sub))); return o; };
const ell = (rx, ry, cy, p = 2, n = 16) => Array.from({ length: n }, (_, i) => { const a = Math.PI * 0.9 - i / n * 6.28318, c = Math.cos(a), s = Math.sin(a), e = 2 / p; return [Math.sign(c) * Math.abs(c) ** e * rx, cy + Math.sign(s) * Math.abs(s) ** e * ry]; });
const heart = (k, dy) => Array.from({ length: 40 }, (_, i) => { const a = -i / 40 * 6.28318 - 0.08, s = Math.sin(a); return [-k * 16 * s * s * s, k * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + dy]; });

// 모양. inn = 렌즈 윤곽(바깥쪽 +x, 위에서 시계 방향), rim = 테 폭 [위, 아래, 옆], lug = 바깥 위 모서리를 [x, y] 쪽으로 [얼마나, 넓이] 늘림(다리가 붙는 자리)
// mesh = 모델 파일, warp = 렌즈 윤곽을 inn 으로 옮김(값 = [테 폭 배율, 코다리 높이 옮김])
// th 앞뒤 두께, br = 코다리 [위 높이, 아래 높이, 반 폭, 가운데에서 위가 솟는 만큼, 아래가 솟는 만큼], hinge = 다리가 붙는 자리 [x, y], leg = 다리 [높이, 두께], wire = 금속 테 굵기, bars = 금속 코다리 [안쪽 x, 높이, 솟는 만큼, 굵기]
const AVI = [[-2.5, 0.65], [-2.55, 1.45], [-2.0, 2.2], [-1.0, 2.4], [-0.3, 2.42], [0.46, 2.45], [1.15, 2.38], [1.95, 2.1], [2.45, 1.53], [2.7, 0.69], [2.68, -0.08], [2.5, -0.84], [2.2, -1.53], [1.69, -2.07], [1.0, -2.38], [0.31, -2.45], [-0.38, -2.28], [-0.92, -1.92], [-1.4, -1.35], [-1.85, -0.62], [-2.25, 0.05]].map(([x, y]) => [x, y * 0.94 - 0.42]);
const SHAPE = {
  way: { mesh: 'way', inn: [[-2.5, 0.89], [-2.12, 1.75], [-1.16, 2.02], [-0.17, 2.1], [0.74, 2.12], [1.9, 2.02], [2.42, 1.35], [2.44, 0.22], [2.36, -0.8], [2.0, -1.62], [1.16, -1.98], [0.17, -2.02], [-0.71, -1.98], [-1.5, -1.64], [-1.98, -0.92], [-2.3, -0.1]], rim: [0.5, 0.45, 0.46], lug: [0.42, 0.2, 2.4, 1.7, 0.8], br: [2.05, 1.15, 1.1, -0.05, 0.05] },
  tor: { mesh: 'tor', inn: [[-2.6, 0.9], [-2.13, 1.62], [-1.07, 1.86], [-0.2, 1.93], [0.64, 1.96], [1.71, 1.88], [2.42, 1.37], [2.52, 0.24], [2.22, -0.75], [1.72, -1.48], [0.99, -1.86], [0.12, -1.94], [-0.68, -1.88], [-1.46, -1.56], [-2.08, -0.95], [-2.5, -0.05]], rim: [0.42, 0.34, 0.42], lug: [0.3, 0.16, 2.4, 1.6, 0.8], br: [1.78, 0.95, 1.1, 0, 0.1] },
  round: { mesh: 'tor', warp: [0.82, 0], inn: ell(2.4, 2.24, -0.02, 2.06), rim: [0.32, 0.3, 0.34], lug: [0.16, 0.1, 2.2, 1, 0.8], br: [0.95, 0.5, 1.05, 0.12, 0.18] },
  oval: { mesh: 'tor', warp: [0.7, 0], inn: ell(2.42, 1.16, 0.42, 2.2), rim: [0.28, 0.26, 0.28], lug: [0.16, 0.05, 2.3, 0.7, 0.6], br: [1.02, 0.6, 1.02, 0.1, 0.16] },
  cat: {
    mesh: 'tor', warp: [1, 0],
    inn: [[-2.35, 0.75], [-1.9, 1.3], [-0.8, 1.5], [0.7, 1.72], [2.1, 2.12], [2.78, 1.98], [2.52, 0.75], [2.0, -0.45], [1.15, -1.2], [0.0, -1.4], [-1.1, -1.15], [-1.95, -0.35]],
    rim: [0.42, 0.32, 0.38], lug: [0.4, 0.3, 2.5, 1.95, 0.7], br: [1.45, 0.75, 1.1, -0.04, 0.16],
  },
  heart: { inn: heart(0.139, 0.16), out: heart(0.166, 0.18), th: 0.36, br: [1.16, 0.72, 1.02, 0.06, 0.12], hinge: [2.5, 1.0], leg: [0.56, 0.32], sub: 2 },
  avi: { inn: AVI, wire: 0.085, th: 0.15, hinge: [2.58, 0.85], leg: [0.17, 0.09], bars: [[2.35, 0.72, 0.2, 0.07], [1.35, 1.78, -0.05, 0.075]] },
  wround: { inn: ell(2.36, 2.2, -0.04, 2.02), wire: 0.075, th: 0.14, hinge: [2.36, 0.7], leg: [0.15, 0.09], bars: [[2.33, 0.55, 0.34, 0.075]] },
  wrect: { inn: ell(2.58, 1.72, 0.06, 3.1), wire: 0.075, th: 0.14, hinge: [2.56, 0.9], leg: [0.17, 0.09], bars: [[2.42, 0.75, 0.16, 0.075]] },
};
// 종류(앞의 하나가 기본, 나머지는 프리미엄 표시). col 테 색(선형), pat 0 단색·1 호피(뿔테)·2 금속·3 투명 뿔테, lens [아래, 위] 빛이 지나는 비율(선형), coat 렌즈 반사(코팅 색, 빼면 무반사)
const DARK = [[0.10, 0.092, 0.085], [0.018, 0.017, 0.017]], NO = [0.012, 0.012, 0.013];
const BLACK = [0.006, 0.006, 0.007], TORT = [0.52, 0.2, 0.045], GOLD = [1.0, 0.63, 0.22], SILVER = [0.78, 0.78, 0.8];
export const SHADES = [
  { n: tr('블랙', 'Black'), shape: 'way', col: BLACK, pat: 0, lens: DARK, coat: NO },
  { n: tr('호피', 'Leopard'), shape: 'tor', col: TORT, pat: 1, lens: [[0.24, 0.125, 0.06], [0.04, 0.018, 0.009]], coat: NO, plus: true },
  { n: tr('슬림 오벌', 'Slim oval'), shape: 'oval', col: BLACK, pat: 0, lens: [[0.05, 0.047, 0.05], [0.014, 0.013, 0.015]], coat: NO, plus: true },
  { n: tr('레드 캣아이', 'Red cat-eye'), shape: 'cat', col: [0.42, 0.004, 0.014], pat: 0, lens: [[0.14, 0.07, 0.07], [0.02, 0.012, 0.013]], coat: NO, plus: true },
  { n: tr('핑크 하트', 'Pink heart'), shape: 'heart', col: [0.78, 0.1, 0.27], pat: 0, lens: [[0.95, 0.42, 0.58], [0.7, 0.14, 0.3]], coat: [0.03, 0.016, 0.022], plus: true },
  { n: tr('골드 에비에이터', 'Gold aviator'), shape: 'avi', col: GOLD, pat: 2, lens: [[0.34, 0.34, 0.2], [0.022, 0.034, 0.024]], coat: [0.014, 0.017, 0.02], plus: true },
  { n: tr('블랙 캣아이', 'Black cat-eye'), shape: 'cat', col: BLACK, pat: 0, lens: DARK, coat: NO, plus: true },
  { n: tr('라운드', 'Round'), shape: 'round', col: BLACK, pat: 0, lens: [[0.12, 0.125, 0.11], [0.02, 0.023, 0.02]], coat: NO, plus: true },
  { n: tr('투명 틴트', 'Clear tint'), shape: 'way', col: [0.86, 0.84, 0.8], pat: 3, lens: [[0.62, 0.36, 0.17], [0.42, 0.2, 0.08]], coat: NO, plus: true },
  { n: tr('블루 미러', 'Blue mirror'), shape: 'tor', col: BLACK, pat: 0, lens: [[0.04, 0.05, 0.07], [0.02, 0.025, 0.035]], coat: [0.05, 0.2, 0.5], plus: true },
];
const CLEAR = [[0.97, 0.98, 0.97], [0.97, 0.98, 0.97]], AR = [-0.03, -0.024, -0.026];
export const GLASSES = [
  { n: tr('블랙 뿔테', 'Black frame'), shape: 'tor', col: BLACK, pat: 0, lens: CLEAR, coat: AR },
  { n: tr('호피 뿔테', 'Tortoise frame'), shape: 'tor', col: TORT, pat: 1, lens: CLEAR, coat: AR, plus: true },
  { n: tr('투명 뿔테', 'Clear frame'), shape: 'tor', col: [0.86, 0.85, 0.83], pat: 3, lens: CLEAR, coat: AR, plus: true },
  { n: tr('동그란 금테', 'Round gold'), shape: 'wround', col: GOLD, pat: 2, lens: CLEAR, coat: AR, plus: true },
  { n: tr('은테', 'Silver'), shape: 'wrect', col: SILVER, pat: 2, lens: CLEAR, coat: AR, plus: true },
  { n: tr('동그란 뿔테', 'Round frame'), shape: 'round', col: BLACK, pat: 0, lens: CLEAR, coat: AR, plus: true },
  { n: tr('빅 스퀘어', 'Big square'), shape: 'way', col: BLACK, pat: 0, lens: CLEAR, coat: AR, plus: true },
  { n: tr('브라운 투명', 'Clear brown'), shape: 'round', col: [0.6, 0.3, 0.13], pat: 3, lens: CLEAR, coat: AR, plus: true },
];

// 렌즈 윤곽과 테 바깥 윤곽(같은 차례의 점들)
function outline(G, sub) {
  const inn = loop(G.inn, sub), n = inn.length;
  if (G.out) return [inn, loop(G.out, sub)];
  const N = inn.map((p, i) => { const a = inn[(i + n - 1) % n], b = inn[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [-ty / l, tx / l]; });
  if (N.reduce((s, q, i) => s + q[0] * inn[i][0] + q[1] * inn[i][1], 0) < 0) for (const q of N) { q[0] = -q[0]; q[1] = -q[1]; }
  const [wt, wb, ws] = G.rim || [G.wire, G.wire, G.wire], L = G.lug;
  return [inn, inn.map((p, i) => {
    const [nx, ny] = N[i], w = ws + (ny > 0 ? wt - ws : wb - ws) * ny * ny, g = L ? Math.exp(-((p[0] - L[2]) ** 2 + (p[1] - L[3]) ** 2) / (2 * (L[4] * 0.55) ** 2)) : 0;
    return [p[0] + nx * w + (L ? L[0] * g : 0), p[1] + ny * w + (L ? L[1] * g : 0)];
  })];
}
// 고르기 단추 그림(SVG): 모델과 같은 윤곽
let artId = 0;
export function shadesArt(S) {
  const G = SHAPE[S.shape], [inn, out] = outline(G, 4), hex = (c, k = 1) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v * k) ** (1 / 2.2)))})`, id = `sg${artId++}`;
  const P = (l, sd) => 'M' + l.map(([x, y]) => `${(sd * (CX + x)).toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'Z';
  const fill = S.pat === 1 ? `url(#${id}t)` : S.pat === 2 ? `url(#${id}m)` : S.pat === 3 && S.col[2] > 0.5 ? '#eceef0' : hex(S.col, S.col[0] < 0.02 ? 2 : 1.15), br = G.br || [1.72, 1.6, 1.9, 0, 0];
  const gold = S.col[0] > S.col[2] * 1.5, edge = S.pat === 3 ? ` stroke="${S.col[0] > S.col[2] * 1.5 ? '#8a4f22' : '#9aa0a8'}" stroke-width=".12"` : G.wire ? ` stroke="url(#${id}m)" stroke-width=".14"` : '';
  return `<svg viewBox="-7 -3 14 6" aria-hidden="true"><defs><linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(S.lens[1], 1.3)}"/><stop offset="1" stop-color="${hex(S.lens[0], 1.1)}"/></linearGradient><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">${gold ? '<stop stop-color="#e6bb55"/><stop offset=".5" stop-color="#a87520"/><stop offset="1" stop-color="#dcae48"/>' : '<stop stop-color="#a9adb3"/><stop offset=".5" stop-color="#6f747b"/><stop offset="1" stop-color="#b4b8be"/>'}</linearGradient><pattern id="${id}t" width="2.2" height="1.5" patternUnits="userSpaceOnUse"><path fill="#b5651f" d="M0 0h2.2v1.5H0z"/><path fill="#2a1208" d="M.1.2Q.6-.1 1 .4T.6 1Q-.1.9.1.2M1.4.7q.5-.4.7.1t-.5.6q-.5-.1-.2-.7"/></pattern></defs>${[-1, 1].map((sd) => `<path d="${P(inn, sd)}" fill="url(#${id}l)"/><path d="${P(out, sd)}${P(inn, sd)}" fill="${fill}" fill-rule="evenodd"${edge}/>`).join('')}${G.bars ? G.bars.map(([x, y, sag]) => `<path d="M${x - CX} ${-y}Q0 ${-y - 2 * sag} ${CX - x} ${-y}" fill="none" stroke="${fill}" stroke-width=".26"/>`).join('') : `<path d="M-1.1 ${-br[0]}Q0 ${-br[0] - 2 * br[3]} 1.1 ${-br[0]}V${-br[1]}Q0 ${-br[1] - 2 * br[4]} -1.1 ${-br[1]}Z" fill="${fill}"/>`}</svg>`;
}

// ── 모델 파일 ──
const files = {};
const load = (k) => (files[k] ||= { p: fetch(new URL(`../data/glasses/${k}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { files[k].b = b; }).catch(() => { setTimeout(() => { delete files[k]; }, 3000); }) });
export const loadShape = (kind) => { const m = SHAPE[kind]?.mesh; return m ? load(m).p : Promise.resolve(); };
// 파일 → { V, 테·코 받침·렌즈 인덱스 }, warp 가 있으면 렌즈 윤곽을 새 모양으로
function fromFile(b, G) {
  const S = 8, [n, nf, np, nl] = new Uint32Array(b, 0, 5), P = new Int16Array(b, 20, n * 3); let o = 20 + n * 6;
  const N = new Int8Array(b, o, n * 3), M = new Uint8Array(b, o + n * 3, n), A = new Uint8Array(b, o + n * 4, n); o += n * 5; const I = new Uint16Array(b, o + (o % 2), nf + np + nl), V = new Array(n * S);
  for (let i = 0; i < n; i++) { const q = i * S; for (let k = 0; k < 3; k++) { V[q + k] = P[3 * i + k] / 2000; V[q + 3 + k] = N[3 * i + k] / 127; } V[q + 6] = M[i]; V[q + 7] = A[i] / 255; }
  if (G.warp) {
    const B = 90, bin = (a) => (a / 6.28318 + 1) % 1 * B, look = (T, a) => { const u = bin(a), i = u | 0; return T[i % B] + (T[(i + 1) % B] - T[i % B]) * (u - i); };
    // 렌즈 가운데와 각도마다 반지름(지금 r0 → 바꿀 r1). 오른쪽 렌즈로 재고 왼쪽은 거울
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const lens = []; for (let i = 0; i < n; i++) if (M[i] === 2 && V[i * S] > 0) { const x = V[i * S], y = V[i * S + 1]; lens.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r0 = new Float32Array(B), r1 = new Float32Array(B);
    // 지금 윤곽 = 렌즈 점들의 볼록 껍질, 새 윤곽 = inn 곡선. 각도마다 가운데에서 나간 반직선이 만나는 곳
    const ray = (pts, R) => { for (let j = 0; j < B; j++) { const c = Math.cos(j / B * 6.28318), s = Math.sin(j / B * 6.28318); for (let i = 0; i < pts.length; i++) { const a = pts[i], q = pts[(i + 1) % pts.length], da = a[1] * c - a[0] * s, dq = q[1] * c - q[0] * s; if (da * dq <= 0 && da !== dq) { const u = da / (da - dq), t = (a[0] + (q[0] - a[0]) * u) * c + (a[1] + (q[1] - a[1]) * u) * s; if (t > R[j]) R[j] = t; } } } for (let k = 0; k < 3; k++) { const a = R.slice(); for (let j = 0; j < B; j++) R[j] = (a[(j + B - 1) % B] + 2 * a[j] + a[(j + 1) % B]) / 4; } };
    const hull = (l) => { l.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (l) => { const h = []; for (const p of l) { while (h.length > 1) { const [a, b] = [h[h.length - 2], h[h.length - 1]]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) h.pop(); else break; } h.push(p); } h.pop(); return h; }; return half(l).concat(half(l.slice().reverse())); };
    ray(hull(lens.map(([x, y]) => [x - cx, y - cy])), r0); ray(loop(G.inn, 12).map(([x, y]) => [CX + x - cx, CY + y - cy]), r1);
    const move = (sd, x, y, lens) => { const X = sd * x - cx, Y = y - cy, r = Math.hypot(X, Y) || 1e-3, a = Math.atan2(Y, X), ra = look(r0, a), rb = look(r1, a), u = r - ra, q = lens ? r * rb / ra : rb + (u > 0.75 ? 0.75 * G.warp[0] + u - 0.75 : u * G.warp[0]); return [sd * (X * (q / r - 1)), Y * (q / r - 1)]; };
    const st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    let zh = -9, yh = 0, c = 0; for (let i = 0; i < n; i++) if (M[i] === 3) zh = Math.max(zh, V[i * S + 2]); let xh = 0; for (let i = 0; i < n; i++) if (M[i] === 3 && V[i * S] > 0 && V[i * S + 2] > zh - 0.6) { xh += V[i * S]; yh += V[i * S + 1]; c++; } xh /= c; yh /= c;
    const hg = move(1, xh, yh), bow = (x) => -0.03 * x * x;
    for (let i = 0; i < n; i++) {
      const q = i * S, x = V[q], y = V[q + 1], z = V[q + 2]; let d;
      if (M[i] === 3) { const k = 1 - st(zh - 0.4, zh - 8, z); d = [Math.sign(x) * hg[0] * k, hg[1] * (0.35 + 0.65 * k)]; }
      else if (M[i] === 2) d = move(Math.sign(x), x, y, true);
      else { const w = st(-1.1, 1.1, x), a = w > 0 ? move(1, x, y) : [0, 0], e = w < 1 ? move(-1, x, y) : [0, 0]; d = [a[0] * w + e[0] * (1 - w), a[1] * w + e[1] * (1 - w)]; }
      V[q] = x + d[0]; V[q + 1] = y + d[1]; V[q + 2] = z + (M[i] === 3 ? bow(xh + hg[0]) - bow(xh) : bow(V[q]) - bow(x));
      V[q + 3] = V[q + 4] = V[q + 5] = 0;
    }
    normals(V, [I]);
  }
  // 렌즈는 살짝 볼록한 유리처럼: 노멀을 가운데에서 바깥으로 기울여 비친 빛이 휘게
  for (let i = 0; i < n; i++) if (M[i] === 2) { const q = i * S, sd = Math.sign(V[q]) || 1, f = Math.sign(V[q + 5]) || 1; V[q + 3] += f * 0.075 * (V[q] - sd * CX); V[q + 4] += f * 0.075 * (V[q + 1] - CY); }
  return { V, F: I.subarray(0, nf), P: I.subarray(nf, nf + np), L: I.subarray(nf + np) };
}
// 노멀: 이웃 면을 넓이로 평균(넓은 면은 평평하게, 모서리만 둥글게 보임). 보는 쪽으로 뒤집는 건 셰이더
function normals(V, lists) {
  const S = 8;
  for (const L of lists) for (let i = 0; i < L.length; i += 3) {
    const a = L[i] * S, b = L[i + 1] * S, c = L[i + 2] * S, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const p of [a, b, c]) { V[p + 3] += x; V[p + 4] += y; V[p + 5] += z; }
  }
  for (let i = 0; i < V.length; i += S) { const l = Math.hypot(V[i + 3], V[i + 4], V[i + 5]) || 1; V[i + 3] /= l; V[i + 4] /= l; V[i + 5] /= l; }
}
// 만든 모델(파일을 아직 못 받았으면 null)
export function buildShades(sub0 = 7, kind = 'way') {
  const G0 = SHAPE[kind] || SHAPE.way; if (G0.mesh) { const f = load(G0.mesh); return f.b ? pack(fromFile(f.b, G0)) : null; }
  const G = G0, sub = Math.min(sub0, G.sub || 9), V = [], I = [], S = 8, padI = [], lensI = [];
  const vert = (x, y, z, m, a = 0) => { V.push(x, y, z, 0, 0, 0, m, a); return V.length / S - 1; };
  const quad = (L, a, b, c, d) => L.push(a, b, c, b, d, c);
  // 앞으로 기울이기(코다리 높이를 축으로)
  const T = (x, y, z) => { const y0 = CY + 1.4, dy = y - y0, c = Math.cos(TILT), s = Math.sin(TILT), dz = z - ZF; return [x, y0 + dy * c + dz * s, ZF - dy * s + dz * c]; };
  const grid = (L, base, rows, cols, closeR) => { for (let i = 0; i < rows - (closeR ? 0 : 1); i++) for (let j = 0; j < cols; j++) { const a = base + i * cols, b = base + ((i + 1) % rows) * cols, k = (j + 1) % cols; quad(L, a + j, b + j, a + k, b + k); } };
  // 둥근 관: 점들(이미 기울인 자리)을 따라 반지름 r(i) 로
  const tube = (pts, r, m, closed, K = 10) => {
    const n = pts.length, base = V.length / S; let up = null;
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = nor([0, 1, 2].map((k) => b[k] - a[k]));
      let u = up || (Math.abs(t[2]) < 0.8 ? [0, 0, 1] : [0, 1, 0]); const d = dot(u, t); u = nor(u.map((q, k) => q - t[k] * d)); up = u; const w = cross(t, u), R = typeof r === 'function' ? r(i / (n - 1)) : r;
      for (let k = 0; k < K; k++) { const q = k / K * 6.28318, c = Math.cos(q) * R, s = Math.sin(q) * R; vert(pts[i][0] + u[0] * c + w[0] * s, pts[i][1] + u[1] * c + w[1] * s, pts[i][2] + u[2] * c + w[2] * s, m); }
    }
    grid(I, base, n, K, closed);
  };
  const bez = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n + (i === P.length - 2 ? 1 : 0); k++) { const q = (j) => P[Math.max(0, Math.min(P.length - 1, j))]; o.push([0, 1, 2].map((a) => cr(q(i - 1)[a], q(i)[a], q(i + 1)[a], q(i + 2)[a], k / n))); } return o; };
  // 공을 눌러 만든 작은 덩어리(금속 장식·코 받침)
  const blob = (L, c, ax, m) => { const base = V.length / S, A = 14, B = 9; for (let i = 0; i < B; i++) for (let j = 0; j < A; j++) { const p = i / (B - 1) * Math.PI, q = j / A * 6.28318, u = [Math.sin(p) * Math.cos(q), Math.sin(p) * Math.sin(q), Math.cos(p)]; vert(...[0, 1, 2].map((k) => c[k] + ax[0][k] * u[0] + ax[1][k] * u[1] + ax[2][k] * u[2]), m); } grid(L, base, B, A); };
  const [inn, out] = outline(G, sub), n = inn.length, H = G.th / 2, back = (x) => wrapZ(x) - H; // 앞테 두께의 가운데
  for (const sd of [-1, 1]) {
    const at = (p, z) => { const x = sd * (CX + p[0]); return T(x, CY + p[1], back(x) + z); };
    if (G.wire) tube(inn.map((p) => at(p, 0)), G.wire, 0, true);
    else {
      // 단면: 납작한 앞면 + 모서리를 잘게 둥글려 빛이 날카롭게 걸리게. 안쪽 모서리는 렌즈 쪽으로 비스듬히 깎음
      const base = V.length / S; let m = 0;
      for (let i = 0; i < n; i++) {
        const dx = out[i][0] - inn[i][0], dy = out[i][1] - inn[i][1], w = Math.hypot(dx, dy) || 1e-3, f = Math.min(0.09, w * 0.3);
        const SEC = [[0, -H + 0.05], [0, H - 0.14], [0.02, H - 0.085], [f * 0.7, H - 0.02], [f * 1.25, H - 0.003], [w * 0.5, H + Math.min(0.045, w * 0.09)], [w - f * 1.25, H - 0.003], [w - f * 0.6, H - 0.022], [w - f * 0.18, H - 0.06], [w, H - 0.12], [w, -H + 0.07], [w - 0.06, -H], [0.05, -H]];
        m = SEC.length; for (const [u, v] of SEC) vert(...at([inn[i][0] + dx * u / w, inn[i][1] + dy * u / w], v), 0);
      }
      grid(I, base, n, m, true);
    }
    // 렌즈: 가운데가 볼록한 유리(앞면), 테 홈에 물려 있음
    { const R = 9, lb = V.length / S, cx = inn.reduce((s, p) => s + p[0], 0) / n, cy = inn.reduce((s, p) => s + p[1], 0) / n, o = G.wire ? 0 : 1.02;
      for (let r = 0; r <= R; r++) for (let i = 0; i < n; i++) { const k = r / R, q = [cx + (inn[i][0] * (o || 1) - cx) * k, cy + (inn[i][1] * (o || 1) - cy) * k]; vert(...at(q, (G.wire ? 0 : H - 0.2) + 0.36 * (1 - k * k)), 2, k); }
      grid(lensI, lb, R + 1, n); }
    // 다리: 앞테 바깥 모서리 → 관자놀이 → 귀 뒤로 내려감. 위아래가 납작하게 둥근 단면
    const [hx, hy0] = [CX + G.hinge[0], G.hinge[1]], hy = CY + hy0, hz = back(hx), e = T(hx, hy, hz), Q = G.wire ? [[e[0] - 0.06, e[1], e[2]], [e[0] + (6.95 - e[0]) * 0.55, e[1] + 0.03, e[2] + 0.02], [6.98, e[1] + 0.02, e[2] - 0.45], [7.2, e[1] - 0.02, e[2] - 1.7], [7.8, hy - 0.1, 1.0], [8.12, hy - 0.18, -1.8], [8.15, hy - 0.35, -4.2], [8.0, hy - 0.95, -6.2], [7.85, hy - 2.1, -7.6]] : [[e[0] - 0.14, e[1], e[2] + H * 0.4], [e[0] + 0.0, e[1], e[2] - 0.25], [e[0] + 0.14, e[1] - 0.01, e[2] - 0.9], [e[0] + 0.5, e[1] - 0.03, e[2] - 2.4], [7.62, hy - 0.1, 1.0], [7.98, hy - 0.18, -1.8], [8.05, hy - 0.35, -4.2], [7.95, hy - 0.95, -6.2], [7.8, hy - 2.1, -7.6]];
    const path = bez(Q, 5), HG = [1, 1, 0.96, 0.84, 0.72, 0.66, 0.64, 0.6, 0.5], [lh, lt] = G.leg, base = V.length / S, K = 16;
    path.forEach((q, i) => { const t = i / 5, j = Math.min(HG.length - 2, t | 0), h = lh / 2 * (HG[j] + (HG[j + 1] - HG[j]) * (t - j)) * (G.wire && q[2] < 0 ? 1.9 : 1); for (let k = 0; k < K; k++) { const a = k / K * 6.28318, c = Math.cos(a), s = Math.sin(a), p = 0.42; vert(sd * (q[0] + Math.sign(c) * Math.abs(c) ** p * lt / 2), q[1] + Math.sign(s) * Math.abs(s) ** p * h, q[2], 3); } });
    grid(I, base, path.length, K);
    if (G.wire) { // 에비에이터: 경첩 조각 + 코 받침(가는 다리 + 투명 실리콘)
      blob(I, [sd * (e[0] - 0.02), e[1], e[2] + 0.02], [[sd * 0.2, 0, -0.03], [0, 0.13, 0], [0, 0, 0.1]], 0);
      const s0 = at([-2.2, -0.15], 0), pc = [sd * 1.12, CY - 0.35, s0[2] - 0.55];
      tube(bez([s0, [s0[0] - sd * 0.05, s0[1] + 0.1, s0[2] - 0.35], [pc[0] + sd * 0.12, pc[1] + 0.05, pc[2] - 0.05]], 5), 0.035, 0, false, 6);
      blob(padI, pc, [[sd * 0.13, 0, 0.16], [-sd * 0.09, 0.4, 0.05], [sd * 0.08, 0.02, -0.07]], 4);
    }
  }
  // 코다리
  if (G.wire) for (const [x0, y, sag, r] of G.bars) { const n2 = 16; tube(Array.from({ length: n2 + 1 }, (_, i) => { const u = i / n2 * 2 - 1, xx = (CX - x0) * u; return T(xx, CY + y + sag * (1 - u * u), back(xx) + 0.05 * (1 - u * u)); }), r, 0); }
  else {
    const [yt, yb, bx, rt, rb] = G.br, n2 = 18, base = V.length / S, h = H * 0.97; let m = 0;
    for (let i = 0; i <= n2; i++) {
      const u = i / n2 * 2 - 1, x = u * bx, a = u * u, t = CY + yt + rt * (1 - a), b = CY + yb + rb * (1 - a), w = t - b, f = Math.min(0.09, w * 0.3);
      const SEC = [[0, -h + 0.06], [0, h - 0.13], [f * 0.2, h - 0.065], [f * 0.7, h - 0.022], [f * 1.4, h - 0.004], [w / 2, h + 0.045], [w - f * 1.4, h - 0.004], [w - f * 0.7, h - 0.022], [w - f * 0.2, h - 0.065], [w, h - 0.13], [w, -h + 0.06], [w - 0.06, -h], [0.06, -h]];
      m = SEC.length; for (const [p, v] of SEC) vert(...T(x, b + p, back(x) + v), 0);
    }
    grid(I, base, n2 + 1, m);
  }
  normals(V, [I, padI, lensI]);
  return pack({ V, F: I, P: padI, L: lensI });
}
// 머리통(깊이만: 고개를 돌리면 반대쪽 다리가 머리에 가리게)을 붙여 버퍼로
function pack({ V, F, P, L }) {
  const h0 = V.length / 8, HI = [], a0 = 20, b0 = 14;
  for (let i = 0; i <= b0; i++) for (let j = 0; j < a0; j++) { const p = i / b0 * Math.PI, q = j / a0 * 6.2832; V.push(7.45 * Math.sin(p) * Math.cos(q), 1.4 + 9.2 * Math.cos(p), -4.6 + 7.8 * Math.sin(p) * Math.sin(q), 0, 0, 1, 0, 0); }
  for (let i = 0; i < b0; i++) for (let j = 0; j < a0; j++) { const a = h0 + i * a0, b = a + a0, k = (j + 1) % a0; HI.push(a + j, b + j, a + k, a + k, b + j, b + k); }
  const i = new Uint16Array(F.length + P.length + L.length + HI.length); i.set(F, 0); i.set(P, F.length); i.set(L, F.length + P.length); i.set(HI, F.length + P.length + L.length);
  return { v: new Float32Array(V), i, stride: 32, nFrame: F.length, nPad: P.length, nLens: L.length, nHead: HI.length };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

// 반사로 비칠 방(등장방형 512×256): 천장 큰 조명, 창문, 옆 긴 조명, 어두운 정면. 값은 sRGB, 셰이더에서 제곱해 밝은 곳을 살림
export function paintEnv() {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, a = mk(256, 128), c = a.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 128); for (const [t, k] of [[0, '#a3a6ac'], [0.25, '#777a80'], [0.44, '#505257'], [0.52, '#2b2b2e'], [0.7, '#2a2623'], [1, '#17140f']]) g.addColorStop(t, k); c.fillStyle = g; c.fillRect(0, 0, 256, 128);
  const box = (u, v, w, h, col) => { c.fillStyle = col; c.fillRect(u * 256, v * 128, w * 256, h * 128); };
  box(0.26, 0.05, 0.48, 0.12, '#fff'); // 천장 넓은 등
  box(0.375, 0.315, 0.075, 0.125, '#f2f8ff'); box(0.41, 0.315, 0.005, 0.125, '#4a4c52'); box(0.375, 0.372, 0.075, 0.009, '#4a4c52'); // 창문(렌즈 위쪽에 걸리는 빛)
  box(0.24, 0.22, 0.06, 0.3, '#e4edf7'); box(0.655, 0.2, 0.045, 0.34, '#fff1dd'); // 양옆 긴 등
  box(0.09, 0.2, 0.035, 0.45, '#dfe6ee'); box(0.87, 0.2, 0.035, 0.45, '#eee7dd'); // 뒤쪽 양옆(테두리에 걸리는 빛)
  const o = mk(512, 256), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, 512, 256); return o;
}

export const VS_G = `attribute vec3 p;attribute vec3 n;attribute vec2 m;uniform mat3 R;uniform float s;uniform vec3 t;uniform vec2 res;uniform float D;uniform float zr;uniform vec3 k;
varying vec3 vn;varying vec2 vm;varying vec3 vp;varying vec2 vs;varying vec3 vw;varying vec3 vo;
void main(){vec3 o=vec3(p.x*k.x,p.y,p.z);vec3 q=R*o*s;float f=D/(D-q.z);vec2 c=q.xy*f+t.xy+k.yz;vn=R*n;vm=m;vp=p;vw=normalize(vec3(-q.xy,D-q.z));vo=vw*R;vec2 u=vec2(c.x/res.x,c.y/res.y);vs=vec2(u.x,1.-u.y);gl_Position=vec4(u*2.-1.,-(q.z+t.z)/zr,1.);}`;
// 선형 색으로 계산: 윤이 나는 뿔테(프레넬 반사 + 재질 색), 금속, 렌즈(비친 얼굴 × 렌즈 색 + 앞면·뒷면 반사). ex = 얼굴에 드는 빛의 세기, lx = 빛이 오는 쪽(-1 왼쪽 ~ 1 오른쪽)
export const FS_G = `precision highp float;varying vec3 vn;varying vec2 vm;varying vec3 vp;varying vec2 vs;varying vec3 vw;varying vec3 vo;
uniform sampler2D base;uniform sampler2D env;uniform float ex;uniform float lx;uniform vec2 px;uniform vec3 fcol;uniform float pat;uniform vec3 lt0;uniform vec3 lt1;uniform vec3 coat;
vec3 E(vec3 d,float b){vec3 c=texture2D(env,vec2((atan(d.x,d.z)-lx*.35)/6.28318+.5,acos(clamp(d.y,-1.,1.))/3.14159),b).rgb;return c*c*c*(1.6+4.*c.g);}
float h3(vec3 p){p=fract(p*.3183+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1.,0.,0.)),f.x),mix(h3(i+vec3(0.,1.,0.)),h3(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h3(i+vec3(0.,0.,1.)),h3(i+vec3(1.,0.,1.)),f.x),mix(h3(i+vec3(0.,1.,1.)),h3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}
// 호피 뿔테: 호박색 속에 짙은 갈색 얼룩이 번진 무늬
float tort(vec3 p){vec3 q=p*vec3(1.05,1.35,.95);q+=.75*vec3(n3(q*1.2+3.1),n3(q*1.2+9.4),0.)-.4;return smoothstep(.40,.62,n3(q*1.7)*.7+n3(q*4.3+1.7)*.3);}
vec3 leo(vec3 p,vec3 v){float a=tort(p),b=tort(p-v*.22+vec3(.0,.03,0.));vec3 am=fcol*(.75+.5*n3(p*3.));vec3 c=mix(am,vec3(.055,.016,.005),b*.85);return mix(c,vec3(.012,.0045,.002),a*.93);}
void main(){vec3 n=normalize(vn),v=normalize(vw);if(dot(n,v)<0.)n=-n;float nv=clamp(dot(n,v),0.,1.),f5=pow(1.-nv,5.);vec3 r=reflect(-v,n);vec3 c;float a=1.;
if(vm.x>1.5&&vm.x<2.5){float k=vm.y;
vec3 b0=texture2D(base,vs).rgb,b=pow(texture2D(base,vs+n.xy*px*4.*vec2(1.,-1.)).rgb,vec3(2.2)),T=mix(lt0,lt1,smoothstep(.2,3.7,vp.y));
T=pow(T,vec3(1.+.5*(1.-nv)));vec3 r2=reflect(-v,normalize(n+vec3(-n.x*.5,-n.y*.5,.1)));
c=b*T+(E(r,1.2)*(.05+.95*f5+coat)+E(r2,2.)*.025*(T+.08))*ex;
float q=1.-mix(.6,.22,clamp(T.g*1.2,0.,1.))*smoothstep(.93,1.,k);c*=q;
c=c/(1.+max(vec3(0.),c-.75)*.8);c=pow(max(c,0.),vec3(.4545));
// 뒤에 이미 그린 것(반대쪽 테·다리)도 비치게: 지금 화면 × m + 나머지
float m=pow(min(T.r,min(T.g,T.b))*q,.4545);gl_FragColor=vec4(max(c-b0*m,0.),1.-m);return;}
if(vm.x>3.5){c=vec3(.75,.74,.7)*.35*ex+E(r,1.)*(.05+f5)*ex;a=.5;}
else{
float ao=1.-vm.y*.85;ao*=ao;
float up=n.y*.5+.5;vec3 L=normalize(vec3(lx*.9-.2,.75,.65));vec3 irr=(mix(vec3(.13,.12,.115),vec3(.5,.52,.55),up)+vec3(1.,.97,.92)*max(dot(n,L),0.)*.62)*ao;
bool met=(vm.x>.5&&vm.x<1.5)||(pat>1.5&&pat<2.5);
if(met){vec3 m=vm.x>.5&&vm.x<1.5?vec3(.72,.71,.69):fcol;m=mix(m,vec3(1.),f5);c=m*(E(r,.6)*.75+E(r,2.5)*.6+irr*irr*.7+.02)*mix(1.,ao,.7);}
else if(pat>2.5){ // 투명 뿔테: 뒤가 휘어 비치고, 옆면·모서리일수록 테 색이 짙게
float d=pow(1.-nv,1.3);vec3 b=pow(texture2D(base,vs+n.xy*px*12.*vec2(1.,-1.)).rgb,vec3(2.2)),T=pow(fcol,vec3(1.+2.6*d));
c=b*T*(.84-.42*d)*mix(1.,ao,.45)+fcol*irr*ex*(.07+.16*d);c+=(E(r,vm.x>2.5?2.6:.6)*(.085+.6*f5)*1.5+E(refract(-v,n,.67),1.5)*.06*fcol)*mix(1.,ao,.5)*ex;a=1.;}
else{vec3 al=pat>.5?leo(vp,normalize(vo)):fcol;c=al*irr;if(pat>.5)c+=fcol*fcol*.35*pow(1.-nv,2.)*up;c+=(E(r,vm.x>2.5?2.6:.6)*(.055+.4*f5)*1.2+E(r,3.)*.012)*mix(1.,ao,.8);}
c*=pat>2.5&&!met?1.:ex;if(vm.x>2.5)a=smoothstep(-5.6,-2.6,vp.z);}
c=c/(1.+max(vec3(0.),c-.75)*.8);gl_FragColor=vec4(pow(max(c,0.),vec3(.4545))*a,a);}`;
