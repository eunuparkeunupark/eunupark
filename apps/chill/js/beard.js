// 수염: 털 한 가닥씩 심은 3D(WebGL 인스턴스). 가닥마다 얼굴 메시의 삼각형 하나에 뿌리를 두고(표준 얼굴 cm 에서 정한 자리),
// 자라는 방향·길이·휨·뭉침은 표준 얼굴에서 한 번 계산해 둔다. 그릴 때는 뿌리만 얼굴 점을 따라 옮기고 나머지는 머리 자세로 돌린다
// → 입을 움직이면 뿌리가 따라가고, 옆을 보면 턱 밖으로 털이 실제로 튀어나온다. 가는 털은 1px 보다 얇아지면 굵기 대신 투명도로 그려 자글거리지 않는다.
// 털 밑에는 뿌리 그늘(까칠 수염은 깎은 자국 점)을 얼굴 메시 텍스처로 한 겹 깐다(paintRoots).
import { L } from './i18n.js';
import { UV, TRI, XYZ } from './facemesh.js';

const N = XYZ.length / 3;
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146].map((i) => [XYZ[3 * i], XYZ[3 * i + 1]]);
// 자리(표준 얼굴 앞모습 cm, x 는 오른쪽 반만): M 콧수염, K 입가, S 아랫입술 밑, G 턱, C 볼·구레나룻, J 턱선
const REG = {
  M: [[0, -2.42], [0.85, -2.32], [1.7, -2.72], [2.5, -3.45], [3.0, -4.25], [2.85, -4.75], [2.55, -4.45], [1.8, -3.85], [1.1, -3.4], [0.5, -3.3], [0, -3.4]],
  K: [[2.5, -3.6], [3.1, -4.2], [3.35, -5.4], [3.1, -6.9], [2.0, -7.0], [2.15, -6.0], [2.5, -5.2], [2.62, -4.6]],
  S: [[0, -5.42], [0.85, -5.5], [0.62, -6.1], [0.4, -6.75], [0, -6.95]],
  G: [[0, -6.35], [1.0, -6.45], [2.0, -6.15], [2.75, -6.4], [3.2, -7.6], [3.0, -10], [0, -10]],
  C: [[8.2, 1.3], [6.75, 1.1], [6.45, -0.6], [5.7, -2.3], [4.5, -3.3], [3.3, -3.75], [2.75, -4.2], [2.6, -5.2], [2.2, -6.2], [2.6, -10], [8.2, -10]],
  J: [[8.2, 1.3], [6.95, 1.1], [6.7, -1.5], [6.15, -4.0], [4.95, -6.1], [3.2, -7.5], [1.6, -7.95], [0, -8.0], [0, -10], [8.2, -10]],
};
const BOX = Object.fromEntries(Object.entries(REG).map(([k, l]) => [k, [Math.min(...l.map((p) => p[0])) - 0.4, 99, Math.min(...l.map((p) => p[1])) - 0.4, Math.max(...l.map((p) => p[1])) + 0.4]]));
// 종류: r = 자리마다 [길이 cm, 촘촘함], clump 뭉침, lift 살에서 뜨는 정도, curl 곱슬, dots 깎은 자국, tip 카이저처럼 끝을 말아 올림. 첫 번째만 기본, 나머지는 프리미엄 표시
export const BEARDS = [
  { n: L('풀 수염', 'Full beard'), r: { M: [0.8, 1.7], K: [0.85, 0.9], S: [0.6, 0.8], G: [1.5, 1], C: [1.0, 1] }, clump: 0.42, lift: 0.42, curl: 0.05 },
  { n: L('콧수염', 'Mustache'), r: { M: [0.95, 2.6] }, clump: 0.35, lift: 0.36, curl: 0.02, plus: true },
  { n: L('턱수염', 'Chin beard'), r: { S: [0.7, 1.8], G: [1.7, 2] }, clump: 0.45, lift: 0.45, curl: 0.05, plus: true },
  { n: L('고티', 'Goatee'), r: { M: [0.7, 2], K: [0.7, 1.9], S: [0.6, 1.8], G: [1.25, 1.9] }, clump: 0.38, lift: 0.4, curl: 0.03, plus: true },
  { n: L('까칠 수염', 'Stubble'), r: { M: [0.19, 0.85], K: [0.19, 0.6], S: [0.19, 0.6], G: [0.22, 0.85], C: [0.19, 0.62] }, clump: 0, lift: 0.75, curl: 0, dots: true, plus: true },
  { n: L('긴 수염', 'Long beard'), r: { M: [1.25, 1.7], K: [1.7, 1], S: [1.0, 0.9], G: [4.4, 1.25], C: [2.2, 1.1] }, clump: 0.55, lift: 0.4, curl: 0.09, plus: true },
  { n: L('카이저', 'Handlebar'), r: { M: [1.0, 3.4] }, clump: 0, lift: 0.34, curl: 0, tip: true, plus: true },
  { n: L('턱선 수염', 'Chinstrap'), r: { J: [0.6, 1.15], S: [0.5, 0.8] }, clump: 0.25, lift: 0.4, curl: 0.02, plus: true },
];

