/**
 * 데이터 로딩 중 스켈레톤 — TrendList와 동일한 가운데 두 열 레이아웃.
 */
function TrendListSkeleton() {
  const left = Array.from({ length: 5 }, (_, index) => index)
  const right = Array.from({ length: 5 }, (_, index) => index + 5)

  const renderColumn = (column) => (
    <ul className="m-0 p-0">
      {column.map((index) => (
        <li key={index} className="flex items-center gap-4 px-3 py-3.5 sm:gap-5 sm:px-4 sm:py-4">
          <span className="h-7 w-9 shrink-0 animate-pulse rounded bg-neutral-200 sm:h-8 sm:w-10" />
          <span
            className="h-7 animate-pulse rounded bg-neutral-200 sm:h-8"
            style={{ width: `${160 + (index % 4) * 28}px` }}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-x-4 sm:max-w-2xl sm:grid-cols-2 sm:gap-x-6">
      {renderColumn(left)}
      {renderColumn(right)}
    </div>
  )
}

export default TrendListSkeleton
