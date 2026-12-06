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
const db = (pub, exists = true) => () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists, get: () => pub }) }) }) })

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
