import { GridLayout, collides, getLayoutItem, moveElement, useContainerWidth } from 'react-grid-layout'
import { noOverlapCompactor } from 'react-grid-layout/core'
import { useContainerHeight } from '../hooks/useContainerHeight'
import BookmarkTile, { DELETE_BUTTON_CLASS, SETTINGS_BUTTON_CLASS } from './BookmarkTile'
import Clock from './Clock'
import SearchBar from './SearchBar'
import WidgetTile, { WIDGET_HIDE_BUTTON_CLASS, WIDGET_SETTINGS_BUTTON_CLASS } from './WidgetTile'

const ROW_HEIGHT = 108
const MARGIN = [28, 28]
const CONTAINER_PADDING = [28, 28]
// Roughly how wide (colWidth + margin) a single column should be on
// screen, in pixels. The actual column *count* is derived from this so
// cells stay a sensible, icon-like size on any screen - a fixed column
// count (e.g. always 10) would make cells balloon into huge, sparse
// squares on a wide/ultrawide monitor once the grid spans the full window
// width instead of a capped, centered column.
const TARGET_COL_PITCH = 116
const MIN_COLS = 6

function computeCols(width) {
  if (!width) return MIN_COLS
  return Math.max(MIN_COLS, Math.round(width / TARGET_COL_PITCH))
}

// How many rows actually fit within the measured container height, so
// dragging/pushing an icon can never send it below the visible screen. This
// is deliberately based on the *container's* real pixel height (mobile vs.
// desktop, portrait vs. landscape) rather than a fixed row count. Returns
// Infinity until the height has been measured at least once, so nothing is
// clamped away during the brief window before mount.
function computeMaxRows(height) {
  if (!height) return Infinity
  const usableHeight = height - CONTAINER_PADDING[1] * 2 + MARGIN[1]
  return Math.max(1, Math.floor(usableHeight / (ROW_HEIGHT + MARGIN[1])))
}

function clampY(y, h, maxRows) {
  return Math.max(0, Math.min(y, Math.max(0, maxRows - h)))
}

