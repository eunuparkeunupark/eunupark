import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

// FIREBASE_SERVICE_ACCOUNT: 서비스 계정 JSON 전체를 base64 로 인코딩한 값 (Vercel 환경변수, 절대 커밋 금지)
function loadCredential() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set')
  const json = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
  return cert(JSON.parse(json))
}

export function adminAuth() {
  const app = getApps()[0] ?? initializeApp({ credential: loadCredential() })
  return getAuth(app)
}
