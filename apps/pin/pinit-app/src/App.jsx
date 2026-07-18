import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { Check, Image as ImageIcon, Pencil, Plus } from 'lucide-react'
import { bottom } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import { auth, db, googleProvider } from './firebase'
import BookmarkGrid from './components/BookmarkGrid'
import AddBookmarkModal from './components/AddBookmarkModal'
import GoogleLoginButton from './components/GoogleLoginButton'

const DEFAULT_BACKGROUND_IMAGE_URL =
  'https://images.unsplash.com/photo-1483347756197-71ef80e95f73?q=80&w=2400&auto=format&fit=crop'

const BOOKMARKS_STORAGE_KEY = 'pinit:bookmarks'
const BACKGROUND_STORAGE_KEY = 'pinit:background'

const initialBookmarks = [
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', type: 'bookmark', x: 0, y: 0, w: 1, h: 1 },
  { id: 'x', name: 'X', url: 'https://x.com', type: 'bookmark', x: 1, y: 0, w: 1, h: 1 },
  { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com', type: 'bookmark', x: 2, y: 0, w: 1, h: 1 },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', type: 'bookmark', x: 3, y: 0, w: 1, h: 1 },
]

// The clock and search bar are grid items too (type: 'clock'/'search'
// instead of 'bookmark'), so they can be dragged/resized in edit mode just
// like a bookmark. BookmarkGrid always re-centers these two types itself
// (their x is recomputed from the *current* column count on every render,
// and the clock's w always equals the full column count) - so the x/w
// stored here are only meaningful as an initial guess/fallback and never go
// stale even if the number of columns later changes (e.g. the window is
// resized to a very different width).
const CLOCK_WIDGET = { id: 'widget-clock', type: 'clock', x: 0, y: 0, w: 10, h: 2 }
const SEARCH_WIDGET = { id: 'widget-search', type: 'search', x: 2, y: 2, w: 6, h: 1 }
// How many rows the widgets above occupy, used to push pre-existing
// bookmarks down out of the way the one time they're introduced.
const WIDGETS_ROW_SPAN = 3

// Layouts saved before the clock/search-bar-as-widgets feature only contain
// bookmarks starting at y: 0. Inject the default widgets (once) and shift
// every non-widget item down so nothing ends up overlapping them.
function ensureDefaultWidgets(items) {
  const hasClock = items.some((item) => item.type === 'clock')
  const hasSearch = items.some((item) => item.type === 'search')
  if (hasClock && hasSearch) return items

  const shifted = items.map((item) =>
    item.type === 'clock' || item.type === 'search' ? item : { ...item, y: item.y + WIDGETS_ROW_SPAN },
  )
  return [CLOCK_WIDGET, SEARCH_WIDGET, ...shifted]
}

// A newly added bookmark is given y: Infinity so react-grid-layout auto-places
// it below the existing icons. JSON has no Infinity literal (JSON.stringify
// silently turns it into null), so it needs to survive the round-trip through
// localStorage via this sentinel string.
const INFINITY_SENTINEL = '__Infinity__'

function stringifyBookmarks(bookmarks) {
  return JSON.stringify(bookmarks, (key, value) => (value === Infinity ? INFINITY_SENTINEL : value))
}

function parseBookmarks(json) {
  return JSON.parse(json, (key, value) => (value === INFINITY_SENTINEL ? Infinity : value))
}

// Bookmarks saved before the react-grid-layout v2 fix may still have
// y: Infinity baked into localStorage/Firestore from the old (broken) add
// logic. Heal any such leftovers by placing them at the bottom, same as a
// freshly added bookmark would be.
function sanitizeBookmarks(bookmarks) {
  const sanitized = []
  for (const bookmark of bookmarks) {
    if (Number.isFinite(bookmark.y)) {
      sanitized.push(bookmark)
    } else {
      sanitized.push({ ...bookmark, y: bottom(sanitized) })
    }
  }
  return sanitized
}

