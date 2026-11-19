import test from 'node:test'
import assert from 'node:assert/strict'
import { authorizeHandler, exchangeHandler, issueCode, consumeCode, COLLECTION } from '../lib/sso.js'
import { parseExtraHosts, CODE_TTL_MS } from '../lib/config.js'
import { parseReturnUrl, isAllowedOrigin } from '../lib/returnUrl.js'

// ── 메모리 Firestore 대역 (collection/doc/set, runTransaction/get/delete 만) ──
function fakeDb() {
  const store = new Map()
  return {
    store,
    collection: (n) => ({ doc: (id) => ({ path: `${n}/${id}`, set: async (d) => void store.set(`${n}/${id}`, d) }) }),
    runTransaction: async (fn) =>
      fn({
        get: async (ref) => ({ exists: store.has(ref.path), data: () => store.get(ref.path) }),
        delete: (ref) => void store.delete(ref.path),
      }),
  }
}
function mock({ method = 'GET', headers = {}, body, query } = {}) {
  const res = {
    code: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.code = c; return this },
    json(b) { this.body = b; return this }, send(b) { this.body = b; return this }, end() { return this },
  }
  return { req: { method, headers, body, query }, res }
}
const NOW = 1_700_000_000_000
const EXTRA = ['whyhot.net']
const settings = () => ({ authOrigin: 'https://auth.eunupark.com', allowLocalhost: false, extraHosts: EXTRA })
const mkDeps = (db, over = {}) => ({
  settings, db: () => db, now: () => NOW,
  verifySession: async () => ({ uid: 'u1' }),
  createCustomToken: async (uid, claims) => `CT:${uid}:${JSON.stringify(claims)}`,
  getUser: async (uid) => ({ uid, email: 'Me@X.com', emailVerified: true, displayName: '박은우', photoURL: null }),
  ...over,
})

test('config: EXTRA_ALLOWED_DOMAINS 파싱 — 평범한 호스트만, eunupark.com 은 제외', () => {
  assert.deepEqual(parseExtraHosts('whyhot.net, WWW.whyhot.net ,whyhot.net.'), ['whyhot.net', 'www.whyhot.net', 'whyhot.net'])
  assert.deepEqual(parseExtraHosts(''), [])
  assert.deepEqual(parseExtraHosts(undefined), [])
  for (const bad of ['*.whyhot.net', 'https://whyhot.net', 'whyhot.net/x', 'whyhot.net:8443', 'localhost', 'a b.com', 'eunupark.com', 'x.eunupark.com']) {
    assert.deepEqual(parseExtraHosts(bad), [], bad)
  }
})

test('returnUrl: extraHosts 는 정확히 그 호스트만', () => {
  const o = { extraHosts: ['whyhot.net'] }
  assert.ok(parseReturnUrl('https://whyhot.net/a?b=1', o))
  for (const u of ['https://www.whyhot.net/', 'https://evil.whyhot.net/', 'https://whyhot.net.evil.com/', 'https://evil.com/whyhot.net', 'https://whyhot.net@evil.com/', 'http://whyhot.net/', 'https://whyhot.net:8443/', 'https://xwhyhot.net/']) {
    assert.equal(parseReturnUrl(u, o), null, u)
  }
  assert.equal(parseReturnUrl('https://whyhot.net/'), null, '기본값(목록 없음)에서는 거부')
  assert.equal(isAllowedOrigin('https://whyhot.net', o), true)
  assert.equal(isAllowedOrigin('https://whyhot.net'), false)
})

test('코드: 발급 → 1회 소비 → 재사용 불가, DB 에는 해시만 저장', async () => {
  const db = fakeDb()
  const code = await issueCode(db, { uid: 'u1', origin: 'https://whyhot.net', now: NOW })
  assert.match(code, /^[A-Za-z0-9_-]{43}$/)
  assert.ok([...db.store.keys()].every((k) => k.startsWith(`${COLLECTION}/`) && !k.includes(code)), '코드 원문이 키에 없어야 함')
  assert.ok(![...db.store.values()].some((v) => JSON.stringify(v).includes(code)), '코드 원문이 값에 없어야 함')
  assert.deepEqual(await consumeCode(db, { code, origin: 'https://whyhot.net', now: NOW + 1000 }), { uid: 'u1' })
  assert.deepEqual(await consumeCode(db, { code, origin: 'https://whyhot.net', now: NOW + 1000 }), { error: 'invalid_code' })
  assert.equal(db.store.size, 0)
})

