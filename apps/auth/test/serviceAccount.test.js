import test from 'node:test'
import assert from 'node:assert/strict'
import { parseServiceAccount } from '../lib/serviceAccount.js'

// 가짜 값만 사용한다(실제 키 아님)
const KEY = '-----BEGIN PRIVATE KEY-----\nMIIFAKEFAKEFAKE\nabc/def+ghi==\n-----END PRIVATE KEY-----\n'
const sa = { type: 'service_account', project_id: 'whyhot-60910', private_key_id: 'abc123', private_key: KEY, client_email: 'fb@whyhot-60910.iam.gserviceaccount.com', client_id: '1', token_uri: 'https://oauth2.googleapis.com/token' }
const pretty = JSON.stringify(sa, null, 2)
const ok = (v) => {
  const r = parseServiceAccount(v)
  assert.ok(r, 'parsed')
  assert.equal(r.project_id, 'whyhot-60910')
  assert.equal(r.client_email, sa.client_email)
  assert.equal(r.private_key, KEY)
}

test('정상 JSON (여러 줄 / 한 줄)', () => { ok(pretty); ok(JSON.stringify(sa)) })
test('앞뒤 공백·BOM', () => { ok('﻿  \n' + pretty + '\n\n') })
test('base64', () => { ok(Buffer.from(pretty).toString('base64')) })
test('전체가 따옴표로 한 번 더 감싸진 경우', () => { ok(JSON.stringify(pretty)); ok(JSON.stringify(JSON.stringify(sa))) })
test('private_key 의 \\n 이 실제 줄바꿈으로 바뀐 경우 (Vercel 붙여넣기)', () => {
  ok(pretty.replaceAll('\\n', '\n'))
  ok(JSON.stringify(sa).replaceAll('\\n', '\n'))
})
test('CRLF 줄바꿈', () => { ok(pretty.replaceAll('\\n', '\r\n').replaceAll('\n  "', '\r\n  "')) })
test('읽을 수 없는 값은 null (비밀을 노출하지 않음)', () => {
  for (const v of ['', '   ', 'hello', '{', undefined, null, 42]) assert.equal(parseServiceAccount(v), null, String(v))
})

test('JSON 이지만 필드가 빠진 값은 객체로 돌려준다 (필드 검증은 admin.js 가 service_account_incomplete 로 처리)', () => {
  assert.deepEqual(parseServiceAccount('{"a":1}'), { a: 1 })
})
