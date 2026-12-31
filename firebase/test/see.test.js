// Connect /api/see(apps/connect/api/_lib/see.js): 서버가 보여 주는 글이 규칙(diaryCanSee)이 보여 주는 글과 모든 경우에 똑같은지
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc } from 'firebase/firestore'
import { seeEntry, seeIds, seePart } from '../../apps/connect/api/_lib/see.js'

const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-see' }, 'see'))

test('서버와 규칙이 보여 주는 글이 같다: 공개범위 다섯 × 모르는 사람·친구·친한 친구·맞팔·한쪽 팔로우·차단·주인', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-see', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } })
  const VIS = ['anyone', 'members', 'friends', 'close', 'only'], at = new Date()
  for (const v of VIS) {
    await db.doc(`diary_entries/e-${v}`).set({ uid: 'own', type: 'post', title: v, body: v, visibility: v, createdAt: at })
    await db.doc(`diary_entries/e-${v}/media/0`).set({ data: `m-${v}` })
  }
  await db.doc('diary_entries/other').set({ uid: 'zed', visibility: 'close', createdAt: at })
  const f = (u, d) => db.doc(`connect_friends/own/u/${u}`).set({ at, ...d }), fol = (a, b) => db.doc(`diary_follows/${a}_${b}`).set({ follower: a, followee: b })
  await f('fr', {}); await f('cl', { close: true }); await f('odd', { close: 'yes' }); await f('bl', { close: true }); await db.doc('connect_blocks/own/u/bl').set({ at })
  await fol('mu', 'own'); await fol('own', 'mu'); await fol('one', 'own'); await db.doc('connect_friends/me2/u/own').set({ at, close: true }) // 거꾸로 넣은 것은 소용없음
  const want = { stranger: '', me2: '', one: '', bl: '', fr: 'friends', mu: 'friends', odd: 'friends', cl: 'friends,close', own: 'friends,close,only' }
  for (const [u, more] of Object.entries(want)) {
    const see = ['members', ...more.split(',').filter(Boolean)], fs = env.authenticatedContext(u).firestore()
    assert.deepEqual((await seeIds(db, u, 'own')).ids.sort(), see.map((v) => `e-${v}`).sort(), u)
    for (const v of VIS) {
      const rule = await getDoc(doc(fs, `diary_entries/e-${v}`)).then(() => true, () => false)
      const [e, p] = [await seeEntry(db, u, `e-${v}`), await seePart(db, u, `e-${v}`, 'media', 0)]
      assert.equal(rule, v === 'anyone' || see.includes(v), `규칙 ${u} ${v}`)
      assert.equal(!!e.entry, rule, `서버 ${u} ${v}`); assert.equal(p.data === `m-${v}`, rule, `조각 ${u} ${v}`)
    }
  }
  assert.equal((await seeEntry(db, 'cl', 'e-close')).entry.createdAt, at.getTime())
  assert.deepEqual(await seePart(db, 'cl', 'e-close', 'photos', 3), { data: null })
  for (const bad of [seeIds(db, 'cl', 'a/b'), seePart(db, 'cl', 'e-close', 'comments', 0), seePart(db, 'cl', 'e-close', 'media', '0'), seePart(db, 'cl', 'e-close', 'media', -1)]) assert.equal((await bad).status, 400)
  for (const bad of ['a/b/c', {}, null, 'none']) assert.deepEqual(await seeEntry(db, 'cl', bad), { status: 403, body: { error: 'permission-denied' } })
  await env.cleanup()
})
