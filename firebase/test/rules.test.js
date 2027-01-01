// Firestore 보안 규칙 테스트 (에뮬레이터). 실행: cd firebase/test && npm test
// 게시용 규칙 파일 하나(firebase/firestore.rules)를 앱별 시나리오로 검증한다.
import assert from 'node:assert/strict'
import test, { after, before, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, writeBatch, serverTimestamp, increment, query, where, deleteField,
} from 'firebase/firestore'

let env
const OWNER = 'tcoaep@gmail.com'

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-wae',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})
after(async () => { await env?.cleanup() })
beforeEach(async () => { await env.clearFirestore() })

// 로그인 형태별 클라이언트
const anon = () => env.unauthenticatedContext().firestore()
const user = (uid, claims = {}) => env.authenticatedContext(uid, claims).firestore()
// SSO(커스텀 토큰): email 클레임 없이 서버가 실어준 sso_email 만 있다
const ssoUser = (uid, email, verified = true) => user(uid, { sso_email: email, sso_email_verified: verified })
// 기존 Google 로그인: 표준 email 클레임
const googleUser = (uid, email, verified = true) => user(uid, { email, email_verified: verified })
const seed = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()))

/* ───────────── whymemo ───────────── */
test('memo: 본인 메모만 읽고 쓴다', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'users/u1/memos/m1'), { t: 1 }))
  await assertSucceeds(getDoc(doc(user('u1'), 'users/u1/memos/m1')))
  await assertFails(getDoc(doc(user('u2'), 'users/u1/memos/m1')))
  await assertFails(setDoc(doc(user('u2'), 'users/u1/memos/m2'), { t: 1 }))
  await assertFails(getDoc(doc(anon(), 'users/u1/memos/m1')))
})

/* ───────────── WAE 관리자 Plan (wae_plan) ───────────── */
test('wae_plan: 검증된 관리자 이메일만 읽고 쓴다', async () => {
  await assertSucceeds(setDoc(doc(ssoUser('a1', OWNER), 'wae_plan/main'), { state: '{}' }))
  await assertSucceeds(getDoc(doc(ssoUser('a1', OWNER), 'wae_plan/main')))
  await assertFails(getDoc(doc(ssoUser('u2', 'other@x.com'), 'wae_plan/main')))
  await assertFails(setDoc(doc(ssoUser('u2', 'other@x.com'), 'wae_plan/main'), { state: 'x' }))
  await assertFails(setDoc(doc(ssoUser('a1', OWNER, false), 'wae_plan/main'), { state: 'x' }))   // 미인증 이메일
  await assertFails(getDoc(doc(user('u3'), 'wae_plan/main')))                                      // 이메일 클레임 없음
  await assertFails(getDoc(doc(anon(), 'wae_plan/main')))
})

/* ───────────── whystudy (SSO 이메일 클레임) ───────────── */
test('study: SSO 로그인(sso_email 클레임)한 소유자는 문제 은행을 읽고 쓴다', async () => {
  await seed((db) => setDoc(doc(db, 'bank/c000'), { questions: [] }))
  await assertSucceeds(getDoc(doc(ssoUser('u1', OWNER), 'bank/c000')))
  await assertSucceeds(setDoc(doc(ssoUser('u1', OWNER), 'figs/q1'), { m: 'x' }))
})

test('study: 기존 Google 로그인(email 클레임)한 소유자도 그대로 허용', async () => {
  await seed((db) => setDoc(doc(db, 'bank/c000'), { questions: [] }))
  await assertSucceeds(getDoc(doc(googleUser('u1', OWNER), 'bank/c000')))
})

test('study: 다른 이메일·미인증 이메일·익명은 거부', async () => {
  await seed((db) => setDoc(doc(db, 'bank/c000'), { questions: [] }))
  await assertFails(getDoc(doc(ssoUser('u2', 'other@x.com'), 'bank/c000')))
  await assertFails(getDoc(doc(ssoUser('u1', OWNER, false), 'bank/c000')))
  await assertFails(getDoc(doc(googleUser('u1', OWNER, false), 'bank/c000')))
  await assertFails(getDoc(doc(user('u1'), 'bank/c000')), '이메일 클레임이 전혀 없는 토큰')
  await assertFails(getDoc(doc(anon(), 'bank/c000')))
})

test('study: 풀이 기록은 소유자 본인 uid 아래만', async () => {
  await assertSucceeds(setDoc(doc(ssoUser('u1', OWNER), 'users/u1/attempts/a1'), { s: 1 }))
  await assertFails(setDoc(doc(ssoUser('u1', OWNER), 'users/u9/attempts/a1'), { s: 1 }))
  await assertFails(setDoc(doc(ssoUser('u2', 'other@x.com'), 'users/u2/attempts/a1'), { s: 1 }))
})

/* ───────────── whyinvest ───────────── */
test('invest: invest_users 는 본인 문서, 허용 필드, 100개 이하만', async () => {
  const db = user('u1')
  await assertSucceeds(setDoc(doc(db, 'invest_users/u1'), { favs: ['AAPL'], updatedAt: serverTimestamp() }))
  await assertSucceeds(getDoc(doc(db, 'invest_users/u1')))
  await assertFails(setDoc(doc(db, 'invest_users/u1'), { favs: [], hacked: true }))
  await assertFails(setDoc(doc(db, 'invest_users/u1'), { favs: Array.from({ length: 101 }, (_, i) => `S${i}`) }))
  await assertFails(setDoc(doc(user('u2'), 'invest_users/u1'), { favs: [] }))
  await assertFails(getDoc(doc(user('u2'), 'invest_users/u1')))
})

test('invest: 서버 전용 컬렉션(invest_meta 등)은 클라이언트 접근 불가', async () => {
  await assertFails(getDoc(doc(user('u1'), 'invest_meta/cron')))
  await assertFails(setDoc(doc(user('u1'), 'invest_issues/US'), { x: 1 }))
})

/* ───────────── pin ───────────── */
test('pin: pin_users 는 본인만', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'pin_users/u1'), { items: [] }))
  await assertFails(getDoc(doc(user('u2'), 'pin_users/u1')))
  await assertFails(setDoc(doc(anon(), 'pin_users/u1'), { items: [] }))
})

test('design: design_users/{uid} 아래 projects·images 는 본인만, 다른 하위 컬렉션은 거부', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'design_users/u1/projects/p1'), { name: 'A', data: '[]', updated: 1 }))
  await assertSucceeds(setDoc(doc(user('u1'), 'design_users/u1/images/i1'), { data: 'data:image/png;base64,AA' }))
  await assertSucceeds(getDoc(doc(user('u1'), 'design_users/u1/projects/p1')))
  await assertFails(getDoc(doc(user('u2'), 'design_users/u1/projects/p1')))
  await assertFails(setDoc(doc(user('u2'), 'design_users/u1/projects/p2'), { name: 'B' }))
  await assertFails(setDoc(doc(anon(), 'design_users/u1/images/i2'), { data: '' }))
  await assertFails(setDoc(doc(user('u1'), 'design_users/u1/other/x'), { a: 1 }))
})

test('video: video_users/{uid}/projects 는 본인만, 필드·크기 제한, 다른 하위 컬렉션은 거부', async () => {
  const P = { name: 'No name 1', w: 1920, h: 1080, duration: 3, updated: 1, data: '{"clips":[]}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'video_users/u1/projects/p1'), P))
  await assertSucceeds(getDoc(doc(user('u1'), 'video_users/u1/projects/p1')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'video_users/u1/projects/p1')))
  await assertFails(getDoc(doc(user('u2'), 'video_users/u1/projects/p1')))
  await assertFails(setDoc(doc(user('u2'), 'video_users/u1/projects/p2'), P))
  await assertFails(setDoc(doc(anon(), 'video_users/u1/projects/p3'), P))
  await assertFails(setDoc(doc(user('u1'), 'video_users/u1/projects/p4'), { ...P, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'video_users/u1/projects/p5'), { ...P, data: { clips: [] } }))
  await assertFails(setDoc(doc(user('u1'), 'video_users/u1/projects/p6'), { ...P, data: 'x'.repeat(900001) }))
  await assertFails(setDoc(doc(user('u1'), 'video_users/u1/media/m1'), { a: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'video_users/u1'), { a: 1 }))
})

test('music: music_users/{uid}/projects·presets 는 본인만, 필드·크기 제한, 다른 하위 컬렉션은 거부', async () => {
  const P = { name: 'No name', bpm: 140, duration: 13.7, updated: 1, data: '{"channels":[],"patterns":[],"tracks":[],"clips":[]}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'music_users/u1/projects/p1'), P))
  await assertSucceeds(getDoc(doc(user('u1'), 'music_users/u1/projects/p1')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'music_users/u1/projects/p1')))
  await assertFails(getDoc(doc(user('u2'), 'music_users/u1/projects/p1')))
  await assertFails(setDoc(doc(user('u2'), 'music_users/u1/projects/p2'), P))
  await assertFails(setDoc(doc(anon(), 'music_users/u1/projects/p3'), P))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/projects/p4'), { ...P, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/projects/p5'), { ...P, data: { clips: [] } }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/projects/p6'), { ...P, data: 'x'.repeat(900001) }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/projects/p7'), { ...P, bpm: '140' }))
  const R = { name: 'My lead', plugin: 'synth', cat: 'Lead', tags: ['Rage', 'Trap'], updated: 1, data: '{"v":2,"cutoff":70}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'music_users/u1/presets/r1'), R))
  await assertSucceeds(getDoc(doc(user('u1'), 'music_users/u1/presets/r1')))
  await assertFails(getDoc(doc(user('u2'), 'music_users/u1/presets/r1')))
  await assertFails(setDoc(doc(user('u2'), 'music_users/u1/presets/r2'), R))
  await assertFails(setDoc(doc(anon(), 'music_users/u1/presets/r3'), R))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/presets/r4'), { ...R, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/presets/r5'), { ...R, tags: 'Rage' }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/presets/r6'), { ...R, data: 'x'.repeat(8001) }))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'music_users/u1/presets/r1')))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1/samples/s1'), { a: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'music_users/u1'), { a: 1 }))
})

test('fitness: fitness_users/{uid}/plans/main 은 본인만, 필드·크기 제한, 다른 문서·하위 컬렉션은 거부', async () => {
  const P = { updated: 1, data: '{"days":[]}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'fitness_users/u1/plans/main'), P))
  await assertSucceeds(getDoc(doc(user('u1'), 'fitness_users/u1/plans/main')))
  await assertFails(getDoc(doc(user('u2'), 'fitness_users/u1/plans/main')))
  await assertFails(setDoc(doc(user('u2'), 'fitness_users/u1/plans/main'), P))
  await assertFails(setDoc(doc(anon(), 'fitness_users/u1/plans/main'), P))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/plans/other'), P))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/plans/main'), { ...P, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/plans/main'), { ...P, data: { days: [] } }))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/plans/main'), { ...P, updated: 'now' }))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/plans/main'), { ...P, data: 'x'.repeat(200001) }))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1/logs/l1'), P))
  await assertFails(setDoc(doc(user('u1'), 'fitness_users/u1'), { a: 1 }))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'fitness_users/u1/plans/main')))
})

test('fitness: fitness_photos/{uid}/shots 몸 사진은 본인만, 이름·필드·크기·형식 제한', async () => {
  const P = { updated: 1, data: 'data:image/jpeg;base64,AAAA' }, at = (u, id = '2026-12-28-front') => doc(u, `fitness_photos/u1/shots/${id}`)
  await assertSucceeds(setDoc(at(user('u1')), P))
  await assertSucceeds(setDoc(at(user('u1'), '2026-12-28-back'), { ...P, data: P.data + 'A'.repeat(800000) }))
  await assertSucceeds(getDoc(at(user('u1'))))
  await assertFails(getDoc(at(user('u2'))))
  await assertFails(getDoc(at(anon())))
  await assertFails(setDoc(at(user('u2')), P))
  await assertFails(deleteDoc(at(user('u2'))))
  await assertFails(setDoc(at(user('u1'), 'x'), P))
  await assertFails(setDoc(at(user('u1')), { ...P, extra: 1 }))
  await assertFails(setDoc(at(user('u1')), { ...P, data: 'data:text/html,hi' }))
  await assertFails(setDoc(at(user('u1')), { ...P, data: P.data + 'A'.repeat(900001) }))
  await assertSucceeds(deleteDoc(at(user('u1'))))
})

test('house: house_users/{uid}/projects 는 본인만, 필드·크기 제한, 다른 하위 컬렉션은 거부', async () => {
  const P = { name: 'House', thumb: 'data:image/jpeg;base64,AAAA', updated: 1, data: '{"walls":[]}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'house_users/u1/projects/h1'), P))
  await assertSucceeds(getDoc(doc(user('u1'), 'house_users/u1/projects/h1')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'house_users/u1/projects/h1')))
  await assertFails(getDoc(doc(user('u2'), 'house_users/u1/projects/h1')))
  await assertFails(setDoc(doc(user('u2'), 'house_users/u1/projects/h2'), P))
  await assertFails(setDoc(doc(anon(), 'house_users/u1/projects/h3'), P))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1/projects/h4'), { ...P, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1/projects/h5'), { ...P, data: { walls: [] } }))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1/projects/h6'), { ...P, data: 'x'.repeat(800001) }))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1/projects/h7'), { ...P, thumb: 'x'.repeat(100001) }))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1/other/o1'), { a: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'house_users/u1'), { a: 1 }))
})

test('world: world_homes/{uid} 집은 본인만, 필드·크기 제한, 손님·비로그인은 거부', async () => {
  const at = (db, id = 'u1') => doc(db, 'world_homes/' + id), P = { uid: 'u1', data: '{"v":1,"items":[]}', ts: 1 }
  await assertSucceeds(getDoc(at(user('u1'))), '아직 없는 집도 읽힘')
  await assertSucceeds(setDoc(at(user('u1')), P))
  await assertSucceeds(setDoc(at(user('u1')), { ...P, ts: 2 }))
  await assertSucceeds(getDoc(at(user('u1'))))
  await assertFails(getDoc(at(user('u2'))))
  await assertFails(getDoc(at(anon())))
  await assertFails(setDoc(at(user('u2')), P))
  await assertFails(setDoc(at(user('u2'), 'u2'), P), '남의 uid')
  await assertFails(setDoc(at(user('u1')), { ...P, extra: 1 }))
  await assertFails(setDoc(at(user('u1')), { ...P, data: { items: [] } }))
  await assertFails(setDoc(at(user('u1')), { ...P, data: 'x'.repeat(60001) }))
  await assertFails(deleteDoc(at(user('u2'))))
  await assertSucceeds(deleteDoc(at(user('u1'))))
})

test('world: 집에 같이 있는 사람(here) — 그 집에 들어올 수 있는 사람만 서로 보고 자기 줄만 쓴다, 차단·나만이면 막힘, 오래된 줄은 누구나 치움', async () => {
  const L = (db, home = 'h1') => collection(db, `world_homes/${home}/here`), R = (db, who, home = 'h1') => doc(db, `world_homes/${home}/here/${who}`), row = { sess: 's1', name: 'N', handle: 'n', photo: '', x: 1, z: 2, ry: 0, ts: Date.now() }
  // 집 문서가 없거나 나만이면 주인만
  await assertFails(getDocs(L(user('v1'))))
  await assertSucceeds(getDocs(L(user('h1'))))
  await assertSucceeds(setDoc(doc(user('h1'), 'world_homes/h1'), { uid: 'h1', data: '', ts: 1, vis: 'only' }))
  await assertFails(getDocs(L(user('v1'))))
  await assertFails(setDoc(R(user('v1'), 'v1'), row))
  // 모두: 회원이면 서로 보고 자기 줄만
  await assertSucceeds(setDoc(doc(user('h1'), 'world_homes/h1'), { vis: 'all' }, { merge: true }))
  await assertSucceeds(setDoc(R(user('h1'), 'h1'), row))
  await assertSucceeds(setDoc(R(user('v1'), 'v1'), row))
  await assertSucceeds(setDoc(R(user('v2'), 'v2'), { ...row, ts: Date.now() }))
  assert.equal((await getDocs(L(user('v1')))).size, 3)
  await assertFails(setDoc(R(user('v1'), 'v2'), row), '남의 줄')
  await assertFails(setDoc(R(user('v1'), 'v1'), { ...row, extra: 1 }))
  await assertFails(getDocs(L(anon())))
  await assertFails(getDocs(L(user('guest_1', { guest: true }))))
  await assertFails(setDoc(R(user('guest_1', { guest: true }), 'guest_1'), row))
  await assertFails(deleteDoc(R(user('v1'), 'v2')), '지금 있는 사람 줄')
  await assertSucceeds(setDoc(R(user('v2'), 'v2'), { ...row, ts: Date.now() - 600000 }))
  await assertSucceeds(deleteDoc(R(user('v1'), 'v2')), '오래된 줄 치우기')
  // 차단하면 그 사람은 못 보고 못 들어오지만 자기 줄은 지울 수 있다
  await assertSucceeds(setDoc(doc(user('h1'), 'connect_blocks/h1/u/v1'), { at: serverTimestamp(), name: 'x' }))
  await assertFails(getDocs(L(user('v1'))))
  await assertFails(setDoc(R(user('v1'), 'v1'), row))
  await assertSucceeds(deleteDoc(R(user('v1'), 'v1')))
  // 친구만
  await assertSucceeds(setDoc(doc(user('h1'), 'world_homes/h1'), { vis: 'friends' }, { merge: true }))
  await assertFails(getDocs(L(user('v3'))))
  await assertSucceeds(setDoc(doc(user('h1'), 'connect_friends/h1/u/v3'), { at: serverTimestamp() }))
  await assertSucceeds(getDocs(L(user('v3'))))
  await assertSucceeds(setDoc(R(user('v3'), 'v3'), row))
  await assertSucceeds(deleteDoc(R(user('h1'), 'v3')), '집주인은 치울 수 있다')
})

