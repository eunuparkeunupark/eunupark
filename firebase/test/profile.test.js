// EP 프로필 저장(apps/auth/lib/profile.js): 진짜 트랜잭션으로 아이디가 겹치지 않는지, Connect 프로필·사진까지 맞는지
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { ID_EVERY_MS, readProfile, saveProfile } from '../../apps/auth/lib/profile.js'

const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-profile' }))
const get = async (p) => { const s = await db.doc(p).get(); return s.exists ? s.data() : null }
const JPG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64')
const G = { email: 'secret.mail@gmail.com', name: 'Kim', picture: 'https://lh3.googleusercontent.com/a' }

test('처음 가입: 아이디는 비어 있고(이메일을 흘리지 않음) 꼭 정해야 하며, Connect 프로필이 같이 생긴다', async () => {
  const c = { uid: 'n1', ...G }
  assert.deepEqual(await readProfile(db, c), { set: false, id: '', name: 'Kim', picture: G.picture, nextIdAt: null })
  assert.equal((await saveProfile(db, c, { name: 'Kim' })).error, 'id_required')
  assert.equal((await saveProfile(db, c, { name: ' ', id: 'kim' })).error, 'name_required')
  assert.equal((await saveProfile(db, c, { name: 'Kim', id: 'admin' })).error, 'id_reserved')
  assert.equal(await get('wae_members/n1'), null)
  const r = await saveProfile(db, c, { name: '  은우  Kim ', id: '@Eunu.K' }, { now: 1000 })
  assert.deepEqual(r.profile, { id: 'eunu.k', name: '은우 Kim', pic: G.picture, at: 1000, idAt: 1000 })
  assert.deepEqual(await get('diary_usernames/eunu.k'), { uid: 'n1' })
  const u = await get('diary_users/n1')
  assert.deepEqual([u.username, u.name, u.avatar, u.accountType, u.commentPolicy, u.entryCount, u.bio], ['eunu.k', '은우 Kim', G.picture, 'anyone', 'allowed', 0, ''])
})

test('같은 아이디를 여럿이 동시에 잡아도 한 사람만', async () => {
  const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => saveProfile(db, { uid: `r${i}`, ...G }, { name: 'R', id: 'race_id' })))
  assert.equal(rs.filter((r) => r.profile).length, 1)
  assert.ok(rs.every((r) => r.profile || r.error === 'id_taken'))
  const owner = (await get('diary_usernames/race_id')).uid
  assert.equal((await get(`diary_users/${owner}`)).username, 'race_id')
})

test('Connect 를 쓰던 사람: 쓰던 값으로 채우고, 새 아이디로 바꾸면 자동으로 만든 옛 아이디는 풀리고 글 수 같은 나머지는 그대로', async () => {
  await db.doc('diary_users/c1').set({ username: 'secret.mail', name: 'Con', bio: 'hi', avatar: JPG, postCount: 7 }); await db.doc('diary_usernames/secret.mail').set({ uid: 'c1' })
  const c = { uid: 'c1', ...G }
  assert.deepEqual(await readProfile(db, c), { set: false, id: 'secret.mail', name: 'Con', picture: JPG, nextIdAt: null })
  const { profile } = await saveProfile(db, c, { name: 'Con', id: 'con_new' }, { now: 5000 })
  assert.match(profile.pic, /^https:\/\/auth\.eunupark\.com\/api\/prefs\?pic=c1&v=5000$/) // data URL 은 주소로 바꾼다
  assert.equal((await get('wae_avatars/c1')).type, 'image/jpeg')
  assert.equal(await get('diary_usernames/secret.mail'), null)
  assert.deepEqual(await get('diary_users/c1'), { username: 'con_new', name: 'Con', bio: 'hi', avatar: profile.pic, postCount: 7 })
})

test('고치기: 이름·사진은 언제든, 아이디는 14일마다. 직접 정했던 옛 아이디는 남이 못 가져가고 나는 돌아갈 수 있다', async () => {
  const c = { uid: 'e1', ...G }, t = 1e12
  await saveProfile(db, c, { name: 'E', id: 'first_id' }, { now: t })
  assert.deepEqual(await saveProfile(db, c, { id: 'second_id' }, { now: t + 1000 }), { error: 'id_too_soon', nextIdAt: t + ID_EVERY_MS })
  const n = (await saveProfile(db, c, { name: 'E2', picture: JPG }, { now: t + 2000 })).profile
  assert.deepEqual([n.id, n.name, n.idAt], ['first_id', 'E2', t]); assert.ok(await get('wae_avatars/e1'))
  assert.equal((await saveProfile(db, c, { picture: null }, { now: t + 3000 })).profile.pic, null)
  assert.equal(await get('wae_avatars/e1'), null); assert.equal((await get('diary_users/e1')).avatar, null)
  assert.equal((await saveProfile(db, c, { picture: 'data:image/svg+xml;base64,PHN2Zz4=' })).error, 'picture_bad')
  const t2 = t + ID_EVERY_MS
  assert.equal((await saveProfile(db, c, { id: 'second_id' }, { now: t2 })).profile.id, 'second_id')
  assert.equal((await saveProfile(db, { uid: 'e2', ...G }, { name: 'X', id: 'first_id' })).error, 'id_taken')
  assert.equal((await saveProfile(db, c, { id: 'first_id' }, { now: t2 + ID_EVERY_MS })).profile.id, 'first_id')
})

test('정지된 계정은 못 바꾼다', async () => {
  await db.doc('wae_members/b1').set({ status: 'banned' })
  assert.equal((await saveProfile(db, { uid: 'b1', ...G }, { name: 'B', id: 'bbb' })).error, 'blocked')
  assert.equal(await get('diary_usernames/bbb'), null)
})
