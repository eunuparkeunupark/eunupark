/**
 * 상세 페이지 "Why Hot" 분석 언어 옵션.
 * `code`는 OpenAI에 전달하는 언어 지시자다.
 */
export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ko', label: '한국어', short: 'KO' },
  { code: 'ja', label: '日本語', short: 'JA' },
  { code: 'zh', label: '中文', short: 'ZH' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'fr', label: 'Français', short: 'FR' },
]

export function getLanguageByCode(code) {
  return LANGUAGES.find((language) => language.code === code) || LANGUAGES[1]
}
