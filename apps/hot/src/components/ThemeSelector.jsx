import { THEMES } from '../data/themes'
import { useLocale } from '../i18n/LocaleContext'
import PillSelector from './PillSelector'

function ThemeSelector({ selectedTheme, onChange }) {
  const { themeLabel } = useLocale()

  return (
    <PillSelector
      options={THEMES}
      selectedCode={selectedTheme}
      onChange={onChange}
      getLabel={(theme) => themeLabel(theme.code)}
    />
  )
}

export default ThemeSelector
