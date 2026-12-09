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
      className="flex w-full flex-col items-center justify-center gap-[3cqh] text-[#16181d] select-none"
    >
      <span
        style={{ fontSize: showDate ? 'min(15cqw, 46cqh)' : 'min(15cqw, 62cqh)', lineHeight: 1.05 }}
        className="font-semibold tracking-wide tabular-nums"
      >
        {time}
      </span>
      {showDate && (
        <span
          style={{ fontSize: 'max(10px, min(3.6cqw, 11cqh))' }}
          className="font-medium tracking-wide text-[#50545c]"
        >
          {date}
        </span>
      )}
    </div>
  )
}

export default Clock
