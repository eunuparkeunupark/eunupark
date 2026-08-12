import { useLocale } from '../i18n/LocaleContext'

const MODES = [
  { code: 'lineup', labelKey: 'viewLineup' },
  { code: 'circle', labelKey: 'viewCircle' },
]

function ViewModeSelector({ selectedMode, onChange }) {
  const { t } = useLocale()

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2"
      role="group"
      aria-label={t('viewModeAria')}
    >
      {MODES.map((mode) => {
        const isSelected = mode.code === selectedMode
        return (
          <button
            key={mode.code}
            type="button"
            onClick={() => onChange(mode.code)}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors duration-150
              ${
                isSelected
                  ? 'bg-neutral-900 text-white'
                  : 'bg-white text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'
              }`}
          >
            {t(mode.labelKey)}
          </button>
        )
      })}
    </div>
  )
}

export default ViewModeSelector
