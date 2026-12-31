// GET /api/session  (credentials: 'include')
// 각 서비스가 로드될 때 호출. 세션이 유효하면 { user, customToken } — 서비스는 customToken 으로
// signInWithCustomToken 해서 Firestore 규칙(request.auth.uid)을 그대로 쓴다.
// CORS: Origin 이 *.eunupark.com 일 때만 응답을 읽을 수 있다.

import { adminAuth, adminDb } from '../lib/admin.js'
import { activeBlock, allAdminEmails, isAdminClaims, MEMBERS } from '../lib/members.js'
import { SESSION_MS, settings, ssoClaims } from '../lib/config.js'
import { profileOf, renewCookie, shouldRenew } from '../lib/renew.js'
import { applyCors, clearCookie, json, readCookie, sessionCookie } from '../lib/http.js'
import { safeReturnUrl } from '../lib/returnUrl.js'
import { readPrefs } from '../lib/prefs.js'
import { sessionProfile } from '../lib/profile.js'

export default async function handler(req, res) {
  const allowed = applyCors(req, res, 'GET')
  if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS')
    return json(res, 405, { error: 'method_not_allowed' })
  }
  if (!allowed) return json(res, 403, { error: 'bad_origin' })

  const cookie = readCookie(req)
  if (!cookie) return json(res, 200, { user: null })

  try {
    const auth = adminAuth()
    // checkRevoked: 로그아웃(everywhere)·계정 비활성화가 즉시 반영된다
    const claims = await auth.verifySessionCookie(cookie, true)
    // 정지·밴된 계정: 로그인 상태로 취급하지 않고 사유만 돌려준다(서비스들이 안내 화면을 띄운다)
    // 못 읽으면(member = null) 막지도, 프로필을 다시 묻지도 않는다
    const member = await Promise.resolve().then(() => adminDb().collection(MEMBERS).doc(claims.uid).get()).then((s) => (s.exists ? s.data() : {}))
      .catch((e) => { console.error('member read failed:', e?.code ?? e?.message); return null })
    const block = activeBlock(member)
    if (block) return json(res, 200, { user: null, blocked: block })
    const me = profileOf(claims)
    // 쓰고 있는 사람은 로그인이 안 풀리게 새 쿠키로
    if (shouldRenew(claims)) { const fresh = await renewCookie(auth, claims); if (fresh) res.setHeader('Set-Cookie', sessionCookie(fresh, SESSION_MS / 1000)) }
    const customToken = await auth.createCustomToken(claims.uid, ssoClaims(me.email, me.email_verified))
    // 계정 공통 설정(언어). 못 읽어도 로그인은 그대로 된다
    const prefs = await readPrefs(adminDb(), claims.uid).catch((e) => { console.error('prefs read failed:', e?.code ?? e?.message); return {} })
    const ret = typeof req.query?.return === 'string' ? req.query.return : null
    return json(res, 200, {
      // 로그인 페이지가 이미 로그인된 사용자를 바로 돌려보낼 때 쓴다. 검증은 서버가 한다.
      ...(ret !== null && { redirect: safeReturnUrl(ret, { allowLocalhost: settings().allowLocalhost }) }),
      user: {
        uid: claims.uid,
        email: me.email,
        // name·picture·handle(EP 아이디). 아직 아이디를 안 정했으면 setup: true
        ...sessionProfile(member, me),
        admin: isAdminClaims(claims, allAdminEmails()),
        prefs,
      },
      customToken,
    })
  } catch (err) {
    // 만료/폐기된 쿠키는 지워서 다음 요청부터 조용히 로그아웃 상태가 되게 한다
    res.setHeader('Set-Cookie', clearCookie())
    return json(res, 200, { user: null })
  }
}
