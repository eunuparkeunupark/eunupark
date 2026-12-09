import { useEffect, useState } from 'react'
import Modal from './Modal'
import { useLanguage } from '../i18n/LanguageContext'

function EditBookmarkModal({ item, onClose, onSave }) {
  const { t } = useLanguage()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')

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
    <Modal title={t.editBookmarkTitle} onClose={onClose}>
        <form onSubmit={handleSubmit} className="pin-modal-body">
          <div className="pin-row-stack">
            <label htmlFor="edit-bookmark-name" className="pin-label">
              {t.name}
            </label>
            <input
              id="edit-bookmark-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
              className="w-input pin-field"
            />
          </div>

          <div className="pin-row-stack">
            <label htmlFor="edit-bookmark-url" className="pin-label">
              {t.link}
            </label>
            <input
              id="edit-bookmark-url"
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              required
              className="w-input pin-field"
            />
          </div>

          <button
            type="submit"
            className="w-btn w-primary pin-modal-action"
          >
            {t.save}
          </button>
        </form>
    </Modal>
  )
}

export default EditBookmarkModal
