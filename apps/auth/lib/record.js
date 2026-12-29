// 서비스 이용 기록(Record). 로그인한 사람이 어느 서비스를 언제 썼는지 한 줄씩 wae_records 에 남긴다.
//  - 남기기: client.js 가 세션을 확인한 뒤 POST /api/record?p=<경로> 를 보낸다(열 때, 보고 있는 동안 5분마다, 떠날 때).
//    누구인지는 세션 쿠키로, 어느 서비스인지는 브라우저가 붙이는 Origin 으로 서버가 정한다(보낸 값은 하위 도구를 고르는 데만).
//    같은 서비스를 GAP 안에 다시 쓰면 새 줄 대신 last(마지막으로 본 시각)만 늘린다. 쓴 시간 = last - at.
//  - 보기: GET /api/record[?uid=][&svc=][&before=] 관리자만, admin.eunupark.com 에서만. 최신순. svc 는 하위 도구까지(studio → studio/design 도).
//  - 같은 주소로 화면 오류도 받는다(POST 본문 { err }, lib/errors.js). GET ?health=1 은 상태 확인.
//  - 문서 id 가 `<uid>_<뒤집은 시각>` 이라 이름순 = 그 사람의 최신순이다(복합 색인이 필요 없다).
//  - Vercel Hobby 는 함수가 12개까지라 남기기와 보기를 api/record.js 하나에 둔다.

import { FieldPath } from 'firebase-admin/firestore'
import { health, parseError, saveError } from './errors.js'
import { applyCors, json, readCookie } from './http.js'
import { profileOf } from './renew.js'
import { currentHost, isAdminClaims, membersCors, serviceFromReturn } from './members.js'

export const RECORDS = 'wae_records'
export const GAP_MS = 15 * 60 * 1000
export const PAGE = 100
const SCAN = 300 // 서비스를 골라 볼 때 한 번에 읽는 줄 수(복합 색인 없이 걸러 낸다)
const SCAN_MAX = 1500 // 한 요청에서 읽는 최대 줄 수. 넘으면 찾은 만큼만 주고 next 로 이어 간다
const MIN_WRITE_MS = 20 * 1000 // 이보다 자주 오면 쓰지 않는다
const RECENT = 6 // 이어 쓸 줄을 찾을 때 보는 최근 줄 수(여러 탭을 같이 열어 둔 경우)
const FLIP = 9e15

// 서비스로 세지 않는 곳: 메인·로그인·관리자 화면
const SKIP = new Set(['', 'www', 'auth', 'admin'])
// 한 도메인 안에 있는 따로 된 서비스(첫 번째 경로)
const SUB = {
  studio: ['design', 'video', 'music', 'photo', 'house'],
  world: ['light'],
  games: ['badminton', 'basketball', 'boxing', 'liar', 'networth', 'servicewar', 'swarm', 'tribe', 'village', 'wars'],
}

/** Origin + 경로 → 'memo' | 'studio/design' … 서비스가 아니면 null. */
export function serviceOf(origin, path = '') {
  const host = serviceFromReturn(origin)
  if (!host) return null
  const name = currentHost(host).replace(/\.?eunupark\.com$/, '')
  if (SKIP.has(name) || name.includes('.')) return null
  const first = typeof path === 'string' ? path.slice(0, 200).split('/')[1] : ''
  return SUB[name]?.includes(first) ? `${name}/${first}` : name
}

export const recordId = (uid, at) => `${uid}_${FLIP - at}`

/** 그 사람의 줄을 최신순으로. before(ms)를 주면 그 시각부터(그 줄 포함) 옛날 쪽으로. */
async function ofUser(db, uid, n, before) {
  const snap = await db.collection(RECORDS)
    .orderBy(FieldPath.documentId())
    .startAt(before ? recordId(uid, before) : `${uid}_`)
    .endAt(`${uid}_9`)
    .limit(n)
    .get()
  return snap.docs.filter((d) => d.data().uid === uid)
}

export async function saveRecord(db, claims, svc, now = Date.now()) {
  const open = (await ofUser(db, claims.uid, RECENT)).find((d) => d.data().svc === svc && now - d.data().last < GAP_MS)
  if (open) {
    if (now - open.data().last >= MIN_WRITE_MS) await open.ref.update({ last: now })
    return
  }
  const p = profileOf(claims)
  await db.collection(RECORDS).doc(recordId(claims.uid, now)).set({
    uid: claims.uid,
    name: p.name,
    email: p.email,
    picture: p.picture,
    svc,
    at: now,
    last: now,
  })
}

