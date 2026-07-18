import { useEffect, useRef, useState } from 'react'
import { Check, Image as ImageIcon, Pencil, Plus, RotateCcw, Settings } from 'lucide-react'
import 'react-grid-layout/css/styles.css'
import { usePersistedBookmarks } from './hooks/usePersistedBookmarks'
import { usePersistedBackground } from './hooks/usePersistedBackground'
import { useAuthUser } from './hooks/useAuthUser'
import { useCloudBookmarkSync } from './hooks/useCloudBookmarkSync'
import { useLanguage } from './i18n/LanguageContext'
import BookmarkGrid from './components/BookmarkGrid'
import AddBookmarkModal from './components/AddBookmarkModal'
import EditBookmarkModal from './components/EditBookmarkModal'
import WidgetSettingsModal from './components/WidgetSettingsModal'
import GoogleLoginButton from './components/GoogleLoginButton'

function App() {
  const { t } = useLanguage()
  const {
    bookmarks,
    board,
    setBookmarks,
    updateItem,
    addBookmark,
    deleteBookmark,
    resetLayout,
    replaceBoard,
  } = usePersistedBookmarks()
  const [backgroundImage, setBackgroundImage] = usePersistedBackground()
  const { user, login, logout } = useAuthUser()
  // Syncs shared icon list + separate mobile/desktop position maps.
  const syncError = useCloudBookmarkSync(user, board, replaceBoard)
  const [syncWarningDismissed, setSyncWarningDismissed] = useState(false)
  useEffect(() => {
    setSyncWarningDismissed(false)
  }, [user?.uid])

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [settingsItemId, setSettingsItemId] = useState(null)
  const [isWidgetSettingsOpen, setIsWidgetSettingsOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const fileInputRef = useRef(null)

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
    addBookmark({
      id: `bookmark-${Date.now()}`,
      name,
      url,
      type: 'bookmark',
    })
    setIsModalOpen(false)
  }

  const handleHideWidget = (id) => {
    updateItem(id, { visible: false })
  }

  const handleResetLayout = () => {
    if (!window.confirm(t.resetLayoutConfirm)) return
    // Resets only the current device layout (mobile or desktop).
    resetLayout()
  }

  const settingsItem = bookmarks.find((bookmark) => bookmark.id === settingsItemId) ?? null
  const clockItem = bookmarks.find((bookmark) => bookmark.type === 'clock') ?? null
  const searchItem = bookmarks.find((bookmark) => bookmark.type === 'search') ?? null

  const toolBtn =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white shadow-sm backdrop-blur-md transition-colors hover:bg-white/25 sm:h-11 sm:w-11'

  return (
    <div
      className="relative w-full overflow-hidden bg-cover bg-center bg-no-repeat"
      style={{
        backgroundImage: `url(${backgroundImage})`,
        height: 'var(--app-height)',
        maxHeight: 'var(--app-height)',
      }}
    >
      <div className="absolute inset-0 bg-black/10" />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleBackgroundFileChange}
        className="hidden"
      />

      {/* Home-screen style top bar: profile left, tools right, respects notch. */}
      <div
        className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-6"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <GoogleLoginButton user={user} onLogin={login} onLogout={logout} />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
                className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500/85 text-white shadow-sm backdrop-blur-md sm:h-11 sm:w-11"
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

          {/* Edit-only tools (gallery / add / reset) slide out when pencil is on. */}
          <div
            className={`flex items-center gap-1.5 overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:gap-2 ${
              isEditMode
                ? 'mr-0.5 max-w-[12rem] opacity-100 sm:max-w-[14rem]'
                : 'mr-0 max-w-0 opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={handleBackgroundButtonClick}
              aria-label={t.changeBackground}
              tabIndex={isEditMode ? 0 : -1}
              className={`${toolBtn} ${isEditMode ? 'translate-x-0 scale-100' : 'translate-x-2 scale-90'} transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
            >
              <ImageIcon size={18} className="sm:hidden" />
              <ImageIcon size={20} className="hidden sm:block" />
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label={t.addBookmark}
              tabIndex={isEditMode ? 0 : -1}
              className={`${toolBtn} ${isEditMode ? 'translate-x-0 scale-100' : 'translate-x-2 scale-90'} transition-transform delay-75 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
            >
              <Plus size={20} className="sm:hidden" />
              <Plus size={22} className="hidden sm:block" />
            </button>

            <button
              type="button"
              onClick={handleResetLayout}
              aria-label={t.resetLayout}
              tabIndex={isEditMode ? 0 : -1}
              className={`${toolBtn} ${isEditMode ? 'translate-x-0 scale-100' : 'translate-x-2 scale-90'} transition-transform delay-100 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
            >
              <RotateCcw size={16} className="sm:hidden" />
              <RotateCcw size={18} className="hidden sm:block" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsWidgetSettingsOpen(true)}
            aria-label={t.widgetSettings}
            className={toolBtn}
          >
            <Settings size={18} className="sm:hidden" />
            <Settings size={20} className="hidden sm:block" />
          </button>

          <button
            type="button"
            onClick={() => setIsEditMode((prev) => !prev)}
            aria-label={isEditMode ? t.editDone : t.editWidgets}
            className={`${toolBtn} ${
              isEditMode ? '!bg-white !text-neutral-900 hover:!bg-white/90' : ''
            }`}
          >
            {isEditMode ? (
              <>
                <Check size={18} className="sm:hidden" />
                <Check size={20} className="hidden sm:block" />
              </>
            ) : (
              <>
                <Pencil size={16} className="sm:hidden" />
                <Pencil size={18} className="hidden sm:block" />
              </>
            )}
          </button>
        </div>
      </div>

      <div
        className="relative flex h-full min-h-0 w-full flex-col overflow-hidden"
        style={{
          paddingTop: 'calc(3.25rem + env(safe-area-inset-top, 0px))',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="flex min-h-0 w-full flex-1 flex-col px-2 sm:px-6">
          <BookmarkGrid
            bookmarks={bookmarks}
            onLayoutChange={setBookmarks}
            onDeleteBookmark={deleteBookmark}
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
        onSave={(patch) => updateItem(settingsItem.id, patch)}
      />

      {isWidgetSettingsOpen && (
        <WidgetSettingsModal
          clockItem={clockItem}
          searchItem={searchItem}
          onUpdateClock={(patch) => clockItem && updateItem(clockItem.id, patch)}
          onUpdateSearch={(patch) => searchItem && updateItem(searchItem.id, patch)}
          onClose={() => setIsWidgetSettingsOpen(false)}
        />
      )}
    </div>
  )
}

export default App
