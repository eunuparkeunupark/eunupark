/**
 * 나이대·성별 세그먼트 전용 실검 랭킹.
 *
 * prior 필터로 강한 TOP 10이 나오면 OpenAI 없이 즉시 반환.
 * 애매할 때만 AI로 후보 풀에서 TOP 10을 조립한다 (미디어 fill 없음).
 */

import { getAgeBandByCode } from './ageBands.js'
import { getGenderByCode } from './genders.js'
import { chatCompletion } from './openaiClient.js'
import { isBannedNewsOutlet } from './audienceBanlist.js'

const OPENAI_MODEL = 'gpt-4o-mini'
const HARD_EXCLUDE_CAP = 25
const RESULT_LIMIT = 10
const MAX_LISTED_CANDIDATES = 40
const STRONG_FIT_MIN = 8
const HIGH_FIT_SCORE = 90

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
    '경매',
    '갭투자',
    '종부세',
    '양도세',
    '취득세',
    '보유세',
    '공시지가',
    // US
    'mortgage',
    'housing',
    'real estate',
    'home prices',
    'zillow',
    'apartment',
    'condo',
    'rent',
    'foreclosure',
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
    '개헌',
    '총선',
    '대선',
    '지방선거',
    '국힘',
    '민주당',
    // US
    'congress',
    'senate',
    'white house',
    'election',
    'democrat',
    'republican',
    'gop',
    'trump',
    'biden',
    'impeach',
    'governor',
    'legislation',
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
    '기준금리',
    '한국은행',
    '증권',
    '시총',
    '공매도',
    '상장',
    '배당',
    // US
    'stock',
    'stocks',
    'nasdaq',
    'dow jones',
    's&p',
    'interest rate',
    'federal reserve',
    'fed ',
    'inflation',
    'bitcoin',
    'crypto',
    'etf',
    'wall street',
    'treasury',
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
    '케이팝',
    'kpop',
    '팬미팅',
    '데뷔',
    '앨범',
    // US
    'netflix',
    'tiktok',
    'youtube',
    'celebrity',
    'trailer',
    'album',
    'concert',
    'oscar',
    'grammy',
    'reality show',
    'streaming',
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
    '네일',
    '스킨케어',
    '다이어트',
    '운동화',
    '명품',
    '핫딜',
    '공구',
    // US
    'recipe',
    'restaurant',
    'skincare',
    'makeup',
    'fashion',
    'beauty',
    'outfit',
    'sneaker',
    'diet',
    'coffee',
    'dessert',
  ],
  games: [
    '게임',
    '롤',
    '리그오브레전드',
    '배그',
    '발로란트',
    '스팀',
    '닌텐도',
    '플레이스테이션',
    '로블록스',
    '마인크래프트',
    '피파',
    '오버워치',
    // US
    'game',
    'gaming',
    'fortnite',
    'roblox',
    'minecraft',
    'playstation',
    'xbox',
    'nintendo',
    'steam',
    'valorant',
    'call of duty',
  ],
  schoolViral: [
    '학교',
    '수능',
    '내신',
    '급식',
    '동창',
    '고등학생',
    '중학생',
    '시험',
    '입시',
    '개학',
    '방학',
    '수행평가',
    // US
    'school',
    'high school',
    'college',
    'sat ',
    'prom',
    'graduation',
    'campus',
    'homework',
  ],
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
    '프로야구',
    '프리미어리그',
    // US
    'nfl',
    'nhl',
    'ncaa',
    'super bowl',
    'world series',
    'playoffs',
    'soccer',
    'football',
    'basketball',
    'baseball',
  ],
  incident: [
    '사망',
    '숨진',
    '숨졌다',
    '시신',
    '실종',
    '화재',
    '폭발',
    '붕괴',
    '참사',
    '살해',
    '살인',
    '체포',
    '구속',
    '기소',
    '징역',
    '실형',
    '강도',
    '성폭행',
    '폭행',
    '교통사고',
    '추락사',
    '침몰',
    '괴한',
    '흉기',
    '방화',
    '유괴',
    '납치',
    // US
    'dies',
    'dead',
    'killed',
    'shooting',
    'shot dead',
    'stabbing',
    'explosion',
    'wildfire',
    'earthquake',
    'flooding',
    'arrested',
    'murder',
    'homicide',
    'assault',
    'kidnapped',
    'missing person',
    'plane crash',
  ],
}

const PRIOR_CAPS = {
  teens: {
    realEstate: 20,
    politics: 25,
    macroFinance: 22,
    entertainment: 100,
    foodLifestyle: 100,
    games: 100,
    schoolViral: 100,
    sports: 85,
    general: 70,
  },
  '20s': {
    realEstate: 40,
    politics: 50,
    macroFinance: 45,
    entertainment: 100,
    foodLifestyle: 100,
    games: 100,
    schoolViral: 70,
    sports: 90,
    general: 80,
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

const YOUNG_PREFERRED = new Set(['entertainment', 'foodLifestyle', 'games', 'schoolViral'])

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
    'incident',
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

  if (gender === 'female') {
    if (category === 'macroFinance' || category === 'politics') {
      cap = Math.min(cap, ageBand === 'teens' || ageBand === '20s' ? 18 : 40)
    }
    if (category === 'realEstate' && (ageBand === 'teens' || ageBand === '20s')) {
      cap = Math.min(cap, 20)
    }
    if (category === 'sports' && (ageBand === 'teens' || ageBand === '20s')) {
      cap = Math.min(cap, 70)
    }
  }
  if (ageBand === 'teens' && (category === 'macroFinance' || category === 'politics')) {
    cap = Math.min(cap, 25)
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
    if (gender === 'female' && (category === 'macroFinance' || category === 'politics')) {
      if (ageBand === 'teens' || ageBand === '20s' || ageBand === 'ALL') return false
    }
    if (ageBand === 'teens' && category === 'realEstate') return false
    return true
  })
}

