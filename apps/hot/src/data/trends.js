/**
 * 트렌드 데이터 모듈
 *
 * Google Trends 급상승 검색어 RSS 피드를 Vite 개발/프리뷰 서버 프록시
 * (`/api/trends`)를 통해 원본 XML 그대로 가져온 뒤, 브라우저의 DOMParser로
 * 직접 파싱한다.
 *
 * 품질 정제:
 * - 저품질/감탄어 스톱워드 제외
 * - 뉴스 근거(newsItems)가 있는 항목 우선
 * - approx_traffic 내림차순 정렬
 * - 최종 상위 10개 선발
 *
 * 각 트렌드 항목의 표준 shape: { rank, keyword, traffic, newsContext, newsItems }
 */

// Vite 개발 서버 프록시 경로. vite.config.js의 server.proxy와 짝을 이룬다.
const TRENDS_API_PATH = '/api/trends'

// 기본 지역: South Korea
const DEFAULT_GEO = 'KR'

const HT_NAMESPACE = 'https://trends.google.com/trending/rss'

/**
 * 트렌드 목록에 쓰기 애매한 감탄어·일반어.
 * 필요하면 이 목록만 확장하면 된다.
 */
const STOPWORDS = new Set(
  [
    // 한국어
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
    // 영어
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
  ].map((word) => word.toLowerCase()),
)

function getHtText(item, tagName) {
  const node = item.getElementsByTagNameNS(HT_NAMESPACE, tagName)[0]
  return node?.textContent?.trim() || ''
}

function getHtChildText(parent, tagName) {
  const node = parent.getElementsByTagNameNS(HT_NAMESPACE, tagName)[0]
  return node?.textContent?.trim() || ''
}

/**
 * "2,000+" / "500+" 같은 트래픽 문자열을 숫자로 변환한다.
 */
function parseTrafficValue(trafficText) {
  if (!trafficText || trafficText === 'HOT') return 0
  const digits = String(trafficText).replace(/[^\d]/g, '')
  return digits ? Number(digits) : 0
}

/**
 * <item> 노드에서 트래픽 수치를 추출한다. (예: "2,000+")
 */
function extractTraffic(item) {
  const traffic = getHtText(item, 'approx_traffic')
  return traffic || 'HOT'
}

/**
 * <item> 노드 안의 모든 <ht:news_item>을 구조화된 배열로 추출한다.
 */
function extractNewsItems(item) {
  const newsNodes = Array.from(item.getElementsByTagNameNS(HT_NAMESPACE, 'news_item'))

  return newsNodes
    .map((newsItem) => ({
      title: getHtChildText(newsItem, 'news_item_title'),
      url: getHtChildText(newsItem, 'news_item_url'),
      source: getHtChildText(newsItem, 'news_item_source'),
      picture: getHtChildText(newsItem, 'news_item_picture'),
    }))
    .filter((news) => news.title)
}

function extractNewsContext(newsItems) {
  return newsItems.map((news) => news.title).filter(Boolean).join(' / ')
}

/**
 * RSS <item> 노드 하나를 트렌드 표준 shape으로 변환한다.
 * `rssOrder`는 피드 원순서를 보존해 동점 정렬에 쓴다.
 */
function mapItemToTrend(item, rssOrder) {
  const titleNode = item.getElementsByTagName('title')[0]
  const newsItems = extractNewsItems(item)
  const traffic = extractTraffic(item)

  return {
    keyword: titleNode?.textContent?.trim() || `Trend ${rssOrder + 1}`,
    traffic,
    trafficValue: parseTrafficValue(traffic),
    newsContext: extractNewsContext(newsItems),
    newsItems,
    rssOrder,
  }
}

/**
 * 저품질 키워드인지 판별한다.
 */
function isLowQualityKeyword(keyword) {
  const normalized = String(keyword || '').trim()
  if (!normalized) return true
  if (normalized.length <= 1) return true
  if (/^\d+$/.test(normalized)) return true
  if (STOPWORDS.has(normalized.toLowerCase())) return true
  // 자음/모음만 반복되는 채팅체 (ㅋㅋㅋ, ㅎㅎㅎ 등)
  if (/^[ㄱ-ㅎㅏ-ㅣㅋㅎㄷㅇㄴ]+$/i.test(normalized) && normalized.length <= 6) return true
  return false
}

/**
 * 품질 필터 + 뉴스/트래픽 우선 정렬 후 상위 10개를 선발한다.
 */
function selectTopTrends(trends) {
  const filtered = trends.filter((trend) => !isLowQualityKeyword(trend.keyword))

  // 필터 후가 너무 적으면 원본에서 보충 (빈 화면 방지)
  const pool = filtered.length >= 3 ? filtered : trends

  const sorted = [...pool].sort((a, b) => {
    const aHasNews = a.newsItems.length > 0 ? 1 : 0
    const bHasNews = b.newsItems.length > 0 ? 1 : 0
    if (bHasNews !== aHasNews) return bHasNews - aHasNews
    if (b.trafficValue !== a.trafficValue) return b.trafficValue - a.trafficValue
    return a.rssOrder - b.rssOrder
  })

  const top = sorted.slice(0, 10)

  // 품질 필터로 10개 미만이 되면 RSS 원본 순서로 보충해 항상 가능한 한 10위를 채운다
  if (top.length < 10) {
    const used = new Set(top.map((trend) => trend.keyword))
    const byRssOrder = [...trends].sort((a, b) => a.rssOrder - b.rssOrder)
    for (const trend of byRssOrder) {
      if (top.length >= 10) break
      if (used.has(trend.keyword)) continue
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
  }))
}

/**
 * 실시간 트렌드 상위 10개를 가져온다.
 * Vite 프록시(`/api/trends`)를 통해 Google Trends RSS를 가져와 XML을 직접 파싱한다.
 * `geo`: 국가 코드(예: 'KR', 'US', 'JP'). 기본값은 KR.
 */
export async function fetchTrends(geo = DEFAULT_GEO) {
  const resolvedGeo = geo || DEFAULT_GEO
  const url = `${TRENDS_API_PATH}?geo=${encodeURIComponent(resolvedGeo)}`

  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`트렌드 데이터를 불러오지 못했습니다. (status: ${response.status})`)
  }

  const xmlText = await response.text()

  if (!xmlText.includes('<rss') && !xmlText.includes('<item')) {
    throw new Error('트렌드 데이터 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.')
  }

  const doc = new DOMParser().parseFromString(xmlText, 'text/xml')

  if (doc.querySelector('parsererror')) {
    throw new Error('트렌드 데이터(XML) 형식이 올바르지 않습니다.')
  }

  const items = Array.from(doc.getElementsByTagName('item'))

  if (items.length === 0) {
    throw new Error('트렌드 데이터가 비어 있습니다.')
  }

  const trends = items.map((item, index) => mapItemToTrend(item, index))
  return selectTopTrends(trends)
}
