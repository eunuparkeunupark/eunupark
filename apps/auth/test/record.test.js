import test from 'node:test'
import assert from 'node:assert/strict'
import { GAP_MS, PAGE, recordHandler, recordId, serviceOf } from '../lib/record.js'

// 필요한 만큼만 흉내 낸 Firestore: 문서 id 순 / at 내림차순, startAt·endAt·limit
function fakeDb(fail = false) {
  const docs = new Map()
  const query = (s) => ({
    orderBy: (f, dir) => query({ ...s, byAt: f === 'at', dir }),
    startAt: (v) => query({ ...s, from: v }),
    endAt: (v) => query({ ...s, to: v }),
    limit: (n) => query({ ...s, n }),
    get: async () => {
      if (fail) throw new Error('db')
      let l = [...docs].map(([id, d]) => ({ id, d }))
      if (s.byAt) l = l.sort((a, b) => b.d.at - a.d.at).filter((x) => s.from === undefined || x.d.at <= s.from)
      else l = l.sort((a, b) => (a.id < b.id ? -1 : 1)).filter((x) => x.id >= s.from && x.id <= s.to)
      return { docs: l.slice(0, s.n).map(({ id, d }) => ({ id, data: () => d, ref: { update: async (p) => { docs.set(id, { ...d, ...p }) } } })) }
    },
  })
  return { docs, collection: (c) => { assert.equal(c, 'wae_records'); return { ...query({}), doc: (id) => ({ set: async (d) => { docs.set(id, d) } }) } } }
}

const PEOPLE = {
  david: { uid: 'david', name: 'David', email: 'd@x.com', email_verified: true },
  kevin: { uid: 'kevin', name: 'Kevin', email: 'k@x.com', email_verified: true },
  boss: { uid: 'boss', name: 'Boss', email: 'boss@x.com', email_verified: true },
}
const ADMIN = 'https://admin.eunupark.com'

function setup(opts = {}) {
  const db = fakeDb(opts.fail)
  const t = { now: 1_800_000_000_000 }
  const h = recordHandler({
    auth: () => ({ verifySessionCookie: async (c) => { if (!PEOPLE[c]) throw new Error('bad'); return PEOPLE[c] } }),
    db: () => db, adminEmails: ['boss@x.com'], homeOrigins: [ADMIN], now: () => t.now,
  })
  const call = async (method, origin, who, query = {}) => {
    const headers = {}
    if (origin) headers.origin = origin
    if (who) headers.cookie = `why_session=${who}`
    const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b; return this }, end() { return this } }
    await h({ method, headers, query }, res)
    return res
  }
  return { db, t, call, visit: (who, app, p = '/') => call('POST', `https://${app}.eunupark.com`, who, { p }), list: (q, who = 'boss') => call('GET', ADMIN, who, q) }
}

test('record: 서비스 이름은 Origin 으로 정하고, 경로는 정해진 하위 서비스만', () => {
  assert.equal(serviceOf('https://memo.eunupark.com', '/'), 'memo')
  assert.equal(serviceOf('https://whymemo.eunupark.com'), 'memo')
  assert.equal(serviceOf('https://whyhot.eunupark.com', '/x'), 'whyhot')
  assert.equal(serviceOf('https://studio.eunupark.com', '/'), 'studio')
  assert.equal(serviceOf('https://studio.eunupark.com', '/design/'), 'studio/design')
  assert.equal(serviceOf('https://studio.eunupark.com', '/<b>'), 'studio')
  assert.equal(serviceOf('https://world.eunupark.com', '/light/'), 'world/light')
  assert.equal(serviceOf('https://games.eunupark.com', '/wars/index.html'), 'games/wars')
  assert.equal(serviceOf('https://memo.eunupark.com', ['a']), 'memo')
  for (const o of ['https://eunupark.com', 'https://auth.eunupark.com', ADMIN, 'https://evil.com', 'http://localhost:3000', undefined]) assert.equal(serviceOf(o, '/'), null, String(o))
})

test('record: 모두의 기록은 최신순, 사람을 고르면 그 사람 것만', async () => {
  const s = setup()
  await s.visit('kevin', 'study')
  s.t.now += 3600_000; await s.visit('david', 'world')
  s.t.now += 3600_000; await s.visit('david', 'memo')
  const all = await s.list({})
  assert.deepEqual(all.body.records.map((r) => [r.name, r.svc]), [['David', 'memo'], ['David', 'world'], ['Kevin', 'study']])
  assert.equal(all.body.next, null)
  assert.equal(all.headers['access-control-allow-origin'], ADMIN)
  assert.deepEqual((await s.list({ uid: 'david' })).body.records.map((r) => r.svc), ['memo', 'world'])
  assert.deepEqual((await s.list({ uid: 'dav' })).body.records, [])
})

