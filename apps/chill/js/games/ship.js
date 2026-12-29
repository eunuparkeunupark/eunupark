// 배틀십(2명): 10×10 바다에 배 다섯 척(5·4·3·3·2칸)을 숨기고 번갈아 한 칸씩 쏜다. 맞히면 한 번 더, 먼저 모두 가라앉히면 승리.
// 'place' 45초: 배가 아무렇게나 놓여 있고, 배를 누르면 잡힘 → 빈 칸을 누르면 옮김 → 잡은 배를 다시 누르면 돌림. 둘 다 준비하면 바로 시작.
// 배 자리는 priv 로 그 사람에게만 보내고, 공개 상태에는 쏜 자리와 가라앉은 배만. 한 발 25초, 넘기면 아무 칸에나 쏜다.
import { L as tr } from '../i18n.js';
import { isBot, newId, go, any, secs } from './kit.js';
export const N = 10, LEN = [5, 4, 3, 3, 2];
const T = { place: 45000, fire: 25000 };
// 배 = { i 맨 위·왼쪽 칸, v 세로?, n 길이 }
export const cells = (s) => Array.from({ length: s.n }, (_, k) => s.i + k * (s.v ? N : 1));
const fits = (s) => { const x = s.i % N, y = Math.floor(s.i / N); return s.i >= 0 && x >= 0 && y >= 0 && (s.v ? y + s.n <= N && x < N : x + s.n <= N && y < N); };
const free = (s, fleet) => { const c = new Set(cells(s)); return !fleet.some((o) => cells(o).some((i) => c.has(i))); };
const clampAt = (s, i) => { const x = Math.min(i % N, s.v ? N - 1 : N - s.n), y = Math.min(Math.floor(i / N), s.v ? N - s.n : N - 1); return { ...s, i: y * N + x }; };
export function fleet(ctx) { const f = []; for (const n of LEN) for (;;) { const s = { n, v: ctx.rnd() < 0.5 ? 1 : 0, i: Math.floor(ctx.rnd() * N * N) }; if (fits(s) && free(s, f)) { f.push(s); break; } } return f; }
const foe = (S, u) => S.order[1 - S.order.indexOf(u)];
const sunk = (S, u, s) => cells(s).every((i) => S.sea[u][i] === 'x');
function start(S, ctx) { S.cur = any(S.order, ctx); go(S, 'fire', ctx, T.fire); }
function fire(S, i, ctx) {
  const u = S.cur, t = foe(S, u), f = S.f[t], hit = f.find((s) => cells(s).includes(i)); S.sea[t][i] = hit ? 'x' : 'o';
  const down = !!hit && sunk(S, t, hit); S.act = { k: ++S.k, u, t, i, r: down ? 'sunk' : hit ? 'hit' : 'miss' };
  if (down && f.every((s) => sunk(S, t, s))) { S.ph = 'end'; S.over = { win: [u] }; return; }
  if (!hit) S.cur = t; go(S, 'fire', ctx, T.fire);
}
// 로봇: 남은 배가 놓일 수 있는 모든 자리를 세어 가장 많이 겹치는 칸을(맞힌 칸을 지나면 훨씬 크게)
export function aim(sea, down, rnd) {
  const dead = new Set(down.flatMap(cells)), w = new Array(N * N).fill(0), left = LEN.slice(); for (const d of down) left.splice(left.indexOf(d.n), 1);
  for (const n of left) for (const v of [0, 1]) for (let i = 0; i < N * N; i++) { const s = { n, v, i }; if (!fits(s)) continue; const c = cells(s); if (c.some((k) => sea[k] === 'o' || dead.has(k))) continue; const h = c.filter((k) => sea[k] === 'x').length; for (const k of c) if (sea[k] === '.') w[k] += h ? 40 ** h : 1; }
  let b = -1, bw = -1; for (let i = 0; i < N * N; i++) if (sea[i] === '.') { const q = w[i] * (0.6 + rnd() * 0.8) + rnd() * 0.01; if (q > bw) { bw = q; b = i; } }
  return b;
}
// ── 그림: 한 칸 = 10 단위 ──
const HULL = ['#5f6b78', '#6b7785', '#74808d', '#7d8896', '#8792a0'];
function boat(s, k, cls) {
  const x = s.i % N * 10, y = Math.floor(s.i / N) * 10, L = s.n * 10; let d = '';
  for (let j = 0; j < s.n; j++) d += j === s.n - 1 ? '' : `<circle cx="${j * 10 + 6.5}" cy="5" r="${j === 1 ? 2.1 : 1.5}" fill="#dfe5ea"/><path d="M${j * 10 + 6.5} 5h4" stroke="#dfe5ea" stroke-width="1"/>`;
  return `<g class="sp-b ${cls}" transform="translate(${x} ${y})${s.v ? ' matrix(0 1 1 0 0 0)' : ''}"><path d="M2.6 1.4H${L - 5}Q${L - 1.2} 3 ${L - .6} 5Q${L - 1.2} 7 ${L - 5} 8.6H2.6Q1 8.6 1 7V3Q1 1.4 2.6 1.4Z" fill="${HULL[k]}"/>${d}</g>`;
}
function board(sea, ships, last, tap, cls) {
  let h = '', g = ''; for (let i = 1; i < N; i++) g += `M${i * 10} 0V100M0 ${i * 10}H100`;
  for (let i = 0; i < N * N; i++) {
    const x = i % N * 10 + 5, y = Math.floor(i / N) * 10 + 5, c = sea ? sea[i] : '.', l = i === last ? ' class="now"' : '';
    if (c === 'o') h += `<g${l}><circle cx="${x}" cy="${y}" r="1.9" fill="#fff"/><circle cx="${x}" cy="${y}" r="3.3" fill="none" stroke="#fff" stroke-width=".6" opacity=".7"/></g>`;
    else if (c === 'x') h += `<g${l}><circle cx="${x}" cy="${y}" r="3.7" fill="#c00"/><path d="M${x - 1.7} ${y - 1.7}l3.4 3.4M${x + 1.7} ${y - 1.7}l-3.4 3.4" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/></g>`;
    if (i === last) h += `<rect x="${x - 4.7}" y="${y - 4.7}" width="9.4" height="9.4" rx="1.6" fill="none" stroke="#ffd21f" stroke-width=".9"/>`;
    if (tap && (tap === 'cell' || c === '.')) h += `<rect class="sp-h" x="${x - 5}" y="${y - 5}" width="10" height="10" data-a="${tap}" data-v="${i}"/>`;
  }
  return `<svg class="sp-s ${cls}" viewBox="-.6 -.6 101.2 101.2"><rect width="100" height="100" rx="3" fill="#2f86c9"/><path d="${g}" stroke="#fff" stroke-opacity=".28" stroke-width=".4"/>${ships}${h}</svg>`;
}
const left = (down) => { const d = down.map((s) => s.n); return `<div class="sp-l">${LEN.map((n) => { const i = d.indexOf(n); if (i >= 0) d.splice(i, 1); return `<i class="${i >= 0 ? 'x' : ''}" style="--n:${n}"></i>`; }).join('')}</div>`; };
export default {
  key: 'ship', title: tr('배틀십', 'Sea Battle'), min: 2, max: 2,
  rules: tr('바다에 배를 숨기고 번갈아 쏴요. 맞히면 한 번 더, 배 다섯 척을 먼저 가라앉히면 이겨요.', 'Hide your ships and take turns firing. Hit and you go again. Sink all five first to win.'),
  init(S, players, ctx) { Object.assign(S, { id: newId(), order: players, f: {}, sea: {}, sel: {}, ok: [], k: 0, act: null, cur: null }); for (const u of players) { S.f[u] = fleet(ctx); S.sea[u] = new Array(N * N).fill('.'); S.sel[u] = -1; } go(S, 'place', ctx, T.place); },
  input(S, uid, m, ctx) {
    if (S.over || !S.order.includes(uid)) return;
    if (S.ph === 'place') {
      if (m.a === 'ok' && !S.ok.includes(uid)) { S.ok.push(uid); S.sel[uid] = -1; if (S.ok.length === 2) start(S, ctx); }
      if (S.ok.includes(uid)) return;
      if (m.a === 'mix') { S.f[uid] = fleet(ctx); S.sel[uid] = -1; } else if (m.a === 'cell' && Number.isInteger(m.v) && m.v >= 0 && m.v < N * N) {
        const f = S.f[uid], k = f.findIndex((s) => cells(s).includes(m.v)), c = S.sel[uid];
        if (k >= 0 && k !== c) { S.sel[uid] = k; return; } if (c < 0) return;
        const rest = f.filter((_, j) => j !== c), s = k === c ? clampAt({ ...f[c], v: 1 - f[c].v }, f[c].i) : clampAt(f[c], m.v); if (fits(s) && free(s, rest)) f[c] = s;
      }
    } else if (m.a === 'fire' && uid === S.cur && Number.isInteger(m.v) && S.sea[foe(S, uid)][m.v] === '.') fire(S, m.v, ctx);
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'place') start(S, ctx); else fire(S, any(S.sea[foe(S, S.cur)].map((c, i) => (c === '.' ? i : -1)).filter((i) => i >= 0), ctx), ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over) return null; if (S.ph === 'place') return S.ok.includes(uid) ? null : { a: 'ok' };
    if (S.cur !== uid) return null; if (mem.k !== S.k) { mem.k = S.k; mem.at = ctx.now() + 1300 + ctx.rnd() * 1300; return null; }
    if (ctx.now() < mem.at) return null; mem.at = ctx.now() + 3000;
    const t = foe(S, uid); return { a: 'fire', v: aim(S.sea[t], S.f[t].filter((s) => sunk(S, t, s)), ctx.rnd) };
  },
  leave(S, uid) { if (!S.over && S.order.includes(uid)) { S.ph = 'end'; S.over = { win: [foe(S, uid)] }; } },
  pub: (S, ctx) => ({ id: S.id, order: S.order, ph: S.ph, left: S.until - ctx.now(), cur: S.ph === 'fire' ? S.cur : null, ok: S.ok, sea: Object.fromEntries(S.order.map((u) => [u, S.sea[u].join('')])), down: Object.fromEntries(S.order.map((u) => [u, S.f[u].filter((s) => S.over || sunk(S, u, s)).map((s) => ({ ...s, k: S.f[u].indexOf(s), d: sunk(S, u, s) ? 1 : 0 }))])), act: S.act }),
  priv: (S, u) => (S.f[u] ? { f: S.f[u], sel: S.sel[u] } : null),
  status: () => '', isBot, badge: (s, u) => (s.ph === 'place' ? (s.ok.includes(u) ? tr('준비', 'Ready') : '') : s.down[u] ? tr(`${5 - s.down[u].filter((x) => x.d).length}척`, `${5 - s.down[u].filter((x) => x.d).length} left`) : ''),
  view(s, priv, me, nm, ui, over) {
    const seat = s.order.includes(me), my = !over && s.cur === me, a = s.act, f = (priv && priv.f) || [];
    if (s.ph === 'place') {
      const ready = s.ok.includes(me);
      return `<div class="g-panel sp-panel place"><div class="sp-main"><div class="dr-top"><div class="dr-w"><b>${seat ? tr('배를 숨기세요', 'Hide your ships') : tr('배를 숨기는 중', 'Hiding ships')}</b></div>${secs(s)}</div>${seat ? board(null, f.map((x, k) => boat(x, k, priv.sel === k ? 'sel' : '')).join(''), -1, ready ? '' : 'cell', 'big') : ''}</div>
        <div class="sp-side">${!seat ? '' : ready ? tr('<span class="pt-k">상대를 기다려요</span>', '<span class="pt-k">Waiting for your rival</span>') : `<span class="pt-k">${priv && priv.sel >= 0 ? tr('빈 칸을 누르면 옮기고, 배를 다시 누르면 돌려요', 'Tap a square to move it, tap the ship again to turn it') : tr('배를 누르면 옮길 수 있어요', 'Tap a ship to move it')}</span><button class="pt-btn gray" data-a="mix">${tr('섞기', 'Shuffle')}</button><button class="pt-btn" data-a="ok">${tr('준비', 'Ready')}</button>`}</div></div>`;
    }
    const [p, q] = seat ? [s.order.find((u) => u !== me), me] : s.order, at = (u) => (a && a.t === u ? a.i : -1);
    const fl = (u) => (u === me && !over ? f.map((x, k) => boat(x, k, '')) : s.down[u].map((x) => boat(x, x.k, x.d ? 'down' : ''))).join('');
    const say = a ? (a.r === 'sunk' ? tr('격침!', 'Sunk!') : a.r === 'hit' ? tr('명중!', 'Hit!') : tr('빗나감', 'Miss')) : '';
    return `<div class="g-panel sp-panel${my ? ' my' : ''}"><div class="sp-main"><div class="dr-top"><div class="dr-w"><b>${seat ? tr(`${nm(p)}의 바다`, `${nm(p)}'s sea`) : nm(p)}</b></div>${over ? '' : secs(s)}</div>${board(s.sea[p], fl(p), at(p), my ? 'fire' : '', 'big')}</div>
      <div class="sp-side"><div class="sp-t"><span class="pt-k">${over ? '' : my ? tr('쏠 칸을 누르세요', 'Tap a square to fire') : tr(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)}</span><b class="${a ? a.r : ''}">${say}</b>${left(s.down[p].filter((x) => x.d))}</div>${board(s.sea[q], fl(q), at(q), '', 'sm')}</div></div>`;
  },
};
