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
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">새 북마크 추가</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="닫기"
            className="rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bookmark-name" className="text-sm font-medium text-gray-700">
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
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="bookmark-url" className="text-sm font-medium text-gray-700">
              Link
            </label>
            <input
              id="bookmark-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="예: naver.com"
              required
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200"
            />
          </div>

          <button
            type="submit"
            className="mt-2 rounded-lg bg-purple-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-700"
          >
            추가
          </button>
        </form>
      </div>
    </div>
  )
}

export default AddBookmarkModal
