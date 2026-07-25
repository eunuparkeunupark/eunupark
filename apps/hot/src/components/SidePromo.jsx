import { useEffect, useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 데스크톱 좌·우 여백용 프리미엄 유도 하우스 애드.
 * TODO: replace with AdSense unit when VITE_ADSENSE_CLIENT is set
 */
function SidePromo({ side = 'left' }) {
  const { t } = useLocale()
  const [hint, setHint] = useState(null)

  const copy =
    side === 'right'
      ? {
          eyebrow: 'WHYHOT Premium',
          line: t('promoRightLine'),
          cta: t('promoRightCta'),
        }
      : {
          eyebrow: 'WHYHOT Premium',
          line: t('promoLeftLine'),
          cta: t('promoLeftCta'),
        }

  useEffect(() => {
    if (!hint) return undefined
    const timer = window.setTimeout(() => setHint(null), 2200)
    return () => window.clearTimeout(timer)
  }, [hint])

  return (
    <aside
      aria-label={t('promoAria')}
      className={`pointer-events-auto w-[9.5rem] xl:w-[10.5rem] ${
        side === 'left' ? 'mr-auto' : 'ml-auto'
      }`}
    >
      <div className="sticky top-1/3 rounded-xl border border-neutral-200/80 bg-[#f5f3ee] px-3 py-4 text-center">
        <p className="text-[10px] font-medium tracking-wide text-neutral-400 uppercase">
          {copy.eyebrow}
        </p>
        <p className="mt-2 text-sm font-semibold leading-snug text-neutral-800">{copy.line}</p>
        <button
          type="button"
          onClick={() => setHint(t('promoSoon'))}
          className="mt-3 w-full rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:border-neutral-400 hover:bg-neutral-50"
        >
          {copy.cta}
        </button>
        {hint && (
          <p className="mt-2 text-[11px] leading-snug text-neutral-500" role="status">
            {hint}
          </p>
        )}
      </div>
    </aside>
  )
}

export default SidePromo
