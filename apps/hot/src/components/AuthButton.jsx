import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import LoginDialog from './LoginDialog'

/**
 * 홈 상단 Login pill / 프로필·로그아웃. Firebase 미설정 시 렌더하지 않음.
 */
function AuthButton() {
  const { user, loading, configured, signIn, signOut } = useAuth()
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  if (!configured) return null

  const handleSignIn = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn()
      setDialogOpen(false)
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
      <div className="flex h-[38px] items-center justify-end">
        <span className="text-xs text-wh-faint">…</span>
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="flex h-9 items-center rounded-full bg-wh-surface px-3 text-[12.5px] font-medium whitespace-nowrap
            text-wh-text shadow-wh-pill transition-shadow duration-150 hover:shadow-wh-pill-hover
            sm:h-[38px] sm:px-[22px] sm:text-[15px]"
          aria-label={t('signInGoogle')}
        >
          <span className="sm:hidden">{t('signInShort')}</span>
          <span className="hidden sm:inline">{t('signInGoogle')}</span>
        </button>
        <LoginDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          onSignIn={handleSignIn}
          busy={busy}
          error={error}
        />
      </>
    )
  }

  const name = user.displayName || user.email || t('account')
  const photo = user.photoURL

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex h-9 items-center gap-1.5 rounded-full bg-wh-surface pr-2.5 pl-1.5 shadow-wh-pill sm:h-[38px] sm:gap-2 sm:pr-3">
        {photo ? (
          <img src={photo} alt="" className="h-7 w-7 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-wh-segment text-xs font-semibold text-wh-text">
            {name.slice(0, 1)}
          </span>
        )}
        <span className="hidden max-w-[8rem] truncate text-sm text-wh-text sm:inline sm:max-w-[12rem]">{name}</span>
        <button
          type="button"
          disabled={busy}
          onClick={handleSignOut}
          className="text-xs font-medium text-wh-muted transition-colors hover:text-wh-text disabled:opacity-50"
        >
          {t('signOut')}
        </button>
      </div>
      {error && <p className="max-w-[16rem] text-right text-xs text-wh-bad-ink">{error}</p>}
    </div>
  )
}

export default AuthButton
