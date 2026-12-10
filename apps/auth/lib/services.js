// eunupark.com 메인의 서비스 태그 목록. 관리자 화면 Plan 이 표를 저장할 때 wae_plan/main 의 pub 필드에
// 링크·색이 정해진 서비스만 [{n,u,c}] 로 같이 넣고, 여기서 그 목록만 공개로 돌려준다(표 전체는 관리자 전용 그대로).
const URL_RE = /^https:\/\/[a-z0-9-]{1,40}\.eunupark\.com\/?$/
const COLOR_RE = /^#[0-9a-f]{3,8}$/i

export function cleanServices(raw) {
  let arr
  try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw } catch { return null }
  if (!Array.isArray(arr)) return null
  return arr
    .filter((s) => s && typeof s.n === 'string' && s.n.trim() && s.n.length <= 40 && URL_RE.test(s.u) && COLOR_RE.test(s.c))
    .slice(0, 100)
    .map((s) => ({ n: s.n.trim(), u: s.u, c: s.c }))
}

// 공개(pub): 누구나. 비공개(priv): ?private=1 요청에서 서버가 관리자 세션을 확인했을 때만(아니면 빈 목록).
export function servicesHandler({ db, cors, isAdmin = async () => false }) {
  return async (req, res) => {
    const wantPrivate = req.query?.private === '1'
    const allowed = cors(req, res, wantPrivate)
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' })
    if (wantPrivate) {
      res.setHeader('Cache-Control', 'no-store')
      if (allowed === false) return res.status(403).json({ error: 'bad_origin' })
      try {
        if (!(await isAdmin(req))) return res.status(200).json({ services: [] })
        const snap = await db().collection('wae_plan').doc('main').get()
        return res.status(200).json({ services: (snap.exists && cleanServices(snap.get('priv'))) || [] })
      } catch {
        return res.status(200).json({ services: [] })
      }
    }
    try {
      const snap = await db().collection('wae_plan').doc('main').get()
      const services = snap.exists ? cleanServices(snap.get('pub')) : null
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=60')
      return res.status(200).json({ services })
    } catch {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(500).json({ error: 'unavailable' })
    }
  }
}
