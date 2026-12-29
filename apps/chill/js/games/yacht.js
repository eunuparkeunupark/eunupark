// 요트 다이스(1~4명): 주사위 다섯 개를 세 번까지 굴려(남길 것은 눌러 고정) 열두 칸을 하나씩 채운다. 모두 채우면 합계가 가장 큰 사람이 승리.
// 위 여섯 칸(1~6)의 합이 63 이상이면 보너스 35. 한 차례 45초, 넘기면 가장 높은 칸에 저절로 적힌다(한 번도 안 굴렸으면 굴려서).
import { L, B } from '../i18n.js';
import { isBot, live, humans, newId, panel, rank, secs, esc } from './kit.js';
const TURN = 45000, PAUSE = 1300;
export const CATS = ['1', '2', '3', '4', '5', '6', L('초이스', 'Choice'), L('포커', 'Four of a kind'), L('풀하우스', 'Full house'), L('스몰 스트레이트', 'Small straight'), L('라지 스트레이트', 'Large straight'), L('요트', 'Yacht')];
export function score(d, c) {
  const n = [0, 0, 0, 0, 0, 0, 0]; let sum = 0; for (const x of d) { n[x]++; sum += x; }
  const run = (l) => [1, 2, 3].some((a) => a + l <= 7 && Array.from({ length: l }, (_, i) => n[a + i]).every(Boolean));
  if (c < 6) return n[c + 1] * (c + 1);
  if (c === 6) return sum;
  if (c === 7) return n.some((x) => x >= 4) ? sum : 0;
  if (c === 8) return (n.includes(3) && n.includes(2)) || n.includes(5) ? sum : 0;
  if (c === 9) return run(4) ? 15 : 0;
  if (c === 10) return run(5) ? 30 : 0;
  return n.includes(5) ? 50 : 0;
}
export const upper = (c) => c.slice(0, 6).reduce((a, v) => a + (v || 0), 0);
export const total = (c) => c.reduce((a, v) => a + (v || 0), 0) + (upper(c) >= 63 ? 35 : 0);
// 로봇: 칸마다 평소 나오는 점수(PAR)보다 얼마나 좋은지로 고르고, 남길 주사위는 32가지를 조금씩 굴려 본다
const PAR = [2, 5, 8, 12, 15, 18, 22, 13, 17, 10, 14, 12];
const best = (d, card) => { let b = [-1, -99]; for (let c = 0; c < 12; c++) if (card[c] == null) { const v = score(d, c) - PAR[c]; if (v > b[1]) b = [c, v]; } return b; };
export function keepOf(d, card, rnd) {
  let m = 31, bv = best(d, card)[1] + 0.5;
  for (let k = 0; k < 31; k++) { let s = 0; for (let i = 0; i < 40; i++) s += best(d.map((x, j) => (k >> j & 1 ? x : 1 + Math.floor(rnd() * 6))), card)[1]; if (s / 40 > bv) { bv = s / 40; m = k; } }
  return m;
}
function finish(S) { S.cur = null; S.ph = 'end'; const a = live(S), top = Math.max(...a.map((u) => total(S.card[u]))); S.over = a.length ? { win: a.filter((u) => total(S.card[u]) === top) } : { text: B('끝!', 'Time!') }; }
function turn(S, u, ctx) { Object.assign(S, { cur: u, ph: 'play', d: [0, 0, 0, 0, 0], keep: 0, r: 3, put: null, until: ctx.now() + TURN }); }
function next(S, ctx) {
  const o = S.order; let i = o.indexOf(S.cur);
  for (let k = 0; k < o.length; k++) { i = (i + 1) % o.length; if (!S.gone.includes(o[i]) && S.card[o[i]].some((v) => v == null)) { turn(S, o[i], ctx); return; } }
  finish(S);
}
const roll = (S, ctx) => { S.d = S.d.map((x, i) => (S.keep >> i & 1 && x ? x : 1 + Math.floor(ctx.rnd() * 6))); S.r--; S.k++; S.rk = S.keep; S.fresh = 1; };
function put(S, c, ctx) { S.fresh = 0; const v = score(S.d, c); S.card[S.cur][c] = v; S.put = { c, v, k: ++S.pk }; S.ph = 'put'; S.until = ctx.now() + PAUSE; }
const DOT = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (v) => `<svg viewBox="0 0 60 60" aria-hidden="true">${(DOT[v] || []).map((p) => `<circle cx="${14 + (p % 3) * 16}" cy="${14 + Math.floor(p / 3) * 16}" r="${v === 1 ? 7.5 : 5.4}"${v === 1 ? ' class="r"' : ''}/>`).join('')}</svg>`;
export default {
  key: 'yacht', title: L('요트 다이스', 'Yacht Dice'), min: 1, max: 4,
  rules: L('주사위를 세 번까지 굴려 조합을 만들고 칸을 채워요. 남길 주사위는 눌러 두세요.', 'Roll up to three times and fill in a box. Tap the dice you want to keep.'),
  init(S, players, ctx) { Object.assign(S, { id: newId(), order: players, gone: [], card: Object.fromEntries(players.map((u) => [u, new Array(12).fill(null)])), k: 0, pk: 0, rk: 0 }); turn(S, players[0], ctx); },
  input(S, uid, m, ctx) {
    if (S.over || S.ph !== 'play' || uid !== S.cur) return;
    if (m.a === 'roll' && S.r > 0 && S.keep !== 31) roll(S, ctx);
    else if (m.a === 'keep' && S.r < 3 && S.r > 0 && Number.isInteger(m.v) && m.v >= 0 && m.v < 5) { S.keep ^= 1 << m.v; S.fresh = 0; }
    else if (m.a === 'put' && S.r < 3 && Number.isInteger(m.v) && m.v >= 0 && m.v < 12 && S.card[uid][m.v] == null) put(S, m.v, ctx);
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'put') next(S, ctx); else { if (S.r === 3) roll(S, ctx); put(S, best(S.d, S.card[S.cur])[0], ctx); }
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'play' || S.cur !== uid) return null;
    const k = `${S.k}:${S.pk}:${S.keep}`; if (mem.k !== k) { mem.k = k; mem.at = ctx.now() + (S.r === 3 ? 700 : 900) + ctx.rnd() * 500; if (mem.r !== S.k) { mem.r = S.k; mem.m = S.r < 3 && S.r > 0 ? keepOf(S.d, S.card[uid], ctx.rnd) : null; } return null; }
    if (ctx.now() < mem.at) return null; mem.k = '';
    if (S.r === 3) return { a: 'roll' };
    if (S.r === 0 || mem.m === 31) return { a: 'put', v: best(S.d, S.card[uid])[0] };
    const x = S.keep ^ mem.m; if (x) return { a: 'keep', v: 31 - Math.clz32(x) };
    return { a: 'roll' };
  },
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); if (S.over) return; if (!humans(S).length || (S.order.length > 1 && live(S).length < 2)) finish(S); else if (S.cur === uid) next(S, ctx); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), cur: S.cur, d: S.d, keep: S.keep, r: S.r, k: S.k, rk: S.rk, fresh: S.fresh || 0, put: S.put, card: S.card }),
  status: () => '', isBot, badge: (s, u) => (s.card[u] ? String(total(s.card[u])) : ''),
  view(s, priv, me, nm, ui, over) {
    const my = !over && s.cur === me && s.ph === 'play', who = s.order.includes(ui.u) ? ui.u : s.cur || (s.order.includes(me) ? me : s.order[0]), c = s.card[who], rolled = s.r < 3, live1 = !over && who === s.cur && rolled && s.ph === 'play', up = upper(c);
    const cell = (i) => { const v = c[i], p = v == null && live1 ? score(s.d, i) : null, can = my && live1 && v == null, now = who === s.cur && s.put && s.put.c === i && s.ph === 'put'; return `<${can ? 'button' : 'div'} class="yc-c${v != null ? ' on' : ''}${p ? ' hot' : ''}${now ? ' now' : ''}"${can ? ` data-a="put" data-v="${i}"` : ''}>${i < 6 ? `<span class="yc-i">${die(i + 1)}</span>` : `<span>${CATS[i]}</span>`}<b>${v ?? (p == null ? '' : p)}</b></${can ? 'button' : 'div'}>`; };
    const tabs = s.order.length < 2 ? '' : `<div class="yc-w">${s.order.map((u) => `<button class="${u === who ? 'on' : ''}" data-a="ui" data-k="u" data-v="${esc(u)}">${nm(u)} <b>${total(s.card[u])}</b></button>`).join('')}</div>`;
    const sheet = `${tabs}<div class="yc-g">${Array.from({ length: 6 }, (_, i) => cell(i) + cell(i + 6)).join('')}</div><div class="yc-b"><span>${L('1~6 보너스', '1–6 bonus')} <b>${up}/63</b>${up >= 63 ? ' +35' : ''}</span><span>${L('합계', 'Total')} <b>${total(c)}</b></span></div>`;
    if (over) return panel(`${s.order.length > 1 ? rank(s.order.slice().sort((a, b) => total(s.card[b]) - total(s.card[a])).map((u) => [u, total(s.card[u]), total(s.card[u]) === Math.max(...s.order.map((x) => total(s.card[x])))]), nm) : ''}${sheet}`, 'yc-panel over');
    const dice = `<div class="yc-d k${s.k % 2}">${s.d.map((v, i) => { const kept = s.keep >> i & 1, spun = s.fresh && rolled && !(s.rk >> i & 1); return `<button class="${kept ? 'keep' : ''}${spun ? ' roll' : ''}${v ? '' : ' q'}" style="--i:${i}"${my && rolled && s.r ? ` data-a="keep" data-v="${i}"` : ' disabled'} aria-label="${v || L('주사위', 'Die')}">${die(v)}</button>`; }).join('')}</div>`;
    const btn = my ? (s.r ? `<button class="pt-btn" data-a="roll"${s.keep === 31 ? ' disabled' : ''}>${L(`굴리기 ${s.r}`, `Roll ${s.r}`)}</button>` : L('<span class="pt-k">적을 칸을 고르세요</span>', '<span class="pt-k">Pick a box to score</span>')) : `<span class="pt-k">${s.ph === 'put' && s.put ? L(`${/^\d$/.test(CATS[s.put.c]) ? L(`${CATS[s.put.c]} 칸`, `${CATS[s.put.c]}s`) : CATS[s.put.c]} ${s.put.v}점`, `${/^\d$/.test(CATS[s.put.c]) ? L(`${CATS[s.put.c]} 칸`, `${CATS[s.put.c]}s`) : CATS[s.put.c]}: ${s.put.v} pts`) : s.cur ? L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`) : ''}</span>`;
    return panel(`<div class="yc-l">${sheet}</div><div class="yc-r"><div class="dr-top"><div class="dr-w"><span class="dr-n">${s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)}</span></div>${s.ph === 'play' ? secs(s) : ''}</div>${dice}<div class="yc-a">${btn}</div></div>`, `yc-panel${my ? ' my' : ''}`);
  },
};
