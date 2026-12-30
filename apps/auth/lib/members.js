// WAE 가입자 목록.
//  - 기록: 로그인 페이지에서 로그인할 때(sessionLogin) wae_members/{uid} 에 이름·이메일·마지막 로그인·로그인 횟수·
//          로그인하며 들어온 서비스(return 주소의 호스트)를 남긴다. 클라이언트는 이 컬렉션을 읽거나 쓸 수 없다(규칙).
//  - 조회: GET /api/members. 관리자(ADMIN_EMAILS)만. Firebase Auth 사용자 목록(가입일·이메일 등, 기록 이전 가입자 포함)과
//          wae_members 기록을 합쳐 돌려준다. 읽기는 메인(eunupark.com)에서만 허용한다.

import { FieldValue } from 'firebase-admin/firestore'
import { json, noStore, readCookie } from './http.js'
import { profileOf } from './renew.js'

export const MEMBERS = 'wae_members'
const HOST_RE = /^(?:[a-z0-9-]+\.)*eunupark\.com$/

// 항상 관리자인 계정(코드에 고정). 환경변수 ADMIN_EMAILS 로 더 추가할 수 있다.
export const DEFAULT_ADMINS = ['tcoaep@gmail.com']

export function parseAdminEmails(value) {
  return String(value ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
}

/** 기본 관리자 + 환경변수 관리자. */
export function allAdminEmails(value = process.env.ADMIN_EMAILS) {
  return [...new Set([...DEFAULT_ADMINS, ...parseAdminEmails(value)])]
}

/** 검증된 이메일이 관리자 목록에 있으면 true. claims: { email, email_verified } */
export function isAdminClaims(claims, adminEmails = allAdminEmails()) {
  const p = profileOf(claims)
  return p.email_verified && adminEmails.includes(String(p.email ?? '').toLowerCase())
}

// ---- 계정 제한(영구 정지 banned / 기간 정지 suspended). wae_members/{uid} 에 status·reason·until 로 저장한다.
export const MAX_REASON = 300
const HOUR = 60 * 60 * 1000

/** 지금 적용 중인 제한. 없거나 기간이 끝났으면 null. */
export function activeBlock(rec, now = Date.now()) {
  if (!rec || (rec.status !== 'banned' && rec.status !== 'suspended')) return null
  const until = typeof rec.until === 'number' ? rec.until : null
  if (rec.status === 'suspended' && (until === null || until <= now)) return null
  return { status: rec.status, reason: typeof rec.reason === 'string' ? rec.reason : '', until: rec.status === 'suspended' ? until : null }
}

export async function getBlock(db, uid, now = Date.now()) {
  const snap = await db.collection(MEMBERS).doc(uid).get()
  return activeBlock(snap.exists ? snap.data() : null, now)
}

// 밴은 끝나는 시각이 없으므로 아주 먼 시각(2100-01-01)으로 적는다.
export const FOREVER_MS = 4102444800000

/**
 * Firebase 커스텀 클레임 blocked(제한이 끝나는 시각 ms). 우리 로그인 화면을 거치지 않고 Firebase 에 바로 로그인해도
 * 규칙(firebase/firestore.rules 의 signedIn)이 이 값을 보고 막는다. 다른 클레임은 그대로 두고, 풀면 blocked 만 뺀다.
 */
export function blockedClaims(existing, input) {
  const { blocked: _old, ...rest } = existing ?? {}
  if (!input.status) return rest
  return { ...rest, blocked: input.until ?? FOREVER_MS }
}

/** 관리자가 제한을 걸거나 푼다. 입력 검증은 여기서. 성공하면 { status, reason, until }. */
export function parseStatusInput(body, now = Date.now()) {
  const action = body?.action
  if (!['ban', 'suspend', 'clear'].includes(action)) return { error: 'bad_action' }
  if (typeof body?.uid !== 'string' || !body.uid || body.uid.length > 128) return { error: 'bad_uid' }
  if (action === 'clear') return { uid: body.uid, status: null, reason: '', until: null }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!reason) return { error: 'reason_required' }
  if (reason.length > MAX_REASON) return { error: 'reason_too_long' }
  if (action === 'ban') return { uid: body.uid, status: 'banned', reason, until: null }
  const hours = Number(body.hours)
  if (!Number.isFinite(hours) || hours < 1 || hours > 24 * 365) return { error: 'bad_duration' }
  return { uid: body.uid, status: 'suspended', reason, until: now + Math.round(hours * HOUR) }
}

