/**
 * 트렌드 데이터 모듈
 *
 * 서버 `/api/trends`가 Google Trending Now(batchexecute)를 중계한 JSON을 받아
 * Google 기본 순서(relevance / active)로 TOP N을 선발한다.
 *
 * 각 트렌드 항목의 표준 shape:
 * { rank, keyword, traffic, trafficValue, newsContext, newsItems, relatedQueries, active, googleOrder }
 */

import { googleOrderOf, isSpamKeyword, normalizeKey } from './issueRank'

const TRENDS_API_PATH = '/api/trends'
const DEFAULT_GEO = 'KR'
const DEFAULT_HOURS = 24
export const DEFAULT_TREND_LIMIT = 10
/** @deprecated audience는 limit: 'all' + buildAudienceCandidatePool 사용 */
export const AUDIENCE_TREND_POOL_LIMIT = 30
export const AUDIENCE_RELATED_TRAFFIC_RATIO = 0.35

/**
 * 세그먼트 related 승격용 — 전체 TOP에는 쓰지 않는다.
 * (Google이 올린 키워드를 임의로 빼면 전체 목록이 어긋난다.)
 */
const STOPWORDS = new Set(
  [
    '대박',
    '헐',
    'ㅋㅋ',
    'ㅋㅋㅋ',
    'ㅎㅎ',
    'ㅗ',
    'ㄷㄷ',
    '와',
    '우와',
    '진짜',
    '레알',
    '개쩐다',
    '쩐다',
    '미쳤다',
    '오짐',
    '오졌다',
    '굿',
    '최고',
    '최악',
    'ㅠㅠ',
    'ㅜㅜ',
    'ㅇㅇ',
    'ㄴㄴ',
    '폐지',
    '개정',
    '발표',
    '확정',
    '논란',
    '의혹',
    '속보',
    '긴급',
    '시행',
    '철회',
    '도입',
    '금지',
    '허용',
    '인상',
    '인하',
    '증가',
    '감소',
    '시작',
    '종료',
    '연기',
    '취소',
    '변경',
    '확대',
    '축소',
    '조사',
    '수사',
    '판결',
    '선고',
    '가결',
    '부결',
    '통과',
    '반려',
    '승인',
    '거부',
    '합의',
    '결렬',
    '파기',
    '폐기',
    '중단',
    '재개',
    'lol',
    'lmao',
    'omg',
    'wow',
    'wtf',
    'bruh',
    'yay',
    'yeah',
    'nice',
    'cool',
    'amazing',
    'crazy',
    'fire',
    'lit',
    'sus',
    'cap',
    'based',
    'breaking',
    'update',
    'live',
  ].map((word) => word.toLowerCase()),
)

/** 세그먼트 related 승격용 품질 필터 */
function isLowQualityKeyword(keyword) {
  if (isSpamKeyword(keyword)) return true
  const normalized = String(keyword || '').trim()
  if (STOPWORDS.has(normalized.toLowerCase())) return true
  const bare = normalized
    .toLowerCase()
    .replace(/[\s!?.~·\-_/\\]+/g, '')
    .replace(/(됨|됐다|된다|한다|중|임|함|됨)$/g, '')
  if (bare && STOPWORDS.has(bare) && normalized.length <= 6) return true
  return false
}

function normalizeIncomingTrend(trend, index) {
  const relatedQueries = Array.isArray(trend?.relatedQueries)
    ? trend.relatedQueries.map((item) => String(item || '').trim()).filter(Boolean)
    : String(trend?.newsContext || '')
        .split(' / ')
        .map((item) => item.trim())
        .filter(Boolean)

  const googleOrder = googleOrderOf(trend, index)
  const startedAt = Number(trend?.startedAt)

  return {
    keyword: String(trend?.keyword || '').trim(),
    traffic: trend?.traffic || 'HOT',
    trafficValue: Number(trend?.trafficValue) || 0,
    increasePercentage: Number(trend?.increasePercentage) || 0,
    active: trend?.active !== false,
    startedAt: Number.isFinite(startedAt) && startedAt > 0 ? startedAt : null,
    newsContext: String(trend?.newsContext || '').trim(),
    newsItems: Array.isArray(trend?.newsItems) ? trend.newsItems : [],
    relatedQueries,
    googleOrder,
    rssOrder: googleOrder,
  }
}

