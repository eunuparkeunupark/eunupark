// 훈민정음(2~10명): 초성 두 개(ㄱㅅ)를 보고 그 초성으로 된 두 글자 낱말을 먼저 대는 게임. 8판, 한 판 20초.
// 먼저 댄 순서로 3·2·1점(그다음도 1점), 이미 나온 낱말은 안 된다. 한 명만 남으면 그 사람이 꼴찌로 판이 끝난다(두 명이면 먼저 댄 사람만 득점).
// 낱말은 끝말잇기 사전(data/ko-nouns.txt)의 두 글자 명사. 예시 답은 판이 끝나면 보여 준다.
import { L as tr, B } from '../i18n.js';
import { loadDict, dict } from './wordchain.js';
import { chosung } from './chosung.js';
import { esc, isBot, live, humans, newId, norm, go, any, say, hush, chatPub, bubble, form, secs, rank, panel, bar } from './kit.js';
const T = { show: 1800, play: 20000, end: 4500 }, ROUNDS = 8, MIN = 40;
let PAIR = null; // 'ㄱㅅ' → 낱말들
export function pairs() {
  if (PAIR || !dict()) return PAIR;
  PAIR = new Map();
  for (const w of dict()) if (/^[가-힣]{2}$/.test(w)) { const c = chosung(w); if (!PAIR.has(c)) PAIR.set(c, []); PAIR.get(c).push(w); }
  return PAIR;
}
function next(S, ctx) {
  if (S.n >= S.total) { finish(S); return; }
  const P = pairs(), ks = [...P.keys()].filter((k) => P.get(k).length >= MIN && !S.used.includes(k));
  S.n++; S.c = any(ks, ctx); S.used.push(S.c); S.got = []; S.last = null; S.ex = []; S.chat = []; go(S, 'show', ctx, T.show);
}
function close(S, ctx) {
  const rest = live(S).filter((u) => !S.got.some((g) => g.u === u)); S.last = rest.length === 1 && S.got.length ? rest[0] : null;
  const L = pairs().get(S.c).filter((w) => !S.got.some((g) => g.w === w)); S.ex = [any(L, ctx), any(L, ctx)].filter((w, i, a) => a.indexOf(w) === i);
  go(S, 'end1', ctx, T.end);
}
function finish(S) {
  S.ph = 'end'; const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: B('아무도 점수를 얻지 못했어요', 'No one scored') };
}
export default {
  key: 'hunmin', title: tr('훈민정음', 'Hangul Words'), min: 2, max: 10,
  rules: tr('초성 두 개로 된 두 글자 낱말을 먼저 대세요. 이미 나온 낱말은 안 돼요.', 'Be first to give a two-syllable Korean word with these consonants. No repeats.'),
  prepare: loadDict, ready: () => !!dict(),
  init(S, players, ctx) { Object.assign(S, { id: newId(), order: players, gone: [], scores: {}, n: 0, total: ROUNDS, used: [], chat: [], seq: 0 }); next(S, ctx); },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'play' || m.a !== 'word' || !live(S).includes(uid) || S.got.some((g) => g.u === uid)) return;
    const w = norm(m.v).slice(0, 12); if (!w) return;
    if (chosung(w) !== S.c || !dict().has(w)) { say(S, uid, w, ctx); return; }
    if (S.got.some((g) => g.w === w)) { say(S, uid, B(`${w} 이미 나옴`, `${w} was already used`), ctx); return; }
    const p = Math.max(1, 3 - S.got.length); S.got.push({ u: uid, w, p }); S.scores[uid] = (S.scores[uid] || 0) + p;
    if (live(S).length - S.got.length < 2) close(S, ctx);
  },
  tick(S, ctx) {
    if (S.over) return false;
    const h = hush(S, ctx); if (ctx.now() < S.until) return h;
    if (S.ph === 'show') go(S, 'play', ctx, T.play); else if (S.ph === 'play') close(S, ctx); else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'play' || S.got.some((g) => g.u === uid)) return null;
    if (mem.n !== S.n) { mem.n = S.n; mem.at = ctx.now() + 5000 + ctx.rnd() * 11000; }
    if (ctx.now() < mem.at) return null;
    mem.at = ctx.now() + 2000; return { a: 'word', v: any(pairs().get(S.c), ctx) };
  },
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); if (S.over) return; if (!humans(S).length || live(S).length < 2) finish(S); else if (S.ph === 'play' && live(S).filter((u) => !S.got.some((g) => g.u === u)).length < 2) close(S, ctx); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), n: S.n, total: S.total, c: S.ph === 'show' ? '' : S.c, got: S.got, last: S.last, ex: S.ph === 'end1' ? S.ex : [], scores: S.scores, chat: chatPub(S) }),
  status: () => '', isBot, badge: (s, u) => String(s.scores[u] || 0),
  under(s, u) { const g = s.got.find((x) => x.u === u); return g && s.ph !== 'end' ? `<span class="dr-ok">${esc(g.w)}</span>` : bubble(s, u); },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') return panel(rank(s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)).map((u) => [u, s.scores[u] || 0, (s.scores[u] || 0) > 0 && (s.scores[u] || 0) === Math.max(...s.order.map((x) => s.scores[x] || 0))]), nm));
    const top = bar(`${s.n}/${s.total}`, s.ph === 'play' ? secs(s) : ''), tiles = `<div class="hm-c">${[...(s.c || '??')].map((c) => `<b${s.c ? '' : ' class="q"'}>${s.c ? c : ''}</b>`).join('')}</div>`;
    const list = s.got.map((g) => `<span class="ok">${esc(g.w)} <i>${nm(g.u)} +${g.p}</i></span>`).join('');
    if (s.ph === 'end1') return panel(`${top}<div class="pt-mid">${tiles}<div class="pt-got">${list}${s.ex.map((w) => `<span>${esc(w)}</span>`).join('')}</div>${s.last ? `<span class="pt-k">${tr(`꼴찌 ${nm(s.last)}`, `Last: ${nm(s.last)}`)}</span>` : s.got.length ? '' : tr('<span class="pt-k">아무도 못 댔어요</span>', '<span class="pt-k">No one got one</span>')}</div>`);
    const mine = s.got.some((g) => g.u === me), can = s.ph === 'play' && s.order.includes(me) && !mine;
    return panel(`${top}<div class="pt-mid">${tiles}<div class="pt-got">${list}</div></div>${can ? form('word', tr('두 글자 낱말', 'Two-syllable word'), 6) : `<span class="pt-k">${s.ph === 'show' ? tr('준비!', 'Ready!') : mine ? tr('성공! 다른 사람을 기다려요', 'Got it! Waiting for the others') : ''}</span>`}`);
  },
};
