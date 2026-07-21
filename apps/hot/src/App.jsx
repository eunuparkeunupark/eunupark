import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import Logo from './components/Logo'
import AuthButton from './components/AuthButton'
import TrendList from './components/TrendList'
import TrendListSkeleton from './components/TrendListSkeleton'
import TrendListError from './components/TrendListError'
import TrendDetail from './components/TrendDetail'
import RegionSelector from './components/RegionSelector'
import AgeBandSelector from './components/AgeBandSelector'
import GenderSelector from './components/GenderSelector'
import TimeRangeSelector from './components/TimeRangeSelector'
import {
  DEFAULT_TREND_LIMIT,
  buildAudienceCandidatePool,
  fetchTrends,
  takeTopTrendsByTraffic,
} from './data/trends'
import { rankTrendsByAudience } from './data/ageRank'
import { getTimeRangeByCode } from './data/timeRanges'

function SearchPage({ region }) {
  const { keyword: keywordParam } = useParams()
  const location = useLocation()
  const navigate = useNavigate()

  const title = decodeURIComponent(keywordParam || '')
  const selectedKeyword = {
    title,
    newsContext: location.state?.newsContext,
    newsItems: location.state?.newsItems || [],
    relatedQueries: location.state?.relatedQueries || [],
  }

  const handleBack = () => {
    if (location.state?.fromApp) {
      navigate(-1)
      return
    }
    navigate('/')
  }

  return (
    <div className="relative min-h-svh bg-[#faf9f6]">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-5">
        <AuthButton />
      </div>
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col items-center justify-start px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10 sm:pt-12">
        <Logo compact />
        <main className="mt-5 w-full">
          <TrendDetail selectedKeyword={selectedKeyword} region={region} onBack={handleBack} />
        </main>
      </div>
    </div>
  )
}

