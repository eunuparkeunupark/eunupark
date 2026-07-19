import { useEffect, useRef, useState } from 'react'
import { REGIONS, getRegionByCode } from '../data/regions'

/**
 * 화면 우측 상단의 지역(Region) 선택 드롭다운.
 * 지구본 버튼을 누르면 국가 목록이 열리고, 선택 시 `onChange(code)`가 호출된다.
 * props의 `selectedRegion`은 Google Trends geo 코드 문자열이다.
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
    <div ref={containerRef} className="absolute right-6 top-6 z-30 sm:right-10 sm:top-10">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold
          text-neutral-700 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span aria-hidden="true">🌐</span>
        <span>{currentRegion.label}</span>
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
                  <span aria-hidden="true">{region.flag}</span>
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
