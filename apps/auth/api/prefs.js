// /api/prefs — 계정 공통 설정(언어, lib/prefs.js)과 프로필(아이디·이름·사진, lib/profile.js).
import { adminAuth, adminDb } from '../lib/admin.js'
import { prefsHandler } from '../lib/prefs.js'

export default function handler(req, res) {
  return prefsHandler({ auth: adminAuth, db: adminDb })(req, res)
}
