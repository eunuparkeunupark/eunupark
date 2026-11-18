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
        className="flex w-full items-center gap-2 rounded-full bg-white/15 px-3.5 py-2.5 shadow-md ring-1 ring-white/25 backdrop-blur-md transition-[background-color,box-shadow] duration-200 focus-within:bg-white/25 focus-within:ring-white/50 [@media(hover:hover)]:hover:bg-white/20 sm:gap-3 sm:px-5 sm:py-3.5 sm:shadow-lg"
      >
        <Search size={18} className="shrink-0 text-white/70 sm:hidden" />
        <Search size={20} className="hidden shrink-0 text-white/70 sm:block" />
        <input
          id="search-input"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full bg-transparent text-sm text-white placeholder-white/60 outline-none sm:text-base"
        />
      </label>
    </form>
  )
}

export default SearchBar
