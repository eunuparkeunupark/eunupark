import { useCallback, useEffect, useMemo, useState } from 'react'
import BackButton from './BackButton'
import LanguageSelector from './LanguageSelector'
import WhySummaryCard from './WhySummaryCard'
import MaterialsPanel from './MaterialsPanel'
import AiAnalyzingLoader from './AiAnalyzingLoader'
import TrendListError from './TrendListError'
import ReactionBar from './ReactionBar'
import { fetchWhyHotAnalysis } from '../data/subtopics'
import { fetchMediaMaterials, fetchNewsHeadlines } from '../data/media'

const CACHE_TTL_MS = 10 * 60 * 1000
const analysisCache = new Map()
const materialsCache = new Map()

function cacheKey(keyword, region, language) {
  return `${region || 'KR'}::${language || 'ko'}::${String(keyword || '').trim().toLowerCase()}`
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

function defaultLanguageForRegion(region) {
  switch (region) {
    case 'KR':
      return 'ko'
    case 'JP':
      return 'ja'
    case 'US':
    case 'GB':
      return 'en'
    default:
      return 'ko'
  }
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
 * 특정 키워드의 상세 페이지.
 * 헤드라인으로 AI 요약을 먼저 띄우고, 영상·뉴스 자료는 병렬로 채운다.
 */
function TrendDetail({ selectedKeyword, region, onBack }) {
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

  const [language, setLanguage] = useState(() => defaultLanguageForRegion(region))
  const [analysis, setAnalysis] = useState(null)
  const [materials, setMaterials] = useState([])
  const [liveNews, setLiveNews] = useState(newsItems)
  const [analysisStatus, setAnalysisStatus] = useState('loading') // loading | success | error
  const [materialsStatus, setMaterialsStatus] = useState('loading') // loading | success
  const [errorMessage, setErrorMessage] = useState(null)

  const loadDetail = useCallback(
    async (isMountedRef) => {
      const key = cacheKey(title, region, language)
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
        // 1) 헤드라인 확보 — 목록에서 온 newsItems가 있으면 즉시 AI, 없으면 RSS만
        let headlines = newsItems
        if (!cachedAnalysis && headlines.length === 0) {
          headlines = await fetchNewsHeadlines(title, region).catch(() => [])
          if (isMountedRef?.current === false) return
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

        // 2) AI 요약과 전체 미디어를 병렬로
        const analysisPromise = cachedAnalysis
          ? Promise.resolve(cachedAnalysis)
          : fetchWhyHotAnalysis(
              title,
              newsContextFromHeadlines,
              newsForAi,
              language,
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

        const materialsPromise = cachedMaterials
          ? Promise.resolve(cachedMaterials)
          : fetchMediaMaterials(title, region)
              .then((mediaResult) => {
                if (isMountedRef?.current === false) return []
                const nextMaterials =
                  mediaResult.materials?.length > 0 ? mediaResult.materials : []
                writeCache(materialsCache, key, nextMaterials)
                if (mediaResult.news?.length > 0) {
                  setLiveNews(
                    mediaResult.news.map((item) => ({
                      title: item.title,
                      url: item.url,
                      source: item.source,
                      picture: item.picture || '',
                    })),
                  )
                }
                return nextMaterials
              })
              .catch(() => [])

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
          if (nextMaterials.length > 0) {
            setMaterials(nextMaterials)
            setMaterialsStatus('success')
            return
          }
          // media 실패/빈 결과 → AI materials fallback (분석 완료 후)
          analysisPromise
            .then((aiResult) => {
              if (isMountedRef?.current === false) return
              const fallback = aiResult?.materials || []
              setMaterials(fallback)
              writeCache(materialsCache, key, fallback)
              setMaterialsStatus('success')
            })
            .catch(() => {
              if (isMountedRef?.current === false) return
              setMaterials([])
              setMaterialsStatus('success')
            })
        })
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setAnalysisStatus('error')
        setMaterialsStatus('success')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, newsContext, newsItemsKey, relatedQueriesKey, language, region],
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
      <LanguageSelector selectedLanguage={language} onChange={setLanguage} />

      <div className="mb-8 flex justify-start">
        <BackButton onClick={onBack} />
      </div>

      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <span className="inline-flex items-center rounded-full border border-black px-6 py-3 text-2xl font-extrabold tracking-tight text-neutral-900 sm:text-3xl">
          {title}
        </span>
        <ReactionBar keyword={title} region={region} />
        <p className="text-sm text-neutral-500">
          지금 검색량이 급상승한 이유를, 최신 뉴스를 근거로 AI가 분석합니다
        </p>
      </div>

      {analysisStatus === 'error' && (
        <TrendListError
          title="AI 분석을 불러오지 못했어요"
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
