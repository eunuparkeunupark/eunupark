import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'

const BACKGROUND_STORAGE_KEY = 'pinit:background'
const DEFAULT_BACKGROUND_IMAGE_URL =
  'https://images.unsplash.com/photo-1483347756197-71ef80e95f73?q=80&w=2400&auto=format&fit=crop'

function loadStoredBackground() {
  try {
    const stored = localStorage.getItem(BACKGROUND_STORAGE_KEY)
    if (stored) return stored
  } catch (error) {
    console.error('Failed to load saved background from localStorage:', error)
  }
  return DEFAULT_BACKGROUND_IMAGE_URL
}

// Background image (as a URL or an uploaded photo's base64 data URL),
// mirrored to localStorage on every change. Kept device-local (not synced to
// Firestore) since a full-size photo would blow past Firestore's 1MB
// document limit.
export function usePersistedBackground() {
  const { t } = useLanguage()
  const [backgroundImage, setBackgroundImage] = useState(loadStoredBackground)

  useEffect(() => {
    try {
      localStorage.setItem(BACKGROUND_STORAGE_KEY, backgroundImage)
    } catch (error) {
      console.error('Failed to save background image to localStorage:', error)
      alert(t.imageTooLarge)
    }
  }, [backgroundImage, t.imageTooLarge])

  return [backgroundImage, setBackgroundImage]
}
