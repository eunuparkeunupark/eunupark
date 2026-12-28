// "같이 있었던 시간" 계산 — 순수 함수(Firestore 없음). /api/here 와 테스트가 같이 쓴다.
//
// 한 사람이 위치를 보낼 때(핑)마다 그 사람 쪽 기록만 고친다. 상대도 자기 핑에서 자기 쪽을 고치므로
// 둘의 기록은 거의 같고, 한 번의 만남을 두 번 세지 않는다.

export const NEAR = 50          // 이 거리(m) 안이면 "근처": Today 지도에 남고 추천의 "자주 스친 사람"에 쓰인다
export const TOGETHER = 20      // 이 거리(m) 안이면 "같이 있음": Lists 의 함께 보낸 시간에 더한다
export const FRESH = 90_000     // 상대의 마지막 위치가 이만큼(ms) 안이어야 센다
export const MAX_DT = 60        // 핑 한 번에 더하는 최대 시간(초). 페이지를 닫았다 열어도 그 사이를 세지 않는다
export const FIRST_DT = 15      // 이전 핑이 없거나 오래됐을 때 한 번에 더하는 시간(초)
export const SEG_GAP = 300      // 같은 사람과의 구간: 이만큼(초) 넘게 끊기면 새 구간
export const MAX_SEGS = 120     // 하루, 한 사람당 구간 수 상한
export const MAX_PTS = 6000     // 하루 경로 점 수 상한(pts 는 [t,lat,lng, t,lat,lng, …] 평평한 배열: Firestore 는 배열 안 배열을 못 넣는다)
export const TRACK_MOVE = 5     // 경로 점: 이만큼(m) 넘게 움직였거나
export const TRACK_EVERY = 60   //           이만큼(초) 지났을 때만 남긴다
export const CELL = 0.001       // 격자 칸(도). 위도 0.001° ≈ 111m 라 50m 안의 사람은 늘 이웃 3×3 칸 안에 있다
export const KEEP_DAYS = 31     // 하루 기록(경로·만남)을 남기는 날 수

// 가짜 위치 막기: 폰이 보낸 좌표는 증명할 수 없으므로, 말이 안 되게 순간이동한 위치는 한동안 아무도 못 만난 것으로 친다.
export const MAX_SPEED = 100           // m/s(360km/h, KTX 보다 조금 빠름). 이보다 빠르면 순간이동
export const JUMP_SLACK = 300          // 이만큼(m)은 GPS 가 튀는 것으로 보고 봐준다
export const SETTLE = 10 * 60_000      // 첫 위치·순간이동 뒤 이만큼(ms) 지나야 만남을 센다. 하루 안에 되풀이하면 두 배씩
export const SETTLE_MAX = 24 * 3600_000

const R = 6371008.8
const rad = (d) => (d * Math.PI) / 180

/** 두 점 사이 거리(m). */
export function dist(a, b) {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

const ix = (v) => Math.floor(v / CELL + 1e-9)
export const cellOf = (lat, lng) => `${ix(lat)}_${ix(lng)}`
/** 내 칸 + 주변 8칸(Firestore `in` 조건은 30개까지). */
export function cellsAround(lat, lng) {
  const a = ix(lat); const b = ix(lng)
  const out = []
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(`${a + i}_${b + j}`)
  return out
}

export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
/** 'YYYY-MM-DD' 에 n 일 더하기 */
export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

/** 보낸 값 검사. 잘못되면 null. */
export function cleanPing(b, now) {
  if (!b || typeof b !== 'object') return null
  const lat = Number(b.lat); const lng = Number(b.lng); const acc = Number(b.acc)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null
  if (!Number.isFinite(acc) || acc < 0) return null
  if (!isDay(b.day)) return null
  // 브라우저의 날짜(사용자 시간대)는 서버의 UTC 날짜에서 하루 안이어야 한다
  const utc = new Date(now).toISOString().slice(0, 10)
  if (![addDays(utc, -1), utc, addDays(utc, 1)].includes(b.day)) return null
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: Math.round(acc), day: b.day }
}

