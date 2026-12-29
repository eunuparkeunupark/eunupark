// 환경변수 → 설정. 시크릿은 코드에 두지 않는다(Vercel Environment Variables).

export const COOKIE_NAME = 'why_session'

// 세션 쿠키 수명. Firebase 상한이 14일이다. 쓰는 동안은 lib/renew.js 가 새 쿠키로 바꿔 준다.
const DAY = 24 * 60 * 60 * 1000
export const SESSION_MS = 14 * DAY

// ID 토큰으로 쿠키를 만들 때 요구하는 "방금 로그인" 기준
export const MAX_AUTH_AGE_SEC = 5 * 60

// 평범한 호스트 이름만 허용(경로/포트/와일드카드/공백 불가). 잘못된 항목은 조용히 버린다.
const PLAIN_HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/

export function parseExtraHosts(value) {
  return String(value ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/\.$/, ''))
    .filter((h) => PLAIN_HOST_RE.test(h) && h !== 'eunupark.com' && !h.endsWith('.eunupark.com'))
}

// 커스텀 토큰으로 로그인한 사용자는 request.auth.token.email 이 비어 있을 수 있다.
// 그래서 이메일 기반 규칙(예: whystudy 소유자 확인)을 위해 서버가 검증한 값을 별도 클레임으로 싣는다.
export function ssoClaims(email, verified) {
  return { sso_email: typeof email === 'string' ? email.toLowerCase() : '', sso_email_verified: verified === true }
}

// 코드 수명 / 길이
export const CODE_TTL_MS = 30 * 1000

export function settings(env = process.env) {
  return {
    // 쿠키 SSO 가 아닌 "코드 교환" 방식으로만 연동하는 외부 도메인(정확한 호스트). 기본값 없음.
    extraHosts: parseExtraHosts(env.EXTRA_ALLOWED_DOMAINS),
    // 쿠키 도메인. 운영: .eunupark.com. 로컬 개발: 비워 두면 host-only 쿠키.
    cookieDomain: env.COOKIE_DOMAIN ?? '.eunupark.com',
    // 로그인 페이지가 올라간 origin. sessionLogin 은 여기서 온 요청만 받는다.
    authOrigin: env.AUTH_ORIGIN ?? 'https://auth.eunupark.com',
    // 로컬 개발에서만 1 (프리뷰/운영에서는 설정하지 말 것)
    allowLocalhost: env.ALLOW_LOCALHOST === '1',
  }
}

// 관리자 화면(admin.eunupark.com)이 올라간 origin. 이 origin 에서만 관리자 API 응답을 읽을 수 있다.
export function adminOrigins(env = process.env) {
  const list = ['https://admin.eunupark.com']
  return env.ALLOW_LOCALHOST === '1' ? [...list, 'http://localhost:8080'] : list
}

// 메인(eunupark.com). 계정 삭제는 여기서만 받는다(다른 서브도메인의 스크립트가 부르지 못하게).
export function homeOrigins(env = process.env) {
  const list = ['https://eunupark.com', 'https://www.eunupark.com']
  return env.ALLOW_LOCALHOST === '1' ? [...list, 'http://localhost:8080'] : list
}
