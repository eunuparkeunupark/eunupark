/**
 * SSO (auth.eunupark.com) 연동.
 *  - *.eunupark.com : 세션 쿠키를 확인해 Firebase 에 커스텀 토큰으로 로그인한다.
 *  - 그 밖의 호스트/개발 서버 : 기존 Google 팝업 로그인.
 */
import { signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth'
import { auth } from '../firebase'

const AUTH_ORIGIN = import.meta.env.VITE_AUTH_ORIGIN || 'https://auth.eunupark.com'
const onEunuparkDomain = typeof location !== 'undefined' && /(^|\.)eunupark\.com$/i.test(location.hostname)
export const SSO_ENABLED = !import.meta.env.DEV && onEunuparkDomain

let clientPromise = null
function client() {
  if (!clientPromise) {
    clientPromise = import(/* @vite-ignore */ `${AUTH_ORIGIN}/client.js`).catch((error) => {
      clientPromise = null
      throw error
    })
  }
  return clientPromise
}

// 마지막으로 확인한 프로필(이름/이메일). 커스텀 토큰 사용자는 User 에 이름이 없고, 인증 서버 장애 때도 이름을 보여주기 위해 기억한다.
const PROFILE_KEY = 'wae_sso_profile'
const loadProfile = () => {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
  } catch {
    return null
  }
}
const saveProfile = (p) => {
  try {
    if (p) localStorage.setItem(PROFILE_KEY, JSON.stringify(p))
    else localStorage.removeItem(PROFILE_KEY)
  } catch {
    /* noop */
  }
}

/**
 * Firebase 로그인 상태를 세션 쿠키에 맞춘다.
 * @returns {Promise<object|null|undefined>} 프로필 / null=로그아웃 확정 / undefined=알 수 없음(상태 유지)
 */
export async function syncSession() {
  await auth.authStateReady() // 저장된 로그인 복원이 끝난 뒤에 비교한다
  let session
  try {
    session = await (await client()).fetchSession(AUTH_ORIGIN)
  } catch {
    session = { user: null, error: true }
  }
  if (session.error) {
    // 서버 장애는 로그아웃이 아니다. 저장된 로그인을 유지하고 마지막으로 확인한 프로필을 쓴다.
    const stored = loadProfile()
    return stored && auth.currentUser && stored.uid === auth.currentUser.uid ? stored : undefined
  }
  if (!session.user) {
    saveProfile(null)
    if (auth.currentUser) await firebaseSignOut(auth).catch(() => {})
    return null
  }
  if (!auth.currentUser || auth.currentUser.uid !== session.user.uid) {
    await signInWithCustomToken(auth, session.customToken)
  }
  saveProfile(session.user)
  return session.user
}

export async function ssoSignIn() {
  const sso = await client()
  sso.goLogin(location.href, AUTH_ORIGIN) // 이동하므로 값은 돌려주지 않는다
}

export async function ssoSignOut() {
  const sso = await client()
  await sso.logout({ authOrigin: AUTH_ORIGIN })
  saveProfile(null)
  await firebaseSignOut(auth)
}
