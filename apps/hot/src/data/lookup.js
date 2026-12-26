/**
 * 통합 검색 — 서버 /api/lookup 호출. 소개와(핫하면) 핫한 이유를 한 payload로 받는다(server/lookup.js 참고).
 */

import { authHeader } from './authHeader.js'

const LOOKUP_API_PATH = '/api/lookup'

export async function fetchLookup(query, region = 'KR', locale = 'ko') {
  const q = String(query || '').trim()
  if (!q) throw new Error('검색어가 필요합니다.')

  const params = new URLSearchParams({ q, region: region || 'KR', locale: locale || 'ko' })
  const response = await fetch(`${LOOKUP_API_PATH}?${params.toString()}`, { headers: await authHeader() })
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || `조회에 실패했습니다. (status: ${response.status})`)
  }
  return data
}
