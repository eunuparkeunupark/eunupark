// 외부 도메인(예: whyhot.net) 연동: 쿠키는 공유할 수 없으므로 "한 번만 쓰는 짧은 코드"를 넘겨준다.
//
//  1) 서비스가 /api/authorize?return=<자기 URL> 로 이동시킨다 (silent=1 을 붙이면 로그인 화면 없이 확인만)
//  2) 세션 쿠키가 있으면 코드를 발급해 return#sso_code=<코드> 로 302 (없으면 로그인 후 돌아옴, silent 면 return#sso_none=1)
//  3) 서비스(브라우저)가 POST /api/exchange {code} 로 커스텀 토큰을 받아 Firebase 에 로그인
//
// 코드: 32바이트 난수, DB 에는 SHA-256 해시만 저장, 30초 유효, 1회용, 발급 대상 origin 에서만 교환 가능.
// 토큰은 URL 에 싣지 않고, 코드는 서버 로그/Referer 에 남지 않도록 fragment(#)에 싣는다.

import { createHash, randomBytes } from 'node:crypto'
import { CODE_TTL_MS, settings, ssoClaims } from './config.js'
import { applyCors, clearCookie, json, noStore, readCookie } from './http.js'
import { parseReturnUrl } from './returnUrl.js'
import { getBlock } from './members.js'

export const COLLECTION = 'ssoCodes'
const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const CODE_RE = /^[A-Za-z0-9_-]{43}$/ // 32 bytes base64url

/** 코드를 만들어 저장하고 원문 코드를 돌려준다. */
export async function issueCode(db, { uid, origin, now = Date.now() }) {
  const code = randomBytes(32).toString('base64url')
  await db.collection(COLLECTION).doc(sha256(code)).set({
    uid,
    origin,
    expMs: now + CODE_TTL_MS,
    expireAt: new Date(now + CODE_TTL_MS), // Firestore TTL 정책용(선택)
  })
  return code
}

/**
 * 코드를 1회 소비한다(트랜잭션으로 읽고 삭제). 성공하면 { uid } 를, 실패하면 { error } 를 돌려준다.
 * 어떤 실패든 문서는 지운다 — 같은 코드를 다시 시도할 수 없게.
 */
export async function consumeCode(db, { code, origin, now = Date.now() }) {
  if (typeof code !== 'string' || !CODE_RE.test(code)) return { error: 'invalid_code' }
  const ref = db.collection(COLLECTION).doc(sha256(code))
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return { error: 'invalid_code' }
    const data = snap.data()
    tx.delete(ref) // 이후 어떤 검사에서 실패해도 코드는 이미 폐기된다
    if (data.expMs < now) return { error: 'expired_code' }
    if (data.origin !== origin) return { error: 'origin_mismatch' }
    return { uid: data.uid }
  })
}

const html = (res, status, text) => {
  noStore(res)
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.status(status).send(text)
}

/** GET /api/authorize?return=<url> */
export function authorizeHandler(deps) {
  return async function authorize(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    const { authOrigin, allowLocalhost, extraHosts } = deps.settings()
    const ret = parseReturnUrl(typeof req.query?.return === 'string' ? req.query.return : '', { allowLocalhost, extraHosts })
    if (!ret) return html(res, 400, 'invalid return URL')

    // silent=1: 로그인 화면을 보여주지 않는다. 세션이 없으면 return#sso_none=1 로 그냥 돌려보낸다(페이지를 열 때의 자동 확인용).
    const silent = req.query?.silent === '1'
    const toLogin = () => {
      if (silent) {
        const back = new URL(ret)
        back.hash = 'sso_none=1'
        noStore(res)
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader('Location', back.href)
        return res.status(302).end()
      }
      const self = `${authOrigin}/api/authorize?return=${encodeURIComponent(ret)}`
      noStore(res)
      res.setHeader('Location', `${authOrigin}/login?return=${encodeURIComponent(self)}`)
      return res.status(302).end()
    }

    const cookie = readCookie(req)
    if (!cookie) return toLogin()

    let claims
    try {
      claims = await deps.verifySession(cookie)
    } catch {
      res.setHeader('Set-Cookie', clearCookie())
      return toLogin()
    }

    const target = new URL(ret)
    const code = await issueCode(deps.db(), { uid: claims.uid, origin: target.origin, now: deps.now() })
    target.hash = `sso_code=${code}`
    noStore(res)
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Location', target.href)
    return res.status(302).end()
  }
}

/** POST /api/exchange { code }  — Origin 은 코드를 발급받은 origin 이어야 한다. 쿠키/자격증명은 쓰지 않는다. */
export function exchangeHandler(deps) {
  return async function exchange(req, res) {
    const allowed = applyCors(req, res, 'POST', { includeExtra: true, credentials: false })
    if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    const origin = req.headers.origin
    if (!allowed || !origin) return json(res, 403, { error: 'bad_origin' })

    const result = await consumeCode(deps.db(), { code: req.body?.code, origin, now: deps.now() })
    if (result.error) return json(res, result.error === 'origin_mismatch' ? 403 : 400, { error: result.error })

    try {
      const block = await getBlock(deps.db(), result.uid).catch(() => null)
      if (block) return json(res, 403, { error: 'blocked', blocked: block })
      const user = await deps.getUser(result.uid)
      const customToken = await deps.createCustomToken(result.uid, ssoClaims(user.email, user.emailVerified))
      return json(res, 200, {
        customToken,
        user: { uid: user.uid, email: user.email ?? null, name: user.displayName ?? null, picture: user.photoURL ?? null },
      })
    } catch (err) {
      console.error('exchange failed:', err?.code ?? err?.message)
      return json(res, 500, { error: 'exchange_failed' })
    }
  }
}

