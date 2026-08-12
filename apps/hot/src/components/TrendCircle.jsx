import { useMemo } from 'react'
import { useLocale } from '../i18n/LocaleContext'
import { dedupeTrendList, normalizeKey } from '../data/issueRank'

/**
 * 원형 배치:
 * - 크기 = 순위(1위 최대 … 10위 최소). 검색량이 아니라 랭킹 기준.
 * - 2~10위와 1위 사이 가장자리 간격(GAP)은 모두 동일.
 * - 이웃끼리도 안 겹치게 각도 배치.
 */

const BUBBLE_COLORS = [
  '#F4D03F',
  '#E74C3C',
  '#AF7AC5',
  '#58D68D',
  '#5DADE2',
  '#E67E22',
  '#F1948A',
  '#48C9B0',
  '#BB8FCE',
  '#85C1E9',
]

/** 순위별 지름(%). 차이가 크게: 1≫10 */
const RANK_DIAMETERS = [40, 29, 26, 21, 18.5, 15.5, 14, 12.5, 10.5, 9]

const EDGE_GAP = 0.6 // 이웃 원끼리
const CENTER_GAP = 0.9 // 1위와 2~10위 사이 (모두 동일)
const FILL_RADIUS = 48 // 프레임을 항상 이 반지름(%)까지 꽉 채우도록 스케일

function diameterForRank(rank) {
  const r = Math.max(1, Math.min(10, Number(rank) || 10))
  return RANK_DIAMETERS[r - 1]
}

function minAngleBetween(ra, rb, orbitA, orbitB, gap) {
  // 두 원이 서로 다른 궤도에 있을 때 중심 거리^2 = oa^2+ob^2-2*oa*ob*cosθ
  // 필요 거리 = ra+rb+gap
  const need = ra + rb + gap
  const oa = orbitA
  const ob = orbitB
  const cosNum = oa * oa + ob * ob - need * need
  const cosDen = 2 * oa * ob
  if (cosDen <= 0) return Math.PI / 2
  const cos = Math.max(-1, Math.min(1, cosNum / cosDen))
  return Math.acos(cos)
}

function layoutBubbles(trends) {
  // dedupeTrendList() already guarantees unique normalized keywords and
  // normalizes each keyword's text, so no extra dedupe pass is needed here.
  const strict = dedupeTrendList(trends, 10)
  if (strict.length === 0) return []

  const items = strict.map((trend, index) => {
    const rank = index + 1
    return {
      trend: { ...trend, rank },
      d: diameterForRank(rank),
      color: BUBBLE_COLORS[index % BUBBLE_COLORS.length],
      key: normalizeKey(trend.keyword),
    }
  })

  const [center, ...others] = items
  const placed = [{ ...center, x: 50, y: 50 }]
  if (others.length === 0) return placed

  const centerR = center.d / 2

  // 1위와 가장자리 간격이 모두 CENTER_GAP 이 되도록
  // orbit_i = R1 + Ri + CENTER_GAP  → 큰 원일수록 중심은 더 바깥
  others.forEach((item) => {
    item.orbit = centerR + item.d / 2 + CENTER_GAP
  })

  // 항상 프레임을 FILL_RADIUS까지 꽉 채우도록 스케일 (넘칠 때뿐 아니라 남을 때도)
  let maxReach = 0
  others.forEach((o) => {
    maxReach = Math.max(maxReach, o.orbit + o.d / 2)
  })
  if (maxReach > 0) {
    const scale = FILL_RADIUS / maxReach
    center.d *= scale
    const newCenterR = center.d / 2
    others.forEach((o) => {
      o.d *= scale
      o.orbit = newCenterR + o.d / 2 + CENTER_GAP * scale
    })
  }

  const n = others.length
  const angles = []
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n
    const a = others[i]
    const b = others[j]
    // 각도 계산용으로 평균 궤도 사용 (거의 비슷함)
    const orbitAvg = (a.orbit + b.orbit) / 2
    angles.push(
      minAngleBetween(a.d / 2, b.d / 2, orbitAvg, orbitAvg, EDGE_GAP),
    )
  }
  const angleSum = angles.reduce((s, a) => s + a, 0)
  const extra = Math.max(0, Math.PI * 2 - angleSum) / n

  // 위에서 시계방향 2→10
  let theta = -Math.PI / 2
  others.forEach((item, i) => {
    placed.push({
      ...item,
      x: 50 + item.orbit * Math.cos(theta),
      y: 50 + item.orbit * Math.sin(theta),
    })
    theta += angles[i] + extra
  })

  return placed
}

