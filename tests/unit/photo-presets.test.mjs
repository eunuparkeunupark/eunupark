// EP Studio Photo 프리셋·필름 색 표(apps/studio/photo/grade.js, films/). 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
const G = await import('../../apps/studio/photo/grade.js')
const dir = new URL('../../apps/studio/photo/films/', import.meta.url)
const table = (id) => { const d = new Uint8Array(gunzipSync(fs.readFileSync(new URL(id + '.bin', dir)))); for (let i = 3; i < d.length; i++) d[i] += d[i - 3]; return d }

test('필름마다 색 표가 있고(33³) 검정→흰색으로 갈수록 밝아지고, 흑백 필름은 회색만 낸다', () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort()
  assert.deepEqual(files, Object.keys(G.FILMS).sort())
  for (const [id, f] of Object.entries(G.FILMS)) {
    const d = table(id); assert.equal(d.length, 33 ** 3 * 3, id)
    const grey = (i) => { const o = (i * 33 * 33 + i * 33 + i) * 3; return (d[o] + d[o + 1] + d[o + 2]) / 3 }
    for (let i = 1; i < 33; i++) assert.ok(grey(i) >= grey(i - 1) - 1.5, `${id} 회색 ${i}`)
    assert.ok(grey(32) > 200 && grey(0) < 70, id)
    if (f.bw) for (let i = 0; i < d.length; i += 3) assert.ok(d[i] === d[i + 1] && d[i] === d[i + 2], id)
  }
})
test('데이터시트로 계산한 필름은 calc 로 표시하고 출처에도 적는다', () => {
  const calc = Object.entries(G.FILMS).filter(([, f]) => f.calc).map(([id]) => id)
  assert.ok(fs.readFileSync(new URL('LICENSE.txt', dir), 'utf8').includes('Files: ' + calc.sort((a, b) => ['gold200', 'ultramax400', 'c200', '800t', 'v250d', 'v500t'].indexOf(a) - ['gold200', 'ultramax400', 'c200', '800t', 'v250d', 'v500t'].indexOf(b)).join(', ')))
})
test('프리셋은 아는 값만 쓰고 id 가 겹치지 않고, 추천은 모두 실제 프리셋이다', () => {
  assert.equal(new Set(G.PRESETS.map((p) => p.id)).size, G.PRESETS.length)
  for (const p of G.PRESETS) { assert.ok(p.label && p.d, p.id); for (const k of Object.keys(p.s)) assert.notEqual(G.DEFAULT[k], undefined, `${p.id} ${k}`); if (p.s.film) assert.ok(G.FILMS[p.s.film], p.id) }
  for (const p of G.PRESET_GROUPS[0].items) assert.ok(G.PRESETS.includes(p))
})
test('프리셋은 내 보정 위에 더해지고, 빼면 내 보정이 그대로 남는다', () => {
  const mine = G.fresh(); mine.exposure = 0.3; mine.temp = 10; mine.mixS[3] = 12
  for (const p of G.PRESETS) for (const k of [0.5, 1]) {
    const on = G.applyPreset(mine, p.s, k), back = G.removePreset(on, p.s, k)
    assert.ok(Math.abs(on.exposure - 0.3 - (p.s.exposure || 0) * k) < 1e-9, p.id)
    for (const key of Object.keys(mine)) if (typeof mine[key] === 'number') assert.ok(Math.abs(mine[key] - back[key]) < 1e-9, `${p.id} ${key}`); else assert.deepEqual(back[key]?.map ? back[key].map((v) => +v.toFixed(6)) : back[key], mine[key], `${p.id} ${key}`)
  }
})
test('저장된 값을 읽을 때 모르는 필름·이상한 프리셋 표시는 버린다', () => {
  assert.equal(G.normalize({ film: '../x' }).film, ''); assert.equal(G.normalize({ look: 'x' }).look, null)
  assert.deepEqual(G.normalize({ look: { id: 'gold200', amt: 9 } }).look, { id: 'gold200', amt: 2 })
})
