import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

// Same look-and-feel as AddBookmarkModal, but pre-filled from an existing
// bookmark and saving a patch instead of appending a new item.
function EditBookmarkModal({ item, onClose, onSave }) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')

  // Re-sync the draft whenever a different bookmark is opened for editing.
  useEffect(() => {
    if (item) {
      setName(item.name)
      setUrl(item.url)
    }
  }, [item])

  if (!item) return null

  const handleSubmit = (event) => {
    event.preventDefault()

    const trimmedName = name.trim()
    const trimmedUrl = url.trim()
    if (!trimmedName || !trimmedUrl) return

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`

    onSave({ name: trimmedName, url: normalizedUrl })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        style={{ boxShadow: '0 8px 28px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.06)' }}
        className="w-full max-w-sm rounded-3xl bg-white p-6 ring-1 ring-black/5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold text-neutral-800">북마크 편집</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-bookmark-name" className="text-sm font-medium text-neutral-600">
              Name
            </label>
            <input
              id="edit-bookmark-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
              className="rounded-xl border border-neutral-200 bg-[#F2F2F7] px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-300 focus:bg-white focus:ring-2 focus:ring-neutral-200"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-bookmark-url" className="text-sm font-medium text-neutral-600">
              Link
            </label>
            <input
              id="edit-bookmark-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              required
              className="rounded-xl border border-neutral-200 bg-[#F2F2F7] px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-300 focus:bg-white focus:ring-2 focus:ring-neutral-200"
            />
          </div>

          <button
            type="submit"
            className="mt-2 rounded-xl bg-[#636366] py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#48484A]"
          >
            저장
          </button>
        </form>
      </div>
    </div>
  )
}

export default EditBookmarkModal
