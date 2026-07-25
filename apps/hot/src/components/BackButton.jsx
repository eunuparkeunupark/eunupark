import { useLocale } from '../i18n/LocaleContext'

function BackButton({ onClick }) {
  const { t } = useLocale()

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-4 py-2 text-sm font-semibold
        text-neutral-600 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
    >
      <span aria-hidden="true">←</span>
      {t('back')}
    </button>
  )
}

export default BackButton
