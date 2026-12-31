// Connect 프로필 공유 링크(apps/connect/api/_lib/link.js)를 에뮬레이터에서: 열쇠 만들기·열기·다시 만들기·뺀 사람·차단
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { myLink, openLink } from '../../apps/connect/api/_lib/link.js'

const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-link' }, 'link'))
const friend = async (u) => { const s = await db.doc(`connect_friends/own/u/${u}`).get(); return !s.exists ? 0 : s.get('close') === true ? 2 : 1 }
const notifs = async () => (await db.collection('diary_notifs').where('to', '==', 'own').get()).docs.map((d) => `${d.get('from')}:${d.get('kind')}`).sort()
const told = async (u) => (await db.collection('diary_notifs').where('to', '==', u).get()).docs.map((d) => `${d.get('from')}:${d.get('kind')}`)
const off = { status: 404, body: { error: 'link_off' } }

test('공유 링크: 연 회원만 그 단계의 친구로, 올리기만, 뺀 사람·차단한 사람·옛 링크는 안 됨', async () => {
  for (const u of ['own', 'a', 'b', 'c', 'd']) await db.doc(`diary_users/${u}`).set({ username: u })
  assert.equal((await myLink(db, 'own', 'members')).status, 400)
  assert.equal((await myLink(db, 'own', 'constructor')).status, 400)
  assert.equal((await myLink(db, 'nobody', 'friends')).status, 404)
  const f = (await myLink(db, 'own', 'friends')).k, c = (await myLink(db, 'own', 'close')).k
  assert.match(f, /^[\w-]{22}$/); assert.notEqual(f, c)
  assert.equal((await myLink(db, 'own', 'friends')).k, f, '다시 열어도 같은 링크')

  assert.deepEqual(await openLink(db, 'a', 'own', f), { level: 'friends' }); assert.equal(await friend('a'), 1)
  assert.deepEqual(await openLink(db, 'a', 'own', f), { level: 'friends' })
  assert.deepEqual(await openLink(db, 'a', 'own', c), { level: 'close' }); assert.equal(await friend('a'), 2)
  assert.deepEqual(await openLink(db, 'a', 'own', f), { level: 'friends' }); assert.equal(await friend('a'), 2, '내리지 않음')
  assert.deepEqual(await notifs(), ['a:link', 'a:link_close'])
  assert.deepEqual(await told('a'), ['own:shared'], '연 사람에게는 한 번만(홈 피드가 읽는다)')

  assert.deepEqual(await openLink(db, 'own', 'own', f), { self: true })
  assert.deepEqual(await openLink(db, 'nobody', 'own', f), off)
  for (const k of ['x', '', null, { a: 1 }, f.slice(1) + '!', 'A'.repeat(22)]) assert.deepEqual(await openLink(db, 'b', 'own', k), off)
  for (const o of ['a/b', '../x', { a: 1 }, 'none']) assert.deepEqual(await openLink(db, 'b', o, f), off)
  await db.doc('connect_blocks/own/u/b').set({ at: 1 })
  assert.deepEqual(await openLink(db, 'b', 'own', f), off); assert.equal(await friend('b'), 0); assert.deepEqual(await told('b'), [])

  await db.doc('connect_friends/own/u/a').delete() // 주인이 뺐다
  assert.deepEqual(await openLink(db, 'a', 'own', f), off); assert.deepEqual(await openLink(db, 'a', 'own', c), off); assert.equal(await friend('a'), 0)
  await db.doc('connect_friends/own/u/d').set({ at: 1 }) // 이미 친구인 채로 열었다가 빠진 사람도
  assert.deepEqual(await openLink(db, 'd', 'own', f), { level: 'friends' }); await db.doc('connect_friends/own/u/d').delete()
  assert.deepEqual(await openLink(db, 'd', 'own', f), off)

  const f2 = (await myLink(db, 'own', 'friends', true)).k
  assert.notEqual(f2, f); assert.equal((await myLink(db, 'own', 'close')).k, c, '다른 단계 링크는 그대로')
  assert.deepEqual(await openLink(db, 'c', 'own', f), off); assert.deepEqual(await openLink(db, 'c', 'own', f2), { level: 'friends' })
  assert.deepEqual(await openLink(db, 'a', 'own', f2), { level: 'friends' }, '새 링크를 주면 다시')
})
