// 텔레스트레이션(2~10명, 그림 전화기): 모두가 자기 낱말을 동시에 그리고(60초) → 옆 사람 그림을 보고 낱말로 적고(35초) → 그 낱말을 다시 그리고…
// 마지막에 책(사람마다 하나)을 한 장씩 넘기며 얼마나 망가졌는지 본다. 로봇은 못 그리므로 사람만 돌아간다(두 명이면 두 바퀴).
// 책 b 의 s 번째 장은 (b + s) 번째 사람이 한다: 짝수 장 = 그림, 홀수 장 = 낱말. 장 수는 늘 짝수(마지막은 낱말), 많아도 8장.
// 그림은 상태에 싣지 않는다: 그린 사람이 DataChannel 'tdw' 로 모두에게(js/teleui.js). 다른 책의 낱말은 공개 전에 보내지 않는다.
import { L as tr, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { esc, isBot, live, humans, newId, norm, go, any, panel, secs } from './kit.js';
const T = { draw: 60000, guess: 35000, pass: 1300, text: 3200, pic: 4200, hold: 12000 };
const WORDS = LIAR_TOPICS.filter((t) => !['movie', 'country'].includes(t.k)).flatMap((t) => t.words);
export const steps = (n) => (n < 3 ? 2 : n === 3 ? 4 : Math.min(8, n - n % 2));
const who = (S, b, s) => S.h[(b + s) % S.h.length];
const bookOf = (S, u, s = S.s) => { const n = S.h.length, i = S.h.indexOf(u); return i < 0 ? -1 : (((i - s) % n) + n) % n; };
const text = (S, b, s) => { for (let k = s - 1; k >= 0; k--) if (k % 2 && S.t[b][k]) return S.t[b][k]; return S.w[b]; }; // s 장을 하는 사람이 받을 낱말
const todo = (S) => S.h.filter((u) => !S.gone.includes(u) && !S.done.includes(u));
function step(S, ctx) { S.done = []; go(S, S.s % 2 ? 'guess' : 'draw', ctx, S.s % 2 ? T.guess : T.draw); }
function round(S, ctx) {
  S.n++; S.h = humans(S); S.s = 0; S.round = `${S.id}:${S.n}`; S.w = []; S.t = S.h.map(() => []); S.pics = {};
  const L = S.words || WORDS; for (const _ of S.h) { let w; do w = any(L, ctx); while (S.used.includes(w) && S.used.length < L.length); S.used.push(w); S.w.push(w); }
  step(S, ctx);
}
function turn(S, ctx) { // 다음 장 → 책을 다 돌았으면 공개
  if (++S.s < S.total) { step(S, ctx); return; }
  S.all.push(...S.h.map((o, b) => ({ r: S.round, b, o, w: S.w[b], p: Array.from({ length: S.total }, (_, s) => (s % 2 ? { u: who(S, b, s), t: S.t[b][s] || '' } : { u: who(S, b, s), d: 1 })) })));
  S.rb = S.all.length - S.h.length; S.rp = 0; go(S, 'reveal', ctx, T.text);
}
function page(S, ctx) {
  if (S.rp < S.total) { S.rp++; go(S, 'reveal', ctx, S.rp >= S.total ? T.hold : S.rp % 2 ? T.pic : T.text); return; }
  if (++S.rb < S.all.length) { S.rp = 0; go(S, 'reveal', ctx, T.text); return; }
  if (S.n < S.rounds && humans(S).length > 1) { round(S, ctx); return; }
  S.ph = 'end'; const ok = S.all.filter(same).length; S.over = { text: ok ? B(`${S.all.length}개 중 ${ok}개가 끝까지 살아남았어요`, `${ok} of ${S.all.length} made it to the end`) : B('하나도 못 살아남았어요', 'None made it to the end') };
}
export const same = (b) => { const l = b.p[b.p.length - 1]; return norm(l.t) === norm(b.w); };
const pic = (r, b, s) => `<div class="tl-pic"><canvas data-tl="${r}:${b}:${s}"></canvas></div>`;
export function bookHTML(B, n, nm) {
  let h = `<div class="tl-p w"><span>${tr(`${nm(B.o)}의 낱말`, `${nm(B.o)}'s word`)}</span><b>${esc(B.w)}</b></div>`;
  for (let i = 0; i < Math.min(n, B.p.length); i++) { const p = B.p[i]; h += p.d ? `<div class="tl-p"><span>${nm(p.u)}</span>${pic(B.r, B.b, i)}</div>` : `<div class="tl-p t"><span>${nm(p.u)}</span><b${i === B.p.length - 1 ? ` class="${same(B) ? 'ok' : 'no'}"` : ''}>${p.t ? esc(p.t) : '…'}</b></div>`; }
  return `<div class="tl-book">${h}</div>`;
}
export default {
  key: 'tele', title: tr('텔레스트레이션', 'Sketch & Pass'), min: 2, max: 10,
  rules: tr('낱말을 그리면 옆 사람이 보고 낱말로 적고, 그걸 또 그려요. 마지막에 얼마나 망가졌는지 봐요.', 'Draw a word, the next player writes what they see, and it gets drawn again. See how badly it went at the end.'),
  init(S, players, ctx) {
    Object.assign(S, { id: newId(), order: players, gone: [], n: 0, used: [], all: [], done: [], words: ctx.pack ? ctx.pack.items : null });
    const n = humans(S).length; S.total = steps(n); S.rounds = n < 3 ? 2 : 1; if (n < 2) { S.ph = 'none'; S.until = 0; S.h = []; S.round = ''; S.s = 0; return; } round(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (S.ph === 'reveal') { if (m.a === 'next' && S.rp >= S.total) page(S, ctx); return; }
    const b = bookOf(S, uid); if (b < 0 || S.gone.includes(uid)) return;
    if (m.a === 'drawn' && S.s % 2 === 0 && m.r === `${S.round}:${S.s}`) { if (!S.done.includes(uid)) S.done.push(uid); }
    else if (m.a === 'say' && S.s % 2) { const v = String(m.v || '').replace(/\s+/g, ' ').trim().slice(0, 20); if (!v || (m.r && m.r !== `${S.round}:${S.s}`)) return; S.t[b][S.s] = v; if (!S.done.includes(uid)) S.done.push(uid); }
    else return;
    if (S.ph !== 'pass' && !todo(S).length) go(S, 'pass', ctx, 500);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.ph === 'none') { S.ph = 'end'; S.over = { text: B('사람이 두 명은 있어야 해요', 'You need at least two people') }; return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'reveal') page(S, ctx); else if (S.ph === 'pass') turn(S, ctx); else go(S, 'pass', ctx, T.pass);
    return true;
  },
  bot: () => null,
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); if (S.over) return; if (humans(S).length < (S.ph === 'reveal' ? 1 : 2)) { S.ph = 'end'; S.over = { text: B('사람이 두 명은 있어야 해요', 'You need at least two people') }; } else if ((S.ph === 'draw' || S.ph === 'guess') && !todo(S).length) go(S, 'pass', ctx, 500); },
  pub(S, ctx) { return { id: S.id, order: S.order, gone: S.gone, round: S.round, ph: S.ph, left: Math.max(0, S.until - ctx.now()), n: S.n, s: S.s, total: S.total, h: S.h, done: S.done, all: S.over || S.ph === 'end' ? S.all : [], book: S.ph === 'reveal' ? S.all[S.rb] && { ...S.all[S.rb], p: S.all[S.rb].p.slice(0, S.rp) } : null, rp: S.rp, bi: (S.rb || 0) + 1, bn: S.all.length }; },
  priv(S, u) { const b = S.over || S.ph === 'reveal' ? -1 : bookOf(S, u); return b < 0 ? null : { k: `${S.round}:${S.s}`, b, ...(S.s % 2 ? { pic: S.s - 1 } : { w: text(S, b, S.s) }) }; },
  status: () => '', isBot,
  under: (s, u) => ((s.ph === 'draw' || s.ph === 'guess' || s.ph === 'pass') && s.done.includes(u) ? tr('<span class="dr-ok">완료</span>', '<span class="dr-ok">Done</span>') : ''),
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') {
      if (!s.all.length) return ''; const i = Math.min(s.all.length - 1, +ui.b || 0);
      return panel(`<div class="tl-tabs">${s.all.map((b, k) => `<button class="${k === i ? 'on' : ''}" data-a="ui" data-k="b" data-v="${k}">${esc(b.w)}</button>`).join('')}</div>${bookHTML(s.all[i], 99, nm)}`, 'tl-panel');
    }
    if (s.ph === 'reveal') return s.book ? panel(`<div class="dr-top"><div class="dr-w"><span class="dr-n">${s.bi}/${s.bn}</span></div></div>${bookHTML({ ...s.book, p: s.book.p.length < s.total ? [...s.book.p, null] : s.book.p }, s.rp, nm)}${s.rp >= s.total ? tr('<button class="pt-btn" data-a="next">다음</button>', '<button class="pt-btn" data-a="next">Next</button>') : ''}`, 'tl-panel') : '';
    const P = priv && priv.k === `${s.round}:${s.s}` ? priv : null, top = (t) => `<div class="dr-top"><div class="dr-w"><b>${t}</b><span class="dr-n">${s.s + 1}/${s.total}</span></div>${s.ph === 'pass' ? '' : secs(s)}</div>`;
    if (!s.h.includes(me)) return panel(`${top('')}<div class="pt-mid"><b class="pt-h">${s.s % 2 ? tr('낱말을 적는 중', 'Writing words') : tr('그리는 중', 'Drawing')}</b></div>`);
    if (!P) return panel(`${top('')}<div class="pt-mid"></div>`);
    if (s.s % 2) return panel(`${top(tr('뭘 그린 걸까요?', 'What is this?'))}${pic(s.round, P.b, P.pic)}${s.done.includes(me) ? tr('<span class="pt-k">다른 사람을 기다려요</span>', '<span class="pt-k">Waiting for the others</span>') : `<form class="dr-form" data-a="say"><input class="dr-in" name="tl-say" maxlength="20" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" autofocus placeholder="${tr('보이는 대로 적기', 'Write what you see')}"><button class="pt-btn tl-go">${tr('완료', 'Done')}</button></form>`}`, 'tl-panel');
    return panel(`${top(esc(P.w))}<div class="tl-slot" data-k="${P.k}:${P.b}"${s.done.includes(me) ? ' data-done="1"' : ''}></div>`, 'tl-panel');
  },
};
