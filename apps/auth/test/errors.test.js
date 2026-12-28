import test from 'node:test'
import assert from 'node:assert/strict'
import { DAY_NEW, clean, errorId, parseError, saveError } from '../lib/errors.js'
import { CONSENT_VERSION, needsConsent } from '../lib/consent.js'

function fakeDb() {
  const m = new Map()
  const ref = (id) => ({ id })
  const snap = (id) => ({ exists: m.has(id), get: (f) => m.get(id)?.[f] })
  return { m, collection: () => ({ doc: ref }), runTransaction: (f) => f({ get: async (r) => snap(r.id), set: (r, d) => m.set(r.id, d), update: (r, d) => m.set(r.id, { ...m.get(r.id), last: d.last, n: m.get(r.id).n + 1 }) }) }
}

test('오류 글에서 이메일·주소의 물음표 뒤·긴 번호를 지운다', () => {
  assert.equal(clean('no doc for a.b@x.com at https://memo.eunupark.com/x.js?token=abc:3', 300), 'no doc for <email> at https://memo.eunupark.com/x.js:3')
  assert.equal(clean('uid AbCdEfGhIjKlMnOpQrStUvWx12 x', 300), 'uid <id> x')
})
test('본문이 오류 모양일 때만 받는다', () => {
  assert.equal(parseError(undefined), null)
  assert.equal(parseError('not json'), null)
  assert.equal(parseError({ err: { m: '' } }), null)
  assert.equal(parseError('x'.repeat(7000)), null)
  assert.deepEqual(parseError('{"err":{"m":"boom","s":"at a.js:1"}}'), { m: 'boom', s: 'at a.js:1' })
})
test('같은 오류는 한 줄로 세고, 하루에 새 종류는 정해진 만큼만', async () => {
  const db = fakeDb(), t0 = Date.UTC(2026, 0, 1)
  const a = { m: 'item 1 missing', s: 'at js/a.js:1:2' }, b = { m: 'item 22 missing', s: 'at js/a.js:9:9' }
  assert.equal(errorId('chill', a), errorId('chill', b)); assert.notEqual(errorId('chill', a), errorId('memo', a))
  await saveError(db, 'chill', a, t0); await saveError(db, 'chill', b, t0 + 1000)
  assert.equal(db.m.get(errorId('chill', a)).n, 2)
  let ok = 0
  for (let i = 0; i < DAY_NEW + 50; i++) if (await saveError(db, `s${i}`, a, t0 + 60e3 * (1 + Math.floor(i / 20)))) ok++
  assert.equal(ok, DAY_NEW - 1)
  let one = 0; for (let i = 0; i < 40; i++) if (await saveError(db, 'chill', a, t0 + 9e6)) one++
  assert.equal(one, 30, '1분에 30번까지')
})
test('동의: 지금 판에 동의했거나 이번에 동의하면 통과', () => {
  assert.equal(needsConsent({}, undefined), true)
  assert.equal(needsConsent({ consent: { v: '2020-01-01' } }, undefined), true)
  assert.equal(needsConsent({ consent: { v: CONSENT_VERSION } }, undefined), false)
  assert.equal(needsConsent({}, CONSENT_VERSION), false)
})
