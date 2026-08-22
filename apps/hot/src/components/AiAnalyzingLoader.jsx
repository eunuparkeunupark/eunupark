import { useEffect, useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

const STEP_KEYS = ['aiAnalyzing', 'aiAnalyzingStep2', 'aiAnalyzingStep3']
const STEP_INTERVAL_MS = 1800

/**
 * AI가 트렌드를 분석하는 동안 보여줄 로딩 UI.
 * 돋보기가 기사 줄 사이를 통통 튀어다니며 "뒤지는" 모습 + 단계별 문구 순환으로,
 * 정적인 스피너보다 대기 시간을 덜 지루하게 만든다.
 */
function AiAnalyzingLoader() {
  const { t } = useLocale()
  const [step, setStep] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev + 1) % STEP_KEYS.length)
    }, STEP_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="flex flex-col items-center justify-center gap-7 px-4 py-16">
      <div className="relative h-24 w-60">
        <div className="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col gap-3">
          {['85%', '60%', '72%', '45%'].map((width, index) => (
            <div
              key={width}
              className="h-2.5 rounded-full bg-wh-chip [animation:wh-line-shimmer_1.6s_ease-in-out_infinite]"
              style={{ width, animationDelay: `${index * 0.15}s` }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="absolute text-2xl [animation:wh-glass-hop_2.7s_ease-in-out_infinite]"
        >
          🔍
        </span>
      </div>

      <p className="text-sm font-medium text-wh-muted" aria-live="polite">
        {t(STEP_KEYS[step])}
        <span className="ml-0.5 inline-flex gap-0.5 align-middle">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.3s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:-0.15s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" />
        </span>
      </p>
    </div>
  )
}

export default AiAnalyzingLoader
