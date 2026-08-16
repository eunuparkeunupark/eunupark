import { useLocale } from '../i18n/LocaleContext'

function BackButton({ onClick }) {
  const { t } = useLocale()

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-[35px] items-center gap-1.5 rounded-full bg-wh-surface px-5 text-[13.5px] font-medium
        text-wh-text shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover"
    >
      <span aria-hidden="true">←</span>
      {t('back')}
    </button>
  )
}

export default BackButton