let artId = 0;
// 고르기 단추 그림: 같은 자리 그림을 얼굴 아래쪽에
export function beardArt(B) {
  const id = `bd${artId++}`, d = (l) => [1, -1].map((s) => `<path d="M${l.map(([x, y]) => `${s * x} ${-y}`).join('L')}Z"/>`).join(''), ink = '#26211e';
  const long = B.r.G && B.r.G[0] > 3 ? `<path d="M-6 5.4Q-5 12 0 12.8Q5 12 6 5.4Q0 9.6 -6 5.4Z" fill="${ink}"/>` : '', tip = B.tip ? `<path d="M1.6 3.7Q4.5 5.5 5.3 2.6M-1.6 3.7Q-4.5 5.5 -5.3 2.6" fill="none" stroke="${ink}" stroke-width=".9" stroke-linecap="round"/>` : '';
  const face = 'M-7.3 -3V2Q-6.8 7.4 -2.6 9.4Q0 10.4 2.6 9.4Q6.8 7.4 7.3 2V-3Z';
  return `<svg viewBox="-9 -1.7 18 15.2" aria-hidden="true"><defs><clipPath id="${id}"><path d="${face}"/></clipPath></defs><path d="${face}" fill="#dcd6d0"/><path d="M-1 1.2Q0 2 1 1.2" fill="none" stroke="#a39b94" stroke-width=".5" stroke-linecap="round"/><g clip-path="url(#${id})"><g fill="${B.dots ? '#8d857f' : ink}" stroke="${B.dots ? '#8d857f' : ink}" stroke-width=".35" stroke-linejoin="round">${Object.keys(B.r).map((k) => d(REG[k])).join('')}</g></g>${long}<path d="M-2.4 4.3Q-1.1 3.3 0 3.6Q1.1 3.3 2.4 4.3Q0 6.1 -2.4 4.3Z" fill="#b58078"/>${tip}</svg>`;
}

function rng(s) { return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nor = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// 다각형 안쪽이면 +, 바깥이면 − 인 거리
function dist(P, x, y) {
  let d = 1e9, w = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i], ex = bx - ax, ey = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    if (!(ax === 0 && bx === 0)) d = Math.min(d, Math.hypot(x - ax - ex * u, y - ay - ey * u)); // 얼굴 가운데 선은 가장자리가 아님
    if ((ay > y) !== (by > y) && x < ex * (y - ay) / (ey || 1e-9) + ax) w = !w;
  }
  return w ? d : -d;
}
const VN = (() => { const n = new Float32Array(N * 3); for (let i = 0; i < TRI.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => 3 * TRI[i + k]), u = [0, 1, 2].map((k) => XYZ[b + k] - XYZ[a + k]), v = [0, 1, 2].map((k) => XYZ[c + k] - XYZ[a + k]), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const p of [a, b, c]) for (let k = 0; k < 3; k++) n[p + k] += q[k]; } let up = 0; for (let i = 0; i < N; i++) up += n[3 * i + 2]; const f = up < 0 ? -1 : 1; for (let i = 0; i < N; i++) { const l = f * (Math.hypot(n[3 * i], n[3 * i + 1], n[3 * i + 2]) || 1); for (let k = 0; k < 3; k++) n[3 * i + k] /= l; } return n; })();

