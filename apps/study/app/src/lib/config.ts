// Firebase web config is not secret. Fill via Vercel env vars (VITE_FIREBASE_*) or edit here.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'AIzaSyDlECSJ6u30K1LgvaavB1i7CiIEdtr6n6A',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'whystudy.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'whystudy',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? 'whystudy.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '791311210812',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '1:791311210812:web:de63b6c0c3f56a7ca66639',
}

export const ALLOWED_EMAILS = (import.meta.env.VITE_ALLOWED_EMAILS ?? 'tcoaep@gmail.com')
  .split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)

export const FIREBASE_ENABLED = !!firebaseConfig.apiKey && !!firebaseConfig.projectId
