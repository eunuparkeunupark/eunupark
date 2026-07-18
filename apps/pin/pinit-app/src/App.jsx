import { useRef, useState } from 'react'
import { Check, Image as ImageIcon, Pencil, Plus } from 'lucide-react'
import { bottom } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import { usePersistedBookmarks } from './hooks/usePersistedBookmarks'
import { usePersistedBackground } from './hooks/usePersistedBackground'
import { useAuthUser } from './hooks/useAuthUser'
import { useCloudBookmarkSync } from './hooks/useCloudBookmarkSync'
import BookmarkGrid from './components/BookmarkGrid'
import AddBookmarkModal from './components/AddBookmarkModal'
import EditBookmarkModal from './components/EditBookmarkModal'
import ClockSettingsModal from './components/ClockSettingsModal'
import GoogleLoginButton from './components/GoogleLoginButton'

function App() {
  const [bookmarks, setBookmarks] = usePersistedBookmarks()
  const [backgroundImage, setBackgroundImage] = usePersistedBackground()
  const { user, login, logout } = useAuthUser()
  const syncError = useCloudBookmarkSync(user, bookmarks, setBookmarks)

  const [isModalOpen, setIsModalOpen] = useState(false)
  // The bookmark/clock currently open in the settings modal (X 옆의 설정
  // 버튼으로 여는 편집창), or null when no settings modal is open.
  const [settingsItemId, setSettingsItemId] = useState(null)
  // Android-widget-style customize mode: toggled by the pencil button. While
  // active, bookmarks show a grid overlay and can be dragged/resized; while
  // inactive they behave as plain, static links.
  const [isEditMode, setIsEditMode] = useState(false)
  const fileInputRef = useRef(null)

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

  const handleUpdateBookmark = (id, patch) => {
    setBookmarks((prev) => prev.map((bookmark) => (bookmark.id === id ? { ...bookmark, ...patch } : bookmark)))
  }

  const settingsItem = bookmarks.find((bookmark) => bookmark.id === settingsItemId) ?? null

  return (
    <div
      // Fixed to the viewport (not just min-height) and clipped, so the
      // whole page can never grow taller than the screen and scroll - the
      // grid below is bounded to fit whatever's left of this exact height
      // (see BookmarkGrid's maxRows).
      className="relative h-screen w-full overflow-hidden bg-cover bg-center bg-no-repeat"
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
        {/* Cloud sync failures (most commonly Firestore security rules
            blocking the read/write) used to only be logged to the console,
            so they were invisible - this makes them visible so it's obvious
            *something* is wrong instead of silently not syncing. */}
        {syncError && (
          <span
            title={`클라우드 동기화 실패 (다른 기기와 연동되지 않습니다): ${syncError.code ?? syncError.message ?? syncError}`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/80 text-white backdrop-blur-md"
          >
            ⚠
          </span>
        )}

        <GoogleLoginButton user={user} onLogin={login} onLogout={logout} />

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

      <div className="relative flex h-full w-full flex-col items-center pt-24 sm:pt-28">
        <div className="flex w-full flex-1 flex-col px-6">
          <BookmarkGrid
            bookmarks={bookmarks}
            onLayoutChange={handleLayoutChange}
            onDeleteBookmark={handleDeleteBookmark}
            onOpenSettings={(item) => setSettingsItemId(item.id)}
            isEditMode={isEditMode}
          />
        </div>
      </div>

      <AddBookmarkModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAdd={handleAddBookmark}
      />

      {settingsItem?.type === 'clock' && (
        <ClockSettingsModal
          item={settingsItem}
          onClose={() => setSettingsItemId(null)}
          onSave={(patch) => handleUpdateBookmark(settingsItem.id, patch)}
        />
      )}

      {settingsItem && settingsItem.type !== 'clock' && (
        <EditBookmarkModal
          item={settingsItem}
          onClose={() => setSettingsItemId(null)}
          onSave={(patch) => handleUpdateBookmark(settingsItem.id, patch)}
        />
      )}
    </div>
  )
}

export default App
