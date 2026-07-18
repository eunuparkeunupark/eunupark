import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBkT4wbfGTBC13RlkGqO5G54hGvDHv6TLM',
  authDomain: 'pinit-12c93.firebaseapp.com',
  projectId: 'pinit-12c93',
  storageBucket: 'pinit-12c93.firebasestorage.app',
  messagingSenderId: '1073760864325',
  appId: '1:1073760864325:web:6a7f455519675a93f8bb2c',
  measurementId: 'G-ZVC77ZMBV8',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const db = getFirestore(app)