/**
 * 이 위치를 언제부터 믿을지. 돌려준 값을 connect_here 에 함께 저장한다.
 * @param prev {at, lat, lng, okAt?, jumps?, jumpAt?} | null   지난 핑
 * @returns {{okAt, jumps, jumpAt}} okAt 이 지나기 전에는 나도 남도 이 사람과의 만남을 세지 않는다
 */
export function trustOf(prev, me, now) {
  if (!prev) return { okAt: now + SETTLE, jumps: 0, jumpAt: 0 }
  const keep = { okAt: prev.okAt || 0, jumps: prev.jumps || 0, jumpAt: prev.jumpAt || 0 }
  const secs = Math.max(0, (now - prev.at) / 1000)
  if (dist(prev, me) <= JUMP_SLACK + MAX_SPEED * secs) return keep
  const jumps = now - keep.jumpAt < 24 * 3600_000 ? keep.jumps + 1 : 1
  return { okAt: now + Math.min(SETTLE_MAX, SETTLE * 2 ** Math.min(10, jumps - 1)), jumps, jumpAt: now }
}

/** 이번 핑에서 더할 시간(초). */
export function creditSecs(prevAt, now) {
  if (!prevAt) return FIRST_DT
  const s = (now - prevAt) / 1000
  if (s < 0) return 0
  if (s > MAX_DT * 2) return FIRST_DT
  return Math.min(MAX_DT, Math.round(s))
}

/**
 * 핑 하나를 적용한다.
 * @param {object} o
 *   me    {uid, lat, lng, acc}          지금 내 위치
 *   prev  {at, lat, lng} | null         지난 핑(connect_here)
 *   now   ms
 *   day   'YYYY-MM-DD'                  내 날짜
 *   others [{uid, lat, lng, acc, at, okAt?}]   주변 칸의 사람들(나 빼고). okAt 이 안 지난 사람은 안 센다
 *   okAt  ms                          내 위치를 믿기 시작하는 때(trustOf)
 *   dayDoc {pts:[t,lat,lng,…], people:{uid:{secs, segs:[{s,e,lat,lng,d,n}]}}} | null   오늘 내 기록
 *   list   {people:{uid:{secs, days, last, lastDay}}} | null      내 Lists
 *   seen   {people:{uid:{days, lastDay, last}}} | null           50m 안 스친 날 수(서버만)
 * @returns {{dayDoc, listUpd, seenUpd, near:string[], together:string[], dt}}
 *   listUpd/seenUpd = 바뀐 사람만 {uid: 새 값}
 */
