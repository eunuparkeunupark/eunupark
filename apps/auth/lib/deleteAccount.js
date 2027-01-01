// 계정 삭제. 설정 화면(eunupark.com/settings, 웹 안내 eunupark.com/delete-account)에서 본인이 요청하면
// 그 사람의 Firestore 데이터를 모두 지우고 마지막에 Firebase Auth 계정을 지운다. 중간에 실패하면 계정이 남아 있어 다시 누르면 이어서 지운다.
// 컬렉션을 새로 만들면 아래 표에 넣을 것: firebase/firestore.rules 에 있는데 여기 없으면 test/deleteAccount.test.js 가 실패한다.
import { FieldPath, FieldValue } from 'firebase-admin/firestore'
import { json, clearCookie, readCookie } from './http.js'
import { getBlock, isAdminClaims } from './members.js'

// 문서 id 가 uid 인 것: 하위 컬렉션까지 통째로
export const BY_ID = [
  'users', 'invest_users', 'pin_users', 'connect_users', 'diary_users', 'design_users', 'video_users', 'music_users', 'imageedit_users',
  'house_users', 'world_homes', 'fitness_users', 'fitness_photos', 'games_users', 'connect_here', 'connect_seen', 'connect_days', 'connect_lists', 'connect_family',
  'connect_blocks', 'connect_friends', 'connect_links', 'chill_plus', 'chill_packs', 'chill_users', 'chill_rings', 'connect_rings', 'world_players', 'lightworld_players', 'village_players', 'wae_prefs', 'wae_avatars',
]
// 필드가 uid 인 것: [컬렉션, 필드, 'array' = 배열에 들어 있음]. 하위 컬렉션까지 지운다
export const BY_FIELD = [
  ['connect_usernames', 'uid'], ['connect_posts', 'uid'], ['diary_usernames', 'uid'], ['diary_entries', 'uid'], ['daily_entries', 'uid'],
  ['diary_follows', 'follower'], ['diary_follows', 'followee'], ['diary_notifs', 'to'], ['diary_notifs', 'from'],
  ['connect_famreq', 'from'], ['connect_famreq', 'to'], ['connect_chats', 'uids', 'array'], ['connect_calls', 'uids', 'array'],
  ['chill_rooms', 'owner'], ['chill_pals', 'u', 'array'], ['chill_push', 'uid'], ['connect_push', 'uid'], ['games_parties', 'hostUid'],
  ['world_chat', 'uid'], ['world_chat_log', 'uid'], ['world_visits', 'uid'], ['world_suggestions', 'uid'], ['world_boards', 'uid'], ['world_screens', 'uid'],
  ['world_ids', 'uid'] /* 옛 집 아이디(이제 EP 아이디로 합침) */, ['world_signals', 'from'], ['world_signals', 'to'],
  ['lightworld_chat', 'uid'], ['lightworld_chat_log', 'uid'], ['lightworld_visits', 'uid'], ['lightworld_signals', 'from'], ['lightworld_signals', 'to'],
  ['village_chat', 'uid'], ['village_chat_log', 'uid'], ['village_visits', 'uid'], ['village_signals', 'from'], ['village_signals', 'to'],
]
// 문서 id 가 `<uid>_…` 인 것
export const BY_PREFIX = ['wae_records', 'chill_ai']
// 아래 함수에서 따로 다루는 것
export const SPECIAL = ['group_groups', 'group_invites', 'keywordReactions', 'wae_reports', 'world_reports', 'wae_members']
// 개인과 연결되지 않아 남겨 두는 것(이유)
export const KEEP = {
  dailyTrends: '그날의 검색 순위', searchEvents: '계정과 연결되지 않은 임의의 방문자 번호', wae_plan: '관리자의 서비스 구조', wae_errors: '사람 정보 없는 오류 기록',
  bank: '관리자만', figures: '관리자만', figs: '관리자만', chill_turn: '하루 횟수', tbh_users: '배포 안 함, 글쓴이를 저장하지 않음', world_notices: '관리자 공지',
}

// 손님(guest_*)은 Chill 만 쓴다. 회원용 삭제는 모든 글을 훑어 읽기가 많으므로 손님은 이 표만 본다
export const GUEST_BY_ID = ['chill_users', 'chill_rings', 'chill_packs', 'chill_plus', 'connect_blocks']
export const GUEST_BY_FIELD = [['chill_rooms', 'owner'], ['chill_pals', 'u', 'array'], ['chill_push', 'uid']]
export const GUEST_BY_PREFIX = ['chill_ai']

