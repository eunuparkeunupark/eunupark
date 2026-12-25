// 선글라스 3D 모델(뿔테, cm). 자리·축은 facetrack.js 의 표준 얼굴과 같다: x 화면 오른쪽, y 위, z 카메라 쪽.
// 꼭짓점 = 위치 3 + 노멀 3 + 재질 1(0 테, 1 금속, 2 렌즈, 3 다리(귀 쪽으로 사라짐)). 렌즈는 맨 뒤 인덱스(반투명이라 나중에 그림).
const CX = 3.45, CY = 2.15, ZF = 6.15; // 렌즈 가운데, 앞면 z
const wrapZ = (x) => ZF - 0.02 * x * x - 0.00025 * x * x * x * x; // 얼굴을 살짝 감싸는 앞면
const TILT = -0.1; // 아래가 얼굴 쪽으로 기운 각
// 렌즈 구멍과 테 바깥 윤곽(바깥쪽 = +x, 같은 차례)
const INN = [[-2.2, 1.25], [-1.0, 1.62], [0.9, 1.74], [2.3, 1.62], [2.58, 0.8], [2.34, -0.55], [1.45, -1.6], [0, -1.92], [-1.35, -1.58], [-2.1, -0.65], [-2.4, 0.4]];
const OUT = [[-2.62, 1.86], [-1.1, 2.2], [1.0, 2.26], [3.12, 2.3], [3.12, 1.2], [2.76, -0.75], [1.74, -1.98], [0, -2.32], [-1.66, -1.96], [-2.5, -0.9], [-2.86, 0.45]];
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const loop = (pts, sub) => { const o = [], n = pts.length; for (let i = 0; i < n; i++) for (let k = 0; k < sub; k++) { const q = [0, 1].map((a) => cr(pts[(i + n - 1) % n][a], pts[i][a], pts[(i + 1) % n][a], pts[(i + 2) % n][a], k / sub)); o.push(q); } return o; };

