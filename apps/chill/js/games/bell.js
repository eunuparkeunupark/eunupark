// 동물 파이브: 같은 동물이 딱 다섯 마리면 FIVE! 치기(할리갈리 방식 규칙, 이름·그림은 직접 만든 것).
// 56장: 동물 넷(고양이·강아지·소·돼지, js/games/animals.js)마다 1마리×5·2마리×3·3마리×3·4마리×2·5마리×1. 똑같이 나눠 각자 뒤집힌 더미.
// 차례에 내 카드(Space)를 눌러 맨 위를 앞면 더미에 놓는다(3초 지나면 저절로). 보이는 맨 위 카드들에서 한 동물이 정확히 5마리면
// FIVE!(B). 호스트에 먼저 닿은 사람이 맞으면 앞면 더미를 모두 가져가고, 틀리면 다른 사람에게 한 장씩 준다.
// 뒤집을 카드가 없으면 탈락. 마지막 한 명, 또는 4분 뒤 카드가 가장 많은 사람이 이긴다.
import { L as tr, B } from '../i18n.js';
import { NAMES, spots } from './animals.js';
export function faceCard(c) {
  if (!c || !NAMES[c[0]] || !(c[1] >= 1 && c[1] <= 5)) return '<div class="fb-card empty"></div>';
  return `<div class="fb-card"><svg viewBox="0 0 200 300" role="img" aria-label="${tr(`${NAMES[c[0]]} ${c[1]}마리`, `${NAMES[c[0]]} × ${c[1]}`)}">${spots(c[0], c[1])}</svg></div>`;
}
const FLIP = 3000, GAME = 240000;
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const total = (S, u) => S.down[u].length + S.up[u].length;
const live = (S) => S.order.filter((u) => !S.outs.includes(u));
function five(S) {
  const sum = [0, 0, 0, 0];
  for (const u of live(S)) { const t = S.up[u][S.up[u].length - 1]; if (t) sum[t[0]] += t[1]; }
  return sum.includes(5);
}
function nextTurn(S, ctx) {
  const L = S.order.length;
  for (let k = 1; k <= L; k++) {
    const i = (S.turn + k) % L, u = S.order[i]; if (S.outs.includes(u)) continue;
    if (!S.down[u].length) { S.outs.push(u); S.mid.push(...S.up[u]); S.up[u] = []; S.msg = B('탈락', 'is out'); S.msgU = u; continue; }
    S.turn = i; break;
  }
  S.until = ctx.now() + FLIP; end(S, ctx);
}
function end(S, ctx) {
  const l = live(S);
  if (l.length <= 1) S.over = { win: l };
  else if (ctx.now() > S.endAt) { const best = Math.max(...l.map((u) => total(S, u))); S.over = { win: l.filter((u) => total(S, u) === best) }; }
}

