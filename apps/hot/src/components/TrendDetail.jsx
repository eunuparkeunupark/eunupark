import { useCallback, useEffect, useMemo, useState } from 'react'
import WhySummaryCard from './WhySummaryCard'
import MaterialsList from './MaterialsList'
import PhotoGrid from './PhotoGrid'
import AiAnalyzingLoader from './AiAnalyzingLoader'
import TrendListError from './TrendListError'
import ReactionBar from './ReactionBar'
import { fetchWhyHotAnalysis } from '../data/subtopics'
import {
  buildVideoSearchQueries,
  fetchNewsMaterials,
  fetchVideoMaterials,
} from '../data/media'
import { useLocale } from '../i18n/LocaleContext'

const CACHE_TTL_MS = 10 * 60 * 1000
const analysisCache = new Map()
const materialsCache = new Map()

function cacheKey(keyword, region, locale) {
  return `${region || 'KR'}::${locale || 'ko'}::${String(keyword || '').trim().toLowerCase()}`
}

function readCache(map, key) {
  const entry = map.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    map.delete(key)
    return null
  }
  return entry.value
}

function writeCache(map, key, value) {
  map.set(key, { at: Date.now(), value })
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
 * 뉴스 헤드라인을 먼저 확보하고, AI 요약과 영상 검색을 병렬로 처리해 체감 속도를 끌어올린다.
 */
function TrendDetail({ selectedKeyword, region }) {
  const { locale, t } = useLocale()
  const {
    title,
    newsContext,
    newsItems = [],
    relatedQueries = [],
  } = selectedKeyword

  const newsItemsKey = useMemo(
    () =>
      newsItems
        .map((item) => `${item.title || ''}|${item.url || ''}|${item.source || ''}`)
        .join('||'),
    [newsItems],
  )
  const relatedQueriesKey = useMemo(() => relatedQueries.join('||'), [relatedQueries])

  const [analysis, setAnalysis] = useState(null)
  const [materials, setMaterials] = useState([])
  const [liveNews, setLiveNews] = useState(newsItems)
  const [analysisStatus, setAnalysisStatus] = useState('loading') // loading | success | error
  const [materialsStatus, setMaterialsStatus] = useState('loading') // loading | success
  const [errorMessage, setErrorMessage] = useState(null)
  const [activeTab, setActiveTab] = useState('why')

  const loadDetail = useCallback(
    async (isMountedRef) => {
      const key = cacheKey(title, region, locale)
      const cachedAnalysis = readCache(analysisCache, key)
      const cachedMaterials = readCache(materialsCache, key)

      if (cachedAnalysis) {
        setAnalysis(cachedAnalysis)
        setLiveNews(cachedAnalysis.news || newsItems)
        setAnalysisStatus('success')
      } else {
        setAnalysis(null)
        setAnalysisStatus('loading')
        setErrorMessage(null)
      }

      if (cachedMaterials) {
        setMaterials(cachedMaterials)
        setMaterialsStatus('success')
      } else {
        setMaterials([])
        setMaterialsStatus('loading')
      }

      if (cachedAnalysis && cachedMaterials) return

      try {
        // 1) 뉴스 헤드라인 확보 — 이미 newsItems가 있으면 그대로, 없으면 RSS로
        let headlines = newsItems
        if (!cachedAnalysis && headlines.length === 0) {
          const newsResult = await fetchNewsMaterials(title, region).catch(() => ({ news: [] }))
          if (isMountedRef?.current === false) return
          headlines = newsResult.news || []
        }

        const newsForAi =
          headlines.length > 0
            ? headlines.map((item) => ({
                title: item.title,
                url: item.url,
                source: item.source,
                picture: item.picture || '',
              }))
            : newsItems

        if (newsForAi.length > 0) {
          setLiveNews(newsForAi)
        }

        const newsContextFromHeadlines =
          newsForAi.length > 0
            ? newsForAi.map((item) => item.title).join(' / ')
            : newsContext

        // 2) AI 요약과 영상 검색을 병렬로 진행 (영상은 뉴스 헤드라인/키워드 기반으로 먼저 시작)
        const analysisPromise = cachedAnalysis
          ? Promise.resolve(cachedAnalysis)
          : fetchWhyHotAnalysis(
              title,
              newsContextFromHeadlines,
              newsForAi,
              locale,
              relatedQueries,
              region,
            ).then((aiResult) => {
              const merged = {
                ...aiResult,
                news: newsForAi,
              }
              writeCache(analysisCache, key, merged)
              return merged
            })

        const newsMaterials = newsForAi.map((item) => ({
          type: 'news',
          title: item.title,
          url: item.url,
          source: item.source || 'News',
          picture: item.picture || '',
          snippet: '',
        }))

        const materialsPromise = cachedMaterials
          ? Promise.resolve(cachedMaterials)
          : (async () => {
              const videoQueries = buildVideoSearchQueries({
                keyword: title,
                newsItems: newsForAi,
              })
              const videoResult = await fetchVideoMaterials(videoQueries, region, title).catch(
                () => ({ videos: [] }),
              )
              if (isMountedRef?.current === false) return []
              const videoMaterials = Array.isArray(videoResult.videos) ? videoResult.videos : []
              const nextMaterials = [...videoMaterials, ...newsMaterials]
              writeCache(materialsCache, key, nextMaterials)
              return nextMaterials
            })()

        analysisPromise
          .then((aiResult) => {
            if (isMountedRef?.current === false) return
            setAnalysis(aiResult)
            setAnalysisStatus('success')
          })
          .catch((error) => {
            if (isMountedRef?.current === false) return
            setErrorMessage(error.message)
            setAnalysisStatus('error')
          })

        materialsPromise.then((nextMaterials) => {
          if (isMountedRef?.current === false) return
          setMaterials(nextMaterials)
          setMaterialsStatus('success')
        })
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setAnalysisStatus('error')
        setMaterialsStatus('success')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, newsContext, newsItemsKey, relatedQueriesKey, locale, region],
  )

  useEffect(() => {
    const isMountedRef = { current: true }
    loadDetail(isMountedRef)

    return () => {
      isMountedRef.current = false
    }
  }, [loadDetail])

  const summaryNewsItems = useMemo(() => {
    if (liveNews.length > 0) {
      return liveNews.map((item) => ({
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
      }))
    }
    if (analysis?.news?.length > 0) {
      return analysis.news.map((item) => ({
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
      }))
    }
    if (!analysis?.materials) return []
    return analysis.materials
      .filter((item) => item.type === 'news')
      .map((item) => ({
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
      }))
  }, [liveNews, analysis])

  const displayMaterials = useMemo(
    () => (materials.length > 0 ? materials : analysis?.materials?.length > 0 ? analysis.materials : []),
    [materials, analysis],
  )

  const videoItems = useMemo(
    () => displayMaterials.filter((item) => item.type === 'video'),
    [displayMaterials],
  )
  const newsItemsForTab = useMemo(
    () => displayMaterials.filter((item) => item.type === 'news'),
    [displayMaterials],
  )

  const tabs = [
    { id: 'why', label: t('tabWhy') },
    { id: 'photo', label: t('tabPhoto') },
    { id: 'video', label: t('tabVideo'), count: videoItems.length },
    { id: 'news', label: t('tabNews'), count: newsItemsForTab.length },
    { id: 'link', label: t('tabLink') },
  ]

  const materialsLoading = materialsStatus === 'loading' && displayMaterials.length === 0

  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col items-center gap-4 [animation:wh-rise_0.26s_ease_both]">
      <span className="min-w-[300px] rounded-full bg-wh-surface px-11 py-[19px] text-center text-2xl font-semibold tracking-[-0.02em] text-wh-text shadow-wh-pill-lg sm:text-[26px]">
        {title}
      </span>
      <p className="-mt-2 text-sm text-wh-muted">{t('detailSubtitle')}</p>

      {analysisStatus === 'error' && activeTab === 'why' && (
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
        {activeTab === 'why' && (
          <>
            {analysisStatus === 'loading' && <AiAnalyzingLoader />}
            {analysisStatus === 'success' && analysis && (
              <WhySummaryCard analysis={analysis} newsItems={summaryNewsItems} bare />
            )}
          </>
        )}
        {activeTab === 'photo' &&
          (materialsLoading ? <TabLoader /> : <PhotoGrid items={displayMaterials} label={t('tabPhoto')} />)}
        {activeTab === 'video' &&
          (materialsLoading ? <TabLoader /> : <MaterialsList items={videoItems} label={t('tabVideo')} />)}
        {activeTab === 'news' &&
          (materialsLoading ? <TabLoader /> : <MaterialsList items={newsItemsForTab} label={t('tabNews')} />)}
        {activeTab === 'link' &&
          (materialsLoading ? <TabLoader /> : <MaterialsList items={displayMaterials} label={t('tabLink')} />)}
      </section>

      <ReactionBar keyword={title} region={region} />
    </div>
  )
}

export default TrendDetail
