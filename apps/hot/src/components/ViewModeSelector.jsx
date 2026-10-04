import { useLocale } from '../i18n/LocaleContext'

/**
 * 랭킹 보기 방식 토글. 1️⃣2️⃣3️⃣ = 목록, 🔴🟠🟡 = 버블.
 */
function ViewModeSelector({ selectedMode, onChange }) {
  const { t } = useLocale()
  const isLineup = selectedMode === 'lineup'
  const isCircle = selectedMode === 'circle'

  return (
    <div
      className="flex h-9 items-center gap-0.5 rounded-full bg-wh-surface px-[3px] shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover sm:h-[38px]"
      role="group"
      aria-label={t('viewModeAria')}
    >
      <button
        type="button"
        onClick={() => onChange('lineup')}
        title={t('viewLineup')}
        aria-pressed={isLineup}
        className={`flex h-[30px] items-center rounded-full px-2 text-sm transition-[background] duration-150 sm:h-8 sm:px-2.5
          ${isLineup ? 'bg-wh-segment shadow-[inset_0_1px_3px_rgba(28,22,16,0.10)]' : 'saturate-[0.85]'}`}
      >
        <span className="sm:hidden">1️⃣</span>
        <span className="hidden sm:inline">1️⃣2️⃣3️⃣</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('circle')}
        title={t('viewCircle')}
        aria-pressed={isCircle}
        className={`flex h-[30px] items-center rounded-full px-2 text-sm transition-[background] duration-150 sm:h-8 sm:px-2.5
          ${isCircle ? 'bg-wh-segment shadow-[inset_0_1px_3px_rgba(28,22,16,0.10)]' : 'saturate-[0.85]'}`}
      >
        <span className="sm:hidden">🔴</span>
        <span className="hidden sm:inline">🔴🟠🟡</span>
      </button>
    </div>
  )
}

export default ViewModeSelector
