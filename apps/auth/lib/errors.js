// 화면 오류 모으기. client.js 가 모든 서비스에서 잡힌 오류를 POST /api/record 본문 { err: { m, s } } 으로 보내면
// 같은 오류끼리 wae_errors/{해시} 한 줄로 센다(몇 번·처음·마지막). 관리자 화면 Reports → 오류에서 보고 지운다.
// 로그인 안 한 사람의 오류도 받으므로: 개인정보는 지우고, 하루에 새로 생기는 줄은 DAY_NEW 개, 서버마다 1분에 PER_MIN 번까지만 쓴다.
import { createHash } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'

export const ERRORS = 'wae_errors'
export const DAY_NEW = 200
const PER_MIN = 30, PER_LIFE = 2000 // 서버 하나가 1분에 / 켜져 있는 동안 쓰는 최대(Firestore 하루 쓰기 한도를 지킴)
const HOUR = 3600e3

// 이메일·주소의 물음표 뒤·긴 번호는 지운다
export const clean = (v, n) => String(v ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>').replace(/\?[^\s):]*/g, '').replace(/[A-Za-z0-9_-]{24,}/g, '<id>').slice(0, n)

export function parseError(body) {
  let b = body
  if (typeof b === 'string') { if (b.length > 6000) return null; try { b = JSON.parse(b) } catch { return null } }
  const e = b?.err
  if (!e || typeof e.m !== 'string' || !e.m.trim()) return null
  return { m: clean(e.m, 300), s: clean(typeof e.s === 'string' ? e.s : '', 1200) }
}

export const errorId = (svc, e) => createHash('sha256').update(`${svc}|${e.m.replace(/\d+/g, '#')}|${(e.s.match(/[\w./-]+\.m?js/) || [''])[0]}`).digest('hex').slice(0, 32)

let minute = 0, inMinute = 0, life = 0
export async function saveError(db, svc, e, now = Date.now()) {
  const m = Math.floor(now / 60e3)
  if (m !== minute) { minute = m; inMinute = 0 }
  if (++inMinute > PER_MIN || ++life > PER_LIFE) return false
  const ref = db.collection(ERRORS).doc(errorId(svc, e)), day = db.collection(ERRORS).doc('_day')
  return db.runTransaction(async (t) => {
    const [cur, d] = await Promise.all([t.get(ref), t.get(day)])
    if (cur.exists) { t.update(ref, { n: FieldValue.increment(1), last: now }); return true }
    const today = new Date(now).toISOString().slice(0, 10), used = d.exists && d.get('d') === today ? d.get('n') : 0
    if (used >= DAY_NEW) return false
    t.set(day, { d: today, n: used + 1 })
    t.set(ref, { svc, m: e.m, s: e.s, n: 1, first: now, last: now })
    return true
  })
}

// 상태 확인(.github/workflows/health.yml 이 부름): DB 를 읽을 수 있는지 + 지난 7시간에 처음 생겨 세 번 넘게 난 오류 종류 수. 자세한 내용은 주지 않는다
let cached = null
export async function health(db, now = Date.now()) {
  if (cached && now - cached.at < 5 * 60e3) return cached.v
  const s = await db.collection(ERRORS).where('first', '>', now - 7 * HOUR).limit(50).get()
  const v = { ok: true, newErrors: s.docs.filter((d) => d.get('n') >= 3).length }
  cached = { at: now, v }
  return v
}
