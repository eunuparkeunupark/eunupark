// 빙고(2~10명): 한 주제의 단어 25개가 사람마다 다른 자리에 놓인다. 돌아가며 단어 하나를 부르면(누르면) 모두의 판에서 지워지고,
// 세 줄을 먼저 완성하면 이긴다. 한 번에 12초, 넘기면 아무 단어나.
import { L } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { esc, isBot, live, humans, newId, go, any, mix, secs, panel, bar } from './kit.js';
const TURN = 12000, NEED = 3;
const TOPICS = LIAR_TOPICS.filter((t) => t.words.length >= 25);
const LINES = [...Array(5)].flatMap((_, i) => [[0, 1, 2, 3, 4].map((k) => i * 5 + k), [0, 1, 2, 3, 4].map((k) => k * 5 + i)]).concat([[0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]);
export const full = (b, on) => LINES.filter((l) => l.every((i) => on.includes(b[i])));
const free = (S) => S.words.map((_, i) => i).filter((i) => !S.on.includes(i));
function call(S, w, ctx) {
  S.on.push(w); S.last = w; S.by = S.cur; S.k++;
  const win = live(S).filter((u) => full(S.b[u], S.on).length >= NEED);
  if (win.length) { S.ph = 'end'; S.cur = null; S.over = { win }; return; }
  pass(S, ctx);
}
function pass(S, ctx) { const o = S.order; let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (S.gone.includes(o[i])); S.cur = o[i]; go(S, 'turn', ctx, TURN); }
export default {
  key: 'bingo', title: L('빙고', 'Bingo'), min: 2, max: 10,
  rules: L('돌아가며 단어를 하나씩 불러요. 세 줄을 먼저 만들면 이겨요.', 'Take turns calling a word. First to three lines wins.'),
  init(S, players, ctx) {
    const t = any(TOPICS, ctx); Object.assign(S, { id: newId(), order: players, gone: [], topic: t.name, words: mix(t.words, ctx).slice(0, 25), b: {}, on: [], last: null, by: null, k: 0, cur: players[0] });
    for (const u of players) S.b[u] = mix([...Array(25).keys()], ctx); go(S, 'turn', ctx, TURN + 3000);
  },
  input(S, uid, m, ctx) { const w = +m.v; if (!S.over && m.a === 'call' && uid === S.cur && Number.isInteger(w) && w >= 0 && w < 25 && !S.on.includes(w)) call(S, w, ctx); },
  tick(S, ctx) { if (S.over || ctx.now() < S.until) return false; call(S, any(free(S), ctx), ctx); return true; },
  // 로봇: 내 판에서 가장 많이 찬 줄을 채우는 단어
  bot(S, uid, ctx, mem) {
    if (S.over || S.cur !== uid) return null;
    if (mem.k !== S.k) { mem.k = S.k; mem.at = ctx.now() + 1500 + ctx.rnd() * 2000; return null; }
    if (ctx.now() < mem.at) return null; const b = S.b[uid], sc = (w) => LINES.reduce((s, l) => (l.some((i) => b[i] === w) ? s + 4 ** l.filter((i) => S.on.includes(b[i])).length : s), ctx.rnd());
    return { a: 'call', v: free(S).map((w) => [sc(w), w]).sort((x, y) => y[0] - x[0])[0][1] };
  },
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length || live(S).length < 2) { S.over = { win: live(S).slice(0, 1) }; S.ph = 'end'; } else if (S.cur === uid) pass(S, ctx); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, topic: S.topic, words: S.words, on: S.on, last: S.last, by: S.by, k: S.k, lines: Object.fromEntries(S.order.map((u) => [u, full(S.b[u], S.on).length])) }),
  priv: (S, uid) => ({ b: S.b[uid] }), isBot,
  status: (s, me, nm) => (s.cur ? (s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)) : ''),
  badge: (s, u) => L(`${s.lines[u] || 0}줄`, `Lines: ${s.lines[u] || 0}`),
  under: (s, u) => (s.by === u && s.last != null ? `<span class="pt-w">${esc(s.words[s.last])}</span>` : ''),
  view(s, priv, me, nm, ui, over) {
    const b = priv?.b || [...Array(25).keys()], my = s.cur === me && !over, ln = new Set(full(b, s.on).flat());
    return panel(`${bar(esc(s.topic), over ? '' : secs(s))}<div class="bg-b${my ? ' my' : ''}">${b.map((w, i) => { const on = s.on.includes(w), t = `<span>${esc(s.words[w])}</span>`; return on || !my ? `<i class="${on ? 'on' : ''}${ln.has(i) ? ' ln' : ''}${w === s.last ? ' now' : ''}">${t}</i>` : `<button data-a="call" data-v="${w}">${t}</button>`; }).join('')}</div>`, 'bg-panel');
  },
};
