import { useState } from 'react'
import { Search } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

function SearchBar() {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')

  const handleSubmit = (event) => {
    event.preventDefault()

    const trimmed = query.trim()
    if (!trimmed) return

    window.location.href = `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
  }

  return (
    <form onSubmit={handleSubmit} className="flex h-full w-full items-center px-1 sm:px-2">
      <label
        htmlFor="search-input"
        style={{ height: 'clamp(40px, 70cqh, 64px)' }}
        className="flex w-full items-center gap-2 rounded-full bg-white px-5 shadow-[var(--w-sh-1)] transition-shadow duration-150 focus-within:shadow-[var(--w-sh-2)] sm:gap-3 sm:px-6"
      >
        <Search size={18} className="shrink-0 text-[#8a8e96] sm:hidden" />
        <Search size={20} className="hidden shrink-0 text-[#8a8e96] sm:block" />
        <input
          id="search-input"
          type="text"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full bg-transparent text-sm text-[#16181d] placeholder-[#8a8e96] outline-none sm:text-base"
        />
      </label>
    </form>
  )
}

export default SearchBar
