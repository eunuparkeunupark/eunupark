import { useCallback, useEffect, useRef, useState } from 'react'
import Logo from './components/Logo'
import TrendList from './components/TrendList'
import TrendListSkeleton from './components/TrendListSkeleton'
import TrendListError from './components/TrendListError'
import TrendDetail from './components/TrendDetail'
import RegionSelector from './components/RegionSelector'
import AgeBandSelector from './components/AgeBandSelector'
import { fetchTrends } from './data/trends'
import { rankTrendsByAge } from './data/ageRank'

function App() {
  const [baseTrends, setBaseTrends] = useState([])
  const [baseTrendsGeo, setBaseTrendsGeo] = useState(null)
  const [trends, setTrends] = useState([])
  const [status, setStatus] = useState('loading') // 'loading' | 'success' | 'error' | 'ranking'
  const [errorMessage, setErrorMessage] = useState(null)
  const [rankError, setRankError] = useState(null)
  const [selectedKeyword, setSelectedKeyword] = useState(null)
  const [region, setRegion] = useState('KR')
  const [ageBand, setAgeBand] = useState('ALL')

  const ageRankCacheRef = useRef(new Map())
  const rankRequestIdRef = useRef(0)
  const fetchGenerationRef = useRef(0)

  const loadTrends = useCallback(async (isMountedRef, geo, currentAgeBand) => {
    const generation = ++fetchGenerationRef.current
    rankRequestIdRef.current += 1
    setStatus('loading')
    setErrorMessage(null)
    setRankError(null)
    ageRankCacheRef.current.clear()

    try {
      const data = await fetchTrends(geo)
      if (isMountedRef?.current === false) return
      if (generation !== fetchGenerationRef.current) return

      setBaseTrends(data)
      setBaseTrendsGeo(geo)

      // 나이대 필터가 켜져 있으면 RSS 원순서를 잠깐 보여주지 않고 바로 ranking
      if (currentAgeBand && currentAgeBand !== 'ALL') {
        setStatus('ranking')
      } else {
        setTrends(data)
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
    loadTrends(isMountedRef, region, ageBand)

    return () => {
      isMountedRef.current = false
    }
    // ageBand는 의도적으로 deps에서 제외 — region 변경 시에만 재fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTrends, region])

  // 나이대 변경 시 재정렬 (ALL이면 RSS 원순서)
  useEffect(() => {
    // 현재 region에 해당하는 데이터가 준비되기 전에는 정렬하지 않음
    if (baseTrendsGeo !== region || baseTrends.length === 0) return

    if (ageBand === 'ALL') {
      setTrends(baseTrends)
      setRankError(null)
      setStatus('success')
      return
    }

    const cacheKey = `${region}:${ageBand}`
    const cached = ageRankCacheRef.current.get(cacheKey)
    if (cached) {
      setTrends(cached)
      setRankError(null)
      setStatus('success')
      return
    }

    const requestId = ++rankRequestIdRef.current
    setStatus('ranking')
    setRankError(null)

    rankTrendsByAge(baseTrends, ageBand)
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        ageRankCacheRef.current.set(cacheKey, ranked)
        setTrends(ranked)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        // 리스트는 유지하고 인라인 에러만 표시
        setTrends(baseTrends)
        setRankError(error.message)
        setStatus('success')
      })
  }, [ageBand, baseTrends, baseTrendsGeo, region])

  const handleRetryRank = () => {
    if (ageBand === 'ALL' || baseTrends.length === 0) {
      loadTrends({ current: true }, region, ageBand)
      return
    }

    const cacheKey = `${region}:${ageBand}`
    ageRankCacheRef.current.delete(cacheKey)
    const requestId = ++rankRequestIdRef.current
    setStatus('ranking')
    setRankError(null)

    rankTrendsByAge(baseTrends, ageBand)
      .then((ranked) => {
        if (requestId !== rankRequestIdRef.current) return
        ageRankCacheRef.current.set(cacheKey, ranked)
        setTrends(ranked)
        setStatus('success')
      })
      .catch((error) => {
        if (requestId !== rankRequestIdRef.current) return
        setTrends(baseTrends)
        setRankError(error.message)
        setStatus('success')
      })
  }

  return (
    <div className="relative flex min-h-svh flex-col items-center bg-[#faf9f6] px-6 pb-[max(3rem,env(safe-area-inset-bottom))] pt-14 sm:px-6 sm:pb-16 sm:pt-16">
      {!selectedKeyword && (
        <RegionSelector selectedRegion={region} onChange={setRegion} />
      )}

      <div
        className={`flex w-full max-w-5xl flex-1 flex-col items-center gap-8 sm:gap-14 ${
          selectedKeyword ? 'justify-start' : 'justify-start sm:justify-center'
        }`}
      >
        <Logo />

        <main className="w-full pb-8 sm:pb-0">
          {selectedKeyword ? (
            <TrendDetail
              selectedKeyword={selectedKeyword}
              region={region}
              onBack={() => setSelectedKeyword(null)}
            />
          ) : (
            <>
              <div className="mb-3">
                <AgeBandSelector selectedAgeBand={ageBand} onChange={setAgeBand} />
                <p className="mt-2 text-center text-xs text-neutral-400">
                  나이대는 Google 인구통계가 아니라 AI 추정 관심도입니다 · Google 급상승 검색어 기준
                </p>
              </div>

              {(status === 'loading' || status === 'ranking') && (
                <>
                  {status === 'ranking' && (
                    <p className="mb-4 text-center text-sm text-neutral-500">
                      나이대별 관심도로 정렬 중...
                    </p>
                  )}
                  <TrendListSkeleton />
                </>
              )}

              {status === 'error' && (
                <TrendListError
                  title="트렌드를 불러오지 못했어요"
                  message={errorMessage}
                  onRetry={() => loadTrends({ current: true }, region, ageBand)}
                />
              )}

              {status === 'success' && (
                <>
                  {rankError && (
                    <div className="mb-4 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <span>나이대 정렬에 실패해 기본 순서로 보여요. {rankError}</span>
                      <button
                        type="button"
                        onClick={handleRetryRank}
                        className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-semibold text-white"
                      >
                        다시 시도
                      </button>
                    </div>
                  )}
                  <TrendList
                    trends={trends}
                    onSelect={(trend) =>
                      setSelectedKeyword({
                        title: trend.keyword,
                        newsContext: trend.newsContext,
                        newsItems: trend.newsItems || [],
                      })
                    }
                  />
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default App
