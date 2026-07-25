import { TIME_RANGES } from '../data/timeRanges'
import { useLocale } from '../i18n/LocaleContext'

function TimeRangeSelector({ selectedTimeRange, onChange }) {
  const { timeRangeLabel } = useLocale()

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {TIME_RANGES.map((range) => {
        const isSelected = range.code === String(selectedTimeRange)
        return (
          <button
            key={range.code}
            type="button"
            onClick={() => onChange(range.code)}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {timeRangeLabel(range.code)}
          </button>
        )
      })}
    </div>
  )
}

export default TimeRangeSelector
