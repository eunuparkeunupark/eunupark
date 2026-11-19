/**
 * SSO (auth.eunupark.com) 연동. 호스트에 따라 방식이 다르다.
 *
 *  - cookie  : *.eunupark.com. 세션 쿠키(Domain=.eunupark.com)를 확인해 커스텀 토큰으로 로그인.
 *  - handoff : 그 밖의 도메인(예: whyhot.net). 쿠키를 공유할 수 없으므로, 로그인 버튼을 누르면 인증 서버로 갔다가
 *              한 번만 쓰는 코드(#sso_code)를 들고 돌아와 토큰으로 교환한다. VITE_SSO_HANDOFF=1 일 때만 켠다.
 *              추가로 "자동 확인": 처음 열 때(하루 1회) 인증 서버에 조용히 다녀와서(silent) 이미 로그인돼 있으면 버튼 없이 로그인한다.
 *              VITE_SSO_AUTO=0 으로 끌 수 있다. 이미 로그인한 사용자·크롤러는 건너뛰고, 직접 로그아웃하면 7일간 하지 않는다.
 *              (인증 서버의 EXTRA_ALLOWED_DOMAINS 에 이 도메인이 등록돼 있어야 한다.) 로그아웃은 이 도메인에서만 된다.
 *  - off     : 개발 서버 등. 기존 Firebase Google 팝업 로그인을 쓴다.
 */

import { signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth'
import { auth } from '../lib/firebase'

const AUTH_ORIGIN = import.meta.env.VITE_AUTH_ORIGIN || 'https://auth.eunupark.com'
const HOST = typeof location !== 'undefined' ? location.hostname : ''
const onEunuparkDomain = /(^|\.)eunupark\.com$/i.test(HOST)

export const SSO_MODE = import.meta.env.DEV
  ? 'off'
  : onEunuparkDomain
    ? 'cookie'
    : import.meta.env.VITE_SSO_HANDOFF === '1'
      ? 'handoff'
      : 'off'
export const SSO_ENABLED = SSO_MODE !== 'off'

// 자동 확인(handoff 전용)
const AUTO_CHECK = import.meta.env.VITE_SSO_AUTO !== '0'
const CHECK_KEY = 'wae_sso_check_until' // 이 시각 전에는 자동 확인을 하지 않는다
const DAY = 24 * 60 * 60 * 1000
const isCrawler = () => /bot|crawl|spider|slurp|lighthouse|pagespeed|facebookexternalhit|preview/i.test(navigator.userAgent || '')
const readUntil = () => {
  try {
    return Number(localStorage.getItem(CHECK_KEY) || 0)
  } catch {
    return Infinity // 저장소를 못 쓰면 무한 이동을 막기 위해 자동 확인을 하지 않는다
  }
}
const setUntil = (ms) => {
  try {
    localStorage.setItem(CHECK_KEY, String(Date.now() + ms))
  } catch {
    /* noop */
  }
}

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

// handoff 모드: 커스텀 토큰 사용자는 displayName/email 이 비어 있어, 교환 때 받은 프로필을 기억해 둔다.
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
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p))
  } catch {
    /* 저장 불가 환경이면 이름만 비어 보인다 */
  }
}
const clearProfile = () => {
  try {
    localStorage.removeItem(PROFILE_KEY)
  } catch {
    /* noop */
  }
}

async function syncCookie() {
  await auth?.authStateReady?.() // 저장된 로그인 상태 복원이 끝나기 전의 currentUser(null)로 판단하지 않는다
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

async function syncHandoff() {
  await auth?.authStateReady?.()
  const sso = await client()
  const code = sso.takeCodeFromHash() // 돌아온 직후라면 #sso_code=… 가 있다(주소창에서 바로 지워짐)
  if (code) {
    const { customToken, user } = await sso.exchangeCode(code, AUTH_ORIGIN)
    await signInWithCustomToken(auth, customToken)
    saveProfile(user)
    return user
  }
  const noSession = sso.takeNoSessionFromHash?.() === true // 자동 확인 결과 "세션 없음" — 그대로 진행

  // 자동 확인: 아직 로그인 안 했고, 오늘 확인한 적 없고, 크롤러가 아니면 인증 서버에 조용히 다녀온다
  if (!noSession && AUTO_CHECK && !auth?.currentUser && !isCrawler() && Date.now() > readUntil()) {
    setUntil(DAY) // 돌아오지 못하는 경우에도 하루 안에는 다시 이동하지 않는다(무한 이동 방지)
    location.replace(sso.authorizeUrl(location.href.split('#')[0], AUTH_ORIGIN, { silent: true }))
    return new Promise(() => {}) // 이동 중
  }

  // 이 도메인의 기존 로그인 상태를 그대로 둔다(다른 도메인의 로그아웃과는 연동되지 않는다)
  const stored = loadProfile()
  return stored && auth?.currentUser && stored.uid === auth.currentUser.uid ? stored : undefined
}

/**
 * Firebase 로그인 상태를 맞춘다.
 * @returns {Promise<object|null|undefined>} 프로필 / null=로그아웃 확정 / undefined=알 수 없음(상태 유지)
 */
export function syncSession() {
  return SSO_MODE === 'handoff' ? syncHandoff() : syncCookie()
}

/** 인증 서버로 이동(돌아올 주소는 현재 페이지). 이동하므로 값은 돌려주지 않는다. */
export async function ssoSignIn() {
  const sso = await client()
  if (SSO_MODE === 'handoff') location.assign(sso.authorizeUrl(location.href.split('#')[0], AUTH_ORIGIN))
  else sso.goLogin(location.href, AUTH_ORIGIN)
  return null
}

export async function ssoSignOut() {
  if (SSO_MODE === 'handoff') {
    clearProfile()
    setUntil(7 * DAY) // 직접 로그아웃했으면 7일간은 자동으로 다시 로그인하지 않는다
    await firebaseSignOut(auth)
    return
  }
  const sso = await client()
  await sso.logout({ authOrigin: AUTH_ORIGIN }) // 쿠키 삭제 실패(네트워크)는 그대로 던져 UI 에 오류를 보인다
  await firebaseSignOut(auth)
}
