import { useEffect, useRef, useState } from 'react'
import { REGIONS, getRegionByCode } from '../data/regions'

/**
 * 화면 우측 상단의 지역(Region) 선택.
 * 닫힌 상태: 국기만 표시. 클릭 시 국가 목록(국기+이름)이 열린다.
 */
function RegionSelector({ selectedRegion, onChange }) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)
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

  return (
    <div ref={containerRef} className="absolute right-4 top-4 z-30 sm:right-8 sm:top-8">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-xl
          shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900
          sm:h-11 sm:w-11 sm:text-2xl"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`지역: ${currentRegion.label}`}
        title={currentRegion.label}
      >
        <span aria-hidden="true">{currentRegion.flag}</span>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-2 shadow-2xl"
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
                  <span>{region.label}</span>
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
