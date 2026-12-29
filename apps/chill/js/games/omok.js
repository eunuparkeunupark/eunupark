// 오목(2명): 15×15 판, 흑 먼저, 가로·세로·대각으로 5개 이상 이으면 승(자유 룰). 한 수 30초, 넘기면 패. 판이 차면 무승부.
// 책상에는 4명까지 앉을 수 있어서, 앉은 순서(uid 정렬)로 앞 두 명만 두고 나머지는 구경한다(pickPlayers).
// 판은 책상 위 3D(table3d.js)로 그리고, 교차점을 조준해 클릭하면 {a:'put', v: i(0..224)} 가 온다.
import { L, B } from '../i18n.js';
export const N = 15;
const TURN = 30000;
function five(b, i) {
  const c = b[i], x0 = i % N, y0 = Math.floor(i / N);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let n = 1;
    for (const s of [1, -1]) { let x = x0 + dx * s, y = y0 + dy * s; while (x >= 0 && x < N && y >= 0 && y < N && b[y * N + x] === c) { n++; x += dx * s; y += dy * s; } }
    if (n >= 5) return true;
  }
  return false;
}

// 로봇: 이기는 수 → 막는 수 → 줄 점수(내 줄·상대 줄 길이와 열린 끝) 가장 높은 곳. 첫 수는 가운데
const LINE = [0, 1, 12, 120, 1200, 100000];
function lineScore(b, x0, y0, c) {
  let sc = 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let n = 1, open = 0;
    for (const s of [1, -1]) {
      let x = x0 + dx * s, y = y0 + dy * s;
      while (x >= 0 && x < N && y >= 0 && y < N && b[y * N + x] === c) { n++; x += dx * s; y += dy * s; }
      if (x >= 0 && x < N && y >= 0 && y < N && !b[y * N + x]) open++;
    }
    if (n >= 5) sc += LINE[5]; else if (open) sc += LINE[n] * (open === 2 ? 2 : 1);
  }
  return sc;
}
export function bestMove(b, me, rnd = Math.random) {
  const op = 3 - me; let best = -1, bs = -1;
  if (!b.some(Boolean)) return (N >> 1) * N + (N >> 1);
  for (let i = 0; i < N * N; i++) {
    if (b[i]) continue;
    const x = i % N, y = Math.floor(i / N);
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < N && yy >= 0 && yy < N && b[yy * N + xx]) { near = true; break; } }
    if (!near) continue;
    const s = lineScore(b, x, y, me) * 1.1 + lineScore(b, x, y, op) + rnd() * 3;
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

export default {
  key: 'omok', title: L('오목', 'Five in a Row'), sub: L('오목 · 2명', 'Gomoku · 2 players'), min: 2, max: 2, three: true,
  rules: L('흑이 먼저 둬요. 가로·세로·대각선으로 다섯 개를 먼저 이으면 이겨요. 판에 놓을 자리를 보고 클릭.', 'Black goes first. First to get five in a row in any direction wins.'),
  pickPlayers: (who) => who.slice(0, 2), // 앉은 사람이 셋 이상이면 앞 두 명만(나머지는 구경)
  init(S, players, ctx) {
    Object.assign(S, { order: players, b: new Array(N * N).fill(0), turn: 0, last: -1, n: 0, until: ctx.now() + TURN, act: null });
  },
  input(S, uid, m, ctx) {
    if (S.over || m.a !== 'put' || S.order[S.turn] !== uid) return;
    const i = +m.v; if (!(i >= 0 && i < N * N) || S.b[i]) return;
    S.b[i] = S.turn + 1; S.last = i; S.n++; S.act = { u: uid, a: 'put', k: S.n };
    if (five(S.b, i)) { S.over = { win: [uid] }; return; }
    if (S.n >= N * N) { S.over = { text: B('무승부', 'Draw') }; return; }
    S.turn = 1 - S.turn; S.until = ctx.now() + TURN;
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    S.over = { text: B('시간 초과', 'Time out'), win: [S.order[1 - S.turn]] }; return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.order[S.turn] !== uid) return null;
    if (mem.n !== S.n) { mem.n = S.n; mem.at = ctx.now() + 800 + ctx.rnd() * 1200; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = Infinity;
    const i = bestMove(S.b, S.turn + 1, ctx.rnd); return i >= 0 ? { a: 'put', v: i } : null;
  },
  leave(S, uid) { const i = S.order.indexOf(uid); if (i < 0 || S.over) return; S.over = { text: B('한 명이 나갔어요', 'A player left'), win: [S.order[1 - i]] }; },
  pub(S, ctx) { return { order: S.order, b: S.b.join(''), cur: S.order[S.turn], last: S.last, n: S.n, left: S.until - ctx.now(), act: S.act }; },
  status(s, me, nm) { return s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`); },
  // 캠 칸 구석: 돌/기물 색, 판은 app.js 가 그린다
  badge(s, u) { const i = s.order.indexOf(u); return i < 0 ? '' : i ? L('백', 'White') : L('흑', 'Black'); },
  view() { return ''; },
};
