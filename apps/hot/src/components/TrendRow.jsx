const FLAME_PATH =
  'M55 4c-6 17-24 24-24 45 0 8 3 13 6 17-9-2-13-9-13-18-11 10-18 24-18 39 0 27 22 47 49 47s49-20 49-47c0-31-24-53-49-83z'

/**
 * 트렌드 리스트의 한 행. 1~3위는 불꽃 배지, 4위 이하는 pill 안쪽 원형 배지.
 */
function TrendRow({ trend, onSelect }) {
  const { rank, keyword, increasePercentage } = trend
  const isTop3 = rank <= 3
  const increase = Math.round(Number(increasePercentage) || 0)
  const delta = increase > 0 ? `+${increase}%` : null

  return (
    <li className="list-none">
      <button
        type="button"
        onClick={() => onSelect(trend)}
        className="group relative block h-[76px] w-full bg-transparent text-left"
      >
        {/* 1. pill */}
        <span
          className="absolute inset-0 rounded-full bg-wh-surface shadow-wh-pill-lg transition-shadow duration-150 group-hover:shadow-wh-pill-lg-hover"
          aria-hidden="true"
        />

        {/* 2. term + delta */}
        <span className="absolute top-0 right-[22px] bottom-0 left-[86px] flex items-center justify-between gap-3">
          <span className="truncate text-[22.5px] font-medium tracking-[-0.015em] text-wh-text">
            {keyword}
          </span>
          {delta && (
            <span
              className={`shrink-0 font-serif text-[12.5px] tracking-[0.04em] [font-variant-numeric:tabular-nums] ${
                isTop3 ? 'text-wh-red' : 'text-wh-delta'
              }`}
            >
              {delta}
            </span>
          )}
        </span>

        {/* 3. rank badge */}
        <span className="absolute top-1/2 left-0 h-[78px] w-[78px] -translate-y-1/2" aria-hidden="true">
          {isTop3 ? (
            <span className="absolute -top-6 -left-0.5 h-[102px] w-[81px]">
              <svg
                viewBox="0 0 110 138"
                className="h-full w-full [animation:wh-flicker_2.8s_ease-in-out_infinite] [filter:drop-shadow(0_4px_8px_rgba(0,0,0,0.20))] [transform-origin:50%_100%]"
              >
                <path d={FLAME_PATH} fill="#e4232a" />
              </svg>
              <span className="absolute inset-x-0 top-1 text-center font-serif text-[34px] font-normal text-white [font-variant-numeric:tabular-nums]">
                {rank}
              </span>
            </span>
          ) : (
            <span className="absolute inset-[7px] rounded-full bg-wh-segment shadow-[inset_0_1px_3px_rgba(28,22,16,0.11)]">
              <span className="flex h-full w-full items-center justify-center font-serif text-[32px] font-normal text-wh-text-strong [font-variant-numeric:tabular-nums]">
                {rank}
              </span>
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

export default TrendRow
