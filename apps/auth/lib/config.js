// 환경변수 → 설정. 시크릿은 코드에 두지 않는다(Vercel Environment Variables).

export const COOKIE_NAME = 'why_session'

// 세션 쿠키 수명. Firebase 상한은 14일.
const DAY = 24 * 60 * 60 * 1000
export const SESSION_MS = 5 * DAY

// ID 토큰으로 쿠키를 만들 때 요구하는 "방금 로그인" 기준
export const MAX_AUTH_AGE_SEC = 5 * 60

export function settings(env = process.env) {
  return {
    // 쿠키 도메인. 운영: .eunupark.com. 로컬 개발: 비워 두면 host-only 쿠키.
    cookieDomain: env.COOKIE_DOMAIN ?? '.eunupark.com',
    // 로그인 페이지가 올라간 origin. sessionLogin 은 여기서 온 요청만 받는다.
    authOrigin: env.AUTH_ORIGIN ?? 'https://auth.eunupark.com',
    // 로컬 개발에서만 1 (프리뷰/운영에서는 설정하지 말 것)
    allowLocalhost: env.ALLOW_LOCALHOST === '1',
  }
}
