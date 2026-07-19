/**
 * 트렌드/분석 fetch 실패 시 보여줄 에러 UI.
 * `onRetry`가 전달되면 재시도 버튼을 함께 노출한다.
 */
function TrendListError({
  title = '트렌드를 불러오지 못했어요',
  message,
  onRetry,
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-6 py-14 text-center">
      <span className="text-3xl">⚠️</span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-neutral-900">{title}</p>
        <p className="text-sm text-neutral-500">
          {message || '잠시 후 다시 시도해 주세요.'}
        </p>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
        >
          다시 시도
        </button>
      )}
    </div>
  )
}

export default TrendListError
