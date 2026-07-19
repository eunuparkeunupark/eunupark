/**
 * 상세 페이지 좌측: 왜 핫한지 요약 + 핵심 포인트 리스트.
 * props의 `analysis`는 { summary, highlights, ... } shape.
 */
function WhySummaryCard({ analysis, newsItems = [] }) {
  const { summary, highlights = [] } = analysis

  return (
    <section className="flex h-full flex-col rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-base font-semibold leading-relaxed text-neutral-900 sm:text-lg">
        {summary}
      </p>

      {highlights.length > 0 && (
        <ul className="mt-6 space-y-5">
          {highlights.map((item) => {
            const relatedSources = (item.sourceIndexes || [])
              .map((index) => newsItems[index])
              .filter(Boolean)

            return (
              <li key={item.title} className="border-t border-neutral-100 pt-5 first:border-t-0 first:pt-0">
                <h3 className="text-sm font-bold text-neutral-900 sm:text-base">
                  {item.title}
                </h3>
                {item.body && (
                  <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
                    {item.body}
                  </p>
                )}
                {relatedSources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {relatedSources.map((source) => (
                      <a
                        key={`${source.url}-${source.title}`}
                        href={source.url || undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-600
                          ${source.url ? 'hover:border-neutral-900 hover:text-neutral-900' : 'pointer-events-none'}`}
                      >
                        <span aria-hidden="true">🔗</span>
                        <span>{source.source || 'Source'}</span>
                      </a>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default WhySummaryCard
