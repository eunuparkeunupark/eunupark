import { useLocale } from '../i18n/LocaleContext'

/**
 * AI가 트렌드를 분석하는 동안 보여줄 로딩 UI.
 * 회전하는 스피너와 함께 애니메이션 텍스트를 노출한다.
 */
function AiAnalyzingLoader() {
  const { t } = useLocale()

  return (
    <div className="flex flex-col items-center justify-center gap-5 px-4 py-20">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-neutral-200 border-t-red-500" />
      <p className="text-sm font-medium text-neutral-500">
        <span className="inline-flex items-center gap-1">
          {t('aiAnalyzing')}
          <span className="flex gap-0.5">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.3s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.15s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" />
          </span>
        </span>
      </p>
    </div>
  )
}

export default AiAnalyzingLoader
