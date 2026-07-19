/**
 * 세그먼트 실검에서 항상 제외할 언론사·금융 미디어 브랜드.
 * (이슈 키워드가 아니라 매체명 자체를 밴한다)
 */

const NEWS_OUTLET_NAMES = [
  '머니투데이',
  '한국경제',
  '매일경제',
  '조선일보',
  '중앙일보',
  '동아일보',
  '한겨레',
  '경향신문',
  '연합뉴스',
  '뉴시스',
  '이데일리',
  '아시아경제',
  '헤럴드경제',
  '파이낸셜뉴스',
  '서울경제',
  '서울신문',
  '국민일보',
  '세계일보',
  '문화일보',
  '전자신문',
  '디지털타임스',
  '비즈워치',
  '뉴스1',
  '노컷뉴스',
  '오마이뉴스',
  '미디어오늘',
  'JTBC',
  'YTN',
  'SBS',
  'KBS',
  'MBC',
  'TV조선',
  '채널A',
  'MBN',
  '연합뉴스TV',
  'Bloomberg',
  'Reuters',
  'CNBC',
  'WSJ',
  'Financial Times',
  'Forbes',
  'Yahoo Finance',
  'Investing.com',
  '마켓워치',
  '인베스팅',
]

function normalizeKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
}

const OUTLET_KEYS = NEWS_OUTLET_NAMES.map(normalizeKey).filter(Boolean)

// 4자 이하 매체명(SBS, KBS, MBC, YTN, MBN 등)은 다른 키워드에 우연히
// 포함될 위험이 있으므로 완전 일치일 때만 밴한다.
const SHORT_OUTLET_MAX_LENGTH = 4

/**
 * 키워드가 언론사·금융 미디어 브랜드명인지 여부.
 * - 5자 이상 매체명: 완전 일치 또는 부분 포함("머니투데이 속보" 등) 모두 밴.
 * - 4자 이하 매체명(약칭): 완전 일치일 때만 밴 (오탐 방지).
 */
export function isBannedNewsOutlet(keyword) {
  const key = normalizeKey(keyword)
  if (!key) return false
  return OUTLET_KEYS.some((outlet) => {
    if (!outlet) return false
    if (key === outlet) return true
    if (outlet.length <= SHORT_OUTLET_MAX_LENGTH) return false
    // "머니투데이 속보"처럼 매체명이 키워드에 들어있는 경우만
    return key.includes(outlet)
  })
}

export { NEWS_OUTLET_NAMES }
