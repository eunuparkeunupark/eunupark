// 폭탄 피하기(1~10명, 두 판): 내 캠 위로 떨어지는 폭탄·바위를 머리를 움직여 피한다. 세 번 맞으면 끝, 45초를 버티면 +10. 별을 받으면 +3.
// 떨어지는 것은 판 번호로 정해져 모두에게 같고(items), 맞았는지는 각자 브라우저가 얼굴 자리로 판단해 'st' {h 맞은 수, s 별 수} 만 보낸다(js/dodgeui.js).
// 점수 = 버틴 초 + 별×3 + 끝까지 버티면 10. 버틴 시간은 호스트 시계로 잰다.
import { L } from '../i18n.js';
import { live, go, setup, ready, camIn, add, finish, leave as gone, pub, view, isBot, has } from './camkit.js';
const T = { show: 3600, go: 45000, judge: 900, reveal: 6000 };
export const GO = T.go, LIFE = 3;
function rng(seed) { let a = 0; for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// { t 나타나는 시각, x 0~1, d 떨어지는 데 걸리는 시간, k 종류, z 크기, r 도는 빠르기 }. 가까이 떨어지는 폭탄끼리는 옆으로 벌려 지나갈 틈이 있다
export function items(round) {
  const r = rng(round), out = []; let t = 500, last = 0.5;
  while (t < T.go - 1500) {
    const f = t / T.go, q = r(), k = q < 0.11 ? 'star' : q < 0.4 ? 'rock' : 'bomb'; let x = 0.08 + r() * 0.84; if (Math.abs(x - last) < 0.2) x = (last + 0.35 + r() * 0.3) % 0.84 + 0.08; last = x;
    out.push({ t: Math.round(t), x, d: Math.round(2700 - f * 1150 + r() * 400), k, z: k === 'star' ? 0.9 : 0.9 + r() * 0.4, r: (r() - 0.5) * 4 }); t += 780 - f * 430 + r() * 240;
  }
  return out;
}
const sec = (ms) => Math.floor(ms / 1000);
const pts = (S, u) => sec(S.ms[u] ?? 0) + (S.star[u] || 0) * 3 + (S.ms[u] >= T.go ? 10 : 0);
const down = (S, u) => S.ms[u] != null;
function next(S, ctx) { if (S.n >= S.total) { finish(S); return; } S.n++; S.hit = {}; S.star = {}; S.ms = {}; for (const u of S.order) if (!has(S, u)) S.ms[u] = 0; go(S, 'show', ctx, T.show); }
export default {
  key: 'dodge', title: L('폭탄 피하기', 'Bomb Dodge'), min: 1, max: 10,
  rules: L('머리를 움직여 떨어지는 폭탄과 바위를 피하세요. 세 번 맞으면 끝이에요.', "Move your head to dodge falling bombs and rocks. Three hits and you're out."),
  init(S, players, ctx) { setup(S, players, ctx, { total: 2, hit: {}, star: {}, ms: {} }); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || m.a !== 'st' || m.r !== `${S.id}:${S.n}` || S.ph !== 'go' || down(S, uid)) return;
    const el = T.go - (S.until - ctx.now()), n = (v, z) => Math.max(0, Math.min(z, Math.round(+v || 0)));
    S.star[uid] = Math.max(S.star[uid] || 0, n(m.s, Math.ceil(el / 1500))); S.hit[uid] = Math.max(S.hit[uid] || 0, n(m.h, LIFE)); if (S.hit[uid] >= LIFE) S.ms[uid] = Math.max(0, el);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) next(S, ctx); return true; }
    if (S.ph === 'go' && live(S).every((u) => down(S, u))) { go(S, 'judge', ctx, T.judge); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') go(S, 'go', ctx, T.go);
    else if (S.ph === 'go') { for (const u of live(S)) if (!down(S, u)) S.ms[u] = T.go; go(S, 'judge', ctx, T.judge); }
    else if (S.ph === 'judge') { for (const u of live(S)) add(S, u, pts(S, u)); go(S, 'reveal', ctx, T.reveal); }
    else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'go' || down(S, uid)) return null; const r = `${S.id}:${S.n}`;
    if (mem.r !== r) { mem.r = r; mem.h = 0; mem.s = 0; mem.at = ctx.now() + 7000 + ctx.rnd() * 9000; } if (ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 5000 + ctx.rnd() * 9000; if (ctx.rnd() < 0.35) mem.s++; else mem.h++; return { a: 'st', r, h: mem.h, s: mem.s };
  },
  leave: gone, view, isBot,
  badge: (s, u) => (s.ph === 'go' || s.ph === 'judge' ? '♥'.repeat(Math.max(0, LIFE - (s.outs.includes(u) ? LIFE : s.hit[u] || 0))) : String(s.scores[u] || 0)),
  pub: (S, ctx) => pub(S, ctx, { hit: S.hit, star: S.star, ms: S.ms, outs: S.ph === 'go' || S.ph === 'judge' ? S.order.filter((u) => S.ms[u] != null && S.ms[u] < T.go) : [], got: Object.fromEntries(S.order.map((u) => [u, pts(S, u)])) }),
};
