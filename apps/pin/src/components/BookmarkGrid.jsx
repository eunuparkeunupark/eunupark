import { GridLayout, collides, useContainerWidth } from 'react-grid-layout'
import { noCompactor } from 'react-grid-layout/core'
import { useContainerHeight } from '../hooks/useContainerHeight'
import { iconSizeFor } from '../utils/layoutBreakpoints'
import { fitSlot, isWidgetType, widgetLimits } from '../utils/bookmarkSerialization'
import BookmarkTile, { DELETE_BUTTON_CLASS, SETTINGS_BUTTON_CLASS } from './BookmarkTile'
import Clock from './Clock'
import SearchBar from './SearchBar'
import WidgetTile, { WIDGET_HIDE_BUTTON_CLASS, WIDGET_SETTINGS_BUTTON_CLASS } from './WidgetTile'

const RESIZE_HANDLES = ['n', 's', 'e', 'w', 'se', 'sw']

// Spacing around/between cells. The cell *count* is fixed (grid prop); the
// cells stretch to fill whatever screen the board is on.
function spacingFor(breakpoint) {
  return breakpoint === 'mobile'
    ? { margin: [4, 4], padding: [8, 8] }
    : { margin: [10, 10], padding: [24, 12] }
}

// Places every tile without overlap. Tiles are placed in priority order
// (earlier ids keep their spot); a tile that would overlap something already
// placed moves to the nearest free spot, preferring below, then above.
function resolveCollisions(layout, priorityIds, cols, rows) {
  const rank = (item) => {
    const index = priorityIds.indexOf(item.i)
    return index === -1 ? priorityIds.length : index
  }
  const ordered = [...layout].sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x)
  const placed = []
  const fits = (candidate) => !placed.some((other) => collides(candidate, other))

  for (const item of ordered) {
    const next = { ...item }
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
        // Grid is full: park it below the grid (hidden) rather than overlap.
        next.y = rows
      }
    }
    placed.push(next)
  }

  const byId = new Map(placed.map((item) => [item.i, item]))
  return layout.map((item) => byId.get(item.i))
}

function BookmarkGrid({
  bookmarks,
  grid,
  breakpoint,
  density,
  onLayoutChange,
  onDeleteBookmark,
  onOpenSettings,
  onOpenWidgetSettings,
  onHideWidget,
  isEditMode,
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const containerHeight = useContainerHeight(containerRef)
  const { cols, rows } = grid
  const { margin, padding } = spacingFor(breakpoint)

  const rowHeight = containerHeight
    ? Math.max(24, (containerHeight - padding[1] * 2 - margin[1] * (rows - 1)) / rows)
    : 80
  const cellWidth = width ? (width - padding[0] * 2 - margin[0] * (cols - 1)) / cols : 80
  // Icon size is set by the grid size (Small/Medium/Large); it only shrinks
  // when a cell is too small to hold it.
  const iconSize = Math.round(Math.max(24, Math.min(iconSizeFor(breakpoint, density), cellWidth * 0.85, rowHeight - 24)))
  const labelSize = Math.round(Math.max(10, Math.min(14, iconSize * 0.22)))

  const visibleItems = bookmarks.filter((item) => item.visible !== false)
  const typeById = new Map(visibleItems.map((item) => [item.id, item.type]))
  const isWidgetId = (id) => isWidgetType(typeById.get(id))

  // Widgets first (clock, then search), then icons in reading order.
  const widgetOrder = visibleItems
    .filter((item) => isWidgetType(item.type))
    .sort((a, b) => (a.type === 'clock' ? -1 : 1) - (b.type === 'clock' ? -1 : 1))
    .map((item) => item.id)

  const layout = resolveCollisions(
    visibleItems.map((item) => {
      const slot = fitSlot(item, item.type, grid)
      const widget = isWidgetType(item.type)
      return {
        i: item.id,
        ...slot,
        ...(widget ? widgetLimits(item.type, grid) : {}),
        isResizable: widget,
        resizeHandles: widget ? RESIZE_HANDLES : undefined,
      }
    }),
    widgetOrder,
    cols,
    rows,
  )

  const commitLayout = (newLayout) => {
    const layoutById = new Map(newLayout.map((item) => [item.i, item]))
    const updated = bookmarks.map((bookmark) => {
      const item = layoutById.get(bookmark.id)
      if (!item) return bookmark
      return { ...bookmark, x: item.x, y: item.y, w: item.w, h: item.h }
    })
    onLayoutChange(updated)
  }

  // The moved/resized tile keeps its new spot; anything it now covers moves
  // to the nearest free spot. A dragged icon never shoves a widget aside —
  // it settles into the nearest free cell instead.
  const settle = (changed) => {
    if (!layout.some((item) => item.i === changed.i)) return
    const next = layout.map((item) =>
      item.i === changed.i ? { ...item, x: changed.x, y: changed.y, w: changed.w, h: changed.h } : item,
    )
    const priority = isWidgetId(changed.i)
      ? [changed.i, ...widgetOrder.filter((id) => id !== changed.i)]
      : [...widgetOrder, changed.i]
    commitLayout(resolveCollisions(next, priority, cols, rows))
  }

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden"
      style={{ '--pin-icon': `${iconSize}px`, '--pin-label': `${labelSize}px` }}
    >
      {/* Cell guides: only while editing, like a launcher's edit mode. */}
      {mounted && isEditMode && (
        <div
          aria-hidden="true"
          className="pin-guides"
          style={{
            padding: `${padding[1]}px ${padding[0]}px`,
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gridTemplateRows: `repeat(${rows}, ${rowHeight}px)`,
            gap: `${margin[1]}px ${margin[0]}px`,
          }}
        >
          {Array.from({ length: cols * rows }, (_, index) => (
            <span key={index} />
          ))}
        </div>
      )}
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
            containerPadding: padding,
            maxRows: rows,
          }}
          dragConfig={{
            enabled: isEditMode,
            cancel: `.${DELETE_BUTTON_CLASS}, .${SETTINGS_BUTTON_CLASS}, .${WIDGET_SETTINGS_BUTTON_CLASS}, .${WIDGET_HIDE_BUTTON_CLASS}, .react-resizable-handle`,
          }}
          resizeConfig={{ enabled: isEditMode, handles: RESIZE_HANDLES }}
          onDragStop={(_layout, _old, item) => settle(item)}
          onResizeStop={(_layout, _old, item) => settle(item)}
        >
          {visibleItems.map((item) => (
            <div key={item.id} className="pin-cell">
              {item.type === 'clock' ? (
                <WidgetTile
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
