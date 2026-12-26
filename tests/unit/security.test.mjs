// 보안 관련 작은 함수들. 실행: node --test tests/unit/*.test.mjs (scripts/check.sh 가 돌린다)
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { cleanPeer, parsePeer } from '../../packages/wae-ui/wae-peer.js'
import { guard, userOf } from '../../apps/hot/server/guard.js'

test('peer: 상대가 보낸 태그는 HTML 이 되지 않고, 숫자·바이너리는 그대로', () => {
  const m = parsePeer(JSON.stringify({ hp: '<img src=x onerror="a">', x: 1.5, list: ['`', { '<k>': 1 }] }))
  assert.ok(!/[<>"`]/.test(m.hp + Object.keys(m.list[1])[0] + m.list[0])); assert.equal(m.x, 1.5)
  assert.ok(!/</.test(parsePeer('{"a":"\\u003cb\\u003e"}').a), '유니코드 표기')
  assert.equal({}.polluted, undefined); parsePeer('{"__proto__":{"polluted":1}}'); assert.equal({}.polluted, undefined)
  const buf = new Uint8Array([1, 2]); assert.equal(cleanPeer({ buf }).buf, buf)
})

const jwt = (c) => 'h.' + Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600, ...c })).toString('base64url') + '.s'
const res = () => ({ code: 200, h: {}, setHeader(k, v) { this.h[k] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b; return this } })
test('hot guard: 회원만, 횟수 제한', async () => {
  const real = globalThis.fetch
  globalThis.fetch = async (_u, o) => { const t = JSON.parse(o.body).idToken; return { ok: !t.startsWith('bad'), json: async () => ({ users: [{ localId: 'u1' }] }) } }
  try {
    const of = (t) => userOf({ headers: t ? { 'x-id-token': t } : {} })
    assert.equal(await of(''), null); assert.equal(await of('bad.x.y'), null)
    assert.equal(await of(jwt({ guest: true })), null, '손님')
    assert.equal(await of(jwt({ firebase: { sign_in_provider: 'anonymous' } })), null, '익명')
    assert.equal(await of(jwt({ blocked: Date.now() + 1e6 })), null, '정지')
    assert.equal(await of(jwt({ blocked: 5 })), 'u1', '정지 끝남')
    const req = { headers: { 'x-id-token': jwt({ n: 1 }) } }
    let r = res(); assert.equal(await guard({ headers: {} }, r, 't', 2), false); assert.equal(r.code, 401)
    assert.equal(await guard(req, res(), 't', 2), true); assert.equal(await guard(req, res(), 't', 2), true)
    r = res(); assert.equal(await guard(req, r, 't', 2), false); assert.equal(r.code, 429)
  } finally { globalThis.fetch = real }
})

test('networth: 비밀번호 환경변수가 없으면 꺼지고, 있으면 맞아야 하며, 계속 틀리면 막힌다', () => {
  const req = createRequire(import.meta.url), file = req.resolve('../../apps/games/api/networth/_lib.js')
  const load = (pass) => { delete req.cache[file]; process.env.ANTHROPIC_API_KEY = 'x'; if (pass) process.env.NETWORTH_PASS = pass; else delete process.env.NETWORTH_PASS; return req(file) }
  const call = (p, ip = '1.1.1.1') => ({ headers: { 'x-networth-pass': p, 'x-real-ip': ip } })
  assert.equal(load('').hasKey(), false); assert.equal(load('').passOk(call('')), false)
  const L = load('s3cret'); assert.equal(L.hasKey(), true); assert.equal(L.passOk(call('s3cret')), true)
  for (let i = 0; i < 10; i++) assert.equal(L.passOk(call('no')), false)
  assert.equal(L.passOk(call('s3cret')), false, '막힌 주소'); assert.equal(L.passOk(call('s3cret', '2.2.2.2')), true)
  delete process.env.ANTHROPIC_API_KEY; delete process.env.NETWORTH_PASS
})
