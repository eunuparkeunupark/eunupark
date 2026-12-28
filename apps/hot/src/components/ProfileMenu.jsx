import { useEffect, useRef, useState } from 'react'
import FsButton from './FsButton'
import { onWaeLang, t, waeLang } from '../wae/wae-lang.js'
import { useAuth } from '../auth/AuthContext'

// 공통 언어 설정(eunupark.com/settings)이 바뀌면 다시 그린다
function useWaeLang() {
  const [lang, setLang] = useState(waeLang())
  useEffect(() => onWaeLang(setLang), [])
  return lang
}

/** 오른쪽 위 프로필(공통 규격 wae.css). 누르면 Settings·Sign out. 이름은 보이지 않는다. */
function ProfileMenu() {
  const { user, signOut } = useAuth()
  useWaeLang()
  const [open, setOpen] = useState(false)
  const [broken, setBroken] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (!user) return null
  const initial = (user.displayName || user.email || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="w-profile" ref={ref}>
      <FsButton />
      <button type="button" className="w-avatar" aria-label="Account" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {user.photoURL && !broken ? (
          <img src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        ) : (
          initial
        )}
      </button>
      {open && (
        <div className="w-menu" role="menu">
          <a role="menuitem" href="https://eunupark.com/settings">{t('settings')}</a>
          <button type="button" role="menuitem" data-signout="" onClick={() => { setOpen(false); signOut().catch(() => {}) }}>
            {t('signOut')}
          </button>
          {window.__waeUser && window.__waeUser.admin && (
            <a role="menuitem" className="w-admin" href="https://admin.eunupark.com">{t('admin')}</a>
          )}
        </div>
      )}
    </div>
  )
}

export default ProfileMenu
