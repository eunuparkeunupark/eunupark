// POST /api/share {on}  위치 공유 켜기/끄기. 끄면 지금 위치(connect_here)를 바로 지운다.
// diary_users.share 는 서버만 바꾼다(규칙에서 클라이언트가 못 바꿈).
import { adminDb } from './_lib/admin.js'
import { endpoint, readBody } from './_lib/http.js'

export default endpoint(['POST'], async (uid, req) => {
  const on = readBody(req)?.on === true
  const db = adminDb()
  const user = db.doc(`diary_users/${uid}`)
  if (!(await user.get()).exists) return { status: 404, body: { error: 'no_profile' } }
  const batch = db.batch()
  batch.update(user, { share: on })
  if (!on) batch.delete(db.doc(`connect_here/${uid}`))
  await batch.commit()
  return { ok: true, share: on }
})
