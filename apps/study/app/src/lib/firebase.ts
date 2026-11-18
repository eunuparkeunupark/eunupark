import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'
import { firebaseConfig } from './config'

let app: FirebaseApp | null = null
let db: Firestore | null = null

export function fb() {
  if (!app) {
    app = initializeApp(firebaseConfig)
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  }
  return { app: app!, db: db!, auth: getAuth(app!) }
}

export const login = () => signInWithPopup(fb().auth, new GoogleAuthProvider())
export const logout = () => signOut(fb().auth)
export const onUser = (cb: (u: User | null) => void) => onAuthStateChanged(fb().auth, cb)
