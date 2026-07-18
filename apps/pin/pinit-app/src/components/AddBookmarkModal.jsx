import { useState } from 'react'
import { X } from 'lucide-react'

function AddBookmarkModal({ isOpen, onClose, onAdd }) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')

  if (!isOpen) return null

  const resetForm = () => {
    setName('')
    setUrl('')
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const handleSubmit = (event) => {
    event.preventDefault()

    const trimmedName = name.trim()
    const trimmedUrl = url.trim()
    if (!trimmedName || !trimmedUrl) return

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`

    onAdd({ name: trimmedName, url: normalizedUrl })
    resetForm()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        style={{ boxShadow: '0 8px 28px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.06)' }}
        className="w-full max-w-sm rounded-3xl bg-white p-6 ring-1 ring-black/5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold text-neutral-800">새 북마크 추가</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="닫기"
            className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bookmark-name" className="text-sm font-medium text-neutral-600">
              Name
            </label>
            <input
              id="bookmark-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="예: Naver"
              autoFocus
              required
              className="rounded-xl border border-neutral-200 bg-[#F2F2F7] px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-300 focus:bg-white focus:ring-2 focus:ring-neutral-200"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="bookmark-url" className="text-sm font-medium text-neutral-600">
              Link
            </label>
            <input
              id="bookmark-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="예: naver.com"
              required
              className="rounded-xl border border-neutral-200 bg-[#F2F2F7] px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-300 focus:bg-white focus:ring-2 focus:ring-neutral-200"
            />
          </div>

          <button
            type="submit"
            className="mt-2 rounded-xl bg-[#636366] py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#48484A]"
          >
            추가
          </button>
        </form>
      </div>
    </div>
  )
}

export default AddBookmarkModal