function toPublicTrend(trend, index) {
  return {
    rank: index + 1,
    keyword: trend.keyword,
    traffic: trend.traffic,
    trafficValue: trend.trafficValue || 0,
    increasePercentage: trend.increasePercentage || 0,
    active: trend.active !== false,
    startedAt: trend.startedAt || null,
    newsContext: trend.newsContext,
    newsItems: trend.newsItems,
    relatedQueries: trend.relatedQueries || [],
    googleOrder: googleOrderOf(trend, index),
    rssOrder: googleOrderOf(trend, index),
    source: trend.source || 'trending',
    parentKeyword: trend.parentKeyword || null,
  }
}

/**
 * Google Trending Now 기본 뷰에 가깝게: active 우선 + Google 응답 순서 유지.
 * 트래픽/newsContext로 재정렬하지 않는다.
 */
export function takeTopTrendsByGoogleOrder(trends, limit = DEFAULT_TREND_LIMIT) {
  if (!Array.isArray(trends) || trends.length === 0) return []

  const resolvedLimit = Math.max(1, Number(limit) || DEFAULT_TREND_LIMIT)
  const hasActiveFlag = trends.some((trend) => typeof trend?.active === 'boolean')

  let pool = trends.filter((trend) => !isSpamKeyword(trend?.keyword))
  if (pool.length < 3) pool = [...trends]

  if (hasActiveFlag) {
    const activeOnly = pool.filter((trend) => trend.active !== false)
    if (activeOnly.length >= Math.min(3, resolvedLimit)) {
      pool = activeOnly
    }
  }

  return [...pool]
    .sort((a, b) => googleOrderOf(a) - googleOrderOf(b))
    .slice(0, resolvedLimit)
    .map((trend, index) => toPublicTrend(trend, index))
}

/**
 * limit === 'all' → Google 순서의 전체 풀 (세그먼트 후보용, spam만 제거)
 * 숫자 limit → Google 순서 TOP N
 */
function selectTopTrends(trends, limit = DEFAULT_TREND_LIMIT) {
  const takeAll = limit === 'all' || limit === 'ALL'

  if (takeAll) {
    let pool = trends.filter((trend) => !isSpamKeyword(trend.keyword))
    if (pool.length < 3) pool = [...trends]
    return [...pool]
      .sort((a, b) => googleOrderOf(a) - googleOrderOf(b))
      .map((trend, index) => toPublicTrend(trend, index))
  }

  return takeTopTrendsByGoogleOrder(trends, limit)
}

/**
 * 세그먼트 랭킹용 후보 풀: 급상승 keyword + relatedQueries 승격.
 */
