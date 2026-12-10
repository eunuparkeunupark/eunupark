import { useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { auth, googleProvider } from '../firebase'
import { SSO_ENABLED, ssoSignIn, ssoSignOut, syncSession } from '../auth/sso'

// Tracks the current user (null when signed out) and exposes the sign-in/sign-out actions.
// On *.eunupark.com the login is delegated to the SSO server (auth.eunupark.com); elsewhere (dev) it uses the Google popup.
// With SSO, `user` is only published once the session check has finished, so downstream effects
// (cloud sync) see one stable user object instead of a null -> user -> user-with-profile sequence.
export function useAuthUser() {
  const [firebaseUser, setFirebaseUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [ready, setReady] = useState(!SSO_ENABLED)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, setFirebaseUser)

    let cancelled = false
    let onVisible = null
    if (SSO_ENABLED) {
      const sync = async () => {
        let result
        try {
          result = await syncSession()
        } catch (error) {
          console.error('SSO 세션 확인에 실패했습니다:', error)
        }
        if (cancelled) return
        if (result !== undefined) setProfile(result)
        setReady(true)
      }
      sync()
      // 다른 탭/서비스에서 로그인·로그아웃하고 돌아왔을 때 반영
      onVisible = () => {
        if (!document.hidden) sync()
      }
      document.addEventListener('visibilitychange', onVisible)
    }

    return () => {
      cancelled = true
      unsubscribe()
      if (onVisible) document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const uid = firebaseUser?.uid ?? null
  const user = useMemo(() => {
    if (!ready || !firebaseUser) return null
    const p = profile && profile.uid === firebaseUser.uid ? profile : null
    return {
      uid: firebaseUser.uid,
      displayName: firebaseUser.displayName ?? p?.name ?? null,
      email: firebaseUser.email ?? p?.email ?? null,
      photoURL: firebaseUser.photoURL ?? p?.picture ?? null,
    }
    // firebaseUser 객체 대신 uid 로 의존 — 같은 사용자에 대해 객체가 새로 만들어지지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, uid, profile])

  const login = async () => {
    try {
      if (SSO_ENABLED) await ssoSignIn()
      else await signInWithPopup(auth, googleProvider)
    } catch (error) {
      console.error('Google 로그인에 실패했습니다:', error)
    }
  }

  const logout = async () => {
    try {
      if (SSO_ENABLED) await ssoSignOut()
      else await signOut(auth)
    } catch (error) {
      console.error('로그아웃에 실패했습니다:', error)
    }
  }

  return { user, ready, login, logout }
}
