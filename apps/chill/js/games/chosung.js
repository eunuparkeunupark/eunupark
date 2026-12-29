// 초성퀴즈(2~10명): 주제와 초성(ㄱㅇㅇ)을 보고 단어를 먼저 맞히는 게임. 10문제, 한 문제 25초.
// 맞히면 먼저 맞힌 순서대로 10·6·4점, 그다음은 2점. 10초·17초에 글자를 하나씩 보여 준다(3글자 이상이면 둘째도).
// 모두 맞히거나 시간이 다 되면 정답 공개(3초) → 다음 문제. 틀린 답은 칸 아래 말풍선, 맞힌 사람은 초록 '정답!'.
// 제시어는 라이어게임 주제 전부. 화면은 HTML(view), 입력은 app.js 공용 폼(data-a="guess").
import { L, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { fresh } from '../drawui.js';
const T = { q: 25000, reveal: 3000, bubble: 4000, hint1: 10000, hint2: 17000 };
const ROUNDS = 10;
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const isBot = (u) => String(u).startsWith('bot:');
const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));
export function chosung(w) {
  return [...w].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
}

function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
function next(S, ctx) {
  S.n++;
  if (S.n > S.total) { finish(S); return; }
  const TP = S.tps || TOPICS; let tp, w;
  do { tp = TP[Math.floor(ctx.rnd() * TP.length)]; w = tp.words[Math.floor(ctx.rnd() * tp.words.length)]; } while (S.used.includes(w));
  S.used.push(w);
  S.word = w; S.topic = tp.name; S.got = []; S.chat = []; S.round = `${S.id}:${S.n}`;
  const idx = [...w].map((c, i) => (/[가-힣]/.test(c) ? i : -1)).filter((i) => i >= 0).sort(() => ctx.rnd() - 0.5);
  S.hint = idx.slice(0, idx.length >= 3 ? 2 : idx.length >= 2 ? 1 : 0);
  go(S, 'q', ctx, T.q);
}
const long = (t) => ({ name: t.name, words: t.words.filter((w) => [...w.replace(/\s/g, '')].length >= 2) });
const TOPICS = LIAR_TOPICS.map(long);
function reveal(S, ctx) { go(S, 'reveal', ctx, T.reveal); }
function finish(S) {
  S.ph = 'end';
  const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 점수를 얻지 못했어요', 'No one scored') };
}
// 보여 줄 문제: 초성 + 시간이 지나면 힌트 글자
function shown(S, now) {
  if (!S.word) return '';
  const el = now - S.t0, open = S.ph !== 'q' ? null : S.hint.filter((_, k) => el > (k === 0 ? T.hint1 : T.hint2));
  const cs = chosung(S.word);
  return [...S.word].map((c, i) => (open === null || open.includes(i) ? c : cs[i])).join('');
}

