// POST /api/logout  { everywhere?: boolean }
// { delete: true, confirm: 'DELETE' } 면 계정과 데이터를 지운다(lib/deleteAccount.js, 함수 12개 한도라 여기에 합침).
// 쿠키를 지운다. everywhere=true 면 refresh token 도 폐기해 모든 기기의 세션을 끊는다.

import { adminAuth, adminDb } from '../lib/admin.js'
import { allAdminEmails } from '../lib/members.js'
import { homeOrigins } from '../lib/config.js'
import { handleDelete } from '../lib/deleteAccount.js'
import { applyCors, clearCookie, json, readCookie } from '../lib/http.js'

export const config = { maxDuration: 60 }

export default async function handler(req, res) {
  const allowed = applyCors(req, res, 'POST')
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS')
    return json(res, 405, { error: 'method_not_allowed' })
  }
  // Origin 이 없는 POST 는 브라우저의 cross-site 폼 전송일 수 있어 거부한다
  if (!allowed || !req.headers.origin) return json(res, 403, { error: 'bad_origin' })

  if (req.body?.delete === true) return handleDelete(req, res, { auth: adminAuth, db: adminDb, adminEmails: allAdminEmails(), origins: homeOrigins() })

  const cookie = readCookie(req)
  if (cookie && req.body?.everywhere === true) {
    try {
      const auth = adminAuth()
      const claims = await auth.verifySessionCookie(cookie, false)
      await auth.revokeRefreshTokens(claims.uid)
    } catch (err) {
      console.error('revoke failed:', err?.code ?? err?.message)
    }
  }
  res.setHeader('Set-Cookie', clearCookie())
  return json(res, 200, { ok: true })
}
