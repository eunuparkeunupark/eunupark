import { GENDERS } from '../data/genders'
import { useLocale } from '../i18n/LocaleContext'

/**
 * 나이대 아래 성별 필터 pill.
 * 전체 / 여성 / 남성
 */
function GenderSelector({ selectedGender, onChange }) {
  const { genderLabel } = useLocale()

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {GENDERS.map((gender) => {
        const isSelected = gender.code === selectedGender
        return (
          <button
            key={gender.code}
            type="button"
            onClick={() => onChange(gender.code)}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {genderLabel(gender.code)}
          </button>
        )
      })}
    </div>
  )
}

export default GenderSelector
