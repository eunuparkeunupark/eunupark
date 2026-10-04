import { useCallback, useEffect, useMemo, useState } from 'react'
import WhySummaryCard from './WhySummaryCard'
import MaterialsList from './MaterialsList'
import PhotoGrid from './PhotoGrid'
import AiAnalyzingLoader from './AiAnalyzingLoader'
import TrendListError from './TrendListError'
import ReactionBar from './ReactionBar'
import { fetchWhyAnalysis } from '../data/whyAnalysis'
import { useLocale } from '../i18n/LocaleContext'

// 서버(/api/why)가 이미 같은 키워드를 캐싱하고 있지만, 같은 탭 안에서 뒤로가기 등으로
// 재방문할 때는 이 얕은 캐시로 네트워크 왕복도 건너뛴다.
const CACHE_TTL_MS = 10 * 60 * 1000
const detailCache = new Map()

function cacheKey(keyword, region, locale, mode) {
  return `${mode}::${region || 'KR'}::${locale || 'ko'}::${String(keyword || '').trim().toLowerCase()}`
}

function readCache(key) {
  const entry = detailCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    detailCache.delete(key)
    return null
  }
  return entry.value
}

function writeCache(key, value) {
  detailCache.set(key, { at: Date.now(), value })
}

function TabLoader() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-500" />
      <p className="mt-4 text-sm text-neutral-500">관련 자료 불러오는 중...</p>
    </div>
  )
}

/**
 * 특정 키워드의 상세 화면.
 * 뉴스·영상·AI 요약을 서버(/api/why)가 한 번에 처리하고 공유 캐시로 저장하므로,
 * 같은 키워드를 먼저 본 사람이 있으면 이후 방문자는 즉시 결과를 받는다.
 */
function TrendDetail({ selectedKeyword, region }) {
  const { locale, t } = useLocale()
  const { title, relatedQueries = [], mode = 'trend' } = selectedKeyword

  const relatedQueriesKey = useMemo(() => relatedQueries.join('||'), [relatedQueries])

  const [result, setResult] = useState(null)
  const [status, setStatus] = useState('loading') // loading | success | error
  const [errorMessage, setErrorMessage] = useState(null)
  const [activeTab, setActiveTab] = useState('why')

  const loadDetail = useCallback(
    async (isMountedRef) => {
      const key = cacheKey(title, region, locale, mode)
      const cached = readCache(key)
      if (cached) {
        setResult(cached)
        setStatus('success')
        return
      }

      setResult(null)
      setStatus('loading')
      setErrorMessage(null)

      try {
        const data = await fetchWhyAnalysis(title, region, locale, relatedQueries, mode)
        if (isMountedRef?.current === false) return
        writeCache(key, data)
        setResult(data)
        setStatus('success')
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setStatus('error')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, relatedQueriesKey, locale, region, mode],
  )

  useEffect(() => {
    const isMountedRef = { current: true }
    loadDetail(isMountedRef)

    return () => {
      isMountedRef.current = false
    }
  }, [loadDetail])

  const summaryNewsItems = result?.news || []
  const displayMaterials = useMemo(() => result?.materials || [], [result])

  const videoItems = useMemo(
    () => displayMaterials.filter((item) => item.type === 'video'),
    [displayMaterials],
  )
  const newsItemsForTab = useMemo(
    () => displayMaterials.filter((item) => item.type === 'news'),
    [displayMaterials],
  )
  // 사진 탭은 "그림이 있는 자료" 전부를 쓴다. 뉴스 자료만 넘긴 적이 있는데(영상 썸네일이
  // 영상 탭과 겹쳐 보여서), Google 뉴스 RSS는 기사 이미지를 주지 않기 때문에 사진 탭이
  // 영구히 빈 상태가 돼버렸다. 겹쳐 보이더라도 빈 탭보다는 낫다.
  const photoItems = useMemo(
    () => displayMaterials.filter((item) => item.picture),
    [displayMaterials],
  )

  const tabs = [
    { id: 'why', label: t('tabWhy') },
    { id: 'photo', label: t('tabPhoto'), count: photoItems.length },
    { id: 'video', label: t('tabVideo'), count: videoItems.length },
    { id: 'news', label: t('tabNews'), count: newsItemsForTab.length },
    { id: 'link', label: t('tabLink') },
  ]

  const isLoading = status === 'loading'

  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col items-center gap-4 [animation:wh-rise_0.26s_ease_both]">
      <span className="min-w-[300px] rounded-full bg-wh-surface px-11 py-[19px] text-center text-2xl font-semibold tracking-[-0.02em] text-wh-text shadow-wh-pill-lg sm:text-[26px]">
        {title}
      </span>
      <p className="-mt-2 text-sm text-wh-muted">
        {t(mode === 'search' ? 'detailSubtitleSearch' : 'detailSubtitle')}
      </p>

      {status === 'error' && activeTab === 'why' && (
        <TrendListError
          title={t('aiLoadError')}
          message={errorMessage}
          onRetry={() => loadDetail({ current: true })}
        />
      )}

      <div className="flex h-9 flex-wrap items-center justify-center gap-0.5 rounded-full bg-wh-surface px-1 shadow-wh-pill">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex h-7 items-center rounded-full px-3 text-[13px] font-medium transition-colors duration-150
                ${isActive ? 'bg-wh-segment text-wh-text' : 'text-[#5b5955]'}`}
            >
              {tab.label}
              {typeof tab.count === 'number' && tab.count > 0 ? ` ${tab.count}` : ''}
            </button>
          )
        })}
      </div>

      <section className="flex min-h-[440px] w-full flex-col rounded-[32px] bg-wh-surface px-6 pt-8 pb-7 shadow-wh-card sm:px-10 sm:pt-[38px]">
        <div
          key={`${activeTab}:${status}`}
          className="flex flex-1 flex-col [animation:wh-page-in_0.32s_ease-out_both]"
        >
          {activeTab === 'why' && (
            <>
              {isLoading && <AiAnalyzingLoader />}
              {status === 'success' && result && (
                <WhySummaryCard analysis={result} newsItems={summaryNewsItems} bare />
              )}
            </>
          )}
          {activeTab === 'photo' &&
            (isLoading ? <TabLoader /> : <PhotoGrid items={photoItems} label={t('tabPhoto')} />)}
          {activeTab === 'video' &&
            (isLoading ? <TabLoader /> : <MaterialsList items={videoItems} label={t('tabVideo')} />)}
          {activeTab === 'news' &&
            (isLoading ? <TabLoader /> : <MaterialsList items={newsItemsForTab} label={t('tabNews')} />)}
          {activeTab === 'link' &&
            (isLoading ? <TabLoader /> : <MaterialsList items={displayMaterials} label={t('tabLink')} />)}
        </div>
      </section>

      <ReactionBar keyword={title} region={region} />
    </div>
  )
}

export default TrendDetail
