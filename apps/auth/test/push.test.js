import test from 'node:test'
import assert from 'node:assert/strict'
import { createECDH, createHash, randomBytes } from 'node:crypto'
import webpush from 'web-push'
import { vapidKeys, goodSub, spend, message, DAY_MAX } from '../lib/push.js'

const secret = (l) => createHash('sha256').update('k' + l).digest()
test('푸시 키: 늘 같은 키가 나오고, 그 키로 진짜 웹 푸시 요청이 만들어진다', () => {
  const k = vapidKeys(secret); assert.deepEqual(k, vapidKeys(secret))
  const d = createECDH('prime256v1'); d.generateKeys()
  const s = goodSub({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: d.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } })
  const r = webpush.generateRequestDetails({ endpoint: s.e, keys: { p256dh: s.p, auth: s.a } }, JSON.stringify(message('call', { name: 'A', rid: 'x', lang: 'ko' })), { vapidDetails: { subject: 'https://chill.eunupark.com', ...k }, TTL: 60, urgency: 'high', topic: 'a'.repeat(32) })
  assert.match(r.headers.Authorization, /^vapid t=ey/); assert.equal(r.headers['Content-Encoding'], 'aes128gcm'); assert.ok(r.body.length > 80)
})
test('푸시 횟수: 하루 상한, 다음 날 다시', () => {
  let d = null, now = 1.8e12, n = 0
  for (let i = 0; i < DAY_MAX + 20; i++) { const x = spend(d, 'call', 'u' + i, now); if (x) { d = x; n++ } }
  assert.equal(n, DAY_MAX); assert.ok(spend(d, 'call', 'z', now + 864e5))
})
