import { useLocale } from '../i18n/LocaleContext'

/**
 * 구글 뉴스 제목은 "기사 제목 - 언론사" 형태라 언론사를 따로 보여줄 때는 뒤의 꼬리를 뗀다.
 */
function stripOutlet(title, source) {
  const text = String(title || '').trim()
  const suffix = ` - ${String(source || '').trim()}`
  if (source && text.endsWith(suffix)) return text.slice(0, -suffix.length).trim()
  const cut = text.lastIndexOf(' - ')
  if (cut > 0 && text.length - cut <= 30) return text.slice(0, cut).trim()
  return text
}

/**
 * "뉴스" 탭: 사진 타일 대신 기사 제목을 글로 나열하고, 각 줄이 원문 링크가 된다.
 * 제목 자체가 요즘 무슨 일이 있었는지를 말해 주므로 위에서부터 읽으면 흐름이 보인다.
 */
function NewsList({ items = [], label }) {
  const { t } = useLocale()

  return (
    <div className="flex flex-1 flex-col">
      {label && (
        <p className="m-0 mb-3.5 text-[11.5px] font-medium tracking-[0.08em] text-wh-faint uppercase">
          {label}
        </p>
      )}

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-sm text-wh-faint-2">
          {t('noMaterials')}
        </div>
      ) : (
        <ol className="m-0 flex list-none flex-col overflow-y-auto p-0">
          {items.map((item, index) => {
            const headline = stripOutlet(item.title, item.source)
            const content = (
              <>
                <span
                  className="mt-[3px] w-6 shrink-0 text-[13px] font-semibold text-wh-faint-2 [font-variant-numeric:tabular-nums]"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[15px] leading-[1.55] font-semibold tracking-[-0.01em] text-wh-text group-hover:underline">
                    {headline}
                  </span>
                  <span className="text-[12px] text-wh-muted">{item.source || 'News'} ↗</span>
                </span>
              </>
            )

            return (
              <li
                key={`${item.url}-${item.title}`}
                className="border-b border-black/[0.09] last:border-b-0"
              >
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex gap-3 py-4"
                  >
                    {content}
                  </a>
                ) : (
                  <div className="group flex gap-3 py-4">{content}</div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

export default NewsList
