import { GENDERS } from '../data/genders'
import { useLocale } from '../i18n/LocaleContext'
import PillSelector from './PillSelector'

/**
 * 나이대 아래 성별 필터.
 */
function GenderSelector({ selectedGender, onChange }) {
  const { genderLabel } = useLocale()

  return (
    <PillSelector
      options={GENDERS}
      selectedCode={selectedGender}
      onChange={onChange}
      getLabel={(gender) => genderLabel(gender.code)}
    />
  )
}

export default GenderSelector
