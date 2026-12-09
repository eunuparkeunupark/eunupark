import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Pencil, Plus, RotateCcw, Settings } from 'lucide-react'
import 'react-grid-layout/css/styles.css'
import { usePersistedBookmarks } from './hooks/usePersistedBookmarks'
import { useAuthUser } from './hooks/useAuthUser'
import { useCloudBookmarkSync } from './hooks/useCloudBookmarkSync'
import { useLanguage } from './i18n/LanguageContext'
import BookmarkGrid from './components/BookmarkGrid'
import AddBookmarkModal from './components/AddBookmarkModal'
import EditBookmarkModal from './components/EditBookmarkModal'
import WidgetSettingsModal from './components/WidgetSettingsModal'
import ProfileMenu from './components/ProfileMenu'
import { t as waeT } from './wae/wae-lang.js'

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
    breakpoint,
    grid,
    density,
    setDensity,
  } = usePersistedBookmarks()
  const { user, ready, login, logout } = useAuthUser()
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

  const handleAddBookmark = ({ name, url, icon }) => {
    addBookmark({
      id: `bookmark-${Date.now()}`,
      name,
      url,
      ...(icon ? { icon } : {}),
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

  // 공통 규격(wae.css .w-icon-btn): 흰 원 + 옅은 그림자
  const toolBtn = 'w-icon-btn shrink-0'

  // 로그인 전에는 쓸 수 없다. 세션 확인 중에는 로고만.
  if (!user) {
    return (
      <div className="w-gate">
        <span className="w-logo w-logo-gate" aria-label="WhyPin">
          <span className="w-logo-why">Why</span>
          <span className="w-logo-name">Pin</span>
        </span>
        {ready && (
          <button type="button" className="w-btn w-lg" onClick={login}>
            {waeT('login')}
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      className="relative w-full overflow-hidden bg-[#fafafa]"
      style={{
        height: 'var(--app-height)',
        maxHeight: 'var(--app-height)',
      }}
    >
      {/* 공통 헤더: 왼쪽 위 로고, 오른쪽 위 도구 + 프로필 */}
      <header className="w-header absolute inset-x-0 top-0 z-20" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="w-header-left">
          <span className="w-logo" aria-label="WhyPin">
            <span className="w-logo-why">Why</span>
            <span className="w-logo-name">Pin</span>
          </span>
        </div>
        <div className="w-header-center" />
        <div className="w-header-right">
          {syncError && !syncWarningDismissed && (
            <button
              type="button"
              title={t.syncBlocked}
              aria-label={t.syncBlocked}
              onClick={() => {
                window.alert(`${t.syncBlocked}\n${t.syncErrorLabel}: ${syncError.code ?? syncError.message ?? syncError}`)
                setSyncWarningDismissed(true)
              }}
              className={`${toolBtn} !text-[#8a5a00]`}
            >
              <AlertTriangle size={18} />
            </button>
          )}

          {/* 편집 중에만 보이는 도구 */}
          {isEditMode && (
            <button type="button" onClick={handleResetLayout} aria-label={t.resetLayout} title={t.resetLayout} className={toolBtn}>
              <RotateCcw size={16} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsWidgetSettingsOpen(true)}
            aria-label={t.widgetSettings}
            title={t.widgetSettings}
            className={toolBtn}
          >
            <Settings size={18} />
          </button>

          <button
            type="button"
            onClick={() => setIsEditMode((prev) => !prev)}
            aria-label={isEditMode ? t.editDone : t.editWidgets}
            title={isEditMode ? t.editDone : t.editWidgets}
            className={`${toolBtn} ${isEditMode ? '!bg-[#16181d] !text-white' : ''}`}
          >
            {isEditMode ? <Check size={18} /> : <Pencil size={16} />}
          </button>

          <ProfileMenu user={user} onLogout={logout} />
        </div>
      </header>

      {/* 북마크 추가: 오른쪽 아래 + 버튼 */}
      <button type="button" className="w-fab" onClick={() => setIsModalOpen(true)} aria-label={t.addBookmark} title={t.addBookmark}>
        <Plus size={24} />
      </button>

      <div
        className="relative flex h-full min-h-0 w-full flex-col overflow-hidden"
        style={{
          paddingTop: 'calc(var(--w-header-h) + env(safe-area-inset-top, 0px))',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="flex min-h-0 w-full flex-1 flex-col px-2 sm:px-6">
          <BookmarkGrid
            bookmarks={bookmarks}
            grid={grid}
            breakpoint={breakpoint}
            density={density}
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
        bookmarks={bookmarks}
        onShowWidget={(id) => updateItem(id, { visible: true })}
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
          density={density}
          onChangeDensity={setDensity}
          onUpdateClock={(patch) => clockItem && updateItem(clockItem.id, patch)}
          onUpdateSearch={(patch) => searchItem && updateItem(searchItem.id, patch)}
          onClose={() => setIsWidgetSettingsOpen(false)}
        />
      )}
    </div>
  )
}

export default App
