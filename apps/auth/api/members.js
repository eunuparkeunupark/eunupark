// GET /api/members — WAE 가입자 목록(관리자 전용). 자세한 내용은 lib/members.js.
import { adminAuth, adminDb } from '../lib/admin.js'
import { allAdminEmails, membersHandler } from '../lib/members.js'
import { adminOrigins } from '../lib/config.js'

export default function handler(req, res) {
  return membersHandler({
    auth: adminAuth,
    db: adminDb,
    adminEmails: allAdminEmails(),
    homeOrigins: adminOrigins(),
  })(req, res)
}
