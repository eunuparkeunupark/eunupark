import { useLocale } from '../i18n/LocaleContext'

/**
 * 트렌드/분석 fetch 실패 시 보여줄 에러 UI.
 * `onRetry`가 전달되면 재시도 버튼을 함께 노출한다.
 */
function TrendListError({ title, message, onRetry }) {
  const { t } = useLocale()

  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-6 py-14 text-center">
      <span className="text-3xl">⚠️</span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-neutral-900">
          {title || t('trendsLoadError')}
        </p>
        <p className="text-sm text-neutral-500">{message || t('retryLater')}</p>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
        >
          {t('retry')}
        </button>
      )}
    </div>
  )
}

export default TrendListError
