/**
 * SSO (auth.eunupark.com) 연동.
 * - 로그인 UI/세션은 인증 서버가 담당. 이 앱은 세션 쿠키를 확인해 Firebase 에 커스텀 토큰으로 로그인한다.
 * - 개발 서버와 *.eunupark.com 이 아닌 도메인에서는 쿠키가 공유되지 않으므로 SSO 를 끄고 기존 팝업 로그인을 쓴다.
 */

import { signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth'
import { auth } from '../lib/firebase'

// SSO 쿠키는 Domain=.eunupark.com 이라 *.eunupark.com 에서만 공유된다.
// 그 밖의 도메인(예: whyhot.net)에서는 SSO 를 켜면 로그인이 깨지므로 기존 Firebase 로그인을 쓴다.
const onSsoDomain = typeof location !== 'undefined' && /(^|\.)eunupark\.com$/i.test(location.hostname)
export const SSO_ENABLED = !import.meta.env.DEV && onSsoDomain
const AUTH_ORIGIN = import.meta.env.VITE_AUTH_ORIGIN || 'https://auth.eunupark.com'

let clientPromise = null
function client() {
  if (!clientPromise) {
    clientPromise = import(/* @vite-ignore */ `${AUTH_ORIGIN}/client.js`).catch((error) => {
      clientPromise = null // 다음에 다시 시도할 수 있게
      throw error
    })
  }
  return clientPromise
}

/**
 * 세션 쿠키를 확인해 Firebase 로그인 상태를 맞춘다.
 * @returns {Promise<object|null|undefined>} 로그인 프로필 / null=로그아웃 확정 / undefined=서버에 못 닿음(상태 유지)
 */
export async function syncSession() {
  let session
  try {
    const sso = await client()
    session = await sso.fetchSession(AUTH_ORIGIN)
  } catch {
    return undefined
  }
  if (session.error) return undefined

  if (!session.user) {
    if (auth?.currentUser) await firebaseSignOut(auth).catch(() => {})
    return null
  }
  if (!auth.currentUser || auth.currentUser.uid !== session.user.uid) {
    await signInWithCustomToken(auth, session.customToken)
  }
  return session.user
}

/** 인증 서버 로그인 페이지로 이동(돌아올 주소는 현재 페이지). 이동하므로 값은 돌려주지 않는다. */
export async function ssoSignIn() {
  const sso = await client()
  sso.goLogin(location.href, AUTH_ORIGIN)
  return null
}

export async function ssoSignOut() {
  const sso = await client()
  await sso.logout({ authOrigin: AUTH_ORIGIN }) // 쿠키 삭제 실패(네트워크)는 그대로 던져 UI 에 오류를 보인다
  await firebaseSignOut(auth)
}
