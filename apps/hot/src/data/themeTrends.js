/**
 * 테마(장르)별 TOP 10 — 서버 /api/theme-trends가 메인과 같은 Google 검색 트렌드 풀을
 * 장르로 나눠 돌려준다(부족하면 같은 장르의 1주 트렌드로 보충).
 */

const THEME_TRENDS_API_PATH = '/api/theme-trends'

export async function fetchThemeTrends(theme, region = 'KR', hours = 24) {
  const params = new URLSearchParams({ geo: region, theme, hours: String(hours) })
  const response = await fetch(`${THEME_TRENDS_API_PATH}?${params.toString()}`)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || '테마 트렌드를 불러오지 못했습니다.')
  }

  return Array.isArray(data?.trends) ? data.trends : []
}
