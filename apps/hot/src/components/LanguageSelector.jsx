import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, getLanguageByCode } from '../data/languages'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 전역 UI 언어 드롭다운.
 * placement:
 *  - 'top-left'  | 화면/컨테이너 좌상단 (홈)
 *  - 'top-right' | 우상단 (상세)
 *  - 'inline'    | 위치 클래스만 외부에서 제어
 */
function LanguageSelector({ placement = 'inline', className = '' }) {
  const { locale, setLocale, t } = useLocale()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
  const current = getLanguageByCode(locale)

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const positionClass =
    placement === 'top-left'
      ? 'absolute left-0 top-0 z-30'
      : placement === 'top-right'
        ? 'absolute right-0 top-0 z-30'
        : ''

  return (
    <div ref={containerRef} className={`relative ${positionClass} ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-2 text-sm font-semibold
          text-neutral-700 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('language')}
      >
        <span aria-hidden="true">Aa</span>
        <span>{current.short}</span>
        <span className="hidden text-neutral-400 sm:inline">{current.label}</span>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className={`absolute mt-2 w-48 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-2 shadow-2xl ${
            placement === 'top-right' ? 'right-0' : 'left-0'
          }`}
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
                    setLocale(language.code)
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
