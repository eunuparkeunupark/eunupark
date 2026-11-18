/**
 * 지역(Region) 선택 옵션 — KR / US만 지원 (정확도·속도 집중).
 * `code`는 Google Trends의 국가 코드(geo)와 매칭된다.
 */
export const REGIONS = [
  { code: 'KR', label: 'South Korea', flag: '🇰🇷' },
  { code: 'US', label: 'United States', flag: '🇺🇸' },
]

export const ALLOWED_REGION_CODES = new Set(REGIONS.map((r) => r.code))

export function getRegionByCode(code) {
  const normalized = String(code || '').trim().toUpperCase()
  return REGIONS.find((region) => region.code === normalized) || REGIONS[0]
}

/** 허용되지 않은 geo는 KR로 폴백 */
export function normalizeRegionCode(code) {
  return getRegionByCode(code).code
}