export default {
  key: 'bell', title: tr('동물 파이브', 'Animal Five'), min: 2, max: 5, three: true,
  rules: tr('차례가 되면 내 카드를 눌러 뒤집어요(스페이스). 같은 동물이 딱 다섯 마리 보이면 먼저 FIVE! 를 누르세요(B).', 'Tap your deck to flip a card on your turn (Space). When exactly five of one animal are showing, be first to hit FIVE! (B)'),
  keys: { Space: 'flip', KeyB: 'ring' },
  init(S, players, ctx) {
    const d = [];
    for (let f = 0; f < 4; f++) for (const [n, k] of [[1, 5], [2, 3], [3, 3], [4, 2], [5, 1]]) for (let i = 0; i < k; i++) d.push([f, n]);
    shuffle(d, ctx.rnd);
    const down = {}, up = {}; players.forEach((u) => { down[u] = []; up[u] = []; });
    d.forEach((c, i) => down[players[i % players.length]].push(c));
    Object.assign(S, { order: players, outs: [], down, up, mid: [], turn: 0, until: ctx.now() + FLIP, endAt: ctx.now() + GAME, quiet: 0, msg: '' });
  },
  input(S, uid, m, ctx) {
    if (S.over || S.outs.includes(uid)) return;
    if (m.a === 'flip') {
      if (S.order[S.turn] !== uid) return;
      const c = S.down[uid].pop(); if (c) S.up[uid].push(c); S.msg = ''; S.act = { u: uid, a: 'flip', k: (S.k = (S.k || 0) + 1) }; nextTurn(S, ctx); return;
    }
    if (m.a !== 'ring' || ctx.now() < S.quiet) return;
    if (five(S)) {
      const got = [...S.mid]; S.mid = [];
      for (const u of S.order) { got.push(...S.up[u]); S.up[u] = []; }
      S.down[uid].unshift(...shuffle(got, ctx.rnd)); S.msg = B(`카드 ${got.length}장 획득`, `won ${got.length} cards`); S.msgU = uid; S.quiet = ctx.now() + 900; S.ring = ctx.now(); S.ringU = uid; S.act = { u: uid, a: 'take', k: (S.k = (S.k || 0) + 1) };
      S.turn = S.order.indexOf(uid); S.until = ctx.now() + FLIP;
    } else {
      let n = 0; for (const u of live(S)) if (u !== uid && S.down[uid].length) { S.down[u].unshift(S.down[uid].pop()); n++; }
      S.msg = B(`땡! 카드 ${n}장을 나눠 줘요`, `was wrong and gives away ${n} cards`); S.msgU = uid; S.ring = ctx.now(); S.ringU = uid;
      if (!S.down[uid].length && !S.up[uid].length) { S.outs.push(uid); if (S.order[S.turn] === uid) nextTurn(S, ctx); }
    }
    end(S, ctx);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (ctx.now() > S.endAt) { end(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    const u = S.order[S.turn], c = S.down[u].pop(); if (c) S.up[u].push(c); S.act = { u, a: 'flip', k: (S.k = (S.k || 0) + 1) }; nextTurn(S, ctx); return true;
  },
  // 로봇: 차례면 뒤집고, 한 색이 5마리면 조금 늦게(0.6~1.4초) 종. 아주 가끔 잘못 친다
  bot(S, uid, ctx, mem) {
    if (S.over || S.outs.includes(uid)) return null;
    const now = ctx.now();
    if (five(S) && now >= S.quiet) { if (!mem.ringAt) mem.ringAt = now + 600 + ctx.rnd() * 800; if (now > mem.ringAt) { mem.ringAt = 0; return { a: 'ring' }; } }
    else mem.ringAt = 0;
    if (!five(S) && now >= S.quiet && ctx.rnd() < 0.002) return { a: 'ring' };
    if (S.order[S.turn] === uid) {
      const key = S.k || 0; if (mem.key !== key) { mem.key = key; mem.at = now + 700 + ctx.rnd() * 900; }
      if (now > mem.at && !mem.ringAt) { mem.at = Infinity; return { a: 'flip' }; }
    }
    return null;
  },
  leave(S, uid, ctx) { if (S.outs.includes(uid)) return; S.outs.push(uid); S.mid.push(...S.down[uid], ...S.up[uid]); S.down[uid] = []; S.up[uid] = []; if (S.order[S.turn] === uid) nextTurn(S, ctx); end(S, ctx); },
  pub(S, ctx) { return { order: S.order, outs: S.outs, top: Object.fromEntries(S.order.map((u) => [u, S.up[u][S.up[u].length - 1] || null])), n: Object.fromEntries(S.order.map((u) => [u, S.down[u].length])), cur: S.order[S.turn], left: S.until - ctx.now(), msg: S.msg, msgU: S.msgU, ring: S.ring || 0, ringU: S.ringU || null, mid: S.mid.length, upn: Object.fromEntries(S.order.map((u) => [u, S.up[u].length])), act: S.act || null }; },
  status(s, me, nm) { return s.outs.includes(me) ? tr('탈락했어요', "You're out") : s.cur === me ? tr('내 차례예요. 카드를 뒤집으세요', 'Your turn. Flip a card') : tr(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`); },
  // 캠 칸 아래: 그 사람이 뒤집은 맨 위 카드
  under(s, u) { return s.order.includes(u) ? faceCard(s.top[u]) : ''; },
  view(s, priv, me, nm, ui, over) {
    const mine = s.order.includes(me) && !s.outs.includes(me), my = !over && s.cur === me;
    return `<div class="fb2">${mine ? `<button class="fb-deck" data-a="flip" ${my ? '' : 'disabled'}><small>${tr('남은 카드', 'Cards left')}</small><b>${s.n[me]}</b></button>` : ''}<button class="fb-five" data-a="ring" ${over || !mine ? 'disabled' : ''}>FIVE!</button></div>
      ${s.msg ? `<div class="g-msg">${s.msgU ? nm(s.msgU) + ' ' : ''}${s.msg}</div>` : ''}`;
  },
};
