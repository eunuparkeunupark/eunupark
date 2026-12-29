// 따라해보세요!(1~8명): 춤 리스트에서 하나를 고르면 1번이 원본 영상을 보고 따라 춘 것을 캠으로 녹화하고,
// 2번은 1번이 춘 것만 보고 따라 추고… 마지막 사람까지(앞 사람 것만 봄). 끝나면 원본 → 1번 → … → 마지막 순서로 보여 주고
// 원본과 마지막 사람 춤을 나란히 놓고 AI(브라우저 MediaPipe Pose, js/copydance.js)가 100점 만점으로 매긴다.
// 영상은 상태에 싣지 않는다: 녹화한 사람이 DataChannel 로 모두에게 보내고(copydance.js) 다 보내면 'sent'.
// 단계(차례인 사람 기준): load(앞 영상 받는 중) → watch(앞 영상 보기) → count(3·2·1) → rec(녹화) → send(보내기) → 다음 사람.
import { L, B } from '../i18n.js';
import { danceById, viewHTML } from '../copydance.js';
const T = { load: 25000, count: 3000, send: 45000, score: 40000, gap: 400 };
const segLen = (S) => S.dance.dur * 1000 + T.gap;
function go(S, ph, ctx, ms) { S.ph = ph; S.until = ctx.now() + ms; }
// 차례 사람이 볼 영상: 바로 앞에서 성공한 사람 것, 없으면 원본(-1)
const srcOf = (S, i) => { for (let k = i - 1; k >= 0; k--) if (S.clips.includes(k)) return k; return -1; };
function next(S, ctx) {
  S.i++;
  while (S.i < S.order.length && String(S.order[S.i]).startsWith('bot:')) { S.skip.push(S.i); S.i++; } // 로봇은 춤을 못 춤
  if (S.i < S.order.length) { go(S, 'load', ctx, T.load); return; }
  if (!S.clips.length) { S.ph = 'final'; S.over = { text: B('녹화된 춤이 없어요', 'No dances recorded') }; return; }
  S.segs = [-1, ...S.clips];
  go(S, 'reveal', ctx, S.segs.length * segLen(S));
}
function finish(S) { S.ph = 'final'; const u = S.order[S.clips[S.clips.length - 1]]; S.over = { text: S.score != null ? B(`${S.score}점`, `${S.score} pts`) : B('채점하지 못했어요', "Couldn't score it"), u }; }

export default {
  key: 'copy', title: L('따라해보세요!', 'Copy the Dance'), min: 1, max: 8,
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, ph: 'pick', dance: null, i: 0, until: 0, clips: [], skip: [], segs: [], score: null });
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (m.a === 'dance' && S.ph === 'pick') {
      const d = danceById(String(m.v || '')); if (!d) return;
      S.dance = { id: d.id, name: d.name, dur: Math.max(3, Math.min(20, +d.dur || 10)) };
      S.i = -1; next(S, ctx); return;
    }
    // AI 점수(호스트 브라우저가 계산해서 넣는다)
    if (m.a === 'score' && (S.ph === 'reveal' || S.ph === 'score') && S.score == null && Number.isFinite(+m.v)) {
      S.score = Math.max(0, Math.min(100, Math.round(+m.v)));
      if (S.ph === 'score') finish(S);
      return;
    }
    if (uid !== S.order[S.i]) return;
    if (m.a === 'watching' && S.ph === 'load') go(S, 'watch', ctx, segLen(S));
    else if (m.a === 'sent' && (S.ph === 'rec' || S.ph === 'send')) { S.clips.push(S.i); next(S, ctx); }
    else if (m.a === 'fail' && ['load', 'watch', 'count', 'rec', 'send'].includes(S.ph)) { S.skip.push(S.i); next(S, ctx); }
  },
  tick(S, ctx) {
    if (S.over || S.ph === 'pick' || ctx.now() < S.until) return false;
    if (S.ph === 'load' || S.ph === 'send') { S.skip.push(S.i); next(S, ctx); }
    else if (S.ph === 'watch') go(S, 'count', ctx, T.count);
    else if (S.ph === 'count') go(S, 'rec', ctx, S.dance.dur * 1000 + 300);
    else if (S.ph === 'rec') go(S, 'send', ctx, T.send);
    else if (S.ph === 'reveal') { if (S.score != null) finish(S); else go(S, 'score', ctx, T.score); }
    else if (S.ph === 'score') finish(S);
    return true;
  },
  leave(S, uid, ctx) { const k = S.order.indexOf(uid); if (k === S.i && ['load', 'watch', 'count', 'rec', 'send'].includes(S.ph)) { S.skip.push(S.i); next(S, ctx); } },
  pub(S, ctx) {
    return { id: S.id, order: S.order, ph: S.ph, i: S.i, cur: ['load', 'watch', 'count', 'rec', 'send'].includes(S.ph) ? S.order[S.i] : null, dance: S.dance, clips: S.clips, skip: S.skip, segs: S.segs, src: S.ph !== 'pick' ? srcOf(S, S.i) : -1, score: S.ph === 'final' ? S.score : null, left: S.until - ctx.now(), seg: S.dance ? segLen(S) : 0 };
  },
  status(s, me, nm) {
    if (s.ph === 'pick') return L('춤을 골라 주세요', 'Pick a dance');
    if (s.ph === 'reveal') return L('원본부터 차례대로', 'In order, from the original');
    if (s.ph === 'score') return L('AI 채점 중', 'AI is scoring');
    if (!s.cur) return '';
    const w = s.cur === me ? L('내', 'you') : `${nm(s.cur)}`;
    return { load: L(`${w} 차례 준비`, `Getting ready: ${w}`), watch: L(`${w}가 보는 중`, `Watching: ${w}`), count: L(`${w} 차례`, `Up next: ${w}`), rec: L(`${w}가 추는 중`, `Dancing: ${w}`), send: L(`${w} 영상 보내는 중`, `Sending video: ${w}`) }[s.ph] || '';
  },
  badge(s, u) { const k = s.order.indexOf(u); if (k < 0) return ''; return s.skip.includes(k) ? L('건너뛰기', 'Skip') : String(k + 1); },
  // 녹화 중인 사람 칸은 빨갛게 채움(디자인)
  tileCls(s, u) { return s.cur === u && s.ph === 'rec' ? 'rec' : ''; },
  view(s, priv, me, nm) { return viewHTML(s, me, nm); },
};
