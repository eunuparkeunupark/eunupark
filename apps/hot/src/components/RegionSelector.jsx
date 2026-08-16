import { useEffect, useRef, useState } from 'react'
import { REGIONS, getRegionByCode } from '../data/regions'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 지역(검색 대상 국가) 선택. 닫힘: 🔍 + 국가 코드 / 열림: 코드칩 + 국가명 목록.
 * 백엔드는 현재 KR/US만 지원한다 (server/trendingNow.js) — 목업의 9개국 목록은
 * 시각 스펙만 참고하고 실제 옵션은 REGIONS 데이터를 그대로 쓴다.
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
    <div ref={containerRef} className={`relative z-[41] ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-[38px] items-center gap-2 rounded-full bg-wh-surface py-0 pr-[15px] pl-[7px] text-[15px]
          font-medium text-wh-text shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('regionAria', { label: currentLabel })}
        title={currentLabel}
      >
        <span className="grid h-[26px] w-[26px] place-items-center text-[19px]" aria-hidden="true">
          🔍
        </span>
        {currentRegion.code}
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className="absolute top-[46px] left-0 z-[42] max-h-[260px] w-[206px] origin-top overflow-auto
            rounded-[20px] bg-wh-surface p-1.5 shadow-wh-menu [animation:wh-expand_0.2s_cubic-bezier(0.2,0.9,0.3,1)_both]"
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
                  className={`flex h-[35px] w-full items-center gap-2.5 rounded-full px-2.5 text-left text-[13px] font-medium
                    ${isSelected ? 'bg-wh-menu-row text-wh-text' : 'text-wh-soft hover:bg-wh-menu-row/60'}`}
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
      )}
    </div>
  )
}

export default RegionSelector
