// 줄넘기(1~10명, 두 판): 긴 줄 하나를 모두 같이 넘는다. 캠 앞에서(또는 폰을 손에 들고) 진짜로 뛰어야 한다. 세 번 걸리면 끝.
// 줄이 바닥을 지나는 때(beats)는 판 번호로 정해져 모두에게 같고 갈수록 빨라지며 가끔 빠르기가 바뀐다. 넘었는지는 각자 브라우저가 몸이 뜬 순간으로 판단해(js/jumpui.js)
// 'st' { k 지나간 줄 수, h 걸린 수, c 가장 높이 뛴 cm } 만 보낸다. 점수 = 넘은 수(k - h).
import { L } from '../i18n.js';
import { live, go, setup, ready, camIn, add, finish, leave as gone, pub, view, isBot, has } from './camkit.js';
const T = { ready: 30000, show: 4200, go: 45000, judge: 1100, reveal: 6500 };
export const GO = T.go, LIFE = 3, WIN = 200, LAG = 110; // 줄이 지날 때 앞뒤로 봐주는 ms, 캠이 늦게 보이는 ms
function rng(seed) { let a = 0; for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 줄이 바닥에 닿는 시각들(ms). 첫 열네 번은 고르게, 그 뒤로는 여섯 번마다 보통·빠르게·느리게
export function beats(round) {
  const r = rng(round), out = []; let t = 2400, m = 1;
  for (let i = 0; t < T.go - 700; i++) { out.push(Math.round(t)); if (i >= 14 && (i - 14) % 6 === 0) { const q = r(); m = q < 0.45 ? 1 : q < 0.75 ? 0.84 : 1.3; } t += Math.max(600, Math.max(680, 1180 - i * 13) * m); }
  return out;
}
const pts = (S, u) => Math.max(0, (S.k[u] || 0) - (S.hit[u] || 0));
const down = (S, u) => !has(S, u) || (S.hit[u] || 0) >= LIFE;
const passed = (S, ctx) => { const el = T.go - (S.until - ctx.now()); let n = 0; while (n < S.b.length && S.b[n] <= el) n++; return S.ph === 'go' ? n : S.b.length; };
function next(S, ctx) { if (S.n >= S.total) { finish(S); return; } S.n++; S.k = {}; S.hit = {}; S.cm = {}; S.b = beats(`${S.id}:${S.n}`); go(S, 'show', ctx, T.show); }
export default {
  key: 'jumprope', title: L('줄넘기', 'Jump Rope'), min: 1, max: 10,
  rules: L('캠 앞에서 진짜로 뛰어 줄을 넘으세요. 줄은 점점 빨라지고, 세 번 걸리면 끝이에요.', 'Really jump in front of your camera to clear the rope. It gets faster, and three trips end your round.'),
  init(S, players, ctx) { setup(S, players, ctx, { total: 2, k: {}, hit: {}, cm: {}, b: [] }); go(S, 'ready', ctx, T.ready); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || m.a !== 'st' || m.r !== `${S.id}:${S.n}` || (S.ph !== 'go' && S.ph !== 'judge') || down(S, uid)) return;
    const n = (v, z) => Math.max(0, Math.min(z, Math.round(+v || 0))), k = n(m.k, passed(S, ctx));
    S.k[uid] = Math.max(S.k[uid] || 0, k); S.hit[uid] = Math.max(S.hit[uid] || 0, n(m.h, Math.min(LIFE, S.k[uid]))); S.cm[uid] = Math.max(S.cm[uid] || 0, n(m.c, 90));
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) next(S, ctx); return true; }
    if (S.ph === 'go' && live(S).every((u) => down(S, u))) { go(S, 'judge', ctx, T.judge); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') go(S, 'go', ctx, T.go);
    else if (S.ph === 'go') go(S, 'judge', ctx, T.judge);
    else if (S.ph === 'judge') { for (const u of live(S)) add(S, u, pts(S, u)); go(S, 'reveal', ctx, T.reveal); }
    else next(S, ctx);
    return true;
  },
  // 로봇: 줄이 빨라질수록 자주 걸린다
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'go' || down(S, uid)) return null; const r = `${S.id}:${S.n}`, n = passed(S, ctx);
    if (mem.r !== r) Object.assign(mem, { r, k: 0, h: 0, sk: 0.02 + ctx.rnd() * 0.05 }); if (n <= mem.k) return null; let hit = false;
    while (mem.k < n) { mem.k++; const gap = mem.k > 1 ? S.b[mem.k - 1] - S.b[mem.k - 2] : 1200; if (ctx.rnd() < mem.sk * (gap < 800 ? 1.8 : 1) && mem.h < LIFE) { mem.h++; hit = true; } if (mem.h >= LIFE) break; }
    return hit || mem.k % 4 === 0 || n >= S.b.length ? { a: 'st', r, k: mem.k, h: mem.h, c: 9 + mem.sk * 200 } : null;
  },
  leave: gone, view, isBot,
  badge: (s, u) => (s.ph === 'go' || s.ph === 'judge' ? '♥'.repeat(Math.max(0, LIFE - (s.outs.includes(u) ? LIFE : s.hit[u] || 0))) : String(s.scores[u] || 0)),
  pub: (S, ctx) => pub(S, ctx, { k: S.k, hit: S.hit, cm: S.cm, outs: S.ph === 'go' || S.ph === 'judge' ? S.order.filter((u) => down(S, u)) : [], got: Object.fromEntries(S.order.map((u) => [u, pts(S, u)])) }),
};
