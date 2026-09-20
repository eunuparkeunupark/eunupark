/**
 * 이슈성 점수: Google 급상승 풀에서 “사람들이 실제로 이야기할 만한” 키워드를 고른다.
 * (클라이언트 fallback + 서버 큐레이션 공통 로직)
 */

export const RESULT_LIMIT = 10
export const NEWS_VALIDATE_CANDIDATES = 30

const GENERIC_KR = new Set(
  [
    '남편',
    '아내',
    '감자',
    '고구마',
    '날씨',
    '음식',
    '밥',
    '물',
    '집',
    '차',
    '돈',
    '사람',
    '남자',
    '여자',
    '아이',
    '엄마',
    '아빠',
    '친구',
    '사랑',
    '행복',
    '고민',
    '생각',
    '오늘',
    '내일',
    '어제',
    '주말',
    '평일',
    '아침',
    '점심',
    '저녁',
    '커피',
    '치킨',
    '피자',
    '라면',
    '과일',
    '채소',
    '고기',
    '빵',
    '우유',
    '계란',
    '김치',
    '학교',
    '회사',
    '병원',
    '약국',
    '시장',
    '가게',
    '쇼핑',
    '여행',
    '휴가',
    '운동',
    '다이어트',
    '건강',
    '미용',
    '패션',
    '옷',
    '신발',
    '가방',
    '폰',
    '컴퓨터',
    '게임',
    '영화',
    '드라마',
    '음악',
    '책',
    '뉴스',
    '날',
    '해',
    '달',
    '별',
    '강',
    '산',
    '바다',
    '하늘',
    '비',
    '눈',
    '바람',
    '추위',
    '더위',
    '봄',
    '여름',
    '가을',
    '겨울',
    '시간',
    '분',
    '초',
    '가격',
    '할인',
    '세일',
    '배송',
    '택배',
    '주문',
    '예약',
    '문의',
    '후기',
    '리뷰',
  ].map((w) => w.toLowerCase()),
)

const GENERIC_US = new Set(
  [
    'husband',
    'wife',
    'potato',
    'potatoes',
    'weather',
    'food',
    'water',
    'house',
    'car',
    'money',
    'people',
    'man',
    'woman',
    'boy',
    'girl',
    'mom',
    'dad',
    'friend',
    'love',
    'happy',
    'today',
    'tomorrow',
    'yesterday',
    'weekend',
    'morning',
    'lunch',
    'dinner',
    'coffee',
    'chicken',
    'pizza',
    'fruit',
    'meat',
    'bread',
    'milk',
    'egg',
    'school',
    'work',
    'hospital',
    'store',
    'shopping',
    'travel',
    'vacation',
    'exercise',
    'health',
    'fashion',
    'clothes',
    'shoes',
    'phone',
    'computer',
    'game',
    'movie',
    'music',
    'book',
    'news',
    'rain',
    'snow',
    'summer',
    'winter',
    'spring',
    'fall',
    'time',
    'price',
    'sale',
    'shipping',
    'order',
    'review',
  ].map((w) => w.toLowerCase()),
)

