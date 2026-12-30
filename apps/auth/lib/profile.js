// EP 프로필(아이디·이름·사진). 모든 서비스가 같이 쓴다. 가입하면 아이디를 정해야 넘어간다(화면은 public/profile.js, 로그인 화면과 eunupark.com/settings).
//  - wae_members/{uid}.profile = { id, name, pic, at, idAt }  서버만. 이게 없으면 /api/session 이 user.setup=true → client.js 가 로그인 화면으로 보낸다
//  - diary_usernames/{id} = { uid }  아이디 주인(겹치지 않게). Connect 가 쓰던 것을 그대로 모든 서비스의 등록부로 쓴다
//  - diary_users/{uid} 의 username·name·avatar  Connect 프로필(누구나 읽음). 같은 트랜잭션에서 맞춘다
//  - wae_avatars/{uid} = { type, data, at }  올린 사진. 누구나 GET /api/prefs?pic=<uid>&v=<at> 로 본다
//  - Firebase Auth 의 displayName·photoURL 도 맞춰서 firebase User 를 읽는 앱에도 같은 이름·사진이 나온다
import { FieldValue } from 'firebase-admin/firestore'
import { settings } from './config.js'
import { applyCors, json, readCookie } from './http.js'
import { activeBlock, allAdminEmails, isAdminClaims, MEMBERS } from './members.js'
import { profileOf } from './renew.js'

export const NAMES = 'diary_usernames'
export const USERS = 'diary_users'
export const AVATARS = 'wae_avatars'
export const NAME_MAX = 40 // Connect 규칙(diaryValidProfile)과 같게
export const ID_EVERY_MS = 14 * 24 * 60 * 60 * 1000 // 아이디는 정한 뒤 14일마다 한 번 바꿀 수 있다
const PIC_MAX = 150000

// 규칙의 '^[a-z0-9_.]{3,24}$' 안에서 더 좁게: 점으로 시작·끝나거나 이어지지 않고, Firestore 가 못 쓰는 __…__ 도 아니게
const ID_RE = /^(?!.*\.\.)(?!__.*__$)[a-z0-9_][a-z0-9_.]{1,22}[a-z0-9_]$/
// 운영자로 속이거나 화면 주소·빈 값과 헷갈리는 것
const RESERVED = new Set(('admin administrator eunupark eunu_park eunu.park ep_official official support help helpdesk system root owner staff team mod moderator security '
  + 'ep_world ep_chill world chill connect memo studio games study invest fitness pin group whyhot settings login logout signup account privacy terms '
  + 'deleted guest anonymous unknown null undefined none user users everyone all here you bot').split(' '))
const NEVER = new Set(['deleted', 'guest', 'null', 'undefined'])

export const cleanId = (v) => (typeof v === 'string' ? v.trim().replace(/^@/, '').toLowerCase() : '')
/** 쓸 수 없는 모양이면 이유, 괜찮으면 null */
export function idProblem(id, admin = false) {
  if (!ID_RE.test(id)) return 'id_bad'
  if (NEVER.has(id) || (RESERVED.has(id) && !admin)) return 'id_reserved'
  return null
}

/** 이름: 줄바꿈·제어 문자·글자 방향을 바꾸는 문자를 빼고 한 줄로. 보이는 글자가 없으면 '' */
export function cleanName(v) {
  if (typeof v !== 'string') return ''
  const s = v.normalize('NFC').replace(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu, ' ').replace(/\s+/g, ' ').trim()
  const cut = [...s].reduce((a, c) => (a.length + c.length <= NAME_MAX ? a + c : a), '')
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(cut) ? cut : ''
}

