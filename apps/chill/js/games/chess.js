// 체스(2명): 앉은 순서(uid 정렬) 앞 두 명이 두고 첫 번째가 백. 캐슬링·앙파상·승진(자동 퀸), 체크메이트·스테일메이트,
// 기물 부족·50수 규칙 무승부. 한 수 60초, 넘기면 패. 판은 책상 위 3D(table3d.js), 내 기물을 클릭해 고르고 칸을 클릭하면
// {a:'move', f, t} 가 온다(칸 번호 i = 줄*8 + 칸, 줄 0 = 8번째 랭크(흑 쪽)).
// 판 문자열 b: 64자, 백 대문자 PNBRQK · 흑 소문자 · 빈칸 '.'.
import { L, B } from '../i18n.js';
const TURN = 60000;
export const START = 'rnbqkbnr' + 'pppppppp' + '.'.repeat(32) + 'PPPPPPPP' + 'RNBQKBNR';
const white = (p) => p >= 'A' && p <= 'Z';
const side = (p) => (p === '.' ? 0 : white(p) ? 1 : 2); // 1 백 · 2 흑
const ON = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const DIRS = { n: [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], b: [[-1, -1], [-1, 1], [1, -1], [1, 1]], r: [[-1, 0], [1, 0], [0, -1], [0, 1]] };
DIRS.q = DIRS.k = [...DIRS.b, ...DIRS.r];

// 칸 sq 를 색 by(1·2)가 공격하는가
export function attacked(b, sq, by) {
  const r0 = sq >> 3, c0 = sq & 7;
  const own = (p) => p !== '.' && side(p) === by;
  const pr = by === 1 ? r0 + 1 : r0 - 1; // 그 색 폰이 있을 줄
  for (const dc of [-1, 1]) if (ON(pr, c0 + dc)) { const p = b[pr * 8 + c0 + dc]; if (own(p) && p.toLowerCase() === 'p') return true; }
  for (const [dr, dc] of DIRS.n) { const r = r0 + dr, c = c0 + dc; if (ON(r, c)) { const p = b[r * 8 + c]; if (own(p) && p.toLowerCase() === 'n') return true; } }
  for (const [dr, dc] of DIRS.k) { const r = r0 + dr, c = c0 + dc; if (ON(r, c)) { const p = b[r * 8 + c]; if (own(p) && p.toLowerCase() === 'k') return true; } }
  for (const [ds, kinds] of [[DIRS.b, 'bq'], [DIRS.r, 'rq']]) for (const [dr, dc] of ds) {
    let r = r0 + dr, c = c0 + dc;
    while (ON(r, c)) { const p = b[r * 8 + c]; if (p !== '.') { if (own(p) && kinds.includes(p.toLowerCase())) return true; break; } r += dr; c += dc; }
  }
  return false;
}
const kingSq = (b, s) => b.indexOf(s === 1 ? 'K' : 'k');
export const inCheck = (P) => attacked(P.b, kingSq(P.b, P.turn), 3 - P.turn);

