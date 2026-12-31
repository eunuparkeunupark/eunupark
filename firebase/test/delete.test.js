// 계정 삭제(apps/auth/lib/deleteAccount.js)가 에뮬레이터에서 정말 다 지우고, 남의 것은 그대로 두는지
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { deleteAccountData, deleteGuestData } from '../../apps/auth/lib/deleteAccount.js'

const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-delete' }))

test('계정 삭제: 내 문서·글·댓글·좋아요·채팅·기록이 사라지고 남의 것은 남는다', async () => {
  const seed = {
    'users/u1/memos/m1': { t: 1 }, 'users/u2/memos/m1': { t: 1 }, 'pin_users/u1': { a: 1 }, 'design_users/u1/projects/p': { a: 1 },
    'diary_users/u1': { username: 'one' }, 'diary_usernames/one': { uid: 'u1' }, 'diary_usernames/two': { uid: 'u2' },
    'diary_entries/e1': { uid: 'u1' }, 'diary_entries/e1/media/p0': { data: 'x' }, 'diary_entries/e1/comments/c': { uid: 'u2' },
    'diary_entries/e2': { uid: 'u2', likes: 2, comments: 2 }, 'diary_entries/e2/likes/u1': { a: 1 }, 'diary_entries/e2/likes/u3': { a: 1 },
    'diary_entries/e2/comments/c1': { uid: 'u1' }, 'diary_entries/e2/comments/c2': { uid: 'u3' },
    'connect_chats/u1_u2': { uids: ['u1', 'u2'] }, 'connect_chats/u1_u2/messages/m': { from: 'u2' }, 'connect_chats/u2_u3': { uids: ['u2', 'u3'] },
    'connect_days/u1/d/2026-01-01': { pts: [] }, 'connect_lists/u1': { people: { u2: { ms: 1 } } }, 'connect_lists/u2': { people: { u1: { ms: 1 }, u3: { ms: 2 } } },
    'connect_blocks/u1/u/u9': { at: 1 }, 'connect_friends/u2/u/u1': { at: 1 }, 'connect_links/u1': { close: { k: 'x' } }, 'connect_links/u1/in/u3': { close: 'x' }, 'connect_links/u2/in/u1': { friends: 'y' },
    'group_groups/solo': { ownerUid: 'u1', memberIds: ['u1'], members: { u1: { role: 'owner' } }, inviteCode: 'SOLO' }, 'group_invites/SOLO': { gid: 'solo' },
    'group_groups/g': { ownerUid: 'u1', memberIds: ['u1', 'u2'], members: { u1: { role: 'owner' }, u2: { role: 'member' } }, inviteCode: 'G' }, 'group_invites/G': { gid: 'g' },
    'group_groups/g/channels/c/messages/a': { uid: 'u1' }, 'group_groups/g/channels/c/messages/b': { uid: 'u2' },
    'chill_users/u1': { name: 'K' }, 'chill_pals/u1_u2': { u: ['u1', 'u2'] }, 'chill_rooms/r1': { owner: 'u1' }, 'chill_rooms/r1/secret/pin': { pin: '1234' }, 'chill_ai/u1_2026-01-01': { n: 1 }, 'chill_ai/all_2026-01-01': { n: 1 },
    'games_parties/P': { hostUid: 'u2', memberIds: ['u2', 'u1'], members: { u1: {}, u2: {} } },
    'keywordReactions/k/votes/u1': { type: 'hot' }, 'keywordReactions/k/votes/u2': { type: 'hot' },
    'world_visits/v1': { uid: 'u1' }, 'world_visits/v2': { uid: 'u2' }, 'world_chat_log/l1': { uid: 'u1' },
    'wae_records/u1_1': { uid: 'u1' }, 'wae_records/u10_1': { uid: 'u10' },
    'wae_reports/r1': { from: 'u1', target: 'u2' }, 'wae_reports/r2': { from: 'u2', target: 'u1' }, 'wae_members/u1': { email: 'x' }, 'wae_prefs/u1': { lang: 'ko' }, 'wae_avatars/u1': { data: 'x' },
  }
  const b = db.batch(); for (const [p, d] of Object.entries(seed)) b.set(db.doc(p), d); await b.commit()
  await deleteAccountData(db, 'u1')
  const left = {}
  for (const p of Object.keys(seed)) { const s = await db.doc(p).get(); if (s.exists) left[p] = s.data() }
  assert.deepEqual(Object.keys(left).sort(), ['chill_ai/all_2026-01-01', 'connect_chats/u2_u3', 'connect_lists/u2', 'diary_entries/e2', 'diary_entries/e2/comments/c2', 'diary_entries/e2/likes/u3',
    'diary_usernames/two', 'games_parties/P', 'group_groups/g', 'group_groups/g/channels/c/messages/b', 'group_invites/G', 'keywordReactions/k/votes/u2', 'users/u2/memos/m1',
    'wae_records/u10_1', 'wae_reports/r1', 'wae_reports/r2', 'world_visits/v2'])
  assert.deepEqual([left['diary_entries/e2'].likes, left['diary_entries/e2'].comments], [1, 1])
  assert.deepEqual(left['connect_lists/u2'].people, { u3: { ms: 2 } })
  assert.deepEqual([left['group_groups/g'].ownerUid, left['group_groups/g'].memberIds, left['group_groups/g'].members], ['u2', ['u2'], { u2: { role: 'owner' } }])
  assert.deepEqual([left['games_parties/P'].memberIds, Object.keys(left['games_parties/P'].members)], [['u2'], ['u2']])
  assert.equal(left['wae_reports/r1'].from, '')
  await deleteAccountData(db, 'u1') // 다시 불러도 괜찮다(중간에 끊겼을 때)
})

test('손님 데이터 삭제: Chill 에 남은 손님 것만 사라지고 다른 사람 것은 남는다', async () => {
  const g = 'guest_ab'
  const seed = {
    [`chill_users/${g}`]: { name: 'G' }, [`chill_pals/${g}_z1`]: { u: [g, 'z1'] }, 'chill_pals/z1_z2': { u: ['z1', 'z2'] },
    'chill_rooms/gr': { owner: g }, 'chill_rooms/gr/plan/vote': { f: {} }, 'chill_rooms/zr': { owner: 'z1' },
    [`chill_packs/${g}/p/a`]: { name: 'x' }, [`chill_ai/${g}_2026-01-01`]: { n: 1 }, [`connect_blocks/${g}/u/z1`]: { at: 1 },
    'wae_reports/gx': { from: g, target: 'z1' }, 'wae_reports/gy': { from: 'z1', target: g },
  }
  for (const [p, d] of Object.entries(seed)) await db.doc(p).set(d)
  await deleteGuestData(db, g)
  const left = []
  for (const p of Object.keys(seed)) if ((await db.doc(p).get()).exists) left.push(p)
  assert.deepEqual(left.sort(), ['chill_pals/z1_z2', 'chill_rooms/zr', 'wae_reports/gx', 'wae_reports/gy'])
  assert.equal((await db.doc('wae_reports/gx').get()).data().from, '')
})
