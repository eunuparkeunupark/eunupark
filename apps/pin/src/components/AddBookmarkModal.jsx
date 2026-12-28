import { useState } from 'react'
import Modal from './Modal'
import { useLanguage } from '../i18n/LanguageContext'

function AddBookmarkModal({ isOpen, onClose, onAdd }) {
  const { t } = useLanguage()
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

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`

    onAdd({ name: trimmedName, url: normalizedUrl })
    resetForm()
  }

  return (
    <Modal title={t.addBookmarkTitle} onClose={handleClose}>
        <form onSubmit={handleSubmit} className="pin-modal-body">
          <div className="pin-row-stack">
            <label htmlFor="bookmark-name" className="pin-label">
              {t.name}
            </label>
            <input
              id="bookmark-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t.namePlaceholder}
              autoFocus
              required
              className="w-input pin-field"
            />
          </div>

          <div className="pin-row-stack">
            <label htmlFor="bookmark-url" className="pin-label">
              {t.link}
            </label>
            <input
              id="bookmark-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={t.linkPlaceholder}
              required
              className="w-input pin-field"
            />
          </div>

          <button
            type="submit"
            className="w-btn w-primary pin-modal-action"
          >
            {t.add}
          </button>
        </form>
    </Modal>
  )
}

export default AddBookmarkModal
