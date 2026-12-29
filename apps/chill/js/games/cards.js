// 색깔 카드: 색·숫자 맞추기 카드 게임(UNO 방식 규칙, 이름·카드 그림은 직접 만든 것).
// 108장: 색 4가지(r·y·g·b)마다 0 한 장, 1~9·Skip(S)·Reverse(R)·+2(D) 두 장씩, Wild(W)·Wild +4(W4) 네 장씩. 처음 7장.
// 색이나 숫자·기호가 같아야 내고, Wild 는 색을 고른다. 낼 게 없으면 한 장 뽑고, 뽑은 카드가 맞으면 바로 낼 수 있다.
// 2명이면 Reverse = Skip. +2·+4 는 쌓지 않는다. 한 장 남으면 Last 버튼 3초(안 누르면 2장). 턴 20초(넘으면 한 장 뽑고 넘김).
import { L as tr, B } from '../i18n.js';
const COLS = ['r', 'y', 'g', 'b'];
const CNAME = { r: tr('빨강', 'Red'), y: tr('노랑', 'Yellow'), g: tr('초록', 'Green'), b: tr('파랑', 'Blue') };
const TURN = 20000;
function deck(rnd) {
  const d = [];
  for (const c of COLS) { d.push(c + '0'); for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) d.push(c + v, c + v); }
  for (let i = 0; i < 4; i++) d.push('W', 'W4');
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const col = (c) => (c[0] === 'W' ? null : c[0]);
const val = (c) => (c[0] === 'W' ? c : c.slice(1));
export const fits = (c, top, color) => c[0] === 'W' || col(c) === color || val(c) === val(top);
function draw(S, uid, n, ctx) {
  for (let i = 0; i < n; i++) {
    if (!S.pile.length) { const top = S.disc.pop(); S.pile = S.disc; S.disc = [top]; for (let k = S.pile.length - 1; k > 0; k--) { const j = Math.floor(ctx.rnd() * (k + 1)); [S.pile[k], S.pile[j]] = [S.pile[j], S.pile[k]]; } }
    if (!S.pile.length) return;
    S.hands[uid].push(S.pile.pop());
  }
}
const live = (S) => S.order.filter((u) => !S.gone.includes(u));
function next(S, k = 1) { const L = S.order.length; let i = S.turn; for (let n = 0; n < k; ) { i = (i + S.dir + L) % L; if (!S.gone.includes(S.order[i])) n++; } return i; }
function advance(S, ctx, k = 1) { S.turn = next(S, k); S.drew = false; S.until = ctx.now() + TURN; }