test('코드: 만료 / 다른 origin / 형식 오류는 거부하고 문서를 지운다', async () => {
  const db = fakeDb()
  let c = await issueCode(db, { uid: 'u1', origin: 'https://whyhot.net', now: NOW })
  assert.deepEqual(await consumeCode(db, { code: c, origin: 'https://whyhot.net', now: NOW + CODE_TTL_MS + 1 }), { error: 'expired_code' })
  assert.equal(db.store.size, 0)
  c = await issueCode(db, { uid: 'u1', origin: 'https://whyhot.net', now: NOW })
  assert.deepEqual(await consumeCode(db, { code: c, origin: 'https://a.eunupark.com', now: NOW }), { error: 'origin_mismatch' })
  assert.deepEqual(await consumeCode(db, { code: c, origin: 'https://whyhot.net', now: NOW }), { error: 'invalid_code' }, '불일치 후에도 재사용 불가')
  for (const bad of ['', 'short', 'x'.repeat(44), 'a'.repeat(42) + '!', undefined, null, 5, {}]) {
    assert.deepEqual(await consumeCode(db, { code: bad, origin: 'https://whyhot.net', now: NOW }), { error: 'invalid_code' })
  }
})

test('authorize: 허용되지 않은 return 은 400', async () => {
  for (const ret of ['https://evil.com/', 'https://whyhot.net.evil.com/', 'javascript:alert(1)', '', undefined, 'http://whyhot.net/']) {
    const { req, res } = mock({ query: { return: ret } })
    await authorizeHandler(mkDeps(fakeDb()))(req, res)
    assert.equal(res.code, 400, String(ret))
    assert.equal(res.headers.location, undefined)
  }
})

test('authorize: 세션 쿠키가 없으면 로그인으로 보냈다가 authorize 로 돌아온다', async () => {
  const { req, res } = mock({ query: { return: 'https://whyhot.net/x?y=1' } })
  await authorizeHandler(mkDeps(fakeDb()))(req, res)
  assert.equal(res.code, 302)
  const loc = new URL(res.headers.location)
  assert.equal(loc.origin + loc.pathname, 'https://auth.eunupark.com/login')
  const back = loc.searchParams.get('return')
  assert.equal(back, 'https://auth.eunupark.com/api/authorize?return=' + encodeURIComponent('https://whyhot.net/x?y=1'))
  // 로그인 화면이 허용하는 return(= eunupark.com 호스트)이어야 한다
  assert.ok(parseReturnUrl(back), 'login return 검증을 통과해야 함')
})

test('authorize: 만료/폐기된 쿠키는 지우고 로그인으로', async () => {
  const { req, res } = mock({ headers: { cookie: 'why_session=bad' }, query: { return: 'https://whyhot.net/' } })
  await authorizeHandler(mkDeps(fakeDb(), { verifySession: async () => { throw new Error('revoked') } }))(req, res)
  assert.equal(res.code, 302)
  assert.match(res.headers['set-cookie'], /Max-Age=0/)
  assert.match(res.headers.location, /\/login\?return=/)
})

