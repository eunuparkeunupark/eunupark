// WAE 가입자 목록.
//  - 기록: 로그인 페이지에서 로그인할 때(sessionLogin) wae_members/{uid} 에 이름·이메일·마지막 로그인·로그인 횟수·
//          로그인하며 들어온 서비스(return 주소의 호스트)를 남긴다. 클라이언트는 이 컬렉션을 읽거나 쓸 수 없다(규칙).
//  - 조회: GET /api/members. 관리자(ADMIN_EMAILS)만. Firebase Auth 사용자 목록(가입일·이메일 등, 기록 이전 가입자 포함)과
//          wae_members 기록을 합쳐 돌려준다. 읽기는 메인(eunupark.com)에서만 허용한다.

import { FieldValue } from 'firebase-admin/firestore'
import { json, noStore, readCookie } from './http.js'

export const MEMBERS = 'wae_members'
const HOST_RE = /^(?:[a-z0-9-]+\.)*eunupark\.com$/

export function parseAdminEmails(value) {
  return String(value ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
}

/** return 주소에서 서비스 이름(호스트)을 뽑는다. *.eunupark.com 만, 아니면 null. */
export function serviceFromReturn(returnUrl) {
  try {
    const host = new URL(String(returnUrl)).hostname.toLowerCase()
    return HOST_RE.test(host) ? host : null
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
    name: user.displayName ?? r.name ?? null,
    picture: user.photoURL ?? r.picture ?? null,
    providers: (user.providerData ?? []).map((p) => p.providerId).filter(Boolean),
    createdAt: iso(user.metadata?.creationTime),
    lastLoginAt: iso(r.lastLoginAt) ?? iso(user.metadata?.lastSignInTime),
    loginCount: typeof r.loginCount === 'number' ? r.loginCount : 0,
    services: Array.isArray(r.services) ? r.services : [],
    disabled: user.disabled === true,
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
export function membersCors(req, res, homeOrigins) {
  const origin = req.headers.origin
  res.setHeader('Vary', 'Origin')
  if (!origin) return true
  if (!homeOrigins.includes(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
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
    const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : ''
    if (claims.email_verified !== true || !deps.adminEmails.includes(email)) {
      return json(res, 403, { error: 'not_admin' })
    }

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
