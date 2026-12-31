// Chill 푸시 알림(apps/auth/lib/push.js)을 에뮬레이터에서: 누가 누구에게 보낼 수 있는지, 횟수, 기기 등록
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, createECDH } from 'node:crypto'
import { createRequire } from 'node:module'
import { handlePush, OPEN_GAP, CALL_GAP, REDIAL_GAP } from '../../apps/auth/lib/push.js'

const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-push' }, 'push'))
const secret = (l) => createHash('sha256').update(l).digest()
const sub = (n) => { const d = createECDH('prime256v1'); d.generateKeys(); return { endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: d.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } } }

test('푸시: 방에 있는 사람이 수락한 친구에게만, 차단·이미 방에 있음·내보냄은 빼고, 횟수 제한, 죽은 기기는 지움', async () => {
  let now = 1.8e12, sent = [], fail = {}
  const say = async (uid, push, claims = {}) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this }, json(b) { this.body = b } }
    await handlePush({ headers: {}, body: { push, idToken: uid ? 'x'.repeat(30) : '' } }, res, { db: () => db, secret, now: () => now, auth: () => ({ verifyIdToken: async () => { if (uid === 'bad') throw new Error('no'); return { uid, ...claims } } }),
      send: async (s, body, o) => { const id = s.endpoint.split('/').pop(); if (fail[id]) throw Object.assign(new Error('x'), { statusCode: fail[id] }); sent.push({ id, ...JSON.parse(body), ttl: o.TTL }) } })
    return { code: res.code, ...res.body }
  }
  const pal = (a, b, ok = true) => [`chill_pals/${a}_${b}`, { u: [a, b], by: a, ok, n: {}, at: 1 }]
  const rid = 'room2345abcd', seed = Object.fromEntries([pal('a', 'b'), pal('a', 'c'), pal('a', 'd', false), pal('a', 'e'), pal('a', 'f'), pal('a', 'g')])
  Object.assign(seed, { [`chill_rooms/${rid}`]: { owner: 'a', name: 'Friday', kick: { g: now + 864e5 } }, [`chill_rooms/${rid}/call/a`]: { name: '민수\u202e' }, [`chill_rooms/${rid}/call/f`]: { name: 'F', ts: new Date(now + OPEN_GAP) }, 'connect_blocks/e/u/a': { at: 1 } })
  const b = db.batch(); for (const [p, d] of Object.entries(seed)) b.set(db.doc(p), d); await b.commit()

  assert.match((await say('', { a: 'key' })).key, /^[\w-]{87}$/)
  assert.equal((await say('bad', { a: 'on', sub: sub('x') })).code, 401)
  assert.equal((await say('b', { a: 'on', sub: sub('x') }, { blocked: now + 1 })).code, 403)
  for (const e of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x']) assert.equal((await say('b', { a: 'on', sub: { ...sub('x'), endpoint: e } })).code, 400, e)
  for (const u of 'bcdefg') assert.equal((await say(u, { a: 'on', sub: sub(u + '1'), lang: u === 'b' ? 'ko' : 'en' })).code, 200)

  assert.equal((await say('c', { a: 'open', rid })).code, 403) // 방에 없음
  assert.deepEqual([(await say('a', { a: 'open', rid })).sent, sent.map((x) => x.id).sort()], [2, ['b1', 'c1']])
  assert.deepEqual([sent.find((x) => x.id === 'b1').title, sent.find((x) => x.id === 'c1').title, sent[0].rid], ['민수님이 방을 열었어요', '민수 opened a room', rid])
  assert.equal((await say('a', { a: 'open', rid })).code, 429); now += OPEN_GAP; assert.equal((await say('a', { a: 'open', rid })).sent, 2)

  sent = []; assert.equal((await say('a', { a: 'call', rid, to: 'b' })).sent, 1); assert.deepEqual([sent[0].id, sent[0].t, sent[0].title, sent[0].ttl], ['b1', 'call', '민수님이 불러요', 120])
  assert.equal((await say('a', { a: 'call', rid, to: 'b' })).code, 429); assert.equal((await say('a', { a: 'call', rid, to: 'c' })).sent, 1)
  for (const to of ['d', 'e', 'f', 'g', 'zz']) assert.equal((await say('a', { a: 'call', rid, to })).sent, 0, to) // 수락 전·나를 차단·방에 있음·내보낸 사람·모르는 사람
  for (const bad of [{ a: 'call', rid, to: 'a' }, { a: 'call', rid, to: '../x' }, { a: 'open', rid: '../x' }, { a: 'nope' }]) assert.equal((await say('a', bad)).code, 400)

  await db.doc(`chill_rooms/${rid}/call/f`).set({ name: 'F', ts: new Date(now - 4 * 60000) }); now += CALL_GAP; assert.equal((await say('a', { a: 'call', rid, to: 'f' })).sent, 1) // 앱이 튕겨 표시만 남은 사람

  // 같은 기기에서 계정을 바꾸면 새 계정 것, 남의 기기는 못 끔, 죽은 기기는 지움
  const dev = sub('shared'); await say('b', { a: 'on', sub: dev }); await say('c', { a: 'on', sub: dev }); await say('b', { a: 'off', e: dev.endpoint })
  now += CALL_GAP; sent = []; await say('a', { a: 'call', rid, to: 'b' }); assert.deepEqual(sent.map((x) => x.id), ['b1'])
  sent = []; fail = { c1: 410 }; assert.equal((await say('a', { a: 'call', rid, to: 'c' })).sent, 1); fail = {}
  now += CALL_GAP; sent = []; await say('a', { a: 'call', rid, to: 'c' }); assert.deepEqual(sent.map((x) => x.id), ['shared'])
  for (let i = 0; i < 13; i++) { now++; await say('b', { a: 'on', sub: sub('n' + i) }) }
  assert.equal((await db.collection('chill_push').where('uid', '==', 'b').get()).size, 10)
})

