// Fruit Bell: 과일 합이 5면 종 치기(할리갈리 방식 규칙, 이름·그림은 직접 만든 것).
// 56장: 과일 4가지(딸기·바나나·라임·자두)마다 1개×5·2개×3·3개×3·4개×2·5개×1. 똑같이 나눠 각자 뒤집힌 더미.
// 차례에 Flip(Space)으로 맨 위를 앞면 더미에 놓는다(3초 지나면 저절로). 보이는 맨 위 카드들에서 한 과일이 정확히 5개면
// Bell(B). 호스트에 먼저 닿은 사람이 맞으면 앞면 더미를 모두 가져가고, 틀리면 다른 사람에게 한 장씩 준다.
// 뒤집을 카드가 없으면 탈락. 마지막 한 명, 또는 4분 뒤 카드가 가장 많은 사람이 이긴다.
const FRUITS = [{ n: 'Strawberry', c: '#e2384d' }, { n: 'Banana', c: '#f2c230' }, { n: 'Lime', c: '#6abf3a' }, { n: 'Plum', c: '#8a4bb8' }];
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
  key: 'bell', title: 'Fruit Bell', sub: 'Halli Galli-style bell game', min: 2, max: 4,
  rules: 'Flip a card on your turn. When exactly five of one fruit are showing, ring the bell first. Space flips, B rings.',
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
      const c = S.down[uid].pop(); if (c) S.up[uid].push(c); S.msg = ''; nextTurn(S, ctx); return;
    }
    if (m.a !== 'ring' || ctx.now() < S.quiet) return;
    if (five(S)) {
      const got = [...S.mid]; S.mid = [];
      for (const u of S.order) { got.push(...S.up[u]); S.up[u] = []; }
      S.down[uid].unshift(...shuffle(got, ctx.rnd)); S.msg = `+${got.length}`; S.msgU = uid; S.quiet = ctx.now() + 900; S.ring = ctx.now();
      S.turn = S.order.indexOf(uid); S.until = ctx.now() + FLIP;
    } else {
      let n = 0; for (const u of live(S)) if (u !== uid && S.down[uid].length) { S.down[u].unshift(S.down[uid].pop()); n++; }
      S.msg = `Wrong bell -${n}`; S.msgU = uid; S.ring = ctx.now();
      if (!S.down[uid].length && !S.up[uid].length) { S.outs.push(uid); if (S.order[S.turn] === uid) nextTurn(S, ctx); }
    }
    end(S, ctx);
  },
  tick(S, ctx) {
    if (S.over) return false;
    if (ctx.now() > S.endAt) { end(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    const u = S.order[S.turn], c = S.down[u].pop(); if (c) S.up[u].push(c); nextTurn(S, ctx); return true;
  },
  leave(S, uid, ctx) { if (S.outs.includes(uid)) return; S.outs.push(uid); S.mid.push(...S.down[uid], ...S.up[uid]); S.down[uid] = []; S.up[uid] = []; if (S.order[S.turn] === uid) nextTurn(S, ctx); end(S, ctx); },
  pub(S, ctx) { return { order: S.order, outs: S.outs, top: Object.fromEntries(S.order.map((u) => [u, S.up[u][S.up[u].length - 1] || null])), n: Object.fromEntries(S.order.map((u) => [u, S.down[u].length])), cur: S.order[S.turn], left: S.until - ctx.now(), msg: S.msg, msgU: S.msgU, ring: S.ring || 0, mid: S.mid.length }; },
  view(s, priv, me, nm, ui, over) {
    const face = (c) => { if (!c) return '<div class="fb-card empty"></div>'; const f = FRUITS[c[0]]; return `<div class="fb-card"><div class="fb-f n${c[1]}">${'<i></i>'.repeat(c[1])}</div></div>`.replace(/<i><\/i>/g, `<i style="background:${f.c}"></i>`); };
    return `<div class="fb-grid">${s.order.map((u) => `<div class="fb-seat${u === s.cur && !over ? ' on' : ''}${s.outs.includes(u) ? ' out' : ''}">${face(s.top[u])}<span>${nm(u)} <em>${s.n[u]}</em></span></div>`).join('')}</div>
      ${s.msg ? `<div class="tb-msg">${s.msgU ? nm(s.msgU) + ' ' : ''}${s.msg}</div>` : ''}
      ${over ? '' : `<div class="tb-acts"><button class="tb-btn sm" data-a="flip" ${s.cur === me ? '' : 'disabled'}>Flip <kbd>Space</kbd></button><button class="tb-btn bell" data-a="ring" ${s.outs.includes(me) ? 'disabled' : ''}>Bell <kbd>B</kbd></button><span class="tb-t" data-until="${s.until}"></span></div>`}`;
  },
};