test('world: 집 공개 범위 — 모두/친구만/나만, 차단하면 못 봄, 집 아이디는 따로 못 만든다(EP 아이디 하나)', async () => {
  const H = (db, id) => doc(db, 'world_homes/' + id), base = { uid: 'u1', data: '', ts: 1, vis: 'all', name: 'N', look: '1234', bio: '안녕' }
  await assertFails(setDoc(H(user('u1'), 'u1'), { ...base, id: 'momo' }), '집 아이디를 새로 적기')
  await assertSucceeds(setDoc(H(user('u1'), 'u1'), base))
  await assertFails(setDoc(H(user('u1'), 'u1'), { id: 'momo' }, { merge: true }))
  await assertFails(setDoc(doc(user('u1'), 'world_ids/momo'), { uid: 'u1', ts: 1 }))
  await assertFails(getDoc(doc(user('u1'), 'world_ids/momo')))
  await assertFails(getDocs(collection(user('u2'), 'world_homes')))
  // 모두
  await assertSucceeds(getDoc(H(user('u2'), 'u1')))
  await assertFails(getDoc(H(user('guest_1', { guest: true }), 'u1')))
  await assertFails(getDoc(H(anon(), 'u1')))
  await assertFails(setDoc(H(user('u2'), 'u1'), { data: 'x' }, { merge: true }), '남의 집 고치기')
  // 저장은 가구만 바꿔도 공개 범위가 남는다
  await assertSucceeds(setDoc(H(user('u1'), 'u1'), { uid: 'u1', data: '{"v":2}', ts: 5 }, { merge: true }))
  assert.equal((await getDoc(H(user('u1'), 'u1'))).data().vis, 'all')
  // 나만
  await assertSucceeds(setDoc(H(user('u1'), 'u1'), { vis: 'only' }, { merge: true }))
  await assertFails(getDoc(H(user('u2'), 'u1')))
  // 친구만: Connect 친구 또는 Chill 친구(수락한 것만)
  await assertSucceeds(setDoc(H(user('u1'), 'u1'), { vis: 'friends' }, { merge: true }))
  await assertFails(getDoc(H(user('u2'), 'u1')))
  await assertSucceeds(setDoc(doc(user('u1'), 'connect_friends/u1/u/u2'), { at: serverTimestamp() }))
  await assertSucceeds(getDoc(H(user('u2'), 'u1')))
  await assertFails(getDoc(H(user('u3'), 'u1')))
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'chill_pals/u1_u3'), { u: ['u1', 'u3'], by: 'u1', ok: false, n: {}, at: 1 }))
  await assertFails(getDoc(H(user('u3'), 'u1')), '아직 수락 안 함')
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'chill_pals/u1_u3'), { u: ['u1', 'u3'], by: 'u1', ok: true, n: {}, at: 1 }))
  await assertSucceeds(getDoc(H(user('u3'), 'u1')))
  // 차단하면 친구여도, 모두에게 열려 있어도 못 봄
  await assertSucceeds(setDoc(doc(user('u1'), 'connect_blocks/u1/u/u2'), { at: serverTimestamp(), name: 'x' }))
  await assertFails(getDoc(H(user('u2'), 'u1')))
  await assertSucceeds(setDoc(H(user('u1'), 'u1'), { vis: 'all' }, { merge: true }))
  await assertFails(getDoc(H(user('u2'), 'u1')))
  await assertSucceeds(getDoc(H(user('u4'), 'u1')))
  // 예전에 집 아이디를 적어 둔 집: 그대로 저장·지우기는 되고 바꾸기는 안 된다
  await env.withSecurityRulesDisabled((c) => setDoc(H(c.firestore(), 'u5'), { ...base, uid: 'u5', id: 'old5' }))
  await assertSucceeds(setDoc(H(user('u5'), 'u5'), { vis: 'only' }, { merge: true }))
  await assertFails(setDoc(H(user('u5'), 'u5'), { id: 'new5' }, { merge: true }))
  await assertSucceeds(setDoc(H(user('u5'), 'u5'), { ...base, uid: 'u5' }))
  await assertSucceeds(deleteDoc(H(user('u5'), 'u5')))
  // 이상한 값
  for (const bad of [{ vis: 'x' }, { bio: 'x'.repeat(121) }, { name: 'x'.repeat(41) }, { look: '<b>' }, { extra: 1 }]) await assertFails(setDoc(H(user('u1'), 'u1'), bad, { merge: true }), JSON.stringify(bad))
})

test('imageedit: imageedit_users/{uid}/projects·presets 는 본인만, 필드·크기 제한, 다른 하위 컬렉션은 거부', async () => {
  const P = { name: 'Photo', w: 4000, h: 3000, thumb: 'data:image/jpeg;base64,AAAA', updated: 1, data: '{"s":{}}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'imageedit_users/u1/projects/p1'), P))
  await assertSucceeds(getDoc(doc(user('u1'), 'imageedit_users/u1/projects/p1')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'imageedit_users/u1/projects/p1')))
  await assertFails(getDoc(doc(user('u2'), 'imageedit_users/u1/projects/p1')))
  await assertFails(setDoc(doc(user('u2'), 'imageedit_users/u1/projects/p2'), P))
  await assertFails(setDoc(doc(anon(), 'imageedit_users/u1/projects/p3'), P))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/projects/p4'), { ...P, extra: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/projects/p5'), { ...P, data: { s: {} } }))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/projects/p6'), { ...P, data: 'x'.repeat(800001) }))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/projects/p7'), { ...P, thumb: 'x'.repeat(100001) }))
  const R = { name: 'Warm', updated: 1, data: '{"temp":20}' }
  await assertSucceeds(setDoc(doc(user('u1'), 'imageedit_users/u1/presets/r1'), R))
  await assertSucceeds(getDoc(doc(user('u1'), 'imageedit_users/u1/presets/r1')))
  await assertFails(getDoc(doc(user('u2'), 'imageedit_users/u1/presets/r1')))
  await assertFails(setDoc(doc(user('u2'), 'imageedit_users/u1/presets/r2'), R))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/presets/r3'), { ...R, s: {} }))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1/images/i1'), { a: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'imageedit_users/u1'), { a: 1 }))
})

/* ───────────── 옛 공용 경로는 닫혀 있어야 한다 ───────────── */
test('통합 후: 옛 users/{uid} 문서 자체는 아무도 못 쓴다(앱 간 덮어쓰기 방지)', async () => {
  await assertFails(setDoc(doc(user('u1'), 'users/u1'), { favs: [] }))
  await assertFails(setDoc(doc(user('u1'), 'parties/ABCDE'), { hostUid: 'u1' }))
  await assertFails(setDoc(doc(user('u1'), 'posts/p1'), { uid: 'u1' }))
})

test('SSO 코드(ssoCodes)는 클라이언트가 읽거나 쓸 수 없다(서버 Admin 전용)', async () => {
  await seed((db) => setDoc(doc(db, 'ssoCodes/h1'), { uid: 'u1' }))
  await assertFails(getDoc(doc(user('u1'), 'ssoCodes/h1')))
  await assertFails(setDoc(doc(user('u1'), 'ssoCodes/h2'), { uid: 'u1' }))
})

/* ───────────── whyhot ───────────── */
test('hot: 반응은 공개 읽기, 본인 표만 허용된 타입으로', async () => {
  await seed((db) => setDoc(doc(db, 'keywordReactions/k1'), { keyword: 'a', region: 'KR', updatedAt: 1 }))
  await assertSucceeds(getDoc(doc(anon(), 'keywordReactions/k1')))
  await assertSucceeds(setDoc(doc(user('u1'), 'keywordReactions/k1/votes/u1'), { type: 'hot', updatedAt: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'keywordReactions/k1/votes/u1'), { type: 'nope', updatedAt: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'keywordReactions/k1/votes/u2'), { type: 'hot', updatedAt: 1 }))
})

/* ───────────── whyconnect ───────────── */
async function connectSignup(db, uid, username) {
  const b = writeBatch(db)
  b.set(doc(db, `connect_usernames/${username}`), { uid })
  b.set(doc(db, `connect_users/${uid}`), { username, name: 'Eunu', bio: '', avatar: null, createdAt: serverTimestamp() })
  return b.commit()
}

test('connect: 첫 로그인 — 사용자명 선점과 프로필 생성을 한 배치로 (getAfter)', async () => {
  await assertSucceeds(connectSignup(user('u1'), 'u1', 'me_'))
  await assertSucceeds(getDoc(doc(anon(), 'connect_users/u1')))
})

test('connect: 사용자명만 따로 선점하거나, 남의 사용자명/규칙 밖 사용자명은 거부', async () => {
  await assertFails(setDoc(doc(user('u1'), 'connect_usernames/solo'), { uid: 'u1' }))
  await assertSucceeds(connectSignup(user('u1'), 'u1', 'taken'))
  await assertFails(connectSignup(user('u2'), 'u2', 'taken'), '이미 있는 사용자명')
  await assertFails(connectSignup(user('u3'), 'u3', 'AB'), '대문자·3자 미만')
})

test('connect: 프로필은 이름·소개·사진만 수정, 사용자명은 못 바꾼다', async () => {
  await connectSignup(user('u1'), 'u1', 'me_')
  await assertSucceeds(updateDoc(doc(user('u1'), 'connect_users/u1'), { name: 'New', bio: 'hi', avatar: null }))
  await assertFails(updateDoc(doc(user('u1'), 'connect_users/u1'), { username: 'other' }))
  await assertFails(updateDoc(doc(user('u2'), 'connect_users/u1'), { name: 'x' }))
})

const article = (uid) => ({
  uid, title: 'Hello', type: 'post', blocks: [{ side: 'left', html: '<p>hi</p>' }], excerpt: 'hi',
  thumb: null, thumbPath: null, width: 1, height: 1, views: 0, likes: 0, comments: 0, createdAt: serverTimestamp(),
})

test('connect: 글(Post) 작성 — Storage 없이 되는 경로', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'connect_posts/p1'), article('u1')))
  await assertFails(setDoc(doc(user('u2'), 'connect_posts/p2'), article('u1')), '남의 uid 로 작성')
  await assertFails(setDoc(doc(user('u1'), 'connect_posts/p3'), { ...article('u1'), likes: 5 }), '카운터 조작')
})

test('connect: 사진 글의 mediaPath 는 connect/posts/{본인uid}/ 아래여야 한다', async () => {
  const photo = (path) => ({
    uid: 'u1', title: 'pic', type: 'photo', media: 'https://x/y.jpg', mediaPath: path, thumb: null, thumbPath: null,
    width: 10, height: 10, views: 0, likes: 0, comments: 0, createdAt: serverTimestamp(),
  })
  await assertSucceeds(setDoc(doc(user('u1'), 'connect_posts/p1'), photo('connect/posts/u1/a.jpg')))
  await assertFails(setDoc(doc(user('u1'), 'connect_posts/p2'), photo('posts/u1/a.jpg')), '통합 전 경로')
  await assertFails(setDoc(doc(user('u1'), 'connect_posts/p3'), photo('connect/posts/u2/a.jpg')), '남의 폴더')
})

test('connect: 좋아요 — like 문서와 카운터를 함께 바꿀 때만 (existsAfter)', async () => {
  await seed((db) => setDoc(doc(db, 'connect_posts/p1'), { ...article('u1'), createdAt: 1 }))
  const db = user('u2')
  const like = writeBatch(db)
  like.set(doc(db, 'connect_posts/p1/likes/u2'), { createdAt: serverTimestamp() })
  like.update(doc(db, 'connect_posts/p1'), { likes: increment(1) })
  await assertSucceeds(like.commit())
  await assertFails(updateDoc(doc(user('u3'), 'connect_posts/p1'), { likes: increment(1) }), 'like 문서 없이 카운터만')
  await assertSucceeds(updateDoc(doc(anon(), 'connect_posts/p1'), { views: increment(1) }), '조회수는 누구나 +1')
})

test('connect: 글 삭제는 작성자만', async () => {
  await seed((db) => setDoc(doc(db, 'connect_posts/p1'), { ...article('u1'), createdAt: 1 }))
  await assertFails(deleteDoc(doc(user('u2'), 'connect_posts/p1')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'connect_posts/p1')))
})

/* ───────────── whygames ───────────── */
test('games: 프로필은 로그인하면 읽기, 쓰기는 본인만', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'games_users/u1'), { character: { skin: 1 } }))
  await assertSucceeds(getDoc(doc(user('u2'), 'games_users/u1')))
  await assertFails(getDoc(doc(anon(), 'games_users/u1')))
  await assertFails(setDoc(doc(user('u2'), 'games_users/u1'), { character: null }))
})

test('games: 파티는 방장만 만들고, 코드로만 조회(목록 불가)', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'games_parties/ABCDE'), { hostUid: 'u1', members: {}, memberIds: ['u1'] }))
  await assertFails(setDoc(doc(user('u2'), 'games_parties/FGHIJ'), { hostUid: 'u1' }))
  await assertSucceeds(getDoc(doc(user('u2'), 'games_parties/ABCDE')))
  await assertFails(getDocs(collection(user('u2'), 'games_parties')))
  await assertSucceeds(updateDoc(doc(user('u2'), 'games_parties/ABCDE'), { memberIds: ['u1', 'u2'] }), '참가: members 만 변경')
  await assertFails(updateDoc(doc(user('u2'), 'games_parties/ABCDE'), { hostUid: 'u2' }), '방장 탈취')
})

/* ───────────── WAE 가입자 목록 ───────────── */
test('wae_members: 클라이언트는 본인 문서도 읽기·쓰기·목록 불가(서버 전용)', async () => {
  await seed((db) => setDoc(doc(db, 'wae_members/u1'), { email: 'a@x.com', loginCount: 1 }))
  await assertFails(getDoc(doc(user('u1'), 'wae_members/u1')))
  await assertFails(getDoc(doc(ssoUser('u1', OWNER), 'wae_members/u1')), '소유자 이메일이어도')
  await assertFails(getDocs(collection(user('u1'), 'wae_members')))
  await assertFails(setDoc(doc(user('u1'), 'wae_members/u1'), { loginCount: 999 }))
  await assertFails(getDoc(doc(anon(), 'wae_members/u1')))
})

test('wae_records: 이용 기록은 서버 전용(본인·관리자 이메일도 직접은 못 읽고 못 씀)', async () => {
  await seed((db) => setDoc(doc(db, 'wae_records/u1_1'), { uid: 'u1', svc: 'memo', at: 1, last: 1 }))
  for (const db of [user('u1'), ssoUser('u1', OWNER), anon()]) {
    await assertFails(getDoc(doc(db, 'wae_records/u1_1')))
    await assertFails(getDocs(collection(db, 'wae_records')))
    await assertFails(setDoc(doc(db, 'wae_records/u1_2'), { uid: 'u1', svc: 'memo', at: 2, last: 2 }))
  }
})

/* ───────────── whydiary ───────────── */
const diaryEntry = (extra = {}) => ({
  uid: 'author', seq: 1, date: '2026-11-24', title: 't', mood: 3, thumbs: [], body: 'long text',
  visibility: 'anyone', likes: 0, views: 0, comments: 0, ...extra,
})
const viewBatch = (db, uid) => {
  const b = writeBatch(db)
  b.set(doc(db, `diary_entries/e1/views/${uid}`), { createdAt: serverTimestamp() })
  b.update(doc(db, 'diary_entries/e1'), { views: increment(1) })
  return b.commit()
}

test('diary: 조회는 다른 사람이 views 문서와 함께 한 번만 +1', async () => {
  await seed((db) => setDoc(doc(db, 'diary_entries/e1'), diaryEntry()))
  await assertSucceeds(viewBatch(user('reader'), 'reader'))
  await assertFails(viewBatch(user('reader'), 'reader'), '같은 사람이 두 번')
  await assertFails(viewBatch(user('author'), 'author'), '작성자 본인은 세지 않는다')
  await assertFails(updateDoc(doc(user('r2'), 'diary_entries/e1'), { views: increment(1) }), 'views 문서 없이 숫자만')
  await assertFails(setDoc(doc(user('r3'), 'diary_entries/e1/views/r3'), { createdAt: serverTimestamp() }), '숫자 없이 문서만')
  await assertFails(viewBatch(user('r4'), 'someone-else'), '남의 이름으로 기록')
})

test('diary: 누가 읽었는지·좋아요 눌렀는지 목록은 작성자만', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_entries/e1'), diaryEntry({ views: 1, likes: 1 }))
    await setDoc(doc(db, 'diary_entries/e1/views/reader'), { createdAt: new Date() })
    await setDoc(doc(db, 'diary_entries/e1/likes/reader'), { createdAt: new Date() })
  })
  await assertSucceeds(getDocs(collection(user('author'), 'diary_entries/e1/views')))
  await assertSucceeds(getDocs(collection(user('author'), 'diary_entries/e1/likes')))
  await assertFails(getDocs(collection(user('other'), 'diary_entries/e1/views')))
  await assertFails(getDocs(collection(user('other'), 'diary_entries/e1/likes')))
  await assertSucceeds(getDoc(doc(user('reader'), 'diary_entries/e1/likes/reader')), '내 좋아요 여부는 본다')
  await assertSucceeds(getDoc(doc(user('reader'), 'diary_entries/e1/views/reader')), '내가 읽었는지는 본다')
})

test('diary: 옛 Daily 글(daily_entries)은 본인만 읽고 아무도 못 쓴다', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'daily_entries/old1'), { uid: 'me', title: 'old', visibility: 'anyone' })
    await setDoc(doc(db, 'daily_entries/old1/photos/0'), { data: 'x' })
  })
  await assertSucceeds(getDocs(query(collection(user('me'), 'daily_entries'), where('uid', '==', 'me'))))
  await assertSucceeds(getDoc(doc(user('me'), 'daily_entries/old1/photos/0')))
  await assertFails(getDoc(doc(user('other'), 'daily_entries/old1')))
  await assertFails(getDoc(doc(user('other'), 'daily_entries/old1/photos/0')))
  await assertFails(getDocs(collection(user('other'), 'daily_entries')))
  await assertFails(updateDoc(doc(user('me'), 'daily_entries/old1'), { title: 'x' }))
  await assertFails(setDoc(doc(user('me'), 'daily_entries/new1'), { uid: 'me', title: 'x' }))
})