export function normalizeKey(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, '')
    .replace(/[·・‧\-_./\\'"’‘“”()[\]{}]/g, '')
}

function relatedList(trend) {
  if (Array.isArray(trend?.relatedQueries) && trend.relatedQueries.length > 0) {
    return trend.relatedQueries.map((q) => String(q || '').trim()).filter(Boolean)
  }
  return String(trend?.newsContext || '')
    .split(' / ')
    .map((q) => q.trim())
    .filter(Boolean)
}

export function isSpamKeyword(keyword) {
  const normalized = String(keyword || '').trim()
  if (!normalized) return true
  if (normalized.length <= 1) return true
  if (/^\d+$/.test(normalized)) return true
  if (/^[ㄱ-ㅎㅏ-ㅣㅋㅎㄷㅇㄴ]+$/i.test(normalized) && normalized.length <= 6) return true
  return false
}

function isInGenericList(keyword, geo = 'KR') {
  const key = normalizeKey(keyword)
  if (!key) return false
  if (geo === 'US') return GENERIC_US.has(key)
  return GENERIC_KR.has(key) || GENERIC_US.has(key)
}

function isShortGenericShape(keyword) {
  const k = String(keyword || '').trim()
  if (!k) return true
  // 한글 1–2글자 단독 명사성
  if (/^[가-힣]{1,2}$/.test(k)) return true
  // 영문 짧은 일반어
  if (/^[a-zA-Z]{1,5}$/.test(k)) return true
  return false
}

function distinctRelated(trend) {
  const keywordKey = normalizeKey(trend?.keyword)
  const related = relatedList(trend)
  return related.filter((q) => normalizeKey(q) !== keywordKey)
}

/**
 * 키워드 자체가 일상어 사전에 있거나 짧은 일반명사 형태인지.
 * (관련어 유무와 무관 — "축구"처럼 관련어가 달려 있어도 그 자체는 여전히 제네릭이다.)
 */
function looksGenericShape(keyword, geo = 'KR') {
  return isInGenericList(keyword, geo) || isShortGenericShape(keyword)
}

/**
 * 관련어가 없거나 자기 자신뿐인 짧은/일상 명사 스파이크.
 * "축구"처럼 흔한 상위어는 구체적인 관련어(선수·팀·경기명 등)가 최소 2개
 * 이상 있어야만 제네릭 취급을 면한다 — 관련어가 1개만 붙어 있다고
 * 무조건 봐주지 않는다.
 */
export function isGenericSpike(trend, geo = 'KR') {
  const keyword = String(trend?.keyword || '').trim()
  if (!keyword) return true
  if (!looksGenericShape(keyword, geo)) return false
  const distinct = distinctRelated(trend)
  // 관련어가 구체적이면(부모와 다른 키워드) 제네릭이라도 완화
  if (distinct.length >= 2) return false
  if (distinct.length === 1 && normalizeKey(distinct[0]).length >= 4) return false
  return true
}

function looksLikeSpecificIssue(keyword) {
  const k = String(keyword || '').trim()
  if (!k) return false
  if (/\s/.test(k)) return true
  if (/[가-힣]{3,}/.test(k) && !isInGenericList(k, 'KR')) return true
  if (/^[A-Z][a-z]+/.test(k)) return true
  if (k.length >= 4 && !isInGenericList(k, 'US')) return true
  return false
}

export function googleOrderOf(trend, fallback = 999) {
  if (Number.isFinite(trend?.googleOrder)) return trend.googleOrder
  if (Number.isFinite(trend?.rssOrder)) return trend.rssOrder
  return fallback
}

/**
 * 실제 스파이크 발생 시각(startedAt) 기반 신선도 가산점.
 * 같은 트래픽/증가율이라도 "방금 터진" 이슈가 "이미 다 식은" 스파이크보다
 * 지금 이야기할 만하다 — 시간을 완전히 무시하던 기존 점수식의 공백을 메운다.
 */
export function freshnessBonus(trend, now = Date.now()) {
  const startedAt = Number(trend?.startedAt)
  if (!Number.isFinite(startedAt) || startedAt <= 0) return 0

  const ageMinutes = (now - startedAt) / 60000
  if (!Number.isFinite(ageMinutes) || ageMinutes < 0) return 0

  let bonus = 0
  if (ageMinutes <= 60) bonus = 30
  else if (ageMinutes <= 180) bonus = 20
  else if (ageMinutes <= 360) bonus = 10
  else if (ageMinutes <= 720) bonus = 4

  // 이미 활성 상태가 끝난(더 이상 급상승 중이 아닌) 스파이크는 신선도를 깎는다.
  if (trend?.active === false) bonus -= 20

  return bonus
}

/**
 * 결정적 이슈 점수 (뉴스 검증 전).
 * 높을수록 “이야기할 만한” 급상승어.
 */
export function scoreIssueWorth(trend, geo = 'KR') {
  const keyword = String(trend?.keyword || '').trim()
  const traffic = Math.max(0, Number(trend?.trafficValue) || 0)
  const increase = Math.max(0, Number(trend?.increasePercentage) || 0)
  const distinct = distinctRelated(trend)
  const order = googleOrderOf(trend)

  let score = 0
  score += Math.log10(traffic + 10) * 18
  score += Math.min(40, increase / 40)
  score += Math.min(25, distinct.length * 8)
  if (looksLikeSpecificIssue(keyword)) score += 22
  if (keyword.length >= 3) score += Math.min(12, keyword.length)

  // Google relevance residual (낮을수록 가산)
  score += Math.max(0, 20 - Math.min(20, order / 5))

  score += freshnessBonus(trend)

  if (isGenericSpike(trend, geo)) score -= 55
  else if (isInGenericList(keyword, geo)) score -= 28

  if (trend?.newsHit === true) score += 45
  if (trend?.newsHit === false) score -= 35

  return score
}

/**
 * 제네릭 부모일 때 related 중 더 구체적인 표현으로 승격 후보를 만든다.
 * (Google relatedQueries에 있는 것만)
 */
export function maybePromoteSpecificRelated(trend, geo = 'KR') {
  // isGenericSpike가 아니라 "형태가 제네릭인가"로 판단한다 — 관련어가 붙어 있어
  // isGenericSpike가 완화되는 경우("축구" + 관련어 1개)에도, 더 구체적인 관련어가
  // 있다면 그쪽으로 승격을 시도해야 한다.
  if (!looksGenericShape(trend?.keyword, geo)) {
    return trend
  }
  const distinct = distinctRelated(trend)
  if (distinct.length === 0) return trend

  const best = [...distinct].sort((a, b) => {
    const aScore =
      (looksLikeSpecificIssue(a) ? 10 : 0) + a.length + (isInGenericList(a, geo) ? -20 : 0)
    const bScore =
      (looksLikeSpecificIssue(b) ? 10 : 0) + b.length + (isInGenericList(b, geo) ? -20 : 0)
    return bScore - aScore
  })[0]

  if (!best || isInGenericList(best, geo) || isShortGenericShape(best)) return trend
  if (normalizeKey(best) === normalizeKey(trend.keyword)) return trend

  return {
    ...trend,
    keyword: best,
    parentKeyword: trend.keyword,
    source: 'related-promote',
    newsContext: [trend.keyword, ...distinct.filter((q) => q !== best)].slice(0, 8).join(' / '),
    relatedQueries: [trend.keyword, ...distinct.filter((q) => q !== best)],
  }
}

function isNearDuplicateKeyword(a, b) {
  const na = normalizeKey(a)
  const nb = normalizeKey(b)
  if (!na || !nb) return false
  if (na === nb) return true
  // "삼성전자" / "삼성 전자", "배우하영" / "배우 하영" 같은 표기 차이만 잡는다.
  // 길이 차가 크면(예: "게임"이 "아시안게임 롤"/"아시안게임 야구"를 통째로 삼키는 것처럼)
  // 포함 관계여도 서로 다른 구체적 항목일 가능성이 높으므로 중복으로 보지 않는다.
  if (na.length >= 2 && nb.length >= 2 && (na.includes(nb) || nb.includes(na))) {
    const shorter = Math.min(na.length, nb.length)
    const longer = Math.max(na.length, nb.length)
    return shorter / longer >= 0.8
  }
  return false
}

function preferTrend(a, b) {
  const rankA = Number(a?.rank) || 999
  const rankB = Number(b?.rank) || 999
  if (rankA !== rankB) return rankA < rankB ? a : b
  const scoreA = Number(a?.issueScore) || 0
  const scoreB = Number(b?.issueScore) || 0
  if (scoreA !== scoreB) return scoreA > scoreB ? a : b
  const lenA = String(a?.keyword || '').length
  const lenB = String(b?.keyword || '').length
  return lenA >= lenB ? a : b
}

/**
 * 공백/NFC/구두점/부분포함까지 잡아 키워드 중복 제거 후 rank 재부여.
 * 같은 normalizeKey는 Map으로 1개만 유지.
 */
export function dedupeTrendList(trends, limit = RESULT_LIMIT) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  const resolvedLimit = Math.max(1, Number(limit) || RESULT_LIMIT)
  const ordered = [...trends].sort(
    (a, b) => (Number(a?.rank) || 999) - (Number(b?.rank) || 999),
  )

  const byExact = new Map()
  for (const trend of ordered) {
    const keyword = String(trend?.keyword || '').trim()
    const key = normalizeKey(keyword)
    if (!keyword || !key) continue
    const existing = byExact.get(key)
    byExact.set(key, existing ? preferTrend(existing, trend) : trend)
  }

  const unique = []
  for (const trend of byExact.values()) {
    const keyword = String(trend?.keyword || '').trim()
    const dupIndex = unique.findIndex((u) => isNearDuplicateKeyword(u.keyword, keyword))
    if (dupIndex >= 0) {
      unique[dupIndex] = preferTrend(unique[dupIndex], trend)
      continue
    }
    unique.push(trend)
  }

  return unique
    .sort((a, b) => (Number(a?.rank) || 999) - (Number(b?.rank) || 999))
    .slice(0, resolvedLimit)
    .map((trend, index) => ({
      ...trend,
      keyword: String(trend.keyword || '').normalize('NFC').trim(),
      rank: index + 1,
    }))
}

