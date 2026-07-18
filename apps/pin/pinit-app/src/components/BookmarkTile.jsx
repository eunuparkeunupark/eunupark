import { useRef } from 'react'
import { Settings, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

// Movement beyond this many pixels between mousedown and click is
// treated as a drag, not a click, so it won't navigate to the URL.
const CLICK_DRAG_THRESHOLD_PX = 5

// Matched by BookmarkGrid's dragConfig.cancel so pressing either button
// never starts a react-grid-layout drag.
export const DELETE_BUTTON_CLASS = 'bookmark-delete-handle'
export const SETTINGS_BUTTON_CLASS = 'bookmark-settings-handle'

function getFaviconUrl(url) {
  try {
    const { hostname } = new URL(url)
    return `https://www.google.com/s2/favicons?sz=128&domain=${hostname}`
  } catch {
    return null
  }
}

function BookmarkTile({ bookmark, onDelete, onOpenSettings, isEditMode }) {
  const { t } = useLanguage()
  const faviconUrl = getFaviconUrl(bookmark.url)
  const pointerDownPositionRef = useRef(null)

  const handleMouseDown = (event) => {
    pointerDownPositionRef.current = { x: event.clientX, y: event.clientY }
  }

  const handleClick = (event) => {
    const downPosition = pointerDownPositionRef.current
    pointerDownPositionRef.current = null

    // While customizing (moving), taps should never navigate away — same as
    // tapping an app icon while rearranging an Android home screen.
    if (isEditMode) {
      event.preventDefault()
      return
    }

    if (!downPosition) return

    const distance = Math.hypot(
      event.clientX - downPosition.x,
      event.clientY - downPosition.y,
    )

    // The mouse moved too far between press and release, so this was a
    // drag-to-reposition, not an intentional click. Cancel navigation.
    if (distance > CLICK_DRAG_THRESHOLD_PX) {
      event.preventDefault()
    }
  }

  const handleDeleteClick = (event) => {
    event.preventDefault()
    event.stopPropagation()
    onDelete(bookmark.id)
  }

  const handleSettingsClick = (event) => {
    event.preventDefault()
    event.stopPropagation()
    onOpenSettings(bookmark)
  }

  return (
    <div className="group relative h-full w-full">
      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        onDragStart={(event) => event.preventDefault()}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        className={`flex h-full w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 text-white transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform [@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:scale-110 active:scale-105 sm:gap-2 sm:px-2 sm:py-3 ${
          isEditMode ? 'cursor-move' : 'cursor-grab active:cursor-grabbing [@media(hover:hover)]:hover:bg-white/10'
        }`}
      >
        <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[1.15rem] shadow-lg sm:h-14 sm:w-14 sm:rounded-2xl">
          {faviconUrl ? (
            <img
              src={faviconUrl}
              alt=""
              draggable={false}
              className="h-full w-full rounded-[1.15rem] object-cover sm:rounded-2xl"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-[1.15rem] bg-white/20 text-base font-semibold text-white backdrop-blur-sm sm:rounded-2xl sm:text-lg">
              {bookmark.name.charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <span className="max-w-full truncate text-[11px] font-medium drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)] sm:text-sm">
          {bookmark.name}
        </span>
      </a>

      <div
        className={`absolute right-1 top-1 z-10 flex items-center gap-1 transition-opacity ${
          isEditMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <button
          type="button"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={handleSettingsClick}
          aria-label={t.settingsFor(bookmark.name)}
          className={`${SETTINGS_BUTTON_CLASS} flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-colors hover:bg-neutral-500`}
        >
          <Settings size={11} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={handleDeleteClick}
          aria-label={t.deleteFor(bookmark.name)}
          className={`${DELETE_BUTTON_CLASS} flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-colors hover:bg-red-500`}
        >
          <X size={12} strokeWidth={3} />
        </button>
      </div>
    </div>
  )
}

export default BookmarkTile
