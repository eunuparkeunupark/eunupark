// POST /api/prefs — 계정 공통 설정(언어) 저장. 자세한 내용은 lib/prefs.js.
import { adminAuth, adminDb } from '../lib/admin.js'
import { prefsHandler } from '../lib/prefs.js'

export default function handler(req, res) {
  return prefsHandler({ auth: adminAuth, db: adminDb })(req, res)
}
