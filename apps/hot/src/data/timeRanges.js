/**
 * Google Trending Now 지원 시간 윈도우.
 * (Month는 Google이 지원하지 않아 제공하지 않는다.)
 */
export const TIME_RANGES = [
  { code: '24', label: '24H', hours: 24 },
  { code: '48', label: '48H', hours: 48 },
  { code: '168', label: 'Week', hours: 168 },
]

export function getTimeRangeByCode(code) {
  return TIME_RANGES.find((range) => range.code === String(code)) || TIME_RANGES[0]
}
