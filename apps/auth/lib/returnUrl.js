// return URL / Origin 검증 — *.eunupark.com 만 허용.
//
// 원칙: 문자열 검사가 아니라 URL 파서가 정규화한 hostname 으로만 판단한다.
// 토큰은 URL 에 절대 싣지 않는다(쿠키 방식). 그래서 이 검증이 뚫려도 피해는 단순 리다이렉트에 그친다.

export const ROOT_DOMAIN = 'eunupark.com'
export const DEFAULT_RETURN = `https://${ROOT_DOMAIN}/`

const MAX_LEN = 2048
// 정규화된 hostname: eunupark.com 또는 빈 라벨 없는 하위 도메인
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*eunupark\.com$/
// 공백·제어문자·백슬래시는 파서마다 해석이 달라 우회에 쓰인다 → 파싱 전에 거부
const BAD_CHARS_RE = /[\u0000- \u007f-\u009f\\]/

function normalizeHost(hostname) {
  return hostname.toLowerCase().replace(/\.$/, '')
}

// extraHosts: 환경변수 EXTRA_ALLOWED_DOMAINS 로 명시한 "정확히 그 호스트"만(와일드카드·하위 도메인 없음).
// 쿠키 SSO 대상이 아닌 외부 도메인(예: whyhot.net)이 코드 교환 방식으로만 연동할 때 쓴다.
function isAllowedHost(hostname, { allowLocalhost, extraHosts }) {
  const h = normalizeHost(hostname)
  if (HOST_RE.test(h)) return true
  if (extraHosts?.includes(h)) return true
  return Boolean(allowLocalhost) && (h === 'localhost' || h.endsWith('.localhost'))
}

/** 허용되는 절대 URL 이면 정규화된 문자열을, 아니면 null 을 돌려준다. */
export function parseReturnUrl(input, { allowLocalhost = false, extraHosts = [] } = {}) {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_LEN) return null
  if (BAD_CHARS_RE.test(input)) return null
  // `https:host` 처럼 // 없는 형태도 파서는 받아주지만, 입력 형태는 엄격히 제한한다
  if (!/^https?:\/\/[^/]/i.test(input)) return null

  let url
  try {
    url = new URL(input) // 상대 경로는 base 가 없어서 여기서 던진다 → 거부
  } catch {
    return null
  }

  const local = allowLocalhost && isLocal(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
  if (url.username || url.password) return null
  if (!local && url.port !== '') return null // https 기본 포트(443)는 파서가 ''로 만든다
  if (!isAllowedHost(url.hostname, { allowLocalhost, extraHosts })) return null

  return url.href
}

function isLocal(hostname) {
  const h = normalizeHost(hostname)
  return h === 'localhost' || h.endsWith('.localhost')
}

/** return URL 이 없거나 허용되지 않으면 기본 홈으로. */
export function safeReturnUrl(input, opts) {
  return parseReturnUrl(input, opts) ?? DEFAULT_RETURN
}

/** Origin 헤더 검증(CORS 용). 경로·쿼리가 붙은 값은 Origin 이 아니므로 거부한다. */
export function isAllowedOrigin(origin, { allowLocalhost = false, extraHosts = [] } = {}) {
  if (typeof origin !== 'string') return false
  const parsed = parseReturnUrl(origin, { allowLocalhost, extraHosts })
  if (!parsed) return false
  return new URL(parsed).origin === origin
}
