import { TIME_RANGES } from '../data/timeRanges'

function TimeRangeSelector({ selectedTimeRange, onChange }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
      {TIME_RANGES.map((range) => {
        const isSelected = range.code === String(selectedTimeRange)
        return (
          <button
            key={range.code}
            type="button"
            onClick={() => onChange(range.code)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-transparent text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {range.label}
          </button>
        )
      })}
    </div>
  )
}

export default TimeRangeSelector
