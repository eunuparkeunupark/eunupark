import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 홈 상단 Google 로그인 / 프로필·로그아웃.
 * Firebase 미설정 시 렌더하지 않음.
 */
function AuthButton() {
  const { user, loading, configured, signIn, signOut } = useAuth()
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (!configured) return null

  const handleSignIn = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return
      }
      setError(err?.message || t('signInFailed'))
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    setBusy(true)
    setError(null)
    try {
      await signOut()
    } catch (err) {
      setError(err?.message || t('signOutFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-end">
        <span className="text-xs text-neutral-400">…</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          disabled={busy}
          onClick={handleSignIn}
          className="text-sm font-medium text-neutral-700 underline-offset-2 hover:underline disabled:opacity-50"
        >
          {busy ? t('signingIn') : t('signInGoogle')}
        </button>
        {error && <p className="max-w-[16rem] text-right text-xs text-red-600">{error}</p>}
      </div>
    )
  }

  const name = user.displayName || user.email || t('account')
  const photo = user.photoURL

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {photo ? (
          <img src={photo} alt="" className="h-7 w-7 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold text-neutral-600">
            {name.slice(0, 1)}
          </span>
        )}
        <span className="max-w-[8rem] truncate text-sm text-neutral-700 sm:max-w-[12rem]">{name}</span>
        <button
          type="button"
          disabled={busy}
          onClick={handleSignOut}
          className="text-xs font-medium text-neutral-500 underline-offset-2 hover:underline disabled:opacity-50"
        >
          {t('signOut')}
        </button>
      </div>
      {error && <p className="max-w-[16rem] text-right text-xs text-red-600">{error}</p>}
    </div>
  )
}

export default AuthButton
