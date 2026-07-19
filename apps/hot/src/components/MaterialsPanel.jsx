import { useEffect, useMemo, useState } from 'react'

const TABS = [
  { id: 'video', label: '영상' },
  { id: 'news', label: '뉴스' },
]

/**
 * 상세 페이지 우측: 관련 자료를 종류별(영상/뉴스) 탭으로 보여주는 패널.
 * props의 `materials`는 [{ type, title, url, source, picture, snippet }] shape.
 */
function MaterialsPanel({ materials = [] }) {
  const availableTabs = useMemo(
    () => TABS.filter((tab) => materials.some((item) => item.type === tab.id)),
    [materials],
  )

  // 영상이 없으면 뉴스부터. 억지로 영상 탭을 열지 않는다.
  const defaultTab = availableTabs.find((tab) => tab.id === 'news')?.id
    || availableTabs[0]?.id
    || 'news'
  const [activeTab, setActiveTab] = useState(defaultTab)

  useEffect(() => {
    setActiveTab(defaultTab)
  }, [defaultTab])

  const currentTab = availableTabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : availableTabs[0]?.id || 'news'

  const filtered = materials.filter((item) => item.type === currentTab)

  return (
    <section className="flex h-full max-h-[32rem] flex-col rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex gap-2">
        {(availableTabs.length > 0 ? availableTabs : TABS).map((tab) => {
          const isActive = tab.id === currentTab
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150
                ${isActive ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'}`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <ul className="flex-1 space-y-3 overflow-y-auto pr-1">
        {filtered.length === 0 && (
          <li className="py-10 text-center text-sm text-neutral-400">
            이 유형의 자료가 아직 없어요
          </li>
        )}

        {filtered.map((item) => (
          <li key={`${item.type}-${item.url}-${item.title}`}>
            <a
              href={item.url || undefined}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex gap-3 rounded-2xl border border-transparent p-2 transition-colors
                ${item.url ? 'hover:border-neutral-200 hover:bg-neutral-50' : 'pointer-events-none'}`}
            >
              <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-neutral-100 sm:h-20 sm:w-28">
                {item.picture ? (
                  <img
                    src={item.picture}
                    alt=""
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-neutral-400">
                    {item.type === 'video' ? '▶' : '📰'}
                  </div>
                )}
                {item.type === 'video' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-sm text-white">
                    ▶
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 py-0.5">
                <p className="line-clamp-2 text-sm font-semibold text-neutral-900">
                  {item.title}
                </p>
                {item.snippet && (
                  <p className="mt-1 line-clamp-1 text-xs text-neutral-500">{item.snippet}</p>
                )}
                <p className="mt-1.5 text-xs font-medium text-neutral-400">{item.source}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default MaterialsPanel
