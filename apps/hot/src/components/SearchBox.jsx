import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

const MAX_QUERY_LENGTH = 60

/**
 * 홈 검색창. 급상승 목록에 없는 키워드도 직접 입력해 상세 분석(이유·사진·영상·뉴스·링크)을 본다.
 */
function SearchBox({ onSearch }) {
  const { t } = useLocale()
  const [query, setQuery] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()
    const keyword = query.trim().replace(/\s+/g, ' ')
    if (!keyword) return
    onSearch(keyword)
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="mx-auto mt-2 w-full max-w-[566px] px-0 sm:mt-6"
    >
      <input
        type="search"
        value={query}
        maxLength={MAX_QUERY_LENGTH}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('searchPlaceholder')}
        aria-label={t('searchAria')}
        enterKeyHint="search"
        className="h-12 w-full rounded-full bg-wh-surface px-6 text-center text-[16px] font-medium text-wh-text
          shadow-wh-pill-lg outline-none transition-shadow duration-150 placeholder:text-wh-faint-2
          focus:shadow-wh-pill-lg-hover sm:h-[52px] sm:text-[19px]"
      />
    </form>
  )
}

export default SearchBox
