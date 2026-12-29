// 철인 3종(1~10명): 달리기(허들·물웅덩이) → 수영(산호 사이로·해파리) → 자전거(바위·통나무·점프대) → 마지막 스퍼트(연타)를 쉬지 않고 이어서.
// 조작은 버튼 하나(화면 아래를 누르기). 각자 브라우저가 자기 선수를 직접 움직이고(js/ironui.js) 자리는 DataChannel 'irp' 로, 도착 기록만 호스트에게 'fin'.
// 코스는 판 id 로 정해져 모두 같고, 물리(step)는 1/60초 고정 걸음이라 로봇은 어느 기기에서 돌려도 똑같이 달린다.
// 단위: 1 = 약 0.8m, y 는 위가 +(땅·수면이 0). 다음 구간으로 넘어가는 자리는 END.
import { L, B } from '../i18n.js';
export const END = [190, 320, 600, 662]; // 달리기·수영·자전거·스퍼트가 끝나는 x
export const FIN = END[3], DT = 1 / 60, MAX = 150000, COUNT = 5500, FLOOR = -5.3;
export const SEG = [L('달리기', 'Run'), L('수영', 'Swim'), L('자전거', 'Bike'), L('마지막 스퍼트', 'Final sprint')];
const V = [9, 6.4, 14.5], J = [10.6, 4.1, 10.2], G = 27;
const isBot = (u) => String(u).startsWith('bot:');
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0 || 1; };
export function rng(s) { let x = hash(s); return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }

// ── 코스: k = 종류, x = 앞쪽 자리, w = 길이, h = 높이 ──
export function course(id) {
  const r = rng(id + 'c'), o = [], span = (a, b) => a + r() * (b - a);
  for (let x = 24, i = 0; x < END[0] - 14; i++) { // 뒤로 갈수록 촘촘하고 어려운 것
    const q = r(), hard = x / END[0];
    if (i > 1 && q < 0.26) { const w = span(2.6, 3.8); o.push({ k: 'mud', x, w }); x += w; } else if (q < 0.4 + hard * 0.3 && i > 1) o.push({ k: 'hurdle', x, h: 1.45, w: 0.3 }); else o.push({ k: 'hurdle', x, h: 1, w: 0.3 });
    if (r() < 0.3) o.push({ k: 'ring', x: x + 0.1, y: span(2.9, 3.3) });
    x += span(11.5, 15.5) - hard * 2.5;
  }
  let gy = -2.5;
  for (let x = END[0] + 15, i = 0; x < END[1] - 9; i++) {
    if (i % 4 === 3) { o.push({ k: 'jelly', x, y: span(-4, -1.8), w: 0 }); if (r() < 0.6) o.push({ k: 'ring', x: x + 4.6, y: span(-4, -1.6) }); } else { gy = Math.max(-4.1, Math.min(-1.7, gy + span(-1.9, 1.9))); o.push({ k: 'gate', x, y: gy, g: 2.5, w: 1.1 }); if (r() < 0.35) o.push({ k: 'ring', x: x + 0.55, y: gy }); }
    x += span(9, 11);
  }
  for (let x = END[1] + 26, i = 0; x < END[2] - 20; i++) {
    const q = r();
    if (i % 4 === 2) { o.push({ k: 'ramp', x, w: 3.2, h: 1.5 }, { k: 'pit', x: x + 4.2, w: 6.5 }, { k: 'ring', x: x + 7.6, y: 4.5 }); x += 13; } else if (q < 0.42) o.push({ k: 'rock', x, h: 0.95, w: 1.1 }); else if (q < 0.75) o.push({ k: 'log', x, h: 1.4, w: 1.2 }); else { const w = span(3.6, 5); o.push({ k: 'pit', x, w }); x += w; }
    x += span(17, 23);
  }
  return o.sort((a, b) => a.x - b.x);
}

