// 땅따먹기(1~10명, 75초): 40×40 칸 땅을 돌아다니면 지나간 자리가 내 색이 된다(남의 색도 덮음). 내 색으로 빙 둘러 막으면 그 안이 통째로 내 땅.
// 시간이 끝났을 때 땅이 가장 넓은 사람이 이긴다. 자리는 각자 계산해 DataChannel 'ldp' 로 모두에게 1초 12번 보내고(js/landui.js),
// 땅(누가 어느 칸)은 호스트만 정한다: move() 로 받은 자리까지 칠하고, 0.2초마다 가둔 땅을 채워 공개 상태에 실어 보낸다. 로봇도 호스트가 움직인다.
import { L, B } from '../i18n.js';
export const N = 40, V = 8.4, R = 1.15; // 한 변 칸 수, 1초에 가는 칸, 칠하는 반지름
const T = { count: 3600, go: 75000 };
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.order.filter((u) => !S.gone.includes(u));
const cl = (v) => Math.max(0.6, Math.min(N - 0.6, v));
// (x,y) 둘레를 색 c 로. g[y*N+x], 0 = 빈 땅
export function paint(g, x, y, c, r = R) {
  let hit = false;
  for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(N - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, x + r); i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r && g[j * N + i] !== c) { g[j * N + i] = c; hit = true; }
  return hit;
}
export function line(g, x0, y0, x1, y1, c) { const k = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5)); let h = false; for (let i = 1; i <= k; i++) h = paint(g, x0 + (x1 - x0) * i / k, y0 + (y1 - y0) * i / k, c) || h; return h; }
// 색 c 로 막힌 안쪽(가장자리에서 c 가 아닌 칸만 밟고 못 가는 칸)을 모두 c 로. 채운 칸 수를 돌려준다
export function enclose(g, c) {
  const out = new Uint8Array(N * N), q = []; const go = (i) => { if (!out[i] && g[i] !== c) { out[i] = 1; q.push(i); } };
  for (let i = 0; i < N; i++) { go(i); go((N - 1) * N + i); go(i * N); go(i * N + N - 1); }
  while (q.length) { const i = q.pop(), x = i % N; if (x) go(i - 1); if (x < N - 1) go(i + 1); if (i >= N) go(i - N); if (i < N * (N - 1)) go(i + N); }
  let n = 0; for (let i = 0; i < N * N; i++) if (!out[i] && g[i] !== c) { g[i] = c; n++; }
  return n;
}
export const count = (g, n) => { const a = new Array(n + 1).fill(0); for (const c of g) a[c]++; return a; };
// 같은 색이 이어진 길이로 줄여 보낸다: 'a12b3…'(a = 빈 땅, b = 첫 사람)
export function pack(g) { let s = '', i = 0; while (i < g.length) { let j = i; while (j < g.length && g[j] === g[i]) j++; s += String.fromCharCode(97 + g[i]) + (j - i); i = j; } return s; }
export function unpack(s) { const g = new Uint8Array(N * N); let i = 0; for (const [, c, n] of String(s).matchAll(/([a-k])(\d{1,4})/g)) { g.fill(c.charCodeAt(0) - 97, i, i + +n); i += +n; } return g; }
export const spot = (i, n) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return { x: N / 2 + Math.cos(a) * N * 0.34, y: N / 2 + Math.sin(a) * N * 0.34 }; };
// 호스트가 받은 자리: 너무 멀리 뛰면 갈 수 있는 만큼만
export function move(S, uid, x, y, now) {
  const p = S.p && S.p[uid], c = S.order.indexOf(uid) + 1; if (!p || !c || S.ph !== 'go' || S.gone.includes(uid) || !Number.isFinite(+x) || !Number.isFinite(+y)) return;
  const max = V * Math.min(1.5, (now - p.at) / 1000) * 1.35 + 0.8, dx = cl(+x) - p.x, dy = cl(+y) - p.y, d = Math.hypot(dx, dy), k = d > max ? max / d : 1, nx = p.x + dx * k, ny = p.y + dy * k;
  if (d > 0.01 && line(S.g, p.x, p.y, nx, ny, c)) S.dirty[c] = 1; p.x = nx; p.y = ny; p.at = now;
}
// 로봇: 내 땅이 아닌 칸이 많은 네모를 골라 테두리를 한 바퀴 돈다
function plan(S, u, c, rnd) {
  const p = S.p[u]; let best = null, bs = -1;
  for (let t = 0; t < 7; t++) {
    const w = 4 + rnd() * 9, h = 4 + rnd() * 9, sx = rnd() < 0.5 ? 1 : -1, sy = rnd() < 0.5 ? 1 : -1, x1 = cl(p.x + sx * w), y1 = cl(p.y + sy * h); let n = 0;
    for (let y = Math.floor(Math.min(p.y, y1)); y < Math.max(p.y, y1); y++) for (let x = Math.floor(Math.min(p.x, x1)); x < Math.max(p.x, x1); x++) if (S.g[y * N + x] !== c) n++;
    const s = n / (Math.abs(x1 - p.x) + Math.abs(y1 - p.y) + 3); if (s > bs) { bs = s; best = [[x1, p.y], [x1, y1], [p.x, y1], [p.x, p.y]]; }
  }
  if (rnd() < 0.35 || bs < 0.4) { const a = [cl(rnd() * N), cl(rnd() * N)]; return [a]; }
  return best;
}
function drive(S, u, dt, ctx) {
  const c = S.order.indexOf(u) + 1, p = S.p[u]; let left = V * 0.86 * dt;
  for (let k = 0; k < 6 && left > 0.01; k++) {
    if (!p.path || !p.path.length) p.path = plan(S, u, c, ctx.rnd);
    const [x, y] = p.path[0], d = Math.hypot(x - p.x, y - p.y), q = Math.min(1, left / Math.max(d, 1e-6)), nx = p.x + (x - p.x) * q, ny = p.y + (y - p.y) * q;
    if (line(S.g, p.x, p.y, nx, ny, c)) S.dirty[c] = 1; p.x = nx; p.y = ny; left -= d * q; if (q >= 1) p.path.shift();
  }
}
function finish(S) { S.ph = 'end'; const a = count(S.g, S.order.length), us = live(S), top = Math.max(0, ...us.map((u) => a[S.order.indexOf(u) + 1])); S.over = top ? { win: us.filter((u) => a[S.order.indexOf(u) + 1] === top) } : { text: B('끝!', 'Time!') }; }
export default {
  key: 'land', title: L('땅따먹기', 'Land Grab'), min: 1, max: 10,
  rules: L('움직이면 땅이 내 색이 돼요. 빙 둘러 막으면 안쪽도 내 땅! 가장 넓은 사람이 이겨요.', 'Move to paint the ground your color. Circle an area to claim it all. The most land wins.'),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, gone: [], g: new Uint8Array(N * N), p: {}, dirty: {}, ph: 'count', until: ctx.now() + T.count, at: ctx.now() });
    players.forEach((u, i) => { const q = spot(i, players.length); S.p[u] = { ...q, at: ctx.now() }; paint(S.g, q.x, q.y, i + 1, 2.3); });
  },
  input() {},
  tick(S, ctx) {
    if (S.over) return false; const now = ctx.now();
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'go'; S.until = now + T.go; S.at = now; for (const u of S.order) S.p[u].at = now; return true; }
    const dt = Math.min(0.5, (now - S.at) / 1000); S.at = now;
    for (const u of live(S)) if (isBot(u)) drive(S, u, dt, ctx);
    for (const c of Object.keys(S.dirty)) enclose(S.g, +c); S.dirty = {};
    if (now >= S.until) finish(S);
    return true;
  },
  bot: () => null,
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!S.over && !live(S).some((u) => !isBot(u))) finish(S); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: Math.max(0, S.until - ctx.now()), g: pack(S.g), b: Object.fromEntries(live(S).filter(isBot).map((u) => [u, [+S.p[u].x.toFixed(2), +S.p[u].y.toFixed(2)]])) }),
  status: () => '', isBot,
  view: () => '<div class="ld-slot"></div>',
};
