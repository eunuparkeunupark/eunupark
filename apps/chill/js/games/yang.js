// 내 게 뭘까?(2~10명): 서로 다음 사람이 맞힐 단어를 써 준다(30초, 안 쓰면 아무 단어나). 내 단어는 나만 못 보고 다른 사람 단어는 칸 아래에 보인다.
// 차례가 오면 말로 질문 하나를 하고, 알겠으면 단어를 친다. 틀리거나 '다음 사람' 을 누르면 넘어감. 먼저 맞힌 순서대로 등수, 마지막 한 명이 꼴찌.
import { L, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { esc, isBot, live, humans, newId, norm, go, any, say, hush, chatPub, bubble, form, secs, rank, panel, bar } from './kit.js';
const T = { write: 30000, turn: 45000, end: 0 };
const TOPICS = LIAR_TOPICS.filter((t) => t.k !== 'country');
const left = (S) => live(S).filter((u) => !S.done.includes(u));
const nextOf = (S, u) => { const o = live(S); return o[(o.indexOf(u) + 1) % o.length]; };
function finish(S) { S.ph = 'end'; S.cur = null; S.over = S.done.length ? { win: [S.done[0]] } : { text: B('아무도 못 맞혔어요', 'No one got it') }; }
function turn(S, u, ctx) { S.cur = u; S.tn++; go(S, 'turn', ctx, T.turn); }
function pass(S, ctx) {
  if (left(S).length < 2 || S.tn >= S.order.length * 8) { finish(S); return; }
  const o = S.order; let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (!left(S).includes(o[i])); turn(S, o[i], ctx);
}
function begin(S, ctx) {
  for (const u of S.order) if (!S.word[u]) { let w; do w = any(any(TOPICS, ctx).words, ctx); while (Object.values(S.word).includes(w)); S.word[u] = w; }
  turn(S, any(live(S), ctx), ctx);
}
export default {
  key: 'yang', title: L('내 게 뭘까?', 'What Am I?'), min: 2, max: 10,
  rules: L('내 단어는 나만 몰라요. 돌아가며 질문하고 내 단어를 먼저 맞히세요.', 'Everyone knows your word but you. Take turns asking questions and be first to guess it.'),
  init(S, players, ctx) {
    Object.assign(S, { id: newId(), order: players, gone: [], word: {}, to: {}, done: [], chat: [], cur: null, tn: 0 });
    for (const u of players) S.to[u] = nextOf(S, u);
    go(S, 'write', ctx, T.write);
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (S.ph === 'write') {
      const v = String(m.v || '').replace(/\s+/g, ' ').trim().slice(0, 20); if (m.a !== 'write' || !v || S.word[S.to[uid]]) return;
      S.word[S.to[uid]] = v; if (S.order.every((u) => S.word[S.to[u]] || isBot(u) || S.gone.includes(u))) begin(S, ctx);
    } else if (uid === S.cur && m.a === 'next') pass(S, ctx);
    else if (uid === S.cur && m.a === 'guess') {
      const v = String(m.v || '').trim().slice(0, 20); if (!v) return;
      if (norm(v) === norm(S.word[uid])) { S.done.push(uid); S.hit = { u: uid, k: S.tn }; } else { say(S, uid, v, ctx); S.miss = { u: uid, k: S.tn }; }
      pass(S, ctx);
    }
  },
  tick(S, ctx) {
    if (S.over) return false;
    const h = hush(S, ctx); if (ctx.now() < S.until) return h;
    if (S.ph === 'write') begin(S, ctx); else pass(S, ctx);
    return true;
  },
  // 로봇: 질문은 못 하니 조금 뒤 넘기고, 차례가 여러 번 돌수록 가끔 맞힌다
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'turn' || S.cur !== uid) return null;
    if (mem.t !== S.tn) { mem.t = S.tn; mem.at = ctx.now() + 2500 + ctx.rnd() * 2500; return null; }
    if (ctx.now() < mem.at) return null; mem.at = Infinity; const r = ctx.rnd(), lap = S.tn / S.order.length;
    return r < Math.min(0.5, lap * 0.12) ? { a: 'guess', v: S.word[uid] } : r < 0.6 ? { a: 'guess', v: any(any(TOPICS, ctx).words, ctx) } : { a: 'next' };
  },
  leave(S, uid, ctx) {
    if (!S.gone.includes(uid)) S.gone.push(uid);
    if (!humans(S).length || live(S).length < 2) { finish(S); return; }
    if (S.ph === 'turn' && (S.cur === uid || left(S).length < 2)) pass(S, ctx);
  },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, tn: S.tn, done: S.done, wrote: S.ph === 'write' ? S.order.filter((u) => S.word[S.to[u]]) : [], word: S.ph === 'end' ? S.word : Object.fromEntries(S.done.map((u) => [u, S.word[u]])), hit: S.hit || null, miss: S.miss || null, chat: chatPub(S) }),
  priv: (S, uid) => (S.ph === 'write' ? { to: S.to[uid], w: S.word[S.to[uid]] || '' } : { word: Object.fromEntries(S.order.filter((u) => u !== uid).map((u) => [u, S.word[u]])) }),
  status: (s, me, nm) => (s.ph === 'turn' ? (s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)) : ''),
  badge: (s, u) => (s.done.includes(u) ? L(`${s.done.indexOf(u) + 1}등`, `#${s.done.indexOf(u) + 1}`) : ''),
  under(s, u, me, priv, over) {
    if (s.ph === 'write') return s.wrote.includes(u) ? L('<span class="dr-ok">썼어요</span>', '<span class="dr-ok">Done</span>') : L('<span class="pt-w q">쓰는 중</span>', '<span class="pt-w q">Writing</span>');
    const b = bubble(s, u); if (b) return b;
    const w = s.word[u] || (u !== me && priv?.word?.[u]);
    return w ? `<span class="pt-w${s.done.includes(u) ? ' ok' : ''}">${esc(w)}</span>` : u === me ? '<span class="pt-w q">?</span>' : '';
  },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') { const o = [...s.done, ...s.order.filter((u) => !s.done.includes(u))]; return panel(rank(o.map((u, i) => [u, s.word[u] || '', !i && s.done.length]), nm)); }
    if (s.ph === 'write') return panel(!s.order.includes(me) ? L('<b class="pt-h">단어 쓰는 중</b>', '<b class="pt-h">Writing words</b>') : `${bar('', secs(s))}<div class="pt-mid"><b class="pt-big">${nm(priv?.to || '')}</b><span class="pt-k">${priv?.w ? L('님이 맞힐 단어를 줬어요', 'has your word to guess') : L('님이 맞힐 단어를 써 주세요', 'Write a word for them to guess')}</span>${priv?.w ? `<b class="pt-h">${esc(priv.w)}</b>` : ''}</div>${priv?.w ? '' : form('write', L('예: 떡볶이', 'e.g. pancake'), 20)}`);
    const my = s.cur === me;
    return panel(`${bar('', secs(s))}<div class="pt-mid"><b class="pt-big">${my ? L('내 차례', 'Your turn') : nm(s.cur)}</b><span class="pt-k">${my ? L('말로 질문하고, 알겠으면 단어를 치세요', 'Ask out loud and type the word when you know it') : s.done.includes(me) ? L('질문에 대답해 주세요', 'Answer the questions') : L('님의 질문에 대답해 주세요', 'is asking. Answer their question')}</span></div>${my ? `${form('guess', L('내 단어는?', 'What is my word?'), 20)}<button class="pt-btn gray" data-a="next">${L('다음 사람', 'Next player')}</button>` : ''}`);
  },
};