// 가닥 심기. per = 1cm² 에 몇 가닥. → { n, ids(뿌리 점 셋), w(무게 셋), D(처음 방향 × 길이, 굵기), B(휨, 난수), C(그늘, 색 흔들림, 곱슬), N(살 방향) }
export function growBeard(k, per, thick = 1) {
  const S = BEARDS[k], R = rng(11 + k * 7), keys = Object.keys(S.r), out = [], tris = [];
  for (let i = 0; i < TRI.length; i += 3) {
    const v = [0, 1, 2].map((q) => 3 * TRI[i + q]), y = Math.min(...v.map((a) => XYZ[a + 1])); if (y > 1.4 || !keys.some((q) => v.some((a) => XYZ[a + 1] > BOX[q][2]) && v.some((a) => XYZ[a + 1] < BOX[q][3]))) continue;
    const u = [0, 1, 2].map((q) => XYZ[v[1] + q] - XYZ[v[0] + q]), w = [0, 1, 2].map((q) => XYZ[v[2] + q] - XYZ[v[0] + q]); tris.push([i, v, Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2]);
  }
  const at = (v, a, b, c, q, T = XYZ) => a * T[v[0] + q] + b * T[v[1] + q] + c * T[v[2] + q];
  const top = Math.max(...keys.map((q) => S.r[q][1])), clumps = new Map(), cs = 0.62; // 뭉침: 칸마다 끝이 모이는 가닥 하나
  // 자라는 쪽(얼굴 앞모습): 콧수염은 가운데에서 옆·아래로, 볼은 아래로 살짝 앞으로, 턱은 아래로 모임
  const flow = (x, y, kind) => { const sd = x < 0 ? -1 : 1, ax = Math.abs(x); if (kind === 'M') { const t = Math.min(1, ax / 1.9); return S.tip ? [sd * (0.45 + 1.5 * t), -0.75 + 0.35 * t] : [sd * (0.22 + 0.95 * t), -1 + 0.1 * t]; } if (kind === 'K') return [sd * 0.05, -1]; if (kind === 'S' || kind === 'G') return [keys.length < 3 ? -x * 0.09 : x * 0.02, -1]; return [-sd * 0.3 * sm(0, -5, y), -1]; };
  const strand = (v, a, b, c, kind, l) => {
    const p = [0, 1, 2].map((q) => at(v, a, b, c, q)), n = nor([0, 1, 2].map((q) => at(v, a, b, c, q, VN))), f = flow(p[0], p[1], kind), g = f[0] * n[0] + f[1] * n[1];
    let t = nor([f[0] - n[0] * g, f[1] - n[1] * g, -n[2] * g]); const e = (R() - 0.5) * 0.5, x = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; t = nor(t.map((q, i) => q + x[i] * e));
    const li = S.lift * (0.75 + R() * 0.6), d = nor(t.map((q, i) => q + n[i] * li)); return { p, n, d, l };
  };
  let sq = 0; // 고르게 퍼진 난수열(뭉친 얼룩이 안 생김)
  for (const [, v, area] of tris) {
    const r0 = R(), r1 = R(), want = per * area * top; for (let m = 0, M = Math.floor(want) + (R() < want % 1 ? 1 : 0); m < M; m++) {
      let a = (r0 + ++sq * 0.7548776662) % 1, b = (r1 + sq * 0.5698402910) % 1; if (a + b > 1) { a = 1 - a; b = 1 - b; } const c = 1 - a - b, x = at(v, a, b, c, 0), y = at(v, a, b, c, 1), ax = Math.abs(x);
      let best = 0, kind = '', len = 0, wl = 0;
      for (const q of keys) { const bb = BOX[q]; if (ax < bb[0] || ax > bb[1] || y < bb[2] || y > bb[3]) continue; const e = dist(REG[q], ax, y), f = (q === 'C' ? sm(-0.35, 1.0, e) : q === 'J' ? sm(-0.3, 0.55, e) : q === 'M' ? sm(-0.12, 0.3, e) : sm(-0.2, 0.4, e)) * (y > -1.6 ? sm(1.35, -0.9, y) : 1); if (f <= 0) continue; const s = f * S.r[q][1]; const l = S.r[q][0] * (q === 'C' || q === 'J' ? 0.42 + 0.63 * sm(0.5, -6, y) : q === 'G' ? (keys.length < 3 ? 0.7 + 0.4 * sm(2.4, 0.4, ax) : 0.9 + 0.14 * sm(2.4, 0.4, ax)) : 1); len += l * f; wl += f; if (s > best) { best = s; kind = q; } }
      if (R() * top > best) continue;
      if (ax < 2.7 && y < -3.1 && y > -5.7 && dist(LIPS, x, y) > -0.1) continue;
      if (kind === 'M' && ax < 0.22 && R() < 0.4) continue; // 인중은 성기게
      len = len / wl * (0.5 + 0.5 * Math.min(1, best)) * (0.72 + R() * 0.5);
      const s = strand(v, a, b, c, kind, len);
      if (kind === 'M' && !S.tip) s.l = Math.min(s.l, Math.max(0.25, (y + 3.62 - 0.33 * ax * ax * 0.55 + 0.35 * ax) * 1.15 + 0.25)); // 윗입술을 덮지 않게
      // 휨: 아래로 처지고, 뭉치는 가닥 끝으로 모임
      const g = Math.min(1, len / 2.5), bend = [-s.n[0] * 0.18 - s.p[0] * 0.025 * g, -0.12 - 0.45 * g, -0.1];
      if (S.tip) { // 카이저: 가닥 끝을 입가에서 위로 말린 곡선 위 한 줄로 모음(끝으로 갈수록 가늘게)
        const u = Math.min(1, 0.2 + ax / 2.6 * 0.55 + R() * 0.32), m = 1 - u, sd = Math.sign(x) || 1, j = 0.3 * (1 - u) + 0.05, to = [sd * (m * m * 1.6 + 2 * m * u * 4.3 + u * u * 5.0) + (R() - 0.5) * j, m * m * -3.3 + 2 * m * u * -5.2 + u * u * -2.35 + (R() - 0.5) * j, m * m * 5.9 + 2 * m * u * 5.0 + u * u * 4.5 + (R() - 0.5) * j], v = to.map((q, i) => q - s.p[i]);
        s.l = Math.max(0.35, Math.hypot(...v) * 0.95); for (let i = 0; i < 3; i++) bend[i] = v[i] / s.l - s.d[i];
      }
      if (S.clump && !S.tip) {
        const key = `${Math.floor((x + R() * 0.12) / cs)},${Math.floor(y / cs)},${kind}`; let q = clumps.get(key); if (!q) clumps.set(key, q = { ...s, j: (R() - 0.5) * 0.5, b: bend });
        const w = S.clump * (0.6 + R() * 0.6) * sm(0.25, 0.9, len); for (let i = 0; i < 3; i++) { const own = s.p[i] + s.l * (s.d[i] + bend[i]), to = q.p[i] + s.l * (q.d[i] + q.b[i]) + (i === 0 ? q.j * s.l * 0.4 : 0); bend[i] += (to - own) / s.l * Math.min(1, w); }
      }
      // 그늘: 턱 밑·입술 밑·안쪽은 어둡게
      const sh = (0.62 + 0.38 * sm(-0.9, 0.35, s.n[1] * 0.9 + s.n[2] * 0.35)) * (1 - 0.35 * sm(1.2, 0, Math.hypot(x * 0.6, y + 5.7))) * (0.82 + R() * 0.36);
      out.push({ y, z: s.p[2], ids: v.map((q) => q / 3), w: [a, b, c], D: [...s.d.map((q) => q * s.l), (0.0125 + R() * 0.007) * thick * (S.dots ? 0.9 : 1)], B: [...bend.map((q) => q * s.l), R()], C: [sh, R(), S.curl * s.l * (0.4 + R())], N: s.n });
    }
  }
  out.sort((p, q) => p.y - q.y + (p.z - q.z) * 0.15); // 아래부터 그려 위쪽 털이 덮게
  const n = out.length, r = { n, ids: new Uint16Array(n * 3), w: new Float32Array(n * 3), fix: new Float32Array(n * 14), S };
  out.forEach((o, i) => { r.ids.set(o.ids, 3 * i); r.w.set(o.w, 3 * i); r.fix.set([...o.D, ...o.B, ...o.C, ...o.N], 14 * i); });
  return r;
}
// 뿌리 그늘 텍스처(밝기 + 투명도, 색은 셰이더가 눈썹 색으로). at(u, v) = 표준 UV → 텍스처 px
export function paintRoots(H, size, at) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d'), R = rng(5), q = size / 1024, dots = H.S.dots;
  const px = (i) => { let u = 0, v = 0; for (let k = 0; k < 3; k++) { const j = H.ids[3 * i + k], w = H.w[3 * i + k]; u += UV[2 * j] * w; v += UV[2 * j + 1] * w; } return at(u, v); };
  c.fillStyle = 'rgb(38,38,38)';
  const soft = dots ? [[13, 0.03], [5, 0.05]] : [[16, 0.05], [7, 0.09]];
  for (const [r, a] of soft) { const s = document.createElement('canvas'), rr = Math.ceil(r * q); s.width = s.height = rr * 2; const x = s.getContext('2d'), g = x.createRadialGradient(rr, rr, 0, rr, rr, rr); g.addColorStop(0, 'rgba(38,38,38,1)'); g.addColorStop(1, 'rgba(38,38,38,0)'); x.fillStyle = g; x.fillRect(0, 0, rr * 2, rr * 2); c.globalAlpha = a; for (let i = 0; i < H.n; i += dots ? 1 : 2) { const p = px(i); c.drawImage(s, p.x - rr, p.y - rr); } }
  if (dots) { c.fillStyle = 'rgb(30,30,30)'; for (const [a, r] of [[0.55, 0.5], [0.4, 0.72]]) { c.globalAlpha = a; c.beginPath(); for (let i = 0; i < H.n; i++) { if (R() < 0.45) continue; const p = px(i), e = r * q * (0.7 + R() * 0.6); c.moveTo(p.x + e, p.y); c.arc(p.x, p.y, e, 0, 7); } c.fill(); } }
  c.globalAlpha = 1; return cv;
}

