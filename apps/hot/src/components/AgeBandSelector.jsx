import { AGE_BANDS } from '../data/ageBands'

/**
 * 메인 랭킹 위 나이대 필터 pill 탭.
 * 전체 / 10대 / 20대 / 30대 / 40대 / 50대
 */
function AgeBandSelector({ selectedAgeBand, onChange }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-2">
      {AGE_BANDS.map((band) => {
        const isSelected = band.code === selectedAgeBand
        return (
          <button
            key={band.code}
            type="button"
            onClick={() => onChange(band.code)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {band.label}
          </button>
        )
      })}
    </div>
  )
}

export default AgeBandSelector