export function applyPing({ me, prev, now, day, others, dayDoc, list, seen, okAt = 0 }) {
  const dt = creditSecs(prev?.at, now)
  const t = Math.floor(now / 1000)
  const doc = {
    pts: Array.isArray(dayDoc?.pts) ? dayDoc.pts.slice() : [],
    people: { ...(dayDoc?.people || {}) },
  }
  // 내 경로
  const n3 = doc.pts.length - (doc.pts.length % 3)
  const last = n3 ? doc.pts.slice(n3 - 3, n3) : null
  if (!last || t - last[0] >= TRACK_EVERY || dist({ lat: last[1], lng: last[2] }, me) >= TRACK_MOVE) {
    if (n3 / 3 < MAX_PTS) { doc.pts.length = n3; doc.pts.push(t, me.lat, me.lng) }
  }

  const near = []; const together = []
  const listUpd = {}; const seenUpd = {}
  for (const o of okAt > now ? [] : others) {
    if (!o || o.uid === me.uid || (o.okAt || 0) > now || now - o.at > FRESH || o.at > now + 30_000) continue
    const d = dist(me, o)
    if (d > NEAR) continue
    near.push(o.uid)
    const dr = Math.round(d)
    // 오늘 만남(구간)
    const p = { secs: 0, segs: [], ...(doc.people[o.uid] || {}) }
    const segs = (Array.isArray(p.segs) ? p.segs : []).map((s) => ({ ...s }))
    const cur = segs[segs.length - 1]
    if (cur && t - cur.e <= SEG_GAP) {
      const n = (cur.n || 1) + 1
      cur.lat = Math.round(((cur.lat * (n - 1) + me.lat) / n) * 1e6) / 1e6 // 구간 동안 내 위치의 평균
      cur.lng = Math.round(((cur.lng * (n - 1) + me.lng) / n) * 1e6) / 1e6
      cur.e = t; cur.d = Math.min(cur.d, dr); cur.n = n
    } else if (segs.length < MAX_SEGS) {
      segs.push({ s: t, e: t, lat: me.lat, lng: me.lng, d: dr, n: 1 })
    }
    doc.people[o.uid] = { secs: p.secs + dt, segs }

    // 스친 날 수(50m)
    const sv = seen?.people?.[o.uid] || { days: 0, lastDay: null, last: 0 }
    seenUpd[o.uid] = { days: sv.lastDay === day ? sv.days : sv.days + 1, lastDay: day, last: now }

    // 같이 보낸 시간(20m)
    if (d <= TOGETHER) {
      together.push(o.uid)
      const lv = list?.people?.[o.uid] || { secs: 0, days: 0, last: 0, lastDay: null }
      listUpd[o.uid] = { secs: lv.secs + dt, days: lv.lastDay === day ? lv.days : lv.days + 1, last: now, lastDay: day }
    }
  }
  return { dayDoc: doc, listUpd, seenUpd, near, together, dt }
}

/* ---------- 추천 ---------- */
export const KNOWN = 600 // 이만큼(초) 함께했으면 "아는 사람"(Lists 에 나옴)

/**
 * 추천 점수. 이미 아는 사람·숨긴 사람·나는 뺀다.
 * @param {object} o
 *   me      uid
 *   mine    {uid:{secs}}               내 Lists
 *   lists   {uid: {uid:{secs}}}        내 상위 사람들의 Lists
 *   seen    {uid:{days}}               내가 50m 안에서 스친 날 수
 *   family  [{uid, via, rel}]          연결된 가족의 가족(계정 있는 사람)
 *   hide    [uid]
 * @returns [{uid, score, reason:{kind, via?, secs?, days?, rel?}}] 점수 순
 */
export function scoreRecs({ me, mine = {}, lists = {}, seen = {}, family = [], hide = [] }, max = 20) {
  const skip = new Set([me, ...hide])
  for (const [u, v] of Object.entries(mine)) if ((v?.secs || 0) >= KNOWN) skip.add(u)
  const best = new Map() // uid → {score, reason}
  const add = (uid, score, reason) => {
    if (skip.has(uid) || !(score > 0)) return
    const cur = best.get(uid)
    if (!cur) best.set(uid, { uid, score, reason, top: score })
    else {
      cur.score += score
      if (score > cur.top) { cur.top = score; cur.reason = reason }
    }
  }
  // 1) 친구의 친구: √(나↔P × P↔Q) 시간(시간 단위)
  for (const [p, theirs] of Object.entries(lists)) {
    const a = (mine[p]?.secs || 0) / 3600
    if (a <= 0) continue
    for (const [q, v] of Object.entries(theirs || {})) {
      const b = (v?.secs || 0) / 3600
      if (q === p || b * 3600 < KNOWN) continue
      add(q, Math.sqrt(a * b), { kind: 'fof', via: p, secs: v.secs })
    }
  }
  // 2) 자주 스친 사람: 3일 이상
  for (const [q, v] of Object.entries(seen)) {
    const days = v?.days || 0
    if (days >= 3) add(q, 0.4 * days, { kind: 'seen', days })
  }
  // 3) 가족의 가족
  for (const f of family) add(f.uid, 1.5, { kind: 'family', via: f.via, rel: f.rel })
  return [...best.values()].sort((x, y) => y.score - x.score).slice(0, max)
    .map(({ uid, score, reason }) => ({ uid, score: Math.round(score * 100) / 100, reason }))
}
