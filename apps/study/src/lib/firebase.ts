import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'
import { firebaseConfig } from './config'
import { SSO_MODE, syncSession, ssoSignIn, ssoSignOut, type SsoProfile } from './sso'

let app: FirebaseApp | null = null
let db: Firestore | null = null

export function fb() {
  if (!app) {
    app = initializeApp(firebaseConfig)
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  }
  return { app: app!, db: db!, auth: getAuth(app!) }
}

export const login = async () => {
  if (SSO_MODE !== 'off') return ssoSignIn()
  return signInWithPopup(fb().auth, new GoogleAuthProvider())
}
export const logout = () => (SSO_MODE !== 'off' ? ssoSignOut(fb().auth) : signOut(fb().auth))

/**
 * 로그인 상태 구독. SSO 에서는 세션 확인이 끝난 뒤에야 첫 콜백을 보낸다(확인 전의 null 을 로그아웃으로 오해하지 않도록).
 * 커스텀 토큰 사용자는 User 에 이메일이 없으므로 세션 프로필(p)도 함께 넘긴다.
 */
export const onUser = (cb: (u: User | null, p: SsoProfile | null) => void) => {
  const { auth } = fb()
  let profile: SsoProfile | null = null
  let ready = SSO_MODE === 'off'
  const emit = () => {
    if (!ready) return
    const u = auth.currentUser
    cb(u, u && profile && profile.uid === u.uid ? profile : null)
  }
  const unsub = onAuthStateChanged(auth, emit)
  let stop = () => {}
  if (SSO_MODE !== 'off') {
    const sync = async () => {
      try {
        const r = await syncSession(auth)
        if (r !== undefined) profile = r
      } catch (e) {
        console.error('SSO sync failed:', e)
      }
      ready = true
      emit()
    }
    void sync()
    const onVisible = () => { if (!document.hidden) void sync() }
    document.addEventListener('visibilitychange', onVisible)
    stop = () => document.removeEventListener('visibilitychange', onVisible)
  }
  return () => { unsub(); stop() }
}
