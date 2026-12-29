// 오렌지 게임(2~10명): 돌아가며 "오렌지!" 를 외치면서 두 손으로 오렌지 크기를 보여 준다. 앞 사람보다 조금 더 크게(너무 크게도 안 됨).
// 크기 = 두 손 사이 거리(어깨 폭 38cm 로 셈, js/camsense.js 가 잼). 알맞은 크기로 잠깐 멈추면 정해지고 다음 사람.
// 제한 시간 안에 못 하면 탈락하고 남은 사람끼리 다시 작은 오렌지부터. 마지막 한 명이 이긴다.
import { L, B } from '../i18n.js';
import { isBot, live, humans, has, go, setup, ready, camIn, pub, view } from './camkit.js';
const T = { show: 3400, ok: 750, fail: 2800 };
export const lo = (p) => (p ? p + Math.max(3, p * 0.08) : 4); // 이번에 되는 크기: lo ~ hi (cm)
export const hi = (p) => (p ? p * 1.32 + 9 : 24);
const limit = (S) => Math.max(3400, 8300 - S.n * 300 - S.k * 260); // 이어질수록 빨라진다
const alive = (S) => live(S).filter((u) => has(S, u) && !S.outs.includes(u));
function end(S) { S.ph = 'end'; const a = alive(S); S.over = a.length ? { win: a.slice(0, 1) } : { text: B('캠을 켠 사람이 두 명은 있어야 해요', 'At least two people need a camera on') }; S.cur = null; }
function turn(S, ctx) { S.lim = limit(S); go(S, 'turn', ctx, S.lim); }
function pass(S) { const o = S.order, a = alive(S); let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (!a.includes(o[i])); S.cur = o[i]; }
function round(S, ctx) {
  if (alive(S).length < 2) { end(S); return; }
  S.n++; S.k = 0; S.prev = 0; S.cm = {}; if (!alive(S).includes(S.cur)) { S.cur ??= S.order[0]; pass(S); }
  go(S, 'show', ctx, T.show);
}
function fall(S, uid, ctx) { S.outs.push(uid); S.last = uid; go(S, 'fail', ctx, T.fail); }
export default {
  key: 'orange', title: L('오렌지 게임', 'Orange Game'), min: 2, max: 10,
  rules: L('오렌지! 를 외치며 두 손으로 앞 사람보다 조금 더 큰 오렌지를 보여 주세요. 시간 안에 못 하면 탈락이에요.', "Shout Orange! and show one a little bigger than the last with both hands. Run out of time and you're out."),
  init(S, players, ctx) { setup(S, players, ctx, { cur: null, outs: [], prev: 0, k: 0, cm: {}, best: {}, lim: 8000 }); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || m.a !== 'lock' || S.ph !== 'turn' || uid !== S.cur || m.r !== `${S.id}:${S.n}` || m.k !== S.k) return;
    const v = +m.v; if (!(v >= lo(S.prev) - 0.6 && v <= hi(S.prev) + 0.6)) return;
    S.prev = S.cm[uid] = Math.round(v * 10) / 10; S.best[uid] = Math.max(S.best[uid] || 0, S.prev); S.k++;
    go(S, 'ok', ctx, T.ok);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx, 2)) return false; if (!S.over) { S.total = alive(S).length - 1; round(S, ctx); } return true; }
    if (alive(S).length < 2 && S.ph !== 'fail') { end(S); return true; }
    if (S.gone.includes(S.cur) && S.ph !== 'fail') { round(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') turn(S, ctx);
    else if (S.ph === 'ok') { pass(S); turn(S, ctx); }
    else if (S.ph === 'turn') fall(S, S.cur, ctx);
    else round(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'turn' || S.cur !== uid) return null;
    const r = `${S.id}:${S.n}:${S.k}`;
    if (mem.r !== r) { mem.r = r; const a = lo(S.prev), miss = a > 120 ? 0.6 : a > 80 ? 0.3 : a > 45 ? 0.1 : 0.02; mem.at = ctx.rnd() < miss ? Infinity : ctx.now() + 900 + ctx.rnd() * 1300; mem.v = a + ctx.rnd() * Math.min(9, hi(S.prev) - a); }
    return ctx.now() >= mem.at ? { a: 'lock', r: `${S.id}:${S.n}`, k: S.k, v: mem.v } : null;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length) end(S); },
  view, badge: () => '', isBot,
  pub: (S, ctx) => pub(S, ctx, { cur: S.cur, outs: S.outs, prev: S.prev, k: S.k, cm: S.cm, best: S.best, lim: S.lim, last: S.last || null }),
};
