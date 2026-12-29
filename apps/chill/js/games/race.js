// 얼굴 레이스(1~10명, 세 바퀴): 고개를 기울여 꺾는 1인칭 카트. 저절로 달리고, 번개를 모아 입을 크게 벌리면 부스터.
// 길은 판 id 로 정해지는 닫힌 고리라 모두 같고(작은 지도도 같은 점으로 그림), 각자 브라우저가 자기 카트를 움직여(js/raceui.js) 자리를 DataChannel 'rcp' 로,
// 호스트에게는 진행('at')과 도착 기록('fin')만 보낸다. 로봇 자리는 시간의 함수라 어느 기기에서나 같다.
// 단위 m. s = 출발선부터 달린 거리(바퀴 합침), d = 길 가운데에서 오른쪽으로.
import { L as tr, B } from '../i18n.js';
import { rng } from './iron.js';
export const LEN = 1100, SEG = 4, NN = LEN / SEG, LAPS = 3, GOAL = LEN * LAPS, HW = 7, VM = 35, DT = 1 / 60, MAX = 240000, COUNT = 5500;
const isBot = (u) => String(u).startsWith('bot:');
const mod = (a, n) => ((a % n) + n) % n;

function loop(r) { // 별 모양으로 흩은 점 12개를 부드럽게 이은 고리를 4m 마다 끊음
  const P = Array.from({ length: 12 }, (_, i) => { const a = (i + (r() - 0.5) * 0.5) / 12 * Math.PI * 2, q = 0.58 + r() * 0.52; return [Math.cos(a) * q * 1.25, Math.sin(a) * q]; }), raw = [];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 60; j++) { const [a, b, c, d] = [0, 1, 2, 3].map((k) => P[mod(i + k - 1, 12)]), t = j / 60, f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); raw.push([f(0), f(1)]); }
  const L = raw.map((p, i) => Math.hypot(raw[(i + 1) % raw.length][0] - p[0], raw[(i + 1) % raw.length][1] - p[1])), sum = L.reduce((a, b) => a + b, 0), out = [];
  for (let n = 0, i = 0, at = 0; n < NN; n++) { const want = n / NN * sum; while (at + L[i] < want) at += L[i++]; const k = (want - at) / L[i], a = raw[i], b = raw[(i + 1) % raw.length]; out.push({ x: (a[0] + (b[0] - a[0]) * k) * LEN / sum, y: (a[1] + (b[1] - a[1]) * k) * LEN / sum }); }
  return out;
}
export function track(id) {
  const r = rng(id + 'race'); let N = null;
  for (let t = 0; t < 60; t++) {
    N = loop(r); let worst = 0;
    N.forEach((p, i) => { const a = N[mod(i - 1, NN)], b = N[(i + 1) % NN]; p.a = Math.atan2(b.y - a.y, b.x - a.x); });
    N.forEach((p, i) => { let q = N[(i + 2) % NN].a - N[mod(i - 2, NN)].a; q = Math.atan2(Math.sin(q), Math.cos(q)); p.k = q / (4 * SEG); worst = Math.max(worst, Math.abs(p.k)); });
    if (worst < 1 / 24) break;
  }
  const p1 = r() * 6, p2 = r() * 6, hh = (i) => Math.sin(i / NN * Math.PI * 4 + p1) * 3.4 + Math.sin(i / NN * Math.PI * 10 + p2) * 1.3, h0 = hh(0);
  N.forEach((p, i) => { p.h = hh(i) - h0; });
  // 길 위 물건: pad 발판(바로 빨라짐), bolt 번개(모아 두기), oil 기름(미끄러짐), cone 고깔
  const it = []; for (let s = 70; s < LEN - 30;) { const q = r(), d = (r() - 0.5) * 10; if (q < 0.2) it.push({ k: 'pad', s, d: d * 0.7 }); else if (q < 0.52) for (let j = 0; j < 3; j++) it.push({ k: 'bolt', s: s + j * 5, d }); else if (q < 0.74) it.push({ k: 'oil', s, d }); else { it.push({ k: 'cone', s, d }); it.push({ k: 'cone', s: s + 1, d: d > 0 ? d - 5.5 : d + 5.5 }); } s += 24 + r() * 20; }
  // 길가
  const side = []; for (let i = 0; i < NN; i += 2) for (const e of [-1, 1]) if (r() < 0.62) side.push({ i, d: e * (HW + 5 + r() * 26), k: r() < 0.75 ? 'tree' : r() < 0.5 ? 'bush' : 'rock', z: 0.8 + r() * 0.7 });
  return { N, it, side };
}
// 길 위의 한 점(노드 사이는 이어서)
export function at(C, s, d = 0) {
  const f = mod(s, LEN) / SEG, i = Math.floor(f) % NN, k = f - Math.floor(f), a = C.N[i], b = C.N[(i + 1) % NN], da = Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a)), an = a.a + da * k;
  return { x: a.x + (b.x - a.x) * k - Math.sin(an) * d, y: a.y + (b.y - a.y) * k + Math.cos(an) * d, h: a.h + (b.h - a.h) * k, a: an, k: a.k + (b.k - a.k) * k };
}
export const grid = (i) => ({ s: -7 - Math.floor(i / 2) * 6 - (i % 2) * 2, d: i % 2 ? 3 : -3 }); // 출발 자리

