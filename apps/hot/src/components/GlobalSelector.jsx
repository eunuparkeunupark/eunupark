import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, getLanguageByCode } from '../data/languages'
import { REGIONS, getRegionByCode } from '../data/regions'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 언어 + 지역을 한 버튼으로 묶은 글로벌 설정. 닫힘: 🌐 KO·KR / 열림: 언어 목록 + 지역 목록.
 * 상단 버튼이 많아 모바일에서 줄이 넘치던 걸 줄이려고 두 개를 하나로 합쳤다.
 * 지역은 백엔드가 현재 KR/US만 지원한다 (server/trendingNow.js).
 */
function GlobalSelector({ selectedRegion, onRegionChange }) {
  const { locale, setLocale, t, regionLabel } = useLocale()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
  const currentLanguage = getLanguageByCode(locale)
  const currentRegion = getRegionByCode(selectedRegion)

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const rowClass = (isSelected) =>
    `flex h-[35px] w-full items-center gap-2.5 rounded-full px-2.5 text-left text-[13px] font-medium
      ${isSelected ? 'bg-wh-menu-row text-wh-text' : 'text-wh-soft hover:bg-wh-menu-row/60'}`

  return (
    <div ref={containerRef} className="relative z-[41]">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-9 items-center gap-1 rounded-full bg-wh-surface pr-2.5 pl-2 text-[12.5px] font-medium text-wh-text
          shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover sm:h-[38px] sm:gap-2 sm:pr-[15px] sm:pl-[7px] sm:text-[15px]"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${t('language')} / ${t('regionAria', { label: regionLabel(currentRegion.code) })}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 text-wh-muted">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" />
        </svg>
        {currentLanguage.short}·{currentRegion.code}
      </button>

      {isOpen && (
        <div
          className="absolute top-[44px] left-0 z-[42] max-h-[70vh] w-[216px] origin-top overflow-auto rounded-[20px]
            bg-wh-surface p-1.5 shadow-wh-menu [animation:wh-expand_0.2s_cubic-bezier(0.2,0.9,0.3,1)_both]"
        >
          <p className="m-0 px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.06em] text-wh-faint uppercase">
            {t('language')}
          </p>
          <ul role="listbox" aria-label={t('language')} className="m-0 list-none p-0">
            {LANGUAGES.map((language) => {
              const isSelected = language.code === currentLanguage.code
              return (
                <li key={language.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setLocale(language.code)}
                    className={rowClass(isSelected)}
                  >
                    <span className="w-[34px] shrink-0 font-semibold">{language.short}</span>
                    <span>{language.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>

          <p className="m-0 mt-1.5 border-t border-black/[0.08] px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-[0.06em] text-wh-faint uppercase">
            {t('regionTitle')}
          </p>
          <ul role="listbox" aria-label={t('regionTitle')} className="m-0 list-none p-0">
            {REGIONS.map((region) => {
              const isSelected = region.code === currentRegion.code
              return (
                <li key={region.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => onRegionChange(region.code)}
                    className={rowClass(isSelected)}
                  >
                    <span className="grid h-[29px] w-[29px] shrink-0 place-items-center rounded-full bg-wh-menu-row text-[11.5px] font-semibold text-wh-text">
                      {region.code}
                    </span>
                    <span>{regionLabel(region.code)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

export default GlobalSelector
