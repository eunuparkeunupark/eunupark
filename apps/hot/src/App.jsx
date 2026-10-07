import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Logo from './components/Logo'
import AuthButton from './components/AuthButton'
import BackButton from './components/BackButton'
import TrendList from './components/TrendList'
import TrendCircle from './components/TrendCircle'
import ViewModeSelector from './components/ViewModeSelector'
import TrendListSkeleton from './components/TrendListSkeleton'
import TrendListError from './components/TrendListError'
import TrendDetail from './components/TrendDetail'
import GlobalSelector from './components/GlobalSelector'
import FilterPanel from './components/FilterPanel'
import DateSelector from './components/DateSelector'
import SearchBox from './components/SearchBox'
import LookupView from './components/LookupView'
import AppShell from './components/AppShell'
import { useLocale } from './i18n/LocaleContext'
import {
  DEFAULT_TREND_LIMIT,
  buildAudienceCandidatePool,
  fetchTrends,
  takeTopTrendsByTraffic,
} from './data/trends'
import { dedupeTrendList, takeTopTrendsByIssueWorth } from './data/issueRank'
import { rankTrendsByAudience } from './data/ageRank'
import { fetchThemeTrends } from './data/themeTrends'
import { archiveDailyTop10, fetchArchivedTrends, todayDateString } from './data/trendsArchive'
import { recordSearchEvent } from './data/searchEvents'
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
  const [searchParams] = useSearchParams()

  const title = decodeURIComponent(keywordParam || '')
  // ?mode=search(검색창)는 소개 + 핫한 이유를 함께 보여주는 통합 검색 화면,
  // 그 외(급상승 목록에서 선택)는 이미 핫한 키워드라 "왜 핫한지" 분석(TrendDetail)을 바로 보여준다.
  const isSearch = searchParams.get('mode') === 'search'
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
      <div className="relative z-[41] flex w-full items-start justify-between gap-3 px-5 pt-4">
        <BackButton onClick={handleBack} />
        <AuthButton />
      </div>
      <div className="mx-auto flex w-full max-w-[840px] flex-col items-center px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <Logo compact onClick={() => navigate('/')} />
        <main className="w-full">
          {isSearch ? (
            <LookupView query={title} region={region} />
          ) : (
            <TrendDetail selectedKeyword={selectedKeyword} region={region} />
          )}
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
  theme,
  setTheme,
  selectedDate,
  setSelectedDate,
}) {
  const { t } = useLocale()
  const isHistoryView = selectedDate !== todayDateString()
  const navigate = useNavigate()
  const [baseTrends, setBaseTrends] = useState([])
  const [baseTrendsKey, setBaseTrendsKey] = useState(null) // `${geo}:${hours}`
  const [trends, setTrends] = useState([])
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState(null)
  const [rankError, setRankError] = useState(null)
  const [isRefiningAudience, setIsRefiningAudience] = useState(false)
  const [viewMode, setViewMode] = useState('lineup') // 'lineup' | 'circle'

  const audienceCacheRef = useRef(new Map())
  const rankRequestIdRef = useRef(0)
  const fetchGenerationRef = useRef(0)
  // 렌더에 직접 쓰이지 않고 getOverallTop 안에서만 읽히므로 state가 아닌 ref로 충분하다.
  const issueTopRef = useRef([])

  const hours = getTimeRangeByCode(timeRange).hours
  const dataKey = `${region}:${hours}`
  const needsAudienceRank = ageBand !== 'ALL' || gender !== 'ALL'
  const audienceCacheKey = `${dataKey}:${ageBand}:${gender}`

  // 테마는 메인과 같은 Google 검색 트렌드 풀을 장르로 나눠서 보여준다(부족하면
  // 서버가 같은 장르의 1주 트렌드로 채운다) — 뉴스 기사가 아니라 실제 검색어다.
  const [themeTrends, setThemeTrends] = useState([])
  const [themeStatus, setThemeStatus] = useState('idle') // 'idle' | 'loading' | 'success' | 'error'
  const [themeError, setThemeError] = useState(null)
  const themeRequestIdRef = useRef(0)
  const themeCacheRef = useRef(new Map())

  const loadThemeTrends = useCallback(
    (currentTheme, currentRegion, currentHours) => {
      const cacheKey = `${currentRegion}:${currentHours}:${currentTheme}`
      const cached = themeCacheRef.current.get(cacheKey)
      if (cached) {
        setThemeTrends(cached)
        setThemeStatus('success')
        setThemeError(null)
        return
      }

      const requestId = ++themeRequestIdRef.current
      setThemeStatus('loading')
      setThemeError(null)

      fetchThemeTrends(currentTheme, currentRegion, currentHours)
        .then((list) => {
          if (requestId !== themeRequestIdRef.current) return
          themeCacheRef.current.set(cacheKey, list)
          setThemeTrends(list)
          setThemeStatus('success')
        })
        .catch((error) => {
          if (requestId !== themeRequestIdRef.current) return
          setThemeError(error.message)
          setThemeStatus('error')
        })
    },
    [],
  )

  useEffect(() => {
    if (isHistoryView || theme === 'ALL') {
      themeRequestIdRef.current += 1
      setThemeStatus('idle')
      setThemeError(null)
      return
    }
    loadThemeTrends(theme, region, hours)
  }, [isHistoryView, theme, region, hours, loadThemeTrends])

  const handleRetryTheme = () => {
    themeCacheRef.current.delete(`${region}:${hours}:${theme}`)
    loadThemeTrends(theme, region, hours)
  }

  // 과거 날짜 보기: 실시간 조회 대신 그날 기록해 둔 스냅샷을 읽는다.
  const [archivedTrends, setArchivedTrends] = useState([])
  const [archiveStatus, setArchiveStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [archiveError, setArchiveError] = useState(null)
  const archiveRequestIdRef = useRef(0)

  const loadArchivedTrends = useCallback((geo, dateStr) => {
    const requestId = ++archiveRequestIdRef.current
    setArchiveStatus('loading')
    setArchiveError(null)

    fetchArchivedTrends(geo, dateStr)
      .then((list) => {
        if (requestId !== archiveRequestIdRef.current) return
        setArchivedTrends(Array.isArray(list) ? list : [])
        setArchiveStatus('success')
      })
      .catch((error) => {
        if (requestId !== archiveRequestIdRef.current) return
        setArchiveError(error.message)
        setArchiveStatus('error')
      })
  }, [])

  useEffect(() => {
    if (!isHistoryView) return
    loadArchivedTrends(region, selectedDate)
  }, [isHistoryView, region, selectedDate, loadArchivedTrends])

  const getOverallTop = useCallback(
    (pool) => {
      // issueTopRef.current is already deduped (dedupeTrendList is idempotent) once set in loadTrends.
      const issueTop = issueTopRef.current
      if (Array.isArray(issueTop) && issueTop.length > 0) {
        return issueTop
      }
      return takeTopTrendsByIssueWorth(pool, DEFAULT_TREND_LIMIT, region)
    },
    [region],
  )

  const rememberAudience = useCallback((cacheKey, ranked) => {
    audienceCacheRef.current.set(cacheKey, ranked)
    writeAudienceCache(cacheKey, ranked)
  }, [])

  // 세그먼트 랭킹 결과 처리 — 세그먼트 변경 effect와 handleRetryRank가 공유한다.
  const runAudienceRanking = useCallback(
    (requestId, candidates) => {
      rankTrendsByAudience(candidates, { ageBand, gender, region })
        .then((ranked) => {
          if (requestId !== rankRequestIdRef.current) return
          rememberAudience(audienceCacheKey, ranked)
          setTrends(dedupeTrendList(ranked, DEFAULT_TREND_LIMIT))
          setIsRefiningAudience(false)
          setStatus('success')
        })
        .catch((error) => {
          if (requestId !== rankRequestIdRef.current) return
          setTrends(
            dedupeTrendList(
              takeTopTrendsByTraffic(baseTrends, DEFAULT_TREND_LIMIT),
              DEFAULT_TREND_LIMIT,
            ),
          )
          setRankError(error.message)
          setIsRefiningAudience(false)
          setStatus('success')
        })
    },
    [ageBand, gender, region, audienceCacheKey, rememberAudience, baseTrends],
  )

  const loadTrends = useCallback(async (isMountedRef, geo, currentHours) => {
    const generation = ++fetchGenerationRef.current
    rankRequestIdRef.current += 1
    setStatus('loading')
    setErrorMessage(null)
    setRankError(null)
    setIsRefiningAudience(false)

    try {
      const data = await fetchTrends(geo, currentHours, { limit: 'all', curate: true })
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return

      const pool = Array.isArray(data?.trends) ? data.trends : Array.isArray(data) ? data : []
      const curated = Array.isArray(data?.curated) ? data.curated : null
      const top = dedupeTrendList(
        curated && curated.length > 0
          ? curated
          : takeTopTrendsByIssueWorth(pool, DEFAULT_TREND_LIMIT, geo),
        DEFAULT_TREND_LIMIT,
      )

      setBaseTrends(pool)
      setBaseTrendsKey(`${geo}:${currentHours}`)
      issueTopRef.current = top
      setTrends(top)
      setStatus('success')
      archiveDailyTop10(geo, top)
    } catch (error) {
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return
      setErrorMessage(error.message)
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    if (isHistoryView) return undefined
    const isMountedRef = { current: true }
    loadTrends(isMountedRef, region, hours)

    return () => {
      isMountedRef.current = false
    }
  }, [isHistoryView, loadTrends, region, hours])

  // 나이대·성별 변경 시 세그먼트 전용 랭킹 구성 (백그라운드)
  useEffect(() => {
    if (isHistoryView || baseTrendsKey !== dataKey || baseTrends.length === 0) return

    const requestId = ++rankRequestIdRef.current

    if (!needsAudienceRank) {
      setTrends(getOverallTop(baseTrends))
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

    // 이슈성 TOP을 보여 두고, 세그먼트 결과로 교체
    setTrends(getOverallTop(baseTrends))
    setStatus('success')
    setRankError(null)
    setIsRefiningAudience(true)

    const candidates = buildAudienceCandidatePool(baseTrends)
    runAudienceRanking(requestId, candidates)
  }, [
    isHistoryView,
    ageBand,
    gender,
    region,
    baseTrends,
    baseTrendsKey,
    dataKey,
    needsAudienceRank,
    audienceCacheKey,
    rememberAudience,
    getOverallTop,
    runAudienceRanking,
  ])

  const handleRetryRank = () => {
    if (!needsAudienceRank || baseTrends.length === 0) {
      loadTrends({ current: true }, region, hours)
      return
    }

    audienceCacheRef.current.delete(audienceCacheKey)
    clearAudienceCache(audienceCacheKey)
    setTrends(getOverallTop(baseTrends))
    setStatus('success')
    setRankError(null)
    setIsRefiningAudience(true)

    const requestId = ++rankRequestIdRef.current
    const candidates = buildAudienceCandidatePool(baseTrends)
    runAudienceRanking(requestId, candidates)
  }

  const handleSearch = (keyword) => {
    recordSearchEvent('search', region, keyword)
    navigate(`/search/${encodeURIComponent(keyword)}?mode=search`, { state: { fromApp: true } })
  }

  const handleSelect = (trend) => {
    if (!isHistoryView) recordSearchEvent('click', region, trend.keyword)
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
      <div className="relative z-[41] flex w-full flex-wrap items-center justify-between gap-y-2 gap-x-2 px-3 pt-3 sm:gap-x-3 sm:px-5 sm:pt-4">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <GlobalSelector
            selectedRegion={region}
            onRegionChange={(code) => setRegion(normalizeRegionCode(code))}
          />
          <DateSelector selectedDate={selectedDate} onChange={setSelectedDate} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ViewModeSelector selectedMode={viewMode} onChange={setViewMode} />
          <AuthButton />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[840px] flex-col items-center px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <Logo />
        <SearchBox onSearch={handleSearch} />
        <main className="w-full transition-[margin] duration-300 ease-out">
          {!isHistoryView && (
            <FilterPanel
              timeRange={timeRange}
              setTimeRange={setTimeRange}
              ageBand={ageBand}
              setAgeBand={setAgeBand}
              gender={gender}
              setGender={setGender}
              theme={theme}
              setTheme={setTheme}
            />
          )}

          {isHistoryView ? (
            <>
              {archiveStatus === 'loading' && <TrendListSkeleton />}
              {archiveStatus === 'error' && (
                <TrendListError
                  title={t('trendsLoadError')}
                  message={archiveError}
                  onRetry={() => loadArchivedTrends(region, selectedDate)}
                />
              )}
              {archiveStatus === 'success' && (
                <div
                  key={`${viewMode}:${selectedDate}`}
                  className="mt-6 [animation:wh-page-in_0.32s_ease-out_both]"
                >
                  {viewMode === 'circle' ? (
                    <TrendCircle trends={archivedTrends} onSelect={handleSelect} />
                  ) : (
                    <TrendList trends={archivedTrends} onSelect={handleSelect} />
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {status === 'loading' && <TrendListSkeleton />}

              {status === 'error' && (
                <TrendListError
                  title={t('trendsLoadError')}
                  message={errorMessage}
                  onRetry={() => loadTrends({ current: true }, region, hours)}
                />
              )}

              {status === 'success' && theme === 'ALL' && (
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
                  <div
                    key={`${viewMode}:${ageBand}:${gender}:${isRefiningAudience}`}
                    className="[animation:wh-page-in_0.32s_ease-out_both]"
                  >
                    {viewMode === 'circle' ? (
                      <TrendCircle trends={trends} onSelect={handleSelect} />
                    ) : (
                      <TrendList trends={trends} onSelect={handleSelect} />
                    )}
                  </div>
                </>
              )}

              {status === 'success' && theme !== 'ALL' && (
                <>
                  {themeStatus === 'loading' && <TrendListSkeleton />}
                  {themeStatus === 'error' && (
                    <TrendListError
                      title={t('trendsLoadError')}
                      message={themeError}
                      onRetry={handleRetryTheme}
                    />
                  )}
                  {themeStatus === 'success' && (
                    <div
                      key={`${viewMode}:${theme}`}
                      className="[animation:wh-page-in_0.32s_ease-out_both]"
                    >
                      {viewMode === 'circle' ? (
                        <TrendCircle trends={themeTrends} onSelect={handleSelect} />
                      ) : (
                        <TrendList trends={themeTrends} onSelect={handleSelect} />
                      )}
                    </div>
                  )}
                </>
              )}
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
  const [theme, setTheme] = useState('ALL')
  const [selectedDate, setSelectedDate] = useState(todayDateString())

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
            theme={theme}
            setTheme={setTheme}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
          />
        }
      />
      <Route path="/search/:keyword" element={<SearchPage region={region} />} />
    </Routes>
  )
}

export default App