export const kart = (i) => ({ ...grid(i), v: 0, st: 0, boost: 0, spin: 0, bolts: 0, t: 0, done: 0, gone: {}, ev: [], off: false });
// steer -1(왼쪽)~1(오른쪽), fire = 부스터 쓰기, near = 가까운 카트들 [{s,d}]
export function step(K, C, steer, fire, near = []) {
  K.t += DT; const p = at(C, K.s), slow = K.done ? 0.35 : 1;
  K.st += (Math.max(-1, Math.min(1, steer)) - K.st) * 0.16; K.boost = Math.max(0, K.boost - DT); K.spin = Math.max(0, K.spin - DT);
  if (fire && K.bolts > 0 && !K.boost && !K.done) { K.bolts--; K.boost = 1.7; K.ev.push('boost'); }
  const off = Math.abs(K.d) > HW, goal = VM * slow * (K.spin ? 0.3 : off ? (K.boost ? 0.9 : 0.48) : K.boost ? 1.42 : 1) * (1 - Math.abs(K.st) * 0.05);
  K.v += Math.max(-46 * DT, Math.min((K.boost ? 34 : 11) * DT, goal - K.v)); if (off && !K.off) K.ev.push('off'); K.off = off;
  const f = K.v / VM, push = Math.max(-10, Math.min(10, p.k * K.v * K.v * 0.26)); // 굽은 길에서는 바깥으로 밀림
  K.d += ((K.spin ? 0 : K.st * 16.5 * Math.min(1, f * 1.6)) - push) * DT;
  for (const o of near) { const ds = o.s - K.s, dd = o.d - K.d; if (Math.abs(ds) < 2.6 && Math.abs(dd) < 1.9) { K.d -= Math.sign(dd || 1) * 5 * DT; if (!K.hitAt || K.t - K.hitAt > 0.6) { K.hitAt = K.t; K.ev.push('bump'); } } }
  if (Math.abs(K.d) > HW + 3.6) { K.d = Math.sign(K.d) * (HW + 3.6); }
  const s0 = K.s; K.s += K.v * DT / Math.max(0.6, 1 - p.k * K.d);
  if (!K.done) {
    const lap = Math.floor(K.s / LEN), m = mod(K.s, LEN);
    for (let i = 0; i < C.it.length; i++) {
      const o = C.it[i], id = lap * 1000 + i; if (K.s < 0 || K.gone[id] || m < o.s - 1.2 || m - (K.s - s0) > o.s + 1.2) continue;
      if (Math.abs(K.d - o.d) > (o.k === 'pad' ? 2.4 : o.k === 'cone' ? 1.25 : 1.7)) continue; K.gone[id] = 1;
      if (o.k === 'pad') { K.boost = Math.max(K.boost, 1.1); K.ev.push('pad'); } else if (o.k === 'bolt') { K.got = (K.got || 0) + 1; if (K.got >= 3) { K.got = 0; if (K.bolts < 3) K.bolts++; K.ev.push('charge'); } else K.ev.push('bolt'); }
      else if (!K.boost) { if (o.k === 'oil') { K.spin = 0.85; K.ev.push('oil'); } else { K.v *= 0.5; K.ev.push('cone'); } } else K.ev.push('cone');
    }
    if (Math.floor(s0 / LEN) !== lap && lap > 0 && lap < LAPS) K.ev.push('lap');
    if (K.s >= GOAL) { K.done = Math.round((K.t - (K.s - GOAL) / Math.max(1, K.v)) * 1000); K.ev.push('fin'); }
  }
}
// ── 로봇: t 초에 있는 자리 ──
export function botAt(id, uid, i, t) {
  const r = rng(id + uid), v = 28.5 + r() * 4.2, w = 0.35 + r() * 0.3, p = r() * 6, g = grid(i); if (t <= 0) return { ...g, v: 0 };
  const s = g.s + v * (t - 1.6 * (1 - Math.exp(-t / 1.6))) + 7 * (Math.sin(t * w + p) - Math.sin(p)) * Math.min(1, t / 4), k = Math.min(1, t / 3);
  return { s, d: g.d * (1 - k) + k * 4 * Math.sin(t * 0.45 + p), v };
}
export function botTime(id, uid, i) { let a = 60, b = 200; for (let n = 0; n < 40; n++) { const m = (a + b) / 2; if (botAt(id, uid, i, m).s >= GOAL) b = m; else a = m; } return Math.round(b * 1000); }

