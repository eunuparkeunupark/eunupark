import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'

// Drives the live clock preview inside the panel, independent from the
// actual Clock widget on the board.
function useLiveTime() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// Track/knob geometry is set via inline style (not Tailwind width/height
// utilities) so the switch's shape is pinned to exact pixel values no
// matter what - it was previously stretching out of shape in some
// browsers because it had nothing else constraining its width once it sat
// inside a flex row.
const TRACK_SIZE = { width: 48, height: 28 }
const KNOB_SIZE = { width: 24, height: 24 }
const KNOB_INSET = 2

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={TRACK_SIZE}
      className={`relative inline-block flex-none shrink-0 grow-0 rounded-full shadow-sm transition-colors ${
        checked ? 'bg-neutral-800' : 'bg-neutral-300'
      }`}
    >
      <span
        style={{
          ...KNOB_SIZE,
          top: KNOB_INSET,
          left: KNOB_INSET,
          transform: checked ? `translateX(${TRACK_SIZE.width - KNOB_SIZE.width - KNOB_INSET * 2}px)` : 'translateX(0px)',
        }}
        className="absolute rounded-full bg-white shadow-sm transition-transform"
      />
    </button>
  )
}

function SegmentedButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
        active ? 'bg-neutral-800 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}

// One shared panel (opened from the clock tile's gear, the search bar
// tile's gear, or the toolbar's gear) covering every widget-level setting:
// show/hide toggles for both, plus the clock's own font/time-format
// controls (with a live preview) - reachable even when a widget is
// currently hidden, since that's the only way to turn it back on.
function WidgetSettingsModal({ clockItem, searchItem, onUpdateClock, onUpdateSearch, onClose }) {
  const now = useLiveTime()
  const clockVisible = clockItem?.visible ?? true
  const selectedFont = CLOCK_FONTS.find((font) => font.id === (clockItem?.fontFamily ?? 'default')) ?? CLOCK_FONTS[0]

  const previewTime = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    ...((clockItem?.showSeconds ?? true) ? { second: '2-digit' } : {}),
    hour12: Boolean(clockItem?.hour12),
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl ring-1 ring-black/5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-neutral-900">Widget Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {clockItem && (
            <div className="rounded-2xl bg-neutral-100 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-neutral-900">시계 표시</span>
                <Toggle checked={clockVisible} onChange={(checked) => onUpdateClock({ visible: checked })} />
              </div>

              {clockVisible && (
                <div className="mt-4 flex flex-col gap-4">
                  {/* Live preview - reflects every setting below immediately. */}
                  <div
                    style={{ fontFamily: selectedFont.fontFamily }}
                    className="rounded-xl bg-white py-4 text-center text-3xl font-bold tabular-nums text-neutral-900 shadow-sm"
                  >
                    {previewTime}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">폰트</span>
                    {/* Scrollable list where each option is rendered in its own
                        font, so picking one is a visual choice, not just a name. */}
                    <div className="max-h-36 overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-sm">
                      {CLOCK_FONTS.map((font) => (
                        <button
                          key={font.id}
                          type="button"
                          onClick={() => onUpdateClock({ fontFamily: font.id })}
                          style={{ fontFamily: font.fontFamily }}
                          className={`block w-full px-3 py-2.5 text-left text-base transition-colors ${
                            font.id === selectedFont.id
                              ? 'bg-neutral-100 font-semibold text-neutral-900'
                              : 'text-neutral-700 hover:bg-neutral-50'
                          }`}
                        >
                          {font.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">시간 표기</span>
                    <div className="flex gap-1 rounded-xl bg-neutral-200 p-1">
                      <SegmentedButton active={!clockItem.hour12} onClick={() => onUpdateClock({ hour12: false })}>
                        24H
                      </SegmentedButton>
                      <SegmentedButton active={Boolean(clockItem.hour12)} onClick={() => onUpdateClock({ hour12: true })}>
                        12H (AM/PM)
                      </SegmentedButton>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 text-sm text-neutral-700">
                      <input
                        type="checkbox"
                        checked={clockItem.showSeconds ?? true}
                        onChange={(event) => onUpdateClock({ showSeconds: event.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-400"
                      />
                      초 표시
                    </label>
                    <label className="flex items-center gap-2 text-sm text-neutral-700">
                      <input
                        type="checkbox"
                        checked={clockItem.showDate ?? true}
                        onChange={(event) => onUpdateClock({ showDate: event.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-400"
                      />
                      날짜 표시
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {searchItem && (
            <div className="flex items-center justify-between rounded-2xl bg-neutral-100 p-4 shadow-sm">
              <span className="text-sm font-semibold text-neutral-900">검색창 표시</span>
              <Toggle
                checked={searchItem.visible ?? true}
                onChange={(checked) => onUpdateSearch({ visible: checked })}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-1 rounded-xl bg-neutral-800 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-neutral-900"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  )
}

export default WidgetSettingsModal
