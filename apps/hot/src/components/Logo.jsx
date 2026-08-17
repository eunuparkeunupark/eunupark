/**
 * WHYHOT? 워드마크. compact=상세 페이지용 (42px), 기본=홈 (90px).
 */
function Logo({ compact = false, onClick }) {
  return (
    <h1
      className={`m-0 flex w-full items-baseline justify-center px-2 ${
        compact ? 'py-3.5' : 'py-2 sm:py-6'
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={`font-serif font-bold tracking-[-0.03em] text-wh-text drop-shadow-[0_3px_2px_rgba(20,17,14,0.3)] ${
          compact ? 'text-[32px] sm:text-[42px]' : 'text-[38px] sm:text-[72px] md:text-[90px]'
        } ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      >
        WhyHot<span className="font-bold text-wh-red">?</span>
      </button>
    </h1>
  )
}

export default Logo
