// POST /api/here  {lat, lng, acc, day}  (Authorization: Bearer <Firebase ID 토큰>)
// 위치 공유를 켠 사람이 Connect 를 열어 둔 동안 15초마다 보낸다.
// 남의 위치는 이 함수 안에서만 쓰고 돌려주지 않는다(클라이언트는 자기 기록만 읽는다).
//   connect_here/{uid}          {lat,lng,acc,cell,at,okAt,jumps,jumpAt}   지금 위치(서버만 읽고 씀). okAt 전에는 만남을 세지 않음(가짜 위치 막기)
//   connect_days/{uid}/d/{day}  {pts, people, updatedAt} 그날 내 경로·만남(본인만 읽음)
//   connect_lists/{uid}         {people:{uid:{secs,days,last,lastDay}}}  함께 보낸 시간(본인 또는 공개)
//   connect_seen/{uid}          {people:{uid:{days,lastDay,last}}}       50m 안 스친 날(서버만)
import { adminDb } from './_lib/admin.js'
import { endpoint, readBody } from './_lib/http.js'
import { applyPing, addDays, cellOf, cellsAround, cleanPing, trustOf, KEEP_DAYS } from './_lib/meet.js'

const MIN_GAP = 10_000
const MAX_ACC = 60

export default endpoint(['POST'], async (uid, req) => {
  const now = Date.now()
  const ping = cleanPing(readBody(req), now)
  if (!ping) return { status: 400, body: { error: 'bad_ping' } }
  const db = adminDb()
  const [userSnap, hereSnap] = await Promise.all([db.doc(`diary_users/${uid}`).get(), db.doc(`connect_here/${uid}`).get()])
  if (!userSnap.exists || userSnap.get('share') !== true) return { ok: false, sharing: false }
  if (ping.acc > MAX_ACC) return { ok: true, skipped: 'accuracy' }
  const prev = hereSnap.exists ? hereSnap.data() : null
  if (prev && now - prev.at < MIN_GAP) return { ok: true, skipped: 'too_soon' }

  const dayRef = db.doc(`connect_days/${uid}/d/${ping.day}`)
  const listRef = db.doc(`connect_lists/${uid}`)
  const seenRef = db.doc(`connect_seen/${uid}`)
  const [around, daySnap, listSnap, seenSnap] = await Promise.all([
    db.collection('connect_here').where('cell', 'in', cellsAround(ping.lat, ping.lng)).get(),
    dayRef.get(), listRef.get(), seenRef.get(),
  ])
  const others = around.docs.filter((d) => d.id !== uid).map((d) => ({ uid: d.id, ...d.data() }))
  const trust = trustOf(prev, ping, now)
  const r = applyPing({
    okAt: trust.okAt,
    me: { uid, ...ping }, prev, now, day: ping.day, others,
    dayDoc: daySnap.exists ? daySnap.data() : null,
    list: listSnap.exists ? listSnap.data() : null,
    seen: seenSnap.exists ? seenSnap.data() : null,
  })
  const batch = db.batch()
  batch.set(db.doc(`connect_here/${uid}`), { lat: ping.lat, lng: ping.lng, acc: ping.acc, cell: cellOf(ping.lat, ping.lng), at: now, ...trust })
  batch.set(dayRef, { pts: r.dayDoc.pts, people: r.dayDoc.people, updatedAt: now })
  if (Object.keys(r.listUpd).length) batch.set(listRef, { people: r.listUpd, updatedAt: now }, { merge: true })
  if (Object.keys(r.seenUpd).length) batch.set(seenRef, { people: r.seenUpd }, { merge: true })
  await batch.commit()

  // 그날 첫 핑: 오래된 하루 기록을 지운다
  if (!daySnap.exists) {
    const cutoff = addDays(ping.day, -KEEP_DAYS)
    const old = await db.collection(`connect_days/${uid}/d`).limit(80).get()
    const stale = old.docs.filter((d) => d.id < cutoff)
    if (stale.length) { const b = db.batch(); stale.forEach((d) => b.delete(d.ref)); await b.commit() }
  }
  return { ok: true, settling: trust.okAt > now, near: r.near.length, together: r.together.length }
})
