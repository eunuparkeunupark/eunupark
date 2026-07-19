import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, getLanguageByCode } from '../data/languages'

/**
 * 상세 페이지 우측 상단 Language 선택 드롭다운.
 * 선택 시 `onChange(code)`가 호출되어 Why Hot 분석을 해당 언어로 다시 불러온다.
 */
function LanguageSelector({ selectedLanguage, onChange }) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
  const current = getLanguageByCode(selectedLanguage)

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div ref={containerRef} className="absolute right-6 top-6 z-30 sm:right-10 sm:top-10">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold
          text-neutral-700 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span aria-hidden="true">Aa</span>
        <span>{current.short}</span>
        <span className="hidden text-neutral-400 sm:inline">{current.label}</span>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className="absolute right-0 mt-2 w-48 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-2 shadow-2xl"
        >
          {LANGUAGES.map((language) => {
            const isSelected = language.code === current.code

            return (
              <li key={language.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(language.code)
                    setIsOpen(false)
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors duration-150
                    ${isSelected ? 'bg-neutral-100 font-semibold text-neutral-900' : 'text-neutral-600 hover:bg-neutral-50'}`}
                >
                  <span>{language.label}</span>
                  <span className="text-xs text-neutral-400">{language.short}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default LanguageSelector
