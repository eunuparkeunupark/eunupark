import { useEffect, useState } from 'react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'
import { useLanguage } from '../i18n/LanguageContext'

function useClock() {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return now
}

function Clock({ fontFamily = 'default', hour12 = false, showSeconds = true, showDate = true }) {
  const now = useClock()
  const { localeTag } = useLanguage()
  const resolvedFontFamily = CLOCK_FONTS.find((font) => font.id === fontFamily)?.fontFamily ?? 'inherit'

  const time = now.toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    ...(showSeconds ? { second: '2-digit' } : {}),
    hour12,
  })

  const date = now.toLocaleDateString(localeTag, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })

  return (
    <div
      style={{ fontFamily: resolvedFontFamily }}
      className="flex h-full w-full flex-col items-center justify-center gap-[2cqh] text-white select-none transition-transform duration-200"
    >
      {/* Sized in container-query width units (relative to the widget's own
          box - see WidgetTile's containerType) so the text visibly scales as
          the widget is resized, with a min/max clamp so it stays readable at
          the smallest/largest allowed sizes. */}
      <span
        style={{ fontSize: 'clamp(1.75rem, 16cqw, 6.5rem)' }}
        className="font-semibold tracking-wide tabular-nums drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)]"
      >
        {time}
      </span>
      {showDate && (
        <span
          style={{ fontSize: 'clamp(0.7rem, 4cqw, 1.25rem)' }}
          className="font-medium tracking-wide text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
        >
          {date}
        </span>
      )}
    </div>
  )
}

export default Clock
