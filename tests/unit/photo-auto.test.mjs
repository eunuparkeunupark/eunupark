// EP Studio Photo 자동 보정(apps/studio/photo/auto.js). 실행: node --test tests/unit/photo-auto.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
globalThis.fetch = async (u) => new Response(fs.readFileSync(new URL(u))) // 필름 색 표는 파일에서
const G = await import('../../apps/studio/photo/grade.js'), A = await import('../../apps/studio/photo/auto.js')
for (const a of A.AUTO) await G.loadFilm(a.s.film || '')

// 그림 = f(u, v) → [r, g, b] 0~1. 늘 같은 자잘한 결을 조금 얹는다
const W = 150, H = 100
const shot = (f, faces) => {
  const d = new Uint8ClampedArray(W * H * 4); let r = 7
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { r = (r * 16807) % 2147483647; const n = (r / 2147483647 - 0.5) * 0.05, c = f(x / W, y / H); for (let k = 0; k < 3; k++) d[(y * W + x) * 4 + k] = (c[k] + n) * 255; d[(y * W + x) * 4 + 3] = 255 }
  return A.measure(A.pixels(d, W, H, 3), faces)
}
const scene = (lo, hi, tint = [1, 1, 1]) => (u, v) => { const a = lo + (hi - lo) * (0.5 + 0.5 * Math.sin(u * 9) * Math.cos(v * 7)), k = u > 0.6 && v > 0.5 ? [1.1, 0.8, 0.6] : u < 0.3 && v < 0.4 ? [0.7, 0.9, 1.15] : [1, 1, 1]; return [0, 1, 2].map((i) => a * k[i] * tint[i]) }
const after = (m, id) => { const a = A.autoById(id), o = A.develop(m.px, G.applyPreset({ ...G.fresh(), ...A.solve(m, a) }, a.s)), L = []; for (let i = 0; i < o.length; i += 3) L.push(o[i] * 0.2126 + o[i + 1] * 0.7152 + o[i + 2] * 0.0722); L.sort((x, y) => x - y); return { mean: L.reduce((x, y) => x + y) / L.length, p: (q) => L[Math.floor((L.length - 1) * q)], o } }

const day = shot(scene(0.08, 0.92)), dark = shot(scene(0.02, 0.4)), snow = shot((u, v) => (u > 0.45 && u < 0.55 && v > 0.4 && v < 0.8 ? [0.15, 0.12, 0.2] : [0.9 + v * 0.06, 0.9 + v * 0.06, 0.92 + v * 0.06]))
const night = shot((u, v) => (Math.hypot(u - 0.7, (v - 0.3) * 0.7) < 0.05 ? [1, 0.85, 0.6] : [0.04 + v * 0.06, 0.05 + v * 0.05, 0.08 + v * 0.05])), grey = shot((u, v) => { const a = 0.15 + 0.7 * u; return [a, a, a] })

