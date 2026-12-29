// 한 줄 탈출(2~10명): 두세 명씩 줄로 묶여 감옥 점프맵을 빠져나간다. 팀 모두가 문에 닿아야 도착, 여러 팀이면 먼저 나간 팀이 이긴다.
// 각자 브라우저가 자기 몸을 움직이고(js/ropeui.js, 자리는 DataChannel 'rpp') 줄은 양쪽이 저마다 자기 몫만큼 당겨진다: 땅에 선 사람이 버티면
// 떨어진 사람은 매달리고, 버틴 사람이 걸어가면 끌려 올라온다. 한 명이 죽으면 팀이 함께 마지막 깃발로. 맵은 판 id 로 정해져 모두 같다.
// 단위 1 = 한 칸, y 는 위가 +(발 자리).
import { L as tr, B } from '../i18n.js';
import { rng } from './iron.js';
export const DT = 1 / 60, ROPE = 4.2, BW = 0.8, BH = 0.95, MAX = 300000, COUNT = 5000, DEAD = -7;
const G = 40, RUN = 7.2, JUMP = 14.3;
export const isBot = (u) => String(u).startsWith('bot:');

// ── 맵: B 벽·땅(막힘), O 얇은 발판(위에서만), M 움직이는 발판, X 가시, Z 톱, D 문(발판 A·B 중 하나를 팀이 밟고 있으면 열림), F 깃발, end 나가는 문 ──
export function level(id) {
  const r = rng(id + 'rope'), L = { B: [], O: [], M: [], X: [], Z: [], D: [], F: [], way: [], tip: [] }; let x = -3, y = 0;
  const sp = (a, b) => a + r() * (b - a), way = (jump) => L.way.push([x + 0.6, y, jump ? 1 : 0]);
  const ground = (w) => { L.B.push({ x, y: -12, w, h: y + 12 }); x += w; }, flag = () => { ground(1.6); L.F.push({ x, y }); ground(2); };
  const part = {
    gaps(n) { for (let i = 0; i < n; i++) { ground(sp(2.6, 4)); L.way.push([x - 0.5, y, 0]); x += sp(2.6, 3.5); way(1); } ground(3); },
    stairs() { ground(2); for (let i = 0; i < 3; i++) { L.way.push([x - 0.4, y, 0]); x += sp(1.2, 1.9); y += 1.7; L.O.push({ x, y: y - 0.45, w: 2.6, h: 0.45 }); way(1); x += 2.6; } L.way.push([x - 0.4, y, 0]); x += 1.4; way(1); ground(4); },
    down() { L.way.push([x - 0.3, y, 0]); y = Math.max(0, y - 2.2); way(1); ground(3); if (y > 0) { L.way.push([x - 0.3, y, 0]); y = 0; way(1); ground(3); } },
    spikes() { ground(3); for (let i = 0; i < 2; i++) { L.X.push({ x, y, w: 1.7 }); L.way.push([x - 0.7, y, 0]); ground(1.7); way(1); ground(3.2); } },
    wall() { L.tip.push({ x: x + 3.4, y: y + 4.6, t: tr('친구 머리를 밟고 올라가요', "Climb on your friend's head") }); ground(6); L.way.push([x - 1.2, y, 0]); y += 3.2; way(1); ground(5.5); },
    gate() { L.tip.push({ x: x + 3.6, y: y + 3.4, t: tr('한 명이 밟고 있으면 열려요', 'Opens while someone stands on it') }); L.D.push({ x: x + 6, y, w: 0.7, h: 2.5, a: x + 4.2, b: x + 8.5 }); L.B.push({ x: x + 6, y: y + 2.5, w: 0.7, h: 12 }); ground(12); L.way.push([x - 0.5, y, 0]); },
    ferry() { ground(2.4); const w = 3, pit = 10.5; L.way.push([x - 0.5, y, 0]); L.M.push({ x: x + 0.5, y: y - 0.45, w, h: 0.45, ax: pit - w - 1, ay: 0, per: 6.4, ph: r() }); x += pit; way(1); ground(4); },
    lift() { ground(2.4); L.way.push([x - 0.5, y, 0]); L.M.push({ x: x + 0.5, y: y - 0.45, w: 3, h: 0.45, ax: 0, ay: 4.4, per: 5.6, ph: r() }); x += 4; y += 4.2; way(1); ground(4.5); },
    saws() { ground(2.6); for (let i = 0; i < 2; i++) { L.Z.push({ x: x + 1, y: y - 0.2, r: 0.85, ay: 2.9, per: 2.5, ph: r() }); L.way.push([x - 0.9, y, 0]); ground(4.6); } },
  };
  ground(6); L.way.push([0.6, 0, 0]); part.gaps(2); flag();
  const mid = ['stairs', 'gate', 'wall', 'ferry', 'saws', 'spikes', 'lift']; for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; }
  mid.forEach((k, i) => { part[k](); if (y > 3) part.down(); if (i % 2) part.gaps(1); if (i < mid.length - 1) flag(); });
  ground(4); L.end = { x: x + 1, y }; way(0); ground(6); L.way.push([L.end.x + 1, y, 0]); L.B.push({ x: x, y: -12, w: 2, h: 40 }, { x: -5, y: -12, w: 2, h: 40 }); L.len = L.end.x;
  return L;
}
export const wave = (o, t) => (1 - Math.cos((t / o.per + o.ph) * Math.PI * 2)) / 2;
export const mover = (o, t) => ({ x: o.x + o.ax * wave(o, t), y: o.y + o.ay * wave(o, t), w: o.w, h: o.h });
export const pressed = (D, ps) => ps.some((p) => Math.abs(p.y - D.y) < 0.3 && (Math.abs(p.x - D.a) < 0.75 || Math.abs(p.x - D.b) < 0.75));

