// 댄스타임(1~10명): 폰을 손에 꼭 쥐고 화면의 동작을 박자에 맞춰 춘다. 120BPM, 준비 8초 + 동작 12개 × 4초(8박).
// 동작 순서는 seed 로 정해져 모두 같다(moves). 점수는 각자 폰이 움직임 센서로 재서(danceui.js) 'sc' 로 보내고, 가장 높은 사람이 이긴다.
// 음악은 시작을 누른 사람(dj) 폰에서만 난다(같은 방이라 여러 폰이 동시에 내면 어긋나 들림).
import { L, B } from '../i18n.js';
export const BEAT = 500, SEC = 8, N = 12, READY = 8000, PLAY = BEAT * SEC * N;
export const MOVES = [
  { k: 'shake', t: L('흔들어!', 'Shake it!') }, { k: 'up', t: L('위로 콕콕!', 'Point up!') }, { k: 'side', t: L('좌우로!', 'Side to side!') }, { k: 'jump', t: L('점프!', 'Jump!') }, { k: 'spin', t: L('빙글빙글!', 'Spin!') }, { k: 'freeze', t: L('멈춰!', 'Freeze!') },
];
export const MAX = 100 * N; // 동작 하나에 100점까지
// seed → 동작 12개: 첫 동작은 흔들기, 멈춰는 3·7·11번째쯤, 같은 것이 이어지지 않게
export function moves(seed) {
  let x = seed >>> 0 || 1; const r = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const out = [0];
  for (let i = 1; i < N; i++) { let m; if (i % 4 === 3) m = 5; else do m = Math.floor(r() * 5); while (m === out[i - 1]); out.push(m); }
  return out;
}
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));
function finish(S) {
  S.ph = 'end'; const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 점수를 얻지 못했어요', 'No one scored') };
}
export default {
  key: 'dance', title: L('댄스타임', 'Dance Time'), min: 1, max: 10,
  rules: L('폰을 손에 꼭 쥐고 화면의 동작을 박자에 맞춰 춰요. 멈춰! 에서는 움직이면 안 돼요.', "Hold your phone tight and dance the moves to the beat. Don't move on Freeze!"),
  init(S, players, ctx) { Object.assign(S, { id: Math.random().toString(36).slice(2, 8), seed: 1 + Math.floor(ctx.rnd() * 1e9), dj: players.includes(ctx.by) ? ctx.by : players.find((u) => !isBot(u)), order: players, scores: {}, gone: [], ph: 'ready', until: ctx.now() + READY }); },
  input(S, uid, m) { if (m.a === 'sc' && S.ph !== 'ready' && !S.over && m.r === S.id && Number.isFinite(m.v)) S.scores[uid] = Math.max(0, Math.min(MAX, Math.round(m.v))); },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'ready') { S.ph = 'play'; S.until += PLAY; } else if (S.ph === 'play') { S.ph = 'wait'; S.until += 1200; } else finish(S); // wait: 마지막 점수를 받을 틈
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.ph !== 'play' || ctx.now() < (mem.at || 0)) return null;
    mem.at = ctx.now() + 1000; mem.sk ??= 0.4 + ctx.rnd() * 0.35;
    return { a: 'sc', r: S.id, v: MAX * mem.sk * (1 - (S.until - ctx.now()) / PLAY) };
  },
  leave(S, uid) { (S.gone ||= []).push(uid); if (S.dj === uid) S.dj = live(S).find((u) => !isBot(u)); if (!live(S).some((u) => !isBot(u))) finish(S); },
  pub(S, ctx) { return { id: S.id, seed: S.seed, dj: S.dj, order: S.order, scores: S.scores, gone: S.gone || [], ph: S.ph, left: S.until - ctx.now() }; },
  status() { return ''; },
  badge(s, u) { return String(s.scores[u] || 0); },
  view() { return '<div class="g-panel dn-panel"><div class="dn-slot"></div></div>'; },
};
