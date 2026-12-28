// 피트니스 캠 반복 세기(apps/fitness/reps.js). 막대 사람을 3D 로 움직여 본다. 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const REPS = require('../../apps/fitness/reps.js')
const ids = JSON.parse(readFileSync(new URL('../../apps/fitness/exercises.json', import.meta.url))).map((x) => x[0])

// 옆모습 막대 사람: 각도 0 = 아래, 90 = 앞, 180 = 위. L = 몸통 기울기(0 선 자세, 90 엎드림). 팔다리는 숫자 또는 [왼쪽, 오른쪽]
function body({ L = 0, ua = 0, fa = ua, th = 0, sh = th, y = 0, x = 0, hand = fa } = {}) {
  const D = (a, l) => [Math.sin(a * Math.PI / 180) * l, Math.cos(a * Math.PI / 180) * l], at = (v, k) => (Array.isArray(v) ? v[k] : v)
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }))
  const put = (i, p, z) => { w[i] = { x: p[0], y: p[1], z, visibility: 1 } }, add = (p, d) => [p[0] + d[0], p[1] + d[1]]
  const S = D(180 - L, 0.5)
  for (const k of [0, 1]) {
    const z = k ? 0.15 : -0.15, e = add(S, D(at(ua, k), 0.28)), h = add(e, D(at(fa, k), 0.25)), n = add([0, 0], D(at(th, k), 0.42)), a = add(n, D(at(sh, k), 0.42))
    put(7 + k, add(S, D(180 - L, 0.2)), z / 2); put(11 + k, S, z); put(13 + k, e, z); put(15 + k, h, z); put(19 + k, add(h, D(at(hand, k), 0.08)), z)
    put(23 + k, [0, 0], z * 0.7); put(25 + k, n, z * 0.7); put(27 + k, a, z * 0.7)
  }
  return [w, w.map((q) => ({ x: 0.5 + (q.x + x) / 4, y: 0.5 + (q.y - y) / 4, visibility: 1 }))]
}
const mix = (a, b, u) => { const o = {}; for (const k in { ...a, ...b }) { const p = a[k] ?? 0, q = b[k] ?? p; o[k] = Array.isArray(p) || Array.isArray(q) ? [0, 1].map((i) => { const m = Array.isArray(p) ? p[i] : p, n = Array.isArray(q) ? q[i] : q; return m + (n - m) * u }) : p + (q - p) * u } return o }
// n 회 반복(한 번에 2초). amp = 얼마나 끝까지 가는지
function play(C, a, b, { n = 5, amp = 1, fps = 20, t0 = 0, noise = 0 } = {}) {
  let o, reps = 0; const cues = new Set(); let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * noise
  for (let i = 0; i <= (1 + n * 2 + 0.5) * fps; i++) {
    const t = i / fps, u = t < 1 || t > 1 + n * 2 ? 0 : (1 - Math.cos((t - 1) * Math.PI)) / 2 * amp
    const [w, m] = body(mix(a, b, u)); for (const q of w) { q.x += rnd(); q.y += rnd(); q.z += rnd() }
    o = C.push(w, m, t0 + t, 640, 640); if (o.ev === 'rep' || o.ev === 'done') reps++; if (o.cue) cues.add(o.cue)
  }
  return { ...o, reps, cues: [...cues] }
}
const STAND = { ua: 20, fa: 150 }, SQUAT = { L: 35, ua: 30, fa: 150, th: 95, sh: -25 }
const PUSH_UP = { L: 78, ua: 0, fa: 0, th: -78, sh: -78 }, PUSH_DOWN = { L: 86, ua: -75, fa: 5, th: -86, sh: -86 }

