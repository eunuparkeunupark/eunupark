// 무궁화 꽃이 피었습니다(1~10명): 술래가 외치는 동안(green) 캠 앞에서 몸을 움직이면 앞으로 가고, 돌아보면(red) 멈춰야 한다.
// 돌아봤을 때 움직이면 그 순간이 찍히고 처음 자리로. 먼저 100 에 닿으면 승리, 2분 반이 지나면 가장 앞선 사람.
// 돌아본 동안(red) 술래는 한 명씩 훑어보는데 그 순서·길이는 호스트가 정해(look) 모두에게 똑같이 보인다. 가끔 변칙: 한 사람을 오래 노려보기·
// 돌아서는 척하다 다시 휙(말이 시작된 게 아니므로 그때 움직여도 걸림)·금방 끝내기. 외치는 빠르기도 네 가지(beat). 화면은 js/mugungui.js.
import { L, B } from '../i18n.js';
import { live, humans, go, setup, ready, camIn, pub, view } from './camkit.js';
const T = { show: 4000, max: 150000 };
// 열 박자에 나눠 보이는 말(띄어쓰기까지)
export const SAY = L(['무', '궁', '화', ' 꽃', '이', ' 피', '었', '습', '니', '다'], ['Red ', 'light, ', 'green ', 'light, ', 'one, ', 'two, ', 'three, ', 'do', 'n’t ', 'move!']);
const RATE = 11; // 1초에 가장 많이 갈 수 있는 거리
function green(S, ctx) { S.n++; S.hit = []; S.dur = 1800 + Math.round(ctx.rnd() * 3200); S.gain = {}; S.beat = S.n < 2 ? 0 : Math.floor(ctx.rnd() * 4); go(S, 'green', ctx, S.dur); }
// 외친 정도(0~1): 0 고르게 · 1 천천히 시작해 몰아치기 · 2 빨리 시작해 질질 끌기 · 3 중간에 뜸 들이기
export const said = (k, f) => (k === 1 ? f ** 1.9 : k === 2 ? 1 - (1 - f) ** 1.9 : k === 3 ? (f < 0.4 ? f * 1.35 : f < 0.72 ? 0.54 : 0.54 + (f - 0.72) * 1.65) : f);
// 돌아본 동안 볼 순서 [ms, 누구('' 가운데 · 'away' 돌아서는 척), 1 = 노려보기]
export function plan(S, ctx) {
  const r = ctx.rnd, us = live(S).slice().sort(() => r() - 0.5), look = [[0, '', 0]], k = S.n < 2 ? 1 : r(); let t = 620, i = 0;
  const see = (ms, w = 0) => { look.push([Math.round(t), us[i++ % us.length], w]); t += ms; };
  if (k < 0.16) see(700);
  else if (k < 0.42) { see(450 + r() * 350); if (r() < 0.6) see(400 + r() * 300); see(2000 + r() * 1900, 1); if (r() < 0.4) see(500); }
  else if (k < 0.6) { see(500 + r() * 400); if (r() < 0.5) see(450); look.push([Math.round(t), 'away', 0]); t += 850 + r() * 800; look.push([Math.round(t), '', 1]); t += 420; see(700 + r() * 500, 1); }
  else for (let n = 2 + Math.floor(r() * 3); n > 0; n--) see(430 + r() * 620);
  S.look = look; S.red = Math.round(t + 250);
}
function finish(S) {
  const top = Math.max(0, ...live(S).map((u) => S.pos[u] || 0));
  S.ph = 'end'; S.over = top > 0 ? { win: live(S).filter((u) => (S.pos[u] || 0) === top) } : { text: B('아무도 움직이지 않았어요', 'No one moved') };
}
export default {
  key: 'mugung', title: L('무궁화 꽃이 피었습니다', 'Red Light, Green Light'), min: 1, max: 10,
  rules: L('술래가 외칠 때 몸을 움직여 앞으로 가고, 돌아보면 멈추세요. 걸리면 처음부터예요.', 'Move your body on green to go forward and freeze on red. Get caught and you start over.'),
  init(S, players, ctx) { setup(S, players, ctx, { total: 0, pos: {}, hit: [], falls: {}, dur: 0, gain: {} }); },
  input(S, uid, m, ctx) {
    if (S.over || camIn(S, uid, m) || S.gone.includes(uid)) return;
    if (m.a === 'mv' && m.r === S.n && (S.ph === 'green' || S.ph === 'red') && !S.hit.includes(uid)) {
      const lim = (S.dur / 1000) * RATE, g = S.gain[uid] || 0, v = Math.max(0, Math.min(lim - g, +m.v || 0));
      S.gain[uid] = g + v; S.pos[uid] = Math.min(100, (S.pos[uid] || 0) + v);
      if (S.pos[uid] >= 100) finish(S);
    } else if (m.a === 'out' && m.r === S.n && S.ph === 'red' && !S.hit.includes(uid)) { S.hit.push(uid); S.pos[uid] = 0; S.falls[uid] = (S.falls[uid] || 0) + 1; }
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) go(S, 'show', ctx, T.show); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') { S.end = ctx.now() + T.max; green(S, ctx); }
    else if (S.ph === 'green') { plan(S, ctx); go(S, 'red', ctx, S.red); }
    else if (ctx.now() > S.end) finish(S);
    else green(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over) return null;
    if (S.ph === 'green') { if (mem.n !== S.n) { mem.n = S.n; mem.v = 3 + ctx.rnd() * 6; mem.bad = ctx.rnd() < 0.14; } return { a: 'mv', r: S.n, v: mem.v * 0.3 }; }
    return S.ph === 'red' && mem.bad && mem.n === S.n && ctx.now() > S.until - S.red * 0.45 ? (mem.bad = false, { a: 'out', r: S.n }) : null;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length) finish(S); },
  view, badge: (s, u) => `${Math.round(s.pos[u] || 0)}`,
  pub: (S, ctx) => pub(S, ctx, { pos: S.pos, hit: S.hit, dur: S.dur, beat: S.beat || 0, falls: S.falls, look: S.ph === 'red' ? S.look : null, red: S.red || 0 }),
};
