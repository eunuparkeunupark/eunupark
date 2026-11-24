import test from 'node:test'
import assert from 'node:assert/strict'
import { membersHandler, mergeMember, parseAdminEmails, serviceFromReturn, recordLogin, MEMBERS } from '../lib/members.js'

function mock({ method = 'GET', headers = {} } = {}) {
  const res = {
    code: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.code = c; return this },
    json(b) { this.body = b; return this },
    end() { return this },
  }
  return { req: { method, headers }, res }
}
const HOME = 'https://eunupark.com'
const USERS = [
  { uid: 'a', email: 'a@x.com', displayName: 'A', providerData: [{ providerId: 'google.com' }], metadata: { creationTime: 'Mon, 01 Jan 2026 00:00:00 GMT', lastSignInTime: 'Tue, 02 Jan 2026 00:00:00 GMT' } },
  { uid: 'b', email: 'b@x.com', displayName: null, providerData: [], metadata: { creationTime: 'Wed, 01 Apr 2026 00:00:00 GMT' } },
]
function deps({ claims = { uid: 'adm', email: 'Boss@x.com', email_verified: true }, admins = ['boss@x.com'], verifyFails = false, pages } = {}) {
  const calls = { listUsers: 0 }
  const pageList = pages ?? [{ users: USERS }]
  return {
    calls,
    homeOrigins: [HOME],
    adminEmails: admins,
    auth: () => ({
      verifySessionCookie: async (c, revoked) => { assert.equal(revoked, true); if (verifyFails) throw new Error('x'); return claims },
      listUsers: async () => pageList[calls.listUsers++],
    }),
    db: () => ({ collection: (n) => { assert.equal(n, MEMBERS); return { get: async () => ({ docs: [{ id: 'b', data: () => ({ name: 'B', loginCount: 3, services: ['whymemo.eunupark.com'], lastLoginAt: { toDate: () => new Date('2026-05-01T00:00:00Z') } }) }] }) } } }),
  }
}
const withCookie = { origin: HOME, cookie: 'why_session=abc' }

test('members: 관리자면 Auth 사용자 + 기록을 합쳐 최신 가입순으로', async () => {
  const { req, res } = mock({ headers: withCookie })
  await membersHandler(deps())(req, res)
  assert.equal(res.code, 200)
  assert.equal(res.body.total, 2)
  assert.deepEqual(res.body.members.map((m) => m.uid), ['b', 'a'])
  const b = res.body.members[0]
  assert.equal(b.name, 'B'); assert.equal(b.loginCount, 3); assert.deepEqual(b.services, ['whymemo.eunupark.com'])
  assert.equal(b.lastLoginAt, '2026-05-01T00:00:00.000Z')
  const a = res.body.members[1]
  assert.equal(a.lastLoginAt, '2026-01-02T00:00:00.000Z') // 기록이 없으면 Auth 의 마지막 로그인
  assert.deepEqual(a.providers, ['google.com'])
  assert.equal(res.headers['access-control-allow-origin'], HOME)
  assert.equal(res.headers['cache-control'], 'no-store')
})

test('members: 여러 페이지(1000명 초과)도 모두', async () => {
  const d = deps({ pages: [{ users: [USERS[0]], pageToken: 't' }, { users: [USERS[1]] }] })
  const { req, res } = mock({ headers: withCookie })
  await membersHandler(d)(req, res)
  assert.equal(res.body.total, 2); assert.equal(d.calls.listUsers, 2)
})

test('members: 쿠키 없음/무효 → 401', async () => {
  let m = mock({ headers: { origin: HOME } }); await membersHandler(deps())(m.req, m.res); assert.equal(m.res.code, 401)
  m = mock({ headers: withCookie }); await membersHandler(deps({ verifyFails: true }))(m.req, m.res); assert.equal(m.res.code, 401)
})

test('members: 관리자가 아니거나 이메일 미인증이거나 ADMIN_EMAILS 미설정 → 403, 목록 조회 안 함', async () => {
  for (const [d, err] of [
    [deps({ claims: { uid: 'u', email: 'other@x.com', email_verified: true } }), 'not_admin'],
    [deps({ claims: { uid: 'u', email: 'boss@x.com', email_verified: false } }), 'not_admin'],
    [deps({ admins: [] }), 'admin_not_configured'],
  ]) {
    const { req, res } = mock({ headers: withCookie })
    await membersHandler(d)(req, res)
    assert.equal(res.code, 403); assert.equal(res.body.error, err); assert.equal(d.calls.listUsers, 0)
  }
})

test('members: 메인 외 Origin(다른 서브도메인 앱 포함) → 403 + CORS 헤더 없음', async () => {
  for (const origin of ['https://whymemo.eunupark.com', 'https://evil.com', 'https://eunupark.com.evil.com']) {
    const d = deps(); const { req, res } = mock({ headers: { ...withCookie, origin } })
    await membersHandler(d)(req, res)
    assert.equal(res.code, 403); assert.equal(res.headers['access-control-allow-origin'], undefined); assert.equal(d.calls.listUsers, 0)
  }
})

test('members: OPTIONS / 다른 메서드', async () => {
  let m = mock({ method: 'OPTIONS', headers: { origin: HOME } }); await membersHandler(deps())(m.req, m.res); assert.equal(m.res.code, 204)
  m = mock({ method: 'POST', headers: withCookie }); await membersHandler(deps())(m.req, m.res); assert.equal(m.res.code, 405)
})

test('parseAdminEmails / serviceFromReturn / mergeMember', () => {
  assert.deepEqual(parseAdminEmails(' A@x.com, bad, b@y.co '), ['a@x.com', 'b@y.co'])
  assert.deepEqual(parseAdminEmails(undefined), [])
  assert.equal(serviceFromReturn('https://whymemo.eunupark.com/x?y'), 'whymemo.eunupark.com')
  assert.equal(serviceFromReturn('https://eunupark.com/'), 'eunupark.com')
  assert.equal(serviceFromReturn('https://evil.com/'), null)
  assert.equal(serviceFromReturn(undefined), null)
  assert.equal(mergeMember({ uid: 'z', metadata: {} }, null).loginCount, 0)
})

test('recordLogin: merge 로 기록, 서비스는 *.eunupark.com 일 때만', async () => {
  const writes = []
  const db = { collection: (n) => ({ doc: (id) => ({ set: async (data, opt) => writes.push({ n, id, data, opt }) }) }) }
  await recordLogin(db, { uid: 'u1', email: 'e@x.com', name: 'N', firebase: { sign_in_provider: 'google.com' } }, 'https://whyhot.eunupark.com/')
  await recordLogin(db, { uid: 'u1' }, 'https://evil.com/')
  assert.equal(writes[0].n, MEMBERS); assert.equal(writes[0].id, 'u1'); assert.deepEqual(writes[0].opt, { merge: true })
  assert.equal(writes[0].data.email, 'e@x.com'); assert.equal(writes[0].data.provider, 'google.com')
  assert.ok(writes[0].data.services); assert.equal(writes[1].data.services, undefined)
})