// Firestore rejects Infinity values outright (unlike JSON.stringify, which
// merely mangles them), so bookmarks need the same sentinel swap before being
// written to, or after being read from, a user's cloud document.
function toFirestoreBookmarks(bookmarks) {
  return bookmarks.map((bookmark) => ({
    ...bookmark,
    y: bookmark.y === Infinity ? INFINITY_SENTINEL : bookmark.y,
  }))
}

function fromFirestoreBookmarks(bookmarks) {
  return bookmarks.map((bookmark) => ({
    ...bookmark,
    y: bookmark.y === INFINITY_SENTINEL ? Infinity : bookmark.y,
  }))
}

// These read localStorage synchronously as the initial state value (React's
// lazy-initializer pattern for useState), instead of loading inside a
// useEffect. Loading inside an effect fires after the first paint, causing a
// visible flash of the defaults; in React's development StrictMode it also
// runs twice before the loaded state ever commits, which lets the very first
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

function loadStoredBackground() {
  try {
    const stored = localStorage.getItem(BACKGROUND_STORAGE_KEY)
    if (stored) return stored
  } catch (error) {
    console.error('Failed to load saved background from localStorage:', error)
  }
  return DEFAULT_BACKGROUND_IMAGE_URL
}

function App() {
  const [bookmarks, setBookmarks] = useState(loadStoredBookmarks)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [backgroundImage, setBackgroundImage] = useState(loadStoredBackground)
  const [user, setUser] = useState(null)
  // Android-widget-style customize mode: toggled by the pencil button. While
  // active, bookmarks show a grid overlay and can be dragged/resized; while
  // inactive they behave as plain, static links.
  const [isEditMode, setIsEditMode] = useState(false)
  const fileInputRef = useRef(null)

  // Always holds the latest bookmarks so the async cloud-fetch effect below
  // can read the current value without depending on `bookmarks` (which would
  // re-trigger the Firestore fetch on every local edit).
  const bookmarksRef = useRef(bookmarks)
  useEffect(() => {
    bookmarksRef.current = bookmarks
  }, [bookmarks])

  // Guards against the cloud fetch (which calls setBookmarks) immediately
  // triggering a redundant write straight back to Firestore.
  const skipNextCloudSaveRef = useRef(false)
  // Set to the signed-in uid once that user's initial cloud fetch/upload has
  // finished, so the "save to Firestore" effect doesn't race ahead of it and
  // overwrite cloud data with stale local data right after login.
  const cloudSyncReadyUidRef = useRef(null)

  // Track the current Firebase Auth user (null when signed out).
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
    })
    return unsubscribe
  }, [])

  // Load: when a user logs in, pull their bookmarks down from Firestore. If
  // they have no cloud data yet (first login), upload the current local
  // bookmarks so the cloud copy is seeded from this device.
  useEffect(() => {
    if (!user) {
      cloudSyncReadyUidRef.current = null
      return
    }

    let isCancelled = false

    ;(async () => {
      try {
        const userDocRef = doc(db, 'users', user.uid)
        const snapshot = await getDoc(userDocRef)
        if (isCancelled) return

        const cloudBookmarks = snapshot.data()?.bookmarks
        if (Array.isArray(cloudBookmarks)) {
          skipNextCloudSaveRef.current = true
          setBookmarks(ensureDefaultWidgets(sanitizeBookmarks(fromFirestoreBookmarks(cloudBookmarks))))
        } else {
          await setDoc(userDocRef, { bookmarks: toFirestoreBookmarks(bookmarksRef.current) })
        }
      } catch (error) {
        console.error('Firestore에서 북마크를 불러오지 못했습니다:', error)
      } finally {
        if (!isCancelled) cloudSyncReadyUidRef.current = user.uid
      }
    })()

    return () => {
      isCancelled = true
    }
  }, [user])

  // Save: whenever bookmarks change while logged in, mirror them to
  // Firestore so the same layout shows up after logging in on another
  // device/browser.
  useEffect(() => {
    if (!user || cloudSyncReadyUidRef.current !== user.uid) return
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false
      return
    }

    setDoc(doc(db, 'users', user.uid), { bookmarks: toFirestoreBookmarks(bookmarks) }, { merge: true }).catch(
      (error) => console.error('Firestore에 북마크를 저장하지 못했습니다:', error),
    )
  }, [bookmarks, user])

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (error) {
      console.error('Google 로그인에 실패했습니다:', error)
    }
  }

  const handleLogout = async () => {
    try {
      await signOut(auth)
    } catch (error) {
      console.error('로그아웃에 실패했습니다:', error)
    }
  }

  // Save: whenever bookmarks change (added, or moved/resized via drag-and-drop).
  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, stringifyBookmarks(bookmarks))
    } catch (error) {
      console.error('Failed to save bookmarks to localStorage:', error)
      alert('저장 공간이 부족해서 북마크를 저장하지 못했습니다.')
    }
  }, [bookmarks])

  // Save: whenever the background image changes (default URL or an uploaded photo).
  useEffect(() => {
    try {
      localStorage.setItem(BACKGROUND_STORAGE_KEY, backgroundImage)
    } catch (error) {
      console.error('Failed to save background image to localStorage:', error)
      alert('이미지 용량이 너무 큽니다.')
    }
  }, [backgroundImage])

  const handleLayoutChange = (updatedBookmarks) => {
    setBookmarks(updatedBookmarks)
  }

  const handleBackgroundButtonClick = () => {
    fileInputRef.current?.click()
  }

  const handleBackgroundFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBackgroundImage(reader.result)
      }
    }
    reader.readAsDataURL(file)

    // Allow selecting the same file again later.
    event.target.value = ''
  }

  const handleAddBookmark = ({ name, url }) => {
    // react-grid-layout v2 dropped v1's "y: Infinity auto-places at the
    // bottom" behavior; it now expects the app to compute the next free row
    // itself via the exported `bottom()` helper.
    const newBookmark = {
      id: `bookmark-${Date.now()}`,
      name,
      url,
      type: 'bookmark',
      x: 0,
      y: bottom(bookmarks),
      w: 1,
      h: 1,
    }
    setBookmarks((prev) => [...prev, newBookmark])
    setIsModalOpen(false)
  }

  const handleDeleteBookmark = (id) => {
    setBookmarks((prev) => prev.filter((bookmark) => bookmark.id !== id))
  }

  return (
    <div
      className="relative min-h-screen w-full bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url(${backgroundImage})` }}
    >
      <div className="absolute inset-0 bg-black/10" />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleBackgroundFileChange}
        className="hidden"
      />

      <div className="absolute right-6 top-6 z-20 flex items-center gap-3">
        <GoogleLoginButton user={user} onLogin={handleGoogleLogin} onLogout={handleLogout} />

        <button
          type="button"
          onClick={handleBackgroundButtonClick}
          aria-label="배경 변경"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          <ImageIcon size={20} />
        </button>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          aria-label="북마크 추가"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          <Plus size={22} />
        </button>

        <button
          type="button"
          onClick={() => setIsEditMode((prev) => !prev)}
          aria-label={isEditMode ? '편집 완료' : '위젯 편집'}
          className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
            isEditMode
              ? 'bg-purple-500 text-white hover:bg-purple-600'
              : 'bg-white/15 text-white hover:bg-white/25'
          }`}
        >
          {isEditMode ? <Check size={20} /> : <Pencil size={18} />}
        </button>
      </div>

      <div className="relative flex min-h-screen w-full flex-col items-center pt-24 sm:pt-28">
        <div className="flex w-full flex-1 flex-col px-6">
          <BookmarkGrid
            bookmarks={bookmarks}
            onLayoutChange={handleLayoutChange}
            onDeleteBookmark={handleDeleteBookmark}
            isEditMode={isEditMode}
          />
        </div>
      </div>

      <AddBookmarkModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAdd={handleAddBookmark}
      />
    </div>
  )
}

export default App