// 모양: inn·out = 렌즈 구멍·바깥 윤곽, th 앞뒤 두께, ty·tx 다리가 붙는 높이·옆 자리, leg 다리 굵기, by·bh 코다리 높이·굵기, pin 금속 장식
const oval = (rx, ry, n = 14, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = Math.PI * 0.85 - i / n * 6.28318; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const heart = (k, dy) => Array.from({ length: 30 }, (_, i) => { const a = -i / 30 * 6.28318 - 0.1, s = Math.sin(a); return [-k * 16 * s * s * s, k * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + dy]; });
const SHAPE = {
  way: { inn: INN, out: OUT, th: 0.42, ty: 1.72, tx: 3.16, leg: 1, by: 1.42, bh: 0.36, bx: 1, pin: true },
  oval: { inn: oval(2.3, 1.02, 14, 0, 0.35), out: oval(2.62, 1.34, 14, 0, 0.35), th: 0.36, ty: 0.62, tx: 2.62, leg: 0.6, by: 0.72, bh: 0.16, bx: 1.05, pin: false },
  cat: {
    inn: [[-2.1, 0.95], [-1.0, 1.4], [0.7, 1.62], [2.35, 1.95], [2.5, 1.0], [2.1, -0.35], [1.2, -1.2], [0, -1.42], [-1.25, -1.15], [-1.98, -0.45], [-2.25, 0.3]],
    out: [[-2.5, 1.45], [-1.1, 1.9], [0.9, 2.2], [3.55, 2.95], [3.15, 1.35], [2.55, -0.55], [1.45, -1.6], [0, -1.84], [-1.5, -1.55], [-2.38, -0.7], [-2.68, 0.35]],
    th: 0.42, ty: 1.95, tx: 3.0, leg: 0.8, by: 1.15, bh: 0.3, bx: 1, pin: true,
  },
  heart: { inn: heart(0.138, 0.2), out: heart(0.166, 0.22), th: 0.4, ty: 1.1, tx: 2.55, leg: 0.75, by: 0.95, bh: 0.26, bx: 1.1, pin: false, sub: 2 },
  avi: {
    inn: [[-2.3, 1.25], [-1.1, 1.62], [0.6, 1.68], [2.1, 1.4], [2.72, 0.5], [2.45, -0.9], [1.45, -2.05], [0.1, -2.4], [-1.15, -1.75], [-1.95, -0.6], [-2.35, 0.4]],
    out: [[-2.44, 1.38], [-1.14, 1.8], [0.64, 1.86], [2.24, 1.55], [2.9, 0.52], [2.6, -0.98], [1.53, -2.2], [0.1, -2.57], [-1.25, -1.88], [-2.09, -0.64], [-2.51, 0.42]],
    th: 0.16, ty: 1.3, tx: 2.55, leg: 0.32, by: 1.05, bh: 0.09, bx: 1.2, pin: false, bar: 1.85,
  },
};
// 종류(앞의 하나만 무료, 나머지는 Plus). col 테 색, pat 0 단색·1 호피·2 금속, lens [아래, 위] 렌즈를 지나온 빛의 색, sw 고르기 원의 배경
const LEO = 'radial-gradient(circle at 30% 32%,#8a4b16 0 9%,#1b0f06 10% 17%,transparent 18%),radial-gradient(circle at 70% 40%,#8a4b16 0 8%,#1b0f06 9% 16%,transparent 17%),radial-gradient(circle at 46% 74%,#8a4b16 0 9%,#1b0f06 10% 17%,transparent 18%),#d99a4e';
const DARK = [[0.34, 0.30, 0.26], [0.05, 0.047, 0.045]];
export const SHADES = [
  { n: '블랙', shape: 'way', col: [0.016, 0.015, 0.015], pat: 0, lens: DARK, sw: '#111' },
  { n: '호피', shape: 'way', col: [0.35, 0.155, 0.045], pat: 1, lens: [[0.52, 0.34, 0.2], [0.1, 0.06, 0.035]], sw: LEO, plus: true },
  { n: '슬림 오벌', shape: 'oval', col: [0.016, 0.015, 0.017], pat: 0, lens: [[0.16, 0.15, 0.16], [0.045, 0.043, 0.047]], sw: 'radial-gradient(ellipse 42% 20% at 50% 50%,#111 98%,transparent),#fff', plus: true },
  { n: '레드 캣아이', shape: 'cat', col: [0.5, 0.012, 0.03], pat: 0, lens: [[0.4, 0.2, 0.2], [0.07, 0.03, 0.035]], sw: 'linear-gradient(150deg,#e0142f,#7c0818)', plus: true },
  { n: '핑크 하트', shape: 'heart', col: [0.86, 0.2, 0.45], pat: 0, lens: [[1, 0.62, 0.78], [0.85, 0.3, 0.52]], sw: 'linear-gradient(150deg,#ff8fb8,#e23a7a)', plus: true },
  { n: '골드 에비에이터', shape: 'avi', col: [0.83, 0.6, 0.24], pat: 2, lens: [[0.62, 0.6, 0.4], [0.1, 0.12, 0.08]], sw: 'linear-gradient(150deg,#ffe9a8,#c08a1e 60%,#fff2c4)', plus: true },
  { n: '호피 캣아이', shape: 'cat', col: [0.35, 0.155, 0.045], pat: 1, lens: [[0.5, 0.33, 0.2], [0.09, 0.055, 0.035]], sw: LEO, plus: true },
];

export function buildShades(sub0 = 7, kind = 'way') {
  const G = SHAPE[kind] || SHAPE.way, INN = G.inn, OUT = G.out, sub = Math.min(sub0, G.sub || 9);
  const V = [], I = [], lensI = [];
  const vert = (x, y, z, m) => { V.push(x, y, z, 0, 0, 0, m); return V.length / 7 - 1; };
  const quad = (L, a, b, c, d) => L.push(a, b, c, b, d, c);
  // 앞으로 기울이기(코다리 높이를 축으로)
  const T = (x, y, z) => { const y0 = CY + 1.4, dy = y - y0, c = Math.cos(TILT), s = Math.sin(TILT), dz = z - ZF; return [x, y0 + dy * c + dz * s, ZF - dy * s + dz * c]; };
  // 단면(안→밖 u 0~1, 두께 v): 모서리를 둥글린 네모, 앞면은 살짝 볼록
  const SEC = [[0, -0.5], [0, 0.26], [0.05, 0.4], [0.16, 0.5], [0.5, 0.56], [0.84, 0.5], [0.95, 0.4], [1, 0.26], [1, -0.5]], TH = G.th;
  const inn = loop(INN, sub), out = loop(OUT, sub), n = inn.length;
  for (const sd of [-1, 1]) {
    const base = V.length / 7;
    for (let i = 0; i < n; i++) for (const [u, v] of SEC) {
      const x = sd * (CX + inn[i][0] + (out[i][0] - inn[i][0]) * u), y = CY + inn[i][1] + (out[i][1] - inn[i][1]) * u;
      vert(...T(x, y, wrapZ(x) - TH / 2 + v * TH), 0);
    }
    const m = SEC.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * m, b = base + ((i + 1) % n) * m, k = (j + 1) % m; quad(I, a + j, b + j, a + k, b + k); }
    // 렌즈: 가운데가 볼록한 유리
    const R = 5, lb = V.length / 7, cx = inn.reduce((s, p) => s + p[0], 0) / n, cy = inn.reduce((s, p) => s + p[1], 0) / n;
    for (let r = 0; r <= R; r++) for (let i = 0; i < n; i++) { const k = r / R, lx = cx + (inn[i][0] * 1.03 - cx) * k, ly = cy + (inn[i][1] * 1.03 - cy) * k, x = sd * (CX + lx); vert(...T(x, CY + ly, wrapZ(x) - 0.14 + 0.2 * (1 - k * k)), 2); }
    for (let r = 0; r < R; r++) for (let i = 0; i < n; i++) { const a = lb + r * n, k = (i + 1) % n; quad(lensI, a + i, a + k, a + n + i, a + n + k); }
    // 테 앞 바깥 위 모서리의 금속 장식(작은 알약)
    // side = 0 앞면에, ±1 다리 바깥면에
    const pin = (px, py, side, pz, rx, ry) => {
      const b0 = V.length / 7, A = 14;
      for (let r = 0; r <= 3; r++) for (let i = 0; i < A; i++) {
        const a = i / A * 6.2832, f = Math.sin(r / 3 * 1.5708), hgt = Math.cos(r / 3 * 1.5708) * 0.06, dx = Math.cos(a) * rx * f, dy = Math.sin(a) * ry * f;
        if (side) vert(px + side * hgt, py + dy, pz + dx, 1); else vert(...T(px + dx, py + dy, wrapZ(px) + 0.02 + hgt), 1);
      }
      for (let r = 0; r < 3; r++) for (let i = 0; i < A; i++) { const k = (i + 1) % A; quad(I, b0 + r * A + i, b0 + r * A + k, b0 + (r + 1) * A + i, b0 + (r + 1) * A + k); }
    };
    if (G.pin) pin(sd * (CX + (kind === 'cat' ? 2.75 : 2.82)), CY + (kind === 'cat' ? 2.4 : 1.98), 0, 0, 0.17, 0.075);
    // 다리: 앞 모서리 → 관자놀이 → 귀 뒤로 살짝 내려감
    const hy = CY + G.ty, hx = CX + G.tx, hz = wrapZ(hx) - 0.1;
    const PATH = [[hx - 0.12, hy, hz], [hx + 0.02, hy, hz - 0.45], [hx + 0.42, hy - 0.02, hz - 2], [7.55, hy - 0.08, 1.2], [7.95, hy - 0.16, -1.6], [8.05, hy - 0.3, -4.2], [7.95, hy - 0.9, -6.2], [7.8, hy - 2.1, -7.6]];
    const HGT = [0.62, 0.62, 0.55, 0.46, 0.4, 0.38, 0.36, 0.3], tb = V.length / 7, RS = [[-1, -0.7], [-0.7, -1], [0.7, -1], [1, -0.7], [1, 0.7], [0.7, 1], [-0.7, 1], [-1, 0.7]], St = 4; let cnt = 0;
    for (let i = 0; i < PATH.length - 1; i++) for (let k = 0; k < St + (i === PATH.length - 2 ? 1 : 0); k++) {
      const t = k / St, P = (j) => PATH[Math.max(0, Math.min(PATH.length - 1, j))], q = [0, 1, 2].map((a) => cr(P(i - 1)[a], P(i)[a], P(i + 1)[a], P(i + 2)[a], t)), h = HGT[i] + (HGT[i + 1] - HGT[i]) * t;
      for (const [a, b] of RS) vert(sd * (q[0] + a * (G.leg < 0.5 ? 0.09 : 0.17)), q[1] + b * h * G.leg, q[2], 3); cnt++;
    }
    for (let i = 0; i < cnt - 1; i++) for (let j = 0; j < 8; j++) { const a = tb + i * 8, k = (j + 1) % 8; quad(I, a + j, a + k, a + 8 + j, a + 8 + k); }
    if (G.pin) pin(sd * (hx + 0.4), hy + 0.02, sd, hz - 1.0, 0.2, 0.08);
  }
  // 코다리: 두 테를 잇는 둥근 아치(테와 같은 두께로 이어짐)
  const BS = 14, K = 12, bars = [[G.by, G.bh, G.bx, 0.34]]; if (G.bar) bars.push([G.bar, G.bh, G.bx + 1.3, 0.12]); // 에비에이터는 위에 막대 하나 더
  for (const [by, bh, bx, sag] of bars) { const bb = V.length / 7;
  for (let i = 0; i <= BS; i++) {
    const u = i / BS * 2 - 1, x = u * bx, y = CY + by - sag * u * u, h = bh * (1 + 0.45 * u * u);
    for (let k = 0; k < K; k++) { const a = k / K * 6.2832, ca = Math.cos(a), sa = Math.sin(a), sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.65); vert(...T(x, y + sq(sa) * h, wrapZ(x) + 0.02 + sq(ca) * TH * 0.5), 0); }
  }
  for (let i = 0; i < BS; i++) for (let k = 0; k < K; k++) { const a = bb + i * K, j = (k + 1) % K; quad(I, a + k, a + j, a + K + k, a + K + j); }
  }
  // 노멀: 이웃 면 평균. 바깥을 보게 맞추는 건 셰이더(카메라 쪽 면만 보이므로 뒤집힌 것은 뒤집음)
  const nrm = (L) => { for (let i = 0; i < L.length; i += 3) { const [a, b, c] = [L[i] * 7, L[i + 1] * 7, L[i + 2] * 7], u = [0, 1, 2].map((k) => V[b + k] - V[a + k]), v = [0, 1, 2].map((k) => V[c + k] - V[a + k]), n3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const p of [a, b, c]) for (let k = 0; k < 3; k++) V[p + 3 + k] += n3[k]; } };
  nrm(I); nrm(lensI);
  for (let i = 0; i < V.length; i += 7) { const l = Math.hypot(V[i + 3], V[i + 4], V[i + 5]) || 1; V[i + 3] /= l; V[i + 4] /= l; V[i + 5] /= l; }
  // 머리통(깊이만): 고개를 돌리면 반대쪽 다리가 머리에 가리게
  const H = [], HI = [], a0 = 20, b0 = 14;
  for (let i = 0; i <= b0; i++) for (let j = 0; j < a0; j++) { const p = i / b0 * Math.PI, q = j / a0 * 6.2832; H.push(7.45 * Math.sin(p) * Math.cos(q), 1.4 + 9.2 * Math.cos(p), -4.6 + 7.8 * Math.sin(p) * Math.sin(q), 0, 0, 1, 0); }
  for (let i = 0; i < b0; i++) for (let j = 0; j < a0; j++) { const k = (j + 1) % a0; HI.push(i * a0 + j, i * a0 + k, (i + 1) * a0 + j, i * a0 + k, (i + 1) * a0 + k, (i + 1) * a0 + j); }
  const off = V.length / 7;
  return { v: new Float32Array(V.concat(H)), i: new Uint16Array(I.concat(lensI, HI.map((x) => x + off))), nFrame: I.length, nLens: lensI.length, nHead: HI.length };
}
// 얼굴에 지는 그림자를 그릴 때 쓰는 윤곽(cm, 렌즈 둘)
export const shadowShape = (kind = 'way') => [-1, 1].map((sd) => loop((SHAPE[kind] || SHAPE.way).out, 4).map(([x, y]) => [sd * (CX + x), CY + y - 0.55]));

