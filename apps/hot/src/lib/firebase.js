/**
 * Firebase 앱 초기화 (Auth + Firestore).
 * 설정이 비어 있으면 configured=false 로 no-op (앱 크래시 방지).
 */

import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// 통합 Firebase 프로젝트 whyhot-60910 ("Project Wae")의 웹 설정(공개 값)이 기본값이다.
// VITE_FIREBASE_* 가 있으면 그 값을 쓴다(없어도 동작하므로 Vercel 에서 지워도 된다).
const env = import.meta.env
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'whyhot-60910.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'whyhot-60910',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'whyhot-60910.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '53320917628',
  appId: env.VITE_FIREBASE_APP_ID || '1:53320917628:web:db2d51dab574e2aae75ff9',
}

function hasRequiredConfig() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  )
}

export function isFirebaseConfigured() {
  return hasRequiredConfig()
}

let app = null
let auth = null
let db = null

if (hasRequiredConfig()) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)
  auth = getAuth(app)
  db = getFirestore(app)
}

export { app, auth, db }
