import { AGE_BANDS } from '../data/ageBands'
import { useLocale } from '../i18n/LocaleContext'
import PillSelector from './PillSelector'

function AgeBandSelector({ selectedAgeBand, onChange }) {
  const { ageBandLabel } = useLocale()

  return (
    <PillSelector
      options={AGE_BANDS}
      selectedCode={selectedAgeBand}
      onChange={onChange}
      getLabel={(band) => ageBandLabel(band.code)}
    />
  )
}

export default AgeBandSelector
