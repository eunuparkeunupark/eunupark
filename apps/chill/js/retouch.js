// 얼굴 보정(프리미엄): 눈·얼굴·턱·코·입술 크기(-100 작게 ~ 0 그대로 ~ 100 크게)와 블러셔·입술 색·다크서클(0~100). beauty.js 가 씀.
// 모양은 영상을 살짝 당기고 미는 일(op) 여섯 개의 합: 나온 화면의 점 p 는 원래 영상의 p + offset(p) 에서 가져온다.
//   op = [cx, cy, rx, ry, kx, ky, 종류]. 종류 0 = 둥근 자리 안쪽만(눈·코·입), 1 = 얼굴 전체에서 바깥으로 갈수록 0, 2 = 1 중에서 아래쪽만(턱)
// GLSL(WARP)과 JS(offsetAt)가 같은 계산이어야 한다: JS 는 얼굴 점을 옮겨 필터(안경·수염·마스크)가 바뀐 얼굴에 맞게 한다.
import { L } from './i18n.js';
export const RT = [ // [저장 이름, 화면 이름, 가장 작은 값]
  ['eye', L('눈 크기', 'Eye size'), -100], ['face', L('얼굴 크기', 'Face size'), -100], ['jaw', L('턱 크기', 'Chin size'), -100], ['nose', L('코 크기', 'Nose size'), -100], ['lips', L('입술 크기', 'Lip size'), -100], ['blush', L('블러셔', 'Blush'), 0], ['lip', L('입술 색', 'Lip color'), 0], ['dark', L('다크서클', 'Dark circles'), 0],
];
export const cleanRt = (o) => Object.fromEntries(RT.map(([k, , lo]) => [k, Math.max(lo, Math.min(100, Math.round(+(o && o[k]) || 0)))]));
// 예전에 저장한 값(0~100, 얼굴·턱·코는 클수록 작아짐)을 지금 뜻으로
export const oldRt = (o) => { const r = cleanRt(o); for (const k of ['face', 'jaw', 'nose']) r[k] = -r[k] || 0; return r; };
export const NOPS = 6;
export const WARP = `uniform vec4 wa[${NOPS}];uniform vec3 wk[${NOPS}];uniform vec2 wr;uniform vec2 ws;
vec2 wsrc(vec2 uv){vec2 p=uv*ws,o=vec2(0.);for(int i=0;i<${NOPS};i++){vec4 a=wa[i];vec3 k=wk[i];vec2 e=p-a.xy,q=vec2(e.x*wr.x+e.y*wr.y,e.y*wr.x-e.x*wr.y)/a.zw;float d=dot(q,q),f;
if(k.z<.5){f=max(0.,1.-d);f*=f;}else{f=1.-smoothstep(.85,1.9,sqrt(d));if(k.z>1.5)f*=smoothstep(0.,.9,q.y);}
vec2 r=q*a.zw*k.xy*f;o+=vec2(r.x*wr.x-r.y*wr.y,r.y*wr.x+r.x*wr.y);}return (p+o)/ws;}`;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function offsetAt(W, x, y) {
  const [c, s] = W.r; let ox = 0, oy = 0;
  for (const [cx, cy, rx, ry, kx, ky, t] of W.ops) {
    const ex = x - cx, ey = y - cy, qx = (ex * c + ey * s) / rx, qy = (ey * c - ex * s) / ry, d = qx * qx + qy * qy;
    let f; if (t < 0.5) { f = Math.max(0, 1 - d); f *= f; } else { f = 1 - sm(0.85, 1.9, Math.sqrt(d)); if (t > 1.5) f *= sm(0, 0.9, qy); }
    const u = qx * rx * kx * f, v = qy * ry * ky * f; ox += u * c - v * s; oy += v * c + u * s;
  }
  return [ox, oy];
}
// 원래 영상의 점이 바뀐 화면에서 어디로 가는지(offset 을 거꾸로, 몇 번 되풀이)
export function moveTo(W, x, y) { let a = x, b = y; for (let i = 0; i < 12; i++) { const [u, v] = offsetAt(W, a, b); a = x - u; b = y - v; } return [a, b]; }