/**
 * 후보 풀: 아직 급상승 중(active)인 트렌드를 우선하되, 그것만으로 원하는 개수를
 * 못 채우면 이미 식은 스파이크로 보충한다.
 *
 * 예전엔 active가 3개 이상이기만 하면 거기서 끝내버려서, 새벽처럼 active가 6개뿐인
 * 시간대에는 멀쩡한 비활성 트렌드를 10개 넘게 남겨두고도 TOP 10이 6개로 잘렸다.
 * scoreIssueWorth의 freshnessBonus가 active=false를 이미 감점하므로, 풀을 넓혀도
 * 살아있는 트렌드가 위로 오는 순서는 그대로 유지된다.
 */
function buildCandidatePool(trends, minSize) {
  const nonSpam = trends.filter((t) => !isSpamKeyword(t?.keyword))
  const active = nonSpam.filter((t) => t?.active !== false)
  if (active.length >= minSize) return active

  const ended = nonSpam.filter((t) => t?.active === false)
  const pool = [...active, ...ended]
  return pool.length > 0 ? pool : [...trends]
}

/**
 * 뉴스 없이 결정적 이슈 순 TOP N (클라이언트 fallback).
 */
export function takeTopTrendsByIssueWorth(trends, limit = RESULT_LIMIT, geo = 'KR') {
  if (!Array.isArray(trends) || trends.length === 0) return []
  const resolvedLimit = Math.max(1, Number(limit) || RESULT_LIMIT)

  const pool = buildCandidatePool(trends, resolvedLimit)

  const promoted = pool.map((t) => maybePromoteSpecificRelated(t, geo))

  // dedupe by normalized keyword, keep higher score
  const byKey = new Map()
  for (const trend of promoted) {
    const key = normalizeKey(trend.keyword)
    if (!key) continue
    const scored = { ...trend, issueScore: scoreIssueWorth(trend, geo) }
    const existing = byKey.get(key)
    if (!existing || scored.issueScore > existing.issueScore) {
      byKey.set(key, scored)
    }
  }

  const ranked = [...byKey.values()].sort((a, b) => {
    if (b.issueScore !== a.issueScore) return b.issueScore - a.issueScore
    return googleOrderOf(a) - googleOrderOf(b)
  })
  return dedupeTrendList(ranked, resolvedLimit)
}

export function pickNewsValidateCandidates(trends, geo = 'KR', limit = NEWS_VALIDATE_CANDIDATES) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  const pool = buildCandidatePool(trends, limit)
  if (pool.length === 0) return []

  const promoted = pool.map((t) => maybePromoteSpecificRelated(t, geo))
  const byKey = new Map()
  for (const trend of promoted) {
    const key = normalizeKey(trend.keyword)
    if (!key) continue
    const scored = { ...trend, issueScore: scoreIssueWorth(trend, geo) }
    const existing = byKey.get(key)
    if (!existing || scored.issueScore > existing.issueScore) byKey.set(key, scored)
  }
  return [...byKey.values()]
    .sort((a, b) => b.issueScore - a.issueScore)
    .slice(0, limit)
}
