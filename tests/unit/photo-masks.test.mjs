// EP Studio Photo 마스크(apps/studio/photo/masks.js)와 하늘 찾기(maskfind.js), 그레인 값. 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
const G = await import('../../apps/studio/photo/grade.js')
const { findSky } = await import('../../apps/studio/photo/maskfind.js')

test('마스크는 아는 칸만, 범위 안의 값만 남긴다', () => {
  const part = { t: 'linear', x0: 99, y0: 'x', x1: 0.5, y1: 0.6, zzz: 1 }
  const [m, ...rest] = G.normalizeMasks([
    { id: 'a1', name: '<b>'.repeat(30), adj: { exposure: 99, grain: 999, nr: -5, nope: 5, hue: 0 }, parts: [part, { t: 'evil' }, { t: 'subject', b: '../x' }, { t: 'color', c: [2, -1], op: 'boom' }] },
    { id: 'a1', parts: [part] }, { id: '"><img', parts: [part] }, { id: 'b', parts: [] }, null, 7,
  ])
  assert.equal(rest.length, 0)
  assert.equal(m.name.length, 40)
  assert.deepEqual(Object.keys(m.adj).sort(), ['exposure', 'grain'])
  for (const k of Object.keys(m.adj)) assert.ok(m.adj[k] >= G.LROWS[k][2] && m.adj[k] <= G.LROWS[k][3], k)
  assert.deepEqual(m.parts.map((p) => p.t), ['linear', 'color'])
  assert.equal(m.parts[0].x0, 2); assert.equal(m.parts[0].zzz, undefined)
  assert.deepEqual(m.parts[1].c, [1, 0, 0.5]); assert.equal(m.parts[1].op, 'add')
  assert.equal(G.normalizeMasks(Array.from({ length: 30 }, (_, i) => ({ id: 'm' + i, parts: [part] }))).length, G.MASK_MAX)
  assert.deepEqual(G.normalizeMasks('x'), [])
  assert.deepEqual(G.normalizeMasks(G.normalizeMasks([{ id: 'q', parts: [part] }])), G.normalizeMasks([{ id: 'q', parts: [part] }]))
})
test('붓 자국은 짧은 글자로 저장했다가 거의 그대로 돌아오고, 깨진 글자는 빈 자국이 된다', () => {
  const pts = [0, 0, 0.25, 0.75, 1, 1, -0.3, 1.3], s = G.unpackStroke(G.packStroke({ r: 0.05, f: 60, a: 80, e: true, pts }))
  assert.ok(Math.abs(s.r - 0.05) < 1e-4 && s.f === 60 && s.a === 80 && s.e === true && s.pts.length === pts.length)
  pts.forEach((v, i) => assert.ok(Math.abs(v - s.pts[i]) < 1e-4))
  for (const bad of ['', null, '9;9;9;9;***', 'x;y;z']) { const q = G.unpackStroke(bad); assert.ok(q.r > 0 && q.r <= 1 && Number.isFinite(q.f)) }
})
test('마스크가 쓰는 저장 조각의 id 를 빠짐없이 센다', () => {
  const l = G.normalizeMasks([{ id: 'a', parts: [{ t: 'brush', st: ['s1', 's2'] }, { t: 'sky', b: 'p1' }, { t: 'luma' }] }])
  assert.deepEqual(G.maskIds(l).sort(), ['p1', 's1', 's2'])
})
const picture = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x / w, y / h, x, y); d.set([c[0], c[1], c[2], 255], (y * w + x) * 4) } return d }
test('하늘 찾기: 파란 하늘은 땅 위까지만, 나뭇잎만 있는 사진에서는 못 찾는다', () => {
  const w = 160, h = 120, n = (x, y) => ((x * 7919 + y * 104729) % 97) / 97 * 50
  const m = findSky(picture(w, h, (u, v, x, y) => (v < 0.5 ? [120 + v * 80, 170 + v * 60, 235] : [60 + n(x, y), 70 + n(y, x), 40])), w, h)
  const at = (u, v) => m[Math.floor(v * h) * w + Math.floor(u * w)]
  assert.ok(at(0.2, 0.1) > 0.9 && at(0.8, 0.35) > 0.9 && at(0.5, 0.8) < 0.1)
  assert.equal(findSky(picture(w, h, (u, v, x, y) => [30 + n(x, y) * 0.3, 95 + n(y, x) * 0.3, 40]), w, h), null)
})
test('그레인: 처음부터 있던 고운이 기본이고, 먼지·긁힘·마스크는 기본으로 없다', () => {
  assert.equal(G.DEFAULT.grainType, 'soft'); assert.equal(G.GRAINS[0][0], 'soft')
  assert.equal(G.DEFAULT.dust + G.DEFAULT.scratch, 0); assert.deepEqual(G.DEFAULT.masks, [])
  for (const p of G.PRESETS) { assert.equal(p.s.masks, undefined, p.id); if (p.s.grainType) assert.ok(G.GRAINS.some(([k]) => k === p.s.grainType), p.id) }
})
