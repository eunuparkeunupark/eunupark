// EP Music 악기 프리셋(js/presets.js): id·태그·값이 악기 정의와 맞는지. 소리 크기·음정은 apps/studio/music/tools/level-presets.cjs 가 잰다.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const dir = new URL('../../apps/studio/music/', import.meta.url)
const js = (f) => fs.readFileSync(new URL(`js/${f}.js`, dir), 'utf8')
const box = vm.createContext({ console, addEventListener() {}, document: { querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null }, devicePixelRatio: 1, matchMedia: () => ({ matches: false }), navigator: {} })
const M = vm.runInContext(`${['core', 'plugins', 'fx', 'synth', 'sampler', 'presets', 'midi'].map(js).join('\n')};({ PRESETS, GENRES, PLUGINS, PLUGIN_ORDER, LEVELS, GM, gmPreset, plugDefaults, plugDef, plugParams, cleanPlugin, withPreset, newPlugin, presetById })`, box)

test('프리셋: id 가 하나씩이고, 악기·태그·값이 모두 있는 것이고, 소리 크기를 잰 값이 있다', () => {
  const seen = new Set()
  assert.ok(M.PRESETS.length >= 180)
  for (const x of M.PRESETS) {
    assert.ok(!seen.has(x.id), `두 번: ${x.id}`); seen.add(x.id)
    const d = M.PLUGINS[x.plugin]; assert.ok(d, x.id)
    assert.ok(x.cat && x.tags.length && x.tags.every((t) => M.GENRES.includes(t)), `태그: ${x.id}`)
    for (const [k, v] of Object.entries(x.p)) { const q = d.params.find((y) => y.key === k); assert.ok(q, `${x.id}: 없는 노브 ${k}`); assert.ok(Number.isFinite(v) && v >= q.min && v <= q.max, `${x.id}: ${k} = ${v}`) }
    assert.ok(M.LEVELS[x.id] > 0, `소리 크기 없음(tools/level-presets.cjs --write): ${x.id}`)
  }
  for (const id of M.PLUGIN_ORDER) assert.ok(M.PRESETS.some((x) => x.plugin === id), id)
  for (const g of ['Rage', 'Trap', 'Drill']) assert.ok(M.PRESETS.filter((x) => x.tags.includes(g)).length >= 35, `${g}: ${M.PRESETS.filter((x) => x.tags.includes(g)).length}`)
})
test('MIDI 프로그램마다 있는 프리셋으로 간다', () => {
  for (const r of M.GM) assert.ok(M.presetById(r[2]), r[2])
  for (let i = -1; i < 128; i++) assert.ok(M.gmPreset(i < 0 ? undefined : i, false)); assert.ok(M.gmPreset(0, true))
})
test('프리셋 전에 만든 채널은 옛 엔진, 새 채널은 새 엔진, 불러온 값은 걸러진다', () => {
  assert.equal(M.plugDef({ id: 'synth', params: { cutoff: 40 } }), M.PLUGINS.synth.classic)
  assert.equal(M.plugDef(M.newPlugin('synth')), M.PLUGINS.synth)
  assert.ok(!('v' in M.cleanPlugin({ id: 'piano', params: { tone: 50 } }).params))
  const c = M.cleanPlugin({ id: 'synth', params: { v: 2, cutoff: 1e9, aWave: 'x', evil: '<b>' }, preset: { id: 'a', name: 'n', x: 1 } })
  assert.ok(c.params.cutoff <= 100 && c.params.aWave === 0 && !('evil' in c.params) && !('x' in c.preset))
  assert.equal(M.cleanPlugin({ id: 'nope', params: {} }), null)
})
test('녹음 악기 파일이 모두 있고 출처가 적혀 있다', () => {
  const credits = fs.readFileSync(new URL('data/inst/CREDITS.md', dir), 'utf8'), packs = new Set()
  for (const x of M.PRESETS) { const d = M.PLUGINS[x.plugin], n = d.pack && d.pack({ ...M.plugDefaults(x.plugin), ...x.p }); if (n) packs.add(n) }
  for (const f of fs.readdirSync(new URL('data/inst/', dir)).filter((f) => f.endsWith('.bin'))) { const n = f.slice(0, -4); assert.ok(packs.has(n), `안 쓰는 파일 ${f}`); assert.match(credits, new RegExp(`\\b${n}\\b`)); packs.delete(n) }
  assert.deepEqual([...packs], [])
})
