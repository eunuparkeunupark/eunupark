// GET /api/services — 메인(eunupark.com) 서비스 태그 목록. 자세한 내용은 lib/services.js.
// 기본은 공개 목록. ?private=1 은 관리자 세션 쿠키가 확인될 때만 비공개 서비스를 돌려준다.
import { adminAuth, adminDb } from '../lib/admin.js'
import { applyCors, readCookie } from '../lib/http.js'
import { allAdminEmails, isAdminClaims } from '../lib/members.js'
import { servicesHandler } from '../lib/services.js'

async function isAdmin(req) {
  const cookie = readCookie(req)
  if (!cookie) return false
  const claims = await adminAuth().verifySessionCookie(cookie, true)
  return isAdminClaims(claims, allAdminEmails())
}

export default servicesHandler({
  db: adminDb,
  isAdmin,
  cors: (req, res, credentials) => applyCors(req, res, 'GET', { credentials: !!credentials }),
})
