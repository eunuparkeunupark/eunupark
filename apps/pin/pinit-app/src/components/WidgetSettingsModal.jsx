import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'

// Soft Apple-ish panel chrome: dark gray (never pure black), light fill,
// and a gentle drop shadow matching the reference mock.
const PANEL_SHADOW = '0 8px 28px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.06)'
const CARD_SHADOW = '0 1px 3px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04)'

function useLiveTime() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// Pixel-perfect Apple-style switch. Browser <button> defaults (padding /
// border / line-height) were previously stretching the track and shoving
// the knob outside it - so every dimension here is pinned via inline style
// and defaults are zeroed out.
const TRACK_W = 51
const TRACK_H = 31
const KNOB = 27
const INSET = 2

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        width: TRACK_W,
        height: TRACK_H,
        padding: 0,
        border: 'none',
        flex: '0 0 auto',
        backgroundColor: checked ? '#636366' : '#E5E5EA',
        boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.06)',
      }}
      className="relative inline-block shrink-0 overflow-hidden rounded-full transition-colors"
    >
      <span
        aria-hidden="true"
        style={{
          width: KNOB,
          height: KNOB,
          top: INSET,
          left: checked ? TRACK_W - KNOB - INSET : INSET,
          boxShadow: '0 2px 4px rgba(0,0,0,0.18), 0 1px 1px rgba(0,0,0,0.08)',
        }}
        className="pointer-events-none absolute rounded-full bg-white transition-[left] duration-200 ease-out"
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
        active
          ? 'bg-[#636366] text-white shadow-sm'
          : 'text-neutral-500 hover:text-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: PANEL_SHADOW }}
        className="w-full max-w-sm rounded-3xl bg-white p-6 ring-1 ring-black/5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-neutral-800">Widget Settings</h2>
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
            <div style={{ boxShadow: CARD_SHADOW }} className="rounded-2xl bg-[#F2F2F7] p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-neutral-800">시계 표시</span>
                <Toggle checked={clockVisible} onChange={(checked) => onUpdateClock({ visible: checked })} />
              </div>

              {clockVisible && (
                <div className="mt-4 flex flex-col gap-4">
                  <div
                    style={{ fontFamily: selectedFont.fontFamily, boxShadow: CARD_SHADOW }}
                    className="rounded-xl bg-white py-4 text-center text-3xl font-bold tabular-nums text-neutral-800"
                  >
                    {previewTime}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">폰트</span>
                    <div
                      style={{ boxShadow: CARD_SHADOW }}
                      className="max-h-36 overflow-y-auto rounded-xl border border-neutral-200/80 bg-white"
                    >
                      {CLOCK_FONTS.map((font) => (
                        <button
                          key={font.id}
                          type="button"
                          onClick={() => onUpdateClock({ fontFamily: font.id })}
                          style={{ fontFamily: font.fontFamily }}
                          className={`block w-full px-3 py-2.5 text-left text-base transition-colors ${
                            font.id === selectedFont.id
                              ? 'bg-[#E8E8ED] font-semibold text-neutral-800'
                              : 'text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          {font.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">시간 표기</span>
                    <div className="flex gap-1 rounded-xl bg-[#E5E5EA] p-1">
                      <SegmentedButton active={!clockItem.hour12} onClick={() => onUpdateClock({ hour12: false })}>
                        24H
                      </SegmentedButton>
                      <SegmentedButton active={Boolean(clockItem.hour12)} onClick={() => onUpdateClock({ hour12: true })}>
                        12H (AM/PM)
                      </SegmentedButton>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 text-sm text-neutral-600">
                      <input
                        type="checkbox"
                        checked={clockItem.showSeconds ?? true}
                        onChange={(event) => onUpdateClock({ showSeconds: event.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-[#636366] focus:ring-neutral-300"
                      />
                      초 표시
                    </label>
                    <label className="flex items-center gap-2 text-sm text-neutral-600">
                      <input
                        type="checkbox"
                        checked={clockItem.showDate ?? true}
                        onChange={(event) => onUpdateClock({ showDate: event.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-[#636366] focus:ring-neutral-300"
                      />
                      날짜 표시
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {searchItem && (
            <div style={{ boxShadow: CARD_SHADOW }} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F2F2F7] p-4">
              <span className="text-sm font-semibold text-neutral-800">검색창 표시</span>
              <Toggle
                checked={searchItem.visible ?? true}
                onChange={(checked) => onUpdateSearch({ visible: checked })}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: CARD_SHADOW }}
            className="mt-1 rounded-xl bg-[#636366] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#48484A]"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  )
}

export default WidgetSettingsModal
