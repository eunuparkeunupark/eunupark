// 프로필 공유 링크: 열쇠(k)가 붙은 주소를 연 회원을 링크 주인의 친구/친한 친구로 넣는다(connect_friends, 막는 것은 늘 쓰던 규칙 diaryCanSee).
// connect_links/{주인} { friends:{k,at}, close:{k,at} } + in/{연 사람} { friends:k, close:k, told } — 읽기·쓰기 모두 서버만.
// 연 사람에게는 알림 'shared' 하나(told): 홈 피드가 이것으로 나를 친구로 넣은 사람을 안다(data.js privateEntries). 없으면 프로필에서만 보인다.
import { randomBytes } from 'node:crypto'

export const LEVELS = { friends: 1, close: 2 }
const isLevel = (v) => Object.hasOwn(LEVELS, v)
const isKey = (v) => typeof v === 'string' && /^[\w-]{22}$/.test(v)
const isUid = (v) => typeof v === 'string' && /^[\w:-]{1,128}$/.test(v)
const no = (status, error) => ({ status, body: { error } })
const timeId = (now) => `${String(1e13 - now).padStart(13, '0')}${randomBytes(4).toString('hex')}` // 최신이 먼저(data.js 와 같음)

/** 내 링크의 열쇠. 없으면 만들고, reset 이면 새로 만들어 옛 링크를 끊는다(이미 친구가 된 사람은 그대로). */
export async function myLink(db, uid, level, reset, now = Date.now()) {
  if (!isLevel(level)) return no(400, 'bad_level')
  const ref = db.doc(`connect_links/${uid}`)
  return db.runTransaction(async (t) => {
    const [link, user] = await t.getAll(ref, db.doc(`diary_users/${uid}`))
    if (!user.exists) return no(404, 'no_profile')
    const had = link.get(level)?.k
    if (had && !reset) return { k: had }
    const k = randomBytes(16).toString('base64url')
    t.set(ref, { [level]: { k, at: now } }, { merge: true })
    return { k }
  })
}

/**
 * uid 가 owner 의 링크를 열었다. 올리기만 하고 내리지 않는다.
 * 주인이 뺀 사람이 같은 링크로 다시 들어오지 못하게, 한 사람은 같은 열쇠를 한 번만 쓴다. 차단·틀린 열쇠는 모두 같은 답.
 */
export async function openLink(db, uid, owner, k, now = Date.now()) {
  if (!isUid(owner) || !isKey(k)) return no(404, 'link_off')
  if (owner === uid) return { self: true }
  const mine = db.doc(`connect_links/${owner}/in/${uid}`), friend = db.doc(`connect_friends/${owner}/u/${uid}`)
  return db.runTransaction(async (t) => {
    const [link, used, fr, block, me] = await t.getAll(db.doc(`connect_links/${owner}`), mine, friend, db.doc(`connect_blocks/${owner}/u/${uid}`), db.doc(`diary_users/${uid}`))
    const level = Object.keys(LEVELS).find((l) => link.get(l)?.k === k)
    if (!level || block.exists || !me.exists) return no(404, 'link_off')
    const tell = () => {
      t.set(mine, { [level]: k, told: true }, { merge: true })
      if (used.get('told') !== true) t.set(db.doc(`diary_notifs/${timeId(now)}`), { to: uid, from: owner, kind: 'shared', entryId: null, createdAt: new Date(now) })
    }
    const has = !fr.exists ? 0 : fr.get('close') === true ? 2 : 1
    if (has >= LEVELS[level]) { if (used.get(level) !== k || used.get('told') !== true) tell(); return { level } }
    if (used.get(level) === k) return no(404, 'link_off')
    t.set(friend, { at: new Date(now), ...(level === 'close' && { close: true }) })
    tell()
    t.set(db.doc(`diary_notifs/${timeId(now)}`), { to: owner, from: uid, kind: level === 'close' ? 'link_close' : 'link', entryId: null, createdAt: new Date(now) })
    return { level }
  })
}
