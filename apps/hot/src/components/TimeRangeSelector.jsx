import { TIME_RANGES } from '../data/timeRanges'

/**
 * 메인 랭킹 위 시간 범위 pill 탭.
 * 24H / 48H / Week
 */
function TimeRangeSelector({ selectedTimeRange, onChange }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-2">
      {TIME_RANGES.map((range) => {
        const isSelected = range.code === String(selectedTimeRange)
        return (
          <button
            key={range.code}
            type="button"
            onClick={() => onChange(range.code)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {range.label}
          </button>
        )
      })}
    </div>
  )
}

export default TimeRangeSelector
