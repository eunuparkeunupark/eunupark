import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { DEFAULT_LOCALE, getLocaleTag, translations } from './translations'

const STORAGE_KEY = 'pinit:language'
const LanguageContext = createContext(null)

function loadLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && translations[stored]) return stored
  } catch {
    // ignore
  }
  return DEFAULT_LOCALE
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(loadLanguage)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language)
    } catch {
      // ignore
    }
    document.documentElement.lang = language
  }, [language])

  const value = useMemo(() => {
    const dict = translations[language] ?? translations[DEFAULT_LOCALE]
    return {
      language,
      setLanguage: (next) => {
        if (translations[next]) setLanguageState(next)
      },
      t: dict,
      localeTag: getLocaleTag(language),
    }
  }, [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
