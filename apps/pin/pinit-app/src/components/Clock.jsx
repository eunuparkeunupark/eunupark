import { useEffect, useState } from 'react'

function useClock() {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return now
}

function Clock() {
  const now = useClock()

  const time = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

  const date = now.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[2cqh] text-white select-none">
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
      <span
        style={{ fontSize: 'clamp(0.7rem, 4cqw, 1.25rem)' }}
        className="font-medium tracking-wide text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
      >
        {date}
      </span>
    </div>
  )
}

export default Clock
