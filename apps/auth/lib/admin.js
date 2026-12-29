import { createHmac } from 'node:crypto'
import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { parseServiceAccount } from './serviceAccount.js'

export class ServerConfigError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

// FIREBASE_SERVICE_ACCOUNT: 서비스 계정 JSON 전체(또는 그것을 base64 로 인코딩한 값). Vercel 환경변수, 절대 커밋 금지.
function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new ServerConfigError('service_account_missing', 'FIREBASE_SERVICE_ACCOUNT is not set')
  const json = parseServiceAccount(raw)
  if (!json) {
    throw new ServerConfigError(
      'service_account_unparsable',
      `FIREBASE_SERVICE_ACCOUNT could not be read (length ${raw.length}, starts with "${raw.trim().slice(0, 1)}")`,
    )
  }
  if (!json.project_id || !json.client_email || !json.private_key) {
    throw new ServerConfigError('service_account_incomplete', 'service account JSON is missing project_id / client_email / private_key')
  }
  // 로그인 페이지가 쓰는 웹 설정과 같은 프로젝트의 키여야 ID 토큰을 검증할 수 있다
  try {
    const web = JSON.parse(process.env.FIREBASE_WEB_CONFIG ?? '')
    if (web.projectId && web.projectId !== json.project_id) {
      throw new ServerConfigError(
        'service_account_project_mismatch',
        `service account is for "${json.project_id}" but FIREBASE_WEB_CONFIG is for "${web.projectId}"`,
      )
    }
  } catch (e) {
    if (e instanceof ServerConfigError) throw e
  }
  return json
}

function adminApp() {
  return getApps()[0] ?? initializeApp({ credential: cert(loadServiceAccount()) })
}

export function adminAuth() {
  return getAuth(adminApp())
}

export function adminDb() {
  return getFirestore(adminApp())
}

/** 서버만 아는 값(32바이트): 서비스 계정 키에서 쓰임새(label)마다 따로 뽑는다. 환경변수를 더 만들지 않으려고. 키를 바꾸면 이 값도 바뀐다. */
export const serverSecret = (label) => createHmac('sha256', loadServiceAccount().private_key).update(label).digest()