// Bookmarks must never sit on top of the pinned clock/search widgets.
// moveElement usually pushes them away, but with deferred (drop-time) collision
// + maxRows clamping, a drop can still leave an icon overlapping a static
// widget. Walk every non-static item down until it's clear of all statics.
function ejectFromStaticWidgets(layout, maxRows) {
  const statics = layout.filter((item) => item.static)
  return layout.map((item) => {
    if (item.static) return item
    const next = { ...item }
    let guard = 0
    while (statics.some((widget) => collides(next, widget)) && guard < maxRows + 20) {
      next.y += 1
      guard += 1
    }
    next.y = clampY(next.y, next.h, maxRows)
    // If the bottom clamp shoved it back onto a widget (tiny screens), keep
    // nudging until clear or we run out of room - never leave it on the clock.
    guard = 0
    while (statics.some((widget) => collides(next, widget)) && next.y > 0 && guard < 20) {
      next.y -= 1
      guard += 1
    }
    if (statics.some((widget) => collides(next, widget))) {
      const staticBottom = statics.reduce((max, widget) => Math.max(max, widget.y + widget.h), 0)
      next.y = clampY(staticBottom, next.h, maxRows)
    }
    return next
  })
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
  const cols = computeCols(width)
  const maxRows = computeMaxRows(containerHeight)

  // A widget hidden via its X button (or the widget settings panel) stays
  // in `bookmarks` with visible: false, so its font/format settings and
  // toggle survive being turned back on - just don't give it a grid slot or
  // render it while off.
  const visibleItems = bookmarks.filter((item) => item.visible !== false)

  // The clock is always a full-width "banner" (x: 0, w: cols) and the
  // search bar always stays horizontally centered within whatever the
  // *current* column count is - both recomputed here on every render
  // instead of trusting their stored x/w, so they never end up looking
  // "stuck on the left" after the column count changes (e.g. the window is
  // resized, or a saved layout is opened on a different-width screen).
  // Both are also pinned with `static: true` - they can no longer be
  // dragged or resized at all, and other (non-static) items get pushed out
  // of *their* way automatically, never the reverse.
  // Regular bookmarks are clamped so they can't fall off-grid if the
  // column/row count has since shrunk (e.g. a much narrower/shorter window,
  // or a layout saved on desktop being opened on a small mobile screen).
  const layout = ejectFromStaticWidgets(
    visibleItems.map(({ id, type, x, y, w, h }) => {
      const isWidget = type === 'clock' || type === 'search'
      const itemW = type === 'clock' ? cols : Math.min(w, cols)
      const itemX = isWidget
        ? Math.max(0, Math.round((cols - itemW) / 2))
        : Math.min(x, Math.max(0, cols - itemW))
      return { i: id, x: itemX, y: clampY(y, h, maxRows), w: itemW, h, static: isWidget }
    }),
    maxRows,
  )

  const handleLayoutChange = (newLayout) => {
    const layoutById = new Map(newLayout.map((item) => [item.i, item]))
    const updated = bookmarks.map((bookmark) => {
      const item = layoutById.get(bookmark.id)
      if (!item) return bookmark
      return { ...bookmark, x: item.x, y: item.y, w: item.w, h: item.h }
    })
    onLayoutChange(updated)
  }

  // The grid's live drag preview (below) uses noOverlapCompactor, so nothing
  // is pushed out of the way while an icon is merely hovering over another -
  // it only reflows once, right here, when the drag actually ends. Doing the
  // push-resolution continuously on every drag frame (the library's default)
  // compounds: each frame re-pushes the neighbor from wherever the *previous*
  // frame already pushed it to, so a slow drag can drag a neighbor all the
  // way down the board. Resolving once, against the untouched pre-drag
  // `layout`, avoids that entirely.
  const handleDragStop = (_droppedLayout, _oldItem, newItem) => {
    const target = getLayoutItem(layout, newItem.i)
    if (!target) return
    // compactType must be 'vertical' here, not null. With compactType: null,
    // moveElement's collision handling is actually a *swap* (the colliding
    // neighbor jumps to the dragged item's old slot) rather than a push.
    // 'vertical' gives real "push down, and keep pushing whatever that then
    // collides with" semantics - and correctly never moves the clock/search
    // widgets themselves, since they're static (see `layout` above).
    const resolved = moveElement(layout, target, newItem.x, newItem.y, true, false, 'vertical', cols, false)
    // moveElement's push-away doesn't know about maxRows, so a push can
    // still shove a neighbor past the bottom of the screen even though the
    // dragged item itself is already constrained live (via gridConfig.maxRows
    // + the default gridBounds constraint). Re-clamp everyone after the fact,
    // then eject anything that still overlaps the pinned clock/search bar.
    const bounded = resolved.map((item) => ({ ...item, y: clampY(item.y, item.h, maxRows) }))
    handleLayoutChange(ejectFromStaticWidgets(bounded, maxRows))
  }

  return (
    <div ref={containerRef} className="relative flex w-full flex-1 flex-col">
      {mounted && (
        <GridLayout
          width={width}
          layout={layout}
          className="flex-1"
          // Items stay exactly where they're dropped instead of being
          // pulled back up to fill empty rows above them, and (per
          // noOverlapCompactor) are also free to overlap while a drag is in
          // progress - see handleDragStop for why the reflow itself is
          // deferred to drop time instead of happening live here.
          compactor={noOverlapCompactor}
          // Let the grid fill its parent's height (see className above)
          // instead of shrink-wrapping to only as tall as the bookmarks.
          autoSize={false}
          gridConfig={{
            cols,
            rowHeight: ROW_HEIGHT,
            margin: MARGIN,
            containerPadding: CONTAINER_PADDING,
            // Keeps dragging from going below the visible screen - fits to
            // whatever's actually on screen (mobile or desktop) instead of
            // a fixed row count.
            maxRows,
          }}
          // Bookmarks only move while the pencil ("edit") toggle is on, like
          // rearranging app icons on an Android home screen - the clock and
          // search bar are excluded entirely via `static` above. The
          // delete/settings buttons on each tile (and the search widget's
          // text input) carry/match these selectors so pressing or typing
          // in them never starts a drag.
          dragConfig={{
            enabled: isEditMode,
            cancel: `input, .${DELETE_BUTTON_CLASS}, .${SETTINGS_BUTTON_CLASS}, .${WIDGET_SETTINGS_BUTTON_CLASS}, .${WIDGET_HIDE_BUTTON_CLASS}`,
          }}
          // Resizing removed entirely - every tile keeps a fixed size now.
          resizeConfig={{ enabled: false }}
          onDragStop={handleDragStop}
        >
          {visibleItems.map((item) => (
            <div key={item.id}>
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