test('record: 이어서 쓰면 같은 줄의 last 만 늘고, 오래 비우면 새 줄', async () => {
  const s = setup(), at = s.t.now
  await s.visit('david', 'memo')
  s.t.now += 5000; await s.visit('david', 'memo') // 너무 잦으면 안 씀
  assert.equal(s.db.docs.get(recordId('david', at)).last, at)
  s.t.now = at + 5 * 60_000; await s.visit('david', 'memo')
  await s.visit('david', 'world') // 다른 탭
  s.t.now += 60_000; await s.visit('david', 'memo')
  assert.equal(s.db.docs.size, 2)
  assert.equal(s.db.docs.get(recordId('david', at)).last, at + 6 * 60_000)
  s.t.now += GAP_MS; await s.visit('david', 'memo')
  assert.equal(s.db.docs.size, 3)
})

test('record: 다음 쪽은 빠지거나 겹치는 줄 없이 이어진다(전체·한 사람)', async () => {
  const s = setup()
  for (let i = 0; i < PAGE + 30; i++) { s.t.now += GAP_MS; await s.visit('david', 'memo') }
  for (const q of [{}, { uid: 'david' }]) {
    const a = (await s.list(q)).body; const b = (await s.list({ ...q, before: String(a.next) })).body
    assert.equal(a.records.length, PAGE); assert.equal(b.records.length, 30); assert.equal(b.next, null)
    const at = [...a.records, ...b.records].map((r) => r.at)
    assert.deepEqual(at, [...new Set(at)].sort((x, y) => y - x))
  }
})

test('record: 서비스를 고르면 하위 도구까지 그 서비스만, 드문 서비스도 next 로 끝까지 찾는다', async () => {
  const s = setup()
  await s.visit('kevin', 'studio')
  for (let i = 0; i < 1700; i++) { s.t.now += GAP_MS; await s.visit('david', 'memo') }
  s.t.now += GAP_MS; await s.visit('david', 'studio', '/design/')
  const a = (await s.list({ svc: 'studio' })).body
  assert.deepEqual(a.records.map((r) => r.svc), ['studio/design']); assert.ok(a.next)
  const b = (await s.list({ svc: 'studio', before: String(a.next) })).body
  assert.deepEqual(b.records.map((r) => [r.uid, r.svc]), [['kevin', 'studio']]); assert.equal(b.next, null)
  assert.deepEqual((await s.list({ svc: 'studio', uid: 'kevin' })).body.records.map((r) => r.svc), ['studio'])
  assert.deepEqual((await s.list({ svc: 'stud' , uid: 'kevin' })).body.records, [])
  let n = 0, before; const seen = new Set()
  do { const r = (await s.list({ svc: 'memo', ...(before && { before: String(before) }) })).body; r.records.forEach((x) => seen.add(x.id)); n += r.records.length; before = r.next } while (before)
  assert.equal(n, 1700); assert.equal(seen.size, 1700)
  assert.equal((await s.list({ svc: ['a'] })).code, 400)
})

test('record: 보기는 관리자만, 관리자 화면에서만', async () => {
  const s = setup()
  await s.visit('david', 'memo')
  assert.equal((await s.list({}, 'david')).code, 403)
  assert.equal((await s.list({}, null)).code, 401)
  assert.equal((await s.list({}, 'expired')).code, 401)
  const r = await s.call('GET', 'https://memo.eunupark.com', 'boss')
  assert.equal(r.code, 403); assert.equal(r.headers['access-control-allow-origin'], undefined); assert.equal(r.body.records, undefined)
  assert.equal((await s.list({ uid: 'a/b' })).code, 400)
  assert.equal((await s.list({ uid: ['a'] })).code, 400)
  assert.equal((await s.list({ before: 'x' })).code, 400)
})

test('record: 남기기는 로그인한 사람만, 우리 서비스에서만', async () => {
  const s = setup()
  assert.equal((await s.visit(null, 'memo')).code, 401)
  assert.equal((await s.visit('expired', 'memo')).code, 401)
  assert.equal((await s.call('POST', 'https://evil.com', 'david')).code, 403)
  assert.equal((await s.call('POST', null, 'david')).code, 403)
  assert.equal((await s.call('POST', ADMIN, 'boss')).body.ok, false)
  assert.equal((await s.call('PUT', ADMIN, 'boss')).code, 405)
  assert.equal(s.db.docs.size, 0)
  assert.equal((await setup({ fail: true }).visit('david', 'memo')).code, 500)
})
