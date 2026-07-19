/**
 * 성별 필터 옵션.
 * Google Trends에는 공식 성별 급상승 지표가 없으므로
 * 'ALL'이 아니면 AI가 관심도로 재정렬한다.
 */
export const GENDERS = [
  { code: 'ALL', label: '전체' },
  { code: 'female', label: '여성' },
  { code: 'male', label: '남성' },
]

export function getGenderByCode(code) {
  return GENDERS.find((gender) => gender.code === code) || GENDERS[0]
}
