import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchLookup } from '../data/lookup'
import { useLocale } from '../i18n/LocaleContext'
import MaterialsList from './MaterialsList'
import NewsList from './NewsList'
import TrendListError from './TrendListError'

const CACHE_TTL_MS = 5 * 60 * 1000
const lookupCache = new Map()

function cacheKey(query, region, locale) {
  return `${region}::${locale}::${String(query).trim().toLowerCase()}`
}

function readCache(key) {
  const entry = lookupCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    lookupCache.delete(key)
    return null
  }
  return entry.value
}

function Facts({ facts }) {
  if (facts.length === 0) return null
  return (
    <dl className="m-0 flex flex-col gap-2.5">
      {facts.map((fact) => (
        <div key={`${fact.label}:${fact.value}`} className="text-[15px] leading-[1.6] text-wh-text">
          <dt className="inline font-bold">{fact.label}: </dt>
          <dd className="m-0 inline break-words">
            {/^https?:\/\//.test(fact.value) ? (
              <a
                href={fact.value}
                target="_blank"
                rel="noopener noreferrer"
                className="text-wh-info underline underline-offset-2"
              >
                {fact.value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
              </a>
            ) : (
              fact.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

// 서버가 핵심 용어를 **이렇게** 감싸 보내면 굵게 그린다(그 외 마크다운은 쓰지 않는다).
function renderBold(text) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 === 1 ? <strong key={index}>{part}</strong> : part,
  )
}

function Summary({ text }) {
  if (!text) return null
  return (
    <p
      className="m-0 text-[16.5px] leading-[1.75] whitespace-pre-line text-wh-text"
      style={{ textWrap: 'pretty' }}
    >
      {renderBold(text)}
    </p>
  )
}

function Sections({ sections }) {
  if (sections.length === 0) return null
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-[30px] p-0 sm:grid-cols-2">
      {sections.map((section) => (
        <li key={section.title} className="flex flex-col gap-2 border-b border-black/[0.09] pb-4">
          <h3 className="m-0 text-[15px] font-bold text-wh-text">{section.title}</h3>
          <p className="m-0 text-[13px] leading-[1.75] text-wh-muted">{section.body}</p>
        </li>
      ))}
    </ul>
  )
}

function Sources({ sources, label }) {
  if (sources.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[11.5px] font-medium tracking-[0.08em] text-wh-faint uppercase">{label}</p>
      <div className="flex flex-wrap gap-[7px]">
        {sources.map((source) => (
          <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[29px] max-w-full items-center gap-1 rounded-full bg-wh-chip px-3 text-xs font-medium text-wh-muted transition-colors hover:bg-wh-chip-hover hover:text-wh-text"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3.5 w-3.5 shrink-0"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
            <span className="truncate">{source.title}</span>
          </a>
        ))}
      </div>
    </div>
  )
}

function MapFrame({ map, title, tall = false }) {
  const { t } = useLocale()
  return (
    <div className="flex flex-col gap-2">
      <iframe
        title={title}
        src={map.embedUrl}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className={`w-full rounded-[22px] border border-black/[0.08] bg-wh-tile ${tall ? 'h-[420px]' : 'h-[300px]'}`}
      />
      <a
        href={map.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="self-end text-[12.5px] font-medium text-wh-info underline underline-offset-2"
      >
        {t('lookupOpenMap')} ↗
      </a>
    </div>
  )
}

/**
 * 지금 핫한 이유 — 검색어가 지금 주목받을 때만 소개 아래에 구분선을 긋고 이어 붙인다.
 * 핵심 포인트의 출처 칩(sourceIndexes)은 payload.news 순서를 가리킨다.
 */
function HotReason({ hot, news }) {
  return (
    <section className="flex flex-col gap-5 border-t border-black/[0.14] pt-7">
      <Summary text={hot.summary} />
      {hot.highlights.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-[18px] p-0">
          {hot.highlights.map((item) => {
            const sources = (item.sourceIndexes || []).map((index) => news[index]).filter(Boolean)
            return (
              <li key={item.title} className="flex flex-col gap-1.5">
                <h3 className="m-0 text-[15px] font-bold text-wh-text">• {item.title}</h3>
                {item.body && <p className="m-0 text-[14px] leading-[1.7] text-wh-muted">{item.body}</p>}
                {sources.length > 0 && (
                  <div className="flex flex-wrap gap-[7px]">
                    {sources.map((source) => (
                      <a
                        key={source.url}
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-[29px] items-center gap-1 rounded-full bg-wh-chip px-3 text-xs font-medium text-wh-muted transition-colors hover:bg-wh-chip-hover hover:text-wh-text"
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
    </section>
  )
}

/**
 * 통합 검색 결과 화면: 검색어 소개 + (지금 핫하면) 핫한 이유.
 * 탭은 자료가 있는 것만 보인다: 전체 / 사진·영상 / 뉴스 / 지도.
 */
function LookupView({ query, region }) {
  const { locale, t } = useLocale()
  const [payload, setPayload] = useState(null)
  const [status, setStatus] = useState('loading') // loading | success | error
  const [errorMessage, setErrorMessage] = useState(null)
  const [activeTab, setActiveTab] = useState('all')

  const load = useCallback(
    async (isMountedRef) => {
      const key = cacheKey(query, region, locale)
      const cached = readCache(key)
      if (cached) {
        setPayload(cached)
        setStatus('success')
        return
      }

      setPayload(null)
      setStatus('loading')
      setErrorMessage(null)

      try {
        const data = await fetchLookup(query, region, locale)
        if (isMountedRef?.current === false) return
        lookupCache.set(key, { at: Date.now(), value: data })
        setPayload(data)
        setStatus('success')
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setStatus('error')
      }
    },
    [query, region, locale],
  )

  useEffect(() => {
    setActiveTab('all')
    const isMountedRef = { current: true }
    load(isMountedRef)
    return () => {
      isMountedRef.current = false
    }
  }, [load])

  const photos = useMemo(() => payload?.photos || [], [payload])
  const videos = useMemo(() => payload?.videos || [], [payload])
  const news = useMemo(() => payload?.news || [], [payload])
  const facts = useMemo(() => payload?.facts || [], [payload])
  const sections = useMemo(() => payload?.sections || [], [payload])
  const sources = useMemo(() => payload?.sources || [], [payload])
  const mediaItems = useMemo(() => [...photos, ...videos], [photos, videos])
  const map = payload?.map || null
  const hot = payload?.hot || null

  const tabs = [
    { id: 'all', label: t('tabAll') },
    ...(mediaItems.length > 0 ? [{ id: 'media', label: t('tabMedia') }] : []),
    ...(news.length > 0 ? [{ id: 'news', label: t('tabNews') }] : []),
    ...(map ? [{ id: 'map', label: t('tabMap') }] : []),
  ]
  const currentTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : 'all'

  const title = payload?.title || query
  const isLoading = status === 'loading'
  const notFound = status === 'success' && payload && !payload.found

  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col items-center gap-4 [animation:wh-rise_0.26s_ease_both]">
      <span className="max-w-full min-w-[300px] rounded-full bg-wh-surface px-11 py-[19px] text-center text-2xl font-semibold tracking-[-0.02em] text-wh-text shadow-wh-pill-lg sm:text-[26px]">
        {title}
      </span>
      {payload?.subtitle && (
        <p className="-mt-2 max-w-[560px] text-center text-sm text-wh-muted">{payload.subtitle}</p>
      )}

      {status === 'success' && !notFound && (
        <div className="w-slide flex h-9 flex-wrap items-center justify-center gap-0.5 rounded-full bg-wh-surface px-1 shadow-wh-pill">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex h-7 items-center rounded-full px-3 text-[13px] font-medium transition-colors duration-150
                ${tab.id === currentTab ? 'on bg-wh-segment text-wh-text' : 'text-wh-muted'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <section className="flex min-h-[320px] w-full flex-col rounded-[32px] bg-wh-surface px-6 pt-8 pb-7 shadow-wh-card sm:px-10 sm:pt-[38px]">
        {isLoading && (
          <div className="flex flex-1 flex-col items-center justify-center py-10">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-500" />
            <p className="mt-4 text-sm text-neutral-500">{t('lookupLoading')}</p>
          </div>
        )}

        {status === 'error' && (
          <TrendListError title={t('lookupError')} message={errorMessage} onRetry={() => load({ current: true })} />
        )}

        {notFound && (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 py-10 text-center">
            <p className="m-0 text-base font-semibold text-wh-text">{t('lookupNotFound')}</p>
            <p className="m-0 text-sm text-wh-muted">{t('lookupNotFoundHint')}</p>
          </div>
        )}

        {status === 'success' && !notFound && (
          <div
            key={currentTab}
            className="flex flex-1 flex-col gap-7 [animation:wh-page-in_0.32s_ease-out_both]"
          >
            {currentTab === 'all' && (
              <>
                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                    {photos.slice(0, 3).map((photo) => (
                      <a
                        key={photo.picture}
                        href={photo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block aspect-[4/3] overflow-hidden rounded-[18px] border border-black/[0.08] bg-wh-tile shadow-wh-pill sm:rounded-[26px]"
                      >
                        <img
                          src={photo.picture}
                          alt={photo.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </a>
                    ))}
                  </div>
                )}

                <div className={`grid grid-cols-1 gap-7 ${map ? 'sm:grid-cols-2' : ''}`}>
                  <div className="flex min-w-0 flex-col gap-6">
                    <Summary text={payload.summary} />
                    <Facts facts={facts} />
                  </div>
                  {map && <MapFrame map={map} title={title} />}
                </div>

                <Sections sections={sections} />

                {hot && <HotReason hot={hot} news={news} />}
                <Sources sources={sources} label={t('lookupSources')} />
              </>
            )}

            {currentTab === 'media' && (
              <div className="flex flex-col gap-7">
                {photos.length > 0 && <MaterialsList items={photos} label={t('labelPhotos')} />}
                {photos.length > 0 && videos.length > 0 && <hr className="m-0 border-0 border-t border-black/[0.14]" />}
                {videos.length > 0 && <MaterialsList items={videos} label={t('labelVideos')} />}
              </div>
            )}
            {currentTab === 'news' && <NewsList items={news} label={t('tabNews')} />}

            {currentTab === 'map' && map && <MapFrame map={map} title={title} tall />}
          </div>
        )}
      </section>
    </div>
  )
}

export default LookupView
