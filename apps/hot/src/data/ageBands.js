/**
 * 메인 랭킹 나이대 필터 옵션.
 * Google Trends RSS에는 공식 나이대 지표가 없으므로,
 * 'ALL'이 아니면 AI가 관심도로 재정렬한다 (ageRank.js).
 */
export const AGE_BANDS = [
  { code: 'ALL', label: '전체' },
  { code: 'teens', label: '10대' },
  { code: '20s', label: '20대' },
  { code: '30s', label: '30대' },
  { code: '40s', label: '40대' },
  { code: '50s', label: '50대' },
]

export function getAgeBandByCode(code) {
  return AGE_BANDS.find((band) => band.code === code) || AGE_BANDS[0]
}