// ── 선수 하나 ──
export const runner = () => ({ x: 0, y: 0, vx: 0, vy: 0, on: true, dj: false, seg: 0, stun: 0, boost: 0, buf: 0, t: 0, i: 0, done: 0, hits: 0, ev: [], gone: {} });
const segOf = (x) => (x < END[0] ? 0 : x < END[1] ? 1 : x < END[2] ? 2 : 3);
export const jellyY = (o, t) => o.y + Math.sin(t * 1.6 + o.x) * 0.6;
function hit(R, o, i, kind) { R.gone[i] = R.t; R.hits++; R.boost = 0; R.stun = kind === 'pit' ? 0.85 : 0.6; R.vx = Math.min(R.vx, 2.6); R.ev.push(kind); }
// tap = 이번 걸음에 새로 누름, hold = 누르고 있음. 일어난 일은 R.ev 에(소리·입자)
export function step(R, C, tap, hold) {
  const dt = DT; R.t += dt;
  if (R.done) { R.vx = Math.max(0, R.vx - 9 * dt); R.x += R.vx * dt; R.vy -= G * dt; R.y = Math.max(0, R.y + R.vy * dt); R.on = R.y <= 0; if (R.on) R.vy = tap ? 8 : 0; return; }
  const s = R.seg; R.stun = Math.max(0, R.stun - dt); R.boost = Math.max(0, R.boost - dt);
  if (tap) R.buf = 0.13; else R.buf = Math.max(0, R.buf - dt);
  if (s === 3) {
    if (tap) { R.vx = Math.min(14.5, R.vx + 1.7); R.ev.push('dash'); }
    R.vx = Math.max(4.2, R.vx - 5 * dt);
  } else {
    const goal = V[s] * (R.stun > 0 ? 0.28 : R.boost > 0 ? 1.32 : 1), up = (R.boost > 0 ? 26 : 10) * dt;
    R.vx += Math.max(-34 * dt, Math.min(up, goal - R.vx));
  }
  const x0 = R.x; R.x += R.vx * dt;
  if (s === 1) {
    if (tap) { R.vy = J[1]; R.ev.push('stroke'); }
    R.vy = Math.max(-5.2, R.vy - 9.6 * dt); R.y += R.vy * dt;
    if (R.y > -0.6 && R.vy > 0) { R.y = Math.min(R.y, -0.55); R.vy = Math.min(R.vy, 0.4); } // 수면 위로는 못 나감
    if (R.y > 0) R.y = 0;
    if (R.y < FLOOR) { R.y = FLOOR; R.vy = 0; }
  } else {
    if (R.buf > 0 && s !== 3) {
      if (R.on) { R.vy = J[s]; R.on = false; R.dj = true; R.buf = 0; R.ev.push('jump'); } else if (R.dj && tap) { R.vy = J[s] * 0.82; R.dj = false; R.buf = 0; R.ev.push('jump2'); }
    }
    if (!R.on) {
      R.vy -= (hold && R.vy > 0 ? G * 0.78 : G) * dt; R.y += R.vy * dt;
      if (R.y <= 0) { R.y = 0; R.vy = 0; R.on = true; R.dj = false; R.ev.push('land'); }
    }
  }
  // 물건: 지나온 것은 넘기고 가까운 것만
  while (R.i < C.length && C[R.i].x + 12 < R.x) R.i++;
  for (let i = R.i; i < C.length && C[i].x < R.x + 3; i++) {
    const o = C[i]; if (R.gone[i] != null || segOf(o.x) !== s) continue;
    const d = R.x - o.x;
    if (o.k === 'ring') { if (Math.abs(d) < 0.8 && Math.abs(R.y + (s === 1 ? 0 : 1) - o.y) < 1.15) { R.gone[i] = R.t; R.boost = 1.1; R.ev.push('ring'); } }
    else if (o.k === 'gate') { if (d > -0.7 && d < o.w + 0.4 && Math.abs(R.y - o.y) > o.g / 2 - 0.3) { hit(R, o, i, 'gate'); R.vy = R.y < o.y ? 3.6 : -2.2; } }
    else if (o.k === 'jelly') { if (Math.hypot(d, R.y - jellyY(o, R.t)) < 0.95) hit(R, o, i, 'jelly'); }
    else if (o.k === 'ramp') { if (R.on && d >= 0 && x0 < o.x + o.w) { R.y = 0; R.ramp = i; if (R.x >= o.x + o.w - 0.3) { R.y = o.h; R.vy = 12.2; R.on = false; R.dj = true; R.gone[i] = R.t; R.ev.push('ramp'); } } }
    else if (o.k === 'mud') { if (d > 0 && d < o.w && R.y < 0.05) { if (R.vx > 4) R.ev.push('mud'); R.vx = Math.min(R.vx, 4); } }
    else if (o.k === 'pit') { if (d > 0.3 && d < o.w - 0.3 && R.y < 0.05) { hit(R, o, i, 'pit'); R.vy = 6; R.on = false; R.dj = false; } }
    else if (d > -0.55 && d < o.w + 0.25 && R.y < o.h - 0.12) hit(R, o, i, o.k);
  }
  // 구간 넘어가기
  const n = segOf(R.x);
  if (n !== s) { R.seg = n; R.ev.push('seg'); R.stun = 0; if (n === 1) { R.y = Math.max(R.y, 0); R.vy = 1; R.on = false; R.y = Math.min(R.y, 0); R.vy = -4; } else if (n === 2) { R.y = 0; R.vy = 7.5; R.on = false; R.dj = false; R.vx = 8; } else if (n === 3) { R.vx = Math.min(R.vx, 9); } }
  if (R.x >= FIN) { R.done = Math.round((R.t - (R.x - FIN) / Math.max(1, R.vx)) * 1000); R.ev.push('fin'); }
}
// 보이는 높이: 점프대 위에서는 비탈을 따라
export const rampY = (x, C) => { for (const o of C) if (o.k === 'ramp' && x >= o.x && x < o.x + o.w) return ((x - o.x) / o.w) * o.h; return 0; };

