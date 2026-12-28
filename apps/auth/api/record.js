// /api/record — 서비스 이용 기록. POST = 남기기(로그인한 사람), GET = 보기(관리자). 자세한 내용은 lib/record.js.
import { adminAuth, adminDb } from '../lib/admin.js'
import { allAdminEmails } from '../lib/members.js'
import { adminOrigins } from '../lib/config.js'
import { recordHandler } from '../lib/record.js'

export default function handler(req, res) {
  return recordHandler({
    auth: adminAuth,
    db: adminDb,
    adminEmails: allAdminEmails(),
    homeOrigins: adminOrigins(),
  })(req, res)
}
