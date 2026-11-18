// GET /api/config — 로그인 페이지가 쓰는 Firebase 웹 설정(공개 값). 저장소에 커밋하지 않으려고 환경변수로 둔다.
// FIREBASE_WEB_CONFIG: { apiKey, authDomain, projectId, appId, ... } JSON 문자열

import { json } from '../lib/http.js'

export default function handler(req, res) {
  try {
    const cfg = JSON.parse(process.env.FIREBASE_WEB_CONFIG ?? '')
    if (!cfg.apiKey || !cfg.projectId || !cfg.authDomain) throw new Error('incomplete')
    return json(res, 200, cfg)
  } catch {
    return json(res, 500, { error: 'firebase_not_configured' })
  }
}
