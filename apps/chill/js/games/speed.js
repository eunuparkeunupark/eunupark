// 스피드 퀴즈(2~10명): 돌아가며 60초 동안 한 명만 단어를 보고 말로 설명하고, 나머지는 정답을 친다.
// 맞히면 설명한 사람과 맞힌 사람 둘 다 1점, 바로 다음 단어. 어려우면 통과. 단어를 그대로 말하면 안 된다.
import { L, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { esc, isBot, live, humans, newId, norm, go, any, mix, say, hush, chatPub, bubble, form, secs, rank, panel, bar } from './kit.js';
const T = { show: 4000, play: 60000, rest: 5000 };
const TOPICS = LIAR_TOPICS.filter((t) => t.k !== 'country');
function word(S, ctx) { if (!S.pool.length) S.pool = mix(S.tp.words, ctx); S.word = S.pool.pop(); S.wn++; }
function next(S, ctx) {
  do S.n++; while (S.n <= S.queue.length && S.gone.includes(S.queue[S.n - 1]));
  if (S.n > S.queue.length) { finish(S); return; }
  S.cur = S.queue[S.n - 1]; S.tp = any(S.tps, ctx); S.pool = []; S.got = []; word(S, ctx); go(S, 'show', ctx, T.show);
}
function finish(S) { S.ph = 'end'; S.cur = null; const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0)); S.over = top ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 못 맞혔어요', 'No one got it') }; }
export default {
  key: 'speed', title: L('스피드 퀴즈', 'Speed Quiz'), min: 2, max: 10,
  rules: L('한 명이 60초 동안 단어를 말로 설명하고 나머지가 맞혀요. 맞히면 둘 다 1점이에요.', 'One player describes words for 60 seconds while the others guess. A right answer gives both a point.'),
  init(S, players, ctx) {
    const h = players.filter((u) => !isBot(u));
    Object.assign(S, { id: newId(), order: players, gone: [], queue: h.length <= 3 ? [...h, ...h] : h, n: 0, wn: 0, scores: {}, chat: [], got: [], tps: ctx.pack ? [{ name: ctx.pack.name, words: ctx.pack.items }] : TOPICS });
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'play') return;
    if (m.a === 'skip' && uid === S.cur) { if (ctx.now() - (S.skAt || 0) > 600) { S.skAt = ctx.now(); S.got.push({ w: S.word }); word(S, ctx); } }
    else if (m.a === 'guess' && uid !== S.cur) {
      const v = String(m.v || '').trim().slice(0, 30); if (!v) return;
      if (norm(v) !== norm(S.word)) { say(S, uid, v, ctx); return; }
      for (const u of [uid, S.cur]) S.scores[u] = (S.scores[u] || 0) + 1;
      S.got.push({ w: S.word, u: uid }); S.hit = { u: uid, w: S.word, k: S.wn }; word(S, ctx);
    }
  },
  tick(S, ctx) {
    if (S.over) return false;
    const h = hush(S, ctx); if (S.gone.includes(S.cur) && S.ph !== 'rest') { next(S, ctx); return true; }
    if (ctx.now() < S.until) return h;
    if (S.ph === 'show') go(S, 'play', ctx, T.play); else if (S.ph === 'play') go(S, 'rest', ctx, T.rest); else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'play' || uid === S.cur) return null;
    if (mem.w !== S.wn) { mem.w = S.wn; mem.at = ctx.now() + 5000 + ctx.rnd() * 6000; return null; }
    if (ctx.now() < mem.at) return null; mem.at = ctx.now() + 4000 + ctx.rnd() * 4000;
    return { a: 'guess', v: ctx.rnd() < 0.4 ? S.word : any(S.tp.words, ctx) };
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length || live(S).length < 2) finish(S); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, n: S.n, total: S.queue.length, topic: S.tp?.name || '', scores: S.scores, cnt: S.got.filter((g) => g.u).length, got: S.ph === 'rest' ? S.got : [], hit: S.hit || null, chat: chatPub(S) }),
  priv: (S, uid) => (uid === S.cur && S.ph === 'play' ? { word: S.word } : {}),
  status: () => '', badge: (s, u) => String(s.scores[u] || 0), under: (s, u) => (s.ph === 'play' ? bubble(s, u) : ''),
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') { const o = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), t = s.scores[o[0]] || 0; return panel(rank(o.map((u) => [u, String(s.scores[u] || 0), t > 0 && (s.scores[u] || 0) === t]), nm)); }
    const my = s.cur === me, top = bar(`${s.n}/${s.total}`, s.ph === 'rest' ? '' : secs(s));
    if (s.ph === 'show') return panel(`${top}<div class="pt-mid"><span class="pt-k">${esc(s.topic)}</span><b class="pt-big">${my ? L('내가 설명', 'You explain') : nm(s.cur)}</b><span class="pt-k">${my ? L('단어를 보고 말로만 설명하세요', 'Describe the word out loud') : L('님의 설명을 듣고 맞히세요', 'is explaining. Listen and guess')}</span></div>`);
    if (s.ph === 'rest') return panel(`${top}<div class="pt-mid"><b class="pt-big">${L(`${s.cnt}개`, `${s.cnt} items`)}</b><div class="pt-got">${s.got.map((g) => `<span class="${g.u ? 'ok' : ''}">${esc(g.w)}</span>`).join('')}</div></div>`);
    return panel(`${top}<div class="pt-mid"><span class="pt-k">${esc(s.topic)}</span><b class="pt-big w">${my ? esc(priv?.word || '') : nm(s.cur)}</b><span class="pt-k">${L(`${s.cnt}개 맞힘`, `${s.cnt} correct`)}</span></div>${my ? L('<button class="pt-btn gray" data-a="skip">통과</button>', '<button class="pt-btn gray" data-a="skip">Pass</button>') : form('guess', L('정답 입력', 'Type your guess'))}`);
  },
};
