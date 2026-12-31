// POST /api/sessionLogin  { idToken, returnUrl?, agree? }
// 로그인 페이지(auth origin)에서만 호출. Firebase ID 토큰 → 세션 쿠키(Domain=.eunupark.com).
// 약관·개인정보에 아직 동의하지 않았으면 409 { error:'consent_required', version } → 화면이 동의를 받아 agree=version 으로 다시 보낸다(lib/consent.js).
// 응답: { redirect, setup? }  (returnUrl 을 서버에서 검증한 결과; 허용되지 않으면 기본 홈). setup: true 면 화면이 프로필(아이디)을 먼저 받는다(lib/profile.js)

import { adminAuth, adminDb, ServerConfigError } from '../lib/admin.js'
import { MAX_AUTH_AGE_SEC, SESSION_MS, settings } from '../lib/config.js'
import { json, sessionCookie } from '../lib/http.js'
import { safeReturnUrl } from '../lib/returnUrl.js'
import { activeBlock, MEMBERS, recordLogin } from '../lib/members.js'
import { CONSENT_VERSION, needsConsent, saveConsent } from '../lib/consent.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return json(res, 405, { error: 'method_not_allowed' })
  }

  // CSRF: 같은 사이트의 다른 서브도메인에서도 쿠키가 붙으므로 Origin 을 auth origin 으로 못 박는다.
  const { authOrigin, allowLocalhost } = settings()
  const origin = req.headers.origin
  const originOk = origin === authOrigin || (allowLocalhost && /^http:\/\/localhost(:\d+)?$/.test(origin ?? ''))
  if (!originOk) return json(res, 403, { error: 'bad_origin' })

  const { idToken, returnUrl, agree } = req.body ?? {}
  if (typeof idToken !== 'string' || idToken.length < 20) return json(res, 400, { error: 'bad_request' })

  let auth
  try {
    auth = adminAuth()
  } catch (err) {
    // 서버 설정 문제(서비스 계정 등). 비밀 값은 로그에 남기지 않고 코드/사유만 남긴다.
    console.error('sessionLogin server config error:', err?.code ?? 'init_failed', '-', err?.message)
    return json(res, 500, { error: err instanceof ServerConfigError ? err.code : 'server_init_failed' })
  }

  try {
    const decoded = await auth.verifyIdToken(idToken, true)
    // 탈취된 오래된 토큰으로 세션을 만들지 못하게 "방금 로그인"만 허용
    if (Date.now() / 1000 - decoded.auth_time > MAX_AUTH_AGE_SEC) {
      return json(res, 401, { error: 'recent_login_required' })
    }
    // 정지·밴된 계정은 세션을 만들지 않고 사유를 돌려준다(로그인 화면에 보여 줌)
    // DB 를 못 읽으면(member = null) 로그인은 막지 않는다
    const member = await Promise.resolve().then(() => adminDb().collection(MEMBERS).doc(decoded.uid).get()).then((s) => (s.exists ? s.data() : {}), () => null)
    const block = activeBlock(member)
    if (block) return json(res, 403, { error: 'blocked', blocked: block })
    if (member && needsConsent(member, agree)) return json(res, 409, { error: 'consent_required', version: CONSENT_VERSION })
    if (member && member.consent?.v !== CONSENT_VERSION) await saveConsent(adminDb(), decoded.uid)
    const cookie = await auth.createSessionCookie(idToken, { expiresIn: SESSION_MS })
    // 가입자 목록 기록(wae_members). 실패해도 로그인은 계속한다.
    await Promise.resolve()
      .then(() => recordLogin(adminDb(), decoded, returnUrl))
      .catch((err) => console.error('recordLogin failed:', err?.code ?? err?.message))
    res.setHeader('Set-Cookie', sessionCookie(cookie, SESSION_MS / 1000))
    return json(res, 200, { redirect: safeReturnUrl(returnUrl, { allowLocalhost }), ...(member && !member.profile?.id && { setup: true }) })
  } catch (err) {
    console.error('sessionLogin failed:', err?.code ?? err?.message)
    return json(res, 401, { error: 'invalid_token' })
  }
}
