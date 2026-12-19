// Fruit Bell: 과일 합이 5면 종 치기(할리갈리 방식 규칙, 이름·그림은 직접 만든 것).
// 56장: 고양이 4색마다 1개×5·2개×3·3개×3·4개×2·5개×1. 똑같이 나눠 각자 뒤집힌 더미.
// 차례에 Flip(Space)으로 맨 위를 앞면 더미에 놓는다(3초 지나면 저절로). 보이는 맨 위 카드들에서 한 색 고양이가 정확히 5마리면
// Bell(B). 호스트에 먼저 닿은 사람이 맞으면 앞면 더미를 모두 가져가고, 틀리면 다른 사람에게 한 장씩 준다.
// 뒤집을 카드가 없으면 탈락. 마지막 한 명, 또는 4분 뒤 카드가 가장 많은 사람이 이긴다.
// 과일 대신 EP 동전 4색(빨강·주황·초록·보라). 카드에는 같은 색 동전이 1~5개, 한 색이 정확히 5개면 FIVE!
export const CATS = [{ n: 'Red', c: '#cc0000', t: '#ef6b6b' }, { n: 'Orange', c: '#e69138', t: '#f6c48c' }, { n: 'Green', c: '#6aa84f', t: '#a9d495' }, { n: 'Purple', c: '#674ea7', t: '#a593d6' }];
// 동전 자리(3×3 칸 번호, 주사위처럼)
const SPOTS = { 1: [4], 2: [0, 2], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8] };
export function faceCard(c) {
  if (!c) return '<div class="fb-card empty"></div>';
  const f = CATS[c[0]], on = new Set(SPOTS[c[1]] || []);
  let h = ''; for (let i = 0; i < 9; i++) h += on.has(i) ? `<i style="--c:${f.c};--t:${f.t}">EP</i>` : '<span></span>';
  return `<div class="fb-card">${h}</div>`;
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
    if (!S.down[u].length) { S.outs.push(u); S.mid.push(...S.up[u]); S.up[u] = []; S.msg = 'OUT'; S.msgU = u; continue; }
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
  key: 'bell', title: 'Fruit Bell', sub: 'Halli Galli-style bell game', min: 2, max: 5, three: true,
  rules: 'Flip a card on your turn (tap your deck or Space). When exactly five coins of one color are showing, hit FIVE! first (or B).',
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
      S.down[uid].unshift(...shuffle(got, ctx.rnd)); S.msg = `+${got.length}`; S.msgU = uid; S.quiet = ctx.now() + 900; S.ring = ctx.now(); S.ringU = uid; S.act = { u: uid, a: 'take', k: (S.k = (S.k || 0) + 1) };
      S.turn = S.order.indexOf(uid); S.until = ctx.now() + FLIP;
    } else {
      let n = 0; for (const u of live(S)) if (u !== uid && S.down[uid].length) { S.down[u].unshift(S.down[uid].pop()); n++; }
      S.msg = `Wrong bell -${n}`; S.msgU = uid; S.ring = ctx.now(); S.ringU = uid;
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
  status(s, me, nm) { return s.outs.includes(me) ? 'You are out' : s.cur === me ? 'Your turn: flip' : `${nm(s.cur)} flips`; },
  // 캠 칸 아래: 그 사람이 뒤집은 맨 위 카드
  under(s, u) { return s.order.includes(u) ? faceCard(s.top[u]) : ''; },
  view(s, priv, me, nm, ui, over) {
    const mine = s.order.includes(me) && !s.outs.includes(me), my = !over && s.cur === me;
    return `<div class="fb2">${mine ? `<button class="fb-deck" data-a="flip" ${my ? '' : 'disabled'}><small>Cards left</small><b>${s.n[me]}</b></button>` : ''}<button class="fb-five" data-a="ring" ${over || !mine ? 'disabled' : ''}>FIVE!</button></div>
      ${s.msg ? `<div class="g-msg">${s.msgU ? nm(s.msgU) + ' ' : ''}${s.msg}</div>` : ''}`;
  },
};
