// 글을 볼 수 있는지 서버에서: firestore.rules 의 diaryCanSee 와 같은 조건(한쪽을 바꾸면 둘 다, 테스트 firebase/test/see.test.js 가 맞춰 봄).
const isUid = (v) => typeof v === 'string' && /^[\w:-]{1,128}$/.test(v)
const isId = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)
const no = (status, error) => ({ status, body: { error } })
const MAX = 300

/** uid 가 owner 에게: 2 친한 친구 · 1 친구(주인이 넣음 또는 예전 서로 팔로우) · 0 아님·차단당함 */
export async function levelOf(db, uid, owner) {
  const [fr, block, a, b] = await db.getAll(db.doc(`connect_friends/${owner}/u/${uid}`), db.doc(`connect_blocks/${owner}/u/${uid}`),
    db.doc(`diary_follows/${uid}_${owner}`), db.doc(`diary_follows/${owner}_${uid}`))
  if (block.exists) return 0
  if (fr.exists) return fr.get('close') === true ? 2 : 1
  return a.exists && b.exists ? 1 : 0
}
const open = (vis, self, level) => vis === 'anyone' || vis === 'members' || self || (vis === 'friends' && level >= 1) || (vis === 'close' && level === 2)

/** 누구나 글(anyone)은 브라우저가 늘 바로 읽을 수 있으니 뺀다 */
export async function seeIds(db, uid, owner) {
  if (!isUid(owner)) return no(400, 'bad_owner')
  const [level, posts] = await Promise.all([levelOf(db, uid, owner), db.collection('diary_entries').where('uid', '==', owner).select('visibility').get()])
  return { ids: posts.docs.filter((d) => d.get('visibility') !== 'anyone' && open(d.get('visibility'), uid === owner, level)).map((d) => d.id).sort().slice(0, MAX) }
}

async function find(db, uid, id) {
  if (!isId(id)) return null
  const s = await db.doc(`diary_entries/${id}`).get()
  if (!s.exists) return null
  const owner = s.get('uid')
  return open(s.get('visibility'), uid === owner, await levelOf(db, uid, owner)) ? s : null
}
// 없는 글과 못 보는 글은 같은 답
export async function seeEntry(db, uid, id) {
  const s = await find(db, uid, id)
  if (!s) return no(403, 'permission-denied')
  const d = s.data()
  return { entry: { ...d, createdAt: d.createdAt?.toMillis?.() ?? null } }
}
export async function seePart(db, uid, id, sub, n) {
  if (!['photos', 'media'].includes(sub) || !Number.isInteger(n) || n < 0 || n > 99) return no(400, 'bad_part')
  if (!await find(db, uid, id)) return no(403, 'permission-denied')
  const s = await db.doc(`diary_entries/${id}/${sub}/${n}`).get()
  return { data: s.exists ? s.get('data') : null }
}
