// 윷놀이(2~4명): 윷가락 넷을 던져 도·개·걸·윷·모(빽도는 한 칸 뒤로)만큼 말을 옮긴다. 2명이면 말 셋, 3~4명이면 둘.
// 윷·모가 나오거나 상대 말을 잡으면 한 번 더. 같은 칸의 내 말은 업고 같이 간다. 모서리·가운데에 딱 서면 지름길. 말을 모두 내보내면 승리.
import { L } from '../i18n.js';
import { isBot, live, humans, newId, go, secs, panel } from './kit.js';
const T = { throw: 15000, roll: 1500, move: 20000 };
export const NAME = { '-1': L('빽도', 'Back-do'), 1: L('도', 'Do'), 2: L('개', 'Gae'), 3: L('걸', 'Geol'), 4: L('윷', 'Yut'), 5: L('모', 'Mo') };
export const COL = ['#c00', '#3d85c6', '#38761d', '#e69138'];
// 길: 바깥 0~19(0 = 참먹이), 첫 모서리(5) 지름길 20·21·22·23·24, 둘째 모서리(10) 지름길 25·26·22·27·28. 22 = 가운데
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const WAY = { o: [...seq(1, 19), 0], b: [5, 20, 21, 22, 23, 24, 15, 16, 17, 18, 19, 0], d: [10, 25, 26, 22, 27, 28, 0] };
export const XY = [...Array(29)].map((_, i) => {
  if (i < 20) { const s = i / 5 | 0, t = (i % 5) * 16; return [[90, 90 - t], [90 - t, 10], [10, 10 + t], [10 + t, 90]][s]; }
  const D = 80 / 6; return { 20: [90 - D, 10 + D], 21: [90 - 2 * D, 10 + 2 * D], 22: [50, 50], 23: [10 + 2 * D, 90 - 2 * D], 24: [10 + D, 90 - D], 25: [10 + D, 10 + D], 26: [10 + 2 * D, 10 + 2 * D], 27: [90 - 2 * D, 90 - 2 * D], 28: [90 - D, 90 - D] }[i];
});
export const nodeOf = (p) => WAY[p.r][p.i];
// 모서리·가운데에 딱 섰으면 지름길로
const turnIn = (p) => (p.r === 'o' && p.i === 4 ? { r: 'b', i: 0 } : p.r === 'o' && p.i === 9 ? { r: 'd', i: 0 } : p.r === 'b' && p.i === 3 ? { r: 'd', i: 3 } : p);
// 말 p(null = 아직 안 나옴)를 v 칸: { p: 새 자리 | 'out', path: 지나는 칸들 } 또는 null(못 감)
export function walk(p, v) {
  if (p === 'out') return null;
  if (v < 0) { if (!p) return null; const q = p.i ? { r: p.r, i: p.i - 1 } : p.r === 'o' ? { r: 'o', i: 19 } : { r: 'o', i: p.r === 'b' ? 3 : 8 }; return { p: turnIn(q), path: [nodeOf(q)] }; }
  let { r, i } = p || { r: 'o', i: -1 }; const path = [];
  for (let k = 0; k < v; k++) { i++; if (i >= WAY[r].length) return { p: 'out', path }; path.push(WAY[r][i]); }
  return { p: turnIn({ r, i }), path };
}
const same = (a, b) => a && b && a !== 'out' && b !== 'out' && nodeOf(a) === nodeOf(b);
// 고를 수 있는 것: [말 번호, 결과 번호, 간 자리] (업은 말·아직 안 나온 말은 하나만)
export function options(pos, mv) {
  const out = [];
  mv.forEach((v, m) => { if (mv.indexOf(v) !== m) return; pos.forEach((p, i) => { if (pos.findIndex((q) => (p ? same(p, q) : q === null)) !== i) return; const w = walk(p, v); if (w) out.push([i, m, w]); }); });
  return out;
}
function throwYut(S, ctx) {
  const st = [0, 1, 2, 3].map(() => (ctx.rnd() < 0.58 ? 1 : 0)), n = st.reduce((a, b) => a + b, 0); // 1 = 배(납작한 쪽)가 위. 첫 가락 = 빽도 표시
  S.st = st; S.v = n === 0 ? 5 : n === 1 && st[0] ? -1 : n; S.free--; S.tk++;
  go(S, 'roll', ctx, T.roll);
}
function next(S, ctx) { const o = S.order; let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (S.gone.includes(o[i])); S.cur = o[i]; S.free = 1; S.mv = []; S.v = null; go(S, 'throw', ctx, T.throw); }
function cont(S, ctx) { // 던질 게 남았으면 던지고, 옮길 게 있으면 옮기고, 아니면 다음 사람
  if (S.free > 0) { go(S, 'throw', ctx, T.throw); return; }
  const op = options(S.pos[S.cur], S.mv); if (!op.length) { next(S, ctx); return; }
  go(S, 'move', ctx, op.length === 1 ? 600 : T.move);
}
function move(S, i, m, ctx) {
  const u = S.cur, pos = S.pos[u], from = pos[i], w = walk(from, S.mv[m]); if (!w) return;
  const set = from ? pos.map((p, k) => (same(p, from) ? k : -1)).filter((k) => k >= 0) : [i]; let cap = 0;
  for (const k of set) pos[k] = w.p;
  if (w.p !== 'out') for (const o of S.order) if (o !== u) S.pos[o] = S.pos[o].map((p) => (same(p, w.p) ? (cap++, null) : p));
  S.mv.splice(m, 1); if (cap) S.free++;
  S.act = { k: ++S.ak, u, a: 'go', i, path: [...(from ? [nodeOf(from)] : [0]), ...w.path, ...(w.p === 'out' ? [0] : [])], out: w.p === 'out', cap };
  if (pos.every((p) => p === 'out')) { S.ph = 'end'; S.cur = null; S.over = { win: [u] }; return; }
  go(S, 'go', ctx, 350 + S.act.path.length * 170);
}
const value = (S, u, [i, m, w]) => (w.p === 'out' ? 60 : 0) + (w.p !== 'out' && S.order.some((o) => o !== u && S.pos[o].some((p) => same(p, w.p))) ? 50 : 0) + (w.p !== 'out' && S.pos[u].some((p) => same(p, w.p)) ? 15 : 0) + (w.p !== 'out' && w.p.r !== 'o' ? 12 : 0) + (S.pos[u][i] ? 3 : 1);
const best = (S) => { const op = options(S.pos[S.cur], S.mv); return op.sort((a, b) => value(S, S.cur, b) - value(S, S.cur, a))[0]; };
const stick = (f, back, k) => `<i class="${f ? 'f' : 'r'}" style="--i:${k}">${f ? (back ? '<b></b>' : '') : '<s></s><s></s><s></s>'}</i>`;
export default {
  key: 'yut', title: L('윷놀이', 'Yutnori'), min: 2, max: 4,
  rules: L('윷을 던져 말을 옮겨요. 윷·모가 나오거나 상대 말을 잡으면 한 번 더 던져요.', 'Throw the sticks and move your pieces. Throw again on Yut or Mo, or when you catch a piece.'),
  init(S, players, ctx) { const n = players.length === 2 ? 3 : 2; Object.assign(S, { id: newId(), order: players, gone: [], pos: Object.fromEntries(players.map((u) => [u, Array(n).fill(null)])), cur: players[0], free: 1, mv: [], st: [0, 0, 0, 0], v: null, tk: 0, ak: 0, act: null }); go(S, 'throw', ctx, T.throw + 3000); },
  input(S, uid, m, ctx) {
    if (S.over || uid !== S.cur) return;
    if (m.a === 'yt' && S.ph === 'throw') throwYut(S, ctx);
    else if (m.a === 'mv' && S.ph === 'move' && options(S.pos[uid], S.mv).some(([i, k]) => i === +m.v && k === +m.c)) move(S, +m.v, +m.c, ctx);
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'throw') throwYut(S, ctx);
    else if (S.ph === 'roll') { S.mv.push(S.v); if (S.v >= 4) S.free++; cont(S, ctx); }
    else if (S.ph === 'move') { const b = best(S); if (b) move(S, b[0], b[1], ctx); else next(S, ctx); }
    else cont(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.cur !== uid || (S.ph !== 'throw' && S.ph !== 'move')) return null;
    const k = `${S.tk}:${S.ak}:${S.ph}`; if (mem.k !== k) { mem.k = k; mem.at = ctx.now() + 700 + ctx.rnd() * 700; return null; }
    if (ctx.now() < mem.at) return null; if (S.ph === 'throw') return { a: 'yt' };
    const b = best(S); return b ? { a: 'mv', v: b[0], c: b[1] } : null;
  },
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); S.pos[uid] = S.pos[uid].map((p) => (p === 'out' ? p : null)); const l = live(S); if (!humans(S).length || l.length < 2) { S.ph = 'end'; S.over = { win: l.slice(0, 1) }; S.cur = null; } else if (S.cur === uid) next(S, ctx); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, pos: S.pos, mv: S.mv, free: S.free, st: S.st, v: S.v, tk: S.tk, act: S.act }), isBot,
  status: (s, me, nm) => (s.cur ? (s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)) : ''),
  badge: () => '',
  // 칸 아래: 내 말 색 점(● 나감 = 채움, ○ 아직)
  under: (s, u) => (s.pos[u] ? `<span class="yt-p" style="--c:${COL[s.order.indexOf(u)]}">${s.pos[u].map((p) => `<i class="${p === 'out' ? 'out' : p ? 'on' : ''}"></i>`).join('')}</span>` : ''),
  view(s, priv, me, nm, ui, over) {
    const my = !over && s.cur === me && s.ph === 'move', sel = ui.sel != null && s.mv[+ui.sel] != null ? +ui.sel : 0, op = my ? options(s.pos[me], s.mv).filter(([, m]) => m === s.mv.indexOf(s.mv[sel])) : [];
    const mc = COL[s.order.indexOf(me)], line = (a, b) => `M${XY[a]}L${XY[b]}`;
    let g = `<path d="M90 90V10H10V90ZM90 10L10 90M10 10L90 90" class="yt-l"/>`;
    XY.forEach(([x, y], i) => { const big = [0, 5, 10, 15, 22].includes(i); g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${big ? 5.6 : 3.7}" class="yt-n${big ? ' b' : ''}"/>`; });
    g += `<text x="90" y="90.2" class="yt-s">${L('출발', 'Start')}</text>`;
    for (const [i, m, w] of op) if (w.p !== 'out') { const [x, y] = XY[nodeOf(w.p)]; g += `<circle cx="${x}" cy="${y}" r="7" class="yt-to" stroke="${mc}" data-a="mv" data-v="${i}" data-c="${m}"/>`; }
    s.order.forEach((u, k) => s.pos[u].forEach((p, i) => {
      if (!p || p === 'out' || s.pos[u].findIndex((q) => same(q, p)) !== i) return;
      const n = s.pos[u].filter((q) => same(q, p)).length, [x, y] = XY[nodeOf(p)], o = u === me && op.find(([j]) => j === i);
      g += `<g class="yt-m${o ? ' can' : ''}" data-pc="${k}:${i}" style="transform:translate(${x.toFixed(2)}px,${y.toFixed(2)}px)"${o ? ` data-a="mv" data-v="${i}" data-c="${o[1]}"` : ''}><circle r="5.2" fill="${COL[k]}"/>${n > 1 ? `<text y=".4">${n}</text>` : ''}</g>`;
    }));
    const roll = s.ph === 'roll', stock = op.find(([i]) => s.pos[me][i] === null), show = s.v != null && s.ph !== 'throw';
    const foot = over ? '' : s.cur === me && s.ph === 'throw' ? L('<button class="pt-btn" data-a="yt">던지기</button>', '<button class="pt-btn" data-a="yt">Throw</button>')
      : my ? `${stock ? `<button class="pt-btn" data-a="mv" data-v="${stock[0]}" data-c="${stock[1]}">${L('새 말 놓기', 'New piece')}</button>` : ''}<span class="pt-k">${op.length ? L('옮길 말을 누르세요', 'Tap a piece to move') : L('이 결과로는 갈 수 없어요', 'No move for this throw')}</span>` : '';
    return panel(`<svg class="yt-b" viewBox="1 1 98 99">${g}</svg><div class="yt-side"><div class="yt-st${roll ? ` roll t${s.tk % 2}` : ''}">${s.st.map((f, k) => stick(f, k === 0, k)).join('')}</div><b class="yt-v${roll ? ' in' : ''}">${show ? NAME[s.v] : '&nbsp;'}</b><div class="yt-r">${s.mv.map((v, m) => `<button class="lr-chip${my && m === sel ? ' sel' : ''}"${my ? ` data-a="ui" data-k="sel" data-v="${m}"` : ' disabled'}>${NAME[v]}</button>`).join('')}</div>${foot}</div>`, 'yt-panel');
  },
};
