import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width={18} height={18} aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6 29.6 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.2-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.5 15.9 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6 29.6 4 24 4c-7.4 0-13.8 4-17.3 9.9z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.5 0 10.5-2.1 14.3-5.6l-6.6-5.4C29.6 34.7 26.9 36 24 36c-5.3 0-9.7-3.4-11.3-8l-6.6 5.1C9.8 39.9 16.3 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4-4 5.4l6.6 5.4C41.7 35.9 44 30.5 44 24c0-1.2-.1-2.3-.4-3.5z"
      />
    </svg>
  )
}

function GoogleLoginButton({ user, onLogin, onLogout }) {
  const { t } = useLanguage()
  // Touch devices don't have hover - tapping the avatar toggles the chip open.
  const [touchOpen, setTouchOpen] = useState(false)

  if (!user) {
    return (
      <button
        type="button"
        onClick={onLogin}
        className="flex h-9 items-center gap-1.5 rounded-full bg-white/90 px-2.5 text-xs font-medium text-gray-800 shadow-sm transition-colors hover:bg-white sm:h-11 sm:gap-2 sm:px-4 sm:text-sm"
      >
        <GoogleIcon />
        <span className="truncate">{t.signInWithGoogle}</span>
      </button>
    )
  }

  const displayName = user.displayName ?? user.email ?? ''

  return (
    <div
      className="group/profile relative"
      onMouseLeave={() => setTouchOpen(false)}
    >
      <div
        className={`flex h-9 items-center overflow-hidden rounded-full bg-white/15 text-white shadow-sm backdrop-blur-md transition-[max-width,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-11 ${
          touchOpen
            ? 'max-w-[14rem] bg-white/25 py-0 pl-1 pr-1.5'
            : 'max-w-9 px-0 sm:max-w-11 group-hover/profile:max-w-[14rem] group-hover/profile:bg-white/25 group-hover/profile:pl-1 group-hover/profile:pr-1.5'
        }`}
      >
        <button
          type="button"
          aria-expanded={touchOpen}
          aria-label={displayName || t.signOut}
          onClick={() => setTouchOpen((open) => !open)}
          className="flex h-9 w-9 shrink-0 items-center justify-center sm:h-11 sm:w-11"
        >
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover ring-2 ring-white/30 sm:h-9 sm:w-9"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/25 text-xs font-semibold ring-2 ring-white/30 sm:h-9 sm:w-9 sm:text-sm">
              {displayName.charAt(0).toUpperCase() || '?'}
            </span>
          )}
        </button>

        <div
          className={`flex min-w-0 items-center gap-1 overflow-hidden transition-[opacity,transform,max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            touchOpen
              ? 'max-w-[10rem] translate-x-0 opacity-100'
              : 'max-w-0 -translate-x-1 opacity-0 group-hover/profile:max-w-[10rem] group-hover/profile:translate-x-0 group-hover/profile:opacity-100'
          }`}
        >
          <span className="ml-1 max-w-[7rem] truncate text-sm font-medium whitespace-nowrap">
            {displayName}
          </span>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onLogout()
            }}
            aria-label={t.signOut}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/20 hover:text-white"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

export default GoogleLoginButton
