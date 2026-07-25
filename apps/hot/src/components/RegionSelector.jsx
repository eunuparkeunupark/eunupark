import { useEffect, useRef, useState } from 'react'
import { REGIONS, getRegionByCode } from '../data/regions'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 지역 선택. 필터 줄 오른쪽에 인라인으로 둔다.
 * 닫힘: 국가 코드(KR) / 열림: 국기+이름 목록
 */
function RegionSelector({ selectedRegion, onChange, className = '' }) {
  const { t, regionLabel } = useLocale()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
  const currentRegion = getRegionByCode(selectedRegion)
  const currentLabel = regionLabel(currentRegion.code)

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
    <div ref={containerRef} className={`relative z-30 ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`rounded-full px-3.5 py-1 text-xs font-bold tracking-wide transition-colors duration-150
          ${isOpen ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-800 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('regionAria', { label: currentLabel })}
        title={currentLabel}
      >
        {currentRegion.code}
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-2 shadow-2xl"
        >
          {REGIONS.map((region) => {
            const isSelected = region.code === currentRegion.code

            return (
              <li key={region.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(region.code)
                    setIsOpen(false)
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors duration-150
                    ${isSelected ? 'bg-neutral-100 font-semibold text-neutral-900' : 'text-neutral-600 hover:bg-neutral-50'}`}
                >
                  <span className="text-lg" aria-hidden="true">
                    {region.flag}
                  </span>
                  <span>{regionLabel(region.code)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default RegionSelector
