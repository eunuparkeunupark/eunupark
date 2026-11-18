/**
 * SSO (auth.eunupark.com) 연동. 호스트에 따라 방식이 다르다.
 *  - cookie  : *.eunupark.com. 세션 쿠키를 확인해 커스텀 토큰으로 로그인.
 *  - handoff : 그 밖의 도메인. 로그인 버튼 → 인증 서버 → #sso_code 로 돌아와 코드를 토큰으로 교환.
 *              VITE_SSO_HANDOFF=1 일 때만 켠다(인증 서버 EXTRA_ALLOWED_DOMAINS 에 도메인 등록 필요).
 *  - off     : 개발 서버 등. 기존 Google 팝업 로그인.
 */
import { signInWithCustomToken, signOut as firebaseSignOut, type Auth } from 'firebase/auth'

export interface SsoProfile { uid: string; email: string | null; name: string | null; picture: string | null }

const AUTH_ORIGIN: string = import.meta.env.VITE_AUTH_ORIGIN || 'https://auth.eunupark.com'
const HOST = typeof location !== 'undefined' ? location.hostname : ''

export type SsoMode = 'cookie' | 'handoff' | 'off'
export const SSO_MODE: SsoMode = import.meta.env.DEV
  ? 'off'
  : /(^|\.)eunupark\.com$/i.test(HOST)
    ? 'cookie'
    : import.meta.env.VITE_SSO_HANDOFF === '1'
      ? 'handoff'
      : 'off'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let clientPromise: Promise<any> | null = null
function client() {
  if (!clientPromise) {
    clientPromise = import(/* @vite-ignore */ `${AUTH_ORIGIN}/client.js`).catch((e) => { clientPromise = null; throw e })
  }
  return clientPromise
}

// 마지막으로 확인한 프로필(이메일 등)을 기억한다. 커스텀 토큰 사용자는 User 객체에 이메일이 없어서,
// 인증 서버에 못 닿을 때(handoff 는 항상)도 이메일 기반 접근 제한을 판단할 수 있어야 한다.
const PROFILE_KEY = 'wae_sso_profile'
const loadProfile = (): SsoProfile | null => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null') } catch { return null } }
const saveProfile = (p: SsoProfile) => { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)) } catch { /* noop */ } }
const clearProfile = () => { try { localStorage.removeItem(PROFILE_KEY) } catch { /* noop */ } }

async function syncCookie(auth: Auth): Promise<SsoProfile | null | undefined> {
  await auth.authStateReady() // 저장된 로그인 복원이 끝난 뒤에 비교한다
  let session
  try { session = await (await client()).fetchSession(AUTH_ORIGIN) } catch { session = { user: null, error: true } }
  if (session.error) {
    // 서버 장애는 로그아웃이 아니다. 저장된 로그인을 유지하고, 마지막으로 확인한 프로필(이메일 등)을 쓴다.
    const stored = loadProfile()
    return stored && auth.currentUser && stored.uid === auth.currentUser.uid ? stored : undefined
  }
  if (!session.user) {
    clearProfile()
    if (auth.currentUser) await firebaseSignOut(auth).catch(() => {})
    return null
  }
  if (!auth.currentUser || auth.currentUser.uid !== session.user.uid) await signInWithCustomToken(auth, session.customToken)
  saveProfile(session.user)
  return session.user
}

async function syncHandoff(auth: Auth): Promise<SsoProfile | null | undefined> {
  await auth.authStateReady()
  const sso = await client()
  const code: string | null = sso.takeCodeFromHash()
  if (code) {
    const { customToken, user } = await sso.exchangeCode(code, AUTH_ORIGIN)
    await signInWithCustomToken(auth, customToken)
    saveProfile(user)
    return user
  }
  const stored = loadProfile()
  return stored && auth.currentUser && stored.uid === auth.currentUser.uid ? stored : undefined
}

/** @returns 프로필 / null=로그아웃 확정 / undefined=알 수 없음(상태 유지) */
export const syncSession = (auth: Auth) => (SSO_MODE === 'handoff' ? syncHandoff(auth) : syncCookie(auth))

/** 인증 서버로 이동(돌아올 주소는 현재 페이지). */
export async function ssoSignIn() {
  const sso = await client()
  if (SSO_MODE === 'handoff') location.assign(sso.authorizeUrl(location.href.split('#')[0], AUTH_ORIGIN))
  else sso.goLogin(location.href, AUTH_ORIGIN)
}

export async function ssoSignOut(auth: Auth) {
  if (SSO_MODE === 'handoff') { clearProfile(); await firebaseSignOut(auth); return }
  await (await client()).logout({ authOrigin: AUTH_ORIGIN })
  await firebaseSignOut(auth)
}
