import { useCallback, useEffect, useMemo, useState } from 'react'
import BackButton from './BackButton'
import LanguageSelector from './LanguageSelector'
import WhySummaryCard from './WhySummaryCard'
import MaterialsPanel from './MaterialsPanel'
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

function MaterialsSkeleton() {
  return (
    <section className="flex h-full min-h-[16rem] max-h-[32rem] flex-col items-center justify-center rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-500" />
      <p className="mt-4 text-sm text-neutral-500">관련 자료 불러오는 중...</p>
    </section>
  )
}

/**
 * 특정 키워드의 상세 화면.
 * 뉴스 헤드라인을 먼저 확보하고, AI 요약과 영상 검색을 병렬로 처리해 체감 속도를 끌어올린다.
 */
function TrendDetail({ selectedKeyword, region, onBack }) {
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

  const displayMaterials =
    materials.length > 0 ? materials : analysis?.materials?.length > 0 ? analysis.materials : []

  return (
    <div className="relative w-full animate-fade-in">
      <div className="mb-8 flex items-start justify-between gap-3">
        <BackButton onClick={onBack} />
        <LanguageSelector placement="inline" />
      </div>

      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <span className="inline-flex items-center rounded-full border border-black px-6 py-3 text-2xl font-extrabold tracking-tight text-neutral-900 sm:text-3xl">
          {title}
        </span>
        <ReactionBar keyword={title} region={region} />
        <p className="text-sm text-neutral-500">{t('detailSubtitle')}</p>
      </div>

      {analysisStatus === 'error' && (
        <TrendListError
          title={t('aiLoadError')}
          message={errorMessage}
          onRetry={() => loadDetail({ current: true })}
        />
      )}

      {(analysisStatus !== 'error' || materialsStatus === 'loading' || displayMaterials.length > 0) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
          <div className="min-h-[12rem]">
            {analysisStatus === 'loading' && <AiAnalyzingLoader />}
            {analysisStatus === 'success' && analysis && (
              <WhySummaryCard analysis={analysis} newsItems={summaryNewsItems} />
            )}
          </div>
          <div className="min-h-[12rem]">
            {materialsStatus === 'loading' && displayMaterials.length === 0 && <MaterialsSkeleton />}
            {(materialsStatus === 'success' || displayMaterials.length > 0) && (
              <MaterialsPanel materials={displayMaterials} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default TrendDetail
