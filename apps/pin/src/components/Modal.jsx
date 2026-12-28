import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

// 공통 모달 껍데기: 흰 패널 + 옅은 배경 (invest dialog 규격과 같음)
function Modal({ title, onClose, children }) {
  const { t } = useLanguage()

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="pin-backdrop" onClick={onClose}>
      <div
        className="pin-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pin-modal-head">
          <h2>{title}</h2>
          <button type="button" className="pin-modal-close" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default Modal
