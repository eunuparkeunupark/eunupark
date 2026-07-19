/**
 * 나이대·성별 세그먼트 전용 실검 랭킹.
 *
 * 전체 Trending Now를 재정렬하지 않고, 후보 풀에서 세그먼트 TOP 10을 새로 조립한다.
 * Google에 공식 인구통계 실검이 없으므로 AI 추정 + 하드 밴 + 뉴스 검증 fill.
 */

import { getAgeBandByCode } from './ageBands'
import { getGenderByCode } from './genders'
import { chatCompletion } from './openaiClient'
import { isBannedNewsOutlet } from './audienceBanlist'
import { fetchMediaMaterials } from './media'

const OPENAI_MODEL = 'gpt-4o-mini'
const HARD_EXCLUDE_CAP = 25
const RESULT_LIMIT = 10
const MAX_FILL_CANDIDATES = 8
const MAX_LISTED_CANDIDATES = 80

const CATEGORY_PATTERNS = {
  realEstate: [
    '아파트',
    '단지',
    '분양',
    '재건축',
    '재개발',
    '부동산',
    '전세',
    '월세',
    '매매',
    '시세',
    '집값',
    '청약',
    '오피스텔',
    '빌라',
    '주택',
    '토지',
    '공시가',
    '임대',
  ],
  politics: [
    '대통령',
    '국회',
    '의원',
    '선거',
    '정당',
    '청와대',
    '총리',
    '장관',
    '법안',
    '탄핵',
    '여야',
    '정부',
    '정책',
  ],
  macroFinance: [
    '금리',
    '환율',
    '코스피',
    '코스닥',
    '증시',
    '주식',
    '채권',
    '인플레이션',
    '물가',
    '유가',
    '비트코인',
    '가상화폐',
    '펀드',
    'gdp',
    '수출',
    '무역',
  ],
  entertainment: [
    '아이돌',
    '드라마',
    '예능',
    '뮤비',
    '컴백',
    '콘서트',
    '배우',
    '가수',
    '연예',
    '넷플릭스',
    '유튜브',
    '틱톡',
    '웹툰',
    '애니',
    '영화',
  ],
  foodLifestyle: [
    '쿠키',
    '디저트',
    '카페',
    '맛집',
    '레시피',
    '두쫀',
    '빵',
    '케이크',
    '뷰티',
    '화장품',
    '립스틱',
    '패션',
    '옷',
  ],
  games: ['게임', '롤', '리그오브레전드', '배그', '발로란트', '스팀', '닌텐도', '플레이스테이션'],
  schoolViral: ['학교', '수능', '내신', '급식', '동창', '고등학생', '중학생', '시험', '입시'],
  sports: [
    '야구',
    '축구',
    '농구',
    '올림픽',
    '월드컵',
    'mlb',
    'nba',
    'k리그',
    '손흥민',
    '김하성',
    '경기',
    '우승',
  ],
}

const PRIOR_CAPS = {
  teens: {
    realEstate: 25,
    politics: 30,
    macroFinance: 28,
    entertainment: 100,
    foodLifestyle: 100,
    games: 100,
    schoolViral: 100,
    sports: 85,
    general: 100,
  },
  '20s': {
    realEstate: 45,
    politics: 55,
    macroFinance: 50,
    entertainment: 100,
    foodLifestyle: 100,
    games: 100,
    schoolViral: 70,
    sports: 90,
    general: 100,
  },
  '30s': {
    realEstate: 95,
    politics: 90,
    macroFinance: 95,
    entertainment: 85,
    foodLifestyle: 90,
    games: 75,
    schoolViral: 55,
    sports: 90,
    general: 100,
  },
  '40s': {
    realEstate: 100,
    politics: 95,
    macroFinance: 100,
    entertainment: 75,
    foodLifestyle: 80,
    games: 60,
    schoolViral: 50,
    sports: 90,
    general: 100,
  },
  '50s': {
    realEstate: 100,
    politics: 100,
    macroFinance: 100,
    entertainment: 65,
    foodLifestyle: 75,
    games: 45,
    schoolViral: 40,
    sports: 85,
    general: 100,
  },
  ALL: {
    realEstate: 100,
    politics: 100,
    macroFinance: 100,
    entertainment: 100,
    foodLifestyle: 100,
    games: 100,
    schoolViral: 100,
    sports: 100,
    general: 100,
  },
}

