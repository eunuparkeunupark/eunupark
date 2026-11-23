/** WhyStudy 로고: 공통 규격(wae.css .w-logo, Outfit 700). lg = 첫 화면/로그인 화면, sm = 헤더 왼쪽 위. */
export default function Logo({ size = 'lg', onClick }: { size?: 'lg' | 'sm'; onClick?: () => void }) {
  return (
    <div className={`logo w-logo ${size === 'lg' ? 'w-logo-lg' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} aria-label="WhyStudy">
      <span className="w-logo-why">Why</span><span className="w-logo-name">Study</span>
    </div>
  )
}
