import { GridLayout, collides, useContainerWidth } from 'react-grid-layout'
import { noCompactor } from 'react-grid-layout/core'
import { useContainerHeight } from '../hooks/useContainerHeight'
import { LAYOUT_BREAKPOINT_PX } from '../utils/layoutBreakpoints'
import BookmarkTile, { DELETE_BUTTON_CLASS, SETTINGS_BUTTON_CLASS } from './BookmarkTile'
import Clock from './Clock'
import SearchBar from './SearchBar'
import WidgetTile, { WIDGET_HIDE_BUTTON_CLASS, WIDGET_SETTINGS_BUTTON_CLASS } from './WidgetTile'

// Phone vs desktop grid density - phone uses a tighter pitch so icons fit
// a real home-screen layout without overflowing the viewport (which was
// causing the scrollbar + "duplicated" icon peeking below the fold).
function computeGridMetrics(width) {
  const isPhone = width > 0 && width < LAYOUT_BREAKPOINT_PX
  if (isPhone) {
    return {
      rowHeight: 70,
      margin: [8, 8],
      containerPadding: [6, 6],
      targetColPitch: 76,
      minCols: 4,
    }
  }
  return {
    rowHeight: 108,
    margin: [28, 28],
    containerPadding: [28, 28],
    targetColPitch: 116,
    minCols: 6,
  }
}

function computeCols(width, targetColPitch, minCols) {
  if (!width) return minCols
  return Math.max(minCols, Math.round(width / targetColPitch))
}

function computeMaxRows(height, rowHeight, margin, containerPadding) {
  if (!height) return Infinity
  const usableHeight = height - containerPadding[1] * 2 + margin[1]
  return Math.max(1, Math.floor(usableHeight / (rowHeight + margin[1])))
}

function clampY(y, h, maxRows) {
  return Math.max(0, Math.min(y, Math.max(0, maxRows - h)))
}

const isWidgetType = (type) => type === 'clock' || type === 'search'

// Places every tile without overlap. Tiles are placed in priority order
// (earlier ids keep their spot); a tile that would overlap something already
// placed moves to the nearest free spot, preferring below, then above.
function resolveCollisions(layout, priorityIds, cols, maxRows) {
  const rank = (item) => {
    const index = priorityIds.indexOf(item.i)
    return index === -1 ? priorityIds.length : index
  }
  const ordered = [...layout].sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x)
  const rows = Number.isFinite(maxRows) ? maxRows : 200
  const placed = []
  const fits = (candidate) => !placed.some((other) => collides(candidate, other))

  for (const item of ordered) {
    const next = { ...item, x: Math.max(0, Math.min(item.x, cols - item.w)), y: clampY(item.y, item.h, rows) }
    if (!fits(next)) {
      let best = null
      let bestScore = Infinity
      for (let y = 0; y + next.h <= rows; y += 1) {
        for (let x = 0; x + next.w <= cols; x += 1) {
          const candidate = { ...next, x, y }
          if (!fits(candidate)) continue
          const dy = y - next.y
          // Moving down is cheaper than up; sideways costs least per step.
          const score = (dy >= 0 ? dy : -dy * 1.5) * 4 + Math.abs(x - next.x)
          if (score < bestScore) {
            bestScore = score
            best = candidate
          }
        }
      }
      if (best) {
        next.x = best.x
        next.y = best.y
      } else {
        // Board is full: stack below everything (clipped, but never overlapping).
        next.y = placed.reduce((max, other) => Math.max(max, other.y + other.h), 0)
      }
    }
    placed.push(next)
  }

  const byId = new Map(placed.map((item) => [item.i, item]))
  return layout.map((item) => byId.get(item.i))
}