test('Connect 전화 알림: 울리는 내 전화만 받을 사람 기기에, 부재중은 한 번, 차단·남의 전화·오래된 전화는 안 보냄, Chill 기기와 섞이지 않음', async () => {
  let now = 1.8e12, sent = []
  const say = async (uid, push, app = 'connect') => {
    const res = { setHeader() {}, status(c) { this.code = c; return this }, json(b) { this.body = b } }
    await handlePush({ headers: {}, body: { push, idToken: 'x'.repeat(30) } }, res, { db: () => db, secret, app, now: () => now, auth: () => ({ verifyIdToken: async () => ({ uid }) }), send: async (s, body, o) => { sent.push({ ...JSON.parse(body), id: s.endpoint.split('/').pop(), ttl: o.TTL, topic: o.topic }) } })
    return { code: res.code, ...res.body }
  }
  const call = (o = {}) => db.doc('connect_calls/ca_cb').set({ uids: ['ca', 'cb'], by: 'ca', to: 'cb', kind: 'v', sid: 's', st: 'ring', at: new Date(now), ...o }), ring = { a: 'ring', call: 'ca_cb' }, miss = { a: 'miss', call: 'ca_cb' }
  await db.doc('diary_users/ca').set({ username: 'eunu.k', name: '은우' }); await call()
  await say('cb', { a: 'on', sub: sub('ko1'), lang: 'ko' }); await say('cb', { a: 'on', sub: sub('en1'), lang: 'en' }); await say('cb', { a: 'on', sub: sub('chill1') }, 'chill')
  assert.equal((await say('ca', ring)).sent, 2)
  assert.deepEqual([sent.map((x) => x.id).sort(), sent.find((x) => x.id === 'ko1').title, sent.find((x) => x.id === 'en1').title, sent[0].u, sent[0].t, sent[0].ttl], [['en1', 'ko1'], '은우님의 영상 통화', '은우 is calling', 'eunu.k', 'ring', 60])
  assert.equal((await say('ca', ring)).code, 429) // 바로 또는 안 됨
  const topic = sent[0].topic; sent = []; await db.doc('connect_calls/ca_cb').delete()
  assert.equal((await say('cb', miss)).sent, 0); assert.equal((await say('ca', miss)).sent, 2); assert.deepEqual([sent.find((x) => x.id === 'ko1').title, sent[0].topic === topic], ['은우님의 부재중 전화', true])
  assert.equal((await say('ca', miss)).sent, 0) // 전화 한 번에 한 번
  now += REDIAL_GAP; assert.equal((await say('ca', ring)).code, 403) // 걸려 있는 전화가 없음
  for (const o of [{ st: 'on' }, { by: 'cb', to: 'ca' }, { at: new Date(now - 90e3) }]) { await call(o); assert.equal((await say('ca', ring)).code, 403) }
  await call(); await db.doc('connect_blocks/cb/u/ca').set({ at: 1 }); assert.equal((await say('ca', ring)).sent, 0); await db.doc('connect_blocks/cb/u/ca').delete()
  assert.equal((await say('ca', ring)).sent, 2)
  for (const bad of [{ a: 'ring', call: '../x' }, { a: 'ring' }, { a: 'open', rid: 'room2345abcd' }, { a: 'call', rid: 'room2345abcd', to: 'cb' }]) assert.equal((await say('ca', bad)).code, 400)
  assert.equal((await say('ca', ring, 'chill')).code, 400)
})
