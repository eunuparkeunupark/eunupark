// Storage 규칙 테스트 (에뮬레이터): firebase/storage.rules + 그 규칙 위에서 진짜 apps/studio/api/cloud.js 가 도는지
import test, { after, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { ref, uploadBytes, getBytes, deleteObject, listAll } from 'firebase/storage'

const BUCKET = 'demo-wae.appspot.com', URL_ = 'http://127.0.0.1:9199', ME = 'tcoaep@gmail.com'
let env
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-wae', storage: { rules: readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9199 } })
})
after(async () => { await env?.cleanup() })
beforeEach(async () => { await env.clearStorage() })
const sso = { sso_email: ME, sso_email_verified: true }
const at = (uid, claims, path) => ref(env.authenticatedContext(uid, claims).storage(`gs://${BUCKET}`), path)
const bytes = (n) => new Uint8Array(n).fill(7)

const lib = 'music/a/pack1234/0', put = () => env.withSecurityRulesDisabled((c) => uploadBytes(ref(c.storage(`gs://${BUCKET}`), lib), bytes(9)))

test('storage: 관리자만 공식 소리를 올리고 지운다', async () => {
  await assertSucceeds(uploadBytes(at('a', sso, lib), bytes(9)))
  await assertSucceeds(uploadBytes(at('a', { email: ME, email_verified: true }, lib), bytes(9)))
  await assertFails(uploadBytes(at('a', sso, 'other/a'), bytes(9)))
  await assertFails(uploadBytes(at('a', sso, 'music/a/pack1234/1'), bytes(5 * 1024 * 1024 + 1)))
  for (const claims of [{}, { sso_email: 'x@x.com', sso_email_verified: true }, { sso_email: ME, sso_email_verified: false }, { sso_email: ME }, { email: ME, email_verified: false }, { ...sso, blocked: 9e15 }, { ...sso, guest: true }]) {
    await assertFails(uploadBytes(at('b', claims, 'music/b/pack1234/0'), bytes(9)))
    await assertFails(deleteObject(at('b', claims, lib)))
  }
  await assertSucceeds(deleteObject(at('a', sso, lib)))
})
test('storage: 회원은 모두 듣고, 손님·익명·정지·로그인 안 함은 못 듣는다', async () => {
  await put()
  for (const claims of [sso, {}, { sso_email: 'x@x.com', sso_email_verified: true }]) {
    await assertSucceeds(getBytes(at('b', claims, lib)))
    await assertSucceeds(listAll(at('b', claims, 'music')))
  }
  for (const claims of [{ guest: true }, { blocked: 9e15 }, { firebase: { sign_in_provider: 'anonymous' } }]) {
    await assertFails(getBytes(at('b', claims, lib)))
    await assertFails(listAll(at('b', claims, 'music')))
  }
  await assertFails(getBytes(ref(env.unauthenticatedContext().storage(`gs://${BUCKET}`), lib)))
})

test('Music Cloud API 가 이 규칙 위에서 올리고·읽고·지운다', async () => {
  process.env.FIREBASE_STORAGE_URL = URL_; process.env.FIREBASE_STORAGE_BUCKET = BUCKET; process.env.ALLOWED_EMAILS = ME
  const api = createRequire(import.meta.url)('../../apps/studio/api/cloud.js'), real = globalThis.fetch
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000)
  const token = (uid, claims) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/demo-wae', aud: 'demo-wae', sub: uid, user_id: uid, iat: now, exp: now + 3600, firebase: { sign_in_provider: 'custom', identities: {} }, ...claims })}.`
  globalThis.fetch = (u, o) => (String(u).includes('identitytoolkit') ? Promise.resolve(Response.json({ users: [{ localId: JSON.parse(Buffer.from(JSON.parse(o.body).idToken.split('.')[1], 'base64url')).sub }] })) : real(u, o))
  const call = async (method, query, body, who = token('u1', sso)) => {
    const out = { status: 200 }, res = { setHeader() {}, status(s) { out.status = s; return res }, json(j) { out.body = j }, send(b) { out.body = b } }
    await api({ method, query, body, headers: { authorization: `Bearer ${who}` } }, res); return out
  }
  try {
    const P = 'abcdefgh12345678', data = Buffer.from(Array.from({ length: 4000000 }, (_, i) => (i * 31 + (i >> 8)) & 255)), row = (o, p = P) => ({ n: `KICK - 킥 ${o}.wav`, d: 'KICK', p, o, c: 10, s: 20, m: 8 })
    assert.deepEqual((await call('GET', {})).body.files, [])
    assert.equal((await call('POST', { pack: P, n: '0' }, data)).status, 200)
    assert.equal((await call('POST', { pack: P, n: '1' }, Buffer.from('tail'))).status, 200)
    assert.ok((await call('GET', { by: 'u1', pack: P, n: '0', a: '0', b: '4000000' })).body.equals(data))
    assert.ok((await call('GET', { by: 'u1', pack: P, n: '0', a: '1000', b: '2500' })).body.equals(data.subarray(1000, 2500)))
    assert.equal((await call('GET', { by: 'u1', pack: P, n: '7', a: '0', b: '1' })).status, 404)
    assert.equal((await call('POST', {}, { action: 'add', files: [row(0), row(10)] })).body.files.length, 2)
    assert.equal((await call('POST', {}, { action: 'add', files: [row(10), row(20), row(0, 'secondpack')] })).body.files.length, 4)
    assert.deepEqual((await call('GET', {})).body.files.find((f) => f.p === P && f.o === 20), { ...row(20), u: 'u1' })
    const fan = token('u2', { sso_email: 'x@x.com', sso_email_verified: true }), seen = await call('GET', {}, null, fan)
    assert.deepEqual([seen.body.files.length, seen.body.admin], [4, false], '다른 회원에게도 보임')
    assert.ok((await call('GET', { by: 'u1', pack: P, n: '0', a: '0', b: '9' }, null, fan)).body.equals(data.subarray(0, 9)))
    assert.equal((await call('POST', {}, { action: 'del', files: [{ u: 'u1', p: P, o: 0 }] }, fan)).status, 403)
    assert.equal((await call('GET', {}, null, token('u3', { guest: true }))).status, 403, '손님은 안 됨')
    assert.deepEqual((await call('POST', {}, { action: 'del', files: [row(0), row(10), row(20)].map((f) => ({ ...f, u: 'u1' })) })).body.files, [{ ...row(0, 'secondpack'), u: 'u1' }])
    assert.equal((await call('GET', { by: 'u1', pack: P, n: '0', a: '0', b: '1' })).status, 404, '조각까지 지워짐')
    // 규칙이 막으면(게시 전과 같은 상태) 이유를 알려 준다
    process.env.ALLOWED_EMAILS = ME; const r = await call('GET', {}, null, token('u1', { ...sso, blocked: 9e15 }))
    assert.equal(r.status, 503); assert.match(r.body.error, /rules/)
  } finally { globalThis.fetch = real }
})
