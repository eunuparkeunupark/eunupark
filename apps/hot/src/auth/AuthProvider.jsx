import { useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { consumeGoogleRedirectResult, signInWithGoogle, signOutUser } from './auth'
import { SSO_ENABLED, syncSession } from './sso'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const configured = isFirebaseConfigured()
  const [firebaseUser, setFirebaseUser] = useState(null)
  const [profile, setProfile] = useState(null) // SSO 세션의 프로필(커스텀 토큰 사용자는 displayName/email 이 비어 있다)
  const [loading, setLoading] = useState(configured)

  useEffect(() => {
    if (!configured || !auth) {
      setLoading(false)
      return undefined
    }

    let cancelled = false
    consumeGoogleRedirectResult()

    const unsubscribe = onAuthStateChanged(auth, (next) => {
      if (cancelled) return
      setFirebaseUser(next)
      // SSO 에서는 세션 확인이 끝나기 전의 null 을 "로그아웃"으로 오해하지 않도록 아래에서 loading 을 끈다
      if (!SSO_ENABLED) setLoading(false)
    })

    let onVisible = null
    if (SSO_ENABLED) {
      const sync = async () => {
        let result
        try {
          result = await syncSession()
        } catch (error) {
          console.error('SSO sync failed:', error?.code ?? error?.message)
          return
        }
        if (!cancelled && result !== undefined) setProfile(result)
      }
      sync().finally(() => {
        if (!cancelled) setLoading(false)
      })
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
  }, [configured])

  const user = useMemo(() => {
    if (!firebaseUser) return null
    const p = profile && profile.uid === firebaseUser.uid ? profile : null
    return {
      uid: firebaseUser.uid,
      displayName: firebaseUser.displayName ?? p?.name ?? null,
      email: firebaseUser.email ?? p?.email ?? null,
      photoURL: firebaseUser.photoURL ?? p?.picture ?? null,
    }
  }, [firebaseUser, profile])

  const value = useMemo(
    () => ({
      user,
      loading,
      configured,
      signIn: signInWithGoogle,
      signOut: signOutUser,
    }),
    [user, loading, configured],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
