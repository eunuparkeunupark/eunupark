// 세션 쿠키 갱신. Firebase 세션 쿠키는 길어야 14일이라, 쓰고 있는 사람은 하루에 한 번쯤 새 쿠키로 바꿔 준다(14일 동안 한 번도 안 열면 로그아웃).
// 쿠키를 만들려면 ID 토큰이 필요하다: 커스텀 토큰 → Identity Toolkit(REST) → ID 토큰 → 세션 쿠키. 모두 서버 안에서만 하고 토큰은 밖으로 내보내지 않는다.
// 이렇게 만든 토큰에는 이메일·이름이 빠질 수 있어 sso_* 클레임으로 같이 싣고, 읽을 때는 profileOf 를 쓴다.
import { SESSION_MS, ssoClaims } from './config.js'

const DAY_SEC = 24 * 60 * 60
export const RENEW_AFTER_SEC = DAY_SEC
// 처음 로그인한 지 1년이 지나면 더 늘리지 않는다(훔친 쿠키가 끝없이 살아 있지 않게)
export const MAX_SESSION_SEC = 365 * DAY_SEC

/** 세션 클레임에서 이메일·이름·사진. 갱신된 쿠키는 sso_* 에만 있을 수 있다. */
export function profileOf(claims) {
  const own = typeof claims?.email === 'string' && claims.email !== ''
  return {
    email: own ? claims.email : claims?.sso_email || null,
    email_verified: own ? claims.email_verified === true : claims?.sso_email_verified === true,
    name: claims?.name ?? claims?.sso_name ?? null,
    picture: claims?.picture ?? claims?.sso_picture ?? null,
  }
}

const signedInAt = (claims) => Number(claims.sso_at) || Number(claims.auth_time) || 0

export function shouldRenew(claims, now = Date.now()) {
  const sec = now / 1000
  return Number(claims?.iat) > 0 && sec - claims.iat > RENEW_AFTER_SEC && sec - signedInAt(claims) < MAX_SESSION_SEC
}

/** 새 세션 쿠키 값. 실패하면 null(지금 쿠키를 그대로 쓴다). */
export async function renewCookie(auth, claims, { env = process.env, fetchFn = fetch } = {}) {
  try {
    const { apiKey } = JSON.parse(env.FIREBASE_WEB_CONFIG ?? '')
    const p = profileOf(claims)
    const token = await auth.createCustomToken(claims.uid, {
      ...ssoClaims(p.email, p.email_verified),
      sso_at: signedInAt(claims),
      ...(p.name && { sso_name: String(p.name).slice(0, 100) }),
      ...(p.picture && String(p.picture).length < 400 && { sso_picture: p.picture }),
    })
    const r = await fetchFn(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      // 웹 API 키가 도메인으로 제한돼 있어도 되게
      headers: { 'Content-Type': 'application/json', Referer: `${env.AUTH_ORIGIN ?? 'https://auth.eunupark.com'}/` },
      body: JSON.stringify({ token, returnSecureToken: true }),
      signal: AbortSignal.timeout(5000),
    })
    const j = await r.json()
    if (!r.ok || !j.idToken) throw new Error(j?.error?.message || `http_${r.status}`)
    return await auth.createSessionCookie(j.idToken, { expiresIn: SESSION_MS })
  } catch (err) {
    console.error('session renew failed:', err?.code ?? err?.message)
    return null
  }
}
