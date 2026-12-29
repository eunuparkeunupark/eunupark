// 규칙 파일에 있는 컬렉션이 계정 삭제 표에서 빠지지 않았는지. 실제로 지워지는지는 firebase/test/delete.test.js(에뮬레이터).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BY_FIELD, BY_ID, BY_PREFIX, KEEP, SPECIAL, GUEST_BY_FIELD, GUEST_BY_ID, GUEST_BY_PREFIX, handleDelete, handleGuestDelete } from '../lib/deleteAccount.js'

test('firestore.rules 의 모든 컬렉션을 지우거나 남기는 이유가 있다', () => {
  const rules = readFileSync(new URL('../../../firebase/firestore.rules', import.meta.url), 'utf8')
  const all = new Set([...rules.matchAll(/^ {4}match \/([A-Za-z_]+)\//gm)].map((m) => m[1]))
  const known = new Set([...BY_ID, ...BY_FIELD.map((x) => x[0]), ...BY_PREFIX, ...SPECIAL, ...Object.keys(KEEP)])
  assert.ok(all.size > 40)
  assert.deepEqual([...all].filter((c) => !known.has(c)), [])
})

test('계정 삭제: 메인 화면이 아닌 Origin·확인 없음·로그인 안 함·관리자·정지는 거부, 본인은 데이터 → 계정 순으로', async () => {
  const run = async ({ origin = 'https://eunupark.com', body = { delete: true, confirm: 'DELETE' }, cookie = 'why_session=x', claims = { uid: 'u1' }, member = {} } = {}) => {
    const calls = []
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b } }
    const empty = { docs: [], size: 0, empty: true, exists: false, get: () => undefined }
    const ref = (p) => ({ path: p, get: async () => (p === 'wae_members/u1' ? { exists: true, data: () => member } : empty), delete: async () => calls.push('del ' + p), collection: (c) => col(`${p}/${c}`) })
    const col = (p) => { const q = { doc: (id) => ref(`${p}/${id}`), get: async () => empty, listDocuments: async () => [] }; for (const k of ['where', 'orderBy', 'startAt', 'endAt', 'limit']) q[k] = () => q; return q }
    const db = { collection: col, recursiveDelete: async (r) => calls.push('wipe ' + r.path) }
    const auth = { verifySessionCookie: async () => claims, deleteUser: async (u) => calls.push('user ' + u) }
    await handleDelete({ headers: { origin, cookie }, body }, res, { auth: () => auth, db: () => db, adminEmails: ['a@x.com'], origins: ['https://eunupark.com'] })
    return { code: res.code, body: res.body, calls, cookie: res.headers['Set-Cookie'] }
  }
  assert.equal((await run({ origin: 'https://memo.eunupark.com' })).code, 403)
  assert.equal((await run({ body: { delete: true } })).code, 400)
  assert.equal((await run({ cookie: '' })).code, 401)
  const admin = await run({ claims: { uid: 'u1', email: 'a@x.com', email_verified: true } })
  assert.deepEqual([admin.code, admin.body.error, admin.calls.length], [403, 'admin_account', 0])
  const banned = await run({ member: { status: 'banned' } })
  assert.deepEqual([banned.code, banned.body.error, banned.calls.length], [403, 'blocked', 0])
  const ok = await run()
  assert.equal(ok.code, 200)
  assert.ok(ok.calls.includes('wipe users/u1') && ok.calls.includes('wipe pin_users/u1'))
  assert.deepEqual(ok.calls.slice(-2), ['del wae_members/u1', 'user u1'])
  assert.match(ok.cookie, /Max-Age=0/)
})

test('손님 삭제 표: chill_ 컬렉션이 빠지지 않는다(회원용 표와 비교)', () => {
  const names = (a, b, c) => new Set([...a, ...b.map((x) => x[0]), ...c].filter((x) => x.startsWith('chill_')))
  assert.deepEqual([...names(GUEST_BY_ID, GUEST_BY_FIELD, GUEST_BY_PREFIX)].sort(), [...names(BY_ID, BY_FIELD, BY_PREFIX)].sort())
})

test('손님 삭제: 확인 글자·토큰이 있어야 하고, 회원 계정은 지울 수 없다', async () => {
  const run = async (body, claims) => {
    const calls = []
    const res = { headers: {}, setHeader() {}, status(c) { this.code = c; return this }, json(b) { this.body = b } }
    const empty = { docs: [], size: 0, exists: false }
    const col = (p) => { const q = { doc: (id) => ({ path: `${p}/${id}`, get: async () => empty }), get: async () => empty }; for (const k of ['where', 'orderBy', 'startAt', 'endAt', 'limit']) q[k] = () => q; return q }
    const db = { collection: col, recursiveDelete: async (r) => calls.push('wipe ' + r.path) }
    const auth = { verifyIdToken: async () => { if (!claims) throw new Error('bad'); return claims }, deleteUser: async (u) => calls.push('user ' + u) }
    await handleGuestDelete({ headers: {}, body }, res, { auth: () => auth, db: () => db })
    return { code: res.code, error: res.body.error, calls }
  }
  const idToken = 'x'.repeat(40), all = { delete: true, confirm: 'DELETE', idToken }
  assert.equal((await run({ delete: true, idToken }, { uid: 'guest_a' })).code, 400)
  assert.equal((await run({ delete: true, confirm: 'DELETE' }, { uid: 'guest_a' })).code, 400)
  assert.equal((await run(all, null)).code, 401)
  assert.deepEqual(await run(all, { uid: 'u1', firebase: { sign_in_provider: 'custom' } }), { code: 403, error: 'not_guest', calls: [] })
  const ok = await run(all, { uid: 'guest_a' })
  assert.equal(ok.code, 200)
  assert.ok(ok.calls.includes('wipe chill_users/guest_a'))
  assert.equal(ok.calls.at(-1), 'user guest_a')
  assert.equal((await run(all, { uid: 'Anon1', firebase: { sign_in_provider: 'anonymous' } })).code, 200)
})