/** 옛 why<앱>.eunupark.com 호스트를 현재 이름(<앱>.eunupark.com)으로. whyhot 만 그대로. */
export function currentHost(host) {
  return String(host).replace(/^why(?!hot\.)(?=[a-z0-9])/, '')
}

/** return 주소에서 서비스 이름(호스트)을 뽑는다. *.eunupark.com 만, 아니면 null. 옛 why 이름은 현재 이름으로 적는다. */
export function serviceFromReturn(returnUrl) {
  try {
    const host = new URL(String(returnUrl)).hostname.toLowerCase()
    return HOST_RE.test(host) ? currentHost(host) : null
  } catch {
    return null
  }
}

/** 로그인 기록. 실패해도 로그인은 막지 않는다(호출부에서 catch). */
export async function recordLogin(db, decoded, returnUrl) {
  const service = serviceFromReturn(returnUrl)
  const data = {
    uid: decoded.uid,
    email: decoded.email ?? null,
    name: decoded.name ?? null,
    picture: decoded.picture ?? null,
    provider: decoded.firebase?.sign_in_provider ?? null,
    lastLoginAt: FieldValue.serverTimestamp(),
    loginCount: FieldValue.increment(1),
  }
  if (service) data.services = FieldValue.arrayUnion(service)
  await db.collection(MEMBERS).doc(decoded.uid).set(data, { merge: true })
}