/* ───────────── Connect (= 옛 Diary + 옛 Connect, diary_* 컬렉션) ───────────── */
// 새 글: 프로필 postCount 와 같은 배치에서 +1
const connectProfile = (extra = {}) => ({
  username: 'author', name: 'A', bio: '', avatar: null, accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 0, ...extra,
})
const newPost = (db, id, data) => {
  const b = writeBatch(db)
  b.set(doc(db, `diary_entries/${id}`), {
    uid: 'author', seq: 1, date: '2026-12-17', title: 't', mood: 0, thumbs: [], body: '', visibility: 'anyone',
    likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(), ...data,
  })
  b.update(doc(db, 'diary_users/author'), { postCount: increment(1) })
  return b.commit()
}
const seedAuthor = () => seed((db) => setDoc(doc(db, 'diary_users/author'), connectProfile()))

test('connect: 지운 뒤 번호 당기기(내 글의 seq·postCount), 옛 글 가져오기 끝 표시', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_users/author'), connectProfile({ postCount: 8 }))
    await setDoc(doc(db, 'diary_entries/a1'), diaryEntry({ type: 'post', mood: 0 }))
    await setDoc(doc(db, 'diary_entries/a8'), diaryEntry({ type: 'mixed', mood: 0, seq: 8, items: [{ k: 'p' }], thumbs: ['a'], caps: ['c'] }))
  })
  const db = user('author')
  const move = (d) => { const b = writeBatch(d); b.update(doc(d, 'diary_entries/a8'), { seq: 2 }); b.update(doc(d, 'diary_users/author'), { postCount: 2 }); return b.commit() }
  await assertFails(move(user('other')), '남의 번호')
  await assertSucceeds(move(db))
  await assertSucceeds(updateDoc(doc(db, 'diary_users/author'), { lastSub: 99 }))
  await assertFails(newPost(db, 'n1', { type: 'post', seq: 9 }), '지운 글까지 센 번호')
  await assertSucceeds(newPost(db, 'n2', { type: 'mixed', seq: 3, title: 't', body: 'b', items: [{ k: 'p' }, { k: 'p' }], thumbs: ['a', 'b'], caps: ['one', ''] }))
})

test('connect: 종류별 새 글 (post·photo·article·video·music) 과 잘못된 모양', async () => {
  const media = { mime: 'video/mp4', size: 1000, parts: 1, dur: 3 }
  const cases = [
    ['post', { mood: 3 }, true],
    ['post(옛 일기: type 없음)', { type: undefined, mood: 4 }, true],
    ['post 기분 없음(이제 기분 안 고름)', { type: 'post', mood: 0 }, true],
    ['post 제목 없음', { type: 'post', title: '', body: 'hi' }, true],
    ['post 파일 하나(아무 형식)', { type: 'post', title: '', media: { mime: 'application/pdf', size: 1000, parts: 1, dur: 0, name: 'a.pdf' } }, true],
    ['post 파일 30MB 넘음', { type: 'post', media: { mime: 'application/zip', size: 40 * 1024 * 1024, parts: 1, dur: 0 } }, false],
    ['post 에 items', { type: 'post', items: [{ k: 'p' }] }, false],
    ['photo 제목 없음', { type: 'photo', title: '', thumbs: ['a'] }, false],
    ['photo 사진마다 캡션', { type: 'photo', thumbs: ['a', 'b'], caps: ['x', 'y'] }, true],
    ['mixed', { type: 'mixed', title: '', thumbs: ['a', '', 'p'], items: [{ k: 'p' }, { k: 'a', mime: 'audio/mpeg', size: 10, p0: 0, parts: 1 }, { k: 'v', mime: 'video/mp4', size: 10, p0: 1, parts: 1 }], caps: ['', '', 'c'] }, true],
    ['mixed 항목 없음', { type: 'mixed', thumbs: [], items: [] }, false],
    ['mixed 썸네일 수가 다름', { type: 'mixed', thumbs: [], items: [{ k: 'p' }] }, false],
    ['mixed 에 media', { type: 'mixed', thumbs: ['a'], items: [{ k: 'p' }], media: { mime: 'video/mp4', size: 10, parts: 1, dur: 0 } }, false],
    ['photo', { type: 'photo', thumbs: ['a', 'b', 'c', 'd'], w: 4000, h: 3000 }, true],
    ['photo 사진 없음', { type: 'photo', thumbs: [] }, false],
    ['photo 20장', { type: 'photo', thumbs: Array(20).fill('a') }, true],
    ['photo 21장', { type: 'photo', thumbs: Array(21).fill('a') }, false],
    ['mixed 20개', { type: 'mixed', title: '', thumbs: Array(20).fill('a'), items: Array(20).fill({ k: 'p' }) }, true],
    ['mixed 21개', { type: 'mixed', title: '', thumbs: Array(21).fill('a'), items: Array(21).fill({ k: 'p' }) }, false],
    ['article', { type: 'article', blocks: [{ side: 'left', html: '<b>hi</b>', photo: null }], body: 'hi' }, true],
    ['article 줄 없음', { type: 'article', blocks: [] }, false],
    ['video', { type: 'video', thumbs: ['poster'], media }, true],
    ['video 30MB 넘음', { type: 'video', media: { ...media, size: 40 * 1024 * 1024 } }, false],
    ['video 인데 오디오 형식', { type: 'video', media: { ...media, mime: 'audio/mpeg' } }, false],
    ['music', { type: 'music', media: { mime: 'audio/mpeg', size: 5000, parts: 1, dur: 200 } }, true],
    ['music 에 blocks', { type: 'music', media: { mime: 'audio/mpeg', size: 5000, parts: 1, dur: 200 }, blocks: [] }, false],
    ['모르는 종류', { type: 'story' }, false],
  ]
  for (const [name, data, ok] of cases) {
    await env.clearFirestore(); await seedAuthor()
    const d = { ...data }; if (d.type === undefined) delete d.type
    if (ok) await assertSucceeds(newPost(user('author'), 'e1', d), name)
    else await assertFails(newPost(user('author'), 'e1', d), name)
  }
})

test('connect: 사진 0…19, 영상·음악 조각은 작성자만 올리고 공개범위대로 읽힌다', async () => {
  await seedAuthor()
  await assertSucceeds(newPost(user('author'), 'v1', { type: 'video', thumbs: ['p'], media: { mime: 'video/mp4', size: 10, parts: 2, dur: 1 } }))
  await assertSucceeds(setDoc(doc(user('author'), 'diary_entries/v1/media/0'), { data: 'AAAA' }))
  await assertSucceeds(setDoc(doc(user('author'), 'diary_entries/v1/media/1'), { data: 'BBBB' }))
  await assertFails(setDoc(doc(user('other'), 'diary_entries/v1/media/2'), { data: 'x' }), '남의 글에 조각')
  await assertFails(setDoc(doc(user('author'), 'diary_entries/v1/media/2'), { data: 'x'.repeat(950000) }), '조각이 너무 큼')
  await assertFails(setDoc(doc(user('author'), 'diary_entries/v1/media/a'), { data: 'x' }), '번호가 아닌 조각')
  await assertSucceeds(getDoc(doc(anon(), 'diary_entries/v1/media/0')), '공개 글은 누구나 재생')
  await assertSucceeds(deleteDoc(doc(user('author'), 'diary_entries/v1/media/1')))
  await assertFails(deleteDoc(doc(user('other'), 'diary_entries/v1/media/0')))
  // 옛 사진 글에도 파일을 더할 수 있다(그 뒤 mixed 로). Article 에는 조각을 못 붙인다
  await seed((db) => setDoc(doc(db, 'diary_entries/p1'), diaryEntry({ type: 'photo', mood: 0, thumbs: ['a'] })))
  await assertSucceeds(setDoc(doc(user('author'), 'diary_entries/p1/media/0'), { data: 'x' }))
  await assertFails(setDoc(doc(user('other'), 'diary_entries/p1/media/0'), { data: 'x' }))
  await seed((db) => setDoc(doc(db, 'diary_entries/a1'), diaryEntry({ type: 'article', mood: 0, thumbs: [], blocks: [{ side: 'left', html: 'x', photo: null }] })))
  await assertFails(setDoc(doc(user('author'), 'diary_entries/a1/media/0'), { data: 'x' }))
  await assertSucceeds(setDoc(doc(user('author'), 'diary_entries/p1/photos/19'), { data: 'x' }))
  // Post 의 파일·Mixed 의 영상/음악 조각
  await seed((db) => setDoc(doc(db, 'diary_entries/m1'), diaryEntry({ type: 'mixed', mood: 0, thumbs: [''], items: [{ k: 'a' }] })))
  await assertSucceeds(setDoc(doc(user('author'), 'diary_entries/m1/media/12'), { data: 'x' }))
  await assertFails(setDoc(doc(user('author'), 'diary_entries/p1/photos/20'), { data: 'x' }))
  // 친구 공개 영상은 친구가 아니면 조각도 못 읽는다
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_entries/v2'), diaryEntry({ type: 'video', mood: 0, thumbs: [], visibility: 'friends', media: { mime: 'video/mp4', size: 10, parts: 1, dur: 1 } }))
    await setDoc(doc(db, 'diary_entries/v2/media/0'), { data: 'x' })
  })
  await assertFails(getDoc(doc(user('stranger'), 'diary_entries/v2/media/0')))
  await assertSucceeds(getDoc(doc(user('author'), 'diary_entries/v2/media/0')))
})

// 화면(data.js)과 같은 순서: 글 + 사진 10장, 그다음 나머지 10장. 고치기는 뒤 10장 먼저, 지우기는 스무 자리를 한 번에
test('connect: 사진 20장을 나눠 올리고 고치고 지운다', async () => {
  await seedAuthor()
  const db = user('author'); const ph = 'x'.repeat(600000)
  const at = (i) => doc(db, `diary_entries/big/photos/${i}`)
  const put = (b, from) => { for (let i = from; i < from + 10; i++) b.set(at(i), { data: ph }) }
  const first = writeBatch(db)
  first.set(doc(db, 'diary_entries/big'), {
    uid: 'author', type: 'mixed', seq: 1, date: '2026-12-30', title: '', mood: 0, body: '가'.repeat(5000), visibility: 'anyone',
    thumbs: Array(20).fill('t'.repeat(45000)), items: Array(20).fill({ k: 'p' }), likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(),
  })
  first.update(doc(db, 'diary_users/author'), { postCount: increment(1) })
  put(first, 0); await assertSucceeds(first.commit())
  const rest = writeBatch(db); put(rest, 10); await assertSucceeds(rest.commit())
  const edit = writeBatch(db); put(edit, 0); for (let i = 10; i < 20; i++) edit.delete(at(i))
  edit.update(doc(db, 'diary_entries/big'), { title: '', body: '', thumbs: Array(10).fill('t'), items: Array(10).fill({ k: 'p' }) })
  await assertSucceeds(edit.commit())
  const gone = writeBatch(db); for (let i = 0; i < 20; i++) gone.delete(at(i)); gone.delete(doc(db, 'diary_entries/big'))
  await assertSucceeds(gone.commit())
})

test('connect: 글의 날짜는 글쓴이가 정하고(올릴 때·고칠 때), 진짜 올린 때(createdAt)는 못 바꾼다', async () => {
  await seedAuthor()
  const db = user('author'), at = (d) => doc(d, 'diary_entries/d1')
  await assertFails(newPost(db, 'd1', { type: 'post', date: '2020-01-01', createdAt: new Date(2020, 0, 1) }), '올린 때를 속임')
  await assertSucceeds(newPost(db, 'd1', { type: 'post', date: '2020-01-01' }))
  await assertSucceeds(updateDoc(at(db), { date: '2019-05-06' }))
  await assertFails(updateDoc(at(db), { date: 'yesterday' }), '날짜 모양')
  await assertFails(updateDoc(at(db), { date: 20190506 }), '글자가 아님')
  await assertFails(updateDoc(at(db), { date: deleteField() }), '날짜 지우기')
  await assertFails(updateDoc(at(db), { date: '2019-05-06', createdAt: new Date(2019, 4, 6) }), '올린 때 고치기')
  await assertFails(updateDoc(at(user('other')), { date: '2018-01-01' }), '남의 글')
})

test('connect: 고치면서 파일을 더하거나 빼면 옛 종류 → mixed·post 로 바뀐다(다른 종류로는 안 됨)', async () => {
  const edit = (who, id, d) => updateDoc(doc(user(who), `diary_entries/${id}`), d)
  const file = { k: 'f', mime: 'application/pdf', size: 10, p0: 0, parts: 1, dur: 0, name: 'a.pdf' }
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_entries/t1'), diaryEntry({ type: 'post', mood: 0, title: '', thumbs: [] }))
    await setDoc(doc(db, 'diary_entries/ph'), diaryEntry({ type: 'photo', mood: 0, thumbs: ['a'], caps: ['x'] }))
    await setDoc(doc(db, 'diary_entries/mu'), diaryEntry({ type: 'music', mood: 0, thumbs: [], media: { mime: 'audio/mpeg', size: 10, parts: 1, dur: 1 } }))
  })
  await assertFails(edit('other', 't1', { type: 'mixed', items: [file], thumbs: [''] }), '남의 글')
  await assertFails(edit('author', 't1', { type: 'photo', title: 't', thumbs: ['a'] }), '옛 종류로')
  await assertFails(edit('author', 't1', { items: [file], thumbs: [''] }), 'post 에 items')
  await assertSucceeds(edit('author', 't1', { type: 'mixed', items: [file], thumbs: [''] }), '글 → 파일 더하기')
  await assertSucceeds(edit('author', 't1', { type: 'post', items: deleteField(), thumbs: [], body: 'only text' }), '파일을 다 빼면 글')
  await assertSucceeds(edit('author', 'ph', { type: 'mixed', title: '', items: [{ k: 'p' }, file], thumbs: ['a', ''], caps: ['x', ''] }), '사진 글에 파일 더하기')
  await assertFails(edit('author', 'mu', { type: 'mixed', items: [file], thumbs: [''] }), 'media 를 안 지움')
  await assertSucceeds(edit('author', 'mu', { type: 'mixed', items: [file], thumbs: [''], media: deleteField() }), '옛 음악 글')
})

test('connect: 위치 기록은 서버만 쓰고, 하루 기록은 본인만 읽는다', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'connect_here/u1'), { lat: 37.5, lng: 126.9, cell: 'x', at: 1 })
    await setDoc(doc(db, 'connect_days/u1/d/2026-12-24'), { pts: [1, 37.5, 126.9], people: {} })
    await setDoc(doc(db, 'connect_seen/u1'), { people: {} })
  })
  await assertFails(getDoc(doc(user('u1'), 'connect_here/u1')), '내 지금 위치도 직접 못 읽음')
  await assertFails(getDocs(query(collection(user('u2'), 'connect_here'), where('cell', 'in', ['x']))), '남의 위치 긁기')
  await assertFails(setDoc(doc(user('u1'), 'connect_here/u1'), { lat: 1 }))
  await assertSucceeds(getDoc(doc(user('u1'), 'connect_days/u1/d/2026-12-24')))
  await assertFails(getDoc(doc(user('u2'), 'connect_days/u1/d/2026-12-24')))
  await assertFails(setDoc(doc(user('u1'), 'connect_days/u1/d/2026-12-25'), { pts: [] }), '기록은 서버만')
  await assertFails(getDoc(doc(user('u1'), 'connect_seen/u1')))
})

test('connect: Lists 는 본인 또는 공개했을 때만, 공유(share)는 서버만 바꾼다', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_users/author'), connectProfile())
    await setDoc(doc(db, 'connect_lists/author'), { people: { u2: { secs: 900, days: 1 } } })
  })
  await assertSucceeds(getDoc(doc(user('author'), 'connect_lists/author')))
  await assertFails(getDoc(doc(user('u3'), 'connect_lists/author')), '공개 전')
  await assertFails(setDoc(doc(user('author'), 'connect_lists/author'), { people: {} }), '내 목록도 직접 못 씀')
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_users/author'), { listPublic: true, familyPublic: true, recHide: ['x'] }))
  await assertSucceeds(getDoc(doc(user('u3'), 'connect_lists/author')), '공개 후')
  await assertSucceeds(getDoc(doc(anon(), 'connect_lists/author')), '로그인 없이도')
  await assertFails(updateDoc(doc(user('author'), 'diary_users/author'), { share: true }), '공유는 서버만')
  await assertFails(updateDoc(doc(user('author'), 'diary_users/author'), { listPublic: 'yes' }))
})

test('connect: 공개범위 다섯 단계(글마다 own, 친한 친구 close)', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_users/author'), connectProfile())
    for (const v of ['anyone', 'members', 'friends', 'close', 'only']) {
      await setDoc(doc(db, `diary_entries/v_${v}`), diaryEntry({ visibility: v }))
      await setDoc(doc(db, `diary_entries/v_${v}/photos/0`), { data: 'x' })
    }
  })
  await assertSucceeds(setDoc(doc(user('author'), 'connect_friends/author/u/pal'), { at: serverTimestamp() }))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_friends/author/u/best'), { at: serverTimestamp(), close: true }))
  const guest = env.authenticatedContext('g1', { guest: true }).firestore()
  const see = { 로그인안함: [anon(), 1], 손님: [guest, 1], 회원: [user('nobody'), 2], 친구: [user('pal'), 3], 친한친구: [user('best'), 4], 나: [user('author'), 5] }
  for (const [who, [db, n]] of Object.entries(see)) {
    for (const [i, v] of ['anyone', 'members', 'friends', 'close', 'only'].entries()) {
      const ok = i < n ? assertSucceeds : assertFails
      await ok(getDoc(doc(db, `diary_entries/v_${v}`)), `${who} ${v}`)
      await ok(getDoc(doc(db, `diary_entries/v_${v}/photos/0`)), `${who} ${v} 사진`)
      await ok(getDocs(collection(db, `diary_entries/v_${v}/comments`)), `${who} ${v} 댓글`)
      await ok(getDocs(query(collection(db, 'diary_entries'), where('uid', '==', 'author'), where('visibility', '==', v))), `${who} ${v} 프로필 목록`)
    }
    await (n > 1 ? assertSucceeds : assertFails)(getDocs(query(collection(db, 'diary_entries'), where('visibility', '==', 'members'))), `${who} 홈 피드`)
    if (n < 5) await assertFails(getDocs(query(collection(db, 'diary_entries'), where('visibility', '==', 'close'))), `${who} 모두의 친한 친구 글`)
  }
  // 친한 친구: 주인만 올리고 내린다
  await assertFails(setDoc(doc(user('pal'), 'connect_friends/author/u/pal'), { at: serverTimestamp(), close: true }), '스스로 친한 친구 되기')
  await assertFails(setDoc(doc(user('author'), 'connect_friends/author/u/pal'), { at: serverTimestamp(), close: 'yes' }))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_friends/author/u/best'), { at: serverTimestamp() }), '친구로 내리기')
  await assertFails(getDoc(doc(user('best'), 'diary_entries/v_close')))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_friends/author/u/best'), { at: serverTimestamp(), close: true }))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_blocks/author/u/best'), { at: serverTimestamp() }))
  await assertFails(getDoc(doc(user('best'), 'diary_entries/v_close')), '차단')
  // 프로필·글에 새 단계 저장, 글만 따로(own)
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_users/author'), { accountType: 'members' }))
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_users/author'), { accountType: 'close' }))
  await assertFails(updateDoc(doc(user('author'), 'diary_users/author'), { accountType: 'all' }))
  await assertSucceeds(newPost(user('author'), 'n1', { type: 'post', visibility: 'close', own: true }))
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_entries/n1'), { visibility: 'members', own: deleteField() }))
  await assertFails(updateDoc(doc(user('author'), 'diary_entries/n1'), { visibility: 'world' }))
  await assertFails(updateDoc(doc(user('author'), 'diary_entries/n1'), { own: 'yes' }))
  await assertFails(updateDoc(doc(user('nobody'), 'diary_entries/v_members'), { visibility: 'anyone' }), '남의 글')
})