function BookmarkGrid({
  bookmarks,
  onLayoutChange,
  onDeleteBookmark,
  onOpenSettings,
  onOpenWidgetSettings,
  onHideWidget,
  isEditMode,
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const containerHeight = useContainerHeight(containerRef)
  const { rowHeight, margin, containerPadding, targetColPitch, minCols } = computeGridMetrics(width)
  const cols = computeCols(width, targetColPitch, minCols)
  const maxRows = computeMaxRows(containerHeight, rowHeight, margin, containerPadding)

  const visibleItems = bookmarks.filter((item) => item.visible !== false)

  const isPhone = width > 0 && width < LAYOUT_BREAKPOINT_PX
  // Search: full-ish on phone, centered band on desktop.
  const searchW = Math.min(cols, isPhone ? cols : Math.min(6, cols))
  // Clock: much narrower than the full board so its hit-box / hover area
  // doesn't stretch edge-to-edge (was feeling like a giant invisible button).
  const clockW = Math.min(cols, isPhone ? Math.max(3, cols - 1) : Math.max(4, Math.round(cols * 0.42)))

  const widgetIds = new Set(visibleItems.filter((item) => isWidgetType(item.type)).map((item) => item.id))
  const customById = new Map(visibleItems.map((item) => [item.id, Boolean(item.custom)]))

  // Widgets first (clock, then search), then icons in reading order.
  const widgetOrder = visibleItems
    .filter((item) => isWidgetType(item.type))
    .sort((a, b) => (a.type === 'clock' ? -1 : 1) - (b.type === 'clock' ? -1 : 1))
    .map((item) => item.id)

  const layout = resolveCollisions(
    visibleItems.map(({ id, type, x, y, w, h, custom }) => {
      const isWidget = isWidgetType(type)
      const itemW = type === 'clock' ? clockW : type === 'search' ? searchW : Math.min(w, cols)
      // Widgets are centered until the user moves them in edit mode.
      const itemX = isWidget && !custom
        ? Math.max(0, Math.round((cols - itemW) / 2))
        : Math.max(0, Math.min(x, cols - itemW))
      const itemH = type === 'clock' ? 2 : h
      return { i: id, x: itemX, y: clampY(y, itemH, maxRows), w: itemW, h: itemH }
    }),
    widgetOrder,
    cols,
    maxRows,
  )

  const commitLayout = (newLayout, movedIds) => {
    const layoutById = new Map(newLayout.map((item) => [item.i, item]))
    const before = new Map(layout.map((item) => [item.i, item]))
    const updated = bookmarks.map((bookmark) => {
      const item = layoutById.get(bookmark.id)
      if (!item) return bookmark
      const prev = before.get(bookmark.id)
      const moved = movedIds.has(bookmark.id) || !prev || prev.x !== item.x || prev.y !== item.y
      const custom = widgetIds.has(bookmark.id) ? customById.get(bookmark.id) || moved : false
      return { ...bookmark, x: item.x, y: item.y, w: item.w, h: item.h, custom }
    })
    onLayoutChange(updated)
  }

  const handleDragStop = (_droppedLayout, _oldItem, newItem) => {
    if (!layout.some((item) => item.i === newItem.i)) return
    // The dropped tile keeps the spot it was dropped on; everything it lands
    // on (widgets included) moves to the nearest free spot.
    const dropped = layout.map((item) =>
      item.i === newItem.i ? { ...item, x: newItem.x, y: newItem.y } : item,
    )
    // A dragged widget pushes others aside; a dragged icon never shoves a
    // widget, it settles into the nearest free cell instead.
    const priority = widgetIds.has(newItem.i)
      ? [newItem.i, ...widgetOrder.filter((id) => id !== newItem.i)]
      : [...widgetOrder, newItem.i]
    commitLayout(resolveCollisions(dropped, priority, cols, maxRows), new Set([newItem.i]))
  }

  return (
    <div ref={containerRef} className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      {mounted && (
        <GridLayout
          width={width}
          layout={layout}
          className={`min-h-0 flex-1 !overflow-hidden ${isEditMode ? 'pin-editing' : ''}`}
          style={{ height: '100%', maxHeight: '100%' }}
          compactor={noCompactor}
          autoSize={false}
          gridConfig={{
            cols,
            rowHeight,
            margin,
            containerPadding,
            maxRows,
          }}
          dragConfig={{
            enabled: isEditMode,
            cancel: `.${DELETE_BUTTON_CLASS}, .${SETTINGS_BUTTON_CLASS}, .${WIDGET_SETTINGS_BUTTON_CLASS}, .${WIDGET_HIDE_BUTTON_CLASS}`,
          }}
          resizeConfig={{ enabled: false }}
          onDragStop={handleDragStop}
        >
          {visibleItems.map((item) => (
            <div key={item.id} className="pin-cell">
              {item.type === 'clock' ? (
                <WidgetTile
                  compact
                  isEditMode={isEditMode}
                  onOpenSettings={onOpenWidgetSettings}
                  onHide={() => onHideWidget(item.id)}
                >
                  <Clock
                    fontFamily={item.fontFamily}
                    hour12={item.hour12}
                    showSeconds={item.showSeconds}
                    showDate={item.showDate}
                  />
                </WidgetTile>
              ) : item.type === 'search' ? (
                <WidgetTile
                  isEditMode={isEditMode}
                  onOpenSettings={onOpenWidgetSettings}
                  onHide={() => onHideWidget(item.id)}
                >
                  <SearchBar />
                </WidgetTile>
              ) : (
                <BookmarkTile
                  bookmark={item}
                  onDelete={onDeleteBookmark}
                  onOpenSettings={onOpenSettings}
                  isEditMode={isEditMode}
                />
              )}
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  )
}

export default BookmarkGrid
