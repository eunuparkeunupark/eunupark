import { useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { consumeGoogleRedirectResult, signInWithGoogle, signOutUser } from './auth'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const configured = isFirebaseConfigured()
  const [user, setUser] = useState(null)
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
      setUser(next)
      setLoading(false)
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [configured])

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
