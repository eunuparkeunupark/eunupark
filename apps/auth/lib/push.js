// EP Chill 푸시 알림(웹 푸시): 앱을 꺼 놓아도 친구가 방을 열거나 부르면 알려 준다.
// POST /api/guest { push: { a, … }, idToken }  (chill.eunupark.com 에서만)
//   key  → { key }                         구독에 쓰는 공개 키(로그인 필요 없음)
//   on   { sub, lang } / off { e }         이 기기 등록·해제
//   open { rid }                           내가 연 방을 친구들에게(30분에 한 번)
//   call { rid, to }                       친구 한 명을 내 방으로 부르기(한 사람에게 30초에 한 번)
// 저장(서버만): chill_push/{기기 주소의 해시} { uid, e, p, a, l, at }, chill_rings/{보낸 사람} { o, c, day, n }.
// 기기 주소마다 문서가 하나라, 같은 기기에서 다른 계정으로 바꾸면 알림도 새 계정 것만 온다.
import { createECDH, createHash } from 'node:crypto'
import webpush from 'web-push'
import { json } from './http.js'

export const OPEN_GAP = 30 * 60e3, CALL_GAP = 30e3, DAY_MAX = 200
const MAX_DEVICES = 10, MAX_FRIENDS = 200
const ROOM = /^[a-z0-9]{8,24}$/, UID = /^[A-Za-z0-9_-]{1,128}$/

// 알림 회사 서버로만 보낸다(주소는 브라우저가 준 값이라, 그대로 믿으면 우리 서버가 아무 곳에나 요청을 보내게 된다)
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com)$/
export function goodSub(s) {
  const e = s?.endpoint, p = s?.keys?.p256dh, a = s?.keys?.auth
  if (typeof e !== 'string' || e.length > 1000 || typeof p !== 'string' || typeof a !== 'string') return null
  let u; try { u = new URL(e) } catch { return null }
  if (u.protocol !== 'https:' || u.port || u.username || !HOSTS.test(u.hostname)) return null
  if (Buffer.from(p, 'base64url').length !== 65 || Buffer.from(a, 'base64url').length !== 16) return null
  return { e, p, a }
}
export const deviceId = (e) => createHash('sha256').update(e).digest('hex').slice(0, 40)

/** 웹 푸시 서명 키(VAPID). 서버 비밀값에서 늘 같은 키가 나온다. */
export function vapidKeys(secret) {
  const d = createECDH('prime256v1'), k = secret('chill-web-push-v1')
  d.setPrivateKey(k)
  return { publicKey: d.getPublicKey().toString('base64url'), privateKey: k.toString('base64url') }
}

const clean = (s, n) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, n)
/** 받는 사람의 언어로 쓴 알림. */
export function message(kind, { name, room, rid, lang }) {
  const ko = lang === 'ko', who = clean(name, 40) || (ko ? '친구' : 'A friend'), r = clean(room, 30)
  const title = kind === 'call' ? (ko ? `${who}님이 불러요` : `${who} is calling you`) : (ko ? `${who}님이 방을 열었어요` : `${who} opened a room`)
  const body = (r ? `${r} · ` : '') + (ko ? '눌러서 들어가기' : 'Tap to join')
  return { t: kind, rid, name: who, title, body }
}

/** 보내도 되는지 보고 보낸 때를 적는다(트랜잭션 안에서). 안 되면 null. */
export function spend(d, kind, to, now) {
  const day = new Date(now + 9 * 3600e3).toISOString().slice(0, 10), n = d?.day === day ? d.n || 0 : 0
  if (n >= DAY_MAX) return null
  const c = Object.fromEntries(Object.entries(d?.c || {}).filter(([, t]) => now - t < CALL_GAP))
  if (kind === 'open' && now - (d?.o || 0) < OPEN_GAP) return null
  if (kind === 'call') { if (c[to]) return null; c[to] = now }
  return { o: kind === 'open' ? now : d?.o || 0, c, day, n: n + 1 }
}

