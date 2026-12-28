// EP Music Cloud: 남의 파일은 못 보고, 이상한 값은 막고, 지우면 자리가 비는지 + 파일 이름 분류
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
const { call, mem, opts } = createRequire(import.meta.url)('../sso/cloud-fake.cjs')

const me = { authorization: 'Bearer u1:me@x.com' }, json = { ...me, 'content-type': 'application/json' }
const P = 'abcdefgh12345678', row = (o, extra) => ({ n: `KICK - ${o}.wav`, d: 'KICK', p: P, o, c: 10, s: 20, m: 8, ...extra })
const post = (b) => call({ method: 'POST', headers: json, body: JSON.stringify(b) })

test('cloud: 로그인 안 함 401, 허용 안 된 계정 403, 저장소를 안 켰거나 규칙 미게시 503', async () => {
  assert.equal((await call({})).status, 401)
  assert.equal((await call({ headers: { authorization: 'Bearer bad' } })).status, 401)
  assert.equal((await call({ headers: { authorization: 'Bearer u2:other@x.com' } })).status, 403)
  for (const [down, why] of [[404, /not turned on/], [412, /not turned on/], [403, /rules/]]) { opts.down = down; const r = await call({ headers: me }); assert.equal(r.status, 503); assert.match(r.body, why) }
  opts.down = 500; assert.equal((await call({ headers: me })).status, 502); opts.down = 0
})
test('cloud: 올리고 읽기(Range 를 무시하는 저장소여도 같은 바이트), 자기 폴더에만 쓴다', async () => {
  const bytes = Buffer.from('0123456789abcdefghij')
  assert.equal((await call({ method: 'POST', url: `/api/cloud?pack=${P}&n=0`, headers: me, body: bytes })).status, 200)
  assert.deepEqual([...mem.keys()], [`music/u1/${P}/0`])
  for (const range of [true, false]) { opts.range = range; assert.equal((await call({ url: `/api/cloud?pack=${P}&n=0&a=10&b=20`, headers: me })).body.toString(), 'abcdefghij') }
  opts.range = true
  for (const q of ['pack=../u2/xxxx&n=0&a=0&b=1', `pack=${P}&n=-1&a=0&b=1`, `pack=${P}&n=0&a=5&b=5`, `pack=${P}&n=0&a=0&b=99999999`]) assert.equal((await call({ url: `/api/cloud?${q}`, headers: me })).status, 400, q)
  assert.equal((await call({ method: 'POST', url: `/api/cloud?pack=${P}&n=1`, headers: me, body: Buffer.alloc(4000001) })).status, 413)
})
test('cloud: 목록에 더하기(두 번 보내도 하나), 이상한 줄 거절, 다 지우면 조각도 지움', async () => {
  await post({ action: 'add', files: [row(0), row(10)] }); const r = await post({ action: 'add', files: [row(10), row(20)] })
  assert.equal(JSON.parse(r.body).files.length, 3)
  for (const bad of [row(0, { p: '../x' }), row(-1), row(0, { n: '' }), row(0, { c: 1.5 }), null]) assert.equal((await post({ action: 'add', files: [bad] })).status, 400)
  const Q = 'zzzzzzzz12345678'
  await Promise.all([post({ action: 'add', files: [row(30), row(40)] }), post({ action: 'add', files: [row(0, { p: Q })] })])
  assert.equal(JSON.parse((await call({ headers: me })).body).files.length, 6, '두 탭이 동시에 올려도 둘 다 남는다')
  await post({ action: 'del', files: [{ p: Q, o: 0 }] }); assert.ok(![...mem.keys()].some((k) => k.includes(Q)))
  assert.equal((await post({ action: 'del', files: [{ p: '../u2', o: 0 }] })).status, 400)
  await post({ action: 'del', files: [{ p: P, o: 0 }] }); assert.ok(mem.has(`music/u1/${P}/0`))
  await post({ action: 'del', files: [10, 20, 30, 40].map((o) => ({ p: P, o })) }); assert.deepEqual([...mem.keys()], [])
})
test('cloud: 파일 이름으로 분류', () => {
  const c = { window: {}, isMelName: (n) => /\.(epmn|midi?)$/i.test(n), baseName: (n) => n.replace(/\.[^.]+$/, '') }; vm.createContext(c)
  vm.runInContext(fs.readFileSync(new URL('../../apps/studio/music/js/cloud.js', import.meta.url), 'utf8') + ';globalThis.cat=soundCat', c)
  for (const [n, want, dir] of [
    ['HI HAT - 10K [A].wav', 'Hi Hat'], ['OPEN HAT - BELL [A].wav', 'Open Hat'], ['KICK - 808 CLEAN [A].wav', 'Kick'], ['PERC - SNAREY.wav', 'Perc'], ['Zay 808 - C.wav', '808'], ['BASS PLUCK - EDIT.wav', 'Bass'],
    ['RIM PERC - A.wav', 'Perc'], ['SNAP - BASE.wav', 'Clap'], ['ONESHOT - DUST.wav', 'One Shot'], ['VOX - AHH.wav', 'Vox'], ['(SNARE ROLL) 1.mid', 'MIDI'], ['HiHat01.wav', 'Hi Hat'], ['kick_hard.wav', 'Kick'], ['808 Kick.wav', 'Kick'],
    ['random.wav', 'Other'], ['random.wav', 'Snare', 'SNARES'],
  ]) assert.equal(c.cat(n, dir), want, n)
})