const PAGE = 300

// 지우고 나면 다음 쪽이 앞으로 오므로 빌 때까지 다시 읽는다
async function drain(q, act) {
  for (;;) {
    const s = await q.limit(PAGE).get()
    for (let i = 0; i < s.docs.length; i += 20) await Promise.all(s.docs.slice(i, i + 20).map(act))
    if (s.size < PAGE) return
  }
}
const prefixed = (db, c, uid) => db.collection(c).orderBy(FieldPath.documentId()).startAt(`${uid}_`).endAt(`${uid}_\uf8ff`)

/** 손님 데이터만 지운다. */
export async function deleteGuestData(db, uid) {
  const wipe = (d) => db.recursiveDelete(d.ref)
  await Promise.all(GUEST_BY_FIELD.map(([c, f, kind]) => drain(db.collection(c).where(f, kind === 'array' ? 'array-contains' : '==', uid), wipe)))
  await Promise.all(GUEST_BY_PREFIX.map((c) => drain(prefixed(db, c, uid), wipe)))
  await drain(db.collection('wae_reports').where('from', '==', uid), (d) => d.ref.update({ from: '' }))
  await Promise.all(GUEST_BY_ID.map((c) => db.recursiveDelete(db.collection(c).doc(uid))))
}

/** POST /api/guest { delete: true, confirm: 'DELETE', idToken }. 손님은 쿠키가 없어 Firebase ID 토큰으로 본인을 확인한다. 회원 계정은 여기서 지울 수 없다. */
export async function handleGuestDelete(req, res, { auth, db }) {
  if (req.body?.confirm !== 'DELETE') return json(res, 400, { error: 'confirm_required' })
  const { idToken } = req.body
  if (typeof idToken !== 'string' || idToken.length < 20) return json(res, 400, { error: 'bad_request' })
  let claims
  try { claims = await auth().verifyIdToken(idToken, true) } catch { return json(res, 401, { error: 'not_signed_in' }) }
  if (!/^guest_/.test(claims.uid) && claims.firebase?.sign_in_provider !== 'anonymous') return json(res, 403, { error: 'not_guest' })
  try {
    if (await getBlock(db(), claims.uid)) return json(res, 403, { error: 'blocked' })
    await deleteGuestData(db(), claims.uid)
    await auth().deleteUser(claims.uid).catch((e) => { if (e?.code !== 'auth/user-not-found') throw e })
  } catch (err) {
    console.error('delete guest failed:', err?.code ?? err?.message)
    return json(res, 500, { error: 'delete_failed' })
  }
  return json(res, 200, { ok: true, deleted: true })
}

