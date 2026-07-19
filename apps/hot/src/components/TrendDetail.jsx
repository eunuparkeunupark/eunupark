import { useCallback, useEffect, useMemo, useState } from 'react'
import BackButton from './BackButton'
import LanguageSelector from './LanguageSelector'
import WhySummaryCard from './WhySummaryCard'
import MaterialsPanel from './MaterialsPanel'
import AiAnalyzingLoader from './AiAnalyzingLoader'
import TrendListError from './TrendListError'
import { fetchWhyHotAnalysis } from '../data/subtopics'
import { fetchMediaMaterials } from '../data/media'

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

/**
 * 특정 키워드의 상세 페이지.
 * 최신 뉴스를 먼저 모은 뒤, 그 헤드라인으로 "급상승 원인"을 AI 분석한다.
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
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState(null)

  const loadAnalysis = useCallback(
    async (isMountedRef) => {
      setStatus('loading')
      setErrorMessage(null)

      try {
        // 1) 최신 뉴스/영상을 먼저 확보해 AI에 헤드라인을 넘긴다
        const mediaResult = await fetchMediaMaterials(title, region).catch(() => ({
          materials: [],
          videos: [],
          news: [],
        }))

        if (isMountedRef?.current === false) return

        const liveNews =
          mediaResult.news?.length > 0
            ? mediaResult.news.map((item) => ({
                title: item.title,
                url: item.url,
                source: item.source,
                picture: item.picture || '',
              }))
            : newsItems

        const newsContextFromHeadlines =
          liveNews.length > 0
            ? liveNews.map((item) => item.title).join(' / ')
            : newsContext

        // 2) 뉴스 근거로 급상승 원인 분석
        const aiResult = await fetchWhyHotAnalysis(
          title,
          newsContextFromHeadlines,
          liveNews,
          language,
          relatedQueries,
          region,
        )

        if (isMountedRef?.current === false) return

        const materials =
          mediaResult.materials?.length > 0
            ? mediaResult.materials
            : aiResult.materials || []

        setAnalysis({
          ...aiResult,
          materials,
          news: liveNews,
        })
        setStatus('success')
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setStatus('error')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, newsContext, newsItemsKey, relatedQueriesKey, language, region],
  )

  useEffect(() => {
    const isMountedRef = { current: true }
    loadAnalysis(isMountedRef)

    return () => {
      isMountedRef.current = false
    }
  }, [loadAnalysis])

  const summaryNewsItems = useMemo(() => {
    if (analysis?.news?.length > 0) {
      return analysis.news.map((item) => ({
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
      }))
    }
    if (newsItems.length > 0) return newsItems
    if (!analysis?.materials) return []
    return analysis.materials
      .filter((item) => item.type === 'news')
      .map((item) => ({
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
      }))
  }, [newsItems, analysis])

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
        <p className="text-sm text-neutral-500">
          지금 검색량이 급상승한 이유를, 최신 뉴스를 근거로 AI가 분석합니다
        </p>
      </div>

      {status === 'loading' && <AiAnalyzingLoader />}
      {status === 'error' && (
        <TrendListError
          title="AI 분석을 불러오지 못했어요"
          message={errorMessage}
          onRetry={() => loadAnalysis()}
        />
      )}
      {status === 'success' && analysis && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
          <WhySummaryCard analysis={analysis} newsItems={summaryNewsItems} />
          <MaterialsPanel materials={analysis.materials} />
        </div>
      )}
    </div>
  )
}

export default TrendDetail
