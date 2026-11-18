import { useLocale } from '../i18n/LocaleContext'
import { whySnippet } from '../data/trendPreview'

const FLAME_PATH =
  'M55 4c-6 17-24 24-24 45 0 8 3 13 6 17-9-2-13-9-13-18-11 10-18 24-18 39 0 27 22 47 49 47s49-20 49-47c0-31-24-53-49-83z'

/**
 * 트렌드 리스트의 한 행. 1~3위는 불꽃 배지, 4위 이하는 pill 안쪽 원형 배지.
 * 순위 숫자는 Inter. Google Trending Now API가 실제 증가율(%) 데이터를
 * 제공하지 않아(모든 항목이 동일한 상수 1000을 반환) delta 표시는 뺐다.
 * hover 시 배지가 살짝 팝(pop)되고, Circle 뷰와 같은 "왜 핫한지" 미니 미리보기가 뜬다.
 */
function TrendRow({ trend, onSelect }) {
  const { t } = useLocale()
  const { rank, keyword } = trend
  const isTop3 = rank <= 3
  const snippet = whySnippet(trend)

  return (
    <li className="group relative list-none">
      <button
        type="button"
        onClick={() => onSelect(trend)}
        className="relative block h-10 w-full bg-transparent text-left sm:h-[76px]"
      >
        {/* 1. pill */}
        <span
          className="absolute inset-0 rounded-full bg-wh-surface shadow-wh-pill-lg transition-shadow duration-150 group-hover:shadow-wh-pill-lg-hover"
          aria-hidden="true"
        />

        {/* 2. term */}
        <span className="absolute top-0 right-2.5 bottom-0 left-[42px] flex items-center sm:right-[22px] sm:left-[86px]">
          <span className="truncate text-[12.5px] font-medium tracking-[-0.02em] text-wh-text sm:text-[22.5px] sm:tracking-[-0.015em]">
            {keyword}
          </span>
        </span>

        {/* 3. rank badge — hover 시 살짝 튀어오르듯 팝 */}
        <span
          className="absolute top-1/2 left-0 h-[38px] w-[38px] -translate-y-1/2 transition-transform duration-300
            [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-[1.16] sm:h-[78px] sm:w-[78px]"
          aria-hidden="true"
        >
          {isTop3 ? (
            <>
              <span className="absolute -top-2.5 -left-px h-[49px] w-[39px] sm:-top-6 sm:-left-0.5 sm:h-[102px] sm:w-[81px]">
                <svg
                  viewBox="0 0 110 138"
                  className="h-full w-full [animation:wh-flicker_2.8s_ease-in-out_infinite] [filter:drop-shadow(0_4px_8px_rgba(0,0,0,0.20))] [transform-origin:50%_100%]"
                >
                  <path d={FLAME_PATH} fill="#d9523b" />
                </svg>
              </span>
              {/* 4~10위 숫자와 똑같이, 배지 칸 자체를 flex로 정중앙 정렬 —
                  불꽃 SVG는 칸보다 위로 삐져나오게 그려지지만 숫자는 다른 순위와
                  같은 기준선(칸 중앙)에 맞춘다. */}
              <span className="absolute inset-0 flex items-center justify-center font-sans text-[14px] font-semibold text-white [font-variant-numeric:tabular-nums] sm:text-[28px]">
                {rank}
              </span>
            </>
          ) : (
            <span className="absolute inset-[3px] rounded-full bg-wh-segment shadow-[inset_0_1px_3px_rgba(16,18,24,0.11)] sm:inset-[7px]">
              <span className="flex h-full w-full items-center justify-center font-sans text-[14px] font-semibold text-wh-text-strong [font-variant-numeric:tabular-nums] sm:text-[28px]">
                {rank}
              </span>
            </span>
          )}
        </span>
      </button>

      {/* hover mini-preview: Circle 뷰와 같은 "왜 핫한지" 한 줄 + 바로가기 */}
      <div
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-56 -translate-x-1/2 scale-95 opacity-0 sm:block
          transition-all duration-150 ease-out
          group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100
          group-focus-within:pointer-events-auto group-focus-within:scale-100 group-focus-within:opacity-100"
      >
        <div className="rounded-xl bg-neutral-900/95 p-2.5 text-left shadow-xl">
          <p className="line-clamp-2 text-[11px] leading-snug text-white/90">
            {snippet || t('circleWhyFallback')}
          </p>
          <button
            type="button"
            onClick={() => onSelect(trend)}
            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-neutral-900 transition-colors hover:bg-neutral-100"
          >
            {t('viewTrendCta')}
          </button>
        </div>
        <div className="mx-auto -mt-1 h-2 w-2 rotate-45 bg-neutral-900/95" />
      </div>
    </li>
  )
}

export default TrendRow