function buildAudienceLabel(ageBand, gender) {
  const parts = []
  if (ageBand && ageBand !== 'ALL') {
    parts.push(getAgeBandByCode(ageBand).label)
  }
  if (gender && gender !== 'ALL') {
    parts.push(getGenderByCode(gender).label)
  }
  return parts.join(' ') || '전체'
}

function normalizeKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
}

function trendTextBlob(trend) {
  const related = Array.isArray(trend?.relatedQueries) ? trend.relatedQueries.join(' ') : ''
  const newsTitles = Array.isArray(trend?.newsItems)
    ? trend.newsItems.map((item) => item?.title || '').join(' ')
    : ''
  return [trend?.keyword, trend?.newsContext, related, newsTitles].filter(Boolean).join(' ')
}

export function detectCategory(trend) {
  const blob = trendTextBlob(trend)
  const keyword = String(trend?.keyword || '')

  if (isBannedNewsOutlet(keyword)) return 'newsOutlet'

  for (const token of CATEGORY_PATTERNS.realEstate) {
    if (keyword.includes(token)) return 'realEstate'
  }

  const order = [
    'realEstate',
    'politics',
    'macroFinance',
    'foodLifestyle',
    'entertainment',
    'games',
    'schoolViral',
    'sports',
  ]
  for (const category of order) {
    for (const token of CATEGORY_PATTERNS[category]) {
      if (blob.toLowerCase().includes(token.toLowerCase()) || blob.includes(token)) {
        return category
      }
    }
  }
  return 'general'
}

export function getPriorCap(ageBand, category, gender = 'ALL') {
  if (category === 'newsOutlet') return 0

  const caps = PRIOR_CAPS[ageBand] || PRIOR_CAPS.ALL
  let cap = caps[category] ?? caps.general ?? 100

  // 여성·젊은층: 금융/정치/부동산 더 엄격
  if (gender === 'female') {
    if (category === 'macroFinance' || category === 'politics') {
      cap = Math.min(cap, ageBand === 'teens' || ageBand === '20s' ? 20 : 45)
    }
    if (category === 'realEstate' && (ageBand === 'teens' || ageBand === '20s')) {
      cap = Math.min(cap, 25)
    }
  }
  if (ageBand === 'teens' && (category === 'macroFinance' || category === 'politics')) {
    cap = Math.min(cap, 30)
  }

  return cap
}

export function isHardExcludedForAudience(trend, ageBand, gender = 'ALL') {
  if (isBannedNewsOutlet(trend?.keyword)) return true
  const category = detectCategory(trend)
  const priorCap = getPriorCap(ageBand, category, gender)
  return priorCap <= HARD_EXCLUDE_CAP
}

function matchTrendByKeyword(trends, keyword) {
  const target = normalizeKey(keyword)
  if (!target) return null

  const exact = trends.find((trend) => normalizeKey(trend.keyword) === target)
  if (exact) return exact

  return (
    trends.find((trend) => {
      const key = normalizeKey(trend.keyword)
      if (!key) return false
      if (target.length >= 3 && key.includes(target)) return true
      if (key.length >= 3 && target.includes(key)) return true
      return false
    }) || null
  )
}

function filterEligibleCandidates(trends, ageBand, gender) {
  return trends.filter((trend) => {
    if (isBannedNewsOutlet(trend.keyword)) return false
    const category = detectCategory(trend)
    if (category === 'newsOutlet') return false
    const priorCap = getPriorCap(ageBand, category, gender)
    if (priorCap <= HARD_EXCLUDE_CAP) return false
    // 여성 필터: macroFinance/politics는 후보에서 선제 제외 (언론·증권 와이어 잔존 방지)
    if (gender === 'female' && (category === 'macroFinance' || category === 'politics')) {
      if (ageBand === 'teens' || ageBand === '20s' || ageBand === 'ALL') return false
    }
    return true
  })
}