export async function handlePush(req, res, { auth, db: getDb, secret, send = webpush.sendNotification, now = Date.now }) {
  const q = req.body.push, bad = () => json(res, 400, { error: 'bad_request' })
  try {
    if (q.a === 'key') return json(res, 200, { key: vapidKeys(secret).publicKey })
    const { idToken } = req.body
    if (typeof idToken !== 'string' || idToken.length < 20) return bad()
    let me; try { me = await auth().verifyIdToken(idToken) } catch { return json(res, 401, { error: 'not_signed_in' }) }
    if ((me.blocked || 0) > now()) return json(res, 403, { error: 'blocked' })
    const db = getDb(), uid = me.uid, devices = db.collection('chill_push')

    if (q.a === 'on') {
      const s = goodSub(q.sub); if (!s) return bad()
      await devices.doc(deviceId(s.e)).set({ uid, ...s, l: q.lang === 'ko' ? 'ko' : 'en', at: now() })
      const mine = (await devices.where('uid', '==', uid).get()).docs.sort((a, b) => b.data().at - a.data().at)
      await Promise.all(mine.slice(MAX_DEVICES).map((d) => d.ref.delete()))
      return json(res, 200, { ok: true })
    }
    if (q.a === 'off') {
      if (typeof q.e !== 'string') return bad()
      const ref = devices.doc(deviceId(q.e)), s = await ref.get()
      if (s.exists && s.data().uid === uid) await ref.delete()
      return json(res, 200, { ok: true })
    }
    if (q.a !== 'open' && q.a !== 'call') return bad()
    if (!ROOM.test(q.rid || '') || (q.a === 'call' && (!UID.test(q.to || '') || q.to === uid))) return bad()

    // 정말 그 방에 들어와 있는 사람만, 서로 수락한 친구에게만
    const room = db.collection('chill_rooms').doc(q.rid)
    const [rs, inRoom, pals] = await Promise.all([room.get(), room.collection('call').get(), db.collection('chill_pals').where('u', 'array-contains', uid).get()])
    const mine = inRoom.docs.find((d) => d.id === uid)
    if (!rs.exists || !mine) return json(res, 403, { error: 'not_in_room' })
    // 참가 표시가 3분 넘게 멈춘 사람은 나간 것(앱이 튕기면 표시가 남는다): 부르면 알림이 가야 한다
    const live = (d) => { const t = d.data().ts, ms = t?.toMillis ? t.toMillis() : t; return !ms || now() - ms < 180000 }
    const here = new Set(inRoom.docs.filter(live).map((d) => d.id)), kick = rs.data().kick || {}
    let to = pals.docs.map((d) => d.data()).filter((d) => d.ok === true).map((d) => d.u.find((x) => x !== uid)).filter((u) => u && !here.has(u) && !((kick[u] || 0) > now()))
    if (q.a === 'call') to = to.filter((u) => u === q.to)
    to = to.slice(0, MAX_FRIENDS)
    // 어느 쪽이든 차단했으면 보내지 않는다
    if (to.length) {
      const B = (a, b) => db.collection('connect_blocks').doc(a).collection('u').doc(b)
      const s = await db.getAll(...to.flatMap((u) => [B(u, uid), B(uid, u)]))
      to = to.filter((_, i) => !s[i * 2].exists && !s[i * 2 + 1].exists)
    }
    if (!to.length) return json(res, 200, { ok: true, sent: 0 })
    const ring = db.collection('chill_rings').doc(uid)
    const ok = await db.runTransaction(async (t) => { const s = await t.get(ring), d = spend(s.exists ? s.data() : null, q.a, q.to, now()); if (d) t.set(ring, d); return !!d })
    if (!ok) return json(res, 429, { error: 'too_soon' })

    const subs = []
    for (let i = 0; i < to.length; i += 30) subs.push(...(await devices.where('uid', 'in', to.slice(i, i + 30)).get()).docs)
    const vapidDetails = { subject: 'https://chill.eunupark.com', ...vapidKeys(secret) }
    let sent = 0
    await Promise.all(subs.map(async (doc) => {
      const d = doc.data(), m = message(q.a, { name: mine.data().name, room: rs.data().name, rid: q.rid, lang: d.l })
      try {
        await send({ endpoint: d.e, keys: { p256dh: d.p, auth: d.a } }, JSON.stringify(m), { vapidDetails, TTL: q.a === 'call' ? 120 : 1800, urgency: 'high', topic: deviceId(q.rid).slice(0, 32), timeout: 6000 })
        sent++
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await doc.ref.delete().catch(() => {}) // 앱을 지웠거나 알림을 끈 기기
        else console.warn('push send failed', e?.statusCode || e?.code || 'error')
      }
    }))
    return json(res, 200, { ok: true, sent })
  } catch (e) {
    console.error('push failed', e?.code || e?.message)
    return json(res, 500, { error: 'push_failed' })
  }
}
