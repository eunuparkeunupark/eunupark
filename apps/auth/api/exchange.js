// POST /api/exchange { code }  — 코드를 커스텀 토큰으로 교환 (lib/sso.js 참고)
import { adminAuth, adminDb } from '../lib/admin.js'
import { exchangeHandler } from '../lib/sso.js'

export default exchangeHandler({
  db: adminDb,
  now: () => Date.now(),
  createCustomToken: (uid, claims) => adminAuth().createCustomToken(uid, claims),
  getUser: (uid) => adminAuth().getUser(uid),
})