export const VS_G = `attribute vec3 p;attribute vec3 n;attribute float m;uniform mat3 R;uniform float s;uniform vec3 t;uniform vec2 res;uniform float D;uniform float zr;uniform vec3 k;
varying vec3 vn;varying float vm;varying vec3 vp;varying vec2 vs;varying vec3 vw;
void main(){vec3 o=vec3(p.x*k.x,p.y,p.z);vec3 q=R*o*s;float f=D/(D-q.z);vec2 c=q.xy*f+t.xy+k.yz;vn=R*n;vm=m;vp=p;vw=normalize(vec3(-q.xy,D-q.z));vec2 u=vec2(c.x/res.x,c.y/res.y);vs=vec2(u.x,1.-u.y);gl_Position=vec4(u*2.-1.,-(q.z+t.z)/zr,1.);}`;
// env: 방 안에서 비치는 것(위 밝은 천장, 창문 하나, 옆 조명) — 테·렌즈 반사
export const FS_G = `precision highp float;varying vec3 vn;varying float vm;varying vec3 vp;varying vec2 vs;varying vec3 vw;uniform sampler2D base;uniform float amb;uniform vec2 px;uniform vec3 fcol;uniform float pat;uniform vec3 lt0;uniform vec3 lt1;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
// 호피: 칸마다 하나씩 찌그러진 고리
vec3 leo(vec2 q){vec2 i=floor(q),f=fract(q);float d=9.,an=0.;vec2 id=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),o=h2(i+g),r=g+.22+.56*o-f;float t=atan(r.y,r.x),l=length(r*vec2(1.,1.25))*(1.+.22*sin(t*3.+o.x*6.3));if(l<d){d=l;id=o;an=t;}}
float ring=smoothstep(.13,.18,d)*(1.-smoothstep(.29,.35,d))*smoothstep(-.95,-.6,sin(an*2.+id.y*6.3));vec3 c=mix(fcol,fcol*vec3(.5,.42,.36),1.-smoothstep(.1,.2,d));return mix(c,vec3(.03,.016,.01),ring);}
float box(vec2 q,vec2 c,vec2 h,float e){vec2 d=abs(q-c)-h;return (1.-smoothstep(-e,e,d.x))*(1.-smoothstep(-e,e,d.y));}
vec3 env(vec3 d,float r){float y=d.y;vec3 c=mix(vec3(.10,.10,.11),vec3(.34,.36,.39),smoothstep(-.5,.7,y));vec2 q=d.xy/(1.+max(d.z,0.)*.55);
float w=box(q,vec2(-.42,.46),vec2(.17,.2),.03+r)*(1.-.8*box(q,vec2(-.42,.46),vec2(.012,.3),.008+r))*(1.-.8*box(q,vec2(-.42,.46),vec2(.3,.012),.008+r));
c+=vec3(1.35,1.42,1.5)*w;c+=vec3(1.0,.95,.88)*box(q,vec2(.62,.2),vec2(.05,.42),.05+r)*.7;return c;}
void main(){vec3 n=normalize(vn),v=normalize(vw);if(dot(n,v)<0.)n=-n;float nv=max(dot(n,v),0.);vec3 r=reflect(-v,n);float F=.04+.96*pow(1.-nv,5.);
if(vm>1.5&&vm<2.5){float g=smoothstep(.0,4.2,vp.y);vec3 b=texture2D(base,vs+n.xy*px*3.).rgb;vec3 tint=mix(lt0,lt1,smoothstep(.05,.85,g));
float edge=smoothstep(.0,.35,nv);vec3 c=b*tint*edge+vec3(.012,.013,.015);c+=env(r,.035)*(F*.9+.13)*amb;gl_FragColor=vec4(c,1.);return;}
if(vm>.5&&vm<1.5){gl_FragColor=vec4((vec3(.32,.32,.33)+env(r,.1)*.9)*amb,1.);return;}
float dif=max(dot(n,normalize(vec3(-.35,.75,.6))),0.);vec3 bc=pat>.5&&pat<1.5?leo(vm>2.5?vp.zy*.95:vp.xy*.95):fcol;vec3 c=bc*(.6+dif*1.6)+env(r,.02)*(F+.035)*1.05;if(pat>1.5)c=fcol*(.35+dif*.5+env(r,.08)*1.35);
c*=amb;float a=1.;if(vm>2.5)a=smoothstep(-5.6,-2.6,vp.z);gl_FragColor=vec4(c,a);}`;
