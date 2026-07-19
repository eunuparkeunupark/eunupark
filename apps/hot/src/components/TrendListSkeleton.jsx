/**
 * 데이터 로딩 중 보여줄 스켈레톤 UI.
 * TrendList와 동일한 columns 레이아웃을 유지해 레이아웃 흔들림을 방지한다.
 */
function TrendListSkeleton() {
  const placeholders = Array.from({ length: 10 }, (_, index) => index)

  return (
    <ul className="m-0 columns-1 gap-x-10 p-0 sm:columns-2">
      {placeholders.map((index) => (
        <li key={index} className="flex break-inside-avoid items-center gap-5 rounded-2xl px-4 py-4">
          <span className="h-6 w-8 shrink-0 animate-pulse rounded bg-neutral-200" />
          <span
            className="h-6 animate-pulse rounded bg-neutral-200"
            style={{ width: `${140 + (index % 4) * 30}px` }}
          />
        </li>
      ))}
    </ul>
  )
}

export default TrendListSkeleton
