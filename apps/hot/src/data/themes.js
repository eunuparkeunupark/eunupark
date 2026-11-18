/**
 * 메인 랭킹 테마(장르) 필터 옵션.
 * code는 ageRank.js의 detectCategory() 카테고리 키와 동일하게 맞춰
 * 별도 분류 로직 없이 그대로 재사용한다.
 */
export const THEMES = [
  { code: 'ALL', label: '전체' },
  { code: 'sports', label: '스포츠' },
  { code: 'incident', label: '사건사고' },
  { code: 'entertainment', label: '연예' },
  { code: 'politics', label: '정치' },
  { code: 'macroFinance', label: '경제' },
  { code: 'foodLifestyle', label: '라이프' },
  { code: 'games', label: '게임' },
]

export function getThemeByCode(code) {
  return THEMES.find((theme) => theme.code === code) || THEMES[0]
}
