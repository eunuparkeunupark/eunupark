/**
 * WhyHot 로고(공통 규격: Outfit 700 텍스트). variant="hero" 는 첫 화면 가운데 대형, 기본은 헤더 왼쪽 위.
 */
function Logo({ variant = 'header', onClick }) {
  const inner = (
    <>
      <span className="w-logo-why">Why</span>
      <span className="w-logo-name">Hot</span>
    </>
  )
  if (variant === 'hero') {
    return (
      <h1 className="m-0 flex w-full items-center justify-center px-2 py-4 sm:py-8">
        <span className="w-logo w-why w-logo-lg" aria-label="WhyHot">{inner}</span>
      </h1>
    )
  }
  return (
    <button type="button" onClick={onClick} className="w-logo w-why" aria-label="WhyHot">
      {inner}
    </button>
  )
}

export default Logo