/** 최신순 n 줄. uid 가 없으면 모두의 줄. */
async function newest(db, uid, n, before) {
  if (uid) return ofUser(db, uid, n, before)
  let q = db.collection(RECORDS).orderBy('at', 'desc')
  if (before) q = q.startAt(before)
  return (await q.limit(n).get()).docs
}

export async function listRecords(db, { uid, before, svc }) {
  const size = svc ? SCAN : PAGE
  const rows = []
  let next = before
  // 한 줄 더 읽어서, 있으면 다음 쪽이 거기서 시작한다
  for (let read = 0; read < SCAN_MAX; read += size) {
    const docs = await newest(db, uid, size + 1, next)
    for (const d of docs.slice(0, size)) {
      const r = d.data()
      if (svc && r.svc !== svc && !String(r.svc).startsWith(svc + '/')) continue
      if (rows.length === PAGE) return { records: rows, next: r.at }
      rows.push({ id: d.id, uid: r.uid, name: r.name ?? null, email: r.email ?? null, picture: r.picture ?? null, svc: r.svc, at: r.at, last: r.last })
    }
    next = docs.length > size ? docs[size].data().at : null
    if (!next || !svc) break
  }
  return { records: rows, next }
}

/** deps: { auth: () => Auth, db: () => Firestore, adminEmails, homeOrigins, now? } */
export function recordHandler(deps) {
  return async function handler(req, res) {
    const post = req.method === 'POST'
    if (req.method === 'OPTIONS') return res.status(applyCors(req, res, 'POST') ? 204 : 403).end()
    if (!post && req.method !== 'GET') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    if (!post && req.query?.health !== undefined) {
      try { return json(res, 200, await health(deps.db(), deps.now?.() ?? Date.now())) }
      catch (err) { console.error('health failed:', err?.code ?? err?.message); return json(res, 500, { ok: false }) }
    }
    const allowed = post ? applyCors(req, res, 'POST') && !!req.headers.origin : membersCors(req, res, deps.homeOrigins)
    if (!allowed) return json(res, 403, { error: 'bad_origin' })

    const svc = post ? serviceOf(req.headers.origin, req.query?.p) : null
    const bug = post ? parseError(req.body) : null
    if (bug) { // 로그인 안 한 사람(손님·Chill Offline)의 오류도 받는다
      const from = svc ?? (serviceFromReturn(req.headers.origin) || '').replace(/\.?eunupark\.com$/, '')
      try { return json(res, 200, { ok: await saveError(deps.db(), from || 'main', bug, deps.now?.() ?? Date.now()) }) }
      catch (err) { console.error('error save failed:', err?.code ?? err?.message); return json(res, 500, { error: 'record_failed' }) }
    }
    if (post && !svc) return json(res, 200, { ok: false }) // 서비스가 아닌 화면

    const cookie = readCookie(req)
    if (!cookie) return json(res, 401, { error: 'not_signed_in' })
    let claims
    try {
      claims = await deps.auth().verifySessionCookie(cookie, true)
    } catch {
      return json(res, 401, { error: 'not_signed_in' })
    }

    if (post) {
      try {
        await saveRecord(deps.db(), claims, svc, deps.now?.() ?? Date.now())
        return json(res, 200, { ok: true })
      } catch (err) {
        console.error('record save failed:', err?.code ?? err?.message)
        return json(res, 500, { error: 'record_failed' })
      }
    }

    if (!isAdminClaims(claims, deps.adminEmails)) return json(res, 403, { error: 'not_admin' })
    const uid = req.query?.uid ?? ''
    const before = req.query?.before === undefined ? 0 : Number(req.query.before)
    if (typeof uid !== 'string' || uid.length > 128 || uid.includes('/')) return json(res, 400, { error: 'bad_uid' })
    const only = req.query?.svc ?? ''
    if (typeof only !== 'string' || !/^[a-z0-9/-]{0,60}$/.test(only)) return json(res, 400, { error: 'bad_svc' })
    if (!Number.isSafeInteger(before) || before < 0 || before >= FLIP) return json(res, 400, { error: 'bad_before' })
    try {
      return json(res, 200, await listRecords(deps.db(), { uid, before, svc: only }))
    } catch (err) {
      console.error('records failed:', err?.code ?? err?.message)
      return json(res, 500, { error: 'records_failed' })
    }
  }
}
