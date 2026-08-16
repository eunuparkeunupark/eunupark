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
      ? 'absolute left-0 top-0 z-[41]'
      : placement === 'top-right'
        ? 'absolute right-0 top-0 z-[41]'
        : ''

  return (
    <div ref={containerRef} className={`relative ${positionClass} ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-[38px] items-center gap-2 rounded-full bg-wh-surface py-0 pr-[15px] pl-[7px] text-[15px]
          font-medium text-wh-text shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('language')}
      >
        <span className="grid h-[26px] w-[26px] place-items-center text-[17px]" aria-hidden="true">
          🌐
        </span>
        {current.short}
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className={`absolute top-[46px] z-[42] max-h-[260px] w-[196px] origin-top overflow-auto rounded-[20px]
            bg-wh-surface p-1.5 shadow-wh-menu [animation:wh-expand_0.2s_cubic-bezier(0.2,0.9,0.3,1)_both]
            ${placement === 'top-right' ? 'right-0' : 'left-0'}`}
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
                  className={`flex h-[35px] w-full items-center gap-2.5 rounded-full px-2.5 text-left text-[13px] font-medium
                    ${isSelected ? 'bg-wh-menu-row text-wh-text' : 'text-wh-soft hover:bg-wh-menu-row/60'}`}
                >
                  <span className="w-[34px] shrink-0 font-semibold">{language.short}</span>
                  <span>{language.label}</span>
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
