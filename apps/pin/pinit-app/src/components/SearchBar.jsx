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
    <form onSubmit={handleSubmit} className="flex h-full w-full items-center px-2">
      <label
        htmlFor="search-input"
        className="flex w-full items-center gap-3 rounded-full bg-white/15 px-5 py-3.5 shadow-lg ring-1 ring-white/25 backdrop-blur-md transition-colors focus-within:bg-white/25 focus-within:ring-white/50 hover:bg-white/20"
      >
        <Search size={20} className="shrink-0 text-white/70" />
        <input
          id="search-input"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full bg-transparent text-base text-white placeholder-white/60 outline-none"
        />
      </label>
    </form>
  )
}

export default SearchBar
