/**
 * AI 를 쓰는 API(/api/why, /api/lookup, /api/ai/chat)의 입구: 로그인한 사람만, 사람마다 횟수 제한.
 * 토큰은 Authorization 이 아니라 X-Id-Token 헤더로 받는다. Vercel CDN 은 Authorization 이 있는 요청을 캐시하지 않아서
 * s-maxage 로 AI 비용을 아끼던 것이 없어지기 때문이다(캐시에 있는 답은 누구나 받아도 비용이 들지 않는다).
 */

const FB_KEY = process.env.VITE_FIREBASE_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0'
const OK_MS = 5 * 60 * 1000
const seen = new Map() // 토큰 → { uid, until }
const used = new Map() // `${kind}:${uid}` → 부른 시각들

/** 확인된 사용자 uid. 로그인 안 함·만료·손님(guest)·익명·정지된 계정이면 null */
export async function userOf(req, now = Date.now()) {
  const raw = req.headers?.['x-id-token']
  const token = typeof raw === 'string' ? raw : ''
  if (!token || token.length > 6000) return null
  const hit = seen.get(token)
  if (hit && hit.until > now) return hit.uid
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
    signal: AbortSignal.timeout(6000),
  })
  if (!r.ok) return null
  const user = ((await r.json()).users || [])[0]
  if (!user?.localId || user.disabled) return null
  // 방금 Google 이 확인한 토큰이라 안의 클레임을 믿을 수 있다
  let claims = {}
  try {
    claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }
  if (claims.guest === true || claims.firebase?.sign_in_provider === 'anonymous') return null
  if (Number(claims.blocked) > now) return null // 정지·밴(auth 의 memberStatus 가 넣는 클레임)
  if (seen.size > 500) seen.clear()
  seen.set(token, { uid: user.localId, until: Math.min(now + OK_MS, (Number(claims.exp) || 0) * 1000) })
  return user.localId
}

/** 10분에 max 번까지. 함수 인스턴스마다 세는 값이라 정확한 상한은 아니고 연속 호출을 막는 용도 */
export function allow(kind, uid, max, now = Date.now()) {
  const key = `${kind}:${uid}`
  const list = (used.get(key) || []).filter((t) => now - t < 600000)
  if (list.length >= max) return false
  list.push(now)
  if (used.size > 2000) used.clear()
  used.set(key, list)
  return true
}

/** 통과하면 true. 아니면 응답을 보내고 false */
export async function guard(req, res, kind, max) {
  let uid = null
  try {
    uid = await userOf(req)
  } catch {
    uid = null
  }
  res.setHeader('Cache-Control', 'no-store')
  if (!uid) {
    res.status(401).json({ error: '로그인이 필요합니다.' })
    return false
  }
  if (!allow(kind, uid, max)) {
    res.status(429).json({ error: '잠시 뒤 다시 시도해 주세요.' })
    return false
  }
  return true
}

const LOCALES = new Set(['en', 'ko', 'ja', 'zh', 'es', 'fr'])
export const cleanLocale = (value) => (LOCALES.has(value) ? value : 'ko')
export const cleanRegion = (value) => (String(value || '').toUpperCase() === 'US' ? 'US' : 'KR')
export const MAX_QUERY = 100
