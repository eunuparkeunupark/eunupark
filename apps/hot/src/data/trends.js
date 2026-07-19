/**
 * 트렌드 데이터 모듈
 *
 * 서버 `/api/trends`가 Google Trending Now(batchexecute)를 중계한 JSON을 받아
 * 품질 필터 후 상위 N개를 선발한다.
 *
 * 각 트렌드 항목의 표준 shape:
 * { rank, keyword, traffic, trafficValue, newsContext, newsItems, relatedQueries }
 */

const TRENDS_API_PATH = '/api/trends'
const DEFAULT_GEO = 'KR'
const DEFAULT_HOURS = 24
export const DEFAULT_TREND_LIMIT = 10
/** @deprecated audience는 limit: 'all' + buildAudienceCandidatePool 사용 */
export const AUDIENCE_TREND_POOL_LIMIT = 30
export const AUDIENCE_RELATED_TRAFFIC_RATIO = 0.35

/**
 * 트렌드 목록에 쓰기 애매한 감탄어·일반어·단독 추상어.
 * 예: "폐지"처럼 무엇에 대한 건지 알 수 없는 키워드.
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
    // 단독이면 대상이 불명확한 추상·행정어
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

function isLowQualityKeyword(keyword) {
  const normalized = String(keyword || '').trim()
  if (!normalized) return true
  if (normalized.length <= 1) return true
  if (/^\d+$/.test(normalized)) return true
  if (STOPWORDS.has(normalized.toLowerCase())) return true
  if (/^[ㄱ-ㅎㅏ-ㅣㅋㅎㄷㅇㄴ]+$/i.test(normalized) && normalized.length <= 6) return true
  // 한글 2글자 이하 단독 추상어 (대상 없이 동사성 명사만)
  if (/^[가-힣]{1,2}$/.test(normalized) && STOPWORDS.has(normalized)) return true
  // "폐지됨", "개정안?" 처럼 추상어만 살짝 변형된 경우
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

  return {
    keyword: String(trend?.keyword || '').trim(),
    traffic: trend?.traffic || 'HOT',
    trafficValue: Number(trend?.trafficValue) || 0,
    newsContext: String(trend?.newsContext || '').trim(),
    newsItems: Array.isArray(trend?.newsItems) ? trend.newsItems : [],
    relatedQueries,
    rssOrder: Number.isFinite(trend?.rssOrder) ? trend.rssOrder : index,
  }
}

function sortTrendsByTraffic(trends) {
  return [...trends].sort((a, b) => {
    const aHasContext = a.newsContext || (a.newsItems && a.newsItems.length > 0) ? 1 : 0
    const bHasContext = b.newsContext || (b.newsItems && b.newsItems.length > 0) ? 1 : 0
    if (bHasContext !== aHasContext) return bHasContext - aHasContext
    if (b.trafficValue !== a.trafficValue) return b.trafficValue - a.trafficValue
    return a.rssOrder - b.rssOrder
  })
}

function toPublicTrend(trend, index) {
  return {
    rank: index + 1,
    keyword: trend.keyword,
    traffic: trend.traffic,
    trafficValue: trend.trafficValue || 0,
    newsContext: trend.newsContext,
    newsItems: trend.newsItems,
    relatedQueries: trend.relatedQueries || [],
    source: trend.source || 'trending',
    parentKeyword: trend.parentKeyword || null,
  }
}

/**
 * 품질 필터 + 트래픽 우선 정렬 후 상위 limit개를 선발한다.
 * limit === 'all' 이면 품질 필터만 적용하고 전부 반환한다.
 */