// 자기 킹을 생각하지 않은 수: [from, to]
function pseudo(P) {
  const { b, turn: s } = P, out = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (side(p) !== s) continue;
    const r0 = i >> 3, c0 = i & 7, k = p.toLowerCase();
    if (k === 'p') {
      const dr = s === 1 ? -1 : 1, home = s === 1 ? 6 : 1, r = r0 + dr;
      if (ON(r, c0) && b[r * 8 + c0] === '.') { out.push([i, r * 8 + c0]); if (r0 === home && b[(r + dr) * 8 + c0] === '.') out.push([i, (r + dr) * 8 + c0]); }
      for (const dc of [-1, 1]) if (ON(r, c0 + dc)) { const t = r * 8 + c0 + dc; if (side(b[t]) === 3 - s || t === P.ep) out.push([i, t]); }
    } else if (k === 'n' || k === 'k') {
      for (const [dr, dc] of DIRS[k]) { const r = r0 + dr, c = c0 + dc; if (ON(r, c) && side(b[r * 8 + c]) !== s) out.push([i, r * 8 + c]); }
      if (k === 'k') { // 캐슬링: 권리·사이 빈칸·지나는 칸이 공격받지 않음
        const row = s === 1 ? 56 : 0, cr = P.cr || '';
        if (i === row + 4 && !attacked(b, i, 3 - s)) {
          if (cr.includes(s === 1 ? 'K' : 'k') && b[row + 5] === '.' && b[row + 6] === '.' && !attacked(b, row + 5, 3 - s)) out.push([i, row + 6]);
          if (cr.includes(s === 1 ? 'Q' : 'q') && b[row + 3] === '.' && b[row + 2] === '.' && b[row + 1] === '.' && !attacked(b, row + 3, 3 - s)) out.push([i, row + 2]);
        }
      }
    } else for (const [dr, dc] of DIRS[k]) {
      let r = r0 + dr, c = c0 + dc;
      while (ON(r, c)) { const t = r * 8 + c, q = side(b[t]); if (q === s) break; out.push([i, t]); if (q) break; r += dr; c += dc; }
    }
  }
  return out;
}

// 수를 둔 새 국면(P 는 그대로). 승진은 퀸
export function apply(P, f, t) {
  const a = P.b.split(''), p = a[f], k = p.toLowerCase(), s = P.turn;
  let cap = a[t] !== '.' ? a[t] : null;
  if (k === 'p' && t === P.ep) { const v = t + (s === 1 ? 8 : -8); cap = a[v]; a[v] = '.'; }
  a[t] = p; a[f] = '.';
  if (k === 'p' && (t >> 3 === 0 || t >> 3 === 7)) a[t] = s === 1 ? 'Q' : 'q';
  if (k === 'k' && Math.abs(t - f) === 2) { const row = f & ~7; if (t > f) { a[row + 5] = a[row + 7]; a[row + 7] = '.'; } else { a[row + 3] = a[row]; a[row] = '.'; } }
  let cr = P.cr || '';
  const drop = (ch) => { cr = cr.replace(ch, ''); };
  if (k === 'k') { if (s === 1) { drop('K'); drop('Q'); } else { drop('k'); drop('q'); } }
  for (const sq of [f, t]) { if (sq === 63) drop('K'); if (sq === 56) drop('Q'); if (sq === 7) drop('k'); if (sq === 0) drop('q'); }
  const ep = k === 'p' && Math.abs(t - f) === 16 ? (f + t) / 2 : -1;
  return { b: a.join(''), turn: 3 - s, cr, ep, half: k === 'p' || cap ? 0 : (P.half || 0) + 1, cap };
}

export function legal(P) {
  return pseudo(P).filter(([f, t]) => { const n = apply(P, f, t); return !attacked(n.b, kingSq(n.b, P.turn), 3 - P.turn); });
}

function insufficient(b) {
  const rest = b.replace(/[.kK]/g, '');
  return rest === '' || (rest.length === 1 && 'nNbB'.includes(rest));
}
// 국면 끝: null | {mate:true} | {draw:'Stalemate'|...}
export function result(P) {
  if (!legal(P).length) return inCheck(P) ? { mate: true } : { draw: B('스테일메이트', 'Stalemate') };
  if (insufficient(P.b)) return { draw: B('무승부', 'Draw') };
  if ((P.half || 0) >= 100) return { draw: B('50수 무승부', '50-move draw') };
  return null;
}

