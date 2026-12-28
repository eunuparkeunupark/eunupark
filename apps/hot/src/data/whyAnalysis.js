/**
 * 상세 페이지 "왜 핫한지" 분석 — 서버 공유 캐시를 쓰는 /api/why 호출.
 * 뉴스 수집·영상 검색·AI 요약을 서버가 한 번에 처리하고 캐싱해서 반환한다.
 */

import { authHeader } from './authHeader.js'

const WHY_API_PATH = '/api/why'

export async function fetchWhyAnalysis(
  keyword,
  region = 'KR',
  locale = 'ko',
  relatedQueries = [],
) {
  const q = String(keyword || '').trim()
  if (!q) {
    throw new Error('keyword가 필요합니다.')
  }

  const params = new URLSearchParams({
    keyword: q,
    region: region || 'KR',
    locale: locale || 'ko',
  })
  if (Array.isArray(relatedQueries) && relatedQueries.length > 0) {
    params.set('related', relatedQueries.slice(0, 6).join('|'))
  }

  const response = await fetch(`${WHY_API_PATH}?${params.toString()}`, { headers: await authHeader() })
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || `AI 분석을 불러오지 못했습니다. (status: ${response.status})`)
  }

  return data
}