test('모든 운동에 세는 규칙이 있다(새 운동은 reps.js 에도 넣어야 함)', () => {
  assert.deepEqual(ids.filter((i) => !REPS.rules[i] && !REPS.holds[i]), [])
  for (const [id, r] of Object.entries(REPS.rules)) { assert.ok(ids.includes(id), id); assert.match(r.more, /세요!$/, id); if (!r.zig) assert.match(r.full, /요!$/, id) }
})
test('스쿼트: 끝까지 앉으면 세고, 덜 앉으면 "좀 더 앉으세요!" 만 뜨고 안 센다', () => {
  assert.equal(play(REPS.counter('goblet_squat', '12'), STAND, SQUAT).n, 5)
  const half = play(REPS.counter('goblet_squat', '12'), STAND, SQUAT, { amp: 0.55 })
  assert.equal(half.n, 0); assert.ok(half.cues.includes('좀 더 앉으세요!'), half.cues.join())
})
test('푸시업: 깊이가 모자라면 안 세고, 떨림이 있어도·초당 8장이어도 같은 수', () => {
  assert.equal(play(REPS.counter('push_up', '20'), PUSH_UP, PUSH_DOWN).n, 5)
  assert.equal(play(REPS.counter('push_up', '20'), PUSH_UP, PUSH_DOWN, { noise: 0.02 }).n, 5)
  assert.equal(play(REPS.counter('push_up', '20'), PUSH_UP, PUSH_DOWN, { fps: 8 }).n, 5)
  const half = play(REPS.counter('push_up', '20'), PUSH_UP, PUSH_DOWN, { amp: 0.5 })
  assert.equal(half.n, 0); assert.ok(half.cues.includes('좀 더 내려가세요!'), half.cues.join())
})
test('푸시업: 엉덩이가 꺾이면 세지 않고 "몸을 일직선으로 펴세요!"', () => {
  const pike = { th: -20, sh: -20 }, r = play(REPS.counter('push_up', '20'), { ...PUSH_UP, ...pike }, { ...PUSH_DOWN, ...pike })
  assert.equal(r.n, 0); assert.ok(r.cues.includes('몸을 일직선으로 펴세요!'), r.cues.join())
})
test('덜 돌아오고 다시 하면(팔을 다 안 폄) 세지 않고 돌아오라고 한다', () => {
  const C = REPS.counter('push_up', '20'); play(C, PUSH_UP, PUSH_DOWN, { n: 1 })
  const r = play(C, mix(PUSH_UP, PUSH_DOWN, 0.55), PUSH_DOWN, { n: 3, t0: 4 })
  assert.equal(r.n, 1); assert.ok(r.cues.includes('팔을 끝까지 펴세요!'), r.cues.join())
})
test('가만히 있으면 떨려도 안 세고, 몸이 안 보이면 뒤로 가라고 한다', () => {
  assert.equal(play(REPS.counter('goblet_squat', '12'), STAND, STAND, { noise: 0.03 }).n, 0)
  const C = REPS.counter('goblet_squat', '12'); let o; for (let i = 0; i < 30; i++) o = C.push(null, null, i / 20, 640, 640)
  assert.equal(o.n, 0); assert.match(o.cue, /뒤로 가세요!$/)
})
test('목표 수를 채우면 done 한 번, 그 뒤로는 안 센다', () => {
  const C = REPS.counter('goblet_squat', '3'), r = play(C, STAND, SQUAT, { n: 5 })
  assert.equal(r.reps, 3); assert.equal(r.n, 3); assert.ok(r.done && C.over)
})
test('한쪽씩: 오른팔 3회 → 왼팔 3회, 번갈아 해도 양쪽 3회씩이면 끝', () => {
  const down = { ua: 2, fa: 4 }, R1 = { ua: 5, fa: [4, 150] }, L1 = { ua: 5, fa: [150, 4] }
  const C = REPS.counter('db_curl', '3/arm'); let r = play(C, down, R1, { n: 3 })
  assert.deepEqual([r.n, r.part, r.done], [0, 2, false]); assert.ok(r.cues.includes('반대쪽도 하세요!'))
  r = play(C, down, L1, { n: 3, t0: 8 }); assert.ok(r.done)
  const A = REPS.counter('db_curl', '3/arm'); for (let i = 0; i < 6; i++) { assert.ok(!A.over); play(A, down, i % 2 ? L1 : R1, { n: 1, t0: i * 4 }) } assert.ok(A.over)
})
test('손목 컬: 손이 일직선을 지나가도 한 번으로 센다', () => {
  assert.equal(play(REPS.counter('wrist_curl', '20'), { L: 30, ua: 30, fa: 80, th: 90, sh: 0, hand: 45 }, { L: 30, ua: 30, fa: 80, th: 90, sh: 0, hand: 130 }).n, 5)
})
test('카프레이즈·스케이터 점프: 몸이 뜨거나 옆으로 간 만큼', () => {
  assert.equal(play(REPS.counter('calf_raise', '20'), STAND, { ...STAND, y: 0.08 }).n, 5)
  const low = play(REPS.counter('calf_raise', '20'), STAND, { ...STAND, y: 0.025 }); assert.equal(low.n, 0); assert.ok(low.cues.includes('뒤꿈치를 좀 더 올리세요!'), low.cues.join())
  assert.ok(play(REPS.counter('skater_jump', '40'), { ...STAND, x: -0.4 }, { ...STAND, x: 0.4 }).n >= 9)
})
test('버티기: 자세가 맞는 동안만 초가 간다', () => {
  const C = REPS.counter('plank', '30s'), P = { L: 84, ua: 0, fa: 90, th: -84, sh: -84 }
  assert.ok(play(C, P, P, { n: 2 }).n >= 4)
  const at = C.push(...body(P), 5.6, 640, 640).n, r = play(C, { ...P, L: 50, th: -50, sh: -50 }, { ...P, L: 50, th: -50, sh: -50 }, { n: 2, t0: 6 })
  assert.ok(r.n - at <= 1, `${at} → ${r.n}`); assert.ok(r.cues.some((c) => /엉덩이|플랭크/.test(c)), r.cues.join())
})
test('횟수 글자 읽기', () => {
  assert.deepEqual(['10', '8-12', '8/leg', '30s', '1 min'].map((x) => { const p = REPS.parse(x); return [p.n, p.time, p.per] }), [[10, false, false], [12, false, false], [8, false, true], [30, true, false], [60, true, false]])
})
