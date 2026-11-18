// Firebase web config is not secret. 기본값은 통합 프로젝트(whyhot-60910, "Project Wae").
// 다른 프로젝트를 쓰려면 Vercel env(VITE_FIREBASE_*)로 덮어쓴다. 값에 점(•)이나 공백이 섞이지 않게 주의.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'whyhot-60910.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'whyhot-60910',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? 'whyhot-60910.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '53320917628',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '1:53320917628:web:db2d51dab574e2aae75ff9',
}

export const ALLOWED_EMAILS = (import.meta.env.VITE_ALLOWED_EMAILS ?? 'tcoaep@gmail.com')
  .split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)

export const FIREBASE_ENABLED = !!firebaseConfig.apiKey && !!firebaseConfig.projectId
