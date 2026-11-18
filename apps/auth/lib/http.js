import { isAllowedOrigin } from './returnUrl.js'
import { COOKIE_NAME, settings } from './config.js'

export function noStore(res) {
  res.setHeader('Cache-Control', 'no-store')
}

export function json(res, status, body) {
  noStore(res)
  res.status(status).json(body)
}

/**
 * credentials 를 허용하는 CORS. Origin 이 *.eunupark.com 일 때만 그 origin 을 그대로 돌려준다.
 * 허용되지 않은 Origin 이면 CORS 헤더를 붙이지 않아 브라우저가 응답을 읽지 못한다.
 * @returns {boolean} true 면 Origin 이 허용됨(또는 same-origin 요청이라 Origin 없음)
 */
export function applyCors(req, res, methods, { includeExtra = false, credentials = true } = {}) {
  const { allowLocalhost, extraHosts } = settings()
  const origin = req.headers.origin
  res.setHeader('Vary', 'Origin')
  if (!origin) return true
  if (!isAllowedOrigin(origin, { allowLocalhost, extraHosts: includeExtra ? extraHosts : [] })) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  if (credentials) res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Methods', `${methods}, OPTIONS`)
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Max-Age', '600')
  return true
}

export function readCookie(req, name = COOKIE_NAME) {
  const header = req.headers.cookie
  if (!header) return null
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i === -1) continue
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return null
}

export function sessionCookie(value, maxAgeSec) {
  const { cookieDomain } = settings()
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
  ]
  if (cookieDomain) attrs.push(`Domain=${cookieDomain}`)
  return attrs.join('; ')
}

export const clearCookie = () => sessionCookie('', 0)
