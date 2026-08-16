const FLAME_PATH =
  'M55 4c-6 17-24 24-24 45 0 8 3 13 6 17-9-2-13-9-13-18-11 10-18 24-18 39 0 27 22 47 49 47s49-20 49-47c0-31-24-53-49-83z'

/**
 * 트렌드 리스트의 한 행. 1~3위는 불꽃 배지, 4위 이하는 pill 안쪽 원형 배지.
 * 순위 숫자는 Inter. Google Trending Now API가 실제 증가율(%) 데이터를
 * 제공하지 않아(모든 항목이 동일한 상수 1000을 반환) delta 표시는 뺐다.
 */
function TrendRow({ trend, onSelect }) {
  const { rank, keyword } = trend
  const isTop3 = rank <= 3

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

        {/* 2. term */}
        <span className="absolute top-0 right-[22px] bottom-0 left-[86px] flex items-center">
          <span className="truncate text-[22.5px] font-medium tracking-[-0.015em] text-wh-text">
            {keyword}
          </span>
        </span>

        {/* 3. rank badge */}
        <span className="absolute top-1/2 left-0 h-[78px] w-[78px] -translate-y-1/2" aria-hidden="true">
          {isTop3 ? (
            <>
              <span className="absolute -top-6 -left-0.5 h-[102px] w-[81px]">
                <svg
                  viewBox="0 0 110 138"
                  className="h-full w-full [animation:wh-flicker_2.8s_ease-in-out_infinite] [filter:drop-shadow(0_4px_8px_rgba(0,0,0,0.20))] [transform-origin:50%_100%]"
                >
                  <path d={FLAME_PATH} fill="#e4232a" />
                </svg>
              </span>
              {/* 4~10위 숫자와 똑같이, 78x78 배지 칸 자체를 flex로 정중앙 정렬 —
                  불꽃 SVG는 칸보다 위로 삐져나오게 그려지지만 숫자는 다른 순위와
                  같은 기준선(칸 중앙)에 맞춘다. */}
              <span className="absolute inset-0 flex items-center justify-center font-sans text-[28px] font-semibold text-white [font-variant-numeric:tabular-nums]">
                {rank}
              </span>
            </>
          ) : (
            <span className="absolute inset-[7px] rounded-full bg-wh-segment shadow-[inset_0_1px_3px_rgba(28,22,16,0.11)]">
              <span className="flex h-full w-full items-center justify-center font-sans text-[28px] font-semibold text-wh-text-strong [font-variant-numeric:tabular-nums]">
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
