// 눈싸움(2~10명, 세 판): 먼저 깜빡이는 사람부터 탈락, 마지막까지 버틴 사람이 +3(둘째 +2, 셋째 +1).
// 버틴 시간은 각자 브라우저가 잰 값(네트워크가 느려도 손해 없음).
import { L } from '../i18n.js';
import { live, has, go, setup, ready, camIn, add, finish, leave, pub, badge, view } from './camkit.js';
const T = { show: 3600, go: 60000, judge: 900, reveal: 5500 };
const NOCAM = 4000; // 시작하고 이만큼 지나도 얼굴이 안 잡힌 사람은 탈락
function next(S, ctx) {
  if (S.n >= S.total || live(S).length < 2) { finish(S); return; }
  S.n++; S.fell = {}; S.pts = {};
  go(S, 'show', ctx, T.show);
}
const left = (S) => live(S).filter((u) => S.fell[u] == null);
function reveal(S, ctx) {
  // 오래 버틴 순서. 끝까지 안 깜빡인 사람은 시간 제한까지
  const t = (u) => (S.fell[u] == null ? T.go : S.fell[u]);
  const us = live(S).filter((u) => t(u) > 0), vals = [...new Set(us.map(t))].sort((a, b) => b - a);
  for (const u of us) { const p = 3 - vals.indexOf(t(u)); if (p > 0) { S.pts[u] = p; add(S, u, p); } }
  go(S, 'reveal', ctx, T.reveal);
}
export default {
  key: 'stare', title: L('눈싸움', 'Staring Contest'), min: 2, max: 10,
  rules: L('화면을 똑바로 보고 버텨요. 먼저 깜빡이면 져요.', 'Look straight at the screen and hold on. First to blink loses.'),
  init(S, players, ctx) { setup(S, players, ctx, { total: 3, fell: {}, pts: {} }); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || m.a !== 'out' || m.r !== `${S.id}:${S.n}` || !(S.ph === 'go' || S.ph === 'judge')) return;
    if (S.fell[uid] == null) S.fell[uid] = Math.max(1, Math.min(ctx.now() - S.t0 + 50, Math.round(+m.ms || 0)));
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx, 2)) return false; if (!S.over) next(S, ctx); return true; }
    if (S.ph === 'go') {
      let ch = false;
      if (ctx.now() - S.t0 > NOCAM) for (const u of live(S)) if (!has(S, u) && S.fell[u] == null) { S.fell[u] = 0; ch = true; }
      if (left(S).length <= 1) { go(S, 'judge', ctx, T.judge); return true; }
      if (ch) return true;
    }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') { go(S, 'go', ctx, T.go); S.t0 = ctx.now(); }
    else if (S.ph === 'go') go(S, 'judge', ctx, T.judge);
    else if (S.ph === 'judge') reveal(S, ctx);
    else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'go') return null;
    const r = `${S.id}:${S.n}`;
    if (mem.r !== r) { mem.r = r; mem.ms = 4000 + ctx.rnd() * 18000; }
    return S.fell[uid] == null && ctx.now() - S.t0 >= mem.ms ? { a: 'out', r, ms: mem.ms } : null;
  },
  leave, badge, view,
  pub: (S, ctx) => pub(S, ctx, { max: T.go, fell: S.fell, pts: S.ph === 'reveal' || S.ph === 'end' ? S.pts : null }),
};
