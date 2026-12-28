// House AI 도면 기준표(apps/studio/house/js/rules.js). 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.localStorage ??= { getItem: () => null, setItem() {} }
const R = await import('../../apps/studio/house/js/rules.js')
const { emptyPlan, addWall, tidy } = await import('../../apps/studio/house/js/plan.js')

const wall = (id, x1, y1, x2, y2, thickness_px = 12, exterior = false) => ({ id, x1, y1, x2, y2, thickness_px, exterior })
// 흰 종이에 검은 네모들
const paper = (W, H, boxes) => { const g = new Uint8Array(W * H).fill(255); for (const [x0, y0, x1, y1] of boxes) for (let y = y0; y < y1; y++) g.fill(10, y * W + x0, y * W + x1); return { g, W, H } }

test('글자 줄은 벽이 아니다: 진짜 벽만 남는다(속 빈 두 줄 벽·문이 있는 벽 포함)', () => {
  const letters = []; for (let i = 0; i < 12; i++) letters.push([220 + i * 16, 195, 226 + i * 16, 206])
  const gray = paper(600, 500, [[40, 44, 560, 56], [40, 444, 560, 456], [44, 40, 56, 460], [544, 40, 556, 460], [40, 300, 200, 302], [280, 300, 560, 302], [40, 310, 200, 312], [280, 310, 560, 312], ...letters])
  const ai = { walls: [wall(1, 50, 50, 550, 50), wall(2, 50, 450, 550, 450), wall(3, 50, 50, 50, 450), wall(4, 550, 50, 550, 450), wall(5, 50, 306, 550, 306), wall(6, 215, 200, 415, 200)], doors: [{ x1: 200, y1: 306, x2: 280, y2: 306 }] }
  assert.equal(R.inkOf(ai, gray), true)
  assert.equal(R.dropGhosts(ai), 1)
  assert.deepEqual(ai.walls.map((w) => w.id), [1, 2, 3, 4, 5])
})
test('벽이 옅은 그림에서는 잉크를 믿지 않는다', () => assert.equal(R.inkOf({ walls: [1, 2, 3, 4].map((i) => wall(i, 20, i * 40, 180, i * 40)) }, paper(200, 200, [[0, 0, 200, 4]])), false))

test('적힌 치수대로 벽 줄을 옮기고, 동떨어진 치수는 버린다', () => {
  const lines = [{ v: 0, t: 20, len: 1 }, { v: 354, t: 12, len: 1 }, { v: 903, t: 20, len: 1 }]
  const v = R.fitLines(lines, [{ a: 0, b: 354, cm: 360 }, { a: 354, b: 903, cm: 540 }, { a: 0, b: 903, cm: 90 }])
  assert.ok(Math.abs(v[1] - v[0] - 360) < 1 && Math.abs(v[2] - v[1] - 540) < 1, String(v))
  assert.deepEqual(R.fitLines(lines, []), [0, 354, 903])
  const f = R.warpOf([0, 100, 200], [0, 110, 200]); assert.equal(f(50), 55); assert.equal(f(150), 155); assert.equal(f(250), 250)
})

test('끊긴 외벽 모서리는 잇고, 실내의 트인 곳은 막지 않는다', () => {
  const mk = (ext) => [{ a: [0, 0], b: [400, 0], ext }, { a: [440, 40], b: [440, 300], ext }, { a: [440, 300], b: [0, 300], ext }, { a: [0, 300], b: [0, 0], ext }]
  const out = mk(true); assert.equal(R.closeGaps(out), 1); assert.deepEqual(out[0].b, [440, 0]); assert.deepEqual(out[1].a, [440, 0])
  const inn = mk(false); assert.equal(R.closeGaps(inn), 0)
})

test('문·창 규격: 5cm 단위, 창 윗선은 문과 같은 210cm', () => {
  assert.equal(R.openSize('swing', 83.4), 85); assert.equal(R.openSize('swing', 45), 60); assert.equal(R.openSize('window', 181), 180)
  for (const d of [{ s: 90, h: 120 }, { s: 120, h: 60 }, { s: 0, h: 240 }]) { const q = R.windowFit(d, 260); assert.equal(q.s + q.h, 210) }
})

