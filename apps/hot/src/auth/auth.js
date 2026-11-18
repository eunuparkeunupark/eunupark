/**
 * 로그인 / 로그아웃.
 * 운영: SSO(auth.eunupark.com)로 위임. 개발 서버: 기존 Google 팝업 로그인.
 */

import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  getRedirectResult,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { SSO_ENABLED, ssoSignIn, ssoSignOut } from './sso'

const provider = new GoogleAuthProvider()

export async function signInWithGoogle() {
  if (!isFirebaseConfigured() || !auth) {
    throw new Error('Firebase가 설정되지 않았습니다. .env의 VITE_FIREBASE_* 를 확인하세요.')
  }
  if (SSO_ENABLED) return ssoSignIn()

  try {
    return await signInWithPopup(auth, provider)
  } catch (error) {
    // 팝업이 차단된 경우만 redirect로 fallback
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider)
      return null
    }
    throw error
  }
}

export async function signOutUser() {
  if (!isFirebaseConfigured() || !auth) return
  if (SSO_ENABLED) return ssoSignOut()
  await signOut(auth)
}

/** redirect 로그인 복귀 처리 (개발 서버 전용, 앱 마운트 시 1회) */
export async function consumeGoogleRedirectResult() {
  if (SSO_ENABLED || !isFirebaseConfigured() || !auth) return null
  try {
    return await getRedirectResult(auth)
  } catch {
    return null
  }
}
