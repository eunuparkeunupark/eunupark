// EP Studio Video 프리셋·색 표(apps/studio/video/looks.js, looks/). 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
const G = await import('../../apps/studio/video/grade.js')
const base = new URL('../../apps/studio/video/looks.js', import.meta.url)
const own = Object.keys(G.FILMS).filter((id) => !id.startsWith('p-'))

test('쓰는 색 표가 모두 있고 33³ 이며, 회색은 어두운 곳에서 밝은 곳까지 뒤집히거나 뚝 끊기지 않는다', () => {
  const files = fs.readdirSync(new URL('./looks/', base)).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort()
  assert.deepEqual(files, [...own].sort())
  for (const [id, path] of Object.entries(G.FILMS)) {
    const t = G.unpackFilm(new Uint8Array(gunzipSync(fs.readFileSync(new URL(path, base))))); assert.equal(t.length, 33 ** 3 * 4, id)
    const at = (i) => { const o = (i * 33 * 33 + i * 33 + i) * 4; return (0.21 * t[o] + 0.72 * t[o + 1] + 0.07 * t[o + 2]) }
    for (let i = 1; i < 33; i++) { const d = at(i) - at(i - 1); assert.ok(d > -1.5 && d < (own.includes(id) ? 21 : 40), `${id} 회색 ${i}: ${d}`) }
    assert.ok(at(32) > 190 && at(0) < 70, id)
  }
})
test('룩: 이름이 겹치지 않고 설명이 있고, 값·효과·색 표가 모두 진짜 있는 것이다. 종류마다 모두 들어 있다', () => {
  assert.equal(new Set(G.LOOKS.map((l) => l.id)).size, G.LOOKS.length); assert.equal(G.LOOKS[0].id, 'original')
  for (const l of G.LOOKS) {
    assert.ok(l.label && l.d, l.id)
    for (const k in l.g) assert.ok(k in G.DEFAULT_GRADE, `${l.id} ${k}`)
    if (l.g.film) assert.ok(G.isFilm(l.g.film), l.id)
    for (const [type, o] of l.fx || []) { const d = G.EFFECTS[G.EFFECT_INDEX[type]]; assert.ok(d, type); for (const k in o) assert.ok(k === 'amount' || d.p.some((p) => p[0] === k && o[k] >= p[2] && o[k] <= p[3]), `${l.id} ${type}.${k}`); assert.ok(o.amount > 0 && o.amount <= 100, l.id) }
  }
  const ids = new Set(G.LOOKS.map((l) => l.id)), seen = new Set(['original'])
  for (const g of G.LOOK_GROUPS) for (const id of g.items) { assert.ok(ids.has(id), id); seen.add(id) }
  assert.equal(seen.size, ids.size); for (const id of own) assert.ok(G.LOOKS.some((l) => l.g.film === id), id)
})
test('프로젝트에 적힌 색 표 이름은 목록에 있는 것만 받는다. 색 표가 있으면 기본값이 아니다', () => {
  for (const x of ['../x', '__proto__', 'constructor', 'toString', '', null, {}, ['dune'], 7]) assert.equal(G.isFilm(x), false)
  assert.equal(G.gradeIsDefault({ film: 'dune' }), false); assert.equal(G.gradeIsDefault({}), true)
})
test('효과 번호는 셰이더에 박혀 있어서 새 효과는 맨 끝에만 붙는다', () => {
  assert.equal(G.EFFECT_INDEX.grain, 6); assert.deepEqual(G.EFFECTS.slice(-4).map((e) => e.id), ['camcorder', 'halation', 'mist', 'filmgrain'])
})
