// POST /api/memberStatus — 가입자 정지·밴(관리자 전용). 자세한 내용은 lib/members.js.
import { adminAuth, adminDb } from '../lib/admin.js'
import { allAdminEmails, memberStatusHandler } from '../lib/members.js'
import { adminOrigins } from '../lib/config.js'

export default function handler(req, res) {
  return memberStatusHandler({
    auth: adminAuth,
    db: adminDb,
    adminEmails: allAdminEmails(),
    homeOrigins: adminOrigins(),
  })(req, res)
}
