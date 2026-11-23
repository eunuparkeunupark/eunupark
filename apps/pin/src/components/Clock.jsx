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
      className="flex w-full flex-col items-center justify-center gap-1 text-[#16181d] select-none sm:gap-1.5"
    >
      <span
        style={{ fontSize: 'clamp(1.6rem, 14cqw, 4.5rem)' }}
        className="font-semibold tracking-wide tabular-nums"
      >
        {time}
      </span>
      {showDate && (
        <span
          style={{ fontSize: 'clamp(0.65rem, 3.5cqw, 1.05rem)' }}
          className="font-medium tracking-wide text-[#50545c]"
        >
          {date}
        </span>
      )}
    </div>
  )
}

export default Clock
