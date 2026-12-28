// 작은 HTTP 도우미: JSON 응답, Firebase ID 토큰(Authorization: Bearer) 확인.
import { adminAuth, ServerConfigError } from './admin.js'

export function json(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

/** 로그인한 사람의 uid. 없거나 틀리면 null. */
export async function authUid(req) {
  const m = String(req.headers?.authorization || '').match(/^Bearer (.+)$/)
  if (!m) return null
  try {
    const t = await adminAuth().verifyIdToken(m[1])
    // 손님 토큰·정지된 계정(blocked 클레임)은 로그인으로 보지 않는다
    if (t.guest === true || Number(t.blocked) > Date.now()) return null
    return t.uid
  } catch (e) {
    if (e instanceof ServerConfigError) throw e
    return null
  }
}

export function readBody(req) {
  const b = req.body
  if (b && typeof b === 'object') return b
  if (typeof b === 'string') { try { return JSON.parse(b) } catch { return null } }
  return null
}

/** 공통 감싸기: 메서드 확인 → 로그인 확인 → fn(uid). 서버 설정 문제는 503 + code. */
export function endpoint(methods, fn) {
  return async (req, res) => {
    if (!methods.includes(req.method)) {
      res.setHeader('Allow', methods.join(', '))
      return json(res, 405, { error: 'method_not_allowed' })
    }
    try {
      const uid = await authUid(req)
      if (!uid) return json(res, 401, { error: 'unauthorized' })
      const out = await fn(uid, req)
      return json(res, out?.status || 200, out?.body ?? out)
    } catch (e) {
      if (e instanceof ServerConfigError) return json(res, 503, { error: 'server_config', code: e.code })
      console.error(e)
      return json(res, 500, { error: 'server_error' })
    }
  }
}
