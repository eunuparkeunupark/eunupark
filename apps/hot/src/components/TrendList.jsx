import TrendRow from './TrendRow'

/**
 * 트렌드 1~10위.
 * 데스크톱: 가운데 정렬된 두 열(1~5 / 6~10), 열 간격은 과도하지 않게.
 */
function TrendList({ trends, onSelect }) {
  if (!trends || trends.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-6 py-14 text-center">
        <p className="text-base font-semibold text-neutral-900">표시할 검색어가 없어요</p>
        <p className="mt-1 text-sm text-neutral-500">
          잠시 후 다시 불러오거나 다른 지역을 선택해 보세요.
        </p>
      </div>
    )
  }

  const half = Math.ceil(trends.length / 2)
  const leftColumn = trends.slice(0, half)
  const rightColumn = trends.slice(half)

  return (
    <>
      <ul className="m-0 mx-auto w-full max-w-lg p-0 sm:hidden">
        {trends.map((trend) => (
          <TrendRow key={`${trend.rank}-${trend.keyword}`} trend={trend} onSelect={onSelect} />
        ))}
      </ul>
      <div className="mx-auto hidden w-full max-w-2xl justify-center gap-6 sm:flex md:gap-10">
        <ul className="m-0 min-w-0 flex-1 p-0">
          {leftColumn.map((trend) => (
            <TrendRow key={`${trend.rank}-${trend.keyword}`} trend={trend} onSelect={onSelect} />
          ))}
        </ul>
        <ul className="m-0 min-w-0 flex-1 p-0">
          {rightColumn.map((trend) => (
            <TrendRow key={`${trend.rank}-${trend.keyword}`} trend={trend} onSelect={onSelect} />
          ))}
        </ul>
      </div>
    </>
  )
}

export default TrendList
