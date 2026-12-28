import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPing, creditSecs, cleanPing, cellOf, cellsAround, dist, scoreRecs, MAX_DT, FIRST_DT, KNOWN } from '../api/_lib/meet.js'

const BASE = Date.UTC(2026, 11, 24, 3, 0, 0)
const at = (lat, lng) => ({ lat, lng })
const step = 0.0001 // 약 11m(위도)

test('creditSecs: 핑 간격만큼, 최대 60초, 오래 끊기면 15초', () => {
  assert.equal(creditSecs(null, BASE), FIRST_DT)
  assert.equal(creditSecs(BASE - 15_000, BASE), 15)
  assert.equal(creditSecs(BASE - 90_000, BASE), MAX_DT)
  assert.equal(creditSecs(BASE - 10 * 60_000, BASE), FIRST_DT)
  assert.equal(creditSecs(BASE + 5000, BASE), 0)
})

test('cleanPing: 범위·날짜 검사', () => {
  assert.equal(cleanPing({ lat: 91, lng: 0, acc: 5, day: '2026-12-24' }, BASE), null)
  assert.equal(cleanPing({ lat: 37.5, lng: 127, acc: 5, day: '2026-10-01' }, BASE), null)
  assert.deepEqual(cleanPing({ lat: 37.5000001, lng: 127, acc: 5.4, day: '2026-12-24' }, BASE), { lat: 37.5, lng: 127, acc: 5, day: '2026-12-24' })
})

test('격자: 50m 안의 사람은 늘 이웃 3×3 칸 안', () => {
  for (let i = 0; i < 200; i++) {
    const a = { lat: 37.5 + Math.random() * 0.01, lng: 127 + Math.random() * 0.01 }
    const ang = Math.random() * Math.PI * 2
    const b = { lat: a.lat + Math.sin(ang) * 0.00044, lng: a.lng + Math.cos(ang) * 0.00055 }
    if (dist(a, b) > 50) continue
    assert.ok(cellsAround(a.lat, a.lng).includes(cellOf(b.lat, b.lng)))
  }
})

test('applyPing: 20m 안이면 Lists 에 더하고, 50m 안이면 오늘 구간만', () => {
  const me = { uid: 'a', ...at(37.5, 127) }
  const others = [
    { uid: 'b', ...at(37.5 + step, 127), at: BASE - 2000 },        // 11m
    { uid: 'c', ...at(37.5 + step * 3, 127), at: BASE - 2000 },    // 33m
    { uid: 'd', ...at(37.5 + step * 9, 127), at: BASE - 2000 },    // 100m
    { uid: 'e', ...at(37.5, 127), at: BASE - 5 * 60_000 },         // 오래된 위치
  ]
  const r = applyPing({ me, prev: { at: BASE - 15_000 }, now: BASE, day: '2026-12-24', others, dayDoc: null, list: null, seen: null })
  assert.deepEqual(r.near.sort(), ['b', 'c'])
  assert.deepEqual(r.together, ['b'])
  assert.equal(r.listUpd.b.secs, 15)
  assert.equal(r.listUpd.b.days, 1)
  assert.equal(r.listUpd.c, undefined)
  assert.equal(r.dayDoc.people.c.secs, 15)
  assert.equal(r.dayDoc.pts.length, 3)
})

test('applyPing: 5분 넘게 끊기면 새 구간, 같은 날은 days 를 다시 세지 않음', () => {
  const me = { uid: 'a', ...at(37.5, 127) }
  const o = (now) => [{ uid: 'b', ...at(37.5, 127.00005), at: now - 1000 }]
  let doc = null; let list = null
  const ping = (now, prevAt) => {
    const r = applyPing({ me, prev: prevAt ? { at: prevAt } : null, now, day: '2026-12-24', others: o(now), dayDoc: doc, list, seen: null })
    doc = r.dayDoc
    list = { people: { ...(list?.people || {}), ...r.listUpd } }
    return r
  }
  ping(BASE)
  ping(BASE + 15_000, BASE)
  ping(BASE + 30_000, BASE + 15_000)
  assert.equal(doc.people.b.segs.length, 1)
  assert.equal(doc.people.b.segs[0].e - doc.people.b.segs[0].s, 30)
  ping(BASE + 10 * 60_000, BASE + 30_000) // 10분 끊김
  assert.equal(doc.people.b.segs.length, 2)
  assert.equal(list.people.b.days, 1)
  assert.equal(list.people.b.secs, 15 + 15 + 15 + FIRST_DT)
  // 경로 점: 1분 안·안 움직임이면 하나만
  assert.equal(doc.pts.length / 3, 2)
})

test('applyPing: 둘 다 핑하면 각자 자기 쪽만 → 대칭', () => {
  const A = { uid: 'a', ...at(37.5, 127) }; const B = { uid: 'b', ...at(37.5, 127.0001) }
  let la = null; let lb = null; let pa = null; let pb = null
  for (let i = 0; i < 20; i++) {
    const t = BASE + i * 15_000
    const ra = applyPing({ me: A, prev: pa, now: t, day: '2026-12-24', others: [{ ...B, at: t - 7000 }], dayDoc: null, list: la, seen: null })
    la = { people: { ...ra.listUpd } }; pa = { at: t }
    const rb = applyPing({ me: B, prev: pb, now: t + 7000, day: '2026-12-24', others: [{ ...A, at: t }], dayDoc: null, list: lb, seen: null })
    lb = { people: { ...rb.listUpd } }; pb = { at: t + 7000 }
  }
  assert.equal(la.people.b.secs, lb.people.a.secs)
  assert.ok(la.people.b.secs >= 280 && la.people.b.secs <= 300)
})

test('scoreRecs: 친구의 친구 > 자주 스친 사람, 아는 사람·숨긴 사람·나는 뺌', () => {
  const recs = scoreRecs({
    me: 'me',
    mine: { p: { secs: 20 * 3600 }, q: { secs: 2 * 3600 } },
    lists: { p: { x: { secs: 30 * 3600 }, me: { secs: 20 * 3600 }, q: { secs: 3600 } }, q: { y: { secs: 3600 }, z: { secs: 5000 } } },
    seen: { s: { days: 4 }, t: { days: 1 }, x: { days: 2 } },
    family: [{ uid: 'f', via: 'p', rel: 'Cousin' }],
    hide: ['z'],
  })
  const ids = recs.map((r) => r.uid)
  assert.equal(ids[0], 'x')
  assert.equal(recs[0].reason.kind, 'fof')
  assert.equal(recs[0].reason.via, 'p')
  for (const no of ['me', 'p', 'q', 'z', 't']) assert.ok(!ids.includes(no), no)
  assert.ok(ids.includes('s') && ids.includes('f') && ids.includes('y'))
  assert.equal(recs.find((r) => r.uid === 's').reason.kind, 'seen')
  assert.equal(recs.find((r) => r.uid === 'f').reason.kind, 'family')
  assert.ok(KNOWN === 600)
})
