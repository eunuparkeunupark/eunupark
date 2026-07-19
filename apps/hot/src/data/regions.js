/**
 * 지역(Region) 선택 옵션 목록.
 * `code`는 Google Trends의 국가 코드(geo)와 매칭된다.
 * 기본 지역은 South Korea(KR)이다.
 */
export const REGIONS = [
  { code: 'KR', label: 'South Korea', flag: '🇰🇷' },
  { code: 'US', label: 'United States', flag: '🇺🇸' },
  { code: 'JP', label: 'Japan', flag: '🇯🇵' },
  { code: 'GB', label: 'United Kingdom', flag: '🇬🇧' },
  { code: 'FR', label: 'France', flag: '🇫🇷' },
  { code: 'DE', label: 'Germany', flag: '🇩🇪' },
  { code: 'IN', label: 'India', flag: '🇮🇳' },
  { code: 'BR', label: 'Brazil', flag: '🇧🇷' },
  { code: 'CA', label: 'Canada', flag: '🇨🇦' },
  { code: 'AU', label: 'Australia', flag: '🇦🇺' },
]

export function getRegionByCode(code) {
  return REGIONS.find((region) => region.code === code) || REGIONS[0]
}
