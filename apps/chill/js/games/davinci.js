// 다빈치 코드(2~4명): 검정·하양 숫자 타일(0~11, 모두 24장)을 작은 수부터 세워 두고(같은 수는 검정이 왼쪽) 상대 타일을 추리해 맞힌다.
// 차례: 더미에서 색을 골라 한 장 뽑기 → 상대 타일 하나를 골라 숫자 대기. 맞으면 그 타일이 공개되고 더 할지 멈출지 고른다.
// 틀리면 방금 뽑은 타일을 공개한 채 내 줄에 넣고 차례가 넘어간다(더미가 비었으면 내 타일 하나를 골라 공개). 숨은 타일이 없어지면 탈락, 마지막 한 명 승리.
// 숫자는 공개 상태에 넣지 않는다: 내 것은 priv, 남의 것은 공개된 뒤에만. 타일 id 는 섞은 번호라 숫자를 알 수 없다.
import { L as tr, B } from '../i18n.js';
import { isBot, live, humans, newId, go, any, mix, panel, rank, secs } from './kit.js';
const T = { draw: 20000, guess: 60000, more: 30000, show: 20000 };
const key = (t) => t.n * 2 + t.c; // c 0 검정 1 하양
const hidden = (S, u) => S.h[u].filter((t) => !t.o);
const alive = (S) => live(S).filter((u) => hidden(S, u).length || (S.d && S.d.u === u));
const put = (S, u, t) => { S.h[u].push(t); S.h[u].sort((a, b) => key(a) - key(b)); };
function finish(S) { const a = alive(S); S.ph = 'end'; S.cur = null; S.over = a.length ? { win: a } : { text: B('끝!', 'Time!') }; }
function turn(S, ctx) { S.d = null; if (S.pile.length) go(S, 'draw', ctx, T.draw); else go(S, 'guess', ctx, T.guess); }
function next(S, ctx) {
  if (S.d) { put(S, S.d.u, S.d.t); S.d = null; }
  for (const u of S.order) if (!S.outs.includes(u) && !S.gone.includes(u) && !hidden(S, u).length) S.outs.push(u);
  if (alive(S).length < 2) { finish(S); return; }
  const o = S.order; let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (!alive(S).includes(o[i])); S.cur = o[i]; turn(S, ctx);
}
function draw(S, c, ctx) { let i = S.pile.findIndex((t) => t.c === c); if (i < 0) i = 0; S.d = { u: S.cur, t: S.pile.splice(i, 1)[0] }; S.act = { k: ++S.k, a: 'draw' }; go(S, 'guess', ctx, T.guess); }
function wrong(S, ctx) { if (S.d) { S.d.t.o = 1; next(S, ctx); } else go(S, 'show', ctx, T.show); }
// 로봇: 양옆 공개된 타일과 이미 아는 타일로 될 수 있는 수를 좁힌다
export function options(S, me, u) {
  const known = new Set(); for (const x of S.order) for (const t of S.h[x]) if (t.o || x === me) known.add(key(t)); if (S.d && S.d.u === me) known.add(key(S.d.t));
  const L = S.h[u], ok = (t, k) => (k & 1) === t.c && !known.has(k), lo = [], hi = [];
  for (let i = 0, p = -1; i < L.length; i++) { if (L[i].o) p = key(L[i]); else { p++; while (p < 24 && !ok(L[i], p)) p++; } lo[i] = p; }
  for (let i = L.length - 1, p = 24; i >= 0; i--) { if (L[i].o) p = key(L[i]); else { p--; while (p >= 0 && !ok(L[i], p)) p--; } hi[i] = p; }
  return L.map((t, i) => (t.o ? null : { u, id: t.id, l: Array.from({ length: 24 }, (_, k) => k).filter((k) => k >= lo[i] && k <= hi[i] && ok(t, k)).map((k) => k >> 1) })).filter(Boolean);
}
const tile = (t, cls = '', at = '', el = 'i') => `<${el} class="dv-t ${t.c ? 'w' : 'b'}${t.o ? ' o' : ''} ${cls}"${at}>${t.n ?? '?'}</${el}>`;
export default {
  key: 'davinci', title: tr('다빈치 코드', 'Number Code'), min: 2, max: 4,
  rules: tr('타일은 작은 수부터 서 있어요. 상대의 숨은 숫자를 추리해 먼저 모두 밝혀내세요.', "Tiles stand from low to high. Work out the others' hidden numbers and reveal them all first."),
  init(S, players, ctx) {
    const ids = mix(Array.from({ length: 24 }, (_, i) => i), ctx), all = mix(Array.from({ length: 24 }, (_, i) => ({ id: ids[i], n: i >> 1, c: i & 1 })), ctx);
    Object.assign(S, { id: newId(), order: players, gone: [], outs: [], h: {}, pile: all, d: null, k: 0, act: null, cur: players[0] });
    for (const u of players) { S.h[u] = []; for (let i = 0; i < (players.length === 4 ? 3 : 4); i++) put(S, u, S.pile.pop()); }
    turn(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || uid !== S.cur) return;
    if (m.a === 'draw' && S.ph === 'draw' && (m.v === 0 || m.v === 1) && S.pile.some((t) => t.c === m.v)) draw(S, m.v, ctx);
    else if (m.a === 'g' && (S.ph === 'guess' || S.ph === 'more')) {
      const [id, n] = String(m.v).split(':').map(Number), u = S.order.find((x) => x !== uid && !S.gone.includes(x) && S.h[x].some((t) => t.id === id && !t.o)); if (!u || !(n >= 0 && n <= 11)) return;
      const t = S.h[u].find((x) => x.id === id), ok = t.n === n; S.act = { k: ++S.k, a: ok ? 'ok' : 'no', u: uid, to: u, id, n };
      if (!ok) { wrong(S, ctx); return; }
      t.o = 1; if (!hidden(S, u).length) S.outs.push(u);
      if (alive(S).length < 2) { if (S.d) { put(S, uid, S.d.t); S.d = null; } finish(S); } else go(S, 'more', ctx, T.more);
    } else if (m.a === 'stop' && S.ph === 'more') next(S, ctx);
    else if (m.a === 'show' && S.ph === 'show') { const t = hidden(S, uid).find((x) => x.id === m.v); if (t) { t.o = 1; next(S, ctx); } }
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'draw') draw(S, any(S.pile, ctx).c, ctx);
    else if (S.ph === 'guess') wrong(S, ctx);
    else if (S.ph === 'show') { any(hidden(S, S.cur), ctx).o = 1; next(S, ctx); } else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.cur !== uid) return null;
    const k = S.k + S.ph + S.cur; if (mem.k !== k) { mem.k = k; mem.at = ctx.now() + 1500 + ctx.rnd() * 1800; return null; }
    if (ctx.now() < mem.at) return null; mem.k = '';
    if (S.ph === 'draw') return { a: 'draw', v: any(S.pile, ctx).c };
    if (S.ph === 'show') return { a: 'show', v: any(hidden(S, uid), ctx).id };
    const L = alive(S).filter((u) => u !== uid).flatMap((u) => options(S, uid, u)).filter((o) => o.l.length).sort((a, b) => a.l.length - b.l.length), b = L[0];
    if (!b) return S.ph === 'more' ? { a: 'stop' } : null;
    if (S.ph === 'more' && b.l.length > 2) return { a: 'stop' };
    return { a: 'g', v: `${b.id}:${any(b.l, ctx)}` };
  },
  leave(S, uid, ctx) {
    if (S.over || S.gone.includes(uid)) return; S.gone.push(uid); for (const t of S.h[uid]) t.o = 1;
    if (S.d && S.d.u === uid) { S.d.t.o = 1; put(S, uid, S.d.t); S.d = null; }
    if (!humans(S).length || alive(S).length < 2) finish(S); else if (S.cur === uid) next(S, ctx);
  },
  pub(S, ctx) {
    const f = (t) => ({ id: t.id, c: t.c, o: t.o || 0, ...(t.o || S.over ? { n: t.n } : {}) });
    return { id: S.id, order: S.order, gone: S.gone, outs: S.outs, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, h: Object.fromEntries(S.order.map((u) => [u, S.h[u].map(f)])), d: S.d ? { u: S.d.u, c: S.d.t.c } : null, pile: [0, 1].map((c) => S.pile.filter((t) => t.c === c).length), act: S.act };
  },
  priv: (S, u) => ({ n: Object.fromEntries((S.h[u] || []).map((t) => [t.id, t.n])), d: S.d && S.d.u === u ? S.d.t.n : null }),
  status: () => '', isBot, badge: (s, u) => (s.h[u] ? `${s.h[u].filter((t) => !t.o).length}` : ''),
  view(s, priv, me, nm, ui, over) {
    const P = priv || { n: {} }, my = !over && s.cur === me, act = s.act || {}, seat = s.order.includes(me), can = my && (s.ph === 'guess' || s.ph === 'more'), sel = ui.t == null ? null : +ui.t;
    const others = s.order.filter((u) => u !== me), open = others.some((u) => !s.gone.includes(u) && s.h[u].some((t) => t.id === sel && !t.o));
    const rows = others.map((u) => `<div class="dv-r${s.cur === u ? ' cur' : ''}${s.outs.includes(u) || s.gone.includes(u) ? ' out' : ''}"><b>${nm(u)}</b><div class="dv-l">${s.h[u].map((t) => { const hit = act.id === t.id && act.a !== 'draw' ? (act.a === 'ok' ? 'hit' : 'miss') : ''; return can && !t.o && !s.gone.includes(u) ? tile(t, `${hit}${sel === t.id ? ' sel' : ''}`, ` ${tr(`data-a="ui" data-k="t" data-v="${t.id}" aria-label="숨은 타일"`, `data-a="ui" data-k="t" data-v="${t.id}" aria-label="Hidden tile"`)}`, 'button') : tile(t, hit); }).join('')}${s.d && s.d.u === u ? `<s></s>${tile({ c: s.d.c }, 'new')}` : ''}</div></div>`).join('');
    const said = act.a === 'ok' || act.a === 'no' ? tr(`${nm(act.u)}: ${nm(act.to)} 타일은 ${act.n} · ${act.a === 'ok' ? tr('정답!', 'Correct!') : tr('땡', 'Wrong')}`, `${nm(act.u)}: ${nm(act.to)}'s tile is ${act.n} · ${act.a === 'ok' ? tr('정답!', 'Correct!') : tr('땡', 'Wrong')}`) : '';
    let foot = '';
    if (over) foot = rank([...s.order.filter((u) => !s.outs.includes(u) && !s.gone.includes(u)), ...s.outs.slice().reverse(), ...s.gone.filter((u) => !s.outs.includes(u))].map((u, i) => [u, '', !i]), nm);
    else if (my && s.ph === 'draw') foot = `<div class="dv-p">${[0, 1].map((c) => `<button class="dv-d ${c ? 'w' : 'b'}" data-a="draw" data-v="${c}"${s.pile[c] ? '' : ' disabled'}>${tr(`${c ? tr('하양', 'white') : tr('검정', 'black')} 뽑기`, `Draw ${c ? tr('하양', 'white') : tr('검정', 'black')}`)} <i>${s.pile[c]}</i></button>`).join('')}</div>`;
    else if (my && s.ph === 'show') foot = tr('<span class="pt-k">공개할 내 타일을 고르세요</span>', '<span class="pt-k">Pick one of your tiles to reveal</span>');
    else if (can && open) foot = `<div class="dv-n">${Array.from({ length: 12 }, (_, n) => `<button data-a="g" data-v="${sel}:${n}">${n}</button>`).join('')}</div>`;
    else if (can) foot = `<span class="pt-k">${s.ph === 'more' ? tr('정답! 하나 더 고르거나 멈추세요', 'Correct! Guess again or stop') : tr('맞힐 상대 타일을 누르세요', "Tap someone's tile to guess")}</span>`;
    else foot = `<span class="pt-k">${said || (s.cur ? tr(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`) : '')}</span>`;
    if (can && s.ph === 'more') foot += tr('<button class="pt-btn gray" data-a="stop">멈추기</button>', '<button class="pt-btn gray" data-a="stop">Stop</button>');
    const mine = !seat ? '' : `<div class="dv-r me"><div class="dv-l">${s.h[me].map((t) => { const x = { ...t, n: t.n ?? P.n?.[t.id] }; return my && s.ph === 'show' && !t.o ? tile(x, 'pick', ` data-a="show" data-v="${t.id}"`, 'button') : tile(x); }).join('')}${s.d && s.d.u === me ? `<s></s>${tile({ c: s.d.c, n: P.d }, 'new')}` : ''}</div></div>`;
    return panel(`<div class="dr-top"><div class="dr-w"><span class="dr-n">${over ? '' : my ? tr('내 차례', 'Your turn') : s.cur ? tr(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`) : ''}</span></div>${over ? '' : secs(s)}</div><div class="dv">${rows}</div>${mine}<div class="dv-f">${foot}</div>`, `dv-panel${my ? ' my' : ''}`);
  },
};