export function buildAudienceCandidatePool(trends) {
  if (!Array.isArray(trends) || trends.length === 0) return []

  const byKey = new Map()

  const upsert = (entry) => {
    const key = normalizeKey(entry.keyword)
    if (!key || isLowQualityKeyword(entry.keyword)) return
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, entry)
      return
    }
    if (existing.source === 'trending' && entry.source !== 'trending') return
    if (entry.source === 'trending' && existing.source !== 'trending') {
      byKey.set(key, entry)
      return
    }
    if ((entry.trafficValue || 0) > (existing.trafficValue || 0)) {
      byKey.set(key, entry)
    }
  }

  for (const trend of trends) {
    const keyword = String(trend?.keyword || '').trim()
    if (!keyword) continue

    upsert({
      rank: trend.rank || 0,
      keyword,
      traffic: trend.traffic || 'HOT',
      trafficValue: Number(trend.trafficValue) || 0,
      increasePercentage: Number(trend.increasePercentage) || 0,
      active: trend.active !== false,
      newsContext: trend.newsContext || '',
      newsItems: Array.isArray(trend.newsItems) ? trend.newsItems : [],
      relatedQueries: Array.isArray(trend.relatedQueries) ? trend.relatedQueries : [],
      googleOrder: googleOrderOf(trend),
      rssOrder: googleOrderOf(trend),
      source: 'trending',
      parentKeyword: null,
    })

    const related = Array.isArray(trend.relatedQueries) ? trend.relatedQueries : []
    const parentTraffic = Number(trend.trafficValue) || 0
    for (const relatedKeyword of related) {
      const q = String(relatedKeyword || '').trim()
      if (!q) continue
      if (normalizeKey(q) === normalizeKey(keyword)) continue
      upsert({
        rank: 0,
        keyword: q,
        traffic: trend.traffic || 'HOT',
        trafficValue: Math.round(parentTraffic * AUDIENCE_RELATED_TRAFFIC_RATIO),
        increasePercentage: 0,
        active: true,
        newsContext: trend.newsContext || '',
        newsItems: [],
        relatedQueries: [],
        googleOrder: 9999,
        rssOrder: 9999,
        source: 'related',
        parentKeyword: keyword,
      })
    }
  }

  return [...byKey.values()]
    .sort((a, b) => {
      if (a.source !== b.source) return a.source === 'trending' ? -1 : 1
      return (b.trafficValue || 0) - (a.trafficValue || 0)
    })
    .map((trend, index) => ({ ...trend, rank: index + 1 }))
}

/**
 * 트래픽 상위 N개 (세그먼트 랭킹 실패 시 fallback 전용).
 * 전체 목록에는 사용하지 않는다.
 */
export function takeTopTrendsByTraffic(trends, limit = DEFAULT_TREND_LIMIT) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  const resolvedLimit = Math.max(1, Number(limit) || DEFAULT_TREND_LIMIT)
  return [...trends]
    .sort((a, b) => {
      const aTraffic = Number(a?.trafficValue) || 0
      const bTraffic = Number(b?.trafficValue) || 0
      if (bTraffic !== aTraffic) return bTraffic - aTraffic
      return googleOrderOf(a) - googleOrderOf(b)
    })
    .slice(0, resolvedLimit)
    .map((trend, index) => ({
      ...trend,
      rank: index + 1,
    }))
}

/**
 * Trending Now 목록을 가져온다.
 * `geo`: KR | US, `hours`: 24 | 168
 * `options.limit`: 선발 개수 (기본 10) 또는 'all' (세그먼트 후보용 전체 풀)
 * `options.curate`: true면 서버 이슈성 TOP도 함께 요청 → { trends, curated }
 */
export async function fetchTrends(geo = DEFAULT_GEO, hours = DEFAULT_HOURS, options = {}) {
  const resolvedGeo = geo || DEFAULT_GEO
  const resolvedHours = hours || DEFAULT_HOURS
  const limit = options?.limit ?? DEFAULT_TREND_LIMIT
  const curate = Boolean(options?.curate)
  const params = new URLSearchParams({
    geo: resolvedGeo,
    hours: String(resolvedHours),
  })
  if (curate) params.set('curate', '1')

  const response = await fetch(`${TRENDS_API_PATH}?${params.toString()}`)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(
      data?.error || `트렌드 데이터를 불러오지 못했습니다. (status: ${response.status})`,
    )
  }

  const rawTrends = Array.isArray(data?.trends) ? data.trends : []
  if (rawTrends.length === 0) {
    throw new Error('트렌드 데이터가 비어 있습니다.')
  }

  const trends = selectTopTrends(
    rawTrends.map((trend, index) => normalizeIncomingTrend(trend, index)),
    limit,
  )

  if (!curate) return trends

  const rawCurated = Array.isArray(data?.curated) ? data.curated : []
  const curated =
    rawCurated.length > 0
      ? rawCurated.map((trend, index) => ({
          ...normalizeIncomingTrend(trend, index),
          rank: index + 1,
          newsHit: trend?.newsHit,
          newsHeadline: trend?.newsHeadline || '',
          issueScore: trend?.issueScore,
          source: trend?.source || 'trending',
          parentKeyword: trend?.parentKeyword || null,
        }))
      : null

  return { trends, curated }
}
