/**
 * 트렌드 데이터 모듈
 *
 * 서버 `/api/trends`가 Google Trending Now(batchexecute)를 중계한 JSON을 받아
 * 품질 필터 후 상위 10개를 선발한다.
 *
 * 각 트렌드 항목의 표준 shape: { rank, keyword, traffic, newsContext, newsItems }
 */

const TRENDS_API_PATH = '/api/trends'
const DEFAULT_GEO = 'KR'
const DEFAULT_HOURS = 24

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

/**
 * 품질 필터 + 트래픽 우선 정렬 후 상위 10개를 선발한다.
 */
function selectTopTrends(trends) {
  const filtered = trends.filter((trend) => !isLowQualityKeyword(trend.keyword))
  const pool = filtered.length >= 3 ? filtered : trends

  const sorted = [...pool].sort((a, b) => {
    const aHasContext = a.newsContext || a.newsItems.length > 0 ? 1 : 0
    const bHasContext = b.newsContext || b.newsItems.length > 0 ? 1 : 0
    if (bHasContext !== aHasContext) return bHasContext - aHasContext
    if (b.trafficValue !== a.trafficValue) return b.trafficValue - a.trafficValue
    return a.rssOrder - b.rssOrder
  })

  const top = sorted.slice(0, 10)

  // 10개 미만일 때만 보충하되, 저품질 키워드는 다시 넣지 않는다
  if (top.length < 10) {
    const used = new Set(top.map((trend) => trend.keyword))
    const byOrder = [...filtered].sort((a, b) => a.rssOrder - b.rssOrder)
    for (const trend of byOrder) {
      if (top.length >= 10) break
      if (used.has(trend.keyword)) continue
      if (isLowQualityKeyword(trend.keyword)) continue
      top.push(trend)
      used.add(trend.keyword)
    }
  }

  return top.map((trend, index) => ({
    rank: index + 1,
    keyword: trend.keyword,
    traffic: trend.traffic,
    newsContext: trend.newsContext,
    newsItems: trend.newsItems,
    relatedQueries: trend.relatedQueries || [],
  }))
}

/**
 * Trending Now 상위 10개를 가져온다.
 * `geo`: 국가 코드, `hours`: 24 | 48 | 168
 */
export async function fetchTrends(geo = DEFAULT_GEO, hours = DEFAULT_HOURS) {
  const resolvedGeo = geo || DEFAULT_GEO
  const resolvedHours = hours || DEFAULT_HOURS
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
  return selectTopTrends(trends)
}