function preferenceScore(trend, ageBand, gender) {
  const category = detectCategory(trend)
  let score = getPriorCap(ageBand, category, gender)
  if (gender === 'female' && (category === 'foodLifestyle' || category === 'entertainment')) {
    score += 25
  }
  if (
    ageBand === 'teens' &&
    (category === 'entertainment' || category === 'games' || category === 'schoolViral')
  ) {
    score += 20
  }
  if (ageBand === '20s' && (category === 'foodLifestyle' || category === 'entertainment')) {
    score += 15
  }
  if (gender === 'male' && (category === 'sports' || category === 'games')) {
    score += 18
  }
  if (category === 'general') score -= 10
  score += Math.min(15, (Number(trend.trafficValue) || 0) / 80_000)
  return score
}

function sortByPreference(trends, ageBand, gender) {
  return [...trends].sort(
    (a, b) => preferenceScore(b, ageBand, gender) - preferenceScore(a, ageBand, gender),
  )
}

function toRankedTrend(trend, index, extras = {}) {
  return {
    ...trend,
    rank: index + 1,
    ...extras,
  }
}

function buildPriorRanking(eligible, ageBand, gender) {
  const sorted = sortByPreference(eligible, ageBand, gender)
  return sorted.slice(0, RESULT_LIMIT).map((trend, index) =>
    toRankedTrend(trend, index, {
      audienceReason: '세그먼트 prior',
      audienceCategory: detectCategory(trend),
      fromFill: false,
      priorOnly: true,
    }),
  )
}

/**
 * 젊은 세그먼트에서 선호 카테고리가 충분히 많으면 AI 생략.
 */
function canUsePriorOnly(eligible, ageBand, gender) {
  const young = ageBand === 'teens' || ageBand === '20s'
  if (!young && gender !== 'female') {
    // 중장년은 prior만으로도 OK if we have 10 eligible
    return eligible.length >= RESULT_LIMIT
  }

  const sorted = sortByPreference(eligible, ageBand, gender)
  const top = sorted.slice(0, RESULT_LIMIT)
  if (top.length < RESULT_LIMIT) return false

  const strongCount = top.filter((trend) => {
    const category = detectCategory(trend)
    const score = preferenceScore(trend, ageBand, gender)
    if (score >= HIGH_FIT_SCORE) return true
    if (young && YOUNG_PREFERRED.has(category)) return true
    if (gender === 'female' && (category === 'foodLifestyle' || category === 'entertainment')) {
      return true
    }
    return false
  }).length

  return strongCount >= STRONG_FIT_MIN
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

  // Fast path: priors already yield a strong top 10
  if (canUsePriorOnly(eligible, ageBand, gender)) {
    return buildPriorRanking(eligible, ageBand, gender)
  }

  const listedPool = sortByPreference(eligible, ageBand, gender).slice(0, MAX_LISTED_CANDIDATES)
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
    temperature: 0.25,
    messages: [
      {
        role: 'system',
        content: `너는 "${audience}" 전용 실시간 검색(실검) 큐레이터야.
전체 Google 급상승 순위를 재정렬하지 말고, 주어진 후보 목록에서 이 세그먼트만의 TOP 10을 **처음부터 새로** 고른다.

절대 규칙:
- 전체 트래픽 순서를 따르지 않는다.
- 언론사·방송사·금융미디어 브랜드명은 절대 넣지 않는다.
- 증권·거시지표·부동산 단지명만으로 된 키워드는 넣지 않는다.
- 여성: 먹거리·디저트·뷰티·패션·연예·라이프 바이럴 우선.
- 10대: 연예·게임·학교·SNS·밈 우선.
- 남성: 스포츠·게임·테크 우선 가능.
- ranking의 keyword는 후보 목록에 있는 것만. 최대 10개.
- 후보 밖 키워드를 새로 만들지 마라.

반드시 아래 JSON만 반환:
{
  "ranking": [{ "keyword": "후보키워드", "reason": "한 줄" }]
}`,
      },
      {
        role: 'user',
        content: `대상: ${audience}\n나이대: ${ageBand}\n성별: ${gender}\n지역: ${region === 'US' ? 'United States' : 'South Korea'} (KR/US only)\n후보 목록:\n${listed}`,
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

  const pushTrend = (trend, reason) => {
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
        fromFill: false,
      }),
    )
    return true
  }

  const ranking = Array.isArray(parsed.ranking) ? parsed.ranking : []
  for (const entry of ranking) {
    if (result.length >= RESULT_LIMIT) break
    const hit = matchTrendByKeyword(eligible, entry?.keyword)
    if (!hit) continue
    pushTrend(hit, entry?.reason)
  }

  // 부족분은 prior 점수로만 채움 (느린 뉴스 fill 없음)
  if (result.length < RESULT_LIMIT) {
    const leftovers = sortByPreference(eligible, ageBand, gender)
    for (const trend of leftovers) {
      if (result.length >= RESULT_LIMIT) break
      pushTrend(trend, '후보 풀 보충')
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
