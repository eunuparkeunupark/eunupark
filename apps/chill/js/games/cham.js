// 참참참(2~10명): 돌아가며 한 명이 공격. "참 참 참!" 마지막 박자에 모두 고개를 왼쪽이나 오른쪽으로 돌린다.
// 공격하는 사람과 (마주 본 화면에서) 같은 쪽으로 돌렸거나 안 돌리면 걸림. 세 번 하고 공격이 넘어간다.
// 공격 = 잡은 사람마다 +1, 세 번 다 피한 사람 +2. 방향 v: 1 = 자기 원래 영상에서 오른쪽, -1 = 왼쪽, 0 = 안 돌림.
import { L } from '../i18n.js';
import { live, has, go, setup, ready, camIn, add, finish, leave, pub, badge, view } from './camkit.js';
const T = { show: 3600, beat: 1300, snap: 1400, hit: 2600 };
const TRIES = 3;
const defs = (S) => live(S).filter((u) => u !== S.star && !S.caught.includes(u) && has(S, u));
function next(S, ctx) {
  while (S.queue.length && (S.gone.includes(S.queue[0]) || !has(S, S.queue[0]))) S.queue.shift();
  if (!S.queue.length || live(S).filter((u) => has(S, u)).length < 2) { finish(S); return; }
  S.n++; S.star = S.queue.shift(); S.try = 0; S.caught = []; S.dirs = {}; S.now = [];
  go(S, 'show', ctx, T.show);
}
function beat(S, ctx) { S.try++; S.dirs = {}; S.now = []; go(S, 'beat', ctx, T.beat); }
function judge(S, ctx) {
  const a = S.dirs[S.star] || 0;
  S.miss = !a; // 공격이 고개를 안 돌렸으면 무효
  // 마주 보면 좌우가 뒤집히므로: 공격의 오른쪽 영상 = 수비가 보는 화면의 오른쪽 = 수비 자기 영상의 왼쪽
  S.now = a ? defs(S).filter((u) => (S.dirs[u] || 0) !== a) : [];
  S.now.forEach((u) => { S.caught.push(u); add(S, S.star, 1); });
  if (S.try >= TRIES || !defs(S).length) for (const u of defs(S)) add(S, u, 2);
  go(S, 'hit', ctx, T.hit);
}
export default {
  key: 'cham', title: L('참참참', 'Look Away'), min: 2, max: 10,
  rules: L('마지막 참! 에 고개를 돌려요. 공격과 같은 쪽을 보면 걸려요.', "Turn your head on the last beat. Look the same way as the attacker and you're caught."),
  init(S, players, ctx) {
    setup(S, players, ctx, { star: '', try: 0, caught: [], dirs: {}, now: [] });
    S.queue = (players.length <= 3 ? [...players, ...players] : players.slice()).slice(0, 8); S.total = S.queue.length;
  },
  input(S, uid, m) {
    if (S.over || camIn(S, uid, m) || m.a !== 'dir' || S.ph !== 'snap' || m.r !== `${S.id}:${S.n}` || m.k !== S.try) return;
    if (S.dirs[uid] == null) S.dirs[uid] = Math.sign(+m.v || 0);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx, 2)) return false; if (!S.over) next(S, ctx); return true; }
    if (S.gone.includes(S.star)) { next(S, ctx); return true; }
    if (S.ph === 'snap' && [S.star, ...defs(S)].every((u) => S.dirs[u] != null)) { judge(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') beat(S, ctx);
    else if (S.ph === 'beat') go(S, 'snap', ctx, T.snap);
    else if (S.ph === 'snap') judge(S, ctx);
    else if (S.try >= TRIES || !defs(S).length) next(S, ctx);
    else beat(S, ctx);
    return true;
  },
  bot(S, uid, ctx) {
    if (S.over || S.ph !== 'snap' || S.dirs[uid] != null || S.caught.includes(uid)) return null;
    return { a: 'dir', r: `${S.id}:${S.n}`, k: S.try, v: ctx.rnd() < 0.5 ? 1 : -1 };
  },
  leave, badge, view,
  pub: (S, ctx) => pub(S, ctx, { star: S.star, try: S.try, tries: TRIES, caught: S.caught, now: S.now, miss: !!S.miss, dirs: S.ph === 'hit' ? S.dirs : {} }),
};
