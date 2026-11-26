import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'

/** 오른쪽 위 프로필(공통 규격 wae.css). 누르면 Sign out. 이름은 보이지 않는다. */
function ProfileMenu() {
  const { user, signOut } = useAuth()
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
      <button type="button" className="w-avatar" aria-label="Account" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {user.photoURL && !broken ? (
          <img src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        ) : (
          initial
        )}
      </button>
      {open && (
        <div className="w-menu" role="menu">
          <a role="menuitem" href="https://why.eunupark.com/settings">Settings</a>
          <button type="button" role="menuitem" data-signout="" onClick={() => { setOpen(false); signOut().catch(() => {}) }}>
            Sign out
          </button>
          {window.__waeUser && window.__waeUser.admin && (
            <a role="menuitem" className="w-admin" href="https://why.eunupark.com/admin">Admin</a>
          )}
        </div>
      )}
    </div>
  )
}

export default ProfileMenu
