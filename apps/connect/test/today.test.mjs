import test from 'node:test'
import assert from 'node:assert/strict'
import { stops, posAt, pathPieces, peopleTotals, visibleSegs } from '../public/today-calc.js'

const T0 = 1_766_000_000
test('머문 곳: 5분 넘게 60m 안', () => {
  const pts = []
  for (let i = 0; i < 12; i++) pts.push([T0 + i * 60, 37.5 + (i % 2) * 0.0001, 127])   // 11분 머묾
  for (let i = 0; i < 5; i++) pts.push([T0 + 720 + i * 60, 37.51 + i * 0.002, 127])     // 이동
  const s = stops(pts)
  assert.equal(s.length, 1)
  assert.equal(s[0].e - s[0].s, 660)
})

test('posAt · pathPieces', () => {
  const pts = [[T0, 37, 127], [T0 + 100, 38, 128], [T0 + 2000, 38, 128]]
  assert.deepEqual(posAt(pts, T0 + 50), [37.5, 127.5])
  assert.equal(posAt(pts, T0 - 1), null)
  assert.equal(pathPieces(pts).length, 2)
})

test('범위·시각 거르기', () => {
  const people = [
    { user: { id: 'b' }, secs: 600, segs: [{ s: T0, e: T0 + 600, d: 8 }] },
    { user: { id: 'c' }, secs: 300, segs: [{ s: T0 + 5000, e: T0 + 5300, d: 40 }] },
  ]
  assert.equal(peopleTotals(people, 10, null).length, 1)
  assert.equal(peopleTotals(people, 50, null).length, 2)
  assert.equal(visibleSegs(people, 50, T0 + 300).length, 1)
})
