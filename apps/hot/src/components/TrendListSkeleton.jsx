function TrendListSkeleton() {
  const left = Array.from({ length: 5 }, (_, index) => index)
  const right = Array.from({ length: 5 }, (_, index) => index + 5)

  const renderColumn = (column) => (
    <ul className="m-0 min-w-0 flex-1 p-0">
      {column.map((index) => (
        <li key={index} className="flex items-center gap-4 px-2 py-3.5 sm:px-3 sm:py-4">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded bg-neutral-200 sm:h-10 sm:w-11" />
          <span
            className="h-7 animate-pulse rounded bg-neutral-200 sm:h-8"
            style={{ width: `${160 + (index % 4) * 28}px` }}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <ul className="m-0 mx-auto w-full max-w-lg p-0 sm:hidden">
        {Array.from({ length: 10 }, (_, index) => (
          <li key={index} className="flex items-center gap-4 px-2 py-3.5">
            <span className="h-9 w-9 shrink-0 animate-pulse rounded bg-neutral-200" />
            <span
              className="h-7 animate-pulse rounded bg-neutral-200"
              style={{ width: `${160 + (index % 4) * 28}px` }}
            />
          </li>
        ))}
      </ul>
      <div className="mx-auto hidden w-full max-w-2xl justify-center gap-6 sm:flex md:gap-10">
        {renderColumn(left)}
        {renderColumn(right)}
      </div>
    </>
  )
}

export default TrendListSkeleton
