// 뭘 그렸게?(2~10명, 그림 맞히기): 차례인 사람이 단어 셋 중 하나를 골라(12초) 그리고(80초), 나머지는 정답을 친다.
// 정답이면 먼저 맞힌 순서대로 10·8·6·4·3점, 그린 사람은 맞힌 사람마다 2점. 모두 맞히거나 시간이 다 되면 정답 공개(5초) → 다음 사람.
// 시간이 반쯤 지나면 글자 하나(4글자 넘으면 3분의 2 지점에 하나 더)를 보여 준다. 사람마다 한 번(3명 이하면 두 번)씩 그리면 끝.
// 그림(획)은 상태에 싣지 않는다: 그리는 사람이 DataChannel 'cmk' 로 모두에게(js/drawui.js). 로봇은 그리지 않고 가끔 맞힌다.
// 제시어는 라이어게임 주제 중 그리기 쉬운 것.
import { L, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { drawView, fresh } from '../drawui.js';
const T = { choose: 12000, draw: 80000, reveal: 5000, bubble: 4000 };
const TOPICS = LIAR_TOPICS.filter((t) => !['movie', 'country'].includes(t.k));
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const isBot = (u) => String(u).startsWith('bot:');
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\s\-'’.]+/g, '').toLowerCase();
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));
const guessers = (S) => live(S).filter((u) => u !== S.drawer);

function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
function pick3(S, ctx) {
  const TP = S.tps || TOPICS;
  const out = [];
  while (out.length < 3) {
    const tp = TP[Math.floor(ctx.rnd() * TP.length)], w = tp.words[Math.floor(ctx.rnd() * tp.words.length)];
    if (!out.some((o) => o.w === w)) out.push({ t: tp.name, w });
  }
  return out;
}
// 다음 그릴 사람(로봇·나간 사람은 건너뜀). 다 돌았으면 끝
function nextTurn(S, ctx) {
  for (;;) {
    S.turn++;
    if (S.turn >= S.queue.length) { finish(S); return; }
    const u = S.queue[S.turn];
    if (!isBot(u) && !(S.gone || []).includes(u)) break;
  }
  S.drawer = S.queue[S.turn]; S.round = `${S.id}:${S.turn}`;
  S.opts = pick3(S, ctx); S.word = null; S.topic = null; S.got = []; S.chat = []; S.hint = [];
  go(S, 'choose', ctx, T.choose);
}
function choose(S, k, ctx) {
  const o = S.opts[k] || S.opts[0];
  S.word = o.w; S.topic = o.t;
  // 보여 줄 글자 자리(띄어쓰기 빼고)
  const idx = [...S.word].map((c, i) => (c === ' ' ? -1 : i)).filter((i) => i >= 0).sort(() => ctx.rnd() - 0.5);
  S.hint = idx.slice(0, [...S.word].length > 4 ? 2 : [...S.word].length > 1 ? 1 : 0);
  go(S, 'draw', ctx, T.draw);
}
function reveal(S, ctx) { go(S, 'reveal', ctx, T.reveal); }
function finish(S) {
  S.ph = 'end';
  const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 점수를 얻지 못했어요', 'No one scored') };
}
function mask(S, now) {
  if (!S.word) return '';
  const el = now - S.t0, shown = S.hint.filter((_, k) => el > T.draw * (k === 0 ? 0.5 : 0.67));
  return [...S.word].map((c, i) => (c === ' ' ? ' ' : shown.includes(i) ? c : '_')).join('');
}

