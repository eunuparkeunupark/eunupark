// 지렁이 게임(1~10명, 90초): 먹이를 먹으면 길어지고, 머리가 남의 몸이나 벽에 닿으면 터져서 먹이가 되고 처음 길이로 다시 태어난다. 끝났을 때 가장 긴 사람이 이긴다.
// 자리는 각자 계산해 DataChannel 'snp' 로 1초 15번 모두에게 보내고(js/snakeui.js), 부딪힌 것도 자기 화면에서 본 대로 'die' 로 알린다(늦게 온 자리에 억울하게 죽지 않게).
// 먹이·길이·다시 태어나기는 호스트만 정한다: move() 로 받은 머리 자리로 먹이를 먹이고, 죽은 몸을 먹이로 바꾼다. 로봇도 호스트가 움직인다.
import { L, B } from '../i18n.js';
export const V = 6.4, VB = 11, TURN = 4.6, N0 = 10; // 1초에 가는 칸, 빨리 달릴 때, 1초에 도는 각(라디안), 처음 길이(점수)
const T = { count: 3600, go: 90000, dead: 2200 };
export const SAFE = 1800; // 막 태어난 동안은 서로 안 부딪힘
const isBot = (u) => String(u).startsWith('bot:'), TAU = Math.PI * 2;
const live = (S) => S.order.filter((u) => !S.gone.includes(u));
export const size = (n) => 42 + Math.min(10, n) * 4; // 사람 수 → 땅 한 변
export const rad = (n) => 0.5 + Math.min(0.55, Math.sqrt(Math.max(0, n - N0)) * 0.032); // 점수 → 몸 반지름
export const len = (n) => 2.6 + (n - N0) * 0.17; // 점수 → 몸 길이
export const wrap = (a) => a - TAU * Math.round(a / TAU);
// 지나온 길에서 몸 길이만큼만 남긴다. path = [x,y,x,y,…] 앞이 머리
export function trim(path, want) {
  let d = 0; for (let i = 2; i < path.length; i += 2) { d += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]); if (d >= want) { path.length = i + 2; return; } }
}
// (x,y) 둘레 r 이 몸(path, 반지름 q)에 닿았나
export function touch(path, x, y, r) {
  for (let i = 0; i + 3 < path.length; i += 2) {
    const ax = path[i], ay = path[i + 1], bx = path[i + 2] - ax, by = path[i + 3] - ay, l = bx * bx + by * by, t = l ? Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / l)) : 0;
    if ((ax + bx * t - x) ** 2 + (ay + by * t - y) ** 2 < r * r) return true;
  }
  return path.length === 2 && (path[0] - x) ** 2 + (path[1] - y) ** 2 < r * r;
}
const grow = (p, x, y) => { if (Math.hypot(x - p.path[0], y - p.path[1]) > 0.3) { p.path.unshift(x, y); trim(p.path, len(p.n)); } };
function drop(S, x, y, v, rnd) { if (S.food.length >= 300) return; const c = (q) => Math.max(0.8, Math.min(S.w - 0.8, q)); S.food.push({ x: Math.round(c(x) * 4) / 4, y: Math.round(c(y) * 4) / 4, v, c: Math.floor(rnd() * 8) }); }
const seed = (S, ctx) => { const want = Math.round(S.w * S.w * 0.042); for (let k = 0; k < 12 && S.food.length < want; k++) drop(S, 1 + ctx.rnd() * (S.w - 2), 1 + ctx.rnd() * (S.w - 2), ctx.rnd() < 0.08 ? 4 : 1, ctx.rnd); };
// 태어날 자리: 다른 머리들과 가장 먼 곳, 땅 가운데를 봄
function spawn(S, u, ctx) {
  const p = S.p[u]; let best = null, bd = -1;
  for (let k = 0; k < 14; k++) { const x = 5 + ctx.rnd() * (S.w - 10), y = 5 + ctx.rnd() * (S.w - 10); let d = 99; for (const o of live(S)) if (o !== u && S.p[o].on) for (let i = 0; i < S.p[o].path.length; i += 6) d = Math.min(d, Math.hypot(S.p[o].path[i] - x, S.p[o].path[i + 1] - y)); if (d > bd) { bd = d; best = [x, y]; } }
  [p.x, p.y] = best; p.a = Math.atan2(S.w / 2 - p.y, S.w / 2 - p.x); p.n = N0; p.path = [p.x, p.y]; p.on = true; p.k++; p.born = p.at = ctx.now(); p.b = 0; p.sx = p.x; p.sy = p.y; p.sa = p.a;
}
function kill(S, u, by, ctx) {
  const p = S.p[u]; if (!p.on) return;
  p.on = false; p.back = ctx.now() + T.dead; const m = Math.floor(p.path.length / 2), k = Math.min(40, Math.max(4, Math.round(p.n * 0.22))), v = Math.max(1, Math.min(9, Math.round(p.n * 0.6 / k)));
  for (let i = 0; i < k; i++) { const j = Math.min(m - 1, Math.floor((i / k) * m)) * 2; drop(S, p.path[j] + (ctx.rnd() - 0.5) * 1.3, p.path[j + 1] + (ctx.rnd() - 0.5) * 1.3, v, ctx.rnd); }
  p.n = N0;
  if (by && by !== u && S.p[by]) S.p[by].kills++;
  S.ev = { k: (S.ev?.k || 0) + 1, u, by: by && by !== u ? by : null };
}
function eat(S, u) { const p = S.p[u], r = rad(p.n) + 0.75; for (let i = S.food.length - 1; i >= 0; i--) { const f = S.food[i]; if (Math.abs(f.x - p.x) < r && Math.abs(f.y - p.y) < r && Math.hypot(f.x - p.x, f.y - p.y) < r) { p.n += f.v; S.food.splice(i, 1); } } }
// 빨리 달리면 1초에 4씩 줄고 꼬리에 먹이를 흘린다
function burn(S, u, dt, ctx) { const p = S.p[u]; if (!p.b || p.n <= N0) { p.b = 0; return; } p.fuel = (p.fuel || 0) + dt * 4; while (p.fuel >= 1 && p.n > N0) { p.fuel--; p.n--; if (ctx.rnd() < 0.6) drop(S, p.path[p.path.length - 2], p.path[p.path.length - 1], 1, ctx.rnd); } }
// 호스트가 받은 머리 자리(k = 몇 번째 목숨): 너무 멀리 뛰면 갈 수 있는 만큼만
export function move(S, u, m, now) {
  const p = S.p && S.p[u]; if (!p || !p.on || S.ph !== 'go' || S.gone.includes(u) || +m.k !== p.k || ![m.x, m.y].every((v) => Number.isFinite(+v))) return;
  const max = VB * Math.min(1.5, (now - p.at) / 1000) * 1.3 + 1, dx = Math.max(0, Math.min(S.w, +m.x)) - p.x, dy = Math.max(0, Math.min(S.w, +m.y)) - p.y, d = Math.hypot(dx, dy), k = d > max ? max / d : 1;
  const c = Math.max(1, Math.ceil((d * k) / 0.8)), x0 = p.x, y0 = p.y; for (let i = 1; i <= c; i++) { p.x = x0 + (dx * k * i) / c; p.y = y0 + (dy * k * i) / c; eat(S, u); } grow(p, p.x, p.y); p.b = m.b ? 1 : 0; p.at = now;
}
// 로봇: 앞 일곱 방향 가운데 막히지 않고 먹이가 많은 쪽
function drive(S, u, dt, ctx) {
  const p = S.p[u], now = ctx.now(), r = rad(p.n), safe = now - p.born < SAFE, others = live(S).filter((o) => o !== u && S.p[o].on && now - S.p[o].born > SAFE); let best = p.a, bs = -1e9;
  for (const q of [0, -0.45, 0.45, -1, 1, -1.9, 1.9]) {
    const a = p.a + q; let s = -Math.abs(q) * 0.5;
    for (const d of [1.6, 3.2, 5.5]) { const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (x < 1.2 || y < 1.2 || x > S.w - 1.2 || y > S.w - 1.2) s -= 60 / d; else for (const o of others) if (touch(S.p[o].path, x, y, r + rad(S.p[o].n) + 0.5)) { s -= 60 / d; break; } }
    for (const f of S.food) { const fx = f.x - p.x, fy = f.y - p.y, d = Math.hypot(fx, fy); if (d < 11 && Math.abs(wrap(Math.atan2(fy, fx) - a)) < 0.35) s += f.v * 2 / (d + 1.5); }
    if (s > bs) { bs = s; best = a; }
  }
  p.a = wrap(p.a + Math.max(-TURN * 0.8 * dt, Math.min(TURN * 0.8 * dt, wrap(best - p.a)))); p.x += Math.cos(p.a) * V * 0.94 * dt; p.y += Math.sin(p.a) * V * 0.94 * dt; eat(S, u); grow(p, p.x, p.y);
  if (p.x < r * 0.6 || p.y < r * 0.6 || p.x > S.w - r * 0.6 || p.y > S.w - r * 0.6) { kill(S, u, null, ctx); return; }
  if (!safe) for (const o of others) if (touch(S.p[o].path, p.x, p.y, (r + rad(S.p[o].n)) * 0.85)) { kill(S, u, o, ctx); return; }
}
function finish(S) { S.ph = 'end'; const us = live(S), top = Math.max(0, ...us.map((u) => S.p[u].n)); S.over = top > N0 ? { win: us.filter((u) => S.p[u].n === top) } : { text: B('끝!', 'Time!') }; }
const b36 = (v) => Math.round(v).toString(36).padStart(2, '0');
export const foods = (s) => { const o = []; for (const [k, x, y, v, c] of String(s || '').matchAll(/([0-9a-z]{2})([0-9a-z]{2})(\d)(\d)/g)) o.push({ k, x: parseInt(x, 36) / 4, y: parseInt(y, 36) / 4, v: +v, c: +c }); return o; };
const n1 = (v) => Math.round(v * 10) / 10;
export default {
  key: 'snake', title: L('지렁이 게임', 'Snake Battle'), min: 1, max: 10,
  rules: L('먹이를 먹고 길어지세요. 머리가 남의 몸이나 벽에 닿으면 터져요. 끝났을 때 가장 긴 지렁이가 이겨요.', "Eat to grow. If your head hits another worm or the wall, you pop. The longest worm at the end wins."),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, gone: [], w: size(players.length), p: {}, food: [], ph: 'count', until: ctx.now() + T.count, at: ctx.now(), ev: null });
    for (const u of players) S.p[u] = { on: false, k: 0, n: N0, kills: 0, path: [0, 0] };
    for (const u of players) spawn(S, u, ctx); for (let i = 0; i < 30; i++) seed(S, ctx);
  },
  input(S, u, m, ctx) { if (m.a === 'die' && S.ph === 'go' && !S.over && S.p[u].on && m.k === S.p[u].k && !isBot(u)) kill(S, u, S.order.includes(m.by) ? m.by : null, ctx); },
  tick(S, ctx) {
    if (S.over) return false; const now = ctx.now();
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'go'; S.until = now + T.go; S.at = now; for (const u of S.order) S.p[u].at = S.p[u].born = now; return true; }
    const dt = Math.min(0.5, (now - S.at) / 1000); S.at = now;
    for (const u of live(S)) { const p = S.p[u]; if (!p.on) { if (now >= p.back) spawn(S, u, ctx); continue; } if (isBot(u)) for (let i = 0; i < 2 && p.on; i++) drive(S, u, dt / 2, ctx); else burn(S, u, dt, ctx); }
    seed(S, ctx); if (now >= S.until) finish(S);
    return true;
  },
  bot: () => null,
  leave(S, u, ctx) { if (!S.gone.includes(u)) { kill(S, u, null, ctx); S.gone.push(u); } if (!S.over && !live(S).some((x) => !isBot(x))) finish(S); },
  // p: uid → [길이, 살아 있음, 목숨 번호, 태어난 자리 x·y·각도, 태어난 지 ms, 잡은 수], f: 먹이를 여섯 글자씩(36진수 x×4 둘·y×4 둘·크기·색) 이은 글
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, w: S.w, ph: S.ph, left: Math.max(0, S.until - ctx.now()), ev: S.ev,
    p: Object.fromEntries(S.order.map((u) => { const p = S.p[u]; return [u, [p.n, p.on ? 1 : 0, p.k, n1(p.sx), n1(p.sy), +p.sa.toFixed(2), ctx.now() - p.born, p.kills]]; })),
    f: S.food.map((f) => b36(f.x * 4) + b36(f.y * 4) + f.v + f.c).join(''), b: Object.fromEntries(live(S).filter((u) => isBot(u) && S.p[u].on).map((u) => [u, [+S.p[u].x.toFixed(2), +S.p[u].y.toFixed(2)]])) }),
  status: () => '', isBot, badge: (s, u) => String(s.p[u]?.[0] ?? ''),
  view: () => '<div class="sk-slot"></div>',
};
