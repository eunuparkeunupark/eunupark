export default function Logo({ size = 'lg', onClick }: { size?: 'lg' | 'sm'; onClick?: () => void }) {
  return (
    <div className={`logo logo-${size}`} onClick={onClick} role={onClick ? 'button' : undefined}>
      <img src="/logo.png" alt="WhyStudy" draggable={false} />
    </div>
  )
}
