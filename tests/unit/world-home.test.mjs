// EP World 집(apps/world/js/home): 벽 셈·저장 글자·추천 집. 실행: node --test tests/unit/*.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import module from 'node:module'
const three = new URL('../../apps/world/vendor/three.module.min.js', import.meta.url).href
module.registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: three, shortCircuit: true } : n(s, c)) })
globalThis.localStorage ??= { getItem: () => null, setItem() {} }
const P = await import('../../apps/world/js/home/plan.js'), L = await import('../../apps/world/js/home/walls.js')
const { PRESETS } = await import('../../apps/world/js/home/presets.js'), { ITEMS, restZ } = await import('../../apps/world/js/house/catalog.js')
const build = (st, prev) => P.buildPlan(st, prev), m2 = (r) => { let s = 0; r.pts.forEach((a, i) => { const b = r.pts[(i + 1) % r.pts.length]; s += a[0] * b[1] - b[0] * a[1] }); return Math.abs(s) / 20000 }

test('처음 집은 크게 트인 방 하나(안쪽 약 113㎡, 예전 집의 두 배)·천장 3.6m', () => {
  const st = P.emptyHome(), p = build(st)
  assert.equal(p.rooms.length, 1); assert.equal(st.items.length, 0); assert.ok(Math.abs(m2(p.rooms[0]) - 116.6) < 1) // 벽 가운데 선 기준
  assert.ok(m2(p.rooms[0]) > 1.95 * 8.75 * 6.65); assert.equal(P.CEIL, 360)
  assert.equal(p.opens.filter((o) => o.kind === 'window').length, 4); assert.equal(p.opens.filter((o) => o.type === 'door_front').length, 1)
})
test('벽을 끝에서 끝까지 세우면 방이 둘이 되고 바닥·벽지를 이어받는다. 지우면 다시 하나', () => {
  const st = P.emptyHome(); st.fin[0].fl = 'walnut'; let p = build(st)
  const w = L.addLine(st, L.draft(st, [542, 20], [550, 925])); p = build(st, p)
  assert.deepEqual([w.a, w.b], [[540, 0], [540, P.H]]); assert.equal(p.rooms.length, 2); assert.deepEqual(st.fin.map((f) => f.fl), ['walnut', 'walnut'])
  assert.equal(p.opens.filter((o) => o.kind === 'window').length, 4) // 창(509~693)에 벽이 걸리면 조각으로: 왼쪽은 45cm 가 안 되어 오른쪽만
  st.doors.push(P.makeDoor('door', 540, 300)); p = build(st, p); assert.equal(p.opens.filter((o) => o.type === 'door').length, 1)
  L.shift(st, w, 300); p = build(st, p); assert.equal(st.doors[0].x, 300); assert.equal(p.opens.filter((o) => o.type === 'door').length, 1)
  L.remove(st, w); p = build(st, p); assert.equal(p.rooms.length, 1); assert.equal(st.doors.length, 0)
})
test('T자로 닿은 벽은 옮긴 벽을 따라오고, 짧은 벽·현관 앞은 막는다', () => {
  const st = P.emptyHome(), a = L.addLine(st, L.draft(st, [300, 0], [300, P.H])), b = L.addLine(st, L.draft(st, [10, 330], [290, 335]))
  assert.deepEqual([b.a, b.b], [[0, 330], [300, 330]]); L.shift(st, a, 360); assert.deepEqual(b.b, [360, 330]); assert.equal(build(st).rooms.length, 3)
  assert.equal(L.draft(st, [100, 100], [120, 100]), null)
  const d = L.draft(st, [500, P.ENTRY.y - 16], [P.W - 5, P.ENTRY.y - 16]); assert.ok(Math.abs(d.c - P.ENTRY.y) >= 64 && d.e === P.W)
  const v = L.draft(st, [P.W - 35, 100], [P.W - 35, 500]); assert.ok(v.c <= P.W - 115)
})
test('혼자 선 벽·방 안에 따로 선 칸도 방을 깨지 않는다', () => {
  const st = P.emptyHome(); L.addLine(st, { k: 1, c: 400, s: 200, e: 450 }); assert.equal(build(st).rooms.length, 1)
  for (const l of [{ k: 0, c: 100, s: 550, e: 750 }, { k: 0, c: 200, s: 550, e: 750 }, { k: 1, c: 550, s: 100, e: 200 }, { k: 1, c: 750, s: 100, e: 200 }]) L.addLine(st, l)
  const p = build(st); assert.equal(p.rooms.length, 2); assert.equal(P.roomAt(p, 650, 150), 0); assert.equal(P.roomAt(p, 100, 100), 1)
})
test('저장 글자: 그대로 돌아오고, 이상한 값은 버리고, 옛 집(판 1)은 방 둘·욕실 벽을 그대로', () => {
  const st = P.fromPreset(PRESETS[3], restZ); build(st); const s = P.pack(st), b = P.unpack(s); build(b); assert.equal(P.pack(b), s)
  const x = P.unpack(JSON.stringify({ v: 2, walls: [[0, 0, 100, 100], [10, 10, 10, 'x'], 'no', [100, 0, 100, 9e9]], doors: [{ t: 'door_garage', x: 1, y: 1 }, null], fin: [{ x: 1, y: 1, fl: 'constructor', wc: 'red' }], items: [{ t: 'car' }, { t: 'chair', x: 'a', c: '<b>' }] }))
  assert.equal(x.walls.length, 1); assert.deepEqual(x.walls[0].b, [Math.round(100 * P.W / 875), P.H]); assert.equal(x.doors.length, 0); assert.equal(x.fin[0].fl, 'oak'); assert.equal(x.items.length, 1); assert.equal(x.items[0].c, ITEMS.chair.c)
  const o = P.unpack(JSON.stringify({ v: 1, fin: { bath: { fl: 'marble', wf: 'subway', wc: '#ffffff' } }, items: [{ t: 'bed_queen', x: 157, y: 118 }] })), p = build(o)
  assert.equal(p.rooms.length, 4); assert.equal(p.rooms[P.roomAt(p, 417 * P.W / 875, 110 * P.H / 665)].floor, 'marble'); assert.equal(p.opens.filter((q) => q.type === 'door').length, 3)
  assert.equal(P.unpack(''), null); assert.equal(P.unpack('{"items":3}'), null)
})
// 예전(8.75 × 6.65m·천장 2.8m, 판 2)에 꾸민 집은 넓어진 집에 맞춰 벌어진다: 벽에 붙은 것은 벽에, 천장에 단 것은 천장에
test('작은 집(판 2)으로 저장된 집 넓히기', () => {
  const lamp = ITEMS.pendant || Object.values(ITEMS).find((d) => d.cat === 'Light' && d.z > 100), lt = Object.keys(ITEMS).find((k) => ITEMS[k] === lamp)
  const s = JSON.stringify({ v: 2, walls: [[400, 0, 400, 665]], doors: [{ t: 'door', x: 400, y: 300, w: 90 }], fin: [{ x: 200, y: 300, fl: 'walnut' }, { x: 600, y: 300, fl: 'marble' }],
    items: [{ t: 'wardrobe', x: 200, y: 7.5 + ITEMS.wardrobe.d / 2 }, { t: 'sofa', x: 875 - 7.5 - ITEMS.sofa.d / 2, y: 500, r: 90 }, { t: lt, x: 600, y: 300, z: lamp.z }].filter((i) => ITEMS[i.t]) })
  const a = P.unpack(s), p = build(a), w = a.walls[0], ward = a.items[0], top = a.items.at(-1)
  assert.deepEqual([w.a[1], w.b], [0, [w.a[0], P.H]]); assert.ok(Math.abs(w.a[0] - 400 * P.W / 875) <= 1); assert.equal(p.rooms.length, 2); assert.equal(p.opens.filter((o) => o.type === 'door').length, 1)
  assert.deepEqual(a.fin.map((f) => f.fl).sort(), ['marble', 'walnut']); assert.ok(Math.abs(ward.y - ward.d / 2 - P.IN.y0) < 1.5, '옷장이 벽에서 떨어짐')
  assert.equal(P.CEIL - (top.z + top.h), 280 - (lamp.z + lamp.h), '천장등과 천장 사이가 달라짐')
  const t = P.pack(a), b = P.unpack(t); build(b); assert.equal(JSON.parse(t).v, 3); assert.equal(P.pack(b), t) // 한 번 넓힌 집은 다시 넓히지 않는다
})
// 추천 집: 가구끼리·벽과 겹치지 않고, 문 앞이 비어 있고, 현관에서 모든 방에 걸어갈 수 있다
for (const q of PRESETS) test('추천 집 ' + q.name, () => {
  const st = P.fromPreset(q, restZ), p = build(st), bad = []; assert.equal(p.opens.filter((o) => o.kind === 'door').length, q.doors.length + 1); assert.ok(P.pack(st).length < 20000)
  for (const f of q.fin) assert.ok(P.roomAt(p, f[0], f[1]) >= 0); assert.equal(q.fin.length, p.rooms.length)
  const box = (it) => { const c = Math.abs(Math.cos(it.r * Math.PI / 180)), s = Math.abs(Math.sin(it.r * Math.PI / 180)), hx = (c * it.w + s * it.d) / 2, hy = (s * it.w + c * it.d) / 2; return [it.x - hx, it.y - hy, it.x + hx, it.y + hy] }, hit = (a, b, e = 1) => a[0] < b[2] - e && b[0] < a[2] - e && a[1] < b[3] - e && b[1] < a[3] - e
  const solid = st.items.filter((i) => !ITEMS[i.type].on && i.h > 4 && ITEMS[i.type].cat !== 'Windows' && !['arc_lamp', 'pc'].includes(i.type)), CH = /chair$|^stool$/, TB = /table$|^desk|island|piano/, wall = st.walls.map((w) => { const l = L.line(w); return l.k ? [l.c - 6, l.s, l.c + 6, l.e] : [l.s, l.c - 6, l.e, l.c + 6] })
  for (const [i, a] of solid.entries()) { const A = box(a), n = a.type + '@' + a.x + ',' + a.y
    if (A[0] < P.IN.x0 - 0.5 || A[1] < P.IN.y0 - 0.5 || A[2] > P.IN.x1 + 0.5 || A[3] > P.IN.y1 + 0.5) bad.push(n + ' 바깥벽')
    for (const w of wall) if (hit(A, w)) bad.push(n + ' 안벽')
    for (const b of solid.slice(i + 1)) if (a.z < b.z + b.h && b.z < a.z + a.h && hit(A, box(b), (CH.test(a.type) && TB.test(b.type)) || (TB.test(a.type) && CH.test(b.type)) ? 26 : 1)) bad.push(n + ' × ' + b.type + '@' + b.x + ',' + b.y) }
  for (const it of st.items) if (ITEMS[it.type].on && !(it.z > 0)) bad.push(it.type + ' 가 바닥에 있음')
  // 걸어 다니기: 5cm 칸, 몸 반지름 27cm
  const N = 5, gw = Math.ceil(P.W / N), gh = Math.ceil(P.H / N), R = 27, doors = p.opens.filter((o) => o.kind === 'door' && o.type !== 'door_front').map((o) => { const w = p.walls.find((v) => v.id === o.wall), x = w.a[0] + (w.b[0] - w.a[0]) * o.at, y = w.a[1] + (w.b[1] - w.a[1]) * o.at, k = w.a[0] === w.b[0]; return k ? [x - 9, y - o.w / 2 + 4, x + 9, y + o.w / 2 - 4] : [x - o.w / 2 + 4, y - 9, x + o.w / 2 - 4, y + 9] })
  const blocks = solid.filter((i) => i.z < 120 && i.z + i.h > 22 && ITEMS[i.type].cat !== 'Windows').map((it) => { const r = it.r * Math.PI / 180; return { x: it.x, y: it.y, c: Math.cos(r), s: Math.sin(r), w: it.w / 2, d: it.d / 2 } })
  for (const w of wall) { let parts = [w]; for (const d of doors) parts = parts.flatMap((v) => (!hit(v, d, 0) ? [v] : v[2] - v[0] < v[3] - v[1] ? [[v[0], v[1], v[2], d[1]], [v[0], d[3], v[2], v[3]]] : [[v[0], v[1], d[0], v[3]], [d[2], v[1], v[2], v[3]]])); for (const v of parts) blocks.push({ x: (v[0] + v[2]) / 2, y: (v[1] + v[3]) / 2, c: 1, s: 0, w: (v[2] - v[0]) / 2, d: (v[3] - v[1]) / 2 }) }
  const free = (x, y) => x > P.IN.x0 + R && y > P.IN.y0 + R && x < P.IN.x1 - R && y < P.IN.y1 - R && blocks.every((o) => { const dx = x - o.x, dy = y - o.y, u = Math.max(0, Math.abs(dx * o.c + dy * o.s) - o.w), v = Math.max(0, Math.abs(-dx * o.s + dy * o.c) - o.d); return Math.hypot(u, v) >= R })
  const seen = new Uint8Array(gw * gh), go = [[Math.round((P.W - 75) / N), Math.round(P.ENTRY.y / N)]]; assert.ok(free(go[0][0] * N, go[0][1] * N), '현관 앞이 막힘'); seen[go[0][1] * gw + go[0][0]] = 1
  while (go.length) { const [i, j] = go.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= gw || y >= gh || seen[y * gw + x] || !free(x * N, y * N)) continue; seen[y * gw + x] = 1; go.push([x, y]) } }
  p.rooms.forEach((r, i) => { let n = 0; for (let j = 0; j < gh; j++) for (let k = 0; k < gw; k++) if (seen[j * gw + k] && P.roomAt(p, k * N, j * N) === i) n++; if (n * N * N < 3000) bad.push(P.roomNames(p)[i] + ' 에 못 들어감 ' + n) })
  assert.deepEqual(bad, [])
})

