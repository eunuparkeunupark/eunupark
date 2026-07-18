import { LogOut } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

// Minimal multi-color Google "G" mark, used on the sign-in button per
// Google's branding (text label + logo, no external image dependency).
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

  return (
    <div className="flex h-9 max-w-[9.5rem] items-center gap-1.5 rounded-full bg-white/15 px-1.5 text-white shadow-sm backdrop-blur-md sm:h-11 sm:max-w-none sm:gap-2 sm:px-2">
      {user.photoURL ? (
        <img
          src={user.photoURL}
          alt=""
          referrerPolicy="no-referrer"
          className="h-7 w-7 shrink-0 rounded-full object-cover sm:h-8 sm:w-8"
        />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs font-semibold sm:h-8 sm:w-8 sm:text-sm">
          {(user.displayName ?? user.email ?? '?').charAt(0).toUpperCase()}
        </span>
      )}

      <span className="hidden min-w-0 truncate text-sm font-medium sm:inline sm:max-w-[8rem]">
        {user.displayName ?? user.email}
      </span>

      <button
        type="button"
        onClick={onLogout}
        aria-label={t.signOut}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/20 hover:text-white"
      >
        <LogOut size={15} />
      </button>
    </div>
  )
}

export default GoogleLoginButton
