import { useLocale } from '../i18n/LocaleContext'

/**
 * 로그인 다이얼로그. 디자인 목업은 이메일 입력 + continue 버튼을 그리지만,
 * 이 프로젝트엔 이메일/비밀번호 백엔드가 없어 실제로 존재하는 유일한 로그인
 * 수단(Google 팝업 로그인)을 같은 스타일의 solid-red 버튼으로 연결한다.
 */
function LoginDialog({ open, onClose, onSignIn, busy, error }) {
  const { t } = useLocale()

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[rgba(20,18,16,0.3)] p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[352px] animate-[wh-rise_0.22s_ease_both] rounded-[26px] bg-wh-surface px-[26px] pt-7 pb-[22px] shadow-wh-dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="m-0 text-center font-serif text-[33px] font-bold tracking-[-0.03em] text-wh-text">
          WhyHot<span className="text-wh-red">?</span>
        </p>
        <p className="mt-2 text-center text-[13px] leading-[1.7] text-wh-muted">
          {t('loginBlurb')}
        </p>

        <button
          type="button"
          disabled={busy}
          onClick={onSignIn}
          className="mt-5 flex h-[42px] w-full items-center justify-center rounded-full bg-wh-red text-sm font-semibold text-white
            transition-colors duration-150 hover:bg-wh-red-pressed disabled:opacity-60"
        >
          {busy ? t('signingIn') : t('signInGoogle')}
        </button>
        {error && <p className="mt-2 text-center text-xs text-wh-red">{error}</p>}

        <div className="mt-5 border-t border-black/[0.09] pt-[18px]">
          <div className="flex items-center justify-between">
            <span className="font-serif text-[18.5px] text-wh-text">{t('premiumHeading')}</span>
            <span className="inline-flex h-[22px] items-center rounded-full bg-wh-chip-alt px-2.5 text-[10px] font-medium tracking-[0.08em] text-wh-faint-4 uppercase">
              {t('promoSoon')}
            </span>
          </div>
          <ul className="m-0 mt-2.5 list-disc space-y-1 pl-4 text-[12.5px] leading-[1.9] text-wh-muted">
            <li>{t('promoLeftLine')}</li>
            <li>{t('promoRightLine')}</li>
          </ul>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-[12.5px] text-wh-faint-3 transition-colors hover:text-wh-text"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default LoginDialog