const iso = (v) => {
  if (!v) return null
  if (typeof v.toDate === 'function') return v.toDate().toISOString()
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Firebase Auth 사용자 + wae_members 기록 → 표 한 줄. */
export function mergeMember(user, rec) {
  const r = rec ?? {}
  return {
    uid: user.uid,
    email: user.email ?? r.email ?? null,
    handle: r.profile?.id ?? null, // EP 아이디
    name: r.profile?.name ?? user.displayName ?? r.name ?? null,
    picture: r.profile?.id ? r.profile.pic ?? null : user.photoURL ?? r.picture ?? null,
    providers: (user.providerData ?? []).map((p) => p.providerId).filter(Boolean),
    createdAt: iso(user.metadata?.creationTime),
    lastLoginAt: iso(r.lastLoginAt) ?? iso(user.metadata?.lastSignInTime),
    loginCount: typeof r.loginCount === 'number' ? r.loginCount : 0,
    services: Array.isArray(r.services) ? [...new Set(r.services.map(currentHost))] : [],
    disabled: user.disabled === true,
    status: activeBlock(r)?.status ?? null,
    reason: activeBlock(r)?.reason ?? '',
    until: activeBlock(r)?.until ?? null,
  }
}

async function listAllUsers(auth, max = 10000) {
  const users = []
  let token
  do {
    const page = await auth.listUsers(1000, token)
    users.push(...page.users)
    token = page.pageToken
  } while (token && users.length < max)
  return users
}

/** 메인 페이지(eunupark.com)에서만 읽을 수 있게 하는 CORS. 다른 서브도메인 앱에는 응답을 보여주지 않는다. */
export function membersCors(req, res, homeOrigins, methods = 'GET') {
  const origin = req.headers.origin
  res.setHeader('Vary', 'Origin')
  if (!origin) return true
  if (!homeOrigins.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Methods', `${methods}, OPTIONS`)
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Max-Age', '600')
  return true
}

/**
 * GET /api/members
 * deps: { auth: () => Auth, db: () => Firestore, adminEmails: string[], homeOrigins: string[] }
 * 응답: 200 { members, total } | 401 { error:'not_signed_in' } | 403 { error:'not_admin'|'admin_not_configured'|'bad_origin' }
 */
export function membersHandler(deps) {
  return async function handler(req, res) {
    const allowed = membersCors(req, res, deps.homeOrigins)
    if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET, OPTIONS')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    if (!allowed) return json(res, 403, { error: 'bad_origin' })

    const cookie = readCookie(req)
    if (!cookie) return json(res, 401, { error: 'not_signed_in' })
    let claims
    try {
      claims = await deps.auth().verifySessionCookie(cookie, true)
    } catch {
      return json(res, 401, { error: 'not_signed_in' })
    }
    if (!deps.adminEmails.length) return json(res, 403, { error: 'admin_not_configured' })
    if (!isAdminClaims(claims, deps.adminEmails)) return json(res, 403, { error: 'not_admin' })

    try {
      const [users, snap] = await Promise.all([listAllUsers(deps.auth()), deps.db().collection(MEMBERS).get()])
      const recs = new Map(snap.docs.map((d) => [d.id, d.data()]))
      const members = users
        .map((u) => mergeMember(u, recs.get(u.uid)))
        .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
      noStore(res)
      return json(res, 200, { members, total: members.length })
    } catch (err) {
      console.error('members failed:', err?.code ?? err?.message)
      return json(res, 500, { error: 'members_failed' })
    }
  }
}

/**
 * POST /api/memberStatus  { uid, action:'ban'|'suspend'|'clear', reason?, hours? }
 * 관리자만. 자기 자신과 다른 관리자는 건드릴 수 없다. 제한을 걸면 그 사람의 로그인 세션을 폐기한다.
 * deps: { auth, db, adminEmails, homeOrigins, now? }
 */
export function memberStatusHandler(deps) {
  return async function handler(req, res) {
    const allowed = membersCors(req, res, deps.homeOrigins, 'POST')
    if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    if (!allowed || !req.headers.origin) return json(res, 403, { error: 'bad_origin' })

    const cookie = readCookie(req)
    if (!cookie) return json(res, 401, { error: 'not_signed_in' })
    let claims
    try {
      claims = await deps.auth().verifySessionCookie(cookie, true)
    } catch {
      return json(res, 401, { error: 'not_signed_in' })
    }
    if (!isAdminClaims(claims, deps.adminEmails)) return json(res, 403, { error: 'not_admin' })

    const input = parseStatusInput(req.body, deps.now?.() ?? Date.now())
    if (input.error) return json(res, 400, { error: input.error })
    if (input.uid === claims.uid) return json(res, 400, { error: 'cannot_target_self' })

    try {
      const target = await deps.auth().getUser(input.uid)
      if (target.email && deps.adminEmails.includes(String(target.email).toLowerCase())) return json(res, 400, { error: 'cannot_target_admin' })
      const data = { status: input.status, reason: input.reason, until: input.until, statusAt: Date.now(), statusBy: claims.uid }
      await deps.db().collection(MEMBERS).doc(input.uid).set(data, { merge: true })
      await deps.auth().setCustomUserClaims(input.uid, blockedClaims(target.customClaims, input))
      // 이미 발급된 세션·토큰을 끊는다(제한을 거는 경우에만)
      if (input.status) await deps.auth().revokeRefreshTokens(input.uid)
      noStore(res)
      return json(res, 200, { ok: true, status: input.status, reason: input.reason, until: input.until })
    } catch (err) {
      if (err?.code === 'auth/user-not-found') return json(res, 404, { error: 'user_not_found' })
      console.error('memberStatus failed:', err?.code ?? err?.message)
      return json(res, 500, { error: 'status_failed' })
    }
  }
}