export default {
  key: 'draw', title: L('뭘 그렸게?', 'What Did I Draw?'), min: 2, max: 10,
  rules: L('차례인 사람이 단어를 골라 그리고, 나머지는 무엇을 그렸는지 맞혀요. 빨리 맞힐수록 점수가 커요.', 'Take turns drawing a word while the others guess. Faster guesses score more.'),
  init(S, players, ctx) {
    const humans = players.filter((u) => !isBot(u));
    const laps = humans.length <= 3 ? 2 : 1;
    const queue = []; for (let l = 0; l < laps; l++) queue.push(...players);
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, queue, turn: -1, scores: {}, seq: 0, gone: [], tps: ctx.pack ? [{ name: ctx.pack.name, words: ctx.pack.items }] : null }); // tps = 내 팩(packs.js)
    nextTurn(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (m.a === 'word' && S.ph === 'choose' && uid === S.drawer) { choose(S, +m.v || 0, ctx); return; }
    if (m.a === 'guess' && S.ph === 'draw' && uid !== S.drawer && !S.got.includes(uid) && !(S.gone || []).includes(uid)) {
      const v = String(m.v || '').trim().slice(0, 30); if (!v) return;
      if (norm(v) === norm(S.word)) {
        const pts = [10, 8, 6, 4][S.got.length] ?? 3;
        S.scores[uid] = (S.scores[uid] || 0) + pts;
        S.scores[S.drawer] = (S.scores[S.drawer] || 0) + 2;
        S.got.push(uid);
        if (guessers(S).every((u) => S.got.includes(u))) reveal(S, ctx);
      } else {
        S.chat.push({ u: uid, t: v, k: ++S.seq, at: ctx.now() });
        S.chat = S.chat.slice(-12);
      }
    }
  },
  tick(S, ctx) {
    if (S.over) return false;
    const now = ctx.now();
    const old = S.chat.length; S.chat = S.chat.filter((c) => now - c.at < T.bubble + 1000);
    if (now < S.until) return S.chat.length !== old;
    if (S.ph === 'choose') choose(S, 0, ctx);
    else if (S.ph === 'draw') reveal(S, ctx);
    else if (S.ph === 'reveal') nextTurn(S, ctx);
    return true;
  },
  // 로봇: 그림은 못 보니 같은 주제에서 아무거나 치다가, 시간이 지날수록 맞힐 확률이 커짐
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'draw' || uid === S.drawer || S.got.includes(uid)) return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 7000 + ctx.rnd() * 6000; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 6000 + ctx.rnd() * 6000;
    const el = (ctx.now() - S.t0) / T.draw;
    if (ctx.rnd() < el * 0.45) return { a: 'guess', v: S.word };
    const tp = (S.tps || TOPICS).find((t) => t.name === S.topic) || TOPICS[0];
    return { a: 'guess', v: tp.words[Math.floor(ctx.rnd() * tp.words.length)] };
  },
  leave(S, uid, ctx) {
    (S.gone ||= []).push(uid);
    if (live(S).filter((u) => !isBot(u)).length < 1 || live(S).length < 2) { finish(S); return; }
    if (uid === S.drawer && (S.ph === 'choose' || S.ph === 'draw')) reveal(S, ctx);
    else if (S.ph === 'draw' && guessers(S).length && guessers(S).every((u) => S.got.includes(u))) reveal(S, ctx);
  },
  pub(S, ctx) {
    const now = ctx.now(), open = S.ph === 'reveal' || S.ph === 'end';
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, cur: S.ph === 'end' ? null : S.drawer, left: S.until - now,
      topic: S.ph === 'draw' || open ? S.topic : null, mask: S.ph === 'draw' ? mask(S, now) : '', word: open ? S.word : null,
      got: S.got || [], scores: S.scores, chat: (S.chat || []).map((c) => ({ u: c.u, t: c.t, k: `${S.round}:${c.k}` })),
      n: S.turn + 1, total: S.queue.length, gone: S.gone || [],
    };
  },
  priv(S, uid) {
    if (uid !== S.drawer) return {};
    return S.ph === 'choose' ? { opts: S.opts.map((o) => o.w) } : S.word ? { word: S.word } : {};
  },
  status(s, me, nm) {
    if (s.ph === 'choose') return s.cur === me ? L('그릴 단어를 골라 주세요', 'Pick a word to draw') : L(`${nm(s.cur)} 단어 고르는 중`, `${nm(s.cur)} is picking a word`);
    if (s.ph === 'draw') return s.cur === me ? L('그려 주세요', 'Draw it') : L(`${nm(s.cur)} 그리는 중`, `${nm(s.cur)} is drawing`);
    if (s.ph === 'reveal') return L('정답 공개', 'The answer');
    return '';
  },
  badge(s, u) { return String(s.scores[u] || 0); },
  // 칸 아래: 맞힌 사람은 초록 '정답!', 틀린 답은 4초 말풍선
  under(s, u) {
    if (s.ph === 'draw' && s.got.includes(u)) return L('<span class="dr-ok">정답!</span>', '<span class="dr-ok">Correct!</span>');
    const c = [...s.chat].reverse().find((x) => x.u === u && fresh(x.k, T.bubble));
    return c ? `<span class="dr-say">${esc(c.t)}</span>` : '';
  },
  view(s, priv, me, nm, ui, over) { return drawView(s, me, nm, over); },
};