/** 데이터만 지운다. 돌려주는 값: 지우거나 고친 묶음 수. */
export async function deleteAccountData(db, uid) {
  let n = 0
  const wipe = async (ref) => { await db.recursiveDelete(ref); n++ }
  const wipeDoc = (d) => wipe(d.ref)

  // 함께 보낸 시간(Lists): 나를 적어 둔 상대 쪽 줄
  const list = await db.collection('connect_lists').doc(uid).get()
  for (const other of Object.keys(list.get('people') ?? {})) {
    await db.collection('connect_lists').doc(other).update(new FieldPath('people', uid), FieldValue.delete()).then(() => n++, () => {})
    await db.collection('connect_seen').doc(other).update(new FieldPath('people', uid), FieldValue.delete()).catch(() => {})
    await db.collection('connect_friends').doc(other).collection('u').doc(uid).delete()
    await db.collection('connect_links').doc(other).collection('in').doc(uid).delete()
  }

  await Promise.all(BY_FIELD.map(([c, f, kind]) => drain(db.collection(c).where(f, kind === 'array' ? 'array-contains' : '==', uid), wipeDoc)))
  await Promise.all(BY_PREFIX.map((c) => drain(prefixed(db, c, uid), wipeDoc)))

  // 남의 글에 남긴 댓글·좋아요. collectionGroup 색인이 없으므로 글마다 본다
  for (const c of ['diary_entries', 'connect_posts']) {
    for (const p of await db.collection(c).listDocuments()) {
      const [like, view, mine] = await Promise.all([p.collection('likes').doc(uid).get(), p.collection('views').doc(uid).get(), p.collection('comments').where('uid', '==', uid).get()])
      if (!like.exists && !view.exists && mine.empty) continue
      const b = db.batch()
      if (like.exists) b.delete(like.ref)
      if (view.exists) b.delete(view.ref)
      mine.docs.forEach((d) => b.delete(d.ref))
      const p0 = await p.get()
      if (p0.exists) {
        b.update(p, {
          ...(like.exists && { likes: Math.max(0, (p0.get('likes') ?? 0) - 1) }),
          ...(mine.size && { comments: Math.max(0, (p0.get('comments') ?? 0) - mine.size) }),
        })
      }
      await b.commit(); n++
    }
  }

  // WhyHot 반응
  const refs = (await db.collection('keywordReactions').listDocuments()).map((d) => d.collection('votes').doc(uid))
  for (let i = 0; i < refs.length; i += 400) { const b = db.batch(); refs.slice(i, i + 400).forEach((r) => b.delete(r)); await b.commit() }

  // 그룹: 혼자면 그룹째, 방장이면 먼저 들어온 다른 사람에게 넘기고 나간다. 내가 쓴 메시지·플랜·기록도 지운다
  for (const g of (await db.collection('group_groups').where('memberIds', 'array-contains', uid).get()).docs) {
    const d = g.data(), left = d.memberIds.filter((x) => x !== uid)
    if (!left.length) {
      if (d.inviteCode) await db.collection('group_invites').doc(d.inviteCode).delete()
      await wipe(g.ref); continue
    }
    for (const ch of await g.ref.collection('channels').listDocuments()) await drain(ch.collection('messages').where('uid', '==', uid), wipeDoc)
    for (const c of ['plans', 'log']) await drain(g.ref.collection(c).where('uid', '==', uid), wipeDoc)
    for (const f of ['from', 'to']) await drain(g.ref.collection('call_signals').where(f, '==', uid), wipeDoc)
    for (const c of ['joins', 'reads', 'call']) await g.ref.collection(c).doc(uid).delete()
    const args = ['memberIds', left, new FieldPath('members', uid), FieldValue.delete()]
    if (d.ownerUid === uid) args.push('ownerUid', left[0], new FieldPath('members', left[0], 'role'), 'owner')
    await g.ref.update(...args); n++
  }
  // 게임 파티: 내가 연 것은 위에서 지웠고, 들어가 있던 것에서 빠진다
  await drain(db.collection('games_parties').where('memberIds', 'array-contains', uid),
    (d) => d.ref.update('memberIds', FieldValue.arrayRemove(uid), new FieldPath('members', uid), FieldValue.delete()))

  // 신고: 내가 한 신고는 처리할 때까지 두되 누가 했는지는 지운다
  await drain(db.collection('wae_reports').where('from', '==', uid), (d) => d.ref.update({ from: '' }))
  await drain(db.collection('world_reports').where('uid', '==', uid), (d) => d.ref.update({ uid: '', name: '' }))

  await Promise.all(BY_ID.map((c) => wipe(db.collection(c).doc(uid))))
  await db.collection('wae_members').doc(uid).delete() // 마지막: 여기까지 왔으면 데이터는 다 지워졌다
  return n
}

/** POST { delete: true, confirm: 'DELETE' }. 다른 서브도메인의 스크립트가 부르지 못하게 메인 화면의 Origin 에서만 받는다. */
export async function handleDelete(req, res, { auth, db, adminEmails, origins }) {
  if (!origins.includes(req.headers.origin)) return json(res, 403, { error: 'bad_origin' })
  if (req.body?.confirm !== 'DELETE') return json(res, 400, { error: 'confirm_required' })
  const cookie = readCookie(req)
  if (!cookie) return json(res, 401, { error: 'not_signed_in' })
  let claims
  try { claims = await auth().verifySessionCookie(cookie, true) } catch { return json(res, 401, { error: 'not_signed_in' }) }
  // 관리자 계정을 실수로 지우지 않게, 정지·밴은 지웠다 다시 가입해 피하지 못하게
  if (isAdminClaims(claims, adminEmails)) return json(res, 403, { error: 'admin_account' })
  try {
    if (await getBlock(db(), claims.uid)) return json(res, 403, { error: 'blocked' })
    await deleteAccountData(db(), claims.uid)
    await auth().deleteUser(claims.uid).catch((e) => { if (e?.code !== 'auth/user-not-found') throw e })
  } catch (err) {
    console.error('delete account failed:', err?.code ?? err?.message)
    return json(res, 500, { error: 'delete_failed' })
  }
  res.setHeader('Set-Cookie', clearCookie())
  return json(res, 200, { ok: true, deleted: true })
}
