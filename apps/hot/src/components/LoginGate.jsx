import { useAuth } from '../auth/AuthContext'
import { t } from '../wae/wae-lang.js'

/** 로그인 전 화면(공통 규격). 인증 확인 중에는 로고만 보인다. */
function LoginGate() {
  const { loading, signIn } = useAuth()
  return (
    <div className="w-gate">
      <span className="w-logo w-why w-logo-gate" aria-label="WhyHot">
        <span className="w-logo-why">Why</span>
        <span className="w-logo-name">Hot</span>
      </span>
      {!loading && (
        <button type="button" className="w-btn w-lg" onClick={() => signIn().catch(() => {})}>
          {t('login')}
        </button>
      )}
    </div>
  )
}

export default LoginGate
