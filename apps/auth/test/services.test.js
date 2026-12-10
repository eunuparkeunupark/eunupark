import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanServices, servicesHandler } from '../lib/services.js'

function mock(method = 'GET') {
  const res = {
    code: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.code = c; return this },
    json(b) { this.body = b; return this },
    end() { return this },
  }
  return { req: { method, headers: {} }, res }
}
const db = (pub, exists = true, priv) => () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists, get: (k) => (k === 'priv' ? priv : pub) }) }) }) })

test('cleanServices: eunupark.com 링크와 색이 있는 것만 남긴다', () => {
  const out = cleanServices(JSON.stringify([
    { n: 'Study', u: 'https://study.eunupark.com', c: '#ffca18', m: 'secret memo' },
    { n: 'Evil', u: 'https://evil.com', c: '#000' },
    { n: 'Js', u: 'javascript:alert(1)', c: '#000' },
    { n: 'NoColor', u: 'https://x.eunupark.com', c: 'red;x' },
  ]))
  assert.deepEqual(out, [{ n: 'Study', u: 'https://study.eunupark.com', c: '#ffca18' }])
  assert.equal(cleanServices('not json'), null)
})

test('servicesHandler: 저장된 목록을 돌려주고, 없으면 null', async () => {
  let { req, res } = mock()
  await servicesHandler({ db: db('[{"n":"Memo","u":"https://memo.eunupark.com","c":"#679acc"}]'), cors: () => {} })(req, res)
  assert.equal(res.code, 200)
  assert.deepEqual(res.body, { services: [{ n: 'Memo', u: 'https://memo.eunupark.com', c: '#679acc' }] })
  ;({ req, res } = mock())
  await servicesHandler({ db: db(undefined, false), cors: () => {} })(req, res)
  assert.deepEqual(res.body, { services: null })
  ;({ req, res } = mock('POST'))
  await servicesHandler({ db: db(null), cors: () => {} })(req, res)
  assert.equal(res.code, 405)
})

test('servicesHandler: 비공개 목록은 관리자에게만, 공개 목록에는 절대 섞이지 않는다', async () => {
  const priv = '[{"n":"Lab","u":"https://lab.eunupark.com","c":"#123456"}]'
  const pub = '[{"n":"Memo","u":"https://memo.eunupark.com","c":"#679acc"}]'
  const run = async (query, isAdmin) => {
    const { req, res } = mock(); req.query = query
    await servicesHandler({ db: db(pub, true, priv), cors: () => true, isAdmin })(req, res)
    return res
  }
  let res = await run({}, async () => true)
  assert.deepEqual(res.body.services.map((s) => s.n), ['Memo'])                       // 관리자여도 기본 요청은 공개만
  res = await run({ private: '1' }, async () => true)
  assert.deepEqual(res.body.services.map((s) => s.n), ['Lab'])
  assert.equal(res.headers['cache-control'], 'no-store')
  res = await run({ private: '1' }, async () => false)
  assert.deepEqual(res.body, { services: [] })                                        // 관리자가 아니면 빈 목록
  res = await run({ private: '1' }, async () => { throw new Error('bad cookie') })
  assert.deepEqual(res.body, { services: [] })                                        // 쿠키 오류도 빈 목록
  const { req, res: r2 } = mock(); req.query = { private: '1' }
  await servicesHandler({ db: db(pub, true, priv), cors: () => false, isAdmin: async () => true })(req, r2)
  assert.equal(r2.code, 403)                                                          // 허용되지 않은 Origin
})