/** 사진 data URL → { type, data(base64) }. JPEG·PNG·WebP 만, 앞 바이트까지 확인. 아니면 null */
export function parsePicture(v) {
  const m = typeof v === 'string' && v.length <= PIC_MAX && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v)
  if (!m) return null
  const b = Buffer.from(m[2], 'base64')
  const ok = m[1] === 'jpeg' ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    : m[1] === 'png' ? b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'
  return ok ? { type: `image/${m[1]}`, data: m[2] } : null
}
const webPic = (v) => (typeof v === 'string' && v.length <= 900 && /^https:\/\//.test(v) ? v : null)
export const picUrl = (uid, at, origin = settings().authOrigin) => `${origin}/api/prefs?pic=${encodeURIComponent(uid)}&v=${at}`

/** 세션에 실을 이름·사진·아이디. member 가 null(DB 를 못 읽음)이면 구글 값 그대로 두고 setup 도 묻지 않는다. */
export function sessionProfile(member, google) {
  const p = member?.profile
  if (p?.id) return { name: p.name, picture: p.pic ?? null, handle: p.id }
  return { name: google.name, picture: google.picture, handle: null, ...(member && { setup: true }) }
}

/** 설정 화면을 채울 지금 값. 처음이면 Connect 에서 쓰던 것(아이디·이름·사진) → 구글 순으로 */
export async function readProfile(db, claims, now = Date.now()) {
  const [m, u] = await Promise.all([db.collection(MEMBERS).doc(claims.uid).get(), db.collection(USERS).doc(claims.uid).get()])
  const p = m.exists ? m.data().profile : null, d = u.exists ? u.data() : null, g = profileOf(claims)
  if (p?.id) return { set: true, id: p.id, name: p.name, picture: p.pic ?? null, nextIdAt: p.idAt + ID_EVERY_MS > now ? p.idAt + ID_EVERY_MS : null }
  return { set: false, id: d?.username ?? '', name: cleanName(d?.name ?? g.name ?? ''), picture: d ? d.avatar ?? null : webPic(g.picture), nextIdAt: null }
}

/**
 * 저장. input: { id?, name?, picture? } — 없는 것은 그대로, picture: null = 사진 없음, data URL = 새 사진.
 * 돌려주는 값: { profile } 또는 { error, nextIdAt? }
 */
export async function saveProfile(db, claims, input, { now = Date.now(), admin = false } = {}) {
  const uid = claims.uid, g = profileOf(claims)
  let up = null
  if (typeof input.picture === 'string') { up = parsePicture(input.picture); if (!up) return { error: 'picture_bad' } }
  const col = (c) => db.collection(c)
  return db.runTransaction(async (tx) => {
    const [ms, us] = await Promise.all([tx.get(col(MEMBERS).doc(uid)), tx.get(col(USERS).doc(uid))])
    const member = ms.exists ? ms.data() : {}, old = member.profile?.id ? member.profile : null, user = us.exists ? us.data() : null
    if (activeBlock(member, now)) return { error: 'blocked' }

    const id = input.id === undefined && old ? old.id : cleanId(input.id)
    if (!id) return { error: 'id_required' }
    const had = old?.id ?? user?.username ?? null, moved = id !== had
    let taken = null
    if (moved || !old) {
      // Connect 가 자동으로 만들어 준 아이디를 그대로 쓰겠다면 모양은 다시 따지지 않는다(예약어는 따짐)
      const bad = idProblem(id, admin); if (bad && (moved || bad !== 'id_bad')) return { error: bad }
      if (moved && old && old.idAt + ID_EVERY_MS > now) return { error: 'id_too_soon', nextIdAt: old.idAt + ID_EVERY_MS }
      taken = await tx.get(col(NAMES).doc(id))
      if (taken.exists && taken.data().uid !== uid) return { error: 'id_taken' }
    }
    const name = input.name === undefined && old ? old.name : cleanName(input.name)
    if (!name) return { error: 'name_required' }

    // 사진: 새로 올림 / 지움 / 그대로(처음이면 Connect 사진 → 구글 사진)
    let pic = input.picture === null ? null : old ? old.pic ?? null : user ? user.avatar ?? null : g.picture
    if (!up && typeof pic === 'string' && pic.startsWith('data:')) up = parsePicture(pic)
    pic = up ? picUrl(uid, now) : webPic(pic)

    const profile = { id, name, pic, at: now, idAt: moved || !old ? now : old.idAt }
    if (up) tx.set(col(AVATARS).doc(uid), { ...up, at: now })
    else if (input.picture === null) tx.delete(col(AVATARS).doc(uid))
    if (taken && !taken.exists) tx.set(col(NAMES).doc(id), { uid })
    // 이메일 앞부분으로 자동으로 만들었던 아이디는 놓아주고, 직접 정했던 옛 아이디는 옛 링크가 살아 있고 남이 못 쓰게 그대로 둔다
    if (moved && !old && had) tx.delete(col(NAMES).doc(had))
    if (user) tx.update(col(USERS).doc(uid), { username: id, name, avatar: pic })
    else tx.set(col(USERS).doc(uid), { username: id, name, bio: '', avatar: pic, accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 0, createdAt: FieldValue.serverTimestamp(), notifSeenAt: FieldValue.serverTimestamp() })
    tx.set(col(MEMBERS).doc(uid), { profile }, { merge: true })
    return { profile }
  })
}

const STATUS = { blocked: 403, id_taken: 409, id_too_soon: 409 }
const out = (p) => ({ id: p.id, name: p.name, picture: p.pic })

// /api/prefs 에 합친 것(함수 12개 한도). 처리했으면 true
//   GET ?pic=<uid>    올린 사진(누구나, 로그인 없이)
//   GET ?profile=1    내 지금 값
//   GET ?id=<아이디>  쓸 수 있는지 { ok, error? }
//   POST { profile }  저장
export async function handleProfile(req, res, deps) {
  const q = req.query ?? {}
  if (req.method === 'GET' && typeof q.pic === 'string') { await sendPicture(res, deps, q.pic); return true }
  const saving = req.method === 'POST' && req.body?.profile && typeof req.body.profile === 'object'
  const asking = req.method === 'GET' && (q.profile !== undefined || typeof q.id === 'string')
  if (!saving && !asking) return false
  const allowed = applyCors(req, res, 'GET, POST')
  if (!allowed || (saving && !req.headers.origin)) { json(res, 403, { error: 'bad_origin' }); return true }
  const cookie = readCookie(req)
  let claims = null
  if (cookie) { try { claims = await deps.auth().verifySessionCookie(cookie, true) } catch { /* 아래에서 401 */ } }
  if (!claims) { json(res, 401, { error: 'not_signed_in' }); return true }
  try {
    const db = deps.db(), admin = isAdminClaims(claims, allAdminEmails())
    if (!saving && typeof q.id === 'string') {
      const id = cleanId(q.id), bad = idProblem(id, admin)
      const s = /^[a-z0-9_.]{3,24}$/.test(id) && !/^__.*__$/.test(id) ? await db.collection(NAMES).doc(id).get() : null
      const mine = s?.exists && s.data().uid === claims.uid
      const error = s?.exists && !mine ? 'id_taken' : mine && bad === 'id_bad' ? null : bad
      json(res, 200, { id, ok: !error, ...(error && { error }) }); return true
    }
    if (!saving) { json(res, 200, { profile: await readProfile(db, claims) }); return true }
    const r = await saveProfile(db, claims, req.body.profile, { admin })
    if (r.error) { json(res, STATUS[r.error] ?? 400, r); return true }
    // 실패해도 세션이 우리 값을 먼저 쓰므로 괜찮다
    await Promise.resolve().then(() => deps.auth().updateUser(claims.uid, { displayName: r.profile.name, photoURL: r.profile.pic })).catch((e) => console.error('profile updateUser failed:', e?.code ?? e?.message))
    json(res, 200, { ok: true, profile: out(r.profile) })
  } catch (err) {
    console.error('profile failed:', err?.code ?? err?.message)
    json(res, 500, { error: 'save_failed' })
  }
  return true
}

async function sendPicture(res, deps, uid) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return json(res, 404, { error: 'not_found' })
  let d = null
  try { const s = await deps.db().collection(AVATARS).doc(uid).get(); d = s.exists ? s.data() : null } catch (err) { console.error('avatar failed:', err?.code ?? err?.message); return json(res, 500, { error: 'failed' }) }
  if (!d) return json(res, 404, { error: 'not_found' })
  res.setHeader('Content-Type', d.type)
  res.setHeader('Access-Control-Allow-Origin', '*')
  // 주소에 바뀐 시각(v)이 들어 있다. 계정을 지우면 한 시간 안에 CDN 에서도 사라지게 길게 두지 않는다
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600')
  res.status(200).end(Buffer.from(d.data, 'base64'))
}
