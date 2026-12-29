// 세션 쿠키 갱신(lib/renew.js): 언제 갱신하는지, 갱신된 쿠키에서도 이메일·관리자가 유지되는지
import test from 'node:test'
import assert from 'node:assert/strict'
import { profileOf, renewCookie, shouldRenew } from '../lib/renew.js'
import { SESSION_MS } from '../lib/config.js'
import { isAdminClaims } from '../lib/members.js'

const DAY = 86400, now = 1_800_000_000_000, sec = now / 1000

test('하루가 지난 쿠키만, 처음 로그인부터 1년까지만 갱신', () => {
  assert.equal(shouldRenew({ iat: sec - 3600, auth_time: sec - 3600 }, now), false)
  assert.equal(shouldRenew({ iat: sec - 2 * DAY, auth_time: sec - 2 * DAY }, now), true)
  assert.equal(shouldRenew({ iat: sec - 2 * DAY, auth_time: sec - 2 * DAY, sso_at: sec - 366 * DAY }, now), false)
  assert.equal(shouldRenew({}, now), false)
  assert.ok(SESSION_MS <= 14 * DAY * 1000) // Firebase 상한
})

test('갱신: 커스텀 토큰 → ID 토큰 → 세션 쿠키, 처음 로그인 시각과 프로필을 이어 싣는다', async () => {
  const made = []
  const auth = { createCustomToken: async (u, c) => { made.push([u, c]); return 'CT' }, createSessionCookie: async (t, o) => `${t}:${o.expiresIn}` }
  const claims = { uid: 'u1', email: 'A@x.com', email_verified: true, name: 'Kim', picture: 'https://p/x', auth_time: 100, iat: 100 }
  let sent
  const fetchFn = async (url, o) => { sent = { url, body: JSON.parse(o.body) }; return { ok: true, json: async () => ({ idToken: 'ID' }) } }
  const out = await renewCookie(auth, claims, { env: { FIREBASE_WEB_CONFIG: '{"apiKey":"K"}' }, fetchFn })
  assert.equal(out, `ID:${SESSION_MS}`)
  assert.match(sent.url, /signInWithCustomToken\?key=K$/)
  assert.equal(sent.body.token, 'CT')
  assert.deepEqual(made[0], ['u1', { sso_email: 'a@x.com', sso_email_verified: true, sso_at: 100, sso_name: 'Kim', sso_picture: 'https://p/x' }])
  // 갱신된 쿠키(이메일이 sso_* 에만 있음)로도 같은 사람
  const next = { uid: 'u1', ...made[0][1] }
  assert.deepEqual(profileOf(next), { email: 'a@x.com', email_verified: true, name: 'Kim', picture: 'https://p/x' })
  assert.equal(isAdminClaims(next, ['a@x.com']), true)
  assert.equal(isAdminClaims({ ...next, sso_email_verified: false }, ['a@x.com']), false)
  assert.equal(isAdminClaims({ email: 'b@x.com', email_verified: false, sso_email: 'a@x.com', sso_email_verified: true }, ['a@x.com']), false)
})

test('갱신에 실패하면 null (지금 로그인은 그대로)', async () => {
  const auth = { createCustomToken: async () => 'CT', createSessionCookie: async () => 'C' }
  const err = console.error; console.error = () => {}
  try {
    assert.equal(await renewCookie(auth, { uid: 'u' }, { env: {} }), null)
    assert.equal(await renewCookie(auth, { uid: 'u' }, { env: { FIREBASE_WEB_CONFIG: '{"apiKey":"K"}' }, fetchFn: async () => ({ ok: false, status: 403, json: async () => ({}) }) }), null)
  } finally { console.error = err }
})
