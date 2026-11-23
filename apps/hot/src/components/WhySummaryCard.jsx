/**
 * 왜 핫한지 요약 + 핵심 포인트(출처) 리스트.
 * props의 `analysis`는 { summary, highlights, ... } shape.
 * `bare`: true면 카드 테두리 없이 내용만 렌더 (TrendDetail의 통합 카드 안에 탭으로 넣을 때 사용).
 */
function WhySummaryCard({ analysis, newsItems = [], bare = false }) {
  const { summary, highlights = [] } = analysis
  const Wrapper = bare ? 'div' : 'section'

  return (
    <Wrapper
      className={
        bare
          ? 'flex flex-1 flex-col overflow-y-auto pr-1'
          : 'flex h-full flex-col rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8'
      }
    >
      <p
        className="m-0 text-[20.5px] leading-[1.62] font-semibold tracking-[-0.018em] text-wh-text"
        style={{ textWrap: 'pretty' }}
      >
        {summary}
      </p>

      {highlights.length > 0 && (
        <ul className="m-0 mt-10 grid list-none grid-cols-1 gap-[38px] p-0 sm:grid-cols-2">
          {highlights.map((item) => {
            const relatedSources = (item.sourceIndexes || [])
              .map((index) => newsItems[index])
              .filter(Boolean)

            return (
              <li
                key={item.title}
                className="flex flex-col gap-2.5 border-b border-black/[0.09] pb-[19px]"
              >
                <h3 className="m-0 text-[15px] font-bold text-wh-text">{item.title}</h3>
                {item.body && (
                  <p className="m-0 text-[12.5px] leading-[1.78] text-wh-muted">{item.body}</p>
                )}
                {relatedSources.length > 0 && (
                  <div className="flex flex-wrap gap-[7px]">
                    {relatedSources.map((source) => (
                      <a
                        key={`${source.url}-${source.title}`}
                        href={source.url || undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex h-[29px] items-center gap-1 rounded-full bg-wh-chip px-3 text-xs font-medium text-wh-muted transition-colors
                          ${source.url ? 'hover:bg-wh-chip-hover hover:text-wh-text' : 'pointer-events-none'}`}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3.5 w-3.5 shrink-0"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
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
    </Wrapper>
  )
}

export default WhySummaryCard
