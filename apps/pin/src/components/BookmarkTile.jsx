import { useRef } from 'react'
import { Settings, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

const CLICK_DRAG_THRESHOLD_PX = 5

export const DELETE_BUTTON_CLASS = 'bookmark-delete-handle'
export const SETTINGS_BUTTON_CLASS = 'bookmark-settings-handle'

// drop-shadow (not box-shadow) so the shadow follows the logo's own shape.
// A box-shadow drew a rounded square around round/transparent favicons
// (Facebook, YouTube) and left visible corners behind them.
const ICON_SHADOW = 'drop-shadow(0 1px 1px rgba(16, 18, 24, 0.06)) drop-shadow(0 2px 4px rgba(16, 18, 24, 0.06))'

function getFaviconUrl(url) {
  try {
    const { hostname } = new URL(url)
    return `https://www.google.com/s2/favicons?sz=256&domain=${hostname}`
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

    if (isEditMode) {
      event.preventDefault()
      return
    }

    if (!downPosition) return

    const distance = Math.hypot(event.clientX - downPosition.x, event.clientY - downPosition.y)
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
    <div className="group relative flex h-full w-full items-center justify-center">
      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        onDragStart={(event) => event.preventDefault()}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        className={`relative flex flex-col items-center justify-center gap-1.5 px-1 py-1 text-[#16181d] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform [@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:scale-110 active:scale-105 sm:gap-2 ${
          isEditMode ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {/* Icon only — no backing plate. */}
        {faviconUrl ? (
          <img
            src={faviconUrl}
            alt=""
            draggable={false}
            style={{ filter: ICON_SHADOW }}
            className="h-11 w-11 rounded-[22%] bg-transparent object-contain sm:h-14 sm:w-14"
            onError={(event) => {
              event.currentTarget.style.display = 'none'
              const fallback = event.currentTarget.nextElementSibling
              if (fallback) fallback.hidden = false
            }}
          />
        ) : null}
        <span
          hidden={Boolean(faviconUrl)}
          style={{ filter: ICON_SHADOW }}
          className="flex h-11 w-11 items-center justify-center rounded-[22%] bg-neutral-500/90 text-base font-semibold text-white sm:h-14 sm:w-14 sm:text-lg"
        >
          {bookmark.name.charAt(0).toUpperCase()}
        </span>

        <span className="max-w-full truncate text-[11px] font-medium sm:text-sm">
          {bookmark.name}
        </span>
      </a>

      <div
        className={`absolute right-[calc(50%-1.75rem)] top-[calc(50%-2.75rem)] z-10 flex items-center gap-1 transition-opacity sm:right-[calc(50%-2rem)] sm:top-[calc(50%-3.25rem)] ${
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
