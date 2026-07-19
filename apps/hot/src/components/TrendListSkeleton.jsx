/**
 * 데이터 로딩 중 보여줄 스켈레톤 UI.
 * TrendList와 동일한 좌/우 두 단 구조를 유지해 레이아웃 흔들림(layout shift)을 방지한다.
 */
function TrendListSkeleton() {
  const placeholders = Array.from({ length: 10 }, (_, index) => index)
  const half = Math.ceil(placeholders.length / 2)
  const leftColumn = placeholders.slice(0, half)
  const rightColumn = placeholders.slice(half)

  const renderColumn = (column) => (
    <ul>
      {column.map((index) => (
        <li key={index} className="flex items-center gap-5 rounded-2xl px-4 py-4">
          <span className="h-6 w-8 shrink-0 animate-pulse rounded bg-neutral-200" />
          <span
            className="h-6 animate-pulse rounded bg-neutral-200"
            style={{ width: `${140 + (index % 4) * 30}px` }}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
      {renderColumn(leftColumn)}
      {renderColumn(rightColumn)}
    </div>
  )
}

export default TrendListSkeleton
