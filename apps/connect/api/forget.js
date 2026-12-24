// POST /api/forget  내 위치 기록을 모두 지운다: 하루 기록(경로·만남), 지금 위치, 함께 보낸 시간, 스친 기록. 공유도 끈다.
import { adminDb } from './_lib/admin.js'
import { endpoint } from './_lib/http.js'

export default endpoint(['POST'], async (uid) => {
  const db = adminDb()
  for (;;) {
    const s = await db.collection(`connect_days/${uid}/d`).limit(200).get()
    if (s.empty) break
    const b = db.batch(); s.docs.forEach((d) => b.delete(d.ref)); await b.commit()
  }
  const b = db.batch()
  b.delete(db.doc(`connect_here/${uid}`))
  b.delete(db.doc(`connect_lists/${uid}`))
  b.delete(db.doc(`connect_seen/${uid}`))
  const user = db.doc(`diary_users/${uid}`)
  if ((await user.get()).exists) b.update(user, { share: false })
  await b.commit()
  return { ok: true }
})
