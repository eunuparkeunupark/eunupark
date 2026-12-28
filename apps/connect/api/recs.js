// GET /api/recs  추천. 남의 Lists·스친 기록·가족 트리를 서버에서 읽어 점수만 매기고, 이름·사진·이유만 돌려준다.
//   1) 친구의 친구: 내가 오래 함께한 사람(상위 20명)이 오래 함께한 사람
//   2) 자주 스친 사람: 50m 안에서 3일 이상 마주쳤지만 아직 아는 사이(10분)는 아님
//   3) 가족의 가족: 서로 연결된 가족 계정의 트리에 있는 계정
// 친구의 친구는 그 친구가 누구와 몇 시간 보냈는지는 알려 주지 않는다(이유엔 친구 이름만).
import { adminDb } from './_lib/admin.js'
import { endpoint } from './_lib/http.js'
import { KNOWN, scoreRecs } from './_lib/meet.js'
import { ME, normFamily, relationLabels } from '../public/family-graph.js'

const people = (s) => (s?.exists ? s.get('people') || {} : {})

export default endpoint(['GET'], async (uid) => {
  const db = adminDb()
  const [userS, listS, seenS, famS] = await Promise.all([
    db.doc(`diary_users/${uid}`).get(), db.doc(`connect_lists/${uid}`).get(),
    db.doc(`connect_seen/${uid}`).get(), db.doc(`connect_family/${uid}`).get(),
  ])
  const mine = people(listS)
  const top = Object.entries(mine).filter(([, v]) => (v?.secs || 0) >= KNOWN)
    .sort((a, b) => b[1].secs - a[1].secs).slice(0, 20).map(([u]) => u)
  const lists = {}
  if (top.length) (await db.getAll(...top.map((u) => db.doc(`connect_lists/${u}`)))).forEach((s) => { if (s.exists) lists[s.id] = people(s) })

  const family = []
  if (famS.exists) {
    const mineF = normFamily(famS.data())
    const linked = [...new Set(Object.values(mineF.nodes).map((n) => n.uid).filter((u) => u && u !== uid))].slice(0, 30)
    const inMine = new Set(linked)
    const fams = linked.length ? await db.getAll(...linked.map((u) => db.doc(`connect_family/${u}`))) : []
    for (const s of fams) {
      if (!s.exists) continue
      const theirs = normFamily(s.data())
      if (!Object.values(theirs.nodes).some((n) => n.uid === uid)) continue // 서로 연결된 경우만
      const labels = relationLabels(theirs)
      for (const [id, n] of Object.entries(theirs.nodes)) {
        if (id !== ME && n.uid && n.uid !== uid && !inMine.has(n.uid)) family.push({ uid: n.uid, via: s.id, rel: labels[id] })
      }
    }
  }

  const recs = scoreRecs({ me: uid, mine, lists, seen: people(seenS), family, hide: userS.exists ? userS.get('recHide') || [] : [] })
  const ids = [...new Set(recs.flatMap((r) => [r.uid, r.reason.via].filter(Boolean)))]
  const prof = {}
  if (ids.length) {
    (await db.getAll(...ids.map((u) => db.doc(`diary_users/${u}`)))).forEach((s) => {
      if (s.exists) prof[s.id] = { id: s.id, username: s.get('username'), name: s.get('name'), avatar: s.get('avatar') || null }
    })
  }
  return {
    recs: recs.filter((r) => prof[r.uid]).map((r) => ({
      user: prof[r.uid],
      reason: { kind: r.reason.kind, days: r.reason.days, rel: r.reason.rel, via: r.reason.via ? prof[r.reason.via] || null : null },
    })),
  }
})