test('connect: Friends 공개 글은 주인이 친구로 넣은 사람(또는 옛 맞팔)에게만, 함께 보낸 시간만으로는 안 열림', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_users/author'), connectProfile())
    await setDoc(doc(db, 'diary_entries/f1'), diaryEntry({ visibility: 'friends' }))
    await setDoc(doc(db, 'connect_lists/author'), { people: { pal: { secs: 700 }, near: { secs: 9000 } } })
    await setDoc(doc(db, 'connect_lists/faker'), { people: { author: { secs: 3600 } } })
    await setDoc(doc(db, 'diary_follows/old_author'), { follower: 'old', followee: 'author' })
    await setDoc(doc(db, 'diary_follows/author_old'), { follower: 'author', followee: 'old' })
  })
  await assertFails(getDoc(doc(user('faker'), 'diary_entries/f1')), '내 목록에만 10분(가짜 위치)')
  await assertFails(getDoc(doc(user('near'), 'diary_entries/f1')), '주인 목록에 있어도 친구로 넣기 전')
  await assertFails(setDoc(doc(user('faker'), 'connect_friends/author/u/faker'), { at: serverTimestamp() }), '스스로 친구 되기')
  await seed((db) => setDoc(doc(db, 'connect_links/author'), { friends: { k: 'x', at: 1 } }))
  await assertFails(getDoc(doc(user('faker'), 'connect_links/author')), '남의 공유 링크 열쇠')
  await assertFails(getDoc(doc(user('author'), 'connect_links/author')), '열쇠는 서버만')
  await assertFails(setDoc(doc(user('faker'), 'connect_links/author/in/faker'), { friends: 'x' }))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_friends/author/u/pal'), { at: serverTimestamp() }))
  await assertSucceeds(getDoc(doc(user('pal'), 'connect_friends/author/u/pal')), '내가 들어 있는지')
  await assertFails(getDoc(doc(user('faker'), 'connect_friends/author/u/pal')))
  await assertFails(getDocs(collection(user('pal'), 'connect_friends/author/u')), '남의 친구 목록')
  await assertSucceeds(getDoc(doc(user('pal'), 'diary_entries/f1')))
  await assertSucceeds(getDocs(query(collection(user('pal'), 'diary_entries'), where('uid', '==', 'author'), where('visibility', '==', 'friends'))))
  await assertSucceeds(getDoc(doc(user('old'), 'diary_entries/f1')), '옛 맞팔')
  // 차단하면 친구여도 못 보고, 공개 글에도 댓글·좋아요·알림·가족 요청을 못 함
  await seed((db) => setDoc(doc(db, 'diary_entries/a1'), diaryEntry({ visibility: 'anyone' })))
  const comment = { uid: 'pal', parentId: null, body: 'hi', createdAt: serverTimestamp() }
  await assertSucceeds(setDoc(doc(user('pal'), 'diary_entries/a1/comments/c1'), comment))
  await assertSucceeds(setDoc(doc(user('author'), 'connect_blocks/author/u/pal'), { at: serverTimestamp(), name: 'Pal' }))
  await assertFails(getDoc(doc(user('pal'), 'diary_entries/f1')))
  await assertFails(setDoc(doc(user('pal'), 'diary_entries/a1/comments/c2'), comment))
  await assertFails(setDoc(doc(user('pal'), 'diary_entries/a1/likes/pal'), { createdAt: serverTimestamp() }))
  await assertFails(setDoc(doc(user('pal'), 'diary_notifs/n1'), { to: 'author', from: 'pal', kind: 'like', entryId: 'a1', createdAt: serverTimestamp() }))
  await assertFails(getDoc(doc(user('pal'), 'connect_blocks/author/u/pal')), '차단당한 것을 알 수 없음')
})

test('wae_reports: 자기 이름으로만 넣고 관리자만 읽는다, 차단은 손님도', async () => {
  const r = { app: 'chill', from: 'u1', target: 'u2', tname: 'Bad', kind: 'user', ref: 'room', sample: '', reason: 'abuse', note: '', ts: serverTimestamp() }
  await assertSucceeds(setDoc(doc(user('u1'), 'wae_reports/a'), r))
  await assertSucceeds(setDoc(doc(user('guest_1', { guest: true }), 'wae_reports/g'), { ...r, from: 'guest_1' }))
  await assertFails(setDoc(doc(user('u3'), 'wae_reports/b'), r), '남의 이름으로')
  await assertFails(setDoc(doc(user('u1'), 'wae_reports/c'), { ...r, target: 'u1' }), '자기 신고')
  await assertFails(setDoc(doc(user('u1'), 'wae_reports/d'), { ...r, reason: 'x' }))
  await assertFails(setDoc(doc(user('u1'), 'wae_reports/e'), { ...r, note: 'x'.repeat(501) }))
  await assertFails(getDoc(doc(user('u1'), 'wae_reports/a')))
  await assertFails(setDoc(doc(anon(), 'wae_reports/f'), r))
  await assertSucceeds(getDocs(collection(ssoUser('a1', OWNER), 'wae_reports')))
  await assertSucceeds(deleteDoc(doc(ssoUser('a1', OWNER), 'wae_reports/a')))
  await assertSucceeds(setDoc(doc(user('guest_1', { guest: true }), 'connect_blocks/guest_1/u/u2'), { at: serverTimestamp(), name: 'x' }))
  await assertFails(setDoc(doc(user('u1'), 'connect_blocks/u2/u/u3'), { at: serverTimestamp() }))
})

test('connect: 가족 트리는 본인이 쓰고 공개했을 때만 남이 읽는다', async () => {
  await seed((db) => setDoc(doc(db, 'diary_users/author'), connectProfile()))
  const fam = { nodes: { me: { name: '' }, n1: { name: 'Dad', sex: 'm' } }, parents: { me: ['n1'] }, spouses: ['me|n1'], updatedAt: serverTimestamp() }
  await assertSucceeds(setDoc(doc(user('author'), 'connect_family/author'), fam))
  await assertFails(setDoc(doc(user('other'), 'connect_family/author'), fam), '남의 트리')
  await assertFails(setDoc(doc(user('author'), 'connect_family/author'), { ...fam, nodes: { n1: {} } }), 'me 없음')
  await assertFails(setDoc(doc(user('author'), 'connect_family/author'), { ...fam, extra: 1 }), '모르는 필드')
  await assertFails(getDoc(doc(user('other'), 'connect_family/author')))
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_users/author'), { familyPublic: true }))
  await assertSucceeds(getDoc(doc(user('other'), 'connect_family/author')))
})

test('connect: 가족 연결 요청 — 보낸 사람이 만들고 받은 사람만 수락한다', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'diary_users/mom'), connectProfile({ username: 'mom' }))
  })
  const req = { from: 'kid', to: 'mom', rel: 'Mother', kind: 'child', node: 'n1', status: 'pending', createdAt: serverTimestamp() }
  await assertFails(setDoc(doc(user('kid'), 'connect_famreq/kid_x'), { ...req, to: 'x' }), '없는 사람')
  await assertFails(setDoc(doc(user('kid'), 'connect_famreq/kid_mom'), { ...req, status: 'accepted' }), '스스로 수락')
  await assertFails(setDoc(doc(user('evil'), 'connect_famreq/kid_mom'), req), '남인 척')
  await assertSucceeds(setDoc(doc(user('kid'), 'connect_famreq/kid_mom'), req))
  await assertSucceeds(getDocs(query(collection(user('mom'), 'connect_famreq'), where('to', '==', 'mom'))))
  await assertFails(getDoc(doc(user('evil'), 'connect_famreq/kid_mom')))
  await assertFails(updateDoc(doc(user('kid'), 'connect_famreq/kid_mom'), { status: 'accepted' }), '보낸 사람이 수락')
  await assertFails(updateDoc(doc(user('mom'), 'connect_famreq/kid_mom'), { status: 'accepted', rel: 'x' }))
  await assertSucceeds(updateDoc(doc(user('mom'), 'connect_famreq/kid_mom'), { status: 'accepted' }))
  await assertFails(updateDoc(doc(user('mom'), 'connect_famreq/kid_mom'), { status: 'declined' }), '이미 정함')
  await assertSucceeds(deleteDoc(doc(user('kid'), 'connect_famreq/kid_mom')))
})

/* ───────────── connect 채팅 ───────────── */
const sendMsg = (db, me, other, text, { id = `m${Math.random()}`.replace('.', ''), chat = {}, msg = {} } = {}) => {
  const uids = [me, other].sort()
  const b = writeBatch(db)
  b.set(doc(db, 'connect_chats', uids.join('_')), { uids, last: { text: text.slice(0, 100), from: me }, at: serverTimestamp(), reads: { [me]: serverTimestamp() }, ...chat }, { merge: true })
  b.set(doc(db, 'connect_chats', uids.join('_'), 'messages', id), { from: me, text, at: serverTimestamp(), ...msg })
  return b.commit()
}
const chatPeople = () => seed(async (db) => { for (const u of ['amy', 'bob', 'eve']) await setDoc(doc(db, 'diary_users', u), { username: u }) })

test('connect 채팅: 두 사람만 읽고, 누구에게나 보낼 수 있다', async () => {
  await chatPeople()
  await assertSucceeds(getDoc(doc(user('amy'), 'connect_chats/amy_bob')), '아직 없는 채팅도 열어 볼 수 있다')
  await assertSucceeds(getDocs(collection(user('amy'), 'connect_chats/amy_bob/messages')))
  await assertSucceeds(sendMsg(user('amy'), 'amy', 'bob', 'hi', { id: 'm1' }))
  await assertSucceeds(sendMsg(user('bob'), 'bob', 'amy', 'x'.repeat(1000)))
  await assertSucceeds(getDocs(query(collection(user('bob'), 'connect_chats'), where('uids', 'array-contains', 'bob'))))
  await assertSucceeds(getDocs(collection(user('bob'), 'connect_chats/amy_bob/messages')))
  for (const db of [user('eve'), anon()]) {
    await assertFails(getDoc(doc(db, 'connect_chats/amy_bob')))
    await assertFails(getDocs(collection(db, 'connect_chats/amy_bob/messages')))
    await assertFails(getDocs(query(collection(db, 'connect_chats'), where('uids', 'array-contains', 'bob'))))
  }
  await assertFails(getDocs(collection(user('amy'), 'connect_chats')), '전체 목록')
})

test('connect 채팅: 위조·끼어들기·너무 긴 말은 막는다', async () => {
  await chatPeople()
  await assertFails(sendMsg(user('eve'), 'amy', 'bob', 'hi'), '남 이름으로')
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'hi', { chat: { uids: ['amy', 'eve'] } }), 'uids 와 문서 ID 가 다름')
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'hi', { chat: { uids: ['bob', 'amy'] } }), '정렬 안 됨')
  await assertFails(sendMsg(user('amy'), 'amy', 'nobody', 'hi'), '없는 사람')
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', ''), '빈 말')
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'x'.repeat(1001)), '1000자 넘음')
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'hi', { msg: { from: 'bob' } }))
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'hi', { msg: { at: new Date(0) } }), '시각 위조')
  await assertFails(setDoc(doc(user('amy'), 'connect_chats/amy_bob/messages/m1'), { from: 'amy', text: 'hi', at: serverTimestamp() }), '채팅 문서 없이')
  await assertSucceeds(sendMsg(user('amy'), 'amy', 'bob', 'hi', { id: 'm1' }))
  await assertFails(setDoc(doc(user('amy'), 'connect_chats/amy_bob/messages/m2'), { from: 'amy', text: 'hi', at: serverTimestamp() }), '채팅 문서를 안 고치고')
  await assertFails(setDoc(doc(user('eve'), 'connect_chats/amy_bob/messages/m3'), { from: 'eve', text: 'hi', at: serverTimestamp() }))
  await assertFails(updateDoc(doc(user('amy'), 'connect_chats/amy_bob'), { uids: ['amy', 'eve'] }))
  await assertFails(deleteDoc(doc(user('amy'), 'connect_chats/amy_bob')))
})

test('connect 채팅: 읽음은 자기 것만, 지우기는 자기 말만', async () => {
  await chatPeople()
  await sendMsg(user('amy'), 'amy', 'bob', 'hi', { id: 'm1' })
  const chat = (u) => doc(user(u), 'connect_chats/amy_bob')
  await assertSucceeds(updateDoc(chat('bob'), { 'reads.bob': serverTimestamp() }))
  await assertFails(updateDoc(chat('bob'), { 'reads.amy': serverTimestamp() }))
  await assertFails(updateDoc(chat('eve'), { 'reads.eve': serverTimestamp() }))
  await assertFails(updateDoc(chat('bob'), { last: { text: '', from: 'bob' } }), '남의 마지막 말')
  await assertFails(updateDoc(chat('amy'), { last: { text: '바꿔치기', from: 'amy' } }))
  await assertFails(updateDoc(doc(user('amy'), 'connect_chats/amy_bob/messages/m1'), { text: 'edited' }))
  await assertFails(deleteDoc(doc(user('bob'), 'connect_chats/amy_bob/messages/m1')))
  const db = user('amy'); const b = writeBatch(db)
  b.delete(doc(db, 'connect_chats/amy_bob/messages/m1')); b.update(doc(db, 'connect_chats/amy_bob'), { last: { text: '', from: 'amy' } })
  await assertSucceeds(b.commit())
})

test('connect 채팅 첨부: 조각을 먼저 올리고 메시지, 두 사람만 읽고 보낸 사람만 지운다', async () => {
  await chatPeople()
  const part = (u, n = '0', d = {}, chat = 'amy_bob') => setDoc(doc(user(u), `connect_chats/${chat}/messages/m1/media/${n}`), { from: u, data: 'AAAA', ...d })
  const file = { k: 'v', mime: 'video/mp4', size: 3, parts: 1, dur: 2, w: 640, h: 480, name: 'a.mp4', thumb: 'data:image/jpeg;base64,AA' }
  await assertSucceeds(part('amy'))
  await assertFails(part('amy'), '덮어쓰기')
  await assertFails(part('eve', '1'), '남의 채팅')
  await assertFails(part('amy', '1', { from: 'bob' }), '남 이름으로')
  await assertFails(part('amy', 'a'), '번호가 아님')
  await assertFails(part('amy', '1', { data: 'x'.repeat(940001) }), '너무 큼')
  await assertFails(part('amy', '1', {}, 'amy_nobody'), '없는 사람')
  await assertFails(part('bob', '0', {}, 'bob_amy'), '정렬 안 된 채팅')
  await assertSucceeds(sendMsg(user('amy'), 'amy', 'bob', '', { id: 'm1', chat: { last: { text: 'Video', from: 'amy' } }, msg: { file } }))
  for (const bad of [{ k: 'x' }, { size: 31457281 }, { parts: 46 }, { evil: 1 }, { thumb: 'x'.repeat(70001) }, { name: 5 }]) {
    await assertFails(sendMsg(user('amy'), 'amy', 'bob', '', { chat: { last: { text: 'Video', from: 'amy' } }, msg: { file: { ...file, ...bad } } }), JSON.stringify(bad).slice(0, 40))
  }
  await assertSucceeds(getDoc(doc(user('bob'), 'connect_chats/amy_bob/messages/m1/media/0')))
  await assertFails(getDoc(doc(user('eve'), 'connect_chats/amy_bob/messages/m1/media/0')))
  await assertFails(deleteDoc(doc(user('bob'), 'connect_chats/amy_bob/messages/m1/media/0')))
  await assertSucceeds(deleteDoc(doc(user('amy'), 'connect_chats/amy_bob/messages/m1/media/0')))
  await assertSucceeds(deleteDoc(doc(user('amy'), 'connect_chats/amy_bob/messages/m1/media/7')), '덜 올라간 조각 치우기')
  // 30MB 한 파일: 한 번에 6조각, 지울 때는 메시지와 45조각을 한 배치로
  const db = user('amy'); const up = writeBatch(db)
  for (let i = 10; i < 16; i++) up.set(doc(db, `connect_chats/amy_bob/messages/m1/media/${i}`), { from: 'amy', data: 'AAAA' })
  await assertSucceeds(up.commit())
  const del = writeBatch(db); del.delete(doc(db, 'connect_chats/amy_bob/messages/m1'))
  for (let i = 0; i < 45; i++) del.delete(doc(db, `connect_chats/amy_bob/messages/m1/media/${i}`))
  await assertSucceeds(del.commit())
  await seed((d) => setDoc(doc(d, 'connect_blocks/bob/u/amy'), { at: new Date() }))
  await assertFails(part('amy', '2'), '차단당한 뒤')
})

