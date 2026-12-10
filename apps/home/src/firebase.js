import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// 통합 Firebase 프로젝트 whyhot-60910 ("Project Wae"). 웹 설정은 공개 값이다.
const firebaseConfig = {
  apiKey: 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0',
  authDomain: 'whyhot-60910.firebaseapp.com',
  projectId: 'whyhot-60910',
  storageBucket: 'whyhot-60910.firebasestorage.app',
  messagingSenderId: '53320917628',
  appId: '1:53320917628:web:db2d51dab574e2aae75ff9',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const db = getFirestore(app)
