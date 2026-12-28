// POST /api/share {on, agree?}  위치 공유 켜기/끄기. 처음 켤 때는 위치 수집 동의를 따로 받는다(409 location_consent → 화면이 묻고 agree=version 으로 다시).
// 동의 기록은 wae_members/{uid}.location = { v, at }(서버만). 끄면 지금 위치(connect_here)를 바로 지운다.
// diary_users.share 는 서버만 바꾼다(규칙에서 클라이언트가 못 바꿈).
import { adminDb } from './_lib/admin.js'
import { endpoint, readBody } from './_lib/http.js'

const VERSION = '2026-12-28' // 위치 안내 글(public/today.js 의 askLocation)이 바뀌면 올린다

export default endpoint(['POST'], async (uid, req) => {
  const body = readBody(req), on = body?.on === true
  const db = adminDb()
  const user = db.doc(`diary_users/${uid}`)
  if (!(await user.get()).exists) return { status: 404, body: { error: 'no_profile' } }
  const batch = db.batch()
  if (on) {
    const member = db.doc(`wae_members/${uid}`)
    if ((await member.get()).get('location')?.v !== VERSION) {
      if (body.agree !== VERSION) return { status: 409, body: { error: 'location_consent', version: VERSION } }
      batch.set(member, { location: { v: VERSION, at: Date.now() } }, { merge: true })
    }
  }
  batch.update(user, { share: on })
  if (!on) batch.delete(db.doc(`connect_here/${uid}`))
  await batch.commit()
  return { ok: true, share: on }
})
