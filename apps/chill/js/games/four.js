// 사목(2명): 세로로 선 7×6 판. 줄을 고르면 동전이 그 줄 맨 아래 빈 칸으로 떨어진다. 가로·세로·대각으로 4개를 먼저 이으면 승, 판이 차면 무승부.
// 먼저 두는 사람은 판마다 무작위(선공이 유리한 게임이라). 한 수 30초, 넘기면 패. 입력은 {a:'drop', v: 줄 0..6} 하나.
import { L, B } from '../i18n.js';
export const W = 7, H = 6;
const TURN = 30000;
// b[y*W+x], y 0 = 맨 위. 1 = 빨강(order[0]), 2 = 노랑(order[1])
export const landing = (b, x) => { for (let y = H - 1; y >= 0; y--) if (!b[y * W + x]) return y * W + x; return -1; };
// i 에 놓인 동전이 만든 4개 이상 줄(칸 번호들). 두 방향이 한꺼번에 이어지면 모두
export function lineAt(b, i) {
  const c = b[i], x0 = i % W, y0 = Math.floor(i / W), out = new Set();
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const l = [i];
    for (const s of [1, -1]) { let x = x0 + dx * s, y = y0 + dy * s; while (x >= 0 && x < W && y >= 0 && y < H && b[y * W + x] === c) { l.push(y * W + x); x += dx * s; y += dy * s; } }
    if (l.length >= 4) l.forEach((k) => out.add(k));
  }
  return [...out].sort((p, q) => p - q);
}

// 로봇: 네 수 앞까지 알파베타 + 조금 흔들리는 점수(늘 똑같이 두지 않고, 사람이 이길 틈도 있게)
const FOURS = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
  const ex = x + dx * 3, ey = y + dy * 3; if (ex < W && ey >= 0 && ey < H) FOURS.push([0, 1, 2, 3].map((k) => (y + dy * k) * W + x + dx * k));
}
const MID = [3, 2, 4, 1, 5, 0, 6];
function score(b, me) {
  let s = 0;
  for (const f of FOURS) { let a = 0, o = 0; for (const i of f) if (b[i] === me) a++; else if (b[i]) o++; if (!o) s += [0, 1, 4, 12][a]; else if (!a) s -= [0, 1, 4, 12][o]; }
  return s;
}
function search(b, me, d, al, be) {
  let any = false;
  if (!d) return score(b, me);
  for (const x of MID) {
    const i = landing(b, x); if (i < 0) continue; any = true;
    b[i] = me; const v = lineAt(b, i).length ? 1000 + d : -search(b, 3 - me, d - 1, -be, -al); b[i] = 0;
    if (v > al) al = v; if (al >= be) return al;
  }
  return any ? al : 0;
}
export function bestDrop(board, me, rnd = Math.random) {
  const b = board.slice(); let best = -1, bs = -Infinity;
  for (const x of MID) {
    const i = landing(b, x); if (i < 0) continue;
    b[i] = me; const v = (lineAt(b, i).length ? 5000 : -search(b, 3 - me, 3, -9999, 9999)) + rnd() * 5; b[i] = 0;
    if (v > bs) { bs = v; best = x; }
  }
  return best;
}

const NAME = [L('빨강', 'Red'), L('노랑', 'Yellow')];
export default {
  key: 'four', title: L('사목', 'Four in a Row'), sub: L('사목 · 2명', 'Four in a row · 2 players'), min: 2, max: 2,
  rules: L('줄을 누르면 동전이 위에서 떨어져요. 가로·세로·대각선으로 네 개를 먼저 이으면 이겨요.', 'Tap a column to drop a coin. First to connect four in any direction wins.'),
  init(S, players, ctx) {
    Object.assign(S, { order: players, b: new Array(W * H).fill(0), turn: ctx.rnd() < 0.5 ? 0 : 1, last: -1, n: 0, line: [], until: ctx.now() + TURN, act: null });
  },
  input(S, uid, m, ctx) {
    if (S.over || m.a !== 'drop' || S.order[S.turn] !== uid) return;
    const x = m.v; if (!Number.isInteger(x) || x < 0 || x >= W) return;
    const i = landing(S.b, x); if (i < 0) return;
    S.b[i] = S.turn + 1; S.last = i; S.n++; S.act = { u: uid, a: 'drop', k: S.n };
    S.line = lineAt(S.b, i);
    if (S.line.length) { S.over = { win: [uid] }; return; }
    if (S.n >= W * H) { S.over = { text: B('무승부', 'Draw') }; return; }
    S.turn = 1 - S.turn; S.until = ctx.now() + TURN;
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    S.over = { text: B('시간 초과', 'Time out'), win: [S.order[1 - S.turn]] }; return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.order[S.turn] !== uid) return null;
    if (mem.n !== S.n) { mem.n = S.n; mem.at = ctx.now() + 1100 + ctx.rnd() * 1100; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = Infinity;
    const x = bestDrop(S.b, S.turn + 1, ctx.rnd); return x >= 0 ? { a: 'drop', v: x } : null;
  },
  leave(S, uid) { const i = S.order.indexOf(uid); if (i < 0 || S.over) return; S.over = { text: B('한 명이 나갔어요', 'A player left'), win: [S.order[1 - i]] }; },
  pub(S, ctx) { return { order: S.order, b: S.b.join(''), cur: S.order[S.turn], last: S.last, n: S.n, line: S.line, left: S.until - ctx.now(), act: S.act }; },
  status(s, me, nm) { return `${s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)} · <i class="fo-s" data-until="${s.until}"></i>${L('초', 's')}`; },
  badge(s, u) { return NAME[s.order.indexOf(u)] || ''; },
  // 뒤 = 동전, 앞 = 구멍 뚫린 파란 판(동전이 판 뒤로 떨어져 보임), 맨 앞 = 줄마다 세로로 긴 버튼. 맨 윗줄은 내 동전을 들고 있는 자리
  view(s, priv, me, nm, ui, over) {
    const my = !over && s.cur === me, c = s.order.indexOf(s.cur) + 1, on = new Set(s.line || []);
    let d = '', h = '';
    for (let i = 0; i < W * H; i++) if (s.b[i] !== '0') d += `<b class="fo-d s${s.b[i]}${i === s.last ? ' last' : ''}${on.has(i) ? ' on' : on.size ? ' dim' : ''}" data-i="${i}" style="--x:${i % W};--y:${Math.floor(i / W)}"></b>`;
    if (my) for (let x = 0; x < W; x++) if (s.b[x] === '0') h += `<button data-a="drop" data-v="${x}" style="--x:${x}" aria-label="${L(`${x + 1}번째 줄`, `Column ${x + 1}`)}"><b class="fo-h s${c}"></b></button>`;
    return `<div class="g-panel g-p-four${my ? ' my' : ''}"><div class="four"><div class="fo-w">${d}<i class="fo-b"></i></div>${h}</div></div>`;
  },
};