test('authorize: 세션이 있으면 return#sso_code=… 로 302, 코드는 해당 origin 으로 저장', async () => {
  const db = fakeDb()
  const { req, res } = mock({ headers: { cookie: 'why_session=good' }, query: { return: 'https://whyhot.net/page?q=1#old' } })
  await authorizeHandler(mkDeps(db))(req, res)
  assert.equal(res.code, 302)
  const loc = new URL(res.headers.location)
  assert.equal(loc.origin + loc.pathname + loc.search, 'https://whyhot.net/page?q=1')
  const code = new URLSearchParams(loc.hash.slice(1)).get('sso_code')
  assert.match(code, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(loc.search.includes(code), false, '코드는 쿼리가 아니라 fragment 에만')
  assert.equal(res.headers['referrer-policy'], 'no-referrer')
  assert.equal(res.headers['cache-control'], 'no-store')
  const [doc] = [...db.store.values()]
  assert.equal(doc.origin, 'https://whyhot.net')
  assert.equal(doc.uid, 'u1')
})

test('authorize: GET 이외는 405', async () => {
  const { req, res } = mock({ method: 'POST', query: { return: 'https://whyhot.net/' } })
  await authorizeHandler(mkDeps(fakeDb()))(req, res)
  assert.equal(res.code, 405)
})

test('exchange: 전체 흐름(authorize → exchange)과 재사용/다른 origin 거부', async () => {
  const prev = process.env.EXTRA_ALLOWED_DOMAINS
  process.env.EXTRA_ALLOWED_DOMAINS = 'whyhot.net'
  try {
    const db = fakeDb(); const deps = mkDeps(db)
    const a = mock({ headers: { cookie: 'why_session=good' }, query: { return: 'https://whyhot.net/' } })
    await authorizeHandler(deps)(a.req, a.res)
    const code = new URLSearchParams(new URL(a.res.headers.location).hash.slice(1)).get('sso_code')

    // 다른 origin(심지어 허용된 eunupark 서브도메인)에서 교환 시도 → 거부 + 코드 폐기
    const wrong = mock({ method: 'POST', headers: { origin: 'https://a.eunupark.com' }, body: { code } })
    await exchangeHandler(deps)(wrong.req, wrong.res)
    assert.equal(wrong.res.code, 403); assert.equal(wrong.res.body.error, 'origin_mismatch')

    // 폐기됐으므로 올바른 origin 도 이제 실패
    const late = mock({ method: 'POST', headers: { origin: 'https://whyhot.net' }, body: { code } })
    await exchangeHandler(deps)(late.req, late.res)
    assert.equal(late.res.code, 400)

    // 새 코드로 정상 교환
    const a2 = mock({ headers: { cookie: 'why_session=good' }, query: { return: 'https://whyhot.net/' } })
    await authorizeHandler(deps)(a2.req, a2.res)
    const code2 = new URLSearchParams(new URL(a2.res.headers.location).hash.slice(1)).get('sso_code')
    const ok = mock({ method: 'POST', headers: { origin: 'https://whyhot.net' }, body: { code: code2 } })
    await exchangeHandler(deps)(ok.req, ok.res)
    assert.equal(ok.res.code, 200)
    assert.equal(ok.res.body.customToken, 'CT:u1:{"sso_email":"me@x.com","sso_email_verified":true}', '이메일은 소문자로, 검증 여부와 함께 클레임에 실린다')
    assert.deepEqual(ok.res.body.user, { uid: 'u1', email: 'Me@X.com', name: '박은우', picture: null })
    assert.equal(ok.res.headers['access-control-allow-origin'], 'https://whyhot.net')
    assert.equal(ok.res.headers['access-control-allow-credentials'], undefined, '자격증명(쿠키) 없이 쓴다')
    assert.equal(ok.res.headers['cache-control'], 'no-store')

    const again = mock({ method: 'POST', headers: { origin: 'https://whyhot.net' }, body: { code: code2 } })
    await exchangeHandler(deps)(again.req, again.res)
    assert.equal(again.res.code, 400, '재사용 불가')
  } finally {
    if (prev === undefined) delete process.env.EXTRA_ALLOWED_DOMAINS; else process.env.EXTRA_ALLOWED_DOMAINS = prev
  }
})

test('exchange: 허용되지 않은/없는 Origin 은 403, preflight 처리', async () => {
  const prev = process.env.EXTRA_ALLOWED_DOMAINS
  process.env.EXTRA_ALLOWED_DOMAINS = 'whyhot.net'
  try {
    const deps = mkDeps(fakeDb())
    for (const origin of [undefined, 'https://evil.com', 'https://whyhot.net.evil.com', 'null']) {
      const { req, res } = mock({ method: 'POST', headers: origin ? { origin } : {}, body: { code: 'a'.repeat(43) } })
      await exchangeHandler(deps)(req, res)
      assert.equal(res.code, 403, String(origin))
      assert.equal(res.headers['access-control-allow-origin'], undefined)
    }
    const pf = mock({ method: 'OPTIONS', headers: { origin: 'https://whyhot.net' } })
    await exchangeHandler(deps)(pf.req, pf.res); assert.equal(pf.res.code, 204)
  } finally {
    if (prev === undefined) delete process.env.EXTRA_ALLOWED_DOMAINS; else process.env.EXTRA_ALLOWED_DOMAINS = prev
  }
})

test('session/logout 의 CORS 는 extra 도메인을 허용하지 않는다(쿠키는 *.eunupark.com 전용)', async () => {
  const prev = process.env.EXTRA_ALLOWED_DOMAINS
  process.env.EXTRA_ALLOWED_DOMAINS = 'whyhot.net'
  try {
    const { default: session } = await import('../api/session.js')
    const { req, res } = mock({ headers: { origin: 'https://whyhot.net' } })
    await session(req, res)
    assert.equal(res.code, 403)
    assert.equal(res.headers['access-control-allow-origin'], undefined)
  } finally {
    if (prev === undefined) delete process.env.EXTRA_ALLOWED_DOMAINS; else process.env.EXTRA_ALLOWED_DOMAINS = prev
  }
})

test('ssoClaims: 이메일 소문자화, 미검증/없음은 false/빈 문자열', async () => {
  const { ssoClaims } = await import('../lib/config.js')
  assert.deepEqual(ssoClaims('A@B.com', true), { sso_email: 'a@b.com', sso_email_verified: true })
  assert.deepEqual(ssoClaims('a@b.com', false), { sso_email: 'a@b.com', sso_email_verified: false })
  assert.deepEqual(ssoClaims(undefined, undefined), { sso_email: '', sso_email_verified: false })
  assert.deepEqual(ssoClaims(null, 'true'), { sso_email: '', sso_email_verified: false }, '문자열 true 는 인정하지 않는다')
})

test('authorize silent=1: 세션이 없어도 로그인으로 보내지 않고 return#sso_none=1 로 돌려보낸다', async () => {
  const { req, res } = mock({ query: { return: 'https://whyhot.net/x?y=1', silent: '1' } })
  await authorizeHandler(mkDeps(fakeDb()))(req, res)
  assert.equal(res.code, 302)
  const loc = new URL(res.headers.location)
  assert.equal(loc.origin + loc.pathname + loc.search, 'https://whyhot.net/x?y=1')
  assert.equal(loc.hash, '#sso_none=1')
  assert.equal(res.headers['referrer-policy'], 'no-referrer')
  assert.equal(res.headers['cache-control'], 'no-store')
})

test('authorize silent=1: 폐기된 쿠키는 지우고 sso_none 으로', async () => {
  const { req, res } = mock({ headers: { cookie: 'why_session=bad' }, query: { return: 'https://whyhot.net/', silent: '1' } })
  await authorizeHandler(mkDeps(fakeDb(), { verifySession: async () => { throw new Error('revoked') } }))(req, res)
  assert.equal(res.code, 302)
  assert.match(res.headers['set-cookie'], /Max-Age=0/)
  assert.equal(new URL(res.headers.location).hash, '#sso_none=1')
})

test('authorize silent=1: 세션이 있으면 평소처럼 코드를 발급', async () => {
  const db = fakeDb()
  const { req, res } = mock({ headers: { cookie: 'why_session=good' }, query: { return: 'https://whyhot.net/', silent: '1' } })
  await authorizeHandler(mkDeps(db))(req, res)
  assert.match(new URL(res.headers.location).hash, /^#sso_code=[A-Za-z0-9_-]{43}$/)
  assert.equal(db.store.size, 1)
})

test('authorize silent: 허용되지 않은 return 은 silent 여도 400 (오픈 리다이렉트 불가)', async () => {
  for (const ret of ['https://evil.com/', 'https://whyhot.net.evil.com/', 'javascript:alert(1)']) {
    const { req, res } = mock({ query: { return: ret, silent: '1' } })
    await authorizeHandler(mkDeps(fakeDb()))(req, res)
    assert.equal(res.code, 400, ret)
    assert.equal(res.headers.location, undefined)
  }
})