const live = (S) => S.order.filter((u) => !S.gone.includes(u));
export const rank = (s) => s.order.slice().sort((a, b) => (s.fin[a] || 1e9) - (s.fin[b] || 1e9) || (s.pos[b] || 0) - (s.pos[a] || 0));
function finish(S) { S.ph = 'end'; const t = S.fin[rank(S)[0]]; S.over = t ? { win: S.order.filter((u) => S.fin[u] === t) } : { text: B('완주한 사람이 없어요', 'No one finished') }; }
export default {
  key: 'race', title: tr('얼굴 레이스', 'Face Race'), min: 1, max: 10,
  rules: tr('고개를 기울이면 그쪽으로 꺾어요. 번개 셋을 모으고 입을 크게 벌리면 부스터!', 'Tilt your head to steer. Collect three bolts and open wide to boost!'),
  init(S, players, ctx) { Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, gone: [], fin: {}, pos: {}, bt: {}, ph: 'count', until: ctx.now() + COUNT, t0: 0, last: 0 }); players.forEach((u, i) => { if (isBot(u)) S.bt[u] = botTime(S.id, u, i); }); },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'race' || m.r !== S.id || !S.order.includes(uid)) return;
    if (m.a === 'at' && Number.isFinite(m.v)) S.pos[uid] = Math.max(S.pos[uid] || 0, Math.min(GOAL, m.v));
    else if (m.a === 'fin' && !S.fin[uid] && m.v > 58000 && m.v < ctx.now() - S.t0 + 2500) { S.fin[uid] = Math.round(m.v); S.pos[uid] = GOAL; S.last = ctx.now(); S.first ||= ctx.now(); }
  },
  tick(S, ctx) {
    if (S.over) return false; const now = ctx.now();
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'race'; S.t0 = S.until; S.until = S.t0 + MAX; return true; }
    let ch = false;
    S.order.forEach((u, i) => { if (!S.bt[u] || S.fin[u]) return; S.pos[u] = Math.max(0, Math.min(GOAL, botAt(S.id, u, i, (now - S.t0) / 1000).s)); if (now >= S.t0 + S.bt[u]) { S.fin[u] = S.bt[u]; S.last = now; ch = true; } });
    const wait = live(S).filter((u) => !isBot(u) && !S.fin[u]);
    if ((!wait.length && now > S.last + 2200) || now >= S.until || (S.first && now > S.first + 40000)) { finish(S); return true; }
    return ch;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!S.over && !live(S).some((u) => !isBot(u))) finish(S); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, ph: S.ph, fin: S.fin, pos: Object.fromEntries(Object.entries(S.pos).map(([u, v]) => [u, Math.round(v)])), gone: S.gone, left: S.until - ctx.now() }),
  status: () => '', view: () => '<div class="rc-slot"></div>',
};
