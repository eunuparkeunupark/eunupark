// Realtime Database 규칙 테스트 (에뮬레이터). EP World 릴레이(world_rt): firebase/database.rules.json
import test, { after, before, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { ref, set, get, push, remove } from 'firebase/database'

let env
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-wae',
    database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 },
  })
})
after(async () => { await env?.cleanup() })
beforeEach(async () => { await env.clearDatabase() })

const anon = () => env.unauthenticatedContext().database()
const user = (uid, claims = {}) => env.authenticatedContext(uid, claims).database()

test('world relay: 상태는 본인 칸에만 쓰고, 로그인한 누구나 읽는다', async () => {
  await assertSucceeds(set(ref(user('u1'), 'world_rt/s/u1'), { j: '{"x":1}', t: 1 }))
  await assertFails(set(ref(user('u2'), 'world_rt/s/u1'), { j: '{}', t: 1 }))
  await assertFails(set(ref(user('u1'), 'world_rt/s/u1'), { j: '{}', t: 1, extra: 1 }))
  await assertFails(set(ref(user('u1'), 'world_rt/s/u1'), { j: 'x'.repeat(4001), t: 1 }))
  await assertSucceeds(get(ref(user('u2'), 'world_rt/s')))
  await assertFails(get(ref(anon(), 'world_rt/s')))
  await assertFails(set(ref(anon(), 'world_rt/s/u1'), { j: '{}', t: 1 }))
  await assertSucceeds(remove(ref(user('u1'), 'world_rt/s/u1')))
})

test('world relay: 메시지는 보낸 사람 이름으로 새로 넣기만, 받는 사람만 읽고 지운다', async () => {
  const r = push(ref(user('u2'), 'world_rt/m/u1'))
  await assertSucceeds(set(r, { f: 'u2', j: '{"t":"bowl"}', t: 1 }))
  await assertFails(set(push(ref(user('u2'), 'world_rt/m/u1')), { f: 'u3', j: '{}', t: 1 })) // 다른 사람인 척
  await assertFails(set(ref(user('u2'), 'world_rt/m/u1/' + r.key), { f: 'u2', j: '{"x":2}', t: 1 })) // 덮어쓰기
  await assertFails(set(push(ref(anon(), 'world_rt/m/u1')), { f: 'x', j: '{}', t: 1 }))
  await assertSucceeds(get(ref(user('u1'), 'world_rt/m/u1')))
  await assertFails(get(ref(user('u2'), 'world_rt/m/u1')))
  await assertFails(remove(ref(user('u2'), 'world_rt/m/u1/' + r.key)))
  await assertSucceeds(remove(ref(user('u1'), 'world_rt/m/u1/' + r.key)))
  await assertSucceeds(remove(ref(user('u1'), 'world_rt/m/u1')))
})

test('world relay: 그 밖의 경로는 막힘', async () => {
  await assertFails(set(ref(user('u1'), 'other/x'), 1))
  await assertFails(get(ref(user('u1'), 'other')))
})

test('lightworld relay: world_rt 와 같은 규칙(본인 칸·받는 사람만)', async () => {
  await assertSucceeds(set(ref(user('u1'), 'lightworld_rt/s/u1'), { j: '{"x":1}', t: 1 }))
  await assertFails(set(ref(user('u2'), 'lightworld_rt/s/u1'), { j: '{}', t: 1 }))
  await assertFails(get(ref(anon(), 'lightworld_rt/s')))
  const r = push(ref(user('u2'), 'lightworld_rt/m/u1'))
  await assertSucceeds(set(r, { f: 'u2', j: '{}', t: 1 }))
  await assertFails(set(push(ref(user('u2'), 'lightworld_rt/m/u1')), { f: 'u3', j: '{}', t: 1 }))
  await assertFails(get(ref(user('u2'), 'lightworld_rt/m/u1')))
  await assertSucceeds(get(ref(user('u1'), 'lightworld_rt/m/u1')))
})

test('village relay: world_rt 와 같은 규칙(본인 칸·받는 사람만)', async () => {
  await assertSucceeds(set(ref(user('u1'), 'village_rt/s/u1'), { j: '{"x":1}', t: 1 }))
  await assertFails(set(ref(user('u2'), 'village_rt/s/u1'), { j: '{}', t: 1 }))
  await assertFails(get(ref(anon(), 'village_rt/s')))
  const r = push(ref(user('u2'), 'village_rt/m/u1'))
  await assertSucceeds(set(r, { f: 'u2', j: '{}', t: 1 }))
  await assertFails(set(push(ref(user('u2'), 'village_rt/m/u1')), { f: 'u3', j: '{}', t: 1 }))
  await assertFails(get(ref(user('u2'), 'village_rt/m/u1')))
  await assertSucceeds(get(ref(user('u1'), 'village_rt/m/u1')))
})

test('relay: 정지·밴(blocked 클레임)된 계정은 못 읽고 못 쓴다', async () => {
  for (const p of ['world_rt', 'lightworld_rt', 'village_rt']) {
    const bad = user('u9', { blocked: Date.now() + 3600e3 })
    await assertFails(set(ref(bad, p + '/s/u9'), { j: '{}', t: 1 }))
    await assertFails(get(ref(bad, p + '/s')))
    await assertFails(set(push(ref(bad, p + '/m/u1')), { f: 'u9', j: '{}', t: 1 }))
    await assertSucceeds(set(ref(user('u9', { blocked: 5 }), p + '/s/u9'), { j: '{}', t: 1 }))
  }
})

test('relay: 손님·익명은 못 들어온다(EP World 는 회원만)', async () => {
  for (const rt of ['world_rt', 'lightworld_rt', 'village_rt']) {
    const g = user('guest_1', { guest: true })
    await assertFails(set(ref(g, `${rt}/s/guest_1`), { j: '{}', t: 1 }))
    await assertFails(get(ref(g, `${rt}/s`)))
    await assertFails(set(push(ref(g, `${rt}/m/u1`)), { f: 'guest_1', j: '{}', t: 1 }))
    await assertFails(get(ref(user('a', { firebase: { sign_in_provider: 'anonymous' } }), `${rt}/s`)))
  }
})
