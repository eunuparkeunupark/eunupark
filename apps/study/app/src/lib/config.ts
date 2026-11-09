// Firebase web config is not secret. Fill via Vercel env vars (VITE_FIREBASE_*) or edit here.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
}

export const ALLOWED_EMAILS = (import.meta.env.VITE_ALLOWED_EMAILS ?? 'tcoaep@gmail.com')
  .split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)

export const FIREBASE_ENABLED = !!firebaseConfig.apiKey && !!firebaseConfig.projectId
