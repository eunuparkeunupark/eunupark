// POST /api/guest — EP World(world.eunupark.com)·Light World(lightworld.eunupark.com)의 손님 입장: 로그인 없이 이름만 쳐서 들어오는 사람에게
// guest_<랜덤> uid 의 커스텀 토큰을 준다(이메일 없음, 클레임 guest:true). 브라우저가 Firebase 로그인을 기억하므로
// 같은 브라우저는 다음에도 같은 손님 uid 로 들어온다. 다른 서비스는 손님을 받지 않는다(Origin 이 world·lightworld 일 때만).

import { randomBytes } from 'node:crypto'
import { adminAuth } from '../lib/admin.js'
import { applyCors, json } from '../lib/http.js'

export const GUEST_ORIGINS = /^https:\/\/((light)?world|chill)\.eunupark\.com$/i

// 한 IP 가 손님 계정을 끝없이 찍어 내지 못하게(함수 인스턴스마다 세는 가벼운 제한). 학교·카페처럼 IP 를 같이 쓰는 곳도 넉넉한 값.
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_IP = 60
const seen = new Map()
export function allowGuest(ip, now = Date.now()) {
  if (seen.size > 5000) for (const [k, v] of seen) if (v.until <= now) seen.delete(k)
  const v = seen.get(ip)
  if (!v || v.until <= now) { seen.set(ip, { n: 1, until: now + WINDOW_MS }); return true }
  return ++v.n <= MAX_PER_IP
}

export default async function handler(req, res) {
  const origin = req.headers.origin
  const allowed = applyCors(req, res, 'POST', { credentials: false }) && !!origin && GUEST_ORIGINS.test(origin)
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS')
    return json(res, 405, { error: 'method_not_allowed' })
  }
  if (!allowed) return json(res, 403, { error: 'bad_origin' })
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  if (ip && !allowGuest(ip)) return json(res, 429, { error: 'too_many' })
  try {
    const uid = 'guest_' + randomBytes(10).toString('hex')
    const customToken = await adminAuth().createCustomToken(uid, { guest: true })
    return json(res, 200, { uid, customToken })
  } catch (e) {
    console.error('guest token failed', e?.code || e)
    return json(res, 500, { error: 'guest_failed' })
  }
}
