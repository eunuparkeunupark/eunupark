// EP Chill 한 줄 탈출: 장소 다섯 × 세 단계를 사람 + 로봇 한 팀으로 끝까지 갈 수 있는지 실제 움직임(step)으로 길을 찾아 본다.
// 많이 돌려 보려면: ROPE_IDS=a,b,c node --test tests/unit/chill-rope.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const el = { dataset: {}, style: {}, setAttribute() {}, lang: '' };
def('navigator', { language: 'ko' }); def('document', { cookie: '', documentElement: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, hidden: false });
def('addEventListener', () => {}); def('location', { hostname: 'localhost', search: '' });
const R = await import('../../apps/chill/js/games/rope.js');
const { level, step, body, spawn, follower, followStep, DT, THEMES } = R;

// 시간 한 칸(8걸음)마다 할 수 있는 일을 모두 해 보고, 비슷한 자리는 하나만 남기며 앞으로 간다(빔 탐색). 죽은 갈래는 버린다.
export function solve(L, { N = 160, K = 8, max = 110 } = {}) {
  const p0 = body(0), f0 = follower(); f0.rc = 0; f0.x = -0.7; let S = [{ p: p0, f: f0 }], best = 0;
  for (let n = 0; n * K * DT < max; n++) {
    const M = new Map();
    for (const s of S) for (let a = 0; a < 6; a++) {
      const p = { ...s.p, ev: [] }, f = { ...s.f, tr: s.f.tr.slice() }; let dead = false;
      for (let i = 0; i < K; i++) { const t = (n * K + i) * DT, h = { x: f.x, y: f.y, g: f.g }; step(p, L, { x: [1, 1, 0, 0, -1, -1][a], jump: a % 2 === 1 && i === 0 }, [h], [h], t); followStep(f, p, L, 1); if (p.ev.includes('die')) { dead = true; break; } p.ev.length = 0; if (p.inn) return { t, x: p.x }; }
      if (dead) continue;
      const k = `${Math.round(p.x * 1.6)},${Math.round(p.y * 1.6)},${Math.round(p.vy / 5)},${p.g | 0},${Math.round((f.x - p.x) * 1.5)}`, v = p.x + p.y * 0.25 + (p.g ? 0.1 : 0); const o = M.get(k); if (!o || v > o.v) M.set(k, { p, f, v });
    }
    S = [...M.values()].sort((a, b) => b.v - a.v).slice(0, N); if (!S.length) return { stuck: best, t: n * K * DT }; best = Math.max(best, S[0].p.x);
  }
  return { stuck: best, t: max };
}

const ids = (process.env.ROPE_IDS || 'a').split(',');
for (const T of THEMES.filter((o) => !process.env.ROPE_TH || o.k === process.env.ROPE_TH)) for (const st of [0, 1, 2]) test(`${T.n} ${st + 1}단계를 둘이서 끝까지 갈 수 있다`, () => {
  for (const id of ids) {
    const L = level(`${id}-${st}`, T.k, st), r = solve(L), near = L.F.filter((f) => f.x < (r.stuck || 0)).length;
    if (process.env.ROPE_IDS) console.log(T.k, st + 1, id, 'len', L.len.toFixed(0), r.stuck ? `막힘 x=${r.stuck.toFixed(1)} 깃발 ${near}` : `${r.t.toFixed(0)}초`);
    assert.ok(!r.stuck, `${T.k} ${st + 1} ${id}: x ${r.stuck} / ${L.len}`);
  }
});

test('단계가 오를수록 길고, 한 장소 안에서 1 → 2 → 3단계로 이어진다', () => {
  let t = 1e6; const ctx = { now: () => t }, g = R.default, S = {}; g.init(S, ['a', 'b', 'c', 'd'], ctx); g.input(S, 'a', { a: 'th', v: 9 }, ctx); assert.equal(S.ph, 'pick');
  g.input(S, 'b', { a: 'th', v: 1 }, ctx); g.input(S, 'a', { a: 'th', v: 2 }, ctx); const seen = [], len = []; assert.equal(S.th, 1);
  for (let st = 0; st < 3; st++) {
    seen.push(`${S.ph}${S.st}`); len.push(S.len); const old = S.id; t += 5100; g.tick(S, ctx); assert.equal(S.ph, 'go'); t += 40000;
    for (const u of S.teams[0]) g.input(S, u, { a: 'in', r: S.id, v: 39000 }, ctx); g.tick(S, ctx); assert.equal(S.ph, 'go'); // 다른 팀을 기다림
    if (st !== 1) { t += 3000; for (const u of S.teams[1]) g.input(S, u, { a: 'in', r: S.id, v: 42000 }, ctx); g.tick(S, ctx); t += 2000; } else t += 46000;
    g.tick(S, ctx); if (st < 2) { assert.equal(S.ph, 'clear'); t += 4300; g.tick(S, ctx); assert.notEqual(S.id, old); }
  }
  assert.deepEqual(seen, ['count0', 'count1', 'count2']); assert.ok(len[2] > len[0]); assert.deepEqual(S.done, [3, 2]); assert.deepEqual(S.over.win, S.teams[0]);
  const Q = {}; g.init(Q, ['a', 'b'], ctx); t += 31000; g.tick(Q, ctx); assert.equal(Q.ph, 'count'); t += 5100; g.tick(Q, ctx); t += R.MAX + 100; g.tick(Q, ctx); assert.ok(Q.over.text && !Q.over.win); // 아무도 못 나가면 그 단계에서 끝
});
