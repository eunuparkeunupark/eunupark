// GET /api/services — 메인(eunupark.com) 서비스 태그 목록(공개). 자세한 내용은 lib/services.js.
import { adminDb } from '../lib/admin.js'
import { applyCors } from '../lib/http.js'
import { servicesHandler } from '../lib/services.js'

export default servicesHandler({ db: adminDb, cors: (req, res) => applyCors(req, res, 'GET', { credentials: false }) })
