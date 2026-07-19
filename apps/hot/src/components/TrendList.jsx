import TrendRow from './TrendRow'

/**
 * 10개의 트렌드 항목을 좌/우 두 단으로 나누어 배치한다.
 * 왼쪽 단: 1~5위 (세로), 오른쪽 단: 6~10위 (세로)
 * 모바일에서는 한 단으로 합쳐 1~10위가 순서대로 세로로 읽힌다.
 * 각 항목 클릭 시 `onSelect(keyword)`가 호출되어 상세 페이지로 전환된다.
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
    <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
      <ul>
        {leftColumn.map((trend) => (
          <TrendRow key={trend.rank} trend={trend} onSelect={onSelect} />
        ))}
      </ul>
      <ul>
        {rightColumn.map((trend) => (
          <TrendRow key={trend.rank} trend={trend} onSelect={onSelect} />
        ))}
      </ul>
    </div>
  )
}

export default TrendList