test('connect 통화: 상대가 채팅을 연 적이 있어야 걸고, 받은 사람만 이어지고, 받은 통화만 Chill 로 옮긴다', async () => {
  await chatPeople()
  const ref = (u, id = 'amy_bob') => doc(user(u), `connect_calls/${id}`)
  const ring = (u, to, d = {}, id = [u, to].sort().join('_')) => setDoc(ref(u, id), { uids: [u, to].sort(), by: u, to, kind: 'v', sid: 'abcdefgh12', st: 'ring', at: serverTimestamp(), ...d })
  await assertFails(ring('amy', 'bob'), '채팅이 없음')
  await sendMsg(user('amy'), 'amy', 'bob', 'hi')
  await assertFails(ring('amy', 'bob'), '상대가 아직 채팅을 안 열어 봄')
  await assertSucceeds(updateDoc(doc(user('bob'), 'connect_chats/amy_bob'), { 'reads.bob': serverTimestamp() }))
  for (const bad of [{ kind: 'x' }, { by: 'bob' }, { to: 'amy' }, { st: 'on' }, { st: 'chill', room: 'abcdefgh2345' }, { room: 'abcdefgh2345' }, { sid: 'x' }, { at: 1 }, { uids: ['bob', 'amy'] }]) await assertFails(ring('amy', 'bob', bad), JSON.stringify(bad))
  await assertFails(ring('amy', 'bob', {}, 'amy_eve'), '남의 문서 이름')
  await assertFails(setDoc(doc(user('amy'), 'connect_calls/amy_bob/p/amy'), { sess: 's1', mic: true, cam: false, at: 1, ts: 1 }), '통화가 없음')
  await assertSucceeds(ring('amy', 'bob'))
  await assertSucceeds(getDocs(query(collection(user('bob'), 'connect_calls'), where('uids', 'array-contains', 'bob'))))
  await assertFails(getDoc(ref('eve')))
  await assertFails(updateDoc(ref('amy'), { st: 'on', at: serverTimestamp() }), '건 사람이 스스로 받기')
  await assertFails(updateDoc(ref('bob'), { st: 'chill', room: 'abcdefgh2345', at: serverTimestamp() }), '받기 전에 Chill')
  await assertFails(updateDoc(ref('eve'), { st: 'on', at: serverTimestamp() }))
  await assertSucceeds(updateDoc(ref('bob'), { st: 'on', at: serverTimestamp() }))
  const here = (u, as = u, d = {}) => setDoc(doc(user(u), `connect_calls/amy_bob/p/${as}`), { sess: 's1', mic: true, cam: false, at: 1, ts: 1, ...d })
  await assertSucceeds(here('amy')); await assertFails(here('amy', 'bob')); await assertFails(here('eve')); await assertFails(here('bob', 'bob', { evil: 1 }))
  const sig = (u, d = {}) => setDoc(doc(user(u), 'connect_calls/amy_bob/s/x1'), { from: u, to: 'bob', data: '{}', ts: 1, ...d })
  await assertFails(sig('eve')); await assertFails(sig('amy', { to: 'eve' })); await assertFails(sig('amy', { data: 'x'.repeat(60000) })); await assertSucceeds(sig('amy'))
  await assertSucceeds(getDocs(query(collection(user('bob'), 'connect_calls/amy_bob/s'), where('to', '==', 'bob'))))
  await assertFails(getDoc(doc(user('eve'), 'connect_calls/amy_bob/s/x1')))
  await assertSucceeds(deleteDoc(doc(user('bob'), 'connect_calls/amy_bob/s/x1')))
  await assertFails(updateDoc(ref('amy'), { st: 'chill', room: 'https://x', at: serverTimestamp() }), '방 번호가 아님')
  await assertSucceeds(updateDoc(ref('amy'), { st: 'chill', room: 'abcdefgh2345', at: serverTimestamp() }))
  await assertFails(deleteDoc(ref('eve'))); await assertSucceeds(deleteDoc(ref('bob')))
  // 통화가 끝난 뒤 채팅에 남는 줄
  const log = (call, extra = {}) => sendMsg(user('amy'), 'amy', 'bob', '', { chat: { last: { text: 'Voice call', from: 'amy' } }, msg: { call, ...extra } })
  await assertSucceeds(log({ k: 'a', s: 72 })); await assertFails(log({ k: 'x', s: 1 })); await assertFails(log({ k: 'a', s: -1 })); await assertFails(log({ k: 'a', s: 1, evil: 1 })); await assertFails(log({ k: 'a' }))
  await seed((d) => setDoc(doc(d, 'connect_blocks/bob/u/amy'), { at: new Date() }))
  await assertFails(ring('amy', 'bob'), '차단당한 뒤')
})

test('connect 채팅: 차단하면 그 사람은 못 보내고, 차단 목록은 본인만 본다', async () => {
  await chatPeople()
  await sendMsg(user('amy'), 'amy', 'bob', 'hi')
  await assertFails(setDoc(doc(user('amy'), 'connect_blocks/bob/u/eve'), { at: serverTimestamp() }), '남의 차단 목록')
  await assertSucceeds(setDoc(doc(user('bob'), 'connect_blocks/bob/u/amy'), { at: serverTimestamp() }))
  await assertFails(getDoc(doc(user('amy'), 'connect_blocks/bob/u/amy')))
  await assertFails(sendMsg(user('amy'), 'amy', 'bob', 'again'))
  await assertFails(updateDoc(doc(user('amy'), 'connect_chats/amy_bob'), { last: { text: 'again', from: 'amy' }, at: serverTimestamp(), 'reads.amy': serverTimestamp() }), '목록 글자로 돌려 보내기')
  await assertSucceeds(deleteDoc(doc(user('bob'), 'connect_blocks/bob/u/amy')))
  await assertSucceeds(sendMsg(user('amy'), 'amy', 'bob', 'again'))
})

test('connect: 작성자는 고칠 수 있지만 종류는 못 바꾼다', async () => {
  await seed((db) => setDoc(doc(db, 'diary_entries/a1'), diaryEntry({ type: 'article', mood: 0, blocks: [{ side: 'left', html: 'x', photo: null }] })))
  await assertSucceeds(updateDoc(doc(user('author'), 'diary_entries/a1'), { title: 'new', blocks: [{ side: 'right', html: 'y', photo: 0 }], thumbs: ['t'] }))
  await assertFails(updateDoc(doc(user('author'), 'diary_entries/a1'), { type: 'post', mood: 3 }), '종류 바꾸기')
  await assertFails(updateDoc(doc(user('other'), 'diary_entries/a1'), { title: 'hack' }), '남의 글')
})

test('connect: 통합 전 Connect 글(connect_posts)은 누구나 읽는다(본인 글 가져오기용)', async () => {
  await seed((db) => setDoc(doc(db, 'connect_posts/old'), { uid: 'me', type: 'post', title: 'x', blocks: [] }))
  await assertSucceeds(getDocs(query(collection(user('me'), 'connect_posts'), where('uid', '==', 'me'))))
})

/* ───────────── group (group_*) ───────────── */
const grp = (over = {}) => ({
  name: 'Jensen Party', color: '#cc0000', ownerUid: 'own', inviteCode: 'CODE1', created: 1,
  memberIds: ['own', 'mem'],
  members: { own: { name: 'O', role: 'owner' }, mem: { name: 'M', role: 'member' } },
  ...over,
})
const seedGroup = (over) => seed(async (db) => {
  await setDoc(doc(db, 'group_groups/g1'), grp(over))
  await setDoc(doc(db, 'group_invites/CODE1'), { gid: 'g1' })
  await setDoc(doc(db, 'group_groups/g1/channels/c1'), { name: 'Hello?', ts: 1 })
})

test('group: 만들기 — 내가 Owner 이고 멤버는 나 하나, 초대 코드도 같은 배치로', async () => {
  const db = user('own')
  const b = writeBatch(db)
  b.set(doc(db, 'group_groups/g9'), { name: 'New', color: '#cc0000', ownerUid: 'own', inviteCode: 'C9', created: 1, memberIds: ['own'], members: { own: { name: 'O', role: 'owner' } } })
  b.set(doc(db, 'group_invites/C9'), { gid: 'g9' })
  await assertSucceeds(b.commit())
  await assertFails(setDoc(doc(user('x'), 'group_groups/g8'), { name: 'N', ownerUid: 'own', inviteCode: 'c', memberIds: ['own'], members: { own: { role: 'owner' } } }), '남을 Owner 로')
  await assertFails(setDoc(doc(user('x'), 'group_groups/g7'), { name: 'N', ownerUid: 'x', inviteCode: 'c', memberIds: ['x', 'y'], members: { x: { role: 'owner' } } }), '다른 멤버 끼워 넣기')
  await assertFails(setDoc(doc(user('x'), 'group_invites/C9x'), { gid: 'g9' }), '남의 그룹 초대 코드')
})

test('group: 멤버만 그룹·채널·메시지를 읽는다', async () => {
  await seedGroup()
  await assertSucceeds(getDoc(doc(user('mem'), 'group_groups/g1')))
  await assertSucceeds(getDocs(query(collection(user('mem'), 'group_groups'), where('memberIds', 'array-contains', 'mem'))))
  await assertSucceeds(getDocs(collection(user('mem'), 'group_groups/g1/channels/c1/messages')))
  await assertFails(getDoc(doc(user('out'), 'group_groups/g1')))
  await assertFails(getDocs(collection(user('out'), 'group_groups/g1/channels')))
  await assertFails(getDocs(collection(user('out'), 'group_groups/g1/channels/c1/messages')))
  await assertFails(getDocs(collection(user('out'), 'group_invites')), '초대 코드 목록')
  await assertSucceeds(getDoc(doc(user('out'), 'group_invites/CODE1')), '코드를 알면 조회')
})

test('group: 초대 코드가 맞을 때만 가입, 나 자신만 Member 로', async () => {
  await seedGroup()
  const join = (uid, code, role = 'member', extra = []) => {
    const db = user(uid)
    const b = writeBatch(db)
    b.set(doc(db, `group_groups/g1/joins/${uid}`), { code, ts: 1 })
    b.update(doc(db, 'group_groups/g1'), {
      memberIds: ['own', 'mem', uid, ...extra],
      [`members.${uid}`]: { name: uid, role },
    })
    return b.commit()
  }
  await assertFails(join('new', 'WRONG'), '틀린 코드')
  await assertFails(join('new', 'CODE1', 'owner'), 'Owner 로 가입')
  await assertFails(join('new', 'CODE1', 'member', ['friend']), '남까지 끼워 넣기')
  await assertSucceeds(join('new', 'CODE1'))
  await assertSucceeds(getDoc(doc(user('new'), 'group_groups/g1')))
})

test('group: Owner 만 그룹 수정·채널 생성·멤버 내보내기, 멤버는 나가기만', async () => {
  await seedGroup()
  await assertFails(updateDoc(doc(user('mem'), 'group_groups/g1'), { name: 'Hacked' }))
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/channels/c2'), { name: 'x', ts: 1 }))
  await assertSucceeds(setDoc(doc(user('own'), 'group_groups/g1/channels/c2'), { name: 'Party', ts: 1 }))
  await assertSucceeds(updateDoc(doc(user('own'), 'group_groups/g1'), { name: 'Renamed' }))
  await assertFails(updateDoc(doc(user('own'), 'group_groups/g1'), { ownerUid: 'mem' }), '소유자 바꾸기')
  await assertFails(updateDoc(doc(user('mem'), 'group_groups/g1'), { 'members.mem.role': 'owner' }), '스스로 승격')
  await assertSucceeds(updateDoc(doc(user('mem'), 'group_groups/g1'), { 'members.mem.name': 'New name' }))
  // 나가기
  const { deleteField } = await import('firebase/firestore')
  await assertFails(updateDoc(doc(user('own'), 'group_groups/g1'), { memberIds: ['mem'], 'members.own': deleteField() }), 'Owner 는 못 나간다')
  await assertSucceeds(updateDoc(doc(user('mem'), 'group_groups/g1'), { memberIds: ['own'], 'members.mem': deleteField() }))
  await assertFails(getDoc(doc(user('mem'), 'group_groups/g1')))
  await assertFails(deleteDoc(doc(user('mem'), 'group_groups/g1')))
  await assertSucceeds(deleteDoc(doc(user('own'), 'group_groups/g1')))
})

test('group: 메시지는 내 이름으로만, 지우기는 본인 또는 Owner', async () => {
  await seedGroup()
  const m = (uid, text = 'hi') => ({ uid, text, ts: 1 })
  await assertSucceeds(setDoc(doc(user('mem'), 'group_groups/g1/channels/c1/messages/m1'), m('mem')))
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/channels/c1/messages/m2'), m('own')), '남의 이름')
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/channels/c1/messages/m3'), m('mem', 'x'.repeat(4001))), '너무 김')
  await assertFails(setDoc(doc(user('out'), 'group_groups/g1/channels/c1/messages/m4'), m('out')), '멤버 아님')
  await assertSucceeds(setDoc(doc(user('own'), 'group_groups/g1/channels/c1/messages/m5'), m('own')))
  await assertFails(deleteDoc(doc(user('mem'), 'group_groups/g1/channels/c1/messages/m5')), '남의 메시지')
  await assertSucceeds(deleteDoc(doc(user('own'), 'group_groups/g1/channels/c1/messages/m1')), 'Owner 는 지운다')
})

test('group: 플랜은 멤버가, 통화 신호는 받는 사람만 읽는다', async () => {
  await seedGroup()
  await assertSucceeds(setDoc(doc(user('mem'), 'group_groups/g1/plans/p1'), { date: '2026-12-08', title: '광성축제', uid: 'mem', ts: 1 }))
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/plans/p2'), { date: '12/8', title: 'x', uid: 'mem', ts: 1 }), '날짜 형식')
  await assertFails(setDoc(doc(user('out'), 'group_groups/g1/plans/p3'), { date: '2026-12-08', title: 'x', uid: 'out', ts: 1 }))
  await assertSucceeds(setDoc(doc(user('mem'), 'group_groups/g1/call/mem'), { ts: 1, mic: true }))
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/call/own'), { ts: 1 }), '남의 참가 표시')
  await assertSucceeds(setDoc(doc(user('mem'), 'group_groups/g1/call_signals/s1'), { from: 'mem', to: 'own', data: '{}', ts: 1 }))
  await assertFails(setDoc(doc(user('mem'), 'group_groups/g1/call_signals/s2'), { from: 'own', to: 'mem', data: '{}', ts: 1 }), '남인 척')
  await assertSucceeds(getDocs(query(collection(user('own'), 'group_groups/g1/call_signals'), where('to', '==', 'own'))))
  await assertFails(getDocs(query(collection(user('mem'), 'group_groups/g1/call_signals'), where('to', '==', 'own'))), '남의 신호')
  await assertSucceeds(deleteDoc(doc(user('own'), 'group_groups/g1/call_signals/s1')))
})

/* ───────────── world (world_*) ───────────── */
const wp = (over = {}) => ({ sess: 's1', name: 'Eunu Park', handle: 'eunupark', photo: '', x: 1.5, z: -2, ry: 0.3, sit: null, ts: 1, ...over })

test('world: 접속자 표시는 본인 문서만 쓰고 로그인한 누구나 읽는다', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'world_players/u1'), wp()))
  await assertSucceeds(setDoc(doc(user('u1'), 'world_players/u1'), wp({ sit: '1:2', x: 3 })))
  await assertSucceeds(getDoc(doc(user('u2'), 'world_players/u1')))
  await assertSucceeds(getDocs(query(collection(user('u2'), 'world_players'), where('ts', '>', 0))))
  await assertFails(getDoc(doc(anon(), 'world_players/u1')), '로그인 안 함')
  await assertFails(setDoc(doc(user('u2'), 'world_players/u1'), wp()), '남의 문서')
  await assertSucceeds(setDoc(doc(user('u1'), 'world_players/u1'), wp({ iv: true })))
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ iv: 'yes' })), '투명 표시가 bool 이 아님')
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ admin: true })), '모르는 필드')
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ x: 'far' })), '위치가 숫자가 아님')
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ name: 'x'.repeat(81) })), '이름이 너무 김')
  await assertFails(deleteDoc(doc(user('u2'), 'world_players/u1')), '남의 문서 지우기')
  await assertSucceeds(setDoc(doc(user('u1'), 'world_players/u1'), wp({ look: '1203154' })))
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ look: 'x'.repeat(49) })), '꾸미기 값이 너무 김')
  await assertFails(setDoc(doc(user('u1'), 'world_players/u1'), wp({ look: 7 })), '꾸미기 값이 문자열이 아님')
  await assertSucceeds(deleteDoc(doc(user('u1'), 'world_players/u1')))
})

test('world: P2P 신호는 보낸 사람 = 나, 받는 사람만 읽고 지운다', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'world_signals/s1'), { from: 'a', to: 'b', data: '{}', ts: 1 }))
  await assertFails(setDoc(doc(user('a'), 'world_signals/s2'), { from: 'b', to: 'a', data: '{}', ts: 1 }), '남인 척')
  await assertFails(setDoc(doc(user('a'), 'world_signals/s3'), { from: 'a', to: 'b', data: 'x'.repeat(20000), ts: 1 }), '너무 큼')
  await assertSucceeds(getDocs(query(collection(user('b'), 'world_signals'), where('to', '==', 'b'))))
  await assertFails(getDocs(query(collection(user('c'), 'world_signals'), where('to', '==', 'b'))), '남의 신호')
  await assertFails(getDoc(doc(user('c'), 'world_signals/s1')), '제3자')
  await assertFails(deleteDoc(doc(user('c'), 'world_signals/s1')), '제3자가 지움')
  await assertFails(updateDoc(doc(user('b'), 'world_signals/s1'), { data: '{"x":1}' }), '고치기 없음')
  await assertSucceeds(deleteDoc(doc(user('b'), 'world_signals/s1')))
})