// 로봇: 2수 알파베타(+잡는 수 먼저), 기물 값 + 가운데·전진 점수
const VAL = { p: 100, n: 310, b: 320, r: 500, q: 900, k: 0 };
function evalW(b) { // 백 기준 점수
  let sc = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (p === '.') continue;
    const k = p.toLowerCase(), w = white(p), r = i >> 3, c = i & 7;
    let v = VAL[k];
    const cen = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)); // 0..3
    if (k === 'n' || k === 'b') v += cen * 8;
    if (k === 'p') v += (w ? 6 - r : r - 1) * 6 + (c > 1 && c < 6 ? cen * 4 : 0);
    if (k === 'q') v += cen * 2;
    sc += w ? v : -v;
  }
  return sc;
}
function search(P, depth, alpha, beta) {
  const ms = legal(P);
  if (!ms.length) return inCheck(P) ? -100000 - depth : 0;
  if (depth === 0) { const e = evalW(P.b); return P.turn === 1 ? e : -e; }
  ms.sort((x, y) => (P.b[y[1]] !== '.') - (P.b[x[1]] !== '.'));
  for (const [f, t] of ms) {
    const v = -search(apply(P, f, t), depth - 1, -beta, -alpha);
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return alpha;
}
export function bestMove(P, rnd = Math.random, depth = 2) {
  const ms = legal(P); let best = null, bs = -Infinity;
  for (const [f, t] of ms) {
    const v = -search(apply(P, f, t), depth - 1, -Infinity, Infinity) + rnd() * 12;
    if (v > bs) { bs = v; best = [f, t]; }
  }
  return best;
}

const pos = (S) => ({ b: S.b, turn: S.turn + 1, cr: S.cr, ep: S.ep, half: S.half });

export default {
  key: 'chess', title: L('체스', 'Chess'), sub: L('체스 · 2명', 'Chess · 2 players'), min: 2, max: 2, three: true,
  rules: L('백이 먼저 둬요. 내 기물을 클릭해 고르고, 점이 찍힌 칸을 클릭해 옮겨요. 상대 킹을 체크메이트하면 이겨요.', 'White goes first. Tap a piece, then a square with a dot. Checkmate the king to win.'),
  pickPlayers: (who) => who.slice(0, 2),
  init(S, players, ctx) {
    Object.assign(S, { order: players, b: START, turn: 0, cr: 'KQkq', ep: -1, half: 0, last: null, n: 0, check: false, caps: '', until: ctx.now() + TURN, act: null });
  },
  input(S, uid, m, ctx) {
    if (S.over || m.a !== 'move' || S.order[S.turn] !== uid) return;
    const f = +m.f, t = +m.t, P = pos(S);
    if (!legal(P).some(([a, b]) => a === f && b === t)) return;
    const n = apply(P, f, t);
    S.b = n.b; S.cr = n.cr; S.ep = n.ep; S.half = n.half; S.turn = 1 - S.turn; S.n++;
    if (n.cap) S.caps += n.cap;
    S.last = [f, t]; S.act = { u: uid, a: 'move', f, t, k: S.n, cap: n.cap || null };
    const Q = pos(S); S.check = inCheck(Q);
    const r = result(Q);
    if (r && r.mate) { S.over = { text: B('체크메이트', 'Checkmate'), win: [uid] }; return; }
    if (r) { S.over = { text: r.draw }; return; }
    S.until = ctx.now() + TURN;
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
    const mv = bestMove(pos(S), ctx.rnd); return mv ? { a: 'move', f: mv[0], t: mv[1] } : null;
  },
  leave(S, uid) { const i = S.order.indexOf(uid); if (i < 0 || S.over) return; S.over = { text: B('한 명이 나갔어요', 'A player left'), win: [S.order[1 - i]] }; },
  pub(S, ctx) { return { order: S.order, b: S.b, cur: S.order[S.turn], turn: S.turn, cr: S.cr, ep: S.ep, half: S.half, last: S.last, check: S.check, caps: S.caps, n: S.n, left: S.until - ctx.now(), act: S.act }; },
  status(s, me, nm) { const ck = s.check ? L('체크 · ', 'Check · ') : ''; return ck + (s.cur === me ? L('내 차례', 'Your turn') : L(`${nm(s.cur)} 차례`, `${nm(s.cur)}'s turn`)); },
  // 캠 칸 구석: 돌/기물 색, 판은 app.js 가 그린다
  badge(s, u) { const i = s.order.indexOf(u); return i < 0 ? '' : i ? L('흑', 'Black') : L('백', 'White'); },
  view() { return ''; },
  pos: (s) => ({ b: s.b, turn: s.turn + 1, cr: s.cr, ep: s.ep, half: s.half }),
};
