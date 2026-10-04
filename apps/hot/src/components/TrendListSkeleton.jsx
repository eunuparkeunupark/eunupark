const BAR_WIDTHS = [
  'w-[60px] sm:w-[160px]',
  'w-[74px] sm:w-[188px]',
  'w-[88px] sm:w-[216px]',
  'w-[66px] sm:w-[244px]',
]

function TrendListSkeleton() {
  const left = Array.from({ length: 5 }, (_, index) => index)
  const right = Array.from({ length: 5 }, (_, index) => index + 5)

  // 모바일에서도 실제 목록처럼 왼쪽 1~5위 / 오른쪽 6~10위 2열로 보여준다.
  const renderColumn = (column) => (
    <ul className="m-0 min-w-0 flex-1 p-0">
      {column.map((index) => (
        <li key={index} className="flex items-center gap-2.5 px-1 py-2.5 sm:gap-4 sm:px-3 sm:py-4">
          <span className="h-7 w-7 shrink-0 animate-pulse rounded bg-neutral-200 sm:h-10 sm:w-11" />
          <span
            className={`h-5 min-w-0 max-w-full animate-pulse rounded bg-neutral-200 sm:h-8 ${BAR_WIDTHS[index % 4]}`}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="mx-auto flex w-full max-w-2xl justify-center gap-3 sm:gap-6 md:gap-10">
      {renderColumn(left)}
      {renderColumn(right)}
    </div>
  )
}

export default TrendListSkeleton
