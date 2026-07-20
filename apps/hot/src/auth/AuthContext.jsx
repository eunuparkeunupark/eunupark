import { createContext, useContext, useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase'

const AuthContext = createContext(null)

const AUTH_ERROR_MESSAGES = {
  'auth/unauthorized-domain':
    '이 도메인은 Firebase에 등록되지 않았어요. Console에서 Authorized domains를 확인해주세요.',
  'auth/operation-not-allowed':
    'Google 로그인이 꺼져 있어요. Firebase Console에서 Google 로그인을 켜주세요.',
  'auth/popup-blocked': '팝업이 차단됐어요. 브라우저에서 팝업을 허용한 뒤 다시 시도해주세요.',
  'auth/cancelled-popup-request': '다른 로그인 창이 열려 있어요. 잠시 후 다시 시도해주세요.',
  'auth/network-request-failed': '네트워크 오류예요. 연결을 확인한 뒤 다시 시도해주세요.',
  'auth/too-many-requests': '요청이 너무 많아요. 잠시 후 다시 시도해주세요.',
  'auth/user-disabled': '이 계정은 비활성화되어 있어요.',
  'auth/internal-error': '일시적인 오류예요. 잠시 후 다시 시도해주세요.',
}

function mapAuthError(err, fallback) {
  if (err?.code === 'auth/popup-closed-by-user') return null
  return AUTH_ERROR_MESSAGES[err?.code] || err?.message || fallback
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(isFirebaseConfigured)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return undefined
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })

    return unsubscribe
  }, [])

  const signInWithGoogle = async () => {
    if (!auth) {
      setError('Firebase 설정이 없습니다. .env에 VITE_FIREBASE_* 값을 넣어주세요.')
      return
    }

    setError(null)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (err) {
      const message = mapAuthError(err, 'Google 로그인에 실패했어요.')
      if (message) setError(message)
    }
  }

  const signOut = async () => {
    if (!auth) return
    setError(null)
    try {
      await firebaseSignOut(auth)
    } catch (err) {
      const message = mapAuthError(err, '로그아웃에 실패했어요.')
      if (message) setError(message)
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        configured: isFirebaseConfigured,
        signInWithGoogle,
        signOut,
        clearError: () => setError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
