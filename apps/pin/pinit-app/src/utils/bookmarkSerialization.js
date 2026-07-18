import { bottom } from 'react-grid-layout'

export const initialBookmarks = [
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', type: 'bookmark', x: 0, y: 0, w: 1, h: 1 },
  { id: 'x', name: 'X', url: 'https://x.com', type: 'bookmark', x: 1, y: 0, w: 1, h: 1 },
  { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com', type: 'bookmark', x: 2, y: 0, w: 1, h: 1 },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', type: 'bookmark', x: 3, y: 0, w: 1, h: 1 },
]

// Font choices for the clock widget's settings panel. `fontFamily` is a
// plain CSS font-family value applied directly via inline style, using only
// system-installed fonts so the clock never depends on a network font load.
// Each entry's `label` is rendered *in* its own fontFamily in the settings
// panel's picker list, so it doubles as a live preview.
export const CLOCK_FONTS = [
  { id: 'default', label: 'Arial', fontFamily: 'Arial, Helvetica, sans-serif' },
  { id: 'serif', label: 'Georgia', fontFamily: 'Georgia, "Nanum Myeongjo", serif' },
  { id: 'comic', label: 'Comic Sans', fontFamily: '"Comic Sans MS", "Chalkboard SE", cursive' },
  { id: 'times', label: 'Times New Roman', fontFamily: '"Times New Roman", Times, serif' },
  { id: 'mono', label: 'Monospace', fontFamily: '"SFMono-Regular", Consolas, Menlo, monospace' },
]

// The clock and search bar are grid items too (type: 'clock'/'search'
// instead of 'bookmark'), so they share the same list/persistence machinery
// as bookmarks. BookmarkGrid always re-centers these two types itself
// (their x is recomputed from the *current* column count on every render,
// and the clock's w always equals the full column count) and pins them in
// place (static: true) so they can no longer be dragged/resized - so the
// x/w/h stored here are only meaningful as an initial guess/fallback and
// never go stale even if the number of columns later changes (e.g. the
// window is resized to a very different width).
const CLOCK_WIDGET = {
  id: 'widget-clock',
  type: 'clock',
  x: 0,
  y: 0,
  w: 10,
  h: 2,
  fontFamily: 'default',
  hour12: false,
  showSeconds: true,
  showDate: true,
  // Widgets can be hidden (via their own X button, or the app-wide widget
  // settings panel) without actually deleting them, so turning them back on
  // later doesn't lose their font/format settings.
  visible: true,
}
const SEARCH_WIDGET = { id: 'widget-search', type: 'search', x: 2, y: 2, w: 6, h: 1, visible: true }
// How many rows the widgets above occupy, used to push pre-existing
// bookmarks down out of the way the one time they're introduced.
const WIDGETS_ROW_SPAN = 3
// Column count assumed when repacking bookmarks in resetLayoutPositions -
// intentionally the same as BookmarkGrid's MIN_COLS floor, so the reset grid
// looks sane even on the narrowest supported screen; BookmarkGrid centers/
// clamps everything to the *actual* column count on render regardless.
const RESET_COLS = 6

// Layouts saved before the clock/search-bar-as-widgets feature only contain
// bookmarks starting at y: 0. Inject the default widgets (once) and shift
// every non-widget item down so nothing ends up overlapping them.
export function ensureDefaultWidgets(items) {
  const hasClock = items.some((item) => item.type === 'clock')
  const hasSearch = items.some((item) => item.type === 'search')
  if (hasClock && hasSearch) return items

  const shifted = items.map((item) =>
    item.type === 'clock' || item.type === 'search' ? item : { ...item, y: item.y + WIDGETS_ROW_SPAN },
  )
  return [CLOCK_WIDGET, SEARCH_WIDGET, ...shifted]
}

// A newly added bookmark is given y: Infinity so react-grid-layout auto-places
// it below the existing icons. JSON has no Infinity literal (JSON.stringify
// silently turns it into null), so it needs to survive the round-trip through
// localStorage via this sentinel string.
const INFINITY_SENTINEL = '__Infinity__'

export function stringifyBookmarks(bookmarks) {
  return JSON.stringify(bookmarks, (key, value) => (value === Infinity ? INFINITY_SENTINEL : value))
}

export function parseBookmarks(json) {
  return JSON.parse(json, (key, value) => (value === INFINITY_SENTINEL ? Infinity : value))
}

// Bookmarks saved before the react-grid-layout v2 fix may still have
// y: Infinity baked into localStorage/Firestore from the old (broken) add
// logic. Heal any such leftovers by placing them at the bottom, same as a
// freshly added bookmark would be.
export function sanitizeBookmarks(bookmarks) {
  const sanitized = []
  for (const bookmark of bookmarks) {
    if (Number.isFinite(bookmark.y)) {
      sanitized.push(bookmark)
    } else {
      sanitized.push({ ...bookmark, y: bottom(sanitized) })
    }
  }
  return sanitized
}

// Firestore rejects Infinity values outright (unlike JSON.stringify, which
// merely mangles them), so bookmarks need the same sentinel swap before being
// written to, or after being read from, a user's cloud document.
export function toFirestoreBookmarks(bookmarks) {
  return bookmarks.map((bookmark) => ({
    ...bookmark,
    y: bookmark.y === Infinity ? INFINITY_SENTINEL : bookmark.y,
  }))
}

export function fromFirestoreBookmarks(bookmarks) {
  return bookmarks.map((bookmark) => ({
    ...bookmark,
    y: bookmark.y === INFINITY_SENTINEL ? Infinity : bookmark.y,
  }))
}

// "초기화" (reset positions) button: snaps the clock/search bar back to
// their canonical spot (in case they drifted before they became static, or
// just to undo a confusing state) and re-packs every app icon into a clean
// left-to-right, top-to-bottom grid below them - without touching each
// item's own settings (name/url, clock font/format, visibility).
export function resetLayoutPositions(bookmarks) {
  const clock = bookmarks.find((item) => item.type === 'clock')
  const search = bookmarks.find((item) => item.type === 'search')
  const apps = bookmarks.filter((item) => item.type === 'bookmark')

  const resetApps = apps.map((app, index) => ({
    ...app,
    x: index % RESET_COLS,
    y: WIDGETS_ROW_SPAN + Math.floor(index / RESET_COLS),
    w: 1,
    h: 1,
  }))

  return [
    clock && { ...clock, x: CLOCK_WIDGET.x, y: CLOCK_WIDGET.y, w: CLOCK_WIDGET.w, h: CLOCK_WIDGET.h },
    search && { ...search, x: SEARCH_WIDGET.x, y: SEARCH_WIDGET.y, w: SEARCH_WIDGET.w, h: SEARCH_WIDGET.h },
    ...resetApps,
  ].filter(Boolean)
}
