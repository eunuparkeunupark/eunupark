import { useEffect, useState } from 'react'
import {
  ensureDefaultWidgets,
  initialBookmarks,
  parseBookmarks,
  sanitizeBookmarks,
  stringifyBookmarks,
} from '../utils/bookmarkSerialization'
import { useLanguage } from '../i18n/LanguageContext'

const BOOKMARKS_STORAGE_KEY = 'pinit:bookmarks'

// Reads localStorage synchronously as the initial state value (React's lazy-
// initializer pattern for useState), instead of loading inside a useEffect.
// Loading inside an effect fires after the first paint, causing a visible
// flash of the defaults; in React's development StrictMode it also runs
// twice before the loaded state ever commits, which lets the very first
// (still-default) save effect run overwrite the freshly loaded data in
// localStorage. Reading synchronously up front avoids both problems.
function loadStoredBookmarks() {
  try {
    const stored = localStorage.getItem(BOOKMARKS_STORAGE_KEY)
    if (stored) return ensureDefaultWidgets(sanitizeBookmarks(parseBookmarks(stored)))
  } catch (error) {
    console.error('Failed to load saved bookmarks from localStorage:', error)
  }
  return ensureDefaultWidgets(initialBookmarks)
}

// Bookmark state that's mirrored to localStorage on every change, so the
// board survives a page reload without any backend involved.
export function usePersistedBookmarks() {
  const { t } = useLanguage()
  const [bookmarks, setBookmarks] = useState(loadStoredBookmarks)

  // Save: whenever bookmarks change (added, or moved/resized via drag-and-drop).
  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, stringifyBookmarks(bookmarks))
    } catch (error) {
      console.error('Failed to save bookmarks to localStorage:', error)
      alert(t.storageFull)
    }
  }, [bookmarks, t.storageFull])

  return [bookmarks, setBookmarks]
}