function toRankedTrend(trend, index, extras = {}) {
  return {
    ...trend,
    rank: index + 1,
    ...extras,
  }
}

async function validateFillKeyword(keyword, region) {
  try {
    const media = await fetchMediaMaterials(keyword, region)
    return Array.isArray(media.news) && media.news.length > 0
  } catch {
    return false
  }
}

/**
 * 후보 풀에서 세그먼트 전용 TOP 10을 새로 조립한다.
 */
export async function rankTrendsByAudience(
  trends,
  { ageBand = 'ALL', gender = 'ALL', region = 'KR' } = {},
) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  if ((!ageBand || ageBand === 'ALL') && (!gender || gender === 'ALL')) {
    return trends.slice(0, RESULT_LIMIT).map((trend, index) => toRankedTrend(trend, index))
  }

  const audience = buildAudienceLabel(ageBand, gender)
  const eligible = filterEligibleCandidates(trends, ageBand, gender)
  if (eligible.length === 0) {
    throw new Error('세그먼트에 맞는 후보 키워드가 없습니다.')
  }

  const listedPool = eligible.slice(0, MAX_LISTED_CANDIDATES)
  const listed = listedPool
    .map((trend, index) => {
      const category = detectCategory(trend)
      const src = trend.source === 'related' ? 'related' : 'trending'
      return `[${index}] ${trend.keyword} | cat=${category} | src=${src}${
        trend.newsContext ? ` | ctx=${trend.newsContext.slice(0, 80)}` : ''
      }`
    })
    .join('\n')

  const data = await chatCompletion({
    model: OPENAI_MODEL,
    response_format: { type: 'json_object' },
    temperature: 0.35,
    messages: [
      {
        role: 'system',
        content: `너는 "${audience}" 전용 실시간 검색(실검) 큐레이터야.
전체 Google 급상승 순위를 재정렬하지 말고, 주어진 후보 목록에서 이 세그먼트만의 TOP 10 실검을 **처음부터 새로** 구성해.

절대 규칙:
- 전체 트래픽 순서를 따르지 않는다.
- 언론사·방송사·금융미디어 브랜드명(머니투데이, 한국경제, 연합뉴스, JTBC 등)은 절대 넣지 않는다.
- 증권·거시지표·부동산 단지명만으로 된 키워드는 넣지 않는다 (세그먼트가 중장년이어도 언론사 브랜드명은 제외. 이슈 키워드는 가능).
- 여성: 먹거리·디저트·뷰티·패션·연예·라이프 바이럴 우선 (예: 두쫀쿠류).
- 10대: 연예·게임·학교·SNS·밈 우선.
- 남성: 스포츠·게임·테크·자동차 등을 우선할 수 있다.
- ranking의 keyword는 **1차로 후보 목록에 있는 것만** 고른다. 최대 10개.
- 후보만으로 세그먼트 실검이 빈약하면 needsFill=true 와 fillCandidates(최대 ${MAX_FILL_CANDIDATES}개)에
  지금 한국에서 그 세그먼트가 검색할 법한 바이럴 키워드를 제안한다. (창작 금지, 실제 유행어만)

반드시 아래 JSON만 반환:
{
  "ranking": [{ "keyword": "후보키워드", "reason": "한 줄" }],
  "needsFill": false,
  "fillCandidates": [{ "keyword": "추가제안", "reason": "한 줄" }],
  "excludedExamples": ["머니투데이"]
}`,
      },
      {
        role: 'user',
        content: `대상: ${audience}\n나이대: ${ageBand}\n성별: ${gender}\n지역: ${region}\n후보 목록:\n${listed}`,
      },
    ],
  })

  const content = data?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('세그먼트 랭킹 응답이 비어 있습니다.')
  }

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('세그먼트 랭킹 응답을 JSON으로 해석하지 못했습니다.')
  }

  const result = []
  const used = new Set()

  const pushTrend = (trend, reason, fromFill = false) => {
    if (!trend?.keyword) return false
    if (isBannedNewsOutlet(trend.keyword)) return false
    if (isHardExcludedForAudience(trend, ageBand, gender)) return false
    const key = normalizeKey(trend.keyword)
    if (!key || used.has(key)) return false
    used.add(key)
    result.push(
      toRankedTrend(trend, result.length, {
        audienceReason: reason || '',
        audienceCategory: detectCategory(trend),
        fromFill: Boolean(fromFill),
      }),
    )
    return true
  }

  const ranking = Array.isArray(parsed.ranking) ? parsed.ranking : []
  for (const entry of ranking) {
    if (result.length >= RESULT_LIMIT) break
    const hit = matchTrendByKeyword(eligible, entry?.keyword)
    if (!hit) continue
    pushTrend(hit, entry?.reason, false)
  }

  // fill: 뉴스 검증 통과한 AI 추가 후보만 합류
  const needsFill = Boolean(parsed.needsFill) || result.length < RESULT_LIMIT
  const fillCandidates = Array.isArray(parsed.fillCandidates)
    ? parsed.fillCandidates.slice(0, MAX_FILL_CANDIDATES)
    : []

  if (needsFill && fillCandidates.length > 0 && result.length < RESULT_LIMIT) {
    const checks = await Promise.all(
      fillCandidates.map(async (entry) => {
        const keyword = String(entry?.keyword || '').trim()
        if (!keyword) return null
        if (isBannedNewsOutlet(keyword)) return null
        if (used.has(normalizeKey(keyword))) return null
        // 이미 후보에 있으면 뉴스로 재검증할 필요 없이 후보에서 사용
        const inPool = matchTrendByKeyword(eligible, keyword)
        if (inPool) {
          return { keyword, reason: entry?.reason, trend: inPool, validated: true, fromFill: false }
        }
        const ok = await validateFillKeyword(keyword, region)
        if (!ok) return null
        if (isHardExcludedForAudience({ keyword }, ageBand, gender)) return null
        return {
          keyword,
          reason: entry?.reason,
          trend: {
            keyword,
            traffic: 'HOT',
            trafficValue: 0,
            newsContext: entry?.reason || '',
            newsItems: [],
            relatedQueries: [],
            source: 'fill',
            parentKeyword: null,
          },
          validated: true,
          fromFill: true,
        }
      }),
    )

    for (const item of checks) {
      if (result.length >= RESULT_LIMIT) break
      if (!item?.validated || !item.trend) continue
      pushTrend(item.trend, item.reason, item.fromFill)
    }
  }

  // 그래도 부족하면 후보 풀에서 세그먼트 적합 순으로 채움 (밴·캡 통과분만)
  if (result.length < RESULT_LIMIT) {
    const preference = (trend) => {
      const category = detectCategory(trend)
      let score = getPriorCap(ageBand, category, gender)
      if (gender === 'female' && (category === 'foodLifestyle' || category === 'entertainment')) {
        score += 20
      }
      if (ageBand === 'teens' && (category === 'entertainment' || category === 'games' || category === 'schoolViral')) {
        score += 15
      }
      if (gender === 'male' && (category === 'sports' || category === 'games')) {
        score += 15
      }
      score += Math.min(20, (Number(trend.trafficValue) || 0) / 50_000)
      return score
    }

    const leftovers = [...eligible].sort((a, b) => preference(b) - preference(a))
    for (const trend of leftovers) {
      if (result.length >= RESULT_LIMIT) break
      pushTrend(trend, '후보 풀 보충', false)
    }
  }

  if (result.length === 0) {
    throw new Error('세그먼트 랭킹을 구성하지 못했습니다.')
  }

  return result.slice(0, RESULT_LIMIT).map((trend, index) => ({
    ...trend,
    rank: index + 1,
  }))
}

/** @deprecated rankTrendsByAudience 사용 권장 */
export async function rankTrendsByAge(trends, ageBand) {
  return rankTrendsByAudience(trends, { ageBand, gender: 'ALL' })
}
