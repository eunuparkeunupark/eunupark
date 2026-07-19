/**
 * 트렌드 리스트의 한 행.
 */
function TrendRow({ trend, onSelect }) {
  const { rank, keyword } = trend
  const isTop3 = rank <= 3

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(trend)}
        className="group flex w-full items-center gap-4 rounded-2xl border border-transparent px-2 py-3.5 text-left
          transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-200 hover:bg-white
          hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.1)] sm:gap-5 sm:px-3 sm:py-4"
      >
        <span
          className={`w-9 shrink-0 text-right text-3xl font-bold leading-none tabular-nums sm:w-11 sm:text-4xl ${
            isTop3 ? 'text-red-500' : 'text-neutral-400'
          }`}
        >
          {rank}
        </span>
        <span className="truncate text-xl font-semibold leading-snug text-neutral-900 sm:text-2xl">
          {keyword}
        </span>
      </button>
    </li>
  )
}

export default TrendRow
