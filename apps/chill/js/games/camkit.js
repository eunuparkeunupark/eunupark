// 캠 게임(오렌지 게임·눈싸움·참참참·무궁화 꽃이 피었습니다·냠냠·누구 눈코입?) 규칙의 공통 부분.
// 얼굴·움직임은 각자 브라우저가 자기 캠으로 재서(js/camsense.js) 결과만 호스트에게 보낸다.
// 시작 = 'ready': 모두 얼굴이 잡히면(입력 'cam') 넘어가고, 20초가 지나면 잡힌 사람끼리 시작한다.
import { B } from '../i18n.js';
export const isBot = (u) => String(u).startsWith('bot:');
export const live = (S) => S.order.filter((u) => !S.gone.includes(u));
export const humans = (S) => live(S).filter((u) => !isBot(u));
export const has = (S, u) => isBot(u) || !!S.cam[u]; // 캠이 잡힌 사람(로봇은 늘)
export function go(S, ph, ctx, ms) { S.ph = ph; S.until = ctx.now() + ms; }
export function setup(S, players, ctx, o = {}) {
  Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, n: 0, scores: {}, cam: {}, gone: [], ...o });
  go(S, 'ready', ctx, 20000);
}
// 'ready' 단계: 준비가 끝나면 true. 아무도 캠이 없으면 판을 끝낸다
export function ready(S, ctx, need = 1) { // need = 캠이 있어야 하는 사람 수(로봇 포함)
  if (S.all == null && humans(S).every((u) => S.cam[u])) { S.all = true; S.until = Math.min(S.until, ctx.now() + 900); }
  if (ctx.now() < S.until) return false;
  if (!humans(S).some((u) => S.cam[u]) || live(S).filter((u) => has(S, u)).length < need) { S.ph = 'end'; S.over = { text: need > 1 ? B('캠을 켠 사람이 두 명은 있어야 해요', 'At least two people need a camera on') : B('캠을 켠 사람이 없어요', 'No one has a camera on') }; }
  return true;
}
export const camIn = (S, uid, m) => { if (m.a !== 'cam') return false; S.cam[uid] = 1; return true; };
export const add = (S, u, v) => { S.scores[u] = (S.scores[u] || 0) + v; };
export function finish(S) {
  S.ph = 'end'; S.until = 0;
  const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 점수를 얻지 못했어요', 'No one scored') };
}
export function leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length) finish(S); }
// left 는 games.js 의 recvPub 이 받는 사람 시계의 until 로 바꾼다
export const pub = (S, ctx, o) => ({ id: S.id, round: `${S.id}:${S.n}`, order: S.order, ph: S.ph, left: Math.max(0, S.until - ctx.now()), n: S.n, total: S.total, scores: S.scores, cam: S.cam, gone: S.gone, ...o });
export const badge = (s, u) => String(s.scores[u] || 0);
export const view = () => '<div class="cb-slot"></div>';
