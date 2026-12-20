// 표정 따라하기(1~10명): 표정 미션 6개. 미션마다 그림을 보여 주고(3초 카운트다운) 5초 동안 따라 하면,
// 각자 브라우저가 자기 캠으로 표정 점수(0~100, MediaPipe Face Landmarker 의 blendshape)를 재서 가장 높았던 값을 호스트에게 보낸다.
// 채점(1.2초 늦게 온 점수까지) → 공개(6초): 가장 잘한 순간 사진 + 점수, 1등 +3. 점수 = 표정 점수 / 10 + 1등 보너스.
// 점수 재기·사진은 js/faceui.js(서버 저장 없음, 사진은 DataChannel 'fxs').
const T = { show: 3200, go: 5000, judge: 1300, reveal: 6000 };
const ROUNDS = 6;
// k = 채점 공식(faceui.js 의 SCORE), f = 그림(눈·눈썹·입·코)
export const MISSIONS = [
  { k: 'smile', t: '활짝 웃기', f: { e: 'happy', m: 'grin' } },
  { k: 'surprise', t: '깜짝 놀라기', f: { e: 'wide', b: 'up', m: 'o' } },
  { k: 'wink', t: '윙크하기', f: { e: 'wink', m: 'smile' } },
  { k: 'kiss', t: '뽀뽀 입술', f: { e: 'dot', m: 'kiss' } },
  { k: 'angry', t: '화난 얼굴', f: { e: 'dot', b: 'angry', m: 'flat', n: 1 } },
  { k: 'sad', t: '슬픈 얼굴', f: { e: 'dot', b: 'sad', m: 'frown' } },
  { k: 'ah', t: '입 크게 아~', f: { e: 'dot', m: 'big' } },
  { k: 'shut', t: '눈 꼭 감기', f: { e: 'shut', m: 'flat' } },
  { k: 'brow', t: '눈썹만 올리기', f: { e: 'dot', b: 'up', m: 'flat' } },
  { k: 'smirk', t: '한쪽 입꼬리만 올리기', f: { e: 'dot', m: 'smirk' } },
  { k: 'side', t: '입 옆으로 삐죽', f: { e: 'dot', m: 'side' } },
  { k: 'sneer', t: '코 찡긋', f: { e: 'happy', m: 'flat', n: 1 } },
  { k: 'poker', t: '포커페이스', f: { e: 'dot', m: 'flat' } },
];
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));

function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
function next(S, ctx) {
  if (S.n >= ROUNDS) { finish(S); return; }
  S.n++;
  let m; do m = Math.floor(ctx.rnd() * MISSIONS.length); while (S.used.includes(m));
  S.used.push(m); S.m = m; S.got = {}; S.pts = {}; S.round = `${S.id}:${S.n}`;
  go(S, 'show', ctx, T.show);
}
function judge(S, ctx) {
  const vals = live(S).map((u) => S.got[u] || 0), top = Math.max(0, ...vals);
  for (const u of live(S)) {
    const v = S.got[u] || 0, p = Math.round(v / 10) + (top > 0 && v === top ? 3 : 0);
    S.pts[u] = p; S.scores[u] = (S.scores[u] || 0) + p;
  }
  S.best = top > 0 ? live(S).filter((u) => (S.got[u] || 0) === top) : [];
  go(S, 'reveal', ctx, T.reveal);
}
function finish(S) {
  S.ph = 'end';
  const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: 'No one scored' };
}

export default {
  key: 'face', title: '표정 따라하기', min: 1, max: 10,
  rules: '그림의 표정을 캠으로 따라 하면 AI 가 점수를 매겨요.',
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, n: 0, used: [], scores: {}, gone: [] });
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || m.a !== 'sc' || m.r !== S.round || !(S.ph === 'go' || S.ph === 'judge')) return;
    const v = Math.max(0, Math.min(100, Math.round(+m.v || 0)));
    if (v > (S.got[uid] || 0)) S.got[uid] = v;
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'show') go(S, 'go', ctx, T.go);
    else if (S.ph === 'go') go(S, 'judge', ctx, T.judge);
    else if (S.ph === 'judge') judge(S, ctx);
    else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'go') return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 800 + ctx.rnd() * 3500; mem.v = Math.round(25 + ctx.rnd() * 65); return null; }
    if (mem.done === S.round || ctx.now() < mem.at) return null;
    mem.done = S.round;
    return { a: 'sc', r: S.round, v: mem.v };
  },
  leave(S, uid) {
    (S.gone ||= []).push(uid);
    if (live(S).filter((u) => !isBot(u)).length < 1) finish(S);
  },
  pub(S) {
    const open = S.ph === 'reveal' || S.ph === 'end', M = MISSIONS[S.m] || MISSIONS[0];
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, until: S.until, n: S.n, total: ROUNDS,
      k: M.k, t: M.t, f: M.f, got: open ? S.got : null, pts: open ? S.pts : null, best: open ? S.best || [] : [], scores: S.scores, gone: S.gone || [],
    };
  },
  status(s) { return s.ph === 'show' ? '그림을 보고 준비하세요' : s.ph === 'go' ? '지금 따라 하세요!' : s.ph === 'judge' ? '채점 중' : ''; },
  badge(s, u) { return String(s.scores[u] || 0); },
  under(s, u) { return s.ph === 'reveal' && s.got ? `<span class="fc-u${s.best.includes(u) ? ' best' : ''}">${s.got[u] || 0}</span>` : ''; },
  view() { return '<div class="g-panel fc-panel"><div class="fc-slot"></div></div>'; },
};