test('자동 느낌은 이름이 겹치지 않고, 있는 값과 있는 필름만 쓴다', () => {
  assert.equal(new Set(A.AUTO.map((a) => a.id)).size, A.AUTO.length)
  for (const a of A.AUTO) { assert.match(a.id, /^a:[a-z]+$/); assert.ok(a.label && a.d); for (const k of Object.keys(a.s)) assert.notEqual(G.DEFAULT[k], undefined, `${a.id} ${k}`); if (a.s.film) assert.ok(G.FILMS[a.s.film], a.id); assert.ok(!G.PRESETS.some((p) => p.id === a.id)) }
})
test('푼 값은 유한한 수이고 AUTO_KEYS 안에 있다(그래야 원본 카드로 뺄 수 있다)', () => {
  for (const m of [day, dark, snow, night, grey]) for (const a of A.AUTO) for (const [k, v] of Object.entries(A.solve(m, a))) {
    if (k === 'wb') { assert.ok(['auto', 'shot'].includes(v)); continue }
    assert.ok(G.AUTO_KEYS.includes(k), k); assert.ok(Number.isFinite(v) && Math.abs(v) <= 100, `${a.id} ${k} ${v}`)
  }
})
test('어두운 사진은 밝아지고, 밤은 밤으로 남고, 눈·하얀 배경은 회색이 되지 않는다', () => {
  for (const { id } of A.AUTO) {
    const d = after(dark, id), n = after(night, id), s = after(snow, id), y = after(day, id)
    assert.ok(d.mean > dark.st.mean * 1.4, `${id} 어두운 ${dark.st.mean} → ${d.mean}`)
    assert.ok(n.mean < 0.34, `${id} 밤 ${n.mean}`)
    assert.ok(s.p(0.5) > (id === 'a:retro' ? 0.8 : 0.84), `${id} 눈 ${s.p(0.5)}`)
    assert.ok(Math.abs(y.mean - 0.5) < 0.12 && y.p(0.02) < 0.24 && y.p(0.98) > 0.76, `${id} 낮 ${y.mean} ${y.p(0.02)} ${y.p(0.98)}`)
  }
})
test('누렇게·푸르게 뜬 사진은 색을 바로잡고, 맞는 사진은 건드리지 않는다', () => {
  const warm = shot(scene(0.08, 0.8, [1.12, 1, 0.82])), cool = shot(scene(0.08, 0.8, [0.86, 1, 1.14]))
  assert.ok(warm.wb.temp < -4, JSON.stringify(warm.wb)); assert.ok(cool.wb.temp > 4, JSON.stringify(cool.wb))
  assert.ok(Math.abs(day.wb.temp) <= 4 && Math.abs(day.wb.tint) <= 4, JSON.stringify(day.wb)); assert.deepEqual(grey.wb, { temp: 0, tint: 0 })
})
test('얼굴이 어두우면 얼굴에 맞춰 더 밝힌다', () => {
  const back = (u, v) => (Math.hypot((u - 0.5) * 1.5, v - 0.45) < 0.2 ? [0.24, 0.16, 0.12] : [0.7 + u * 0.2, 0.75, 0.8]), f = [{ x: 0.5, y: 0.45, w: 0.27, h: 0.4 }]
  const face = (m) => { const o = after(m, 'a:warm').o; let a = 0, n = 0; for (let i = 0; i < m.n; i++) if (Math.hypot((m.xy[i * 2] - 0.5) * 1.5, m.xy[i * 2 + 1] - 0.45) < 0.15) { a += o[i * 3 + 1]; n++ } return a / n }
  assert.ok(face(shot(back, f)) > face(shot(back)) + 0.02)
})
test('차례: 모든 느낌이 한 번씩, 흑백 사진은 흑백 필름, 밤은 밤거리, 사람은 따뜻한 필름이 먼저', () => {
  for (const m of [day, dark, snow, night, grey]) assert.deepEqual([...A.rank(m)].sort(), A.AUTO.map((a) => a.id).sort())
  assert.equal(A.rank(grey)[0], 'a:mono'); assert.equal(A.rank(night)[0], 'a:night'); assert.notEqual(A.rank(day)[0], 'a:night')
  assert.equal(A.rank(shot(scene(0.08, 0.8), [{ x: 0.5, y: 0.5, w: 0.4, h: 0.5 }]))[0], 'a:warm')
})
test('저장된 자동 값(look.v)은 아는 칸의 수만 남긴다', () => {
  const l = G.normalize({ look: { id: 'a:warm', amt: 1, v: { exposure: 0.4, contrast: 'x', temp: 9999, evil: 1, wb: 'auto' } } }).look
  assert.deepEqual(l, { id: 'a:warm', amt: 1, v: { temp: 200, exposure: 0.4, wb: 'auto' } }); assert.equal(G.normalize({ look: { id: 'gold200', amt: 1 } }).look.v, undefined)
})
