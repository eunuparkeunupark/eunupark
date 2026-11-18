/**
 * Google Trending Now 지원 시간 윈도우.
 * 48H는 제거하고 24H / Week만 제공한다.
 */
export const TIME_RANGES = [
  { code: '24', label: '24H', hours: 24 },
  { code: '168', label: 'Week', hours: 168 },
]

export function getTimeRangeByCode(code) {
  return TIME_RANGES.find((range) => range.code === String(code)) || TIME_RANGES[0]
}
