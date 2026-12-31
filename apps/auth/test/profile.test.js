// EP 프로필: 아이디·이름·사진 모양, 세션에 실리는 값, /api/prefs 입구. 저장(트랜잭션)은 firebase/test/profile.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, idProblem, parsePicture, sessionProfile } from '../lib/profile.js'
import { prefsHandler } from '../lib/prefs.js'
import { mergeMember } from '../lib/members.js'

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64')

test('아이디: 영문 소문자·숫자·_ . 3~24자, 이상한 모양·운영자 이름은 안 됨(관리자는 운영자 이름만 됨)', () => {
  for (const v of ['abc', 'eunu.k', 'a_1', '_a_', '123', 'a'.repeat(24)]) assert.equal(idProblem(v), null, v)
  for (const v of ['', 'ab', 'a'.repeat(25), 'Abc', '한글이름', 'a b', '.abc', 'abc.', 'a..b', '__abc__', 'a/b', '...']) assert.equal(idProblem(v), 'id_bad', v)
  for (const v of ['admin', 'eunupark', 'support', 'deleted']) assert.equal(idProblem(v), 'id_reserved', v)
  assert.equal(idProblem('eunupark', true), null); assert.equal(idProblem('deleted', true), 'id_reserved')
})

test('이름: 한 줄로, 보이지 않는 글자·방향 바꾸는 글자는 빼고, 이모지는 안 쪼갬', () => {
  assert.equal(cleanName('  은우\n Kim\u202E '), '은우 Kim')
  assert.equal(cleanName('\u200B\u200E '), ''); assert.equal(cleanName(3), '')
  assert.equal(cleanName('a'.repeat(39) + '😀'), 'a'.repeat(39))
})

test('사진: JPEG·PNG·WebP data URL 만, 앞 바이트가 맞아야', () => {
  assert.deepEqual(parsePicture(`data:image/jpeg;base64,${JPG}`), { type: 'image/jpeg', data: JPG })
  for (const v of [`data:image/png;base64,${JPG}`, `data:text/html;base64,${JPG}`, 'data:image/svg+xml;base64,PHN2Zz4=', 'https://x.com/a.jpg', `data:image/jpeg;base64,${JPG}` + 'A'.repeat(150000), null]) assert.equal(parsePicture(v), null)
})

test('세션: 프로필이 있으면 그 값, 없으면 구글 값 + setup, DB 를 못 읽으면 묻지 않음', () => {
  const g = { name: 'G', picture: 'https://g/p', email: 'a@b.c' }
  assert.deepEqual(sessionProfile({ profile: { id: 'kim', name: 'K', pic: null } }, g), { name: 'K', picture: null, handle: 'kim' })
  assert.deepEqual(sessionProfile({}, g), { name: 'G', picture: 'https://g/p', handle: null, setup: true })
  assert.deepEqual(sessionProfile(null, g), { name: 'G', picture: 'https://g/p', handle: null })
  assert.deepEqual([mergeMember({ uid: 'u', displayName: 'G', photoURL: 'https://g/p' }, { profile: { id: 'kim', name: 'K', pic: null } })].map((m) => [m.handle, m.name, m.picture])[0], ['kim', 'K', null])
})

async function call({ method = 'GET', query = {}, body, origin = 'https://memo.eunupark.com', cookie = 'why_session=c', docs = {} }) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b; return this }, end(b) { this.raw = b; return this } }
  const db = { collection: (c) => ({ doc: (id) => ({ get: async () => ({ exists: `${c}/${id}` in docs, data: () => docs[`${c}/${id}`] }) }) }) }
  await prefsHandler({ auth: () => ({ verifySessionCookie: async () => ({ uid: 'u1', name: 'G' }) }), db: () => db })({ method, query, body, headers: { ...(origin && { origin }), ...(cookie && { cookie }) } }, res)
  return res
}
test('GET ?id=: 쓸 수 있는지. 로그인·Origin 확인', async () => {
  const docs = { 'diary_usernames/mine.': { uid: 'u1' }, 'diary_usernames/other': { uid: 'u2' } }
  assert.deepEqual((await call({ query: { id: 'Free' }, docs })).body, { id: 'free', ok: true })
  assert.equal((await call({ query: { id: 'other' }, docs })).body.error, 'id_taken')
  assert.equal((await call({ query: { id: 'mine.' }, docs })).body.ok, true) // Connect 가 만들어 준 것은 모양이 달라도 그대로 쓸 수 있다
  assert.equal((await call({ query: { id: '__x__' }, docs })).body.error, 'id_bad')
  assert.equal((await call({ query: { id: 'free' }, cookie: null })).code, 401)
  assert.equal((await call({ query: { id: 'free' }, origin: 'https://evil.com' })).code, 403)
  assert.equal((await call({ query: { profile: '1' } })).body.profile.name, 'G')
  for (const origin of [null, 'https://evil.com']) assert.equal((await call({ method: 'POST', body: { profile: { id: 'x' } }, origin })).code, 403)
})
test('GET ?pic=: 누구나 볼 수 있고 그림으로만 나간다', async () => {
  const r = await call({ query: { pic: 'u9' }, cookie: null, origin: null, docs: { 'wae_avatars/u9': { type: 'image/jpeg', data: JPG } } })
  assert.equal(r.code, 200); assert.equal(r.headers['content-type'], 'image/jpeg'); assert.match(r.headers['cache-control'], /public, max-age=3600/); assert.equal(r.raw.toString('base64'), JPG)
  for (const pic of ['nobody', '../x', '']) assert.equal((await call({ query: { pic }, cookie: null })).code, 404)
})
