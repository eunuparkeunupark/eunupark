// GET /api/authorize?return=<url>  — 외부 도메인 연동용 코드 발급 (lib/sso.js 참고)
import { adminAuth, adminDb } from '../lib/admin.js'
import { settings } from '../lib/config.js'
import { authorizeHandler } from '../lib/sso.js'

export default authorizeHandler({
  settings,
  db: adminDb,
  now: () => Date.now(),
  verifySession: (cookie) => adminAuth().verifySessionCookie(cookie, true),
})
