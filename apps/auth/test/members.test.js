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
  assert.equal(b.name, 'B'); assert.equal(b.loginCount, 3); assert.deepEqual(b.services, ['memo.eunupark.com'])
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
  assert.equal(serviceFromReturn('https://whymemo.eunupark.com/x?y'), 'memo.eunupark.com')
  assert.equal(serviceFromReturn('https://memo.eunupark.com/'), 'memo.eunupark.com')
  assert.equal(serviceFromReturn('https://whyhot.eunupark.com/'), 'whyhot.eunupark.com')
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

// ---- 관리자 기본값 · 정지/밴
import { activeBlock, allAdminEmails, isAdminClaims, memberStatusHandler, parseStatusInput, getBlock, DEFAULT_ADMINS } from '../lib/members.js'
const WHY = 'https://eunupark.com'

test('관리자: tcoaep@gmail.com 은 환경변수 없이도 관리자, 환경변수로 더 추가', () => {
  assert.deepEqual(DEFAULT_ADMINS, ['tcoaep@gmail.com'])
  assert.deepEqual(allAdminEmails(''), ['tcoaep@gmail.com'])
  assert.deepEqual(allAdminEmails('A@x.com, tcoaep@gmail.com'), ['tcoaep@gmail.com', 'a@x.com'])
  assert.equal(isAdminClaims({ email: 'TCOAEP@gmail.com', email_verified: true }, allAdminEmails('')), true)
  assert.equal(isAdminClaims({ email: 'tcoaep@gmail.com', email_verified: false }, allAdminEmails('')), false)
  assert.equal(isAdminClaims({ email: 'x@x.com', email_verified: true }, allAdminEmails('')), false)
})

test('제한: 밴은 계속, 기간 정지는 until 까지만', () => {
  const now = 1000
  assert.equal(activeBlock(null, now), null)
  assert.equal(activeBlock({ status: null }, now), null)
  assert.deepEqual(activeBlock({ status: 'banned', reason: '스팸', until: 5 }, now), { status: 'banned', reason: '스팸', until: null })
  assert.deepEqual(activeBlock({ status: 'suspended', reason: 'r', until: 2000 }, now), { status: 'suspended', reason: 'r', until: 2000 })
  assert.equal(activeBlock({ status: 'suspended', reason: 'r', until: 999 }, now), null)
  assert.equal(activeBlock({ status: 'suspended', reason: 'r' }, now), null)
})

test('제한 입력 검증', () => {
  const now = 0
  assert.equal(parseStatusInput({ action: 'x', uid: 'u' }, now).error, 'bad_action')
  assert.equal(parseStatusInput({ action: 'ban', uid: '' }, now).error, 'bad_uid')
  assert.equal(parseStatusInput({ action: 'ban', uid: 'u', reason: '  ' }, now).error, 'reason_required')
  assert.equal(parseStatusInput({ action: 'ban', uid: 'u', reason: 'x'.repeat(301) }, now).error, 'reason_too_long')
  assert.equal(parseStatusInput({ action: 'suspend', uid: 'u', reason: 'r', hours: 0 }, now).error, 'bad_duration')
  assert.deepEqual(parseStatusInput({ action: 'suspend', uid: 'u', reason: ' r ', hours: 24 }, now), { uid: 'u', status: 'suspended', reason: 'r', until: 86400000 })
  assert.deepEqual(parseStatusInput({ action: 'ban', uid: 'u', reason: 'r' }, now), { uid: 'u', status: 'banned', reason: 'r', until: null })
  assert.deepEqual(parseStatusInput({ action: 'clear', uid: 'u' }, now), { uid: 'u', status: null, reason: '', until: null })
})

test('getBlock: wae_members 문서에서 읽는다', async () => {
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ status: 'banned', reason: 'r' }) }) }) }) }
  assert.deepEqual(await getBlock(db, 'u'), { status: 'banned', reason: 'r', until: null })
  const db2 = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) }
  assert.equal(await getBlock(db2, 'u'), null)
})

