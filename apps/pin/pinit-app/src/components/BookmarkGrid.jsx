import { GridLayout, noCompactor, useContainerWidth } from 'react-grid-layout'
import BookmarkTile, { DELETE_BUTTON_CLASS } from './BookmarkTile'
import Clock from './Clock'
import SearchBar from './SearchBar'
import WidgetTile from './WidgetTile'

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

function BookmarkGrid({ bookmarks, onLayoutChange, onDeleteBookmark, isEditMode }) {
  const { width, containerRef, mounted } = useContainerWidth()
  const cols = computeCols(width)

  // The clock is always a full-width "banner" (x: 0, w: cols) and the
  // search bar always stays horizontally centered within whatever the
  // *current* column count is - both recomputed here on every render
  // instead of trusting their stored x/w, so they never end up looking
  // "stuck on the left" after the column count changes (e.g. the window is
  // resized, or a saved layout is opened on a different-width screen).
  // Regular bookmarks are clamped so they can't fall off-grid if the
  // column count has since shrunk (e.g. a much narrower window).
  const layout = bookmarks.map(({ id, type, x, y, w, h }) => {
    const itemW = type === 'clock' ? cols : Math.min(w, cols)
    const itemX =
      type === 'clock' || type === 'search'
        ? Math.max(0, Math.round((cols - itemW) / 2))
        : Math.min(x, Math.max(0, cols - itemW))
    return { i: id, x: itemX, y, w: itemW, h }
  })

  const handleLayoutChange = (newLayout) => {
    const layoutById = new Map(newLayout.map((item) => [item.i, item]))
    const updated = bookmarks.map((bookmark) => {
      const item = layoutById.get(bookmark.id)
      if (!item) return bookmark
      return { ...bookmark, x: item.x, y: item.y, w: item.w, h: item.h }
    })
    onLayoutChange(updated)
  }

  return (
    <div ref={containerRef} className="relative flex w-full flex-1 flex-col">
      {mounted && (
        <GridLayout
          width={width}
          layout={layout}
          className="flex-1"
          // Items stay exactly where they're dropped instead of being
          // pulled back up to fill empty rows above them.
          compactor={noCompactor}
          // Let the grid fill its parent's height (see className above)
          // instead of shrink-wrapping to only as tall as the bookmarks.
          autoSize={false}
          gridConfig={{
            cols,
            rowHeight: ROW_HEIGHT,
            margin: MARGIN,
            containerPadding: CONTAINER_PADDING,
          }}
          // Bookmarks/widgets only move/resize while the pencil ("edit")
          // toggle is on, like rearranging widgets on an Android home
          // screen. The delete ("x") button on each tile and the search
          // widget's text input carry/match these selectors so pressing or
          // typing in them never starts a drag.
          dragConfig={{ enabled: isEditMode, cancel: `input, .${DELETE_BUTTON_CLASS}` }}
          resizeConfig={{ enabled: isEditMode, handles: ['se'] }}
          onLayoutChange={handleLayoutChange}
        >
          {bookmarks.map((item) => (
            <div key={item.id}>
              {item.type === 'clock' ? (
                <WidgetTile isEditMode={isEditMode}>
                  <Clock />
                </WidgetTile>
              ) : item.type === 'search' ? (
                <WidgetTile isEditMode={isEditMode}>
                  <SearchBar />
                </WidgetTile>
              ) : (
                <BookmarkTile bookmark={item} onDelete={onDeleteBookmark} isEditMode={isEditMode} />
              )}
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  )
}

export default BookmarkGrid
