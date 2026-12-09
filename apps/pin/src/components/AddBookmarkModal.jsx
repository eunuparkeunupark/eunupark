import { useState } from 'react'
import { ChevronLeft, Clock3, LayoutGrid, Link2, Search } from 'lucide-react'
import Modal from './Modal'
import { useLanguage } from '../i18n/LanguageContext'
import { epIconUrl, useEpServices } from '../hooks/useEpServices'

const sameUrl = (a, b) => (a || '').replace(/\/+$/, '').toLowerCase() === (b || '').replace(/\/+$/, '').toLowerCase()

// + button: Icon or Widget → (Icon) Link or EP service.
function AddBookmarkModal({ isOpen, onClose, onAdd, bookmarks, onShowWidget }) {
  const { t } = useLanguage()
  const [step, setStep] = useState('pick') // pick | icon | widget
  const [source, setSource] = useState('link') // link | ep
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const { services, loading } = useEpServices(isOpen && step === 'icon' && source === 'ep')

  if (!isOpen) return null

  const handleClose = () => {
    setStep('pick')
    setSource('link')
    setName('')
    setUrl('')
    onClose()
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedUrl = url.trim()
    if (!trimmedName || !trimmedUrl) return
    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`
    onAdd({ name: trimmedName, url: normalizedUrl })
    handleClose()
  }

  const addService = (service) => {
    onAdd({ name: service.name, url: service.url, icon: epIconUrl(service.url) })
    handleClose()
  }

  const widgets = [
    { type: 'clock', label: t.widgetClock, Icon: Clock3 },
    { type: 'search', label: t.widgetSearch, Icon: Search },
  ].map((widget) => {
    const item = bookmarks.find((bookmark) => bookmark.type === widget.type)
    return { ...widget, item, added: item ? item.visible !== false : false }
  })

  const title = step === 'icon' ? t.addIcon : step === 'widget' ? t.addWidget : t.addTitle

  return (
    <Modal title={title} onClose={handleClose}>
      <div className="pin-modal-body">
        {step !== 'pick' && (
          <button type="button" className="pin-back" onClick={() => setStep('pick')}>
            <ChevronLeft size={16} />
            {t.back}
          </button>
        )}

        {step === 'pick' && (
          <div className="pin-choice-grid">
            <button type="button" className="pin-choice" onClick={() => setStep('icon')}>
              <LayoutGrid size={22} />
              <span>{t.icon}</span>
            </button>
            <button type="button" className="pin-choice" onClick={() => setStep('widget')}>
              <Clock3 size={22} />
              <span>{t.widget}</span>
            </button>
          </div>
        )}

        {step === 'icon' && (
          <>
            <div className="w-seg pin-seg">
              <button type="button" aria-pressed={source === 'link'} onClick={() => setSource('link')}>
                <Link2 size={14} />
                {t.sourceLink}
              </button>
              <button type="button" aria-pressed={source === 'ep'} onClick={() => setSource('ep')}>
                EP
              </button>
            </div>

            {source === 'link' ? (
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
                <button type="submit" className="w-btn w-primary pin-modal-action">
                  {t.add}
                </button>
              </form>
            ) : loading ? (
              <div className="pin-empty">
                <span className="w-spin" />
              </div>
            ) : (
              <div className="pin-ep-list">
                {services.map((service) => {
                  const added = bookmarks.some((bookmark) => bookmark.type === 'bookmark' && sameUrl(bookmark.url, service.url))
                  return (
                    <button
                      key={service.url}
                      type="button"
                      className="pin-ep-item"
                      disabled={added}
                      onClick={() => addService(service)}
                    >
                      <img
                        src={epIconUrl(service.url)}
                        alt=""
                        onError={(event) => {
                          // No icon reachable: a plain tile in the service's color.
                          event.currentTarget.replaceWith(
                            Object.assign(document.createElement('span'), {
                              className: 'pin-widget-icon pin-ep-fallback',
                              textContent: service.name.charAt(0),
                              style: `background:${service.color || '#8a8e96'}`,
                            }),
                          )
                        }}
                      />
                      <span className="pin-ep-name">{service.name}</span>
                      <span className="pin-ep-host">{service.url.replace('https://', '')}</span>
                      {added && <span className="pin-ep-added">{t.added}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}

        {step === 'widget' && (
          <div className="pin-ep-list">
            {widgets.map(({ type, label, Icon, item, added }) => (
              <button
                key={type}
                type="button"
                className="pin-ep-item"
                disabled={added || !item}
                onClick={() => {
                  onShowWidget(item.id)
                  handleClose()
                }}
              >
                <span className="pin-widget-icon">
                  <Icon size={20} />
                </span>
                <span className="pin-ep-name">{label}</span>
                {added && <span className="pin-ep-added">{t.added}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

export default AddBookmarkModal
