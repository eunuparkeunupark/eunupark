// GET /api/config — 로그인 페이지가 쓰는 Firebase 웹 설정(공개 값). 저장소에 커밋하지 않으려고 환경변수로 둔다.
// FIREBASE_WEB_CONFIG: { apiKey, authDomain, projectId, appId, ... } JSON 문자열

import { applyCors, json } from '../lib/http.js'

export default function handler(req, res) {
  // *.eunupark.com 의 서비스들이 읽는다(공개 값). 허용 Origin 이 아니면 CORS 헤더가 붙지 않는다.
  applyCors(req, res, 'GET')
  if (req.method === 'OPTIONS') return res.status(204).end()
  try {
    const cfg = JSON.parse(process.env.FIREBASE_WEB_CONFIG ?? '')
    if (!cfg.apiKey || !cfg.projectId || !cfg.authDomain) throw new Error('incomplete')
    return json(res, 200, cfg)
  } catch {
    return json(res, 500, { error: 'firebase_not_configured' })
  }
}
