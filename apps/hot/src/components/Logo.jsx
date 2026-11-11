/**
 * WhyHot 로고 이미지. compact=상세 페이지용(작게), 기본=홈(크게).
 */
function Logo({ compact = false, onClick }) {
  return (
    <h1
      className={`m-0 flex w-full items-center justify-center px-2 ${
        compact ? 'py-3.5' : 'py-2 sm:py-6'
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        aria-label="WhyHot"
        className={`block border-0 bg-transparent p-0 ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      >
        <img
          src="/Logo.png"
          alt="WhyHot"
          draggable={false}
          className={`block w-auto select-none ${
            compact ? 'h-[36px] sm:h-[48px]' : 'h-[52px] sm:h-[78px] md:h-[92px]'
          }`}
        />
      </button>
    </h1>
  )
}

export default Logo
