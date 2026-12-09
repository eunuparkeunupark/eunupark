import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  getTranslations,
} from './translations'
import { onWaeLang, waeLangChoice } from '../wae/wae-lang.js'

const STORAGE_KEY = 'whyhot.locale'

const LocaleContext = createContext(null)

function readStoredLocale() {
  // 공통 언어 설정(eunupark.com/settings)을 고른 적 있으면 그것이 먼저다. 앱 안에서 고른 다른 언어(ja 등)는 이 앱에만.
  const common = waeLangChoice()
  if (common) return common
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && SUPPORTED_LOCALES.includes(stored)) return stored
  } catch {
    // ignore
  }
  return DEFAULT_LOCALE
}

function interpolate(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] != null ? String(vars[key]) : `{${key}}`,
  )
}

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(readStoredLocale)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // ignore
    }
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => onWaeLang((l) => setLocaleState(l)), [])

  const setLocale = useCallback((next) => {
    if (!SUPPORTED_LOCALES.includes(next)) return
    setLocaleState(next)
  }, [])

  const dict = useMemo(() => getTranslations(locale), [locale])

  const t = useCallback(
    (key, vars) => {
      const value = dict.ui?.[key]
      if (value == null) return key
      return vars ? interpolate(value, vars) : value
    },
    [dict],
  )

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      ageBandLabel: (code) => dict.ageBands?.[code] ?? code,
      genderLabel: (code) => dict.genders?.[code] ?? code,
      themeLabel: (code) => dict.themes?.[code] ?? code,
      timeRangeLabel: (code) => dict.timeRanges?.[String(code)] ?? code,
      regionLabel: (code) => dict.regions?.[code] ?? code,
    }),
    [locale, setLocale, t, dict],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) {
    throw new Error('useLocale must be used within LocaleProvider')
  }
  return ctx
}