function statusDeps(over = {}) {
  const calls = { set: [], revoke: [], claims: [] }
  return {
    calls, homeOrigins: [WHY], adminEmails: ['boss@x.com'], now: () => 0,
    auth: () => ({
      verifySessionCookie: async () => over.claims ?? { uid: 'adm', email: 'boss@x.com', email_verified: true },
      getUser: async (uid) => { if (uid === 'ghost') { const e = new Error('x'); e.code = 'auth/user-not-found'; throw e } return { uid, email: uid === 'adm2' ? 'boss@x.com' : 'u@x.com', customClaims: over.customClaims } },
      setCustomUserClaims: async (uid, c) => void calls.claims.push([uid, c]),
      revokeRefreshTokens: async (uid) => void calls.revoke.push(uid),
    }),
    db: () => ({ collection: () => ({ doc: (id) => ({ set: async (d, o) => void calls.set.push([id, d, o]) }) }) }),
  }
}
async function run(deps, body, headers) {
  const m = mock({ method: 'POST', headers: headers ?? { origin: WHY, cookie: 'why_session=abc' } })
  m.req.body = body
  await memberStatusHandler(deps)(m.req, m.res)
  return m.res
}

test('memberStatus: 관리자가 정지 → 문서 기록 + 세션 폐기', async () => {
  const d = statusDeps()
  const res = await run(d, { uid: 'u1', action: 'suspend', reason: '도배', hours: 24 })
  assert.equal(res.code, 200)
  assert.equal(res.body.status, 'suspended'); assert.equal(res.body.until, 86400000)
  assert.equal(d.calls.set[0][0], 'u1'); assert.equal(d.calls.set[0][1].reason, '도배'); assert.deepEqual(d.calls.revoke, ['u1'])
  assert.equal(res.headers['access-control-allow-origin'], WHY)
  assert.deepEqual(d.calls.claims, [['u1', { blocked: 86400000 }]], '규칙이 보는 blocked 클레임')
})

test('memberStatus: 밴은 먼 시각의 blocked 클레임, 해제하면 그 클레임만 뺀다', async () => {
  const ban = statusDeps({ customClaims: { x: 1 } })
  await run(ban, { uid: 'u1', action: 'ban', reason: 'r' })
  assert.deepEqual(ban.calls.claims, [['u1', { x: 1, blocked: 4102444800000 }]])
  const clear = statusDeps({ customClaims: { x: 1, blocked: 5 } })
  await run(clear, { uid: 'u1', action: 'clear' })
  assert.deepEqual(clear.calls.claims, [['u1', { x: 1 }]])
})

test('memberStatus: 해제는 세션을 폐기하지 않는다', async () => {
  const d = statusDeps()
  const res = await run(d, { uid: 'u1', action: 'clear' })
  assert.equal(res.code, 200); assert.equal(d.calls.set[0][1].status, null); assert.deepEqual(d.calls.revoke, [])
})

test('memberStatus: 관리자 아님/로그인 없음/잘못된 origin/자기 자신/다른 관리자/없는 사용자', async () => {
  assert.equal((await run(statusDeps({ claims: { uid: 'x', email: 'x@x.com', email_verified: true } }), { uid: 'u1', action: 'ban', reason: 'r' })).code, 403)
  assert.equal((await run(statusDeps(), { uid: 'u1', action: 'ban', reason: 'r' }, { origin: WHY })).code, 401)
  assert.equal((await run(statusDeps(), { uid: 'u1', action: 'ban', reason: 'r' }, { origin: 'https://whymemo.eunupark.com', cookie: 'why_session=a' })).code, 403)
  assert.equal((await run(statusDeps(), { uid: 'adm', action: 'ban', reason: 'r' })).body.error, 'cannot_target_self')
  assert.equal((await run(statusDeps(), { uid: 'adm2', action: 'ban', reason: 'r' })).body.error, 'cannot_target_admin')
  assert.equal((await run(statusDeps(), { uid: 'ghost', action: 'ban', reason: 'r' })).code, 404)
  assert.equal((await run(statusDeps(), { uid: 'u1', action: 'ban', reason: '' })).code, 400)
})
