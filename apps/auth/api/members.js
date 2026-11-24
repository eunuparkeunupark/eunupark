// GET /api/members — WAE 가입자 목록(관리자 전용). 자세한 내용은 lib/members.js.
import { adminAuth, adminDb } from '../lib/admin.js'
import { membersHandler, parseAdminEmails } from '../lib/members.js'

const HOME_ORIGINS = ['https://eunupark.com', 'https://www.eunupark.com']

export default function handler(req, res) {
  return membersHandler({
    auth: adminAuth,
    db: adminDb,
    adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
    homeOrigins: process.env.ALLOW_LOCALHOST === '1' ? [...HOME_ORIGINS, 'http://localhost:8080'] : HOME_ORIGINS,
  })(req, res)
}
