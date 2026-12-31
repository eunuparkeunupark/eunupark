// 그림판의 점 계산(화면 없음): 점들을 짧은 글자로, 지우개로 선 자르기, 부딪힘 재기. 점 = [x0, y0, x1, y1, …], 1 = 확대 100% 의 1px, 저장은 0.5 단위.
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', IX = Object.fromEntries([...A].map((c, i) => [c, i]));
export const KIND = { pen: 0, mark: 1, line: 2, arrow: 3, rect: 4, oval: 5, text: 6 };
export function enc(p) { // 앞 점과의 차이를 5비트씩(가까운 점은 한 글자)
  let s = '', px = 0, py = 0;
  const put = (d) => { let v = d < 0 ? -d * 2 - 1 : d * 2; do { const b = v % 32; v = Math.floor(v / 32); s += A[v ? b + 32 : b]; } while (v); };
  for (let i = 0; i + 1 < p.length; i += 2) { const x = Math.round(p[i] * 2), y = Math.round(p[i + 1] * 2); put(x - px); put(y - py); px = x; py = y; }
  return s;
}
export function dec(s, max = 30000) {
  const o = []; let v = 0, m = 1, q = [0, 0], k = 0;
  for (let i = 0; i < s.length && o.length < max; i++) {
    const b = IX[s[i]]; if (b === undefined) return []; v += (b % 32) * m; if (b > 31) { m *= 32; if (m > 2 ** 40) return []; continue; }
    q[k] += v % 2 ? -(v + 1) / 2 : v / 2; if (Math.abs(q[k]) > 4e5) return []; o.push(q[k] / 2); k ^= 1; v = 0; m = 1;
  }
  if (o.length % 2) o.pop(); return o;
}
// 거의 곧은 곳의 점을 뺀다
export function thin(p, tol) {
  if (p.length < 6) return p.slice(); const o = [p[0], p[1]]; let ax = p[0], ay = p[1], n = 0;
  for (let i = 2; i < p.length - 2; i += 2) {
    const x = p[i], y = p[i + 1], bx = p[i + 2], by = p[i + 3], l = Math.hypot(bx - ax, by - ay);
    if (n < 5 && l && Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l < tol && (x - ax) * (bx - x) + (y - ay) * (by - y) > 0) { n++; continue; }
    o.push(x, y); ax = x; ay = y; n = 0;
  }
  o.push(p[p.length - 2], p[p.length - 1]); return o;
}
export function box(p, pad = 0) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a - pad, b - pad, c + pad, d + pad]; }
export const touch = (b, x, y, r) => x >= b[0] - r && x <= b[2] + r && y >= b[1] - r && y <= b[3] + r;
export const distSeg = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0; return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
export const distLine = (p, x, y) => { let d = p.length < 4 ? Math.hypot(x - p[0], y - p[1]) : 1e9; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, distSeg(x, y, p[i], p[i + 1], p[i + 2], p[i + 3])); return d; };
// 도형의 테두리(지우개·잡기)
export function outline(k, [ax, ay, bx = ax, by = ay]) {
  if (k === KIND.rect) return [ax, ay, bx, ay, bx, by, ax, by, ax, ay];
  if (k === KIND.oval) { const o = []; for (let i = 0; i <= 32; i++) { const t = (i / 32) * Math.PI * 2; o.push((ax + bx) / 2 + (Math.cos(t) * (bx - ax)) / 2, (ay + by) / 2 + (Math.sin(t) * (by - ay)) / 2); } return o; }
  return [ax, ay, bx, by];
}
// 지우개가 (ax,ay)→(bx,by) 로 지나간 자리(반지름 r)를 뺀 나머지 조각들. 안 닿았으면 null
export function cut(p, ax, ay, bx, by, r) {
  if (p.length < 4) return distSeg(p[0], p[1], ax, ay, bx, by) <= r ? [] : null;
  const step = Math.max(1, r / 3), out = []; let cur = [], hit = false;
  const add = (x, y) => { if (distSeg(x, y, ax, ay, bx, by) <= r) { hit = true; if (cur.length > 3) out.push(cur); cur = []; } else cur.push(x, y); };
  add(p[0], p[1]);
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [x, y, u, v] = [p[i], p[i + 1], p[i + 2], p[i + 3]], n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / step));
    const near = touch([Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)], (ax + bx) / 2, (ay + by) / 2, r + Math.hypot(bx - ax, by - ay));
    if (near) for (let j = 1; j < n; j++) add(x + ((u - x) * j) / n, y + ((v - y) * j) / n);
    add(u, v);
  }
  if (cur.length > 3) out.push(cur); return hit ? out : null;
}