export default {
  key: 'cards', title: tr('색깔 카드', 'Color Cards'), min: 2, max: 5, three: true, keys: { KeyL: 'last' },
  rules: tr('색이나 숫자가 같은 카드를 내요. 낼 카드가 없으면 더미에서 뽑고, 한 장 남기 전에 LAST ONE! 을 누르세요.', 'Match the color or the number. Skip, Reverse, +2, Wild and Wild +4. Look at a card and click to play it, click the deck to draw. Press L (or LAST) when one card is left.'),
  init(S, players, ctx) {
    const pile = deck(ctx.rnd), hands = {};
    for (const u of players) hands[u] = pile.splice(-7);
    let top; do { top = pile.pop(); if (!/^[rygb][0-9]$/.test(top)) pile.unshift(top); } while (!/^[rygb][0-9]$/.test(top));
    Object.assign(S, { order: players, gone: [], hands, pile, disc: [top], color: top[0], turn: 0, dir: 1, drew: false, until: ctx.now() + TURN, last: null, msg: '' });
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (m.a === 'last') { if (S.last && S.last.u === uid) { S.last = null; S.msg = B('라스트!', 'LAST!'); S.msgU = uid; } return; }
    if (S.order[S.turn] !== uid) return;
    const h = S.hands[uid];
    if (m.a === 'draw' && !S.drew) {
      draw(S, uid, 1, ctx); S.msg = ''; const c = h[h.length - 1]; S.act = { u: uid, a: 'draw', k: (S.k = (S.k || 0) + 1) };
      if (c && fits(c, S.disc[S.disc.length - 1], S.color)) { S.drew = true; S.until = ctx.now() + TURN; } else advance(S, ctx);
      return;
    }
    if (m.a === 'pass' && S.drew) { advance(S, ctx); return; }
    if (m.a !== 'play') return;
    const i = +m.v, c = h[i]; if (c == null) return;
    if (S.drew && i !== h.length - 1) return;
    if (!fits(c, S.disc[S.disc.length - 1], S.color)) return;
    if (c[0] === 'W' && !COLS.includes(m.c)) return;
    h.splice(i, 1); S.disc.push(c); S.color = c[0] === 'W' ? m.c : c[0]; S.msg = ''; S.msgU = uid; S.act = { u: uid, a: 'play', k: (S.k = (S.k || 0) + 1) };
    if (S.last && S.last.u !== uid) S.last = null;
    if (!h.length) { S.over = { win: [uid] }; return; }
    if (h.length === 1) S.last = { u: uid, until: ctx.now() + 3000 };
    const v = val(c), two = live(S).length === 2;
    if (v === 'S' || (v === 'R' && two)) { S.msg = B('건너뛰기', 'Skip'); advance(S, ctx, 2); }
    else if (v === 'R') { S.dir = -S.dir; S.msg = B('방향 바꿈', 'Reverse'); advance(S, ctx); }
    else if (v === 'D' || v === 'W4') { const t = S.order[next(S)]; draw(S, t, v === 'D' ? 2 : 4, ctx); S.act2 = { u: t, n: v === 'D' ? 2 : 4, k: S.act.k }; S.msg = `${v === 'D' ? '+2' : '+4'}`; S.msgU = t; advance(S, ctx, 2); }
    else advance(S, ctx);
  },
  tick(S, ctx) {
    if (S.over) return false;
    let ch = false;
    if (S.last && ctx.now() > S.last.until) { draw(S, S.last.u, 2, ctx); S.msg = B('LAST ONE! 을 안 눌러서 +2장', 'Forgot Last: +2'); S.msgU = S.last.u; S.last = null; ch = true; }
    if (ctx.now() > S.until) { const u = S.order[S.turn]; if (!S.drew) draw(S, u, 1, ctx); advance(S, ctx); ch = true; }
    return ch;
  },
  leave(S, uid, ctx) {
    if (S.gone.includes(uid)) return; S.gone.push(uid);
    const l = live(S); if (l.length <= 1) { S.over = { win: l }; return; }
    if (S.order[S.turn] === uid) advance(S, ctx);
  },
  pub(S, ctx) { return { order: S.order, gone: S.gone, n: Object.fromEntries(S.order.map((u) => [u, S.hands[u].length])), top: S.disc[S.disc.length - 1], color: S.color, cur: S.order[S.turn], dir: S.dir, drew: S.drew, last: S.last && S.last.u, left: S.until - ctx.now(), msg: S.msg, msgU: S.msgU, pile: S.pile.length, disc: S.disc.slice(-8), dn: S.disc.length, act: S.act || null, act2: S.act2 || null }; },
  status(s, me, nm) { return s.cur === me ? (s.drew ? tr('뽑은 카드를 내거나 넘기세요', 'Play the card you drew, or pass') : tr('내 차례', 'Your turn')) : tr(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`); },
  priv(S, uid) { return { hand: S.hands[uid] || [] }; },
  // 로봇: 낼 수 있으면 숫자 → 기능 → Wild 순, 없으면 뽑고(맞으면 내고 아니면 Pass). Wild 색은 손에 가장 많은 색. 한 장 남으면 Last
  bot(S, uid, ctx, mem) {
    if (S.over) return null;
    const now = ctx.now();
    if (S.last && S.last.u === uid) { if (!mem.lastAt) mem.lastAt = now + 700 + ctx.rnd() * 1200; if (now > mem.lastAt) { mem.lastAt = 0; return { a: 'last' }; } return null; }
    if (S.order[S.turn] !== uid) { mem.key = null; return null; }
    const key = S.turn + ':' + S.disc.length + ':' + S.drew + ':' + S.hands[uid].length;
    if (mem.key !== key) { mem.key = key; mem.at = now + 900 + ctx.rnd() * 1100; return null; }
    if (now < mem.at) return null;
    const h = S.hands[uid], top = S.disc[S.disc.length - 1];
    const colorFor = () => { const n = { r: 0, y: 0, g: 0, b: 0 }; for (const c of h) if (c[0] !== 'W') n[c[0]]++; return Object.entries(n).sort((a, b) => b[1] - a[1] || ctx.rnd() - 0.5)[0][0]; };
    const playIdx = (i) => (h[i][0] === 'W' ? { a: 'play', v: i, c: colorFor() } : { a: 'play', v: i });
    if (S.drew) { const i = h.length - 1; return fits(h[i], top, S.color) ? playIdx(i) : { a: 'pass' }; }
    const ok = h.map((c, i) => i).filter((i) => fits(h[i], top, S.color));
    if (!ok.length) return { a: 'draw' };
    const rank = (c) => (c[0] === 'W' ? (c === 'W4' ? 3 : 2) : /[0-9]/.test(c[1]) ? 0 : 1);
    ok.sort((a, b) => rank(h[a]) - rank(h[b]) || ctx.rnd() - 0.5);
    return playIdx(ok[0]);
  },
  // 캠 칸 구석: 손에 남은 장 수
  badge(s, u) { return s.order.includes(u) ? String(s.n[u]) : ''; },
  view(s, priv, me, nm, ui, over) {
    const hand = (priv && priv.hand) || [], my = !over && s.cur === me;
    const lab = (c) => (c[0] === 'W' ? (c === 'W4' ? '+4' : 'W') : { S: '⦸', R: '⇄', D: '+2' }[c.slice(1)] || c.slice(1));
    const cls = (c) => `cc2 ${c[0] === 'W' ? 'cc-w' : 'cc-' + c[0]}`;
    // 버린 더미: 마지막 몇 장을 돌려 겹쳐 쌓고 맨 위를 크게
    const disc = (s.disc || [s.top]).slice(-5), base = (s.dn || disc.length) - disc.length;
    const ang = (k) => ((k * 47) % 64) - 32;
    const pile = disc.map((c, i) => `<span class="${cls(c)}" style="--r:${ang(base + i)}deg;z-index:${i}"><b>${lab(c)}</b></span>`).join('');
    const pick = ui.wild != null ? +ui.wild : null;
    const n = hand.length, f = n > 1 ? Math.min(0.6, 2.5 / (n - 1)) : 0, step = n > 1 ? Math.min(9, 34 / (n - 1)) : 0;
    const fan = hand.map((c, i) => {
      const ok = my && fits(c, s.top, s.color) && (!s.drew || i === n - 1);
      const d = i - (n - 1) / 2;
      const act = ok ? (c[0] === 'W' ? `data-a="ui" data-k="wild" data-v="${i}"` : `data-a="play" data-v="${i}"`) : 'disabled';
      return `<button class="${cls(c)}${ok ? ' ok' : ''}${pick === i ? ' up' : ''}" style="--r:${(d * step).toFixed(1)}deg;--y:${(Math.abs(d) * Math.abs(d) * step * 0.35).toFixed(1)}px" ${act}><b>${lab(c)}</b></button>`;
    }).join('');
    return `<div class="cc-table">
        <button class="cc-deck" data-a="draw" ${my && !s.drew ? '' : 'disabled'} aria-label="${tr('카드 뽑기', 'Draw')}"><span>${s.pile}</span></button>
        <div class="cc-pile">${pile}</div>
        <div class="cc-side"><i class="cc-dot cc-${s.color}"></i><span class="cc-dir">${s.dir > 0 ? '↻' : '↺'}</span>${over ? '' : `<span class="tb-t" data-until="${s.until}"></span>`}${my && s.drew ? tr('<button class="cc-pass" data-a="pass">넘기기</button>', '<button class="cc-pass" data-a="pass">Pass</button>') : ''}</div>
      </div>
      ${s.msg ? `<div class="g-msg">${s.msgU ? nm(s.msgU) + ' ' : ''}${s.msg}</div>` : '<div class="g-msg"></div>'}
      ${pick != null && my ? `<div class="cc-pick">${['r', 'y', 'g', 'b'].map((c) => `<button class="cc-c cc-${c}" data-a="play" data-v="${pick}" data-c="${c}" aria-label="${CNAME[c]}"></button>`).join('')}</div>` : ''}
      <div class="cc-fan" style="--f:${f.toFixed(3)}">${fan}</div>
      ${s.order.includes(me) ? `<button class="cc-last${s.last === me ? ' hot' : ''}" data-a="last" ${s.last === me && !over ? '' : 'disabled'}>LAST<br>ONE!</button>` : ''}`;
  },
};
