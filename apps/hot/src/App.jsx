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
import AppShell from './components/AppShell'
import LanguageSelector from './components/LanguageSelector'
import { useLocale } from './i18n/LocaleContext'
import {
  DEFAULT_TREND_LIMIT,
  buildAudienceCandidatePool,
  fetchTrends,
  takeTopTrendsByTraffic,
} from './data/trends'
import { rankTrendsByAudience } from './data/ageRank'
import {
  clearAudienceCache,
  readAudienceCache,
  writeAudienceCache,
} from './data/audienceCache'
import { getTimeRangeByCode } from './data/timeRanges'
import { normalizeRegionCode } from './data/regions'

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
    <AppShell>
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col items-center justify-start px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10 sm:pt-12">
        <div className="relative mb-3 flex w-full items-start justify-end gap-3">
          <AuthButton />
        </div>
        <Logo compact />
        <main className="mt-5 w-full">
          <TrendDetail selectedKeyword={selectedKeyword} region={region} onBack={handleBack} />
        </main>
      </div>
    </AppShell>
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
  const { t } = useLocale()
  const navigate = useNavigate()
  const [baseTrends, setBaseTrends] = useState([])
  const [baseTrendsKey, setBaseTrendsKey] = useState(null) // `${geo}:${hours}`
  const [trends, setTrends] = useState([])
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState(null)
  const [rankError, setRankError] = useState(null)
  const [isRefiningAudience, setIsRefiningAudience] = useState(false)

  const audienceCacheRef = useRef(new Map())
  const rankRequestIdRef = useRef(0)
  const fetchGenerationRef = useRef(0)

  const hours = getTimeRangeByCode(timeRange).hours
  const dataKey = `${region}:${hours}`
  const needsAudienceRank = ageBand !== 'ALL' || gender !== 'ALL'
  const audienceCacheKey = `${dataKey}:${ageBand}:${gender}`

  const rememberAudience = useCallback((cacheKey, ranked) => {
    audienceCacheRef.current.set(cacheKey, ranked)
    writeAudienceCache(cacheKey, ranked)
  }, [])

  const loadTrends = useCallback(async (isMountedRef, geo, currentHours) => {
    const generation = ++fetchGenerationRef.current
    rankRequestIdRef.current += 1
    setStatus('loading')
    setErrorMessage(null)
    setRankError(null)
    setIsRefiningAudience(false)

    try {
      const data = await fetchTrends(geo, currentHours, { limit: 'all' })
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return

      setBaseTrends(data)
      setBaseTrendsKey(`${geo}:${currentHours}`)
      // 트래픽 TOP 10을 즉시 표시 — 세그먼트 랭킹은 별도 effect에서 교체
      setTrends(takeTopTrendsByTraffic(data, DEFAULT_TREND_LIMIT))
      setStatus('success')
    } catch (error) {
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return
      setErrorMessage(error.message)
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    const isMountedRef = { current: true }
    loadTrends(isMountedRef, region, hours)

    return () => {
      isMountedRef.current = false
    }
  }, [loadTrends, region, hours])

  // 나이대·성별 변경 시 세그먼트 전용 랭킹 구성 (백그라운드)
  useEffect(() => {
    if (baseTrendsKey !== dataKey || baseTrends.length === 0) return

    // 필터 변경 시 진행 중인 랭킹 결과를 무시
    const requestId = ++rankRequestIdRef.current

    if (!needsAudienceRank) {
      setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
      setRankError(null)
      setIsRefiningAudience(false)
      setStatus('success')
      return
    }

    const memoryCached = audienceCacheRef.current.get(audienceCacheKey)
    if (memoryCached) {
      setTrends(memoryCached)
      setRankError(null)
      setIsRefiningAudience(false)
      setStatus('success')
      return
    }

    const sessionCached = readAudienceCache(audienceCacheKey)
    if (sessionCached) {
      audienceCacheRef.current.set(audienceCacheKey, sessionCached)
      setTrends(sessionCached)
      setRankError(null)
      setIsRefiningAudience(false)
      setStatus('success')
      return
    }

    // 즉시 트래픽 TOP을 보여 두고, 세그먼트 결과로 교체
    setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
    setStatus('success')
    setRankError(null)
    setIsRefiningAudience(true)

    const candidates = buildAudienceCandidatePool(baseTrends)
    rankTrendsByAudience(candidates, { ageBand, gender, region })
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        rememberAudience(audienceCacheKey, ranked)
        setTrends(ranked)
        setIsRefiningAudience(false)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
        setRankError(error.message)
        setIsRefiningAudience(false)
        setStatus('success')
      })
  }, [
    ageBand,
    gender,
    region,
    baseTrends,
    baseTrendsKey,
    dataKey,
    needsAudienceRank,
    audienceCacheKey,
    rememberAudience,
  ])

  const handleRetryRank = () => {
    if (!needsAudienceRank || baseTrends.length === 0) {
      loadTrends({ current: true }, region, hours)
      return
    }

    audienceCacheRef.current.delete(audienceCacheKey)
    clearAudienceCache(audienceCacheKey)
    setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
    setStatus('success')
    setRankError(null)
    setIsRefiningAudience(true)

    const requestId = ++rankRequestIdRef.current
    const candidates = buildAudienceCandidatePool(baseTrends)
    rankTrendsByAudience(candidates, { ageBand, gender, region })
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        rememberAudience(audienceCacheKey, ranked)
        setTrends(ranked)
        setIsRefiningAudience(false)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        setTrends(takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT))
        setRankError(error.message)
        setIsRefiningAudience(false)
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
    <AppShell>
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col items-center justify-center px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 pb-16 sm:pt-8 sm:pb-20">
        <div className="relative mb-3 flex w-full items-start justify-between gap-3">
          <LanguageSelector placement="inline" />
          <AuthButton />
        </div>
        <Logo />
        <main className="mt-8 w-full sm:mt-10">
          <div className="mb-8 space-y-2.5 sm:mb-10">
            <div className="flex justify-center">
              <RegionSelector
                selectedRegion={region}
                onChange={(code) => setRegion(normalizeRegionCode(code))}
              />
            </div>
            <TimeRangeSelector selectedTimeRange={timeRange} onChange={setTimeRange} />
            <AgeBandSelector selectedAgeBand={ageBand} onChange={setAgeBand} />
            <GenderSelector selectedGender={gender} onChange={setGender} />
            <p className="pt-1 text-center text-xs leading-relaxed text-neutral-400">
              {t('filterNoteBase')}
              {needsAudienceRank ? t('filterNoteAudienceOn') : t('filterNoteAudienceOff')}
            </p>
            <p className="text-center text-sm font-semibold text-neutral-700 sm:text-base">
              {t('rankingHint')}
            </p>
          </div>

          {status === 'loading' && <TrendListSkeleton />}

          {status === 'error' && (
            <TrendListError
              title={t('trendsLoadError')}
              message={errorMessage}
              onRetry={() => loadTrends({ current: true }, region, hours)}
            />
          )}

          {status === 'success' && (
            <>
              {isRefiningAudience && (
                <p className="mb-4 text-center text-sm text-neutral-500">
                  {t('refiningAudience')}
                </p>
              )}
              {rankError && (
                <div className="mb-4 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <span>{t('rankFallback', { error: rankError })}</span>
                  <button
                    type="button"
                    onClick={handleRetryRank}
                    className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-semibold text-white"
                  >
                    {t('retry')}
                  </button>
                </div>
              )}
              <TrendList trends={trends} onSelect={handleSelect} />
            </>
          )}
        </main>
      </div>
    </AppShell>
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
