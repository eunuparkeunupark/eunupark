// 각 서비스(*.eunupark.com)가 불러다 쓰는 SSO 클라이언트. 의존성 없음.
//
//   import { fetchSession, goLogin, logout } from 'https://auth.eunupark.com/client.js'
//   import { signInWithCustomToken } from 'firebase/auth'
//
//   const s = await fetchSession()
//   if (s.user) await signInWithCustomToken(auth, s.customToken)  // Firestore 규칙의 request.auth.uid 유지
//   else goLogin()                                                // 로그인 후 현재 페이지로 복귀

export const AUTH_ORIGIN = 'https://auth.eunupark.com'

/**
 * @returns {Promise<{user: null | {uid:string,email:string|null,name:string|null,picture:string|null}, customToken?: string, error?: true}>}
 *   error:true 는 "서버에 못 닿음/서버 오류"다. 로그아웃(user:null)과 구분해서, 이때는 기존 로그인 상태를 건드리지 말 것.
 */
export async function fetchSession(authOrigin = AUTH_ORIGIN) {
  try {
    const res = await fetch(`${authOrigin}/api/session`, { credentials: 'include' })
    if (!res.ok) return { user: null, error: true }
    return await res.json()
  } catch {
    return { user: null, error: true }
  }
}

export function loginUrl(returnTo = location.href, authOrigin = AUTH_ORIGIN) {
  return `${authOrigin}/login?return=${encodeURIComponent(returnTo)}`
}

/** 로그인 페이지로 이동. 복귀 URL 은 서버가 *.eunupark.com 만 허용한다. */
export function goLogin(returnTo = location.href, authOrigin = AUTH_ORIGIN) {
  location.assign(loginUrl(returnTo, authOrigin))
}

/** 쿠키 삭제. everywhere=true 면 모든 기기의 세션을 끊는다. */
export async function logout({ everywhere = false, authOrigin = AUTH_ORIGIN } = {}) {
  await fetch(`${authOrigin}/api/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ everywhere }),
  })
}
