import test from 'node:test'
import assert from 'node:assert/strict'
import { adminAuth, ServerConfigError } from '../lib/admin.js'
import sessionLogin from '../api/sessionLogin.js'

const KEYS = ['FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_WEB_CONFIG']
function withEnv(env, fn) {
  const prev = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]))
  for (const k of KEYS) delete process.env[k]
  Object.assign(process.env, env)
  try { return fn() } finally {
    for (const k of KEYS) prev[k] === undefined ? delete process.env[k] : (process.env[k] = prev[k])
  }
}
const code = (env) => withEnv(env, () => { try { adminAuth(); return 'no-error' } catch (e) { return e instanceof ServerConfigError ? e.code : `other:${e.message}` } })
const sa = (o) => JSON.stringify({ project_id: 'p1', client_email: 'a@p1.iam.gserviceaccount.com', private_key: 'x', ...o })

test('서비스 계정 설정 오류를 구분해서 알려준다', () => {
  assert.equal(code({}), 'service_account_missing')
  assert.equal(code({ FIREBASE_SERVICE_ACCOUNT: 'not json' }), 'service_account_unparsable')
  assert.equal(code({ FIREBASE_SERVICE_ACCOUNT: '{"a":1}' }), 'service_account_incomplete')
  assert.equal(
    code({ FIREBASE_SERVICE_ACCOUNT: sa(), FIREBASE_WEB_CONFIG: JSON.stringify({ projectId: 'other' }) }),
    'service_account_project_mismatch',
  )
})

test('sessionLogin: 서비스 계정이 없으면 invalid_token 이 아니라 설정 오류 코드', async () => {
  await withEnv({}, async () => {
    const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b; return this } }
    await sessionLogin({ method: 'POST', headers: { origin: 'https://auth.eunupark.com' }, body: { idToken: 'x'.repeat(30) } }, res)
    assert.equal(res.code, 500)
    assert.equal(res.body.error, 'service_account_missing')
  })
})