export const SEG = 6; // 가닥 하나의 마디 수
export const VS_H = `attribute vec2 v;attribute vec4 r;attribute vec4 d;attribute vec4 b;attribute vec3 c;attribute vec3 n;uniform mat3 R;uniform float s;uniform vec2 res;uniform float zr;
varying vec3 T;varying vec3 q;varying vec4 h;
void main(){float t=v.x,f=b.w*6.283+t*(5.+b.w*5.);vec3 U=normalize(cross(d.xyz,vec3(.31,.22,1.))),W=normalize(cross(d.xyz,U));
vec3 o=d.xyz*t+b.xyz*t*t+(U*sin(f)+W*cos(f))*c.z*t;vec3 g=R*(d.xyz+2.*b.xyz*t+(U*cos(f)-W*sin(f))*c.z*t*6.);
vec3 p=vec3(r.x,r.y,r.z)+vec3(1.,-1.,1.)*(R*o)*s;vec2 e=normalize(vec2(g.x,-g.y)+1e-4);
float w=d.w*s*.5*(1.-.75*t*t),m=max(w,.62);p.xy+=vec2(-e.y,e.x)*v.y*m;
T=normalize(g);q=vec3(t,v.y,min(1.,w/m*1.15)*smoothstep(-.18,.2,(R*n).z));h=vec4(c.x*r.w,c.y,b.w,r.w);gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,-p.z/zr,1.);}`;
export const FS_H = `precision mediump float;varying vec3 T;varying vec3 q;varying vec4 h;uniform vec3 tint;uniform float refL;uniform float lx;
void main(){vec3 t=normalize(T),L=normalize(vec3(lx*.8,.65,.6)),H=normalize(L+vec3(0.,0.,1.));
float tl=dot(t,L),th=dot(t,H)+(h.z-.5)*.3,df=.3+.7*sqrt(max(0.,1.-tl*tl)),sp=sqrt(max(0.,1.-th*th));
float ao=mix(.42,1.,smoothstep(0.,.55,q.x));
vec3 k=tint*(.72+.75*h.y*h.y)*mix(vec3(1.),vec3(1.22,1.,.82),h.z*.55);
vec3 c=k*df*ao*1.45+(pow(sp,46.)*.13+pow(sp,9.)*.5*k)*ao*vec3(1.,.97,.93)*(.4+.6*refL);
float a=(1.-smoothstep(.45,1.,abs(q.y)))*q.z*(1.-smoothstep(.72,1.,q.x)*.85);
gl_FragColor=vec4(c*h.x*a,a);}`;