export default {
  key: 'chosung', title: L('초성퀴즈', 'Initials Quiz'), min: 2, max: 10,
  rules: L('주제와 초성을 보고 단어를 먼저 맞혀요. 빨리 맞힐수록 점수가 커요.', 'Guess the word from its topic and first consonants. Faster guesses score more.'),
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, n: 0, used: [], scores: {}, seq: 0, gone: [], tps: null, total: ROUNDS });
    const mine = ctx.pack && long({ name: ctx.pack.name, words: ctx.pack.items }); // 내 팩(packs.js): 한 글자 단어는 뺌
    if (mine && mine.words.length >= 3) { S.tps = [mine]; S.total = Math.min(ROUNDS, mine.words.length); }
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || m.a !== 'guess' || S.ph !== 'q' || S.got.includes(uid) || (S.gone || []).includes(uid)) return;
    const v = String(m.v || '').trim().slice(0, 30); if (!v) return;
    if (norm(v) === norm(S.word)) {
      S.scores[uid] = (S.scores[uid] || 0) + ([10, 6, 4][S.got.length] ?? 2);
      S.got.push(uid);
      if (live(S).every((u) => S.got.includes(u))) reveal(S, ctx);
    } else {
      S.chat.push({ u: uid, t: v, k: ++S.seq, at: ctx.now() });
      S.chat = S.chat.slice(-12);
    }
  },
  tick(S, ctx) {
    if (S.over) return false;
    const now = ctx.now();
    const old = S.chat.length; S.chat = S.chat.filter((c) => now - c.at < T.bubble + 1000);
    if (now < S.until) {
      // 힌트가 열리는 순간 다시 보냄
      const el = now - S.t0, h = S.ph === 'q' ? (el > T.hint2 ? 2 : el > T.hint1 ? 1 : 0) : 0;
      if (h !== S.hk) { S.hk = h; return true; }
      return S.chat.length !== old;
    }
    if (S.ph === 'q') reveal(S, ctx); else next(S, ctx);
    S.hk = 0;
    return true;
  },
  // 로봇: 한 번 정해 둔 때에 맞히거나(힌트가 열릴수록 잘 맞힘) 같은 주제의 다른 단어를 친다
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'q' || S.got.includes(uid)) return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 4000 + ctx.rnd() * 6000; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 4000 + ctx.rnd() * 5000;
    const el = (ctx.now() - S.t0) / T.q;
    if (ctx.rnd() < 0.15 + el * 0.5) return { a: 'guess', v: S.word };
    const tp = (S.tps || TOPICS).find((t) => t.name === S.topic) || TOPICS[0];
    return { a: 'guess', v: tp.words[Math.floor(ctx.rnd() * tp.words.length)] };
  },
  leave(S, uid, ctx) {
    (S.gone ||= []).push(uid);
    if (live(S).filter((u) => !isBot(u)).length < 1 || live(S).length < 2) { finish(S); return; }
    if (S.ph === 'q' && live(S).every((u) => S.got.includes(u))) reveal(S, ctx);
  },
  pub(S, ctx) {
    const now = ctx.now(), open = S.ph === 'reveal' || S.ph === 'end';
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, left: S.until - now, n: Math.min(S.n, S.total), total: S.total,
      topic: S.topic, q: shown(S, now), word: open ? S.word : null, got: S.got || [], scores: S.scores, gone: S.gone || [],
      chat: (S.chat || []).map((c) => ({ u: c.u, t: c.t, k: `${S.round}:${c.k}` })),
    };
  },
  status(s) { return s.ph === 'q' ? L('초성을 보고 단어를 맞혀 주세요', 'Guess the word from its consonants') : s.ph === 'reveal' ? L('정답 공개', 'The answer') : ''; },
  badge(s, u) { return String(s.scores[u] || 0); },
  under(s, u) {
    if (s.ph === 'q' && s.got.includes(u)) return L('<span class="dr-ok">정답!</span>', '<span class="dr-ok">Correct!</span>');
    const c = [...s.chat].reverse().find((x) => x.u === u && fresh(x.k, T.bubble));
    return c ? `<span class="dr-say">${esc(c.t)}</span>` : '';
  },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') {
      const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
      return `<div class="g-panel cs-panel"><div class="dr-top"><div class="dr-w"><b>${L('최종 점수', 'Final score')}</b></div></div><div class="dr-card dr-rank cs-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div></div>`;
    }
    const got = s.got.includes(me), rev = s.ph === 'reveal';
    const letters = [...(rev ? s.word : s.q)].map((c) => (c === ' ' ? '<i class="sp"></i>' : `<i class="${/[ㄱ-ㅎ]/.test(c) ? '' : 'open'}">${esc(c)}</i>`)).join('');
    const foot = rev
      ? `<div class="cs-who">${s.got.length ? s.got.map(nm).join(', ') : L('아무도 못 맞혔어요', 'No one got it')}</div>`
      : `<form class="dr-form" data-a="guess"><input class="dr-in" name="cs" maxlength="30" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" autofocus ${got ? L('disabled placeholder="정답! 다른 사람을 기다려요"', 'disabled placeholder="Correct! Waiting for the others"') : L('placeholder="정답 입력"', 'placeholder="Type your guess"')}><button class="dr-go" aria-label="${L('보내기', 'Send')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg></button></form>`;
    return `<div class="g-panel cs-panel"><div class="dr-top"><div class="dr-w"><span class="dr-n">${s.n}/${s.total}</span></div><b class="dr-sec">${rev ? '' : `<span data-until="${s.until}"></span>`}</b></div>
      <div class="cs-q${rev ? ' rev' : ''}"><span class="cs-tp">${esc(s.topic || '')}</span><b class="cs-l">${letters}</b>${rev ? L('<span class="cs-tp">정답</span>', '<span class="cs-tp">Answer</span>') : ''}</div>${foot}</div>`;
  },
};
