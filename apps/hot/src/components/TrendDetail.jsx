import { useCallback, useEffect, useMemo, useState } from 'react'
import BackButton from './BackButton'
import LanguageSelector from './LanguageSelector'
import WhySummaryCard from './WhySummaryCard'
import MaterialsPanel from './MaterialsPanel'
import AiAnalyzingLoader from './AiAnalyzingLoader'
import TrendListError from './TrendListError'
import { fetchWhyHotAnalysis } from '../data/subtopics'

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
 * 왼쪽: 왜 핫한지 요약 / 오른쪽: 관련 자료(영상·뉴스 탭)
 * 우측 상단 Language로 분석 언어를 바꿀 수 있다.
 */
function TrendDetail({ selectedKeyword, region, onBack }) {
  const { title, newsContext, newsItems = [] } = selectedKeyword
  const newsItemsKey = useMemo(
    () =>
      newsItems
        .map((item) => `${item.title || ''}|${item.url || ''}|${item.source || ''}`)
        .join('||'),
    [newsItems],
  )

  const [language, setLanguage] = useState(() => defaultLanguageForRegion(region))
  const [analysis, setAnalysis] = useState(null)
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState(null)

  const loadAnalysis = useCallback(
    async (isMountedRef) => {
      setStatus('loading')
      setErrorMessage(null)

      try {
        const data = await fetchWhyHotAnalysis(title, newsContext, newsItems, language)
        if (isMountedRef?.current === false) return
        setAnalysis(data)
        setStatus('success')
      } catch (error) {
        if (isMountedRef?.current === false) return
        setErrorMessage(error.message)
        setStatus('error')
      }
    },
    // newsItems 배열 참조 대신 직렬화 키로 고정해 불필요 refetch 방지
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, newsContext, newsItemsKey, language],
  )

  useEffect(() => {
    const isMountedRef = { current: true }
    loadAnalysis(isMountedRef)

    return () => {
      isMountedRef.current = false
    }
  }, [loadAnalysis])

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
          Google 급상승 검색어 기준으로, 화제가 된 이유를 AI가 분석합니다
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
          <WhySummaryCard analysis={analysis} newsItems={newsItems} />
          <MaterialsPanel materials={analysis.materials} />
        </div>
      )}
    </div>
  )
}

export default TrendDetail
