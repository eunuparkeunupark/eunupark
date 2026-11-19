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

// ───────────── 외부 도메인(예: whyhot.net) 연동: 코드 교환 방식 ─────────────
// 쿠키를 공유할 수 없는 도메인은 이 함수들을 쓴다. (*.eunupark.com 은 위의 fetchSession 을 쓴다)
//
//   버튼 클릭:   location.assign(authorizeUrl())
//   페이지 로드: const code = takeCodeFromHash(); if (code) { const r = await exchangeCode(code); await signInWithCustomToken(auth, r.customToken) }

/**
 * 인증 서버로 보내는 주소. 이미 로그인돼 있으면 로그인 화면 없이 바로 돌아온다.
 * silent:true 면 세션이 없을 때도 로그인 화면을 띄우지 않고 #sso_none=1 로 돌아온다(페이지를 열 때의 자동 확인용).
 */
export function authorizeUrl(returnTo = location.href.split('#')[0], authOrigin = AUTH_ORIGIN, { silent = false } = {}) {
  return `${authOrigin}/api/authorize?return=${encodeURIComponent(returnTo)}${silent ? '&silent=1' : ''}`
}

/** 돌아온 URL 이 #sso_none=1 (세션 없음 확인 결과)이면 true 를 돌려주고 주소창에서 지운다. */
export function takeNoSessionFromHash() {
  if (!/(?:^#|&)sso_none=1(?:&|$)/.test(location.hash)) return false
  history.replaceState(null, '', location.pathname + location.search)
  return true
}

/** 돌아온 URL 의 #sso_code=… 를 읽고 주소창에서 지운다. 없으면 null. */
export function takeCodeFromHash() {
  const m = /(?:^#|&)sso_code=([A-Za-z0-9_-]+)/.exec(location.hash)
  if (!m) return null
  history.replaceState(null, '', location.pathname + location.search)
  return m[1]
}

/** 코드를 커스텀 토큰으로 교환(1회용). 실패하면 Error(code) 를 던진다. */
export async function exchangeCode(code, authOrigin = AUTH_ORIGIN) {
  const res = await fetch(`${authOrigin}/api/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || `http_${res.status}`), { code: data.error })
  return data // { customToken, user }
}
