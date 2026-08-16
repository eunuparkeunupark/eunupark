import { TIME_RANGES } from '../data/timeRanges'
import { useLocale } from '../i18n/LocaleContext'
import PillSelector from './PillSelector'

function TimeRangeSelector({ selectedTimeRange, onChange }) {
  const { timeRangeLabel } = useLocale()

  return (
    <PillSelector
      options={TIME_RANGES}
      selectedCode={selectedTimeRange}
      onChange={onChange}
      getLabel={(range) => timeRangeLabel(range.code)}
    />
  )
}

export default TimeRangeSelector