// 얼굴 점(px, y 아래) + 세기(-100~100) → op 들. 자리에서 당겨 오는 비율이 음수면 커지고 양수면 작아진다. front = 얼굴이 카메라를 보는 정도(1 정면), k = 0~1 켜고 끌 때 부드럽게
export function warpOf(P, rt, front, k = 1) {
  const m = (...i) => { const a = i.map(P); return [a.reduce((s, q) => s + q.x, 0) / a.length, a.reduce((s, q) => s + q.y, 0) / a.length]; };
  const d = (a, b) => Math.hypot(P(a).x - P(b).x, P(a).y - P(b).y);
  const A = P(33), B = P(263), l = Math.hypot(B.x - A.x, B.y - A.y) || 1, r = [(B.x - A.x) / l, (B.y - A.y) / l];
  const v = (n) => (rt[n] || 0) / 100 * k, f = sm(0.45, 0.85, front); // 코는 옆모습이면 뒤 배경이 딸려 오므로 줄임
  const e1 = d(33, 133), e2 = d(263, 362), em = Math.max(e1, e2), hh = d(10, 152) / 2, hw = Math.max(d(234, 454) / 2, hh * 0.72);
  const eye = (w, ...i) => { const [x, y] = m(...i), R = Math.max(w, em * 0.6) * 1.15; return [x, y, R, R, -0.3 * v('eye'), -0.3 * v('eye'), 0]; };
  const [nx, ny] = m(4, 98, 327), nw = Math.max(d(129, 358) / 2, hh * 0.12), [mx, my] = m(0, 17, 61, 291), mw = Math.max(d(61, 291), hh * 0.4), [fx, fy] = m(10, 152, 234, 454);
  return { r, ops: [
    eye(e1, 33, 133, 159, 145), eye(e2, 263, 362, 386, 374),
    [nx, ny, nw * 2.3, hh * 0.52, -0.34 * v('nose') * f, (v('nose') > 0 ? -0.24 : -0.12) * v('nose') * f, 0],
    [mx, my, mw * 0.95, mw * 0.7, -0.14 * v('lips'), -0.3 * v('lips'), 0],
    [fx, fy, hw, hh, -0.12 * v('face'), -0.1 * v('face'), 1],
    [fx, fy, hw, hh, -0.17 * v('jaw'), -0.03 * v('jaw'), 2],
  ] };
}

// 화장 자리 그림(표준 얼굴 UV): R 볼, G 입술, B 눈 밑. tp(i) = 점의 텍스처 px, S = 크기
export function paintMakeup(tp, S) {
  const mk = (n) => { const o = document.createElement('canvas'); o.width = o.height = n; return o; };
  const o = mk(S), c = o.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, S, S); c.globalCompositeOperation = 'lighter';
  const spot = (x, y, rx, ry, rot, col, mid) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(0.45, `rgba(${col},${mid})`); g.addColorStop(0.75, `rgba(${col},${mid * 0.3})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
  const w = tp(454).x - tp(234).x;
  for (const [a, b, sd, lo, hi] of [[50, 123, 1, 145, 119], [280, 352, -1, 374, 348]]) {
    const p = tp(a), q = tp(b), e = tp(lo), u = tp(hi);
    spot(p.x * 0.72 + q.x * 0.28, p.y * 0.78 + q.y * 0.22, w * 0.2, w * 0.13, -0.35 * sd, '255,0,0', 0.6); // 볼: 광대 쪽으로 살짝 올라감
    spot((e.x + u.x) / 2, e.y + (u.y - e.y) * 0.62, w * 0.125, Math.abs(u.y - e.y) * 0.62, 0.12 * sd, '0,0,255', 0.7); // 눈 밑
  }
  // 입술: 바깥 선에서 안쪽 선을 뺌. 작게 그려 키우면 가장자리가 부드러움
  const s = mk(S / 4), t = s.getContext('2d'); t.scale(0.25, 0.25);
  const path = (l) => { t.beginPath(); l.forEach((i, n) => { const p = tp(i); t[n ? 'lineTo' : 'moveTo'](p.x, p.y); }); t.closePath(); };
  t.fillStyle = '#0f0'; path([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]); t.fill();
  t.globalCompositeOperation = 'destination-out'; path([78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]); t.fill();
  c.imageSmoothingQuality = 'high'; c.drawImage(s, 0, 0, S, S);
  return o;
}
