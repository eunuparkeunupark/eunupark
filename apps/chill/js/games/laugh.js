// 웃음 참기(2~10명): 한 명씩 돌아가며 30초 동안 친구들을 웃긴다. 웃은 사람은 그 순간 사진이 찍히고 탈락.
// 웃긴 사람 = 한 명당 +2, 끝까지 참은 사람 +3. 얼굴을 3.5초 넘게 가려도 탈락.
import { live, humans, has, go, setup, ready, camIn, add, finish, leave, pub, badge, view } from './camkit.js';
const T = { show: 5000, go: 30000, judge: 900, reveal: 6000 };
// 웃기는 사람에게 주는 미션(셋 중 마음대로, 안 해도 됨)
export const TIPS = ['콧구멍 크게 벌리기', '사투리로 자기소개', '오리처럼 노래하기', '느끼하게 윙크하기', '아기 목소리로 밥 달라고 하기', '선생님 성대모사', '턱 밑에서 얼굴 비추기', '눈썹만으로 춤추기', '말 이빨 보여 주기', '슬픈 목소리로 라면 끓이는 법', '방귀 소리 세 가지', '화난 햄스터', '뉴스 앵커처럼 오늘 점심 말하기', '카메라에 아주 천천히 다가오기', '이중턱 만들기', '립싱크로 사랑 고백', '외계인 말투로 인사', '코로 이름 쓰기', '할머니처럼 랩하기', '재채기 나올 듯 말 듯', '혀로 코 닿기 도전', '갑자기 정색하기', '염소 소리로 생일 축하', '홈쇼핑처럼 옆에 있는 물건 팔기'];

const defs = (S) => live(S).filter((u) => u !== S.star);
function next(S, ctx) {
  while (S.queue.length && S.gone.includes(S.queue[0])) S.queue.shift();
  if (!S.queue.length || live(S).length < 2) { finish(S); return; }
  S.n++; S.star = S.queue.shift(); S.fell = {}; S.pts = {};
  S.tips = [];
  while (S.tips.length < 3) { const i = Math.floor(ctx.rnd() * TIPS.length); if (!S.used.includes(i)) { S.used.push(i); S.tips.push(TIPS[i]); } if (S.used.length >= TIPS.length) S.used = []; }
  go(S, 'show', ctx, T.show);
}
function out(S, uid, ctx) {
  if (S.ph !== 'go' && S.ph !== 'judge') return;
  if (uid === S.star || S.fell[uid] != null || S.gone.includes(uid)) return;
  S.fell[uid] = ctx.now() - S.t0;
  if (S.ph === 'go' && defs(S).every((u) => S.fell[u] != null || !has(S, u))) go(S, 'judge', ctx, T.judge);
}
function reveal(S, ctx) {
  for (const u of defs(S)) if (S.fell[u] != null) S.pts[S.star] = (S.pts[S.star] || 0) + 2; else if (has(S, u)) S.pts[u] = 3;
  for (const u in S.pts) add(S, u, S.pts[u]);
  go(S, 'reveal', ctx, T.reveal);
}
export default {
  key: 'laugh', title: '웃음 참기', min: 2, max: 10,
  rules: '한 명이 웃기고 나머지는 참아요. 웃으면 그 순간이 찍히고 탈락이에요.',
  init(S, players, ctx) {
    setup(S, players, ctx, { used: [], star: '', fell: {}, pts: {}, tips: [] });
    const h = humans(S), laps = h.length <= 2 ? 2 : 1;
    S.queue = Array.from({ length: laps }, () => h).flat().slice(0, 10); S.total = S.queue.length;
  },
  input(S, uid, m, ctx) { if (S.over || camIn(S, uid, m)) return; if (m.a === 'out' && m.r === `${S.id}:${S.n}`) out(S, uid, ctx); },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'ready') { if (!ready(S, ctx)) return false; if (!S.over) next(S, ctx); return true; }
    if (S.gone.includes(S.star) && S.ph !== 'reveal') { next(S, ctx); return true; }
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
    if (mem.r !== r) { mem.r = r; mem.at = ctx.rnd() < 0.6 ? ctx.now() + 5000 + ctx.rnd() * 23000 : Infinity; }
    return S.fell[uid] == null && ctx.now() >= mem.at ? { a: 'out', r } : null;
  },
  leave, badge, view,
  pub: (S, ctx) => pub(S, ctx, { star: S.star, tips: S.tips, fell: S.fell, pts: S.ph === 'reveal' || S.ph === 'end' ? S.pts : null }),
};
