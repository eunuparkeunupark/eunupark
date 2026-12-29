// 누구 눈코입?(2~10명, 다섯 판): 3초 세고 모두의 얼굴을 찍어 눈·코·입만 잘라 P2P 로 나눈 뒤(서버 저장 없음)
// 세 사람의 눈·코·입을 한 얼굴에 붙인 흑백 그림을 보고 각각 누구 것인지 맞힌다. 하나에 1점, 셋 다 맞히면 +2.
import { L, B } from '../i18n.js';
import { live, go, setup, ready, camIn, add, finish, leave, pub, badge, view } from './camkit.js';
const T = { show: 4000, shot: 1900, guess: 20000, reveal: 7000 };
const pick = (ctx, l) => l[Math.floor(ctx.rnd() * l.length)];
function next(S, ctx) {
  if (S.n >= S.total) { finish(S); return; }
  S.n++; S.have = []; S.src = null; S.g = {}; S.pts = {};
  go(S, 'show', ctx, T.show);
}
function make(S, ctx) {
  const pool = S.have.filter((u) => !S.gone.includes(u));
  if (!pool.length) { S.miss = (S.miss || 0) + 1; if (S.miss >= 2) { S.ph = 'end'; S.over = { text: B('얼굴이 잡힌 사람이 없어요', 'No faces were found') }; } else { S.n--; next(S, ctx); } return; }
  S.miss = 0;
  const src = []; let left = pool.slice();
  for (let i = 0; i < 3; i++) { if (!left.length) left = pool.slice(); const u = pick(ctx, left); left = left.filter((x) => x !== u); src.push(u); }
  S.src = src.sort(() => ctx.rnd() - 0.5);
  go(S, 'guess', ctx, T.guess);
}
const done = (S, u) => (S.g[u] || []).filter(Boolean).length === 3;
function reveal(S, ctx) {
  for (const u of live(S)) { const ok = S.src.filter((x, i) => (S.g[u] || [])[i] === x).length, p = ok + (ok === 3 ? 2 : 0); if (p) { S.pts[u] = p; add(S, u, p); } }
  go(S, 'reveal', ctx, T.reveal);
}
export default {
  key: 'parts', title: L('누구 눈코입?', 'Whose Face?'), min: 2, max: 10,
  rules: L('친구들의 눈·코·입을 섞은 얼굴이에요. 누구 것인지 맞혀 보세요.', "A face mixed from your friends' eyes, nose and mouth. Guess whose is whose."),
  init(S, players, ctx) { setup(S, players, ctx, { total: 5, have: [], src: null, g: {}, pts: {} }); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || m.r !== `${S.id}:${S.n}`) return;
    if (m.a === 'have' && (S.ph === 'show' || S.ph === 'shot') && !S.have.includes(uid)) S.have.push(uid);
    if (m.a === 'g' && S.ph === 'guess' && m.k >= 0 && m.k < 3 && S.have.includes(m.v)) {
      (S.g[uid] ||= [null, null, null])[m.k] = m.v;
      if (live(S).every((u) => done(S, u))) S.until = Math.min(S.until, ctx.now() + 900);
    }
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) next(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') go(S, 'shot', ctx, T.shot);
    else if (S.ph === 'shot') make(S, ctx);
    else if (S.ph === 'guess') reveal(S, ctx);
    else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'guess') return null;
    const r = `${S.id}:${S.n}`;
    if (mem.r !== r) { mem.r = r; mem.at = ctx.now() + 3000 + ctx.rnd() * 3000; }
    const k = (S.g[uid] || [null, null, null]).findIndex((x) => !x);
    if (k < 0 || ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 1500;
    return { a: 'g', r, k, v: pick(ctx, S.have) };
  },
  leave, badge, view,
  pub: (S, ctx) => pub(S, ctx, { have: S.have, src: S.src, g: S.ph === 'reveal' ? S.g : {}, ok: live(S).filter((u) => done(S, u)), pts: S.ph === 'reveal' || S.ph === 'end' ? S.pts : null }),
};
