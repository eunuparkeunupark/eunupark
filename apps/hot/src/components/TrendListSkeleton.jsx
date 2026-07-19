function TrendListSkeleton() {
  const left = Array.from({ length: 5 }, (_, index) => index)
  const right = Array.from({ length: 5 }, (_, index) => index + 5)

  const renderColumn = (column) => (
    <ul className="m-0 min-w-0 flex-1 p-0">
      {column.map((index) => (
        <li key={index} className="flex items-center gap-3 px-1.5 py-2.5 sm:px-2 sm:py-3">
          <span className="h-7 w-7 shrink-0 animate-pulse rounded bg-neutral-200" />
          <span
            className="h-6 animate-pulse rounded bg-neutral-200"
            style={{ width: `${140 + (index % 4) * 24}px` }}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="mx-auto flex w-full max-w-lg justify-center gap-3 sm:max-w-xl sm:gap-5">
      {renderColumn(left)}
      {renderColumn(right)}
    </div>
  )
}

export default TrendListSkeleton
