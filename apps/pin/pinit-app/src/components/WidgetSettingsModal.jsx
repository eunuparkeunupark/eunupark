import { X } from 'lucide-react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'

function pillClass(active) {
  return `flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    active ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
  }`
}

function ToggleRow({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-purple-600' : 'bg-gray-300'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

// One shared panel (opened from the clock tile's gear, the search bar
// tile's gear, or the toolbar's gear) covering every widget-level setting:
// show/hide toggles for both, plus the clock's own font/time-format
// controls. Reachable even when a widget is currently hidden, since that's
// the only way to turn it back on.
function WidgetSettingsModal({ clockItem, searchItem, onUpdateClock, onUpdateSearch, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">위젯 설정</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-5">
          {clockItem && (
            <div className="flex flex-col gap-4 rounded-xl bg-gray-50 p-4">
              <ToggleRow
                label="시계 표시"
                checked={clockItem.visible ?? true}
                onChange={(checked) => onUpdateClock({ visible: checked })}
              />

              {(clockItem.visible ?? true) && (
                <div className="flex flex-col gap-4 border-t border-gray-200 pt-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-gray-700">폰트</span>
                    <select
                      value={clockItem.fontFamily ?? 'default'}
                      onChange={(event) => onUpdateClock({ fontFamily: event.target.value })}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200"
                    >
                      {CLOCK_FONTS.map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-gray-700">시간 표기</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateClock({ hour12: false })}
                        className={pillClass(!clockItem.hour12)}
                      >
                        24시간
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateClock({ hour12: true })}
                        className={pillClass(Boolean(clockItem.hour12))}
                      >
                        12시간 (AM/PM)
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={clockItem.showSeconds ?? true}
                      onChange={(event) => onUpdateClock({ showSeconds: event.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                    />
                    초 표시
                  </label>

                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={clockItem.showDate ?? true}
                      onChange={(event) => onUpdateClock({ showDate: event.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                    />
                    날짜 표시
                  </label>
                </div>
              )}
            </div>
          )}

          {searchItem && (
            <div className="rounded-xl bg-gray-50 p-4">
              <ToggleRow
                label="검색창 표시"
                checked={searchItem.visible ?? true}
                onChange={(checked) => onUpdateSearch({ visible: checked })}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-1 rounded-lg bg-purple-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-700"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  )
}

export default WidgetSettingsModal
