import { useRef } from 'react'
import { X } from 'lucide-react'

// Movement beyond this many pixels between mousedown and click is
// treated as a drag, not a click, so it won't navigate to the URL.
const CLICK_DRAG_THRESHOLD_PX = 5

// Matched by BookmarkGrid's dragConfig.cancel so pressing the delete
// button never starts a react-grid-layout drag.
export const DELETE_BUTTON_CLASS = 'bookmark-delete-handle'

function getFaviconUrl(url) {
  try {
    const { hostname } = new URL(url)
    return `https://www.google.com/s2/favicons?sz=128&domain=${hostname}`
  } catch {
    return null
  }
}

function BookmarkTile({ bookmark, onDelete, isEditMode }) {
  const faviconUrl = getFaviconUrl(bookmark.url)
  const pointerDownPositionRef = useRef(null)

  const handleMouseDown = (event) => {
    pointerDownPositionRef.current = { x: event.clientX, y: event.clientY }
  }

  const handleClick = (event) => {
    const downPosition = pointerDownPositionRef.current
    pointerDownPositionRef.current = null

    // While customizing (moving/resizing), taps should never navigate away
    // — same as tapping an app icon while rearranging an Android home screen.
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
        className={`flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-white transition-colors ${
          isEditMode
            ? 'cursor-move ring-2 ring-dashed ring-white/50'
            : 'cursor-grab active:cursor-grabbing hover:bg-white/10'
        }`}
      >
        <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl shadow-lg transition-transform group-hover:scale-105">
          {faviconUrl ? (
            <img
              src={faviconUrl}
              alt=""
              draggable={false}
              className="h-full w-full rounded-2xl object-cover"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-2xl bg-white/20 text-lg font-semibold text-white backdrop-blur-sm">
              {bookmark.name.charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <span className="max-w-full truncate text-sm font-medium drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
          {bookmark.name}
        </span>
      </a>

      <button
        type="button"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={handleDeleteClick}
        aria-label={`${bookmark.name} 삭제`}
        className={`${DELETE_BUTTON_CLASS} absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-opacity hover:bg-red-500 focus:opacity-100 ${
          isEditMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <X size={12} strokeWidth={3} />
      </button>
    </div>
  )
}

export default BookmarkTile