function HomePage({
  region,
  setRegion,
  timeRange,
  setTimeRange,
  ageBand,
  setAgeBand,
  gender,
  setGender,
}) {
  const navigate = useNavigate()
  const [baseTrends, setBaseTrends] = useState([])
  const [baseTrendsKey, setBaseTrendsKey] = useState(null) // `${geo}:${hours}`
  const [trends, setTrends] = useState([])
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error' | 'ranking'
  const [errorMessage, setErrorMessage] = useState(null)
  const [rankError, setRankError] = useState(null)

  const audienceCacheRef = useRef(new Map())
  const rankRequestIdRef = useRef(0)
  const fetchGenerationRef = useRef(0)

  const hours = getTimeRangeByCode(timeRange).hours
  const dataKey = `${region}:${hours}`
  const needsAudienceRank = ageBand !== 'ALL' || gender !== 'ALL'
  const audienceCacheKey = `${dataKey}:${ageBand}:${gender}`

  const loadTrends = useCallback(async (isMountedRef, geo, currentHours, shouldRank) => {
    const generation = ++fetchGenerationRef.current
    rankRequestIdRef.current += 1
    setStatus('loading')
    setErrorMessage(null)
    setRankError(null)
    audienceCacheRef.current.clear()

    try {
      // 세그먼트 전환 시 후보가 부족하지 않도록 전체 급상승 행을 받는다.
      const data = await fetchTrends(geo, currentHours, { limit: 'all' })
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return

      setBaseTrends(data)
      setBaseTrendsKey(`${geo}:${currentHours}`)

      if (shouldRank) {
        setStatus('ranking')
      } else {
        setTrends(takeTopTrendsByTraffic(data, DEFAULT_TREND_LIMIT))
        setStatus('success')
      }
    } catch (error) {
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return
      setErrorMessage(error.message)
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    const isMountedRef = { current: true }
    loadTrends(isMountedRef, region, hours, needsAudienceRank)

    return () => {
      isMountedRef.current = false
    }
    // age/gender는 deps에서 제외 — region/timeRange 변경 시에만 재fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTrends, region, hours])

  // 나이대·성별 변경 시 세그먼트 전용 랭킹 구성
  useEffect(() => {
    if (baseTrendsKey !== dataKey || baseTrends.length === 0) return

    if (!needsAudienceRank) {
      setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
      setRankError(null)
      setStatus('success')
      return
    }

    const cached = audienceCacheRef.current.get(audienceCacheKey)
    if (cached) {
      setTrends(cached)
      setRankError(null)
      setStatus('success')
      return
    }

    const requestId = ++rankRequestIdRef.current
    setStatus('ranking')
    setRankError(null)

    const candidates = buildAudienceCandidatePool(baseTrends)
    rankTrendsByAudience(candidates, { ageBand, gender, region })
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        audienceCacheRef.current.set(audienceCacheKey, ranked)
        setTrends(ranked)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
        setRankError(error.message)
        setStatus('success')
      })
  }, [ageBand, gender, region, baseTrends, baseTrendsKey, dataKey, needsAudienceRank, audienceCacheKey])

  const handleRetryRank = () => {
    if (!needsAudienceRank || baseTrends.length === 0) {
      loadTrends({ current: true }, region, hours, needsAudienceRank)
      return
    }

    audienceCacheRef.current.delete(audienceCacheKey)
    const requestId = ++rankRequestIdRef.current
    setStatus('ranking')
    setRankError(null)

    const candidates = buildAudienceCandidatePool(baseTrends)
    rankTrendsByAudience(candidates, { ageBand, gender, region })
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        audienceCacheRef.current.set(audienceCacheKey, ranked)
        setTrends(ranked)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
        setRankError(error.message)
        setStatus('success')
      })
  }

  const handleSelect = (trend) => {
    navigate(`/search/${encodeURIComponent(trend.keyword)}`, {
      state: {
        fromApp: true,
        newsContext: trend.newsContext,
        newsItems: trend.newsItems || [],
        relatedQueries: trend.relatedQueries || [],
      },
    })
  }

  return (
    <div className="relative min-h-svh bg-[#faf9f6]">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-5">
        <AuthButton />
      </div>
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col items-center justify-center px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 pb-16 sm:pt-8 sm:pb-20">
        <Logo />
        <main className="mt-8 w-full sm:mt-10">
          <div className="mb-8 space-y-2.5 sm:mb-10">
            <div className="flex justify-center">
              <RegionSelector selectedRegion={region} onChange={setRegion} />
            </div>
            <TimeRangeSelector selectedTimeRange={timeRange} onChange={setTimeRange} />
            <AgeBandSelector selectedAgeBand={ageBand} onChange={setAgeBand} />
            <GenderSelector selectedGender={gender} onChange={setGender} />
            <p className="pt-1 text-center text-xs leading-relaxed text-neutral-400">
              Google Trending Now · 선택한 기간 기준
              {needsAudienceRank
                ? ' · 나이대·성별은 전체와 별개의 AI 추정 실검 · 관심도가 낮은 급상승어·언론사는 제외'
                : ' · 나이대·성별은 AI 추정 관심도'}
            </p>
            <p className="text-center text-sm font-semibold text-neutral-700 sm:text-base">
              랭킹을 눌러 이유를 확인해보세요!
            </p>
          </div>

          {(status === 'loading' || status === 'ranking') && (
            <>
              {status === 'ranking' && (
                <p className="mb-4 text-center text-sm text-neutral-500">세그먼트 실검 구성 중...</p>
              )}
              <TrendListSkeleton />
            </>
          )}

          {status === 'error' && (
            <TrendListError
              title="트렌드를 불러오지 못했어요"
              message={errorMessage}
              onRetry={() => loadTrends({ current: true }, region, hours, needsAudienceRank)}
            />
          )}

          {status === 'success' && (
            <>
              {rankError && (
                <div className="mb-4 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <span>세그먼트 실검 구성에 실패해 기본 순서로 보여요. {rankError}</span>
                  <button
                    type="button"
                    onClick={handleRetryRank}
                    className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-semibold text-white"
                  >
                    다시 시도
                  </button>
                </div>
              )}
              <TrendList trends={trends} onSelect={handleSelect} />
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function App() {
  const [region, setRegion] = useState('KR')
  const [timeRange, setTimeRange] = useState('24')
  const [ageBand, setAgeBand] = useState('ALL')
  const [gender, setGender] = useState('ALL')

  return (
    <Routes>
      <Route
        path="/"
        element={
          <HomePage
            region={region}
            setRegion={setRegion}
            timeRange={timeRange}
            setTimeRange={setTimeRange}
            ageBand={ageBand}
            setAgeBand={setAgeBand}
            gender={gender}
            setGender={setGender}
          />
        }
      />
      <Route path="/search/:keyword" element={<SearchPage region={region} />} />
    </Routes>
  )
}

export default App
