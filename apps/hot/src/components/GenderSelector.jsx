import { GENDERS } from '../data/genders'
import { useLocale } from '../i18n/LocaleContext'
import PillSelector from './PillSelector'

const GENDER_GLYPHS = {
  male: '♂️',
  female: '♀️',
}

/**
 * 나이대 아래 성별 필터. 전체 = 텍스트, 여성/남성 = ♂️♀️ 이모지.
 */
function GenderSelector({ selectedGender, onChange }) {
  const { genderLabel } = useLocale()

  return (
    <PillSelector
      options={GENDERS}
      selectedCode={selectedGender}
      onChange={onChange}
      getLabel={(gender) => GENDER_GLYPHS[gender.code] || genderLabel(gender.code)}
    />
  )
}

export default GenderSelector
