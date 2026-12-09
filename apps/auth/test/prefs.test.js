import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanPrefs, langCookie, prefsHandler, readPrefs } from '../lib/prefs.js'

function mock({ method = 'POST', origin = 'https://memo.eunupark.com', cookie = 'why_session=c', body } = {}) {
  const headers = {}
  if (origin) headers.origin = origin
  if (cookie) headers.cookie = cookie
  const res = {
    code: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.code = c; return this },
    json(b) { this.body = b; return this },
    end() { return this },
  }
  return { req: { method, headers, body }, res }
}

function deps({ fail = false, badCookie = false } = {}) {
  const calls = []
  return {
    calls,
    auth: () => ({ verifySessionCookie: async () => { if (badCookie) throw new Error('x'); return { uid: 'u1' } } }),
    db: () => ({ collection: (c) => ({ doc: (id) => ({ set: async (d, o) => { if (fail) throw new Error('db'); calls.push([c, id, d, o]) } }) }) }),
  }
}

test('prefs: 언어는 en/ko 만', () => {
  assert.deepEqual(cleanPrefs({ lang: 'en' }), { lang: 'en' })
  assert.deepEqual(cleanPrefs({ lang: 'ja', theme: 'dark' }), {})
  assert.deepEqual(cleanPrefs(null), {})
})

test('prefs: 쿠키는 .eunupark.com 전체, JS 에서 읽을 수 있게(HttpOnly 아님)', () => {
  const c = langCookie('ko')
  assert.match(c, /^wae_lang=ko; Path=\/; Max-Age=31536000; Secure; SameSite=Lax; Domain=\.eunupark\.com$/)
})

test('prefs: 저장 → wae_prefs/{uid} + 쿠키', async () => {
  const d = deps(); const { req, res } = mock({ body: { lang: 'en' } })
  await prefsHandler(d)(req, res)
  assert.equal(res.code, 200)
  assert.equal(d.calls[0][0], 'wae_prefs'); assert.equal(d.calls[0][1], 'u1'); assert.equal(d.calls[0][2].lang, 'en')
  assert.match(res.headers['set-cookie'], /^wae_lang=en;/)
  assert.equal(res.headers['access-control-allow-origin'], 'https://memo.eunupark.com')
})

test('prefs: 잘못된 값 400, 로그인 없음 401, 외부 origin 403, GET 405, 저장 실패 500', async () => {
  const run = async (opts, d = deps()) => { const m = mock(opts); await prefsHandler(d)(m.req, m.res); return m.res }
  assert.equal((await run({ body: { lang: 'fr' } })).code, 400)
  assert.equal((await run({ body: { lang: 'en' }, cookie: null })).code, 401)
  assert.equal((await run({ body: { lang: 'en' } }, deps({ badCookie: true }))).code, 401)
  assert.equal((await run({ body: { lang: 'en' }, origin: 'https://evil.com' })).code, 403)
  assert.equal((await run({ body: { lang: 'en' }, origin: null })).code, 403)
  assert.equal((await run({ method: 'GET' })).code, 405)
  const r = await run({ body: { lang: 'en' } }, deps({ fail: true }))
  assert.equal(r.code, 500); assert.equal(r.headers['set-cookie'], undefined)
})

test('prefs: 읽기는 저장된 값 중 올바른 것만', async () => {
  const db = (data) => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: !!data, data: () => data }) }) }) })
  assert.deepEqual(await readPrefs(db({ lang: 'ko', updatedAt: 1 }), 'u'), { lang: 'ko' })
  assert.deepEqual(await readPrefs(db(null), 'u'), {})
})
