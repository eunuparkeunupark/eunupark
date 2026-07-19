/**
 * 트렌드 리스트의 한 행(row)을 렌더링한다.
 * props의 `trend`는 { rank, keyword, traffic, newsContext } shape를 따른다.
 * 클릭 시 `onSelect(trend)`가 호출되어 상세 페이지로 전환된다.
 */
function TrendRow({ trend, onSelect }) {
  const { rank, keyword } = trend
  const isTop3 = rank <= 3

  return (
    <li className="break-inside-avoid">
      <button
        type="button"
        onClick={() => onSelect(trend)}
        className="group flex w-full items-center gap-5 rounded-2xl border border-transparent px-4 py-4 text-left
          transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-neutral-200 hover:bg-white
          hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.12)]"
      >
        <span
          className={`w-8 shrink-0 text-right text-xl font-bold tabular-nums ${
            isTop3 ? 'text-red-500' : 'text-neutral-400'
          }`}
        >
          {rank}
        </span>
        <span className="truncate text-lg font-medium text-neutral-900 sm:text-xl">
          {keyword}
        </span>
      </button>
    </li>
  )
}

export default TrendRow
