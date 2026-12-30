/**
 * 세그먼트 그룹 셸. TimeRange/AgeBand/Gender 셀렉터가 공유한다.
 * 하나의 흰 pill 안에 세그먼트 버튼들이 들어간다 (개별 버튼이 아니라 그룹 자체가 pill).
 */
function PillSelector({ options, selectedCode, onChange, getLabel, ariaLabel }) {
  return (
    <div
      className="w-slide flex min-h-9 flex-nowrap items-center justify-start gap-0.5 overflow-x-auto rounded-full bg-wh-surface px-[5px] py-0.5 shadow-wh-pill
        [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden
        sm:min-h-[42px] sm:flex-wrap sm:justify-center sm:overflow-visible sm:py-1"
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const isSelected = String(option.code) === String(selectedCode)
        return (
          <button
            key={option.code}
            type="button"
            onClick={() => onChange(option.code)}
            className={`flex h-8 min-w-[37px] shrink-0 items-center justify-center rounded-full px-[13px] text-[15px] font-medium
              whitespace-nowrap [font-variant-numeric:tabular-nums] transition-colors duration-150
              ${
                isSelected
                  ? 'on bg-wh-segment text-wh-text shadow-[inset_0_1px_3px_rgba(16,18,24,0.10)]'
                  : 'text-wh-muted'
              }`}
          >
            {getLabel(option)}
          </button>
        )
      })}
    </div>
  )
}

export default PillSelector
