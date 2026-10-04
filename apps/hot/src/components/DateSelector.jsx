import { useLocale } from '../i18n/LocaleContext'
import { todayDateString } from '../data/trendsArchive'

/**
 * 날짜 선택. 오늘 이전으로 넘기면 그날 기록된 TOP10 스냅샷을 본다
 * (기록을 시작한 날짜 이전은 데이터가 없어 빈 화면으로 뜬다).
 */
function DateSelector({ selectedDate, onChange }) {
  const { t } = useLocale()
  const today = todayDateString()
  const isToday = selectedDate === today

  return (
    <div className="flex h-9 items-center gap-1.5 rounded-full bg-wh-surface px-3 shadow-wh-pill sm:h-[42px]">
      <input
        type="date"
        value={selectedDate}
        max={today}
        onChange={(event) => onChange(event.target.value || today)}
        aria-label={t('dateAria')}
        className="h-7 shrink-0 rounded-full bg-transparent px-1 text-[13px] font-medium
          [font-variant-numeric:tabular-nums] text-wh-text outline-none [color-scheme:light] sm:text-[15px]"
      />
      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(today)}
          className="h-7 shrink-0 rounded-full bg-wh-segment px-3 text-[13px] font-medium text-wh-text
            shadow-[inset_0_1px_3px_rgba(28,22,16,0.10)] sm:text-[15px]"
        >
          {t('dateToday')}
        </button>
      )}
    </div>
  )
}

export default DateSelector