test('world: 채팅은 본인 uid 로 1~300자, 고치기 없음', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'world_chat/m1'), { uid: 'u1', name: 'James', text: '안녕', ts: Date.now() }))
  await assertSucceeds(getDocs(query(collection(user('u2'), 'world_chat'))))
  await assertFails(getDocs(query(collection(anon(), 'world_chat'))), '로그인 안 함')
  await assertFails(setDoc(doc(user('u1'), 'world_chat/m2'), { uid: 'u2', name: 'x', text: 'hi', ts: 1 }), '남인 척')
  await assertFails(setDoc(doc(user('u1'), 'world_chat/m3'), { uid: 'u1', name: 'x', text: '', ts: 1 }), '빈 글')
  await assertFails(setDoc(doc(user('u1'), 'world_chat/m4'), { uid: 'u1', name: 'x', text: 'y'.repeat(301), ts: 1 }), '너무 김')
  await assertFails(updateDoc(doc(user('u1'), 'world_chat/m1'), { text: 'edit' }), '고치기 없음')
  await assertFails(deleteDoc(doc(user('u2'), 'world_chat/m1')), '남의 글 지우기')
  await assertSucceeds(deleteDoc(doc(user('u1'), 'world_chat/m1')))
  // 1분 지난 줄은 로그인한 누구나 지운다(채팅은 1분만 남음), 새 줄은 본인만
  const now = Date.now()
  await assertSucceeds(setDoc(doc(user('u1'), 'world_chat/old'), { uid: 'u1', name: 'J', text: '옛 글', ts: now - 120000 }))
  await assertSucceeds(setDoc(doc(user('u1'), 'world_chat/new'), { uid: 'u1', name: 'J', text: '새 글', ts: now }))
  await assertFails(deleteDoc(doc(user('u2'), 'world_chat/new')), '1분 안 된 남의 글')
  await assertFails(deleteDoc(doc(anon(), 'world_chat/old')), '로그인 안 함')
  await assertSucceeds(deleteDoc(doc(user('u2'), 'world_chat/old')))
  await assertSucceeds(deleteDoc(doc(user('u1'), 'world_chat/new')))
})

test('world: 경찰청 신고는 로그인한 누구나 넣고 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  const r = { uid: 'u1', name: 'J', target: 'u2', tname: 'K', cat: '욕설·비하', detail: '', lines: [{ t: '나쁜 말', at: 1 }], ts: 1 }
  await assertSucceeds(setDoc(doc(user('u1'), 'world_reports/r1'), r))
  await assertFails(setDoc(doc(user('u1'), 'world_reports/r2'), { ...r, uid: 'u3' }), '남인 척')
  await assertFails(setDoc(doc(user('u1'), 'world_reports/r3'), { ...r, target: 'u1' }), '나를 신고')
  await assertFails(setDoc(doc(user('u1'), 'world_reports/r4'), { ...r, lines: Array.from({ length: 16 }, () => ({ t: 'x', at: 1 })) }), '줄이 너무 많음')
  await assertFails(setDoc(doc(user('u1'), 'world_reports/r5'), { ...r, extra: 1 }), '다른 필드')
  await assertFails(setDoc(doc(anon(), 'world_reports/r6'), r), '로그인 안 함')
  await assertFails(getDoc(doc(user('u1'), 'world_reports/r1')), '일반 사용자는 못 읽음')
  await assertFails(deleteDoc(doc(user('u1'), 'world_reports/r1')), '일반 사용자는 못 지움')
  await assertSucceeds(getDoc(doc(admin, 'world_reports/r1')))
  await assertSucceeds(deleteDoc(doc(admin, 'world_reports/r1')))
})

test('world: 공지는 관리자만 쓰고 누구나 읽음, 건의는 누구나 넣고 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  await assertSucceeds(setDoc(doc(admin, 'world_notices/n1'), { title: '최종 결정', text: '내용', ts: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'world_notices/n2'), { title: 'x', text: '', ts: 1 }), '일반 사용자 공지')
  await assertSucceeds(getDoc(doc(user('u1'), 'world_notices/n1')))
  await assertFails(getDoc(doc(anon(), 'world_notices/n1')), '로그인 안 함')
  await assertSucceeds(setDoc(doc(user('u1'), 'world_suggestions/s1'), { uid: 'u1', name: 'J', text: '좋아요', ts: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'world_suggestions/s2'), { uid: 'u2', name: 'J', text: '남인 척', ts: 1 }), '남인 척')
  await assertFails(setDoc(doc(user('u1'), 'world_suggestions/s3'), { uid: 'u1', name: 'J', text: '', ts: 1 }), '빈 글')
  await assertFails(getDoc(doc(user('u1'), 'world_suggestions/s1')), '일반 사용자는 못 읽음')
  await assertSucceeds(getDoc(doc(admin, 'world_suggestions/s1')))
  await assertSucceeds(deleteDoc(doc(admin, 'world_suggestions/s1')))
  await assertSucceeds(deleteDoc(doc(admin, 'world_notices/n1')))
})

test('world: 방문 기록은 본인 줄만 만들고 last 만 늘림, 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  const v = { uid: 'u1', email: 'u1@x.com', handle: 'u1', name: 'J', at: 100, last: 100 }
  const u1 = ssoUser('u1', 'u1@x.com')
  await assertSucceeds(setDoc(doc(u1, 'world_visits/v1'), v))
  await assertFails(setDoc(doc(u1, 'world_visits/v2'), { ...v, uid: 'u2' }), '남인 척')
  await assertFails(setDoc(doc(u1, 'world_visits/v3'), { ...v, extra: 1 }), '다른 필드')
  await assertSucceeds(updateDoc(doc(u1, 'world_visits/v1'), { last: 200 }))
  await assertFails(updateDoc(doc(u1, 'world_visits/v1'), { last: 150 }), 'last 줄이기')
  await assertFails(updateDoc(doc(u1, 'world_visits/v1'), { name: 'K' }), '이름 바꾸기')
  await assertFails(updateDoc(doc(u1, 'world_visits/v1'), { at: 1 }), '들어온 시각 바꾸기')
  await assertFails(updateDoc(doc(user('u2'), 'world_visits/v1'), { last: 300 }), '남의 기록')
  await assertFails(getDoc(doc(u1, 'world_visits/v1')), '일반 사용자는 못 읽음')
  await assertSucceeds(getDoc(doc(admin, 'world_visits/v1')))
  await assertSucceeds(deleteDoc(doc(admin, 'world_visits/v1')))
})

test('world: 채팅 전체 기록은 본인 줄만 만들고 수정 없음, 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  const c = { uid: 'u1', email: 'u1@x.com', handle: 'u1', name: 'J', text: '안녕', ts: 100 }
  const u1 = ssoUser('u1', 'u1@x.com')
  await assertSucceeds(setDoc(doc(u1, 'world_chat_log/c1'), c))
  await assertFails(setDoc(doc(u1, 'world_chat_log/c2'), { ...c, uid: 'u2' }), '남인 척')
  await assertFails(setDoc(doc(u1, 'world_chat_log/c3'), { ...c, text: '' }), '빈 글')
  await assertFails(setDoc(doc(u1, 'world_chat_log/c4'), { ...c, extra: 1 }), '다른 필드')
  await assertFails(updateDoc(doc(u1, 'world_chat_log/c1'), { text: '고침' }), '수정')
  await assertFails(deleteDoc(doc(u1, 'world_chat_log/c1')), '본인도 못 지움')
  await assertFails(getDoc(doc(u1, 'world_chat_log/c1')), '일반 사용자는 못 읽음')
  await assertSucceeds(getDoc(doc(admin, 'world_chat_log/c1')))
  await assertSucceeds(deleteDoc(doc(admin, 'world_chat_log/c1')))
})

test('world: 칠판 그림은 0~2번만, JPEG 문자열, 없앤 빔프로젝터(world_screens)는 아무도 못 올림', async () => {
  const img = 'data:image/jpeg;base64,AAAA'
  await assertFails(setDoc(doc(user('u1'), 'world_screens/0'), { uid: 'u1', name: 'J', img, ts: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'world_boards/9'), { uid: 'u1', img, ts: 1 }), '없는 번호')
  await assertFails(setDoc(doc(user('u1'), 'world_boards/1'), { uid: 'u1', img: 'javascript:x', ts: 1 }), 'JPEG 아님')
  await assertFails(setDoc(doc(user('u1'), 'world_boards/1'), { uid: 'u1', img: img + 'A'.repeat(200001), ts: 1 }), '너무 큼')
  await assertSucceeds(setDoc(doc(user('u2'), 'world_boards/1'), { uid: 'u2', img, ts: 1 }))
  await assertSucceeds(setDoc(doc(user('u1'), 'world_boards/1'), { uid: 'u1', img: '', ts: 2 }))
  await assertFails(deleteDoc(doc(user('u1'), 'world_boards/1')), '칠판 지우기는 관리자')
})

/* ───────────── lightworld (lightworld_*) ───────────── */
const lp = (over = {}) => ({ sess: 's1', name: 'Eunu Park', handle: 'eunupark', photo: '', x: 1500, z: 1000, ry: 0, ts: 1, ...over })

test('lightworld: 접속자 표시는 본인 문서만, 3D 필드는 거부', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'lightworld_players/u1'), lp()))
  await assertSucceeds(getDoc(doc(user('u2'), 'lightworld_players/u1')))
  await assertFails(getDoc(doc(anon(), 'lightworld_players/u1')), '로그인 안 함')
  await assertFails(setDoc(doc(user('u2'), 'lightworld_players/u1'), lp()), '남의 문서')
  await assertFails(setDoc(doc(user('u1'), 'lightworld_players/u1'), lp({ sit: '1:2' })), '모르는 필드')
  await assertFails(setDoc(doc(user('u1'), 'lightworld_players/u1'), lp({ x: 'far' })), '위치가 숫자가 아님')
  await assertSucceeds(deleteDoc(doc(user('u1'), 'lightworld_players/u1')))
})

test('lightworld: 신호·채팅은 world 와 같게', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'lightworld_signals/s1'), { from: 'a', to: 'b', data: '{}', ts: 1 }))
  await assertFails(setDoc(doc(user('a'), 'lightworld_signals/s2'), { from: 'b', to: 'a', data: '{}', ts: 1 }), '남인 척')
  await assertFails(getDoc(doc(user('c'), 'lightworld_signals/s1')), '제3자')
  await assertSucceeds(deleteDoc(doc(user('b'), 'lightworld_signals/s1')))
  const now = Date.now()
  await assertSucceeds(setDoc(doc(user('u1'), 'lightworld_chat/m1'), { uid: 'u1', name: 'J', text: 'Hello', ts: now }))
  await assertFails(setDoc(doc(user('u1'), 'lightworld_chat/m2'), { uid: 'u2', name: 'J', text: 'hi', ts: now }), '남인 척')
  await assertFails(deleteDoc(doc(user('u2'), 'lightworld_chat/m1')), '1분 안 된 남의 글')
  await assertSucceeds(setDoc(doc(user('u1'), 'lightworld_chat/old'), { uid: 'u1', name: 'J', text: '옛 글', ts: now - 120000 }))
  await assertSucceeds(deleteDoc(doc(user('u2'), 'lightworld_chat/old')))
})

test('lightworld: 채팅 기록·방문 기록은 본인 줄만 넣고 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  await assertSucceeds(setDoc(doc(user('u1'), 'lightworld_chat_log/l1'), { uid: 'u1', email: '', handle: 'guest', name: 'J', text: 'Hello', ts: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'lightworld_chat_log/l2'), { uid: 'u2', email: '', handle: 'guest', name: 'J', text: 'x', ts: 1 }), '남인 척')
  await assertFails(getDoc(doc(user('u1'), 'lightworld_chat_log/l1')), '일반 사용자는 못 읽음')
  await assertFails(updateDoc(doc(user('u1'), 'lightworld_chat_log/l1'), { text: 'edit' }), '고치기 없음')
  await assertSucceeds(getDoc(doc(admin, 'lightworld_chat_log/l1')))
  await assertSucceeds(setDoc(doc(user('u1'), 'lightworld_visits/v1'), { uid: 'u1', email: '', handle: 'guest', name: 'J', at: 10, last: 10 }))
  await assertSucceeds(updateDoc(doc(user('u1'), 'lightworld_visits/v1'), { last: 20 }))
  await assertFails(updateDoc(doc(user('u1'), 'lightworld_visits/v1'), { last: 5 }), 'last 줄이기')
  await assertFails(updateDoc(doc(user('u1'), 'lightworld_visits/v1'), { name: 'K' }), '이름 바꾸기')
  await assertFails(updateDoc(doc(user('u2'), 'lightworld_visits/v1'), { last: 30 }), '남의 줄')
  await assertFails(getDoc(doc(user('u1'), 'lightworld_visits/v1')), '일반 사용자는 못 읽음')
  await assertSucceeds(getDoc(doc(admin, 'lightworld_visits/v1')))
})

/* ───────────── village (village_*) ───────────── */
const vp = (over = {}) => ({ sess: 's1', name: 'Eunu Park', handle: 'eunupark', photo: '', x: 3, z: -4, look: '134215', ry: 0, ts: 1, ...over })

test('village: 접속자 표시는 본인 문서만, 모르는 필드는 거부', async () => {
  await assertSucceeds(setDoc(doc(user('u1'), 'village_players/u1'), vp()))
  await assertSucceeds(getDoc(doc(user('u2'), 'village_players/u1')))
  await assertFails(getDoc(doc(anon(), 'village_players/u1')), '로그인 안 함')
  await assertFails(setDoc(doc(user('u2'), 'village_players/u1'), vp()), '남의 문서')
  await assertFails(setDoc(doc(user('u1'), 'village_players/u1'), vp({ sit: '1:2' })), '모르는 필드')
  await assertFails(setDoc(doc(user('u1'), 'village_players/u1'), vp({ look: '<b>' })), '옷 번호 모양이 아님')
  await assertFails(setDoc(doc(user('u1'), 'village_players/u1'), vp({ face: 'x' })), '얼굴은 서버에 두지 않음')
  await assertFails(setDoc(doc(user('u1'), 'village_players/u1'), vp({ x: 'far' })), '위치가 숫자가 아님')
  await assertSucceeds(deleteDoc(doc(user('u1'), 'village_players/u1')))
})

test('village: 신호·채팅은 world 와 같게', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'village_signals/s1'), { from: 'a', to: 'b', data: '{}', ts: 1 }))
  await assertFails(setDoc(doc(user('a'), 'village_signals/s2'), { from: 'b', to: 'a', data: '{}', ts: 1 }), '남인 척')
  await assertFails(getDoc(doc(user('c'), 'village_signals/s1')), '제3자')
  await assertSucceeds(deleteDoc(doc(user('b'), 'village_signals/s1')))
  const now = Date.now()
  await assertSucceeds(setDoc(doc(user('u1'), 'village_chat/m1'), { uid: 'u1', name: 'J', text: 'Hello', ts: now }))
  await assertFails(setDoc(doc(user('u1'), 'village_chat/m2'), { uid: 'u2', name: 'J', text: 'hi', ts: now }), '남인 척')
  await assertFails(deleteDoc(doc(user('u2'), 'village_chat/m1')), '1분 안 된 남의 글')
  await assertSucceeds(setDoc(doc(user('u1'), 'village_chat/old'), { uid: 'u1', name: 'J', text: '옛 글', ts: now - 120000 }))
  await assertSucceeds(deleteDoc(doc(user('u2'), 'village_chat/old')))
})

test('village: 채팅 기록·방문 기록은 본인 줄만 넣고 관리자만 읽음', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  await assertSucceeds(setDoc(doc(user('u1'), 'village_chat_log/l1'), { uid: 'u1', email: '', handle: 'guest', name: 'J', text: 'Hello', ts: 1 }))
  await assertFails(setDoc(doc(user('u1'), 'village_chat_log/l2'), { uid: 'u2', email: '', handle: 'guest', name: 'J', text: 'x', ts: 1 }), '남인 척')
  await assertFails(getDoc(doc(user('u1'), 'village_chat_log/l1')), '일반 사용자는 못 읽음')
  await assertFails(updateDoc(doc(user('u1'), 'village_chat_log/l1'), { text: 'edit' }), '고치기 없음')
  await assertSucceeds(getDoc(doc(admin, 'village_chat_log/l1')))
  await assertSucceeds(setDoc(doc(user('u1'), 'village_visits/v1'), { uid: 'u1', email: '', handle: 'guest', name: 'J', at: 10, last: 10 }))
  await assertSucceeds(updateDoc(doc(user('u1'), 'village_visits/v1'), { last: 20 }))
  await assertFails(updateDoc(doc(user('u1'), 'village_visits/v1'), { last: 5 }), 'last 줄이기')
  await assertFails(updateDoc(doc(user('u1'), 'village_visits/v1'), { name: 'K' }), '이름 바꾸기')
  await assertFails(updateDoc(doc(user('u2'), 'village_visits/v1'), { last: 30 }), '남의 줄')
  await assertFails(getDoc(doc(user('u1'), 'village_visits/v1')), '일반 사용자는 못 읽음')
  await assertSucceeds(getDoc(doc(admin, 'village_visits/v1')))
})

/* ───────────── chill (chill_*) ───────────── */
const cs = (over = {}) => ({ sess: 's1', mic: true, cam: false, at: 1, name: 'Jason', photo: '', ts: 1, ...over })

