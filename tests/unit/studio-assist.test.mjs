// EP Studio AI 채팅(api/assist.js): 로그인·허용 계정·횟수 제한·몸통 검사, 그리고 도구 이름이 화면 쪽 코드와 맞는지
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
process.env.ALLOWED_EMAILS = 'me@x.com'; process.env.ANTHROPIC_API_KEY = 'test'
const require = createRequire(import.meta.url), DIR = new URL('../../apps/studio/', import.meta.url)
const handler = require('../../apps/studio/api/assist.js'), { APPS } = require('../../apps/studio/api/_lib/assist-tools.js')

const sent = []; let answer = () => ({ status: 200, body: { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', model: 'm', usage: {} } })
globalThis.fetch = async (url, o) => {
  if (String(url).includes('identitytoolkit')) {
    const t = JSON.parse(o.body).idToken, m = /^(\w+):(.+)$/.exec(t); // "uid:email"
    return m ? new Response(JSON.stringify({ users: [{ localId: m[1], email: m[2], emailVerified: true }] })) : new Response('{}', { status: 400 })
  }
  sent.push(JSON.parse(o.body)); const a = answer(); return new Response(JSON.stringify(a.body), { status: a.status })
}
const call = async (o = {}) => {
  const out = {}, res = { setHeader() {}, status(s) { out.status = s; return this }, json(b) { out.body = b; return this } }
  await handler({ method: 'POST', headers: o.who ? { authorization: `Bearer ${o.who}` } : {}, body: o.body, ...(o.method && { method: o.method }) }, res); return out
}
const hi = (extra = []) => [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, ...extra]
const me = 'u1:me@x.com', quiet = (fn) => async () => { const { log, error } = console; console.log = console.error = () => {}; try { await fn() } finally { Object.assign(console, { log, error }) } }

test('assist: 로그인 401, 허용하지 않은 계정 403, 허용 계정만 통과', quiet(async () => {
  for (const method of ['GET', 'POST']) {
    assert.equal((await call({ method })).status, 401); assert.equal((await call({ method, who: 'bad' })).status, 401)
    assert.equal((await call({ method, who: 'u2:other@x.com', body: { app: 'music', messages: hi() } })).status, 403)
  }
  assert.deepEqual((await call({ method: 'GET', who: me })).body, { ok: true }); assert.equal((await call({ method: 'DELETE', who: me })).status, 405); assert.equal(sent.length, 0)
}))
test('assist: 서버의 도구와 지시문만 쓴다', quiet(async () => {
  const r = await call({ who: me, body: { app: 'music', messages: hi(), tools: [{ name: 'evil' }], system: 'evil', model: 'evil' } })
  assert.equal(r.status, 200); assert.equal(r.body.stop_reason, 'end_turn')
  const b = sent.at(-1); assert.deepEqual(b.tools.map((t) => t.name), APPS.music.tools.map((t) => t.name)); assert.ok(!JSON.stringify(b).includes('evil')); assert.equal(b.fallbacks, 'default')
}))
test('assist: 이상한 몸통은 400', quiet(async () => {
  const n = sent.length, img = (o) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'aa', ...o } })
  const bad = [undefined, [], 'x', [{ role: 'system', content: [{ type: 'text', text: 'x' }] }], [{ role: 'user', content: 'x' }], [{ role: 'user', content: [] }], [{ role: 'user', content: [{ type: 'document' }] }], [{ role: 'user', content: [{ type: 'tool_use' }] }],
    [{ role: 'user', content: [img({ type: 'url', url: 'http://x' })] }], [{ role: 'user', content: [img({ media_type: 'image/svg+xml' })] }], [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: [{ type: 'document' }] }] }],
    hi([{ role: 'assistant', content: [{ type: 'text', text: 'x' }] }]), [{ role: 'user', content: [{ type: 'text', text: 'x', cache_control: { type: 'ephemeral' } }] }], Array(200).fill(hi()[0])]
  for (const messages of bad) assert.equal((await call({ who: me, body: { app: 'music', messages } })).status, 400, JSON.stringify(messages)?.slice(0, 80))
  for (const app of [undefined, 'x', 'constructor', '__proto__']) assert.equal((await call({ who: me, body: { app, messages: hi() } })).status, 400)
  assert.equal((await call({ who: me, body: { app: 'photo', messages: [{ role: 'user', content: [img({ data: 'a'.repeat(4.1e6) })] }] } })).status, 413); assert.equal(sent.length, n)
}))
test('assist: Claude 오류는 속사정 없이, 횟수 제한 429', quiet(async () => {
  const ok = answer; answer = () => ({ status: 400, body: { error: { message: 'secret detail' } } })
  const r = await call({ who: 'u3:me@x.com', body: { app: 'music', messages: hi() } }); assert.equal(r.status, 502); assert.ok(!JSON.stringify(r.body).includes('secret'))
  answer = () => ({ status: 529, body: {} }); assert.equal((await call({ who: 'u3:me@x.com', body: { app: 'music', messages: hi() } })).status, 503); answer = ok
  let last; for (let i = 0; i <= handler.LIMIT; i++) last = await call({ who: 'u4:me@x.com', body: { app: 'music', messages: hi() } })
  assert.equal(last.status, 429); assert.equal((await call({ who: me, body: { app: 'music', messages: hi() } })).status, 200)
  assert.ok(handler.allow('u4', Date.now() + 11 * 60e3))
}))
test('assist: 도구 이름이 화면 쪽 코드와 같다', () => {
  const file = { music: 'music/js/assist.js', video: 'video/js/assist.js', photo: 'photo/js/assist.js', design: 'design/assist.js', house: 'house/js/assist.js' }
  for (const [app, f] of Object.entries(file)) {
    const src = fs.readFileSync(new URL(f, DIR), 'utf8'), body = src.slice(src.indexOf('const run = {'), src.indexOf('stAI.init('))
    const have = [...body.matchAll(/^ {4}(?:async )?([a-z_]+)(?:\(|:)/gm)].map((m) => m[1]).sort()
    assert.deepEqual(have, APPS[app].tools.map((t) => t.name).sort(), app)
    for (const t of APPS[app].tools) { assert.match(t.name, /^[a-z_]+$/); assert.equal(t.input_schema.type, 'object'); for (const k of t.input_schema.required) assert.ok(t.input_schema.properties[k], `${app}.${t.name}.${k}`) }
  }
})
