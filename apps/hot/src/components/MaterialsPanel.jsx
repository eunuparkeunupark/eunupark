import { useEffect, useMemo, useState } from 'react'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 상세 페이지 우측: 관련 자료를 종류별(영상/뉴스) 탭으로 보여주는 패널.
 * 뉴스 썸네일은 실제 기사 사진이 있을 때만 표시한다.
 */
function MaterialsPanel({ materials = [] }) {
  const { t } = useLocale()
  const [activeTab, setActiveTab] = useState('news')
  const [brokenPictures, setBrokenPictures] = useState(() => new Set())

  const tabs = useMemo(
    () => [
      { id: 'video', label: t('tabVideo') },
      { id: 'news', label: t('tabNews') },
    ],
    [t],
  )

  useEffect(() => {
    const hasNews = materials.some((item) => item.type === 'news')
    const hasVideo = materials.some((item) => item.type === 'video')
    if (hasNews) setActiveTab('news')
    else if (hasVideo) setActiveTab('video')
    else setActiveTab('news')
    setBrokenPictures(new Set())
  }, [materials])

  const filtered = materials.filter((item) => item.type === activeTab)

  return (
    <section className="flex h-full max-h-[32rem] flex-col rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex gap-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab
          const count = materials.filter((item) => item.type === tab.id).length
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150
                ${isActive ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'}`}
            >
              {tab.label}
              {count > 0 ? ` ${count}` : ''}
            </button>
          )
        })}
      </div>

      <ul className="flex-1 space-y-3 overflow-y-auto pr-1">
        {filtered.length === 0 && (
          <li className="py-10 text-center text-sm text-neutral-400">
            {t('noMaterials')}
          </li>
        )}

        {filtered.map((item) => {
          const pictureKey = `${item.type}-${item.url}-${item.picture}`
          const hasPicture =
            Boolean(item.picture) && !brokenPictures.has(pictureKey)
          const showThumb = item.type === 'video' || hasPicture

          return (
            <li key={`${item.type}-${item.url}-${item.title}`}>
              <a
                href={item.url || undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex gap-3 rounded-2xl border border-transparent p-2 transition-colors
                  ${item.url ? 'hover:border-neutral-200 hover:bg-neutral-50' : 'pointer-events-none'}`}
              >
                {showThumb && (
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-neutral-100 sm:h-20 sm:w-28">
                    {hasPicture ? (
                      <img
                        src={item.picture}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          setBrokenPictures((prev) => {
                            const next = new Set(prev)
                            next.add(pictureKey)
                            return next
                          })
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-neutral-400">
                        {item.source === 'YouTube Shorts' ? 'Shorts' : '▶'}
                      </div>
                    )}
                    {item.type === 'video' && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-sm text-white">
                        ▶
                      </span>
                    )}
                    {item.source === 'YouTube Shorts' && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Shorts
                      </span>
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1 py-0.5">
                  <p className="line-clamp-2 text-sm font-semibold text-neutral-900">
                    {item.title}
                  </p>
                  {item.snippet && item.type === 'video' && (
                    <p className="mt-1 line-clamp-1 text-xs text-neutral-500">{item.snippet}</p>
                  )}
                  <p className="mt-1.5 text-xs font-medium text-neutral-400">{item.source}</p>
                </div>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default MaterialsPanel
