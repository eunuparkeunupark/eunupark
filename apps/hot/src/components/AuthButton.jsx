import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

function AuthButton() {
  const { user, loading, error, configured, signInWithGoogle, signOut, clearError } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return undefined

    const onPointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen])

  if (loading) {
    return (
      <div
        className="h-9 w-9 animate-pulse rounded-full bg-neutral-200/80"
        aria-hidden="true"
      />
    )
  }

  if (!configured) {
    return null
  }

  if (!user) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={signInWithGoogle}
          className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-3.5 py-2 text-sm font-semibold text-neutral-700 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
        >
          <GoogleIcon />
          Google로 로그인
        </button>
        {error && (
          <p className="max-w-[14rem] text-right text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  const displayName = user.displayName || user.email || '계정'
  const photoURL = user.photoURL

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => {
          clearError()
          setMenuOpen((open) => !open)
        }}
        className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white py-1 pl-1 pr-3 text-sm font-semibold text-neutral-700 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-900 hover:text-neutral-900"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        {photoURL ? (
          <img
            src={photoURL}
            alt=""
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-900 text-xs font-bold text-white">
            {displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="max-w-[7rem] truncate sm:max-w-[10rem]">{displayName}</span>
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 min-w-[10rem] overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-lg animate-fade-in"
        >
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setMenuOpen(false)
              await signOut()
            }}
            className="block w-full px-4 py-2.5 text-left text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-900"
          >
            로그아웃
          </button>
        </div>
      )}

      {error && (
        <p className="absolute right-0 top-full mt-1 max-w-[14rem] text-right text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export default AuthButton