function fontClassForSize(d) {
  if (d >= 26) return 'text-sm sm:text-base'
  if (d >= 18) return 'text-xs sm:text-sm'
  if (d >= 13) return 'text-[11px] leading-tight'
  return 'text-[10px] leading-tight'
}

/** 버블 하나에 붙일 "왜 핫한지" 미니 미리보기 한 줄. */
function whySnippet(trend) {
  if (trend?.newsHeadline) return trend.newsHeadline
  const firstNewsTitle = Array.isArray(trend?.newsItems)
    ? trend.newsItems.find((item) => item?.title)?.title
    : null
  if (firstNewsTitle) return firstNewsTitle
  if (trend?.newsContext) return trend.newsContext
  if (Array.isArray(trend?.relatedQueries) && trend.relatedQueries.length > 0) {
    return trend.relatedQueries.slice(0, 3).join(' · ')
  }
  return ''
}

function TrendBubble({ item, index, onSelect, t, wrapperClassName = '' }) {
  const { trend, x, y, d, color, key } = item
  const snippet = whySnippet(trend)

  return (
    <div
      className={`group absolute -translate-x-1/2 -translate-y-1/2 ${wrapperClassName}`}
      style={{ left: `${x}%`, top: `${y}%`, width: `${d}%`, height: `${d}%` }}
    >
      <button
        type="button"
        onClick={() => onSelect(trend)}
        title={`${trend.rank}. ${trend.keyword}${trend.traffic ? ` · ${trend.traffic}` : ''}`}
        className="relative flex h-full w-full flex-col items-center justify-center rounded-full
          px-2.5 text-center shadow-[0_12px_28px_-10px_rgba(0,0,0,0.22)]
          transition-transform duration-200 ease-out hover:scale-105
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        style={{
          backgroundColor: color,
          animation: `fade-in 0.45s ease-out ${index * 35}ms both`,
        }}
      >
        <span
          className={`font-bold tabular-nums text-neutral-900/55 ${
            d >= 22 ? 'text-sm' : 'text-[10px]'
          }`}
        >
          {trend.rank}
        </span>
        <span
          className={`mt-0.5 line-clamp-2 w-full break-keep font-bold tracking-tight text-neutral-900 ${fontClassForSize(d)}`}
        >
          {trend.keyword}
        </span>
      </button>

      {/* hover mini-preview: "왜 핫한지" 한 줄 + 바로가기 버튼 */}
      <div
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-40 -translate-x-1/2 scale-95 opacity-0
          transition-all duration-150 ease-out
          group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100
          group-focus-within:pointer-events-auto group-focus-within:scale-100 group-focus-within:opacity-100"
      >
        <div className="rounded-xl bg-neutral-900/95 p-2.5 text-left shadow-xl">
          <p className="line-clamp-2 text-[11px] leading-snug text-white/90">
            {snippet || t('circleWhyFallback')}
          </p>
          <button
            type="button"
            onClick={() => onSelect(trend)}
            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-neutral-900 transition-colors hover:bg-neutral-100"
          >
            {t('viewTrendCta')}
          </button>
        </div>
        <div className="mx-auto -mt-1 h-2 w-2 rotate-45 bg-neutral-900/95" />
      </div>
    </div>
  )
}

function TrendCircle({ trends, onSelect }) {
  const { t } = useLocale()

  const visible = useMemo(() => layoutBubbles(trends || []), [trends])
  const [center, ...others] = visible

  if (!trends || trends.length === 0 || visible.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-6 py-14 text-center">
        <p className="text-base font-semibold text-neutral-900">{t('emptyTrendsTitle')}</p>
        <p className="mt-1 text-sm text-neutral-500">{t('emptyTrendsHint')}</p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-xl animate-[fade-in_0.45s_ease-out]">
      <div className="relative mx-auto aspect-square w-full max-w-[min(100%,30rem)]">
        {/* 1위: hover하면 2~10위가 그 주위로 회전한다 (peer) */}
        <TrendBubble
          item={center}
          index={0}
          onSelect={onSelect}
          t={t}
          wrapperClassName="peer z-[6]"
        />

        {/* 2~10위: 1위 hover 시 궤도 회전 */}
        <div
          className="pointer-events-none absolute inset-0 z-[2] origin-center transition-transform duration-[2200ms] ease-in-out peer-hover:rotate-[360deg]"
        >
          {others.map((item, index) => (
            <TrendBubble
              key={item.key}
              item={item}
              index={index + 1}
              onSelect={onSelect}
              t={t}
              wrapperClassName="pointer-events-auto"
            />
          ))}
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-neutral-400">{t('circleSizeHint')}</p>
    </div>
  )
}

export default TrendCircle