test('chill: 방은 id 를 아는 로그인 사용자만 get(목록 없음), 만든 사람이 owner', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgh'), { owner: 'a', created: 1 }))
  await assertFails(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgi'), { owner: 'a', created: 1 }), '남을 owner 로')
  await assertFails(setDoc(doc(user('a'), 'chill_rooms/short'), { owner: 'a', created: 1 }), '짧은 id')
  await assertFails(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgj'), { owner: 'a', created: 1, x: 1 }), '다른 필드')
  await assertFails(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh'), { owner: 'b', created: 2 }), '방 뺏기')
  await assertSucceeds(getDoc(doc(user('b'), 'chill_rooms/abcd2345efgh')))
  await assertFails(getDocs(query(collection(user('b'), 'chill_rooms'), where('ts', '>', 0))), '모르는 방 목록')
  await assertFails(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgk'), { owner: 'a', created: 1, locked: true }), '잠긴 채 만들기')
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgk'), { owner: 'a', created: 1, name: '', locked: false }))
  await assertFails(getDocs(collection(anon(), 'chill_rooms')), '로그인 안 하고 목록')
  await assertFails(getDoc(doc(anon(), 'chill_rooms/abcd2345efgh')), '로그인 안 함')
})

test('chill: 친구 요청은 한쪽이, 수락은 받은 쪽만, 접속·지금 방은 수락한 친구만', async () => {
  const G = 'guest_ab12', id = `a_${G}`, req = (o = {}) => ({ u: ['a', G], by: 'a', ok: false, n: { a: 'Kim', [G]: 'Lee' }, at: 1, ...o })
  const st = (o = {}) => ({ name: 'Lee', photo: '', on: true, ts: serverTimestamp(), room: { id: 'abcd2345efgh', name: '', n: 1, since: 1, g: 'race', lock: false }, ...o })
  await assertFails(setDoc(doc(user('a'), `chill_pals/${id}`), req({ ok: true })), '수락된 채 만들기')
  await assertFails(setDoc(doc(user('a'), `chill_pals/${id}`), req({ by: G })), '남이 보낸 척')
  await assertFails(setDoc(doc(user('c'), `chill_pals/${id}`), req({ by: 'c' })), '남의 사이')
  await assertFails(setDoc(doc(user('a'), 'chill_pals/a_x'), req()), 'id 가 다름')
  await assertFails(setDoc(doc(user('a'), `chill_pals/${id}`), req({ n: { a: 'x'.repeat(41) } })), '긴 이름')
  await assertSucceeds(setDoc(doc(user('a'), `chill_pals/${id}`), req()))
  await assertSucceeds(setDoc(doc(user(G), `chill_users/${G}`), st()))
  await assertFails(setDoc(doc(user('a'), `chill_users/${G}`), st()), '남의 상태')
  await assertFails(setDoc(doc(user(G), `chill_users/${G}`), st({ ts: 5 })), '시각 속이기')
  await assertFails(setDoc(doc(user(G), `chill_users/${G}`), st({ room: { id: 'https://x' } })), '이상한 방')
  await assertFails(getDoc(doc(user('a'), `chill_users/${G}`)), '수락 전')
  await assertFails(updateDoc(doc(user('a'), `chill_pals/${id}`), { ok: true }), '보낸 쪽이 수락')
  await assertFails(updateDoc(doc(user(G), `chill_pals/${id}`), { ok: true, by: G }), '다른 필드')
  await assertSucceeds(updateDoc(doc(user(G), `chill_pals/${id}`), { ok: true }))
  await assertSucceeds(getDoc(doc(user('a'), `chill_users/${G}`)))
  await assertSucceeds(getDoc(doc(user(G), 'chill_users/a')))
  await assertFails(getDoc(doc(user('c'), `chill_users/${G}`)), '친구 아님')
  await assertFails(getDocs(collection(user('a'), 'chill_users')), '상태 목록')
  await assertSucceeds(getDocs(query(collection(user('a'), 'chill_pals'), where('u', 'array-contains', 'a'))))
  await assertFails(getDocs(query(collection(user('c'), 'chill_pals'), where('u', 'array-contains', 'a'))), '남의 친구 목록')
  await assertFails(deleteDoc(doc(user('c'), `chill_pals/${id}`)), '남의 사이 끊기')
  await assertSucceeds(deleteDoc(doc(user(G), `chill_pals/${id}`)))
  await assertFails(getDoc(doc(user('a'), `chill_users/${G}`)), '끊은 뒤')
  await assertSucceeds(setDoc(doc(user(G), `connect_blocks/${G}/u/a`), { at: serverTimestamp() }))
  await assertFails(setDoc(doc(user('a'), `chill_pals/${id}`), req()), '차단당함')
})

test('chill: TURN 하루 발급 수는 1씩만 올리고 줄이거나 지울 수 없다', async () => {
  await assertFails(setDoc(doc(anon(), 'chill_turn/2026-12-19'), { n: 1 }), '로그인 안 함')
  await assertFails(setDoc(doc(user('a'), 'chill_turn/2026-12-19'), { n: 0 }), '0 으로 시작')
  await assertFails(setDoc(doc(user('a'), 'chill_turn/today'), { n: 1 }), '날짜 아닌 id')
  await assertSucceeds(setDoc(doc(user('a'), 'chill_turn/2026-12-19'), { n: 1 }))
  await assertSucceeds(updateDoc(doc(user('b'), 'chill_turn/2026-12-19'), { n: increment(1) }))
  await assertSucceeds(getDoc(doc(user('b'), 'chill_turn/2026-12-19')))
  await assertFails(updateDoc(doc(user('a'), 'chill_turn/2026-12-19'), { n: 0 }), '되돌리기')
  await assertFails(updateDoc(doc(user('a'), 'chill_turn/2026-12-19'), { n: increment(5) }), '한 번에 여러 개')
  await assertFails(updateDoc(doc(user('a'), 'chill_turn/2026-12-19'), { n: increment(1), x: 1 }), '다른 필드')
  await assertFails(deleteDoc(doc(user('a'), 'chill_turn/2026-12-19')), '지우기')
})

test('chill: 참가 표시는 본인만, 신호는 참가한 사람이 보내고 받는 사람만 읽는다', async () => {
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgh'), { owner: 'a', created: 1 }))
  await assertFails(setDoc(doc(user('a'), 'chill_rooms/nope2345efgh/call/a'), cs()), '없는 방')
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgh/call/a'), cs()))
  await assertSucceeds(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call/b'), cs({ name: 'Mina' })))
  await assertFails(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call/a'), cs()), '남의 참가 표시')
  await assertFails(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call/b'), cs({ name: 'x'.repeat(41) })), '긴 이름')
  await assertSucceeds(getDocs(collection(user('b'), 'chill_rooms/abcd2345efgh/call')))
  await assertSucceeds(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call_signals/s1'), { from: 'b', to: 'a', data: '{}', ts: 1 }))
  await assertFails(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call_signals/s2'), { from: 'a', to: 'b', data: '{}', ts: 1 }), '남인 척')
  await assertFails(setDoc(doc(user('c'), 'chill_rooms/abcd2345efgh/call_signals/s3'), { from: 'c', to: 'a', data: '{}', ts: 1 }), '참가 안 함')
  await assertSucceeds(getDocs(query(collection(user('a'), 'chill_rooms/abcd2345efgh/call_signals'), where('to', '==', 'a'))))
  await assertFails(getDocs(query(collection(user('c'), 'chill_rooms/abcd2345efgh/call_signals'), where('to', '==', 'a'))), '남의 신호')
  await assertSucceeds(deleteDoc(doc(user('a'), 'chill_rooms/abcd2345efgh/call_signals/s1')))
  await assertSucceeds(deleteDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call/b')))
})

test('chill: 플랜 도구는 지금 방에 들어와 있는 사람만 읽고 쓰고, 정해진 문서·모양만, 지우기는 없다', async () => {
  const P = 'chill_rooms/abcd2345efgh/plan', one = { f: { 'n:a1': { t: 1, j: '{"x":"피자"}' } } }
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgh'), { owner: 'a', created: 1 }))
  await assertSucceeds(setDoc(doc(user('a'), 'chill_rooms/abcd2345efgh/call/a'), cs()))
  await assertSucceeds(setDoc(doc(user('a'), `${P}/wheel`), one, { merge: true }))
  await assertFails(setDoc(doc(user('b'), `${P}/wheel`), one, { merge: true }), '방에 안 들어온 사람')
  await assertFails(getDocs(collection(user('b'), P)), '방에 안 들어온 사람이 읽기')
  await assertSucceeds(setDoc(doc(user('b'), 'chill_rooms/abcd2345efgh/call/b'), cs({ name: 'Mina' })))
  await assertSucceeds(getDocs(collection(user('b'), P)))
  await assertSucceeds(setDoc(doc(user('b'), `${P}/wheel`), { f: { 'n:b1': { t: 2, j: '1' }, 'n:a1': deleteField() } }, { merge: true }))
  await assertSucceeds(setDoc(doc(user('b'), `${P}/memo`), { f: { 'm:a1': { t: 1, j: '{"o":1}' }, 't:a1:b': { t: 2, j: '{"a":[[1,"",0,"회의\\n"]],"x":[]}' } } }, { merge: true }))
  await assertSucceeds(setDoc(doc(user('a'), `${P}/board`), { f: { 's:a:0:a': { t: 1, j: '{"a":[],"x":[]}' } } }, { merge: true }))
  await assertFails(setDoc(doc(user('c'), `${P}/board`), { f: {} }), '방 밖에서 그림판')
  await assertFails(setDoc(doc(user('b'), `${P}/other`), one), '없는 도구')
  await assertFails(setDoc(doc(user('b'), `${P}/cal`), { f: 'x' }), '모양이 다름')
  await assertFails(setDoc(doc(user('b'), `${P}/cal`), { ...one, x: 1 }), '다른 필드')
  await assertFails(setDoc(doc(user('b'), `${P}/cal`), { f: Object.fromEntries(Array.from({ length: 401 }, (_, i) => ['k' + i, 1])) }), '너무 많음')
  await assertFails(deleteDoc(doc(user('b'), `${P}/wheel`)), '통째로 지우기')
  await assertFails(getDocs(collection(anon(), P)), '로그인 안 함')
})

test('chill: 잠긴 방 비밀번호를 차례로 다 쳐 보지 못한다', async () => {
  const R = 'chill_rooms/lock2345wxyz', T = R + '/tries/c', at = (ms) => new Date(Date.now() - ms)
  const tr = (pin, n, extra) => setDoc(doc(user('c'), T), { pin, n, at: serverTimestamp(), ...extra })
  const put = (n, ms) => seed((db) => setDoc(doc(db, T), { pin: '0000', n, at: at(ms) }))
  await seed(async (db) => { await setDoc(doc(db, R), { owner: 'a', created: 1, locked: true }); await setDoc(doc(db, R + '/secret/pin'), { pin: '1234' }) })
  await assertFails(tr('0000', 2), '처음부터 2')
  await assertFails(tr('0000', 1, { at: at(9e6) }), '시각 속이기')
  await assertFails(setDoc(doc(user('b'), T), { pin: '0000', n: 1, at: serverTimestamp() }), '남의 tries')
  await assertSucceeds(tr('0000', 1))
  await assertFails(setDoc(doc(user('c'), R + '/keys/c'), { pin: '1234' }), '적은 번호와 다른 번호')
  await assertFails(tr('0001', 2), '1초 안에 또')
  await assertFails(deleteDoc(doc(user('c'), T)), '지우고 다시')
  await assertFails(getDoc(doc(user('b'), T)), '남의 것 읽기')
  await put(4, 2000); await assertFails(tr('0001', 1), '횟수 되돌리기'); await assertSucceeds(tr('0001', 5))
  await put(5, 5000); await assertFails(tr('0001', 6), '다섯 번 뒤 1분 안')
  await put(5, 61000); await assertSucceeds(tr('1234', 6)); await assertSucceeds(setDoc(doc(user('c'), R + '/keys/c'), { pin: '1234' }))
  await put(40, 3700000); await assertSucceeds(tr('0001', 1))
})

test('chill: 요약·이름·잠금·방장 넘김', async () => {
  const R = 'chill_rooms/lock2345efgh'
  await assertSucceeds(setDoc(doc(user('a'), R), { owner: 'a', created: 1, name: '', locked: false }))
  await assertFails(updateDoc(doc(user('b'), R), { n: 2, ts: 5 }), '참가 안 한 사람의 요약')
  await assertSucceeds(setDoc(doc(user('a'), R + '/call/a'), cs({ ts: Date.now() })))
  await assertSucceeds(setDoc(doc(user('b'), R + '/call/b'), cs({ ts: Date.now() })))
  await assertSucceeds(updateDoc(doc(user('b'), R), { n: 2, since: 1, ts: 5, hostName: 'Jason' }))
  await assertFails(updateDoc(doc(user('b'), R), { n: 99 }), '이상한 인원')
  await assertFails(updateDoc(doc(user('b'), R), { name: 'mine' }), '방장 아닌 사람이 이름')
  await assertSucceeds(updateDoc(doc(user('a'), R), { name: 'Friday chill' }))
  await assertFails(updateDoc(doc(user('a'), R), { name: 'x'.repeat(31) }), '긴 이름')
  await assertFails(updateDoc(doc(user('b'), R), { owner: 'b' }), '방장이 있는데 뺏기')
  // 잠금: 비밀번호 없이 잠그기 안 됨, 방장만 비밀번호
  await assertFails(updateDoc(doc(user('a'), R), { locked: true }), '비밀번호 없이 잠그기')
  await assertFails(setDoc(doc(user('b'), R + '/secret/pin'), { pin: '1234' }), '방장 아닌 사람이 비밀번호')
  await assertFails(setDoc(doc(user('a'), R + '/secret/pin'), { pin: '12a4' }), '숫자 4자리 아님')
  const A = user('a'), b = writeBatch(A)
  b.set(doc(A, R + '/secret/pin'), { pin: '1234' }); b.update(doc(A, R), { locked: true })
  await assertSucceeds(b.commit())
  await assertSucceeds(getDoc(doc(user('a'), R + '/secret/pin')))
  await assertFails(getDoc(doc(user('b'), R + '/secret/pin')), '방장 아닌 사람이 비밀번호 읽기')
  // 이미 참가한 b 는 계속, 새로 오는 c 는 비밀번호가 맞아야
  await assertSucceeds(setDoc(doc(user('b'), R + '/call/b'), cs({ ts: Date.now() })))
  await assertSucceeds(getDocs(collection(user('b'), R + '/call')))
  await assertFails(getDocs(collection(user('c'), R + '/call')), '잠긴 방 참가자 목록')
  await assertFails(setDoc(doc(user('c'), R + '/call/c'), cs()), '비밀번호 없이 참가')
  await assertFails(setDoc(doc(user('c'), R + '/keys/c'), { pin: '0000' }), '틀린 비밀번호')
  await assertFails(setDoc(doc(user('c'), R + '/keys/d'), { pin: '1234' }), '남의 key')
  const T = R + '/tries/c', tr = (pin, n) => setDoc(doc(user('c'), T), { pin, n, at: serverTimestamp() })
  await assertFails(setDoc(doc(user('c'), R + '/keys/c'), { pin: '1234' }), 'tries 를 안 적고 바로')
  await assertSucceeds(tr('1234', 1))
  await assertSucceeds(setDoc(doc(user('c'), R + '/keys/c'), { pin: '1234' }))
  await assertSucceeds(setDoc(doc(user('c'), R + '/call/c'), cs()))
  // 비밀번호를 바꾸면 옛 key 로는 새로 못 들어옴
  await assertSucceeds(deleteDoc(doc(user('c'), R + '/call/c')))
  await assertSucceeds(setDoc(doc(user('a'), R + '/secret/pin'), { pin: '5678' }))
  await assertFails(setDoc(doc(user('c'), R + '/call/c'), cs()), '옛 비밀번호')
  // 풀기
  const u = writeBatch(A)
  u.update(doc(A, R), { locked: false }); u.delete(doc(A, R + '/secret/pin'))
  await assertSucceeds(u.commit())
  await assertSucceeds(setDoc(doc(user('c'), R + '/call/c'), cs()))
  // 방장이 나가면 참가자가 방장이 됨
  await assertSucceeds(deleteDoc(doc(user('a'), R + '/call/a')))
  await assertFails(updateDoc(doc(user('d'), R), { owner: 'd' }), '참가 안 한 사람')
  await assertFails(updateDoc(doc(user('b'), R), { owner: 'c' }), '남을 방장으로')
  await assertSucceeds(updateDoc(doc(user('b'), R), { owner: 'b', ts: 9 }))
  await assertSucceeds(updateDoc(doc(user('b'), R), { name: 'B room' }))
})

test('chill Plus: 권한은 관리자만 주고, 방 꾸미기·고정 방·팩·AI 횟수는 지금 로그인한 모두에게(결제 전), 남의 것은 못 씀', async () => {
  const admin = ssoUser('a1', 'tcoaep@gmail.com')
  await assertFails(setDoc(doc(user('p'), 'chill_plus/p'), { until: Date.now() + 9e9 }), '스스로 Plus')
  await assertSucceeds(setDoc(doc(admin, 'chill_plus/p'), { until: Date.now() + 9e6 }))
  await assertSucceeds(setDoc(doc(admin, 'chill_plus/old'), { until: Date.now() - 1000 }))
  await assertSucceeds(getDoc(doc(user('p'), 'chill_plus/p')))
  await assertFails(getDoc(doc(user('b'), 'chill_plus/p')), '남의 Plus 읽기')
  // 방 꾸미기
  const R = 'chill_rooms/plus2345efgh', th = { c: '#e2384d', bg: 'night', v: 1 }, img = 'data:image/jpeg;base64,AAAA'
  await assertSucceeds(setDoc(doc(user('p'), R), { owner: 'p', created: 1, name: '', locked: false }))
  await assertSucceeds(updateDoc(doc(user('p'), R), { theme: th }))
  await assertFails(updateDoc(doc(user('p'), R), { theme: { ...th, c: 'red' } }), '색 모양이 아님')
  await assertFails(updateDoc(doc(user('p'), R), { theme: { ...th, x: 1 } }), '다른 칸')
  await assertFails(updateDoc(doc(user('b'), R), { theme: th }), '방장 아님')
  await assertSucceeds(setDoc(doc(user('p'), R + '/look/bg'), { img }))
  await assertFails(setDoc(doc(user('p'), R + '/look/bg'), { img: img + 'A'.repeat(400000) }), '너무 큼')
  await assertFails(setDoc(doc(user('p'), R + '/look/bg'), { img: 'https://x' }), '사진 아님')
  await assertFails(setDoc(doc(user('b'), R + '/look/bg'), { img }), '방장 아님')
  await assertSucceeds(getDoc(doc(user('b'), R + '/look/bg')))
  const F0 = 'chill_rooms/free2345efgh', O = 'chill_rooms/oldp2345efgh'
  await assertSucceeds(setDoc(doc(user('b'), F0), { owner: 'b', created: 1, name: '', locked: false }))
  await assertSucceeds(updateDoc(doc(user('b'), F0), { theme: th }))
  await assertSucceeds(setDoc(doc(user('old'), O), { owner: 'old', created: 1, name: '', locked: false }))
  await assertSucceeds(updateDoc(doc(user('old'), O), { theme: th }))
  await assertFails(updateDoc(doc(anon(), O), { theme: th }), '로그인 안 함')
  // 고정 방: 자기 것으로만, 주인이 없을 때 남이 방장이 돼도 이름·꾸미기는 못 바꾸고 주인이 되찾음
  const M = 'chill_rooms/my02345efgh'
  await assertSucceeds(setDoc(doc(user('b'), 'chill_rooms/my0b2345efgh'), { owner: 'b', created: 1, name: '', locked: false, fixed: 'b' }))
  await assertFails(setDoc(doc(user('p'), 'chill_rooms/my0c2345efgh'), { owner: 'p', created: 1, name: '', locked: false, fixed: 'b' }), '남의 고정 방')
  await assertSucceeds(setDoc(doc(user('p'), M), { owner: 'p', created: 1, name: '', locked: false, fixed: 'p' }))
  await assertSucceeds(updateDoc(doc(user('p'), M), { name: 'P room' }))
  await assertSucceeds(setDoc(doc(user('b'), M + '/call/b'), cs({ ts: Date.now() })))
  await assertSucceeds(updateDoc(doc(user('b'), M), { owner: 'b', ts: 5 }))
  await assertFails(updateDoc(doc(user('b'), M), { name: 'mine' }), '임시 방장이 이름')
  await assertFails(updateDoc(doc(user('b'), M), { fixed: 'b' }), '고정 방 뺏기')
  await assertFails(updateDoc(doc(user('b'), M), { kick: { p: Date.now() + 1e6 } }), '주인 내보내기')
  const B = user('b'), w = writeBatch(B); w.set(doc(B, M + '/secret/pin'), { pin: '1234' }); w.update(doc(B, M), { locked: true }); await assertSucceeds(w.commit())
  await assertFails(updateDoc(doc(user('p'), M), { owner: 'p' }), '들어오기 전')
  await assertSucceeds(setDoc(doc(user('p'), M + '/call/p'), cs({ ts: Date.now() })))
  await assertSucceeds(updateDoc(doc(user('p'), M), { owner: 'p' }))
  await assertFails(getDoc(doc(user('c'), M + '/look/bg')), '잠긴 방 배경')
  // 팩
  const pk = { name: '급식', kind: 'words', items: ['돈가스'], ts: 1 }
  await assertSucceeds(setDoc(doc(user('p'), 'chill_packs/p/p/a1'), pk))
  await assertSucceeds(getDocs(collection(user('p'), 'chill_packs/p/p')))
  await assertFails(getDocs(collection(user('b'), 'chill_packs/p/p')), '남의 팩')
  await assertSucceeds(setDoc(doc(user('b'), 'chill_packs/b/p/a1'), pk))
  await assertFails(setDoc(doc(user('b'), 'chill_packs/p/p/a3'), pk), '남의 팩에 쓰기')
  await assertFails(setDoc(doc(user('p'), 'chill_packs/p/p/a2'), { ...pk, items: Array(201).fill('x') }), '너무 많음')
  await assertSucceeds(deleteDoc(doc(user('p'), 'chill_packs/p/p/a1')))
  // AI 횟수
  await assertSucceeds(setDoc(doc(user('p'), 'chill_ai/p_2026-12-25'), { n: 1 }))
  await assertSucceeds(updateDoc(doc(user('p'), 'chill_ai/p_2026-12-25'), { n: increment(1) }))
  await assertFails(updateDoc(doc(user('p'), 'chill_ai/p_2026-12-25'), { n: 1 }), '되돌리기')
  await assertFails(setDoc(doc(user('p'), 'chill_ai/b_2026-12-25'), { n: 1 }), '남의 횟수')
  await assertSucceeds(setDoc(doc(user('b'), 'chill_ai/b_2026-12-25'), { n: 1 }))
  await assertFails(setDoc(doc(anon(), 'chill_ai/all_2026-12-25'), { n: 1 }), '로그인 안 함')
  await assertSucceeds(setDoc(doc(user('p'), 'chill_ai/all_2026-12-25'), { n: 1 }))
  await assertSucceeds(updateDoc(doc(user('b'), 'chill_ai/all_2026-12-25'), { n: increment(1) }))
  await assertFails(updateDoc(doc(user('b'), 'chill_ai/all_2026-12-25'), { n: 0 }), '전체 횟수 되돌리기')
  await assertFails(deleteDoc(doc(user('b'), 'chill_ai/all_2026-12-25')), '전체 횟수 지우기')
})

test('chill: 방장이 왕관 넘기기·내보내기(kick)', async () => {
  const R = 'chill_rooms/kick2345efgh'
  await assertSucceeds(setDoc(doc(user('a'), R), { owner: 'a', created: 1, name: '', locked: false }))
  for (const u of ['a', 'b', 'c']) await assertSucceeds(setDoc(doc(user(u), R + '/call/' + u), cs({ ts: Date.now() })))
  // 왕관: 방장만, 통화에 있는 사람에게만
  await assertFails(updateDoc(doc(user('a'), R), { owner: 'z' }), '통화에 없는 사람에게 왕관')
  await assertFails(updateDoc(doc(user('b'), R), { owner: 'c' }), '방장 아닌 사람이 왕관 넘기기')
  await assertSucceeds(updateDoc(doc(user('a'), R), { owner: 'b' }))
  await assertFails(updateDoc(doc(user('a'), R), { owner: 'a' }), '넘긴 뒤 다시 뺏기')
  // 내보내기: 방장(b)만 kick·남의 참가 표시 지우기
  const later = Date.now() + 600000
  await assertFails(updateDoc(doc(user('c'), R), { kick: { a: later } }), '방장 아닌 사람이 kick')
  await assertFails(deleteDoc(doc(user('c'), R + '/call/a')), '방장 아닌 사람이 남의 참가 표시 지우기')
  await assertFails(updateDoc(doc(user('b'), R), { kick: { b: later } }), '방장이 자기를 kick')
  await assertFails(updateDoc(doc(user('b'), R), { kick: 'c' }), 'kick 이 map 아님')
  await assertSucceeds(updateDoc(doc(user('b'), R), { kick: { c: later } }))
  await assertSucceeds(deleteDoc(doc(user('b'), R + '/call/c')))
  await assertFails(setDoc(doc(user('c'), R + '/call/c'), cs({ ts: Date.now() })), '내보낸 사람이 다시 참가')
  // 시각이 지나면 다시 들어올 수 있음
  await assertSucceeds(updateDoc(doc(user('b'), R), { kick: { c: Date.now() - 1000 } }))
  await assertSucceeds(setDoc(doc(user('c'), R + '/call/c'), cs({ ts: Date.now() })))
})

/* ───────────── tbh ───────────── */
const IMG = 'data:image/jpeg;base64,AAAA'
const tnote = (o = {}) => ({ text: '왜 사니', img: '', c: 1, createdAt: serverTimestamp(), ...o })
test('tbh: 의견은 로그인 없이 누구나, 쓴 사람 정보는 못 넣음, 답글·지우기는 주인만', async () => {
  const N = 'tbh_users/eunupark/notes'
  await assertSucceeds(setDoc(doc(anon(), N + '/a'), tnote()))
  await assertSucceeds(setDoc(doc(user('u1'), N + '/b'), tnote({ text: '', img: IMG })))
  await assertSucceeds(getDocs(collection(anon(), N)))
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ text: '' })), '빈 의견')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ text: 'x'.repeat(301) })), '너무 긴 글')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ img: 'https://x.com/a.png' })), '바깥 이미지 주소')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ img: IMG + 'A'.repeat(230000) })), '너무 큰 사진')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ c: 6 })), '없는 색')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ createdAt: 1 })), '가짜 시각')
  await assertFails(setDoc(doc(user('u1'), N + '/c'), tnote({ uid: 'u1' })), '쓴 사람 필드')
  await assertFails(setDoc(doc(anon(), N + '/c'), tnote({ reply: '주인인 척' })), '답글 미리 넣기')
  await assertFails(setDoc(doc(anon(), 'tbh_users/other/notes/c'), tnote()), '없는 페이지')
  await assertFails(setDoc(doc(anon(), N + '/a'), tnote({ text: '덮어쓰기' })), '남의 의견 덮어쓰기')
  const me = ssoUser('own', OWNER)
  await assertSucceeds(updateDoc(doc(me, N + '/a'), { reply: '너무하다' }))
  await assertFails(updateDoc(doc(me, N + '/a'), { text: '바꾸기' }), '주인도 의견 글은 못 고침')
  await assertFails(updateDoc(doc(user('u1'), N + '/a'), { reply: 'x' }), '주인 아닌 답글')
  await assertFails(deleteDoc(doc(anon(), N + '/a')), '아무나 지우기')
  await assertSucceeds(deleteDoc(doc(me, N + '/a')))
})
test('tbh: 프로필은 누구나 읽고 주인만 고친다', async () => {
  const P = 'tbh_users/eunupark', d = (o = {}) => ({ name: 'Eunu Park', photo: IMG, bg: '', updatedAt: serverTimestamp(), ...o })
  const me = ssoUser('own', OWNER)
  await assertSucceeds(setDoc(doc(me, P), d()))
  await assertSucceeds(setDoc(doc(me, P), d({ bg: 'data:image/jpeg;base64,' + 'A'.repeat(690000) })))
  await assertSucceeds(getDoc(doc(anon(), P)))
  await assertFails(setDoc(doc(anon(), P), d()), '비로그인')
  await assertFails(setDoc(doc(ssoUser('u2', 'other@x.com'), P), d()), '다른 사람')
  await assertFails(setDoc(doc(ssoUser('own', OWNER, false), P), d()), '검증 안 된 이메일')
  await assertFails(setDoc(doc(me, P), d({ name: '' })), '빈 이름')
  await assertFails(setDoc(doc(me, P), d({ bg: 'javascript:1' })), '이미지 아님')
  await assertFails(setDoc(doc(me, 'tbh_users/other'), d()), '없는 페이지')
  await assertFails(deleteDoc(doc(me, P)))
})

