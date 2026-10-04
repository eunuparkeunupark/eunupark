import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import TimeRangeSelector from './TimeRangeSelector'
import AgeBandSelector from './AgeBandSelector'
import GenderSelector from './GenderSelector'
import ThemeSelector from './ThemeSelector'

/**
 * 기간·나이대·성별·장르 필터. 평소엔 "설정" 버튼 하나만 보이고, 눌러야 펼쳐진다.
 * 기본값이 아닌 필터가 걸려 있으면 버튼에 개수 배지가 떠서 접혀 있어도 적용 중임을 알 수 있다.
 */
function FilterPanel({
  timeRange,
  setTimeRange,
  ageBand,
  setAgeBand,
  gender,
  setGender,
  theme,
  setTheme,
}) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)

  const activeCount = [timeRange !== '24', ageBand !== 'ALL', gender !== 'ALL', theme !== 'ALL'].filter(
    Boolean,
  ).length

  return (
    <div className="mt-3 mb-4 flex flex-col items-center gap-3 sm:mt-6 sm:mb-8">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-wh-surface px-4 text-[13.5px] font-medium
          text-wh-text shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </svg>
        {t('filterButton')}
        {activeCount > 0 && (
          <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wh-text px-1 text-[11px] font-semibold text-white">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="w-full space-y-1.5 [animation:wh-rise_0.26s_ease_both] sm:space-y-2.5">
          <div className="flex flex-wrap justify-center gap-2 sm:gap-4">
            <TimeRangeSelector selectedTimeRange={timeRange} onChange={setTimeRange} />
            <AgeBandSelector selectedAgeBand={ageBand} onChange={setAgeBand} />
            <GenderSelector selectedGender={gender} onChange={setGender} />
          </div>
          <div className="flex flex-wrap justify-center gap-2 sm:gap-4">
            <ThemeSelector selectedTheme={theme} onChange={setTheme} />
          </div>
        </div>
      )}
    </div>
  )
}

export default FilterPanel
