// 서버(api/·server/)가 src/data 일부를 같이 쓴다. Firebase 웹 SDK 가 서버로 딸려 가지 않게 부를 때만 불러온다.
/** AI API 에 보내는 로그인 토큰 헤더(server/guard.js 가 확인). 로그인 전이면 빈 객체 */
export async function authHeader() {
  try {
    const { auth } = await import('../lib/firebase')
    await auth?.authStateReady?.()
    const token = await auth?.currentUser?.getIdToken()
    return token ? { 'X-Id-Token': token } : {}
  } catch {
    return {}
  }
}
