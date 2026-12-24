// Firebase 호출 이전에 결정되는 경로(메서드·Origin·CORS·쿠키)만 검증한다. 실제 토큰 검증은 통합 테스트 대상.
import test from 'node:test'
import assert from 'node:assert/strict'
import sessionLogin from '../api/sessionLogin.js'
import session from '../api/session.js'
import logout from '../api/logout.js'
import config from '../api/config.js'
import guest from '../api/guest.js'
import { readCookie, sessionCookie, clearCookie, applyCors } from '../lib/http.js'

function mock({ method = 'GET', headers = {}, body, query } = {}) {
  const res = {
    code: 200, headers: {}, body: undefined, ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.code = c; return this },
    json(b) { this.body = b; this.ended = true; return this },
    end() { this.ended = true; return this },
  }
  return { req: { method, headers, body, query }, res }
}

test('sessionLogin: POST 가 아니면 405', async () => {
  const { req, res } = mock({ method: 'GET' })
  await sessionLogin(req, res)
  assert.equal(res.code, 405)
})

test('sessionLogin: Origin 이 auth origin 이 아니면 403 (형제 서브도메인 포함)', async () => {
  for (const origin of [undefined, 'https://evil.com', 'https://whymemo.eunupark.com', 'https://auth.eunupark.com.evil.com']) {
    const { req, res } = mock({ method: 'POST', headers: origin ? { origin } : {}, body: { idToken: 'x'.repeat(30) } })
    await sessionLogin(req, res)
    assert.equal(res.code, 403, String(origin))
    assert.equal(res.headers['set-cookie'], undefined)
  }
})

test('sessionLogin: auth origin 이어도 idToken 형식이 틀리면 400', async () => {
  const { req, res } = mock({ method: 'POST', headers: { origin: 'https://auth.eunupark.com' }, body: { idToken: 'short' } })
  await sessionLogin(req, res)
  assert.equal(res.code, 400)
})

test('session: 허용 Origin 이면 CORS 헤더(credentials) 부여', async () => {
  const { req, res } = mock({ headers: { origin: 'https://whymemo.eunupark.com' } })
  await session(req, res)
  assert.equal(res.code, 200)
  assert.deepEqual(res.body, { user: null }) // 쿠키 없음
  assert.equal(res.headers['access-control-allow-origin'], 'https://whymemo.eunupark.com')
  assert.equal(res.headers['access-control-allow-credentials'], 'true')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.headers['vary'], 'Origin')
})

test('session: 허용되지 않은 Origin 은 403 + CORS 헤더 없음', async () => {
  for (const origin of ['https://evil.com', 'https://eunupark.com.evil.com', 'null']) {
    const { req, res } = mock({ headers: { origin } })
    await session(req, res)
    assert.equal(res.code, 403, origin)
    assert.equal(res.headers['access-control-allow-origin'], undefined)
  }
})

test('session: preflight(OPTIONS)', async () => {
  const ok = mock({ method: 'OPTIONS', headers: { origin: 'https://a.eunupark.com' } })
  await session(ok.req, ok.res)
  assert.equal(ok.res.code, 204)
  const bad = mock({ method: 'OPTIONS', headers: { origin: 'https://evil.com' } })
  await session(bad.req, bad.res)
  assert.equal(bad.res.code, 403)
})

test('logout: Origin 없는 POST / 외부 Origin 은 거부', async () => {
  for (const headers of [{}, { origin: 'https://evil.com' }]) {
    const { req, res } = mock({ method: 'POST', headers, body: {} })
    await logout(req, res)
    assert.equal(res.code, 403)
    assert.equal(res.headers['set-cookie'], undefined)
  }
})

test('logout: 허용 Origin 이면 쿠키 삭제', async () => {
  const { req, res } = mock({ method: 'POST', headers: { origin: 'https://a.eunupark.com' }, body: {} })
  await logout(req, res)
  assert.equal(res.code, 200)
  assert.match(res.headers['set-cookie'], /^why_session=; Path=\/; Max-Age=0; HttpOnly; Secure; SameSite=Lax; Domain=\.eunupark\.com$/)
})

test('쿠키 속성: HttpOnly·Secure·Lax·Domain', () => {
  const c = sessionCookie('abc.def', 432000)
  for (const a of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Domain=.eunupark.com', 'Path=/', 'Max-Age=432000']) {
    assert.ok(c.includes(a), a)
  }
  assert.ok(clearCookie().includes('Max-Age=0'))
})

test('readCookie: 여러 쿠키·인코딩', () => {
  assert.equal(readCookie({ headers: { cookie: 'a=1; why_session=x%2By; b=2' } }), 'x+y')
  assert.equal(readCookie({ headers: { cookie: 'a=1' } }), null)
  assert.equal(readCookie({ headers: {} }), null)
  assert.equal(readCookie({ headers: { cookie: 'xwhy_session=bad' } }), null)
})

test('applyCors: Origin 없는 same-origin 요청은 통과', () => {
  const { req, res } = mock()
  assert.equal(applyCors(req, res, 'GET'), true)
  assert.equal(res.headers['access-control-allow-origin'], undefined)
})

test('config: 허용 Origin 에만 CORS 헤더, 설정이 없으면 500', () => {
  const prev = process.env.FIREBASE_WEB_CONFIG
  try {
    process.env.FIREBASE_WEB_CONFIG = JSON.stringify({ apiKey: 'k', authDomain: 'a.firebaseapp.com', projectId: 'p' })
    const ok = mock({ headers: { origin: 'https://whymemo.eunupark.com' } })
    config(ok.req, ok.res)
    assert.equal(ok.res.code, 200)
    assert.equal(ok.res.body.projectId, 'p')
    assert.equal(ok.res.headers['access-control-allow-origin'], 'https://whymemo.eunupark.com')

    const evil = mock({ headers: { origin: 'https://evil.com' } })
    config(evil.req, evil.res)
    assert.equal(evil.res.headers['access-control-allow-origin'], undefined)

    delete process.env.FIREBASE_WEB_CONFIG
    const none = mock()
    config(none.req, none.res)
    assert.equal(none.res.code, 500)
  } finally {
    if (prev === undefined) delete process.env.FIREBASE_WEB_CONFIG
    else process.env.FIREBASE_WEB_CONFIG = prev
  }
})

test('guest: world.eunupark.com 이 아닌 Origin 은 403(다른 서비스는 손님을 받지 않음)', async () => {
  for (const origin of [undefined, 'https://evil.com', 'https://memo.eunupark.com', 'https://world.eunupark.com.evil.com', 'https://lightworld.eunupark.com.evil.com', 'https://xlightworld.eunupark.com', 'https://chill.eunupark.com.evil.com', 'https://xchill.eunupark.com']) {
    const { req, res } = mock({ method: 'POST', headers: origin ? { origin } : {} })
    await guest(req, res)
    assert.equal(res.code, 403, String(origin))
    assert.equal(res.body?.customToken, undefined)
  }
})

test('guest: world·lightworld·chill Origin 은 CORS 허용', async () => {
  for (const origin of ['https://world.eunupark.com', 'https://lightworld.eunupark.com', 'https://chill.eunupark.com']) {
    const { req, res } = mock({ method: 'OPTIONS', headers: { origin } })
    await guest(req, res)
    assert.equal(res.code, 204, origin)
  }
})

test('guest: POST 가 아니면 405', async () => {
  const { req, res } = mock({ method: 'GET', headers: { origin: 'https://world.eunupark.com' } })
  await guest(req, res)
  assert.equal(res.code, 405)
})
