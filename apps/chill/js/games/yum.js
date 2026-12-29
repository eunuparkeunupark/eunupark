// 냠냠(1~10명, 두 판): 내 캠 위로 떨어지는 음식을 얼굴을 움직여 입을 벌려 먹는다. 고추·폭탄은 점수가 깎인다.
// 떨어지는 것은 판 번호로 정해져 모두에게 같고(items), 먹었는지는 각자 브라우저가 입 자리로 판단해 점수 'pt' 만 보낸다.
import { L } from '../i18n.js';
import { live, go, setup, ready, camIn, add, finish, leave, pub, view } from './camkit.js';
const T = { show: 3600, go: 30000, judge: 900, reveal: 6000 };
export const GO = T.go;
export const FOOD = { berry: 1, cookie: 1, donut: 2, star: 5, chili: -2, bomb: -4 };
function rng(seed) { let a = 0; for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// { t 나타나는 시각(ms), x 0~1, d 떨어지는 데 걸리는 시간, k 종류, w 흔들림, r 도는 빠르기 }
export function items(round) {
  const r = rng(round), out = []; let t = 300;
  while (t < T.go - 1800) {
    const q = r(), hard = t / T.go, k = q < 0.06 ? 'star' : q < 0.2 ? 'bomb' : q < 0.34 ? 'chili' : q < 0.56 ? 'donut' : q < 0.78 ? 'berry' : 'cookie';
    out.push({ t: Math.round(t), x: 0.14 + r() * 0.72, d: (k === 'star' ? 2000 : 3400) - hard * 1100 + r() * 500, k, w: r() * 0.05, r: (r() - 0.5) * 3 });
    t += 720 - hard * 330 + r() * 260;
  }
  return out;
}
function next(S, ctx) {
  if (S.n >= S.total) { finish(S); return; }
  S.n++; S.got = {}; go(S, 'show', ctx, T.show);
}
export default {
  key: 'yum', title: L('냠냠', 'Yum Yum'), min: 1, max: 10,
  rules: L('떨어지는 음식을 입을 벌려 먹어요. 고추와 폭탄은 피하세요.', 'Open your mouth to catch the food. Avoid chilies and bombs.'),
  init(S, players, ctx) { setup(S, players, ctx, { total: 2, got: {} }); },
  input(S, uid, m) {
    if (S.over || camIn(S, uid, m) || m.a !== 'pt' || m.r !== `${S.id}:${S.n}` || !(S.ph === 'go' || S.ph === 'judge')) return;
    S.got[uid] = Math.max(0, Math.min(150, Math.round(+m.v || 0)));
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) next(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') go(S, 'go', ctx, T.go);
    else if (S.ph === 'go') go(S, 'judge', ctx, T.judge);
    else if (S.ph === 'judge') { for (const u of live(S)) add(S, u, S.got[u] || 0); go(S, 'reveal', ctx, T.reveal); }
    else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'go') return null;
    const r = `${S.id}:${S.n}`;
    if (mem.r !== r) { mem.r = r; mem.v = 0; mem.at = 0; }
    if (ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 1200 + ctx.rnd() * 1800; mem.v += Math.floor(ctx.rnd() * 3);
    return { a: 'pt', r, v: mem.v };
  },
  leave, view,
  badge: (s, u) => String((s.scores[u] || 0) + (s.ph === 'go' || s.ph === 'judge' ? s.got[u] || 0 : 0)),
  pub: (S, ctx) => pub(S, ctx, { got: S.got }),
};