test('집 놀러 가기: EP 아이디로 찾고, 이상한 아이디·프로필은 거르고, 못 들어가는 까닭은 하나로만 알린다', async () => {
  const W = await import('../../apps/world/js/home/who.js');
  assert.equal(W.cleanId('  @Mina.1 '), 'mina.1');
  for (const ok of ['abc', 'a_b.c', '0ab', '_ab', 'x'.repeat(24)]) assert.ok(W.okId(ok), ok);
  for (const bad of ['ab', '__a__', 'x'.repeat(25), '한글집', 'a b', 'a/b', '']) assert.ok(!W.okId(bad), bad);
  const p = W.profileOf({ id: '../x', name: 'a\u202eb\n'.repeat(40), bio: 'x'.repeat(500), look: '<img>', vis: 'zzz' });
  assert.deepEqual([p.id, p.look, p.vis, p.bio.length], ['', '', '', W.BIO]); assert.ok(!/[\u202e\n]/.test(p.name) && p.name.length <= 40);
  const docs = { 'diary_usernames/mina': { uid: 'u9' }, 'diary_users/u9': { username: 'mina' }, 'world_homes/u9': { uid: 'u9', id: 'other', vis: 'all', data: '' }, 'diary_usernames/shut': { uid: 'u8' }, 'diary_usernames/bare': { uid: 'u6' }, 'diary_usernames/me1': { uid: 'u1' }, 'diary_usernames/old': { uid: 'u9' }, 'world_ids/other': { uid: 'u9' } }, wrote = [];
  const store = { safety: { has: (u) => u === 'u7' }, read: async (n, id) => { if (n === 'world_homes' && id === 'u8') throw Object.assign(new Error('x'), { code: 'permission-denied' }); if (id === 'down') throw new Error('offline'); return docs[`${n}/${id}`] || null; }, patch: async (...a) => { wrote.push(a); } }, me = { uid: 'u1' }, find = (id) => W.findHome(store, me, id);
  assert.equal((await find('@Mina')).uid, 'u9'); assert.equal((await find('me1')).mine, true);
  assert.match((await find('nope')).err, /없어요/); assert.match((await find('a')).err, /다시 확인/);
  assert.equal((await find('shut')).err, (await find('bare')).err); // 막힌 집 = 집이 없는 사람
  assert.equal((await find('old')).row.id, 'mina'); assert.match((await find('other')).err, /없어요/); // 옛 EP 아이디는 지금 아이디로, 옛 집 아이디는 안 씀
  assert.ok((await W.saveProfile(store, { uid: 'u1', name: 'Me' }, { uid: 'u1', data: 'x' }, { bio: 'hi', vis: 'all', look: '1' })).row); assert.deepEqual([wrote[0][0], wrote[0][1], Object.keys(wrote[0][2]).sort().join()], ['world_homes', 'u1', 'bio,look,name,uid,vis']);
  const log = console.warn; console.warn = () => {}; assert.match((await find('down')).err, /잠시 뒤/); console.warn = log;
});
