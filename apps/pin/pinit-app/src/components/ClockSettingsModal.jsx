import { X } from 'lucide-react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'

function pillClass(active) {
  return `flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    active ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
  }`
}

// Every control here applies immediately via onSave (no separate "저장"
// step) since there's nothing to validate - just live style/format toggles.
function ClockSettingsModal({ item, onClose, onSave }) {
  if (!item) return null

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
          <h2 className="text-lg font-semibold text-gray-900">시계 설정</h2>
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
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-gray-700">폰트</span>
            <select
              value={item.fontFamily ?? 'default'}
              onChange={(event) => onSave({ fontFamily: event.target.value })}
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
              <button type="button" onClick={() => onSave({ hour12: false })} className={pillClass(!item.hour12)}>
                24시간
              </button>
              <button type="button" onClick={() => onSave({ hour12: true })} className={pillClass(Boolean(item.hour12))}>
                12시간 (AM/PM)
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              checked={item.showSeconds ?? true}
              onChange={(event) => onSave({ showSeconds: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            초 표시
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              checked={item.showDate ?? true}
              onChange={(event) => onSave({ showDate: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            날짜 표시
          </label>

          <button
            type="button"
            onClick={onClose}
            className="mt-2 rounded-lg bg-purple-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-700"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  )
}

export default ClockSettingsModal
