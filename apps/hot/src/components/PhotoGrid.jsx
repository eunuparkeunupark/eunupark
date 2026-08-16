import { useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

/**
 * "사진" 탭: 기사 사진이 있는 자료만 3열 타일 그리드로 보여준다.
 */
function PhotoGrid({ items = [], label }) {
  const { t } = useLocale()
  const [broken, setBroken] = useState(() => new Set())

  const photos = items.filter((item) => item.picture && !broken.has(item.picture))

  return (
    <div className="flex flex-1 flex-col">
      {label && (
        <p className="m-0 mb-3.5 text-[11.5px] font-medium tracking-[0.08em] text-wh-faint uppercase">
          {label}
        </p>
      )}

      {photos.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-sm text-wh-faint-2">
          {t('noMaterials')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {photos.map((item) => (
            <a
              key={`${item.url}-${item.picture}`}
              href={item.url || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className={`group relative block aspect-[16/10] overflow-hidden rounded-[14px] border border-black/[0.08] bg-wh-tile
                ${item.url ? '' : 'pointer-events-none'}`}
            >
              <img
                src={item.picture}
                alt=""
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                referrerPolicy="no-referrer"
                onError={() =>
                  setBroken((prev) => {
                    const next = new Set(prev)
                    next.add(item.picture)
                    return next
                  })
                }
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2.5 py-2 text-[11.5px] font-medium text-white">
                <span className="line-clamp-1">{item.source}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

export default PhotoGrid
