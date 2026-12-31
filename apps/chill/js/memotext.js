// 메모장의 글 계산(화면 없음). 여러 사람이 같은 글을 동시에 고쳐도 겹치거나 빠지지 않게, 글자마다 (사람, 번호)를 붙인다(RGA).
//  · 사람마다 자기 것만 쓴다: a = 넣은 글 [번호, 앞 글자의 사람, 앞 글자의 번호, 글](글자마다 번호가 하나씩 커짐), x = 지운 글자 [사람, 번호, 몇 자]
//  · 보이는 글 = 모두의 a 를 "앞 글자 뒤에, 번호가 큰 것 먼저" 놓은 것 - 모두의 x. 받은 순서와 상관없이 누구에게나 같다
export const short = (uid) => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < uid.length; i++) { const c = uid.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return ((a >>> 0) * 2048 + ((b >>> 0) % 2048)).toString(36).slice(-6).padStart(6, '0'); };
const more = (as, ac, bs, bc) => as - bs || (ac > bc ? 1 : ac < bc ? -1 : 0);

// parts = [{ c, a, x }] → { x 보이는 글, c·s 글자마다 사람·번호, top 가장 큰 번호 }
export function build(parts) {
  const runs = [], by = new Map(), kids = new Map(); let top = 0;
  for (const p of parts) for (const [s, pc, ps, t] of p.a) { const r = { c: p.c, s, pc, ps, t, n: t.length, dead: null, used: false }; runs.push(r); if (!by.has(p.c)) by.set(p.c, []); by.get(p.c).push(r); top = Math.max(top, s + r.n - 1); if (!kids.has(pc)) kids.set(pc, new Map()); const m = kids.get(pc); if (!m.has(ps)) m.set(ps, []); m.get(ps).push(r); }
  for (const l of by.values()) l.sort((a, b) => a.s - b.s);
  for (const p of parts) for (const [c, s, n] of p.x) {
    const l = by.get(c); if (!l) continue; let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m].s + l[m].n <= s) lo = m + 1; else hi = m; }
    for (; lo < l.length && l[lo].s < s + n; lo++) { const r = l[lo]; r.dead ||= new Uint8Array(r.n); r.dead.fill(1, Math.max(0, s - r.s), Math.max(0, s + n - r.s)); }
  }
  const out = [], C = [], S = [], stack = [];
  const next = (list, cont) => { // 큰 것부터 나오게 쌓는다
    const l = list.map((r) => ({ r, i: 0 })); if (cont) l.push(cont); l.sort((a, b) => more(a.r.s + a.i, a.r.c, b.r.s + b.i, b.r.c)); for (const e of l) stack.push(e);
  };
  const walk = () => {
    while (stack.length) {
      const { r, i: from } = stack.pop(); if (!from) { if (r.used) continue; r.used = true; } const m = kids.get(r.c); let i = from;
      for (; i < r.n; i++) { if (!r.dead || !r.dead[i]) { out.push(r.t[i]); C.push(r.c); S.push(r.s + i); } const k = m && m.get(r.s + i); if (k) { next(k, i + 1 < r.n ? { r, i: i + 1 } : null); break; } }
    }
  };
  next(kids.get('')?.get(0) || []); walk();
  for (const r of runs.sort((a, b) => more(a.s, a.c, b.s, b.c))) if (!r.used) { stack.push({ r, i: 0 }); walk(); } // 앞 글자가 아직 안 온 것은 맨 뒤에
  return { x: out.join(''), c: C, s: S, top, kids };
}
// a → b 에서 바뀐 한 덩어리 { i 자리, d 지운 글자 수, s 넣은 글 }
export function hunk(a, b) {
  const n = Math.min(a.length, b.length); let i = 0; while (i < n && a[i] === b[i]) i++;
  let j = 0; while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return { i, d: a.length - i - j, s: b.slice(i, b.length - j) };
}
// 화면의 글 v(build 의 결과)가 to 로 바뀐 것 → 내가 보낼 것 { a 새 글들, e 마지막 글에 이어 쓴 것, x 지운 것 }. v 도 to 에 맞게 바꾼다
export function edit(v, to, me, mine) {
  const h = hunk(v.x, to), op = { a: [], e: '', x: [] }; if (!h.d && !h.s) return null;
  for (let k = h.i; k < h.i + h.d; k++) { const l = op.x[op.x.length - 1]; if (l && l[0] === v.c[k] && l[1] + l[2] === v.s[k]) l[2]++; else op.x.push([v.c[k], v.s[k], 1]); }
  let s0 = 0;
  if (h.s) {
    const pc = h.i ? v.c[h.i - 1] : '', ps = h.i ? v.s[h.i - 1] : 0, last = mine.a[mine.a.length - 1], end = last ? last[0] + last[3].length - 1 : 0;
    if (last && pc === me && ps === end && !v.kids.get(me)?.get(end)) { op.e = h.s; s0 = end + 1; } else { s0 = v.top + 1; op.a.push([s0, pc, ps, h.s]); if (!v.kids.has(pc)) v.kids.set(pc, new Map()); const m = v.kids.get(pc); m.set(ps, [...(m.get(ps) || []), {}]); }
    v.top = Math.max(v.top, s0 + h.s.length - 1);
  }
  const n = h.s.length;
  v.x = to; v.c = v.c.slice(0, h.i).concat(new Array(n).fill(me), v.c.slice(h.i + h.d)); v.s = v.s.slice(0, h.i).concat(Array.from({ length: n }, (_, k) => s0 + k), v.s.slice(h.i + h.d)); return op;
}
// 보낸 쪽·받은 쪽이 똑같이 넣는다
export function apply(val, op) {
  const a = val.a.slice(), x = val.x.slice(); if (op.e && a.length) { const l = a[a.length - 1]; a[a.length - 1] = [l[0], l[1], l[2], l[3] + op.e]; } a.push(...op.a);
  for (const r of op.x) { const l = x[x.length - 1]; if (l && l[0] === r[0] && l[1] + l[2] === r[1]) x[x.length - 1] = [l[0], l[1], l[2] + r[2]]; else if (l && l[0] === r[0] && r[1] + r[2] === l[1]) x[x.length - 1] = [l[0], r[1], l[2] + r[2]]; else x.push(r); }
  return { a, x };
}
// 글이 바뀌어도 커서는 그 앞 글자 바로 뒤에
export function caret(was, now, p) {
  for (let k = p - 1, n = 0; k >= 0 && n < 60; k--, n++) for (let i = 0; i < now.s.length; i++) if (now.s[i] === was.s[k] && now.c[i] === was.c[k]) return i + 1;
  return p > 60 ? Math.min(p, now.x.length) : 0;
}
export const titleOf = (x) => (x.split('\n').find((l) => l.trim()) || '').trim().replace(/^(?:[-*•]|#+|\d+\.)\s+/, '').slice(0, 40);
// 줄을 바꾸면 목록이 이어진다: '- ' '• ' '1. ' (빈 항목에서 한 번 더 누르면 끝)
export function nextLine(x, a, b = a) {
  const st = x.lastIndexOf('\n', a - 1) + 1, m = /^(\s*)(?:([-*•])|(\d{1,3})\.)( +)/.exec(x.slice(st, a)); if (!m) return null;
  if (!x.slice(st + m[0].length, a).trim()) return { x: x.slice(0, st) + x.slice(b), p: st };
  const s = `\n${m[1]}${m[2] || `${+m[3] + 1}.`}${m[4]}`; return { x: x.slice(0, a) + s + x.slice(b), p: a + s.length };
}
