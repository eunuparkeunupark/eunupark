import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 자료(영상/뉴스/링크) 3열 타일 그리드. 탭은 부모(TrendDetail)가 관리한다.
 */
function MaterialsList({ items = [], label }) {
  const { t } = useLocale()
  const [broken, setBroken] = useState(() => new Set())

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
        <ul className="m-0 grid list-none grid-cols-1 gap-3.5 overflow-y-auto p-0 sm:grid-cols-3">
          {items.map((item) => {
            const key = `${item.type}-${item.url}-${item.title}`
            const hasPicture = Boolean(item.picture) && !broken.has(key)

            return (
              <li key={key}>
                <a
                  href={item.url || undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`relative block aspect-[16/10] overflow-hidden rounded-[14px] border border-black/[0.08] bg-wh-tile
                    ${item.url ? '' : 'pointer-events-none'}`}
                >
                  {hasPicture ? (
                    <>
                      <img
                        src={item.picture}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBroken((prev) => {
                            const next = new Set(prev)
                            next.add(key)
                            return next
                          })
                        }
                      />
                      <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/65 to-transparent px-2.5 py-2 text-[11.5px] font-medium text-white">
                        {item.title}
                      </span>
                      {item.type === 'video' && (
                        <span className="absolute inset-0 flex items-center justify-center text-lg text-white/90">
                          ▶
                        </span>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center">
                      <span className="line-clamp-2 text-[11.5px] text-wh-faint-2">{item.title}</span>
                      <span className="text-[10.5px] text-wh-faint-2">{item.source}</span>
                    </div>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default MaterialsList