function selectTopTrends(trends, limit = DEFAULT_TREND_LIMIT) {
  const takeAll = limit === 'all' || limit === 'ALL'
  const filtered = trends.filter((trend) => !isLowQualityKeyword(trend.keyword))
  const pool = filtered.length >= 3 ? filtered : trends
  const sorted = sortTrendsByTraffic(pool)

  if (takeAll) {
    return sorted.map((trend, index) => toPublicTrend(trend, index))
  }

  const resolvedLimit = Math.max(1, Number(limit) || DEFAULT_TREND_LIMIT)
  const top = sorted.slice(0, resolvedLimit)

  // limit 미만일 때만 보충하되, 저품질 키워드는 다시 넣지 않는다
  if (top.length < resolvedLimit) {
    const used = new Set(top.map((trend) => trend.keyword))
    const byOrder = [...filtered].sort((a, b) => a.rssOrder - b.rssOrder)
    for (const trend of byOrder) {
      if (top.length >= resolvedLimit) break
      if (used.has(trend.keyword)) continue
      if (isLowQualityKeyword(trend.keyword)) continue
      top.push(trend)
      used.add(trend.keyword)
    }
  }

  return top.map((trend, index) => toPublicTrend(trend, index))
}

function normalizePoolKey(keyword) {
  return String(keyword || '')
    .toLowerCase()
    .replace(/\s+/g, '')
}

/**
 * 세그먼트 랭킹용 후보 풀: 급상승 keyword + relatedQueries 승격.
 */
export function buildAudienceCandidatePool(trends) {
  if (!Array.isArray(trends) || trends.length === 0) return []

  const byKey = new Map()

  const upsert = (entry) => {
    const key = normalizePoolKey(entry.keyword)
    if (!key || isLowQualityKeyword(entry.keyword)) return
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, entry)
      return
    }
    // primary(trending) 우선, 같으면 트래픽 큰 쪽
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
      newsContext: trend.newsContext || '',
      newsItems: Array.isArray(trend.newsItems) ? trend.newsItems : [],
      relatedQueries: Array.isArray(trend.relatedQueries) ? trend.relatedQueries : [],
      source: 'trending',
      parentKeyword: null,
    })

    const related = Array.isArray(trend.relatedQueries) ? trend.relatedQueries : []
    const parentTraffic = Number(trend.trafficValue) || 0
    for (const relatedKeyword of related) {
      const q = String(relatedKeyword || '').trim()
      if (!q) continue
      if (normalizePoolKey(q) === normalizePoolKey(keyword)) continue
      upsert({
        rank: 0,
        keyword: q,
        traffic: trend.traffic || 'HOT',
        trafficValue: Math.round(parentTraffic * AUDIENCE_RELATED_TRAFFIC_RATIO),
        newsContext: trend.newsContext || '',
        newsItems: [],
        relatedQueries: [],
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
 * 이미 선발된 풀에서 트래픽 상위 N개만 잘라 순위를 다시 매긴다.
 * (관심도 정렬 실패 시 fallback용)
 */
export function takeTopTrendsByTraffic(trends, limit = DEFAULT_TREND_LIMIT) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  const resolvedLimit = Math.max(1, Number(limit) || DEFAULT_TREND_LIMIT)
  return [...trends]
    .sort((a, b) => {
      const aTraffic = Number(a?.trafficValue) || 0
      const bTraffic = Number(b?.trafficValue) || 0
      if (bTraffic !== aTraffic) return bTraffic - aTraffic
      return (Number(a?.rank) || 0) - (Number(b?.rank) || 0)
    })
    .slice(0, resolvedLimit)
    .map((trend, index) => ({
      ...trend,
      rank: index + 1,
    }))
}

/**
 * Trending Now 목록을 가져온다.
 * `geo`: 국가 코드, `hours`: 24 | 48 | 168
 * `options.limit`: 선발 개수 (기본 10) 또는 'all' (품질 필터만, 세그먼트 후보용)
 */
export async function fetchTrends(geo = DEFAULT_GEO, hours = DEFAULT_HOURS, options = {}) {
  const resolvedGeo = geo || DEFAULT_GEO
  const resolvedHours = hours || DEFAULT_HOURS
  const limit = options?.limit ?? DEFAULT_TREND_LIMIT
  const url = `${TRENDS_API_PATH}?geo=${encodeURIComponent(resolvedGeo)}&hours=${encodeURIComponent(resolvedHours)}`

  const response = await fetch(url)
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

  const trends = rawTrends.map((trend, index) => normalizeIncomingTrend(trend, index))
  return selectTopTrends(trends, limit)
}