// ── 로봇: 물건마다 실수할지 미리 정해 두고, 제때 누른다 ──
export function botOf(id, uid) { const r = rng(id + uid), skill = 0.72 + r() * 0.2; return { R: runner(), miss: Array.from({ length: 80 }, () => r() > skill), lag: Array.from({ length: 80 }, () => r()), tap: 0, rate: 0.17 + r() * 0.06 }; }
export function botStep(B, C) {
  const R = B.R; let tap = false; B.tap -= DT;
  if (!R.done && B.tap <= 0) {
    if (R.seg === 3) { tap = true; B.tap = B.rate; } else if (R.seg === 1) {
      let k = R.i; while (k < C.length && (C[k].x + 1.6 < R.x || (C[k].k !== 'gate' && C[k].k !== 'jelly'))) k++;
      const o = C[k], near = o && o.x - R.x < 9; let y = near ? (o.k === 'gate' ? o.y : o.y < -2.9 ? -1.3 : -4.4) : -2.6; if (near && B.miss[k % 80]) y += 1.5;
      if (R.y < y - 0.25) { tap = true; B.tap = 0.16; }
    } else if (R.on) for (let k = R.i; k < C.length && C[k].x < R.x + 8; k++) {
      const o = C[k]; if (o.k === 'ring' || o.k === 'ramp' || C[k].x + 0.2 < R.x) continue;
      const lead = o.k === 'mud' || o.k === 'pit' ? 0.7 : R.vx * 0.3 - B.lag[k % 80] * 0.6;
      if (o.x - R.x < lead && !B.miss[k % 80]) { tap = true; B.tap = 0.3; } break;
    } else if (R.dj && R.vy < -4) for (let k = R.i; k < C.length && C[k].x < R.x + 4; k++) if ((C[k].k === 'mud' || C[k].k === 'pit') && C[k].x + C[k].w > R.x + R.vx * 0.12 && !B.miss[k % 80]) { tap = true; B.tap = 0.3; break; }
  }
  step(R, C, tap, true);
}
const botTime = (id, uid) => { const B = botOf(id, uid), C = course(id); for (let i = 0; i < 12000 && !B.R.done; i++) botStep(B, C); return B.R.done || MAX; };

const live = (S) => S.order.filter((u) => !S.gone.includes(u));
export const rank = (s) => s.order.slice().sort((a, b) => (s.fin[a] || 1e9) - (s.fin[b] || 1e9) || (s.pos[b] || 0) - (s.pos[a] || 0));
function finish(S) {
  S.ph = 'end'; const top = rank(S)[0], t = S.fin[top];
  S.over = t ? { win: S.order.filter((u) => S.fin[u] === t) } : { text: B('완주한 사람이 없어요', 'No one finished') };
}
export default {
  key: 'iron', title: L('철인 3종', 'Triathlon'), min: 1, max: 10,
  rules: L('달리기 → 수영 → 자전거 → 스퍼트. 화면 아래를 누르면 뛰어올라요.', 'Run → swim → bike → sprint. Tap the bottom of the screen to jump.'),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, gone: [], fin: {}, pos: {}, ph: 'count', until: ctx.now() + COUNT, t0: 0, last: 0 });
    S.bt = {}; for (const u of players) if (isBot(u)) S.bt[u] = botTime(S.id, u);
  },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'race' || m.r !== S.id || !S.order.includes(uid)) return;
    if (m.a === 'at' && Number.isFinite(m.v)) S.pos[uid] = Math.max(S.pos[uid] || 0, Math.min(FIN, m.v));
    else if (m.a === 'fin' && !S.fin[uid] && m.v > 38000 && m.v < ctx.now() - S.t0 + 2500) { S.fin[uid] = Math.round(m.v); S.pos[uid] = FIN; S.last = ctx.now(); S.first ||= ctx.now(); }
  },
  tick(S, ctx) {
    if (S.over) return false;
    const now = ctx.now();
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'race'; S.t0 = S.until; S.until = S.t0 + MAX; return true; }
    let ch = false;
    for (const u of S.order) if (S.bt[u] && !S.fin[u]) { S.pos[u] = FIN * Math.min(1, (now - S.t0) / S.bt[u]); if (now >= S.t0 + S.bt[u] && S.bt[u] < MAX) { S.fin[u] = S.bt[u]; S.last = now; ch = true; } }
    const wait = live(S).filter((u) => !isBot(u) && !S.fin[u]);
    if (!wait.length && now > S.last + 2200) { finish(S); return true; } // 사람이 다 들어오면 로봇은 기다리지 않음
    if (now >= S.until || (S.first && now > S.first + 30000)) { finish(S); return true; }
    return ch;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!live(S).some((u) => !isBot(u))) finish(S); },
  pub(S, ctx) { return { id: S.id, order: S.order, ph: S.ph, fin: S.fin, pos: Object.fromEntries(Object.entries(S.pos).map(([u, v]) => [u, Math.round(v)])), gone: S.gone, left: S.until - ctx.now() }; },
  status: () => '',
  view: () => '<div class="ir-slot"></div>',
};
