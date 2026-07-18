import { useEffect, useRef, useState } from 'react'
import { Check, Image as ImageIcon, Pencil, Plus, RotateCcw, Settings } from 'lucide-react'
import { bottom } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import { usePersistedBookmarks } from './hooks/usePersistedBookmarks'
import { usePersistedBackground } from './hooks/usePersistedBackground'
import { useAuthUser } from './hooks/useAuthUser'
import { useCloudBookmarkSync } from './hooks/useCloudBookmarkSync'
import { resetLayoutPositions } from './utils/bookmarkSerialization'
import { useLanguage } from './i18n/LanguageContext'
import BookmarkGrid from './components/BookmarkGrid'
import AddBookmarkModal from './components/AddBookmarkModal'
import EditBookmarkModal from './components/EditBookmarkModal'
import WidgetSettingsModal from './components/WidgetSettingsModal'
import GoogleLoginButton from './components/GoogleLoginButton'

function App() {
  const { t } = useLanguage()
  const [bookmarks, setBookmarks] = usePersistedBookmarks()
  const [backgroundImage, setBackgroundImage] = usePersistedBackground()
  const { user, login, logout } = useAuthUser()
  const syncError = useCloudBookmarkSync(user, bookmarks, setBookmarks)
  const [syncWarningDismissed, setSyncWarningDismissed] = useState(false)
  useEffect(() => {
    setSyncWarningDismissed(false)
  }, [user?.uid])

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [settingsItemId, setSettingsItemId] = useState(null)
  const [isWidgetSettingsOpen, setIsWidgetSettingsOpen] = useState(false)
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
    event.target.value = ''
  }

  const handleAddBookmark = ({ name, url }) => {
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

  const handleHideWidget = (id) => {
    handleUpdateBookmark(id, { visible: false })
  }

  const handleResetLayout = () => {
    if (!window.confirm(t.resetLayoutConfirm)) return
    setBookmarks((prev) => resetLayoutPositions(prev))
  }

  const settingsItem = bookmarks.find((bookmark) => bookmark.id === settingsItemId) ?? null
  const clockItem = bookmarks.find((bookmark) => bookmark.type === 'clock') ?? null
  const searchItem = bookmarks.find((bookmark) => bookmark.type === 'search') ?? null

  return (
    <div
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
        {syncError && !syncWarningDismissed && (
          <div className="relative">
            <button
              type="button"
              title={t.syncWarningTitle}
              onClick={() =>
                window.alert(
                  [
                    t.syncBlocked,
                    t.syncBlockedHint,
                    '',
                    `${t.syncErrorLabel}: ${syncError.code ?? syncError.message ?? syncError}`,
                    '',
                    t.syncFixTitle,
                    t.syncFix1,
                    t.syncFix2,
                    t.syncFix3,
                    '',
                    "rules_version = '2';",
                    'service cloud.firestore {',
                    '  match /databases/{database}/documents {',
                    '    match /users/{userId} {',
                    '      allow read, write: if request.auth != null',
                    '        && request.auth.uid == userId;',
                    '    }',
                    '  }',
                    '}',
                    '',
                    t.syncFixNote,
                  ].join('\n'),
                )
              }
              className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-500/85 text-white shadow-sm backdrop-blur-md"
            >
              ⚠
            </button>
            <button
              type="button"
              aria-label={t.dismissWarning}
              onClick={() => setSyncWarningDismissed(true)}
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-800 text-[10px] font-bold text-white"
            >
              ×
            </button>
          </div>
        )}

        <GoogleLoginButton user={user} onLogin={login} onLogout={logout} />

        <button
          type="button"
          onClick={handleBackgroundButtonClick}
          aria-label={t.changeBackground}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          <ImageIcon size={20} />
        </button>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          aria-label={t.addBookmark}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          <Plus size={22} />
        </button>

        <button
          type="button"
          onClick={() => setIsWidgetSettingsOpen(true)}
          aria-label={t.widgetSettings}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
        >
          <Settings size={20} />
        </button>

        {isEditMode && (
          <button
            type="button"
            onClick={handleResetLayout}
            aria-label={t.resetLayout}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
          >
            <RotateCcw size={18} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsEditMode((prev) => !prev)}
          aria-label={isEditMode ? t.editDone : t.editWidgets}
          className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
            isEditMode
              ? 'bg-white text-neutral-900 hover:bg-white/90'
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
            onOpenWidgetSettings={() => setIsWidgetSettingsOpen(true)}
            onHideWidget={handleHideWidget}
            isEditMode={isEditMode}
          />
        </div>
      </div>

      <AddBookmarkModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAdd={handleAddBookmark}
      />

      <EditBookmarkModal
        item={settingsItem}
        onClose={() => setSettingsItemId(null)}
        onSave={(patch) => handleUpdateBookmark(settingsItem.id, patch)}
      />

      {isWidgetSettingsOpen && (
        <WidgetSettingsModal
          clockItem={clockItem}
          searchItem={searchItem}
          onUpdateClock={(patch) => clockItem && handleUpdateBookmark(clockItem.id, patch)}
          onUpdateSearch={(patch) => searchItem && handleUpdateBookmark(searchItem.id, patch)}
          onClose={() => setIsWidgetSettingsOpen(false)}
        />
      )}
    </div>
  )
}

export default App
