/**
 * 테마(장르)별 TOP 10 — 서버 /api/theme-trends가 Google News를 직접 검색해
 * 조립하므로, 메인 실검 풀과 무관하게 항상 그 장르의 실제 기사로 채워진다.
 */

const THEME_TRENDS_API_PATH = '/api/theme-trends'

export async function fetchThemeTrends(theme, region = 'KR') {
  const params = new URLSearchParams({ geo: region, theme })
  const response = await fetch(`${THEME_TRENDS_API_PATH}?${params.toString()}`)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || '테마 트렌드를 불러오지 못했습니다.')
  }

  return Array.isArray(data?.trends) ? data.trends : []
}