const D = { sofa: { cat: 'Living' }, bed: { cat: 'Bedroom' }, chair: { cat: 'Dining' }, dining_table: { cat: 'Table' }, toilet: { cat: 'Bath' } }
const room = () => { const p = emptyPlan(); for (const [a, b] of [[[0, 0], [500, 0]], [[500, 0], [500, 400]], [[500, 400], [0, 400]], [[0, 400], [0, 0]]]) addWall(p, a, b, { t: 10 }); tidy(p); return p }
const it = (type, x, y, w, d, o = {}) => ({ id: type + x, type, x, y, w, d, r: 0, h: 80, z: 0, ...o })
test('가구: 겹치면 밀고, 문 앞을 비우고, 두 번 읽은 것은 하나로', () => {
  const p = room(), w = p.walls.find((q) => q.a[1] === 0 && q.b[1] === 0); p.opens.push({ id: 'd', wall: w.id, kind: 'door', at: 0.5, w: 90, h: 210, s: 0 })
  p.items = [it('sofa', 120, 300, 200, 90), it('sofa', 124, 302, 200, 90), it('bed', 300, 300, 180, 190), it('toilet', 250, 60, 40, 70, { made: true }), it('dining_table', 420, 120, 100, 100), it('chair', 420, 80, 45, 45)]
  R.arrange(p, D); const by = (t) => p.items.filter((i) => i.type === t)
  assert.equal(by('sofa').length, 1); const s = by('sofa')[0], b = by('bed')[0]; assert.ok(b.x - 90 - (s.x + 100) > -0.7, 'overlap')
  for (const t of by('toilet')) assert.ok(Math.abs(t.x - 250) >= 64, 'door blocked ' + t.x)
  assert.equal(by('chair')[0].y, 80)
})
test('이름 없는 방은 가구로 이름을 정하고 같은 이름에는 번호', () => {
  const p = room(); p.items = [it('toilet', 100, 100, 40, 70)]; R.nameRooms(p, new Set()); assert.equal(p.rooms[0].name, 'Bathroom')
})

test('문제 목록: 열린 외벽·벽 밖 문·닫히지 않은 방', () => {
  const p = room(), ai = { walls: [wall(1, 0, 0, 500, 0, 10, true), wall(2, 500, 0, 500, 400, 10, true), wall(3, 500, 400, 60, 400, 10, true), wall(4, 0, 400, 0, 0, 10, true)], doors: [{ x1: 200, y1: 200, x2: 290, y2: 200, type: 'door' }], windows: [], rooms: [{ name: 'Bedroom', x: 250, y: 200 }, { name: 'Balcony', x: 700, y: 200 }], furniture: [], dimensions: [] }
  const L = R.audit(ai, { plan: p, k: 1, at: (q) => q, px: (q) => q }, false).map((i) => i.t).join('\n')
  assert.match(L, /Outer wall 3 ends at \(60, 400\)/); assert.match(L, /Door D1 .* not on any wall/); assert.match(L, /"Balcony".*not enclosed/); assert.doesNotMatch(L, /"Bedroom" at/)
})

test('열십자로 만나는 벽은 둘 다 나뉘어 방 네 개가 된다(비스듬한 벽도)', () => {
  const p = room(); addWall(p, [250, 0], [250, 400]); addWall(p, [0, 200], [500, 200]); tidy(p); assert.equal(p.rooms.length, 4)
  const q = room(); addWall(q, [100, 0], [380, 400]); addWall(q, [0, 137], [500, 263]); tidy(q); assert.equal(q.rooms.length, 4)
  const o = room(); addWall(o, [250, 0], [250, 400]); const w = o.walls.find((v) => v.a[0] === 250 && v.b[0] === 250); o.opens.push({ id: 'd', wall: w.id, kind: 'door', at: 0.75, w: 80, h: 210, s: 0 }); addWall(o, [0, 200], [500, 200])
  const h = o.walls.find((v) => v.id === o.opens[0].wall); assert.equal(h.a[1] + (h.b[1] - h.a[1]) * o.opens[0].at, 300)
})
