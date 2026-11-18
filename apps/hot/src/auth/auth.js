/**
 * Firebase Auth 헬퍼 — Google 로그인 / 로그아웃.
 */

import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  getRedirectResult,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'

const provider = new GoogleAuthProvider()

/**
 * Google 팝업 로그인. 모바일 등에서 팝업이 막히면 redirect로 fallback.
 */
export async function signInWithGoogle() {
  if (!isFirebaseConfigured() || !auth) {
    throw new Error('Firebase가 설정되지 않았습니다. .env의 VITE_FIREBASE_* 를 확인하세요.')
  }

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
  await signOut(auth)
}

/** redirect 로그인 복귀 처리 (앱 마운트 시 1회) */
export async function consumeGoogleRedirectResult() {
  if (!isFirebaseConfigured() || !auth) return null
  try {
    return await getRedirectResult(auth)
  } catch {
    return null
  }
}