export const body = (i) => ({ x: 0.4 - i * 1.1, y: 0, vx: 0, vy: 0, g: true, cp: -1, rc: 0, inn: 0, buf: 0, coy: 0, climb: 0, safe: 1, taut: false, ev: [], face: 1 });
export function spawn(p, L, i) { const f = p.cp < 0 ? { x: 0.8, y: 0 } : L.F[p.cp]; Object.assign(p, { x: f.x + 0.3 - i * 0.75, y: f.y + 0.02, vx: 0, vy: 0, g: false, buf: 0, safe: 1, taut: false }); }
const hitX = (p, b) => p.x + BW / 2 > b.x && p.x - BW / 2 < b.x + b.w, hitY = (p, b) => p.y + BH > b.y + 0.001 && p.y < b.y + b.h - 0.001;
function slideX(p, dx, solid) { p.x += dx; for (const b of solid) if (hitX(p, b) && hitY(p, b)) { if (dx > 0) p.x = b.x - BW / 2; else if (dx < 0) p.x = b.x + b.w + BW / 2; else continue; p.vx = 0; } }
function slideY(p, dy, solid, thin) {
  const y0 = p.y; p.y += dy; let on = null;
  for (const b of solid) if (hitX(p, b) && hitY(p, b)) { if (dy <= 0) { p.y = b.y + b.h; on = b; } else p.y = b.y - BH; p.vy = 0; }
  if (dy <= 0) for (const b of thin) { const top = b.y + b.h; if (hitX(p, b) && y0 >= top - 0.12 - (b.dy || 0) && p.y <= top) { p.y = top; p.vy = Math.min(0, p.vy); p.vy = 0; on = b; } }
  return on;
}
// inp { x -1~1, jump 새로 누름 }, near = 줄로 이어진 이웃 [{x,y,g}], mates = 팀 모두(머리를 밟을 수 있음), t = 출발 뒤 초
export function step(p, L, inp, near, mates, t) {
  if (p.buf > 0) p.buf -= DT; if (inp.jump) p.buf = 0.13; p.safe = Math.max(0, p.safe - DT); p.climb = Math.max(0, p.climb - DT);
  const X0 = p.x - 14, X1 = p.x + 14, by = (b) => b.x < X1 && b.x + b.w > X0, solid = L.B.filter(by);
  for (const d of L.D) if (by(d) && !pressed(d, [p, ...mates])) solid.push(d);
  const thin = L.O.filter(by); for (const m of L.M) if (by({ ...m, w: m.w + m.ax })) { const a = mover(m, t - DT), b = mover(m, t); thin.push({ ...b, dx: b.x - a.x, dy: b.y - a.y }); }
  for (const m of mates) if (p.vy <= 0.5) thin.push({ x: m.x - BW / 2, y: m.y, w: BW, h: BH, head: 1 });
  const acc = (p.g ? 62 : 34) * DT, want = inp.x * RUN; p.vx += Math.max(-acc, Math.min(acc, want - p.vx)); if (Math.abs(inp.x) > 0.2) p.face = Math.sign(inp.x);
  p.coy = p.g ? 0.09 : Math.max(0, p.coy - DT);
  if (p.buf > 0 && p.coy > 0) { p.vy = JUMP; p.buf = 0; p.coy = 0; p.g = false; p.ev.push('jump'); }
  else if (p.buf > 0 && p.taut && !p.climb && near.some((n) => n.g && n.y > p.y + 0.8)) { p.vy = 13; p.buf = 0; p.climb = 0.45; p.ev.push('climb'); } // 매달린 채 점프 = 줄을 당겨 오르기
  p.vy = Math.max(-21, p.vy - G * DT);
  slideX(p, p.vx * DT, solid); const was = p.g, vy = p.vy, on = slideY(p, p.vy * DT, solid, thin); p.g = !!on; if (on && !was && vy < -8) p.ev.push('land');
  if (on && on.dx) slideX(p, on.dx, solid); if (on && on.dy > 0) p.y = on.y + on.h;
  // 줄
  p.taut = false;
  for (const n of near) {
    const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy); if (d <= ROPE || d > ROPE * 5) continue; p.taut = true;
    const ux = dx / d, uy = dy / d, over = d - ROPE, sh = p.g && !n.g ? (over > 0.8 ? 0.5 : 0) : !p.g && n.g ? 1 : 0.5, m = Math.min(0.3, over * sh); if (!m) continue;
    const x0 = p.x; slideX(p, ux * m, solid); const held = Math.abs(ux * m) - Math.abs(p.x - x0), my = uy * m + (held > 0.001 && uy > -0.3 && !p.g ? held : 0), o2 = slideY(p, my, solid, my > 0 ? [] : thin); if (my > uy * m) p.vy = Math.max(p.vy, 0); // 벽에 붙어 매달리면 줄이 모서리를 넘어 위로 끌어 올림
     if (o2) p.g = true; else if (my > 0.02) p.g = false;
    const out = p.vx * ux + p.vy * uy; if (out < 0) { p.vx -= out * ux * sh; p.vy -= out * uy * sh; }
  }
  L.F.forEach((f, i) => { if (i > p.cp && p.x > f.x && Math.abs(p.y - f.y) < 4) { p.cp = i; p.ev.push('flag'); } });
  if (!p.inn && p.x > L.end.x) { p.inn = t; p.ev.push('in'); }
  if (p.safe <= 0 && !p.inn) {
    const X = L.X.some((s) => p.x + 0.22 > s.x && p.x - 0.22 < s.x + s.w && p.y < s.y + 0.42 && p.y > s.y - 0.5), Z = L.Z.some((s) => { const c = s.y + s.ay * wave(s, t); return Math.hypot(p.x - s.x, p.y + BH / 2 - c) < s.r + 0.33; });
    if (X || Z || p.y < DEAD) p.ev.push('die');
  }
}
// ── 사람 팀에 낀 로봇: 앞 사람이 간 길을 그대로 따라간다(가까우면 서서 버팀). 문에서는 반대쪽 발판으로 ──
export const follower = () => ({ tr: [], x: 0, y: 0, g: true, face: 1 });
export function followStep(f, h, L, i) {
  if (f.rc !== h.rc) { f.rc = h.rc; f.tr = []; f.x = h.x - 0.75 * i; f.y = h.y; f.go = null; }
  const last = f.tr[f.tr.length - 1]; if (!last || Math.hypot(last.x - h.x, last.y - h.y) > 0.06) f.tr.push({ x: h.x, y: h.y, g: h.g });
  const D = L.D.find((d) => Math.abs(h.y - d.y) < 0.3 && Math.abs(h.x - d.a) < 0.75 && f.x < d.b + 1);
  if (D && h.g) { f.hold = (f.hold || 0) + DT; if (f.hold > 0.35) f.go = D; } else f.hold = 0;
  if (f.go) { const w = f.go.b, d = w - f.x; f.x += Math.sign(d) * Math.min(Math.abs(d), 5.5 * DT); f.y = f.go.y; f.g = true; f.face = 1; if (h.x > f.go.b - 0.3 || Math.abs(h.x - f.x) > 7) { f.go = null; f.tr = [{ x: h.x, y: h.y, g: h.g }]; } return; }
  const far = Math.hypot(h.x - f.x, h.y - f.y); if (f.g && (far < 1.25 || (!h.g && h.y < f.y - 1.2))) return; // 앞 사람이 떨어지면 그 자리에서 버팀
  let m = (far > 3.4 ? 13 : 7.4) * DT; while (m > 0 && f.tr.length) { const q = f.tr[0], d = Math.hypot(q.x - f.x, q.y - f.y); if (d <= m) { if (Math.abs(q.x - f.x) > 0.01) f.face = Math.sign(q.x - f.x); f.x = q.x; f.y = q.y; f.g = q.g; f.tr.shift(); m -= d || 0.001; if (f.g && Math.hypot(h.x - f.x, h.y - f.y) < 1.25) break; } else { f.x += (q.x - f.x) / d * m; f.y += (q.y - f.y) / d * m; m = 0; } }
}
// ── 로봇만 있는 팀: 정해진 길을 시간대로 ──
export function ghost(id, k, L) {
  const r = rng(id + 'team' + k), seg = []; let t = 0.4; for (let i = 0; i < L.way.length - 1; i++) { const a = L.way[i], b = L.way[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = Math.max(0.12, len / 6.6), wait = r() * (b[2] ? 1.7 : 0.5) + (r() < 0.12 ? 2.5 : 0); seg.push({ t: t + wait, d, a, b }); t += wait + d; }
  return { seg, end: t };
}
export function ghostAt(Q, t) {
  let s = Q.seg[0]; for (const q of Q.seg) { if (q.t > t) break; s = q; } const k = Math.max(0, Math.min(1, (t - s.t) / s.d)), up = s.b[2] ? Math.sin(k * Math.PI) * 1.3 : 0;
  return { x: s.a[0] + (s.b[0] - s.a[0]) * k, y: s.a[1] + (s.b[1] - s.a[1]) * k + up, g: !up, face: 1 };
}

// 팀 나누기: 사람 먼저, 되도록 둘씩(홀수면 한 팀이 셋)
export function split(us) { const n = us.length, c = n <= 3 ? 1 : n === 6 || n === 9 ? n / 3 : Math.floor(n / 2), T = Array.from({ length: c }, () => []), a = [...us.filter((u) => !isBot(u)), ...us.filter(isBot)]; let i = 0; for (let k = 0; k < c; k++) { const z = Math.floor(n / c) + (k >= c - n % c ? 1 : 0); T[k] = a.slice(i, i + z); i += z; } return T; }
const live = (S) => S.order.filter((u) => !S.gone.includes(u));
const prog = (S, t) => Math.min(...t.filter((u) => !S.gone.includes(u) && (!isBot(u) || t.every(isBot))).map((u) => S.pos[u] || 0), 1e9);
export const rank = (s) => s.teams.map((t, i) => i).sort((a, b) => (s.fin[a] || 1e9) - (s.fin[b] || 1e9) || (s.prog[b] || 0) - (s.prog[a] || 0));
function finish(S) { S.ph = 'end'; S.prog = S.teams.map((t) => prog(S, t)); const k = rank(S)[0]; S.over = S.fin[k] ? { win: S.teams[k].slice(), t: B('탈출!', 'Escaped!') } : { text: B('아무도 탈출하지 못했어요', 'No one escaped') }; }
export default {
  key: 'rope', title: tr('한 줄 탈출', 'Rope Escape'), min: 2, max: 10,
  rules: tr('줄로 묶인 팀이 함께 감옥을 빠져나가요. 떨어진 친구는 버티고 걸어가서 끌어 올려요.', 'Break out of prison tied to your team. If a friend falls, hold on and walk to pull them up.'),
  init(S, players, ctx) {
    const teams = split(players); Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: teams.flat(), teams, gone: [], pos: {}, in: {}, fin: {}, ph: 'count', until: ctx.now() + COUNT, t0: 0, last: 0 });
    const L = level(S.id); S.len = L.len; S.gt = {}; teams.forEach((t, k) => { if (t.every(isBot)) S.gt[k] = Math.round((ghost(S.id, k, L).end + 0.5) * 1000); });
  },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'go' || m.r !== S.id || !S.order.includes(uid) || !Number.isFinite(m.v)) return;
    if (m.a === 'at') S.pos[uid] = Math.max(S.pos[uid] || 0, Math.min(S.len, m.v));
    else if (m.a === 'in' && !S.in[uid] && m.v > S.len / 9 * 1000 && m.v < ctx.now() - S.t0 + 2500) { S.in[uid] = Math.round(m.v); S.pos[uid] = S.len; }
  },
  tick(S, ctx) {
    if (S.over) return false; const now = ctx.now();
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'go'; S.t0 = S.until; S.until = S.t0 + MAX; return true; }
    let ch = false; S.teams.forEach((t, k) => {
      if (S.fin[k]) return; const hu = t.filter((u) => !isBot(u) && !S.gone.includes(u));
      if (S.gt[k]) { for (const u of t) S.pos[u] = S.len * Math.min(1, (now - S.t0) / S.gt[k]); if (now >= S.t0 + S.gt[k]) { S.fin[k] = S.gt[k]; ch = true; } } else if (hu.length && hu.every((u) => S.in[u])) { S.fin[k] = Math.max(...hu.map((u) => S.in[u])); S.last = now; S.first ||= now; ch = true; }
    });
    const wait = S.teams.some((t, k) => !S.fin[k] && t.some((u) => !isBot(u) && !S.gone.includes(u)));
    if ((!wait && now > S.last + 1600) || now >= S.until || (S.first && now > S.first + 60000)) { finish(S); return true; }
    return ch;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!S.over && !live(S).some((u) => !isBot(u))) finish(S); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, teams: S.teams, ph: S.ph, fin: S.fin, in: S.in, prog: S.teams.map((t) => Math.round(prog(S, t))), len: S.len, gone: S.gone, left: S.until - ctx.now() }),
  status: () => '', isBot, view: () => '<div class="rp-slot"></div>',
};