/* ───────────── 손님·정지된 계정·기록 위조 ───────────── */
const guest = (uid = 'guest_1') => user(uid, { guest: true })
const anonAcct = (uid = 'an1') => user(uid, { firebase: { sign_in_provider: 'anonymous', identities: {} } })
const blocked = (uid, ms = Date.now() + 3600e3, more = {}) => user(uid, { blocked: ms, ...more })

test('손님·익명 계정은 chill 만 쓰고 world(회원만)·회원용 컬렉션은 못 쓴다', async () => {
  for (const db of [guest('g1'), anonAcct('g1')]) {
    for (const p of ['world', 'lightworld', 'village']) {
      await assertFails(setDoc(doc(db, p + '_chat/' + Math.random()), { uid: 'g1', name: 'J', text: 'hi', ts: 1 }), p)
      await assertFails(getDocs(collection(db, p + '_chat')), p)
      await assertFails(getDocs(collection(db, p + '_players')), p)
    }
    await assertSucceeds(setDoc(doc(db, 'chill_rooms/abcdefgh' + Math.floor(Math.random() * 1e6)), { owner: 'g1', created: 1, name: '' }))
    await assertFails(setDoc(doc(db, 'users/g1/memos/m1'), { t: 1 }), 'memo')
    await assertFails(setDoc(doc(db, 'pin_users/g1'), { a: 1 }), 'pin')
    await assertFails(setDoc(doc(db, 'invest_users/g1'), { favs: [], updatedAt: 1 }), 'invest')
    await assertFails(setDoc(doc(db, 'design_users/g1/projects/p'), { a: 1 }), 'design')
    await assertFails(setDoc(doc(db, 'fitness_users/g1/plans/main'), { updated: 1, data: '{}' }), 'fitness')
    await assertFails(setDoc(doc(db, 'games_users/g1'), { character: null }), 'games')
    await assertFails(setDoc(doc(db, 'keywordReactions/k1/votes/g1'), { type: 'hot', updatedAt: 1 }), 'hot')
    await assertFails(setDoc(doc(db, 'connect_usernames/ggg'), { uid: 'g1' }), 'connect')
  }
})

test('정지·밴(blocked 클레임)된 계정은 자기 문서도 못 쓰고, 기간이 끝나면 다시 된다', async () => {
  await assertFails(setDoc(doc(blocked('u1'), 'users/u1/memos/m1'), { t: 1 }))
  await assertFails(setDoc(doc(blocked('u1'), 'world_chat/c1'), { uid: 'u1', name: 'J', text: 'hi', ts: 1 }))
  await assertFails(getDocs(collection(blocked('u1'), 'world_chat')))
  await assertFails(getDoc(doc(blocked('u1'), 'chill_rooms/abcdefgh')))
  await assertFails(getDoc(doc(blocked('a1', Date.now() + 3600e3, { sso_email: OWNER, sso_email_verified: true }), 'wae_plan/main')))
  await assertSucceeds(setDoc(doc(blocked('u1', Date.now() - 1000), 'users/u1/memos/m1'), { t: 1 }))
})

test('방문·채팅 기록의 이메일은 비우거나 내 것만', async () => {
  const v = { uid: 'u1', email: 'u1@x.com', handle: 'u1', name: 'J', at: 100, last: 100 }
  const c = { uid: 'u1', email: 'u1@x.com', handle: 'u1', name: 'J', text: 'x', ts: 1 }
  for (const p of ['world', 'lightworld', 'village']) {
    await assertSucceeds(setDoc(doc(ssoUser('u1', 'u1@x.com'), p + '_visits/a'), { ...v, email: 'U1@x.com' }), '대소문자는 달라도 됨')
    await assertSucceeds(setDoc(doc(googleUser('u1', 'u1@x.com'), p + '_visits/b'), v), '옛 팝업 로그인')
    await assertSucceeds(setDoc(doc(user('u1'), p + '_visits/c'), { ...v, email: '' }), '이메일 비움')
    await assertFails(setDoc(doc(user('u1', { guest: true }), p + '_visits/g'), { ...v, email: '' }), '손님')
    await assertFails(setDoc(doc(ssoUser('u1', 'u1@x.com'), p + '_visits/d'), { ...v, email: OWNER }), '남의 이메일')
    await assertFails(setDoc(doc(user('u1', { guest: true }), p + '_chat_log/e'), { ...c, email: OWNER }), '손님이 남의 이메일')
    await assertSucceeds(setDoc(doc(ssoUser('u1', 'u1@x.com'), p + '_chat_log/f'), c))
  }
})

test('dailyTrends: 회원이 오늘치만, 문서 이름이 맞아야', async () => {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  const d = (geo, date) => ({ geo, date, trends: [{ keyword: 'a' }], createdAt: serverTimestamp() })
  await assertFails(setDoc(doc(anon(), 'dailyTrends/KR_' + day(0)), d('KR', day(0))), '로그인 안 함')
  await assertFails(setDoc(doc(user('u1'), 'dailyTrends/KR_' + day(5)), d('KR', day(5))), '미래 날짜 미리 채우기')
  await assertFails(setDoc(doc(user('u1'), 'dailyTrends/KR_' + day(-9)), d('KR', day(-9))), '지난 날짜')
  await assertFails(setDoc(doc(user('u1'), 'dailyTrends/x'), d('KR', day(0))), '다른 문서 이름')
  await assertFails(setDoc(doc(user('u1'), 'dailyTrends/ZZ_' + day(0)), d('ZZ', day(0))), '없는 지역')
  await assertSucceeds(setDoc(doc(user('u1'), 'dailyTrends/KR_' + day(0)), d('KR', day(0))))
  await assertFails(setDoc(doc(user('u2'), 'dailyTrends/KR_' + day(0)), d('KR', day(0))), '이미 있음')
  await assertSucceeds(getDoc(doc(anon(), 'dailyTrends/KR_' + day(0))))
})

test('games_parties: 참가·나가기는 자기 자신만, 게임은 방장만', async () => {
  const me = (n) => ({ name: n, photo: '' })
  await assertSucceeds(setDoc(doc(user('h'), 'games_parties/ABCDE'), { hostUid: 'h', game: null, status: 'lobby', members: { h: me('H') }, memberIds: ['h'], createdAt: serverTimestamp() }))
  await assertFails(setDoc(doc(user('h'), 'games_parties/FGHIJ'), { hostUid: 'h', members: {}, memberIds: ['h', 'x'] }), '남을 넣고 만들기')
  const ref = (u) => doc(user(u), 'games_parties/ABCDE')
  await assertSucceeds(updateDoc(ref('a'), { 'members.a': me('A'), memberIds: ['h', 'a'] }))
  await assertFails(updateDoc(ref('b'), { 'members.a': me('남이 바꿈') }), '남의 이름')
  await assertFails(updateDoc(ref('b'), { memberIds: ['b'] }), '남을 내보내기')
  await assertFails(updateDoc(ref('b'), { 'members.b': { name: 'x'.repeat(200), photo: '' }, memberIds: ['h', 'a', 'b'] }), '긴 이름')
  await assertFails(updateDoc(ref('a'), { game: 'swarm' }), '방장만')
  await assertSucceeds(updateDoc(ref('h'), { game: 'swarm', status: 'playing' }))
  await assertSucceeds(updateDoc(ref('a'), { 'members.a': deleteField(), memberIds: ['h'] }))
})

test('group: 색은 #rrggbb 만, 플랜은 내 이름으로만', async () => {
  const g = (o = {}) => ({ name: 'G', color: '#cc0000', ownerUid: 'o', memberIds: ['o'], members: { o: { role: 'owner', name: 'O', photo: '' } }, inviteCode: 'c', ...o })
  await assertFails(setDoc(doc(user('o'), 'group_groups/g1'), g({ color: 'red;background:url(x)' })))
  await assertSucceeds(setDoc(doc(user('o'), 'group_groups/g1'), g()))
  await assertFails(updateDoc(doc(user('o'), 'group_groups/g1'), { color: '"><img>' }))
  await assertSucceeds(setDoc(doc(user('o'), 'group_groups/g1/plans/p1'), { date: '2026-01-01', title: 'T', note: '', uid: 'o', ts: 1 }))
  await assertFails(setDoc(doc(user('o'), 'group_groups/g1/plans/p2'), { date: '2026-01-01', title: 'T', note: '', uid: 'x', ts: 1 }), '남인 척')
})

test('wae_errors: 관리자만 읽고 지우고, 화면에서는 아무도 못 씀', async () => {
  const admin = () => ssoUser('a1', 'tcoaep@gmail.com')
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'wae_errors/e1'), { m: 'x', n: 1, last: 1 }))
  await assertFails(getDoc(doc(user('u1'), 'wae_errors/e1')))
  await assertFails(setDoc(doc(user('u1'), 'wae_errors/e2'), { m: 'x' }))
  await assertFails(deleteDoc(doc(anon(), 'wae_errors/e1')))
  await assertSucceeds(getDoc(doc(admin(), 'wae_errors/e1')))
  await assertSucceeds(deleteDoc(doc(admin(), 'wae_errors/e1')))
})
