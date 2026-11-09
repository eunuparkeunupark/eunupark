export default function Logo({ size = 'lg', onClick }: { size?: 'lg' | 'sm'; onClick?: () => void }) {
  return (
    <div className={`logo logo-${size}`} onClick={onClick} role={onClick ? 'button' : undefined}>
      <span className="logo-text">WhyStudy</span>
      <span className="logo-mark" aria-hidden><span /></span>
    </div>
  )
}
