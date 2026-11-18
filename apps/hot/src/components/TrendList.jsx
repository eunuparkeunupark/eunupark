import { useLocale } from '../i18n/LocaleContext'
import TrendRow from './TrendRow'

/**
 * 트렌드 1~10위.
 * 데스크톱: grid-auto-flow:column 2열 (1~5 왼쪽 / 6~10 오른쪽), 772px.
 */
function TrendList({ trends, onSelect }) {
  const { t } = useLocale()

  if (!trends || trends.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-6 py-14 text-center">
        <p className="text-base font-semibold text-wh-text">{t('emptyTrendsTitle')}</p>
        <p className="mt-1 text-sm text-wh-muted">{t('emptyTrendsHint')}</p>
      </div>
    )
  }

  return (
    <ul
      className="m-0 mx-auto grid w-full max-w-[772px] list-none [grid-auto-flow:column] grid-cols-2 gap-x-2.5 gap-y-3 p-0
        [grid-template-rows:repeat(5,auto)] sm:[grid-template-columns:repeat(2,minmax(0,330px))]
        sm:justify-center sm:gap-x-[clamp(20px,6vw,84px)] sm:gap-y-[18px]"
    >
      {trends.map((trend) => (
        <TrendRow key={`${trend.rank}-${trend.keyword}`} trend={trend} onSelect={onSelect} />
      ))}
    </ul>
  )
}

export default TrendList
