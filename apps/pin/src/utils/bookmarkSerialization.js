import { LAYOUT_BREAKPOINTS, colsForBreakpoint } from './layoutBreakpoints'

export const initialBookmarks = [
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', type: 'bookmark' },
  { id: 'x', name: 'X', url: 'https://x.com', type: 'bookmark' },
  { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com', type: 'bookmark' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', type: 'bookmark' },
]

export const CLOCK_FONTS = [
  { id: 'default', label: 'Arial', fontFamily: 'Arial, Helvetica, sans-serif' },
  { id: 'serif', label: 'Georgia', fontFamily: 'Georgia, "Nanum Myeongjo", serif' },
  { id: 'comic', label: 'Comic Sans', fontFamily: '"Comic Sans MS", "Chalkboard SE", cursive' },
  { id: 'times', label: 'Times New Roman', fontFamily: '"Times New Roman", Times, serif' },
  { id: 'mono', label: 'Monospace', fontFamily: '"SFMono-Regular", Consolas, Menlo, monospace' },
]

const CLOCK_WIDGET = {
  id: 'widget-clock',
  type: 'clock',
  fontFamily: 'default',
  hour12: false,
  showSeconds: true,
  showDate: true,
  visible: true,
}

const SEARCH_WIDGET = {
  id: 'widget-search',
  type: 'search',
  visible: true,
}

const WIDGETS_ROW_SPAN = 3

const INFINITY_SENTINEL = '__Infinity__'

function stripPosition(item) {
  const { x, y, w, h, custom, ...identity } = item
  return identity
}

function clockWidthForCols(cols, breakpoint) {
  if (breakpoint === 'mobile') return Math.max(3, cols - 1)
  return Math.max(4, Math.min(cols, Math.round(cols * 0.42)))
}

function defaultSlot(item, breakpoint) {
  const cols = colsForBreakpoint(breakpoint)
  if (item.type === 'clock') {
    const w = clockWidthForCols(cols, breakpoint)
    return { x: Math.max(0, Math.round((cols - w) / 2)), y: 0, w, h: 2 }
  }
  if (item.type === 'search') {
    const w = breakpoint === 'mobile' ? cols : Math.min(6, cols)
    return { x: Math.max(0, Math.round((cols - w) / 2)), y: 2, w, h: 1 }
  }
  return { x: 0, y: WIDGETS_ROW_SPAN, w: 1, h: 1 }
}

// Pack app icons left-to-right under the clock/search band for a breakpoint.
export function packLayoutForBreakpoint(items, breakpoint) {
  const cols = colsForBreakpoint(breakpoint)
  const layout = {}
  let appIndex = 0

  for (const item of items) {
    if (item.type === 'clock') {
      const w = clockWidthForCols(cols, breakpoint)
      layout[item.id] = { x: Math.max(0, Math.round((cols - w) / 2)), y: 0, w, h: 2 }
    } else if (item.type === 'search') {
      const w = breakpoint === 'mobile' ? cols : Math.min(6, cols)
      layout[item.id] = { x: Math.max(0, Math.round((cols - w) / 2)), y: 2, w, h: 1 }
    } else {
      layout[item.id] = {
        x: appIndex % cols,
        y: WIDGETS_ROW_SPAN + Math.floor(appIndex / cols),
        w: 1,
        h: 1,
      }
      appIndex += 1
    }
  }

  return layout
}

export function ensureDefaultWidgets(items) {
  const hasClock = items.some((item) => item.type === 'clock')
  const hasSearch = items.some((item) => item.type === 'search')
  if (hasClock && hasSearch) return items.map(stripPosition)

  const others = items.filter((item) => item.type !== 'clock' && item.type !== 'search').map(stripPosition)
  return [CLOCK_WIDGET, SEARCH_WIDGET, ...others]
}

export function extractLayoutMap(items) {
  const layout = {}
  for (const item of items) {
    if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
      layout[item.id] = {
        x: item.x,
        y: item.y,
        w: Number.isFinite(item.w) ? item.w : 1,
        h: Number.isFinite(item.h) ? item.h : 1,
      }
    }
  }
  return layout
}

export function withLayout(items, layoutMap, breakpoint) {
  const map = layoutMap ?? {}
  return items.map((item) => {
    const slot = map[item.id] ?? defaultSlot(item, breakpoint)
    return {
      ...item,
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      custom: Boolean(slot.custom),
    }
  })
}

function emptyLayouts() {
  return Object.fromEntries(LAYOUT_BREAKPOINTS.map((key) => [key, {}]))
}

// Migrate legacy flat bookmark arrays (positions on each item) into the
// board shape: shared items + per-breakpoint layout maps.
export function normalizeBoard(raw) {
  if (Array.isArray(raw)) {
    const items = ensureDefaultWidgets(sanitizeBookmarks(raw))
    const inherited = extractLayoutMap(raw)
    const layouts = emptyLayouts()
    for (const breakpoint of LAYOUT_BREAKPOINTS) {
      const packed = packLayoutForBreakpoint(items, breakpoint)
      // Old saves had one shared layout (usually from desktop). Keep those
      // positions on desktop; always re-pack mobile so icons fit a phone
      // grid instead of stacking/overlapping from PC coordinates.
      if (breakpoint === 'desktop' && Object.keys(inherited).length > 0) {
        layouts[breakpoint] = { ...packed, ...inherited }
        for (const item of items) {
          if (item.type === 'clock' || item.type === 'search') {
            layouts[breakpoint][item.id] = packed[item.id]
          } else if (!layouts[breakpoint][item.id]) {
            layouts[breakpoint][item.id] = packed[item.id]
          }
        }
      } else {
        layouts[breakpoint] = packed
      }
    }
    return { items, layouts }
  }

  const items = ensureDefaultWidgets(Array.isArray(raw?.items) ? raw.items : initialBookmarks)
  const layouts = emptyLayouts()
  for (const breakpoint of LAYOUT_BREAKPOINTS) {
    const saved = raw?.layouts?.[breakpoint] && typeof raw.layouts[breakpoint] === 'object' ? raw.layouts[breakpoint] : {}
    const packed = packLayoutForBreakpoint(items, breakpoint)
    layouts[breakpoint] = { ...packed }
    for (const item of items) {
      if (item.type === 'clock' || item.type === 'search') {
        // Widgets stay centered until the user drags them in edit mode.
        const slot = saved[item.id]
        layouts[breakpoint][item.id] = slot?.custom && Number.isFinite(slot.x) && Number.isFinite(slot.y)
          ? { ...packed[item.id], x: slot.x, y: slot.y, custom: true }
          : packed[item.id]
      } else if (saved[item.id]) {
        layouts[breakpoint][item.id] = {
          x: saved[item.id].x,
          y: saved[item.id].y,
          w: saved[item.id].w ?? 1,
          h: saved[item.id].h ?? 1,
        }
      }
    }
  }

  return { items, layouts }
}

export function createInitialBoard() {
  return normalizeBoard(initialBookmarks)
}

export function mergeLayoutIntoBoard(board, breakpoint, positionedItems) {
  const nextLayout = { ...board.layouts[breakpoint] }
  for (const item of positionedItems) {
    nextLayout[item.id] = { x: item.x, y: item.y, w: item.w, h: item.h }
    if (item.custom) nextLayout[item.id].custom = true
  }
  return {
    ...board,
    layouts: {
      ...board.layouts,
      [breakpoint]: nextLayout,
    },
  }
}

export function updateBoardItem(board, id, patch) {
  const { x, y, w, h, ...identityPatch } = patch
  void x
  void y
  void w
  void h
  return {
    ...board,
    items: board.items.map((item) => (item.id === id ? { ...item, ...identityPatch } : item)),
  }
}

// Position-only patches must target a specific breakpoint.
export function updateBoardItemPosition(board, breakpoint, id, position) {
  return {
    ...board,
    layouts: {
      ...board.layouts,
      [breakpoint]: {
        ...board.layouts[breakpoint],
        [id]: {
          ...(board.layouts[breakpoint]?.[id] ?? { x: 0, y: 0, w: 1, h: 1 }),
          ...position,
        },
      },
    },
  }
}

export function addBookmarkToBoard(board, bookmark) {
  const identity = stripPosition(bookmark)
  const items = [...board.items, identity]
  const layouts = { ...board.layouts }

  for (const breakpoint of LAYOUT_BREAKPOINTS) {
    const layout = { ...layouts[breakpoint] }
    const apps = items.filter((item) => item.type === 'bookmark')
    const cols = colsForBreakpoint(breakpoint)
    const index = apps.length - 1
    layout[identity.id] = {
      x: index % cols,
      y: WIDGETS_ROW_SPAN + Math.floor(index / cols),
      w: 1,
      h: 1,
    }
    layouts[breakpoint] = layout
  }

  return { items, layouts }
}

export function removeFromBoard(board, id) {
  const items = board.items.filter((item) => item.id !== id)
  const layouts = emptyLayouts()
  for (const breakpoint of LAYOUT_BREAKPOINTS) {
    const next = { ...board.layouts[breakpoint] }
    delete next[id]
    layouts[breakpoint] = next
  }
  return { items, layouts }
}

export function resetBoardLayout(board, breakpoint) {
  return {
    ...board,
    layouts: {
      ...board.layouts,
      [breakpoint]: packLayoutForBreakpoint(board.items, breakpoint),
    },
  }
}

export function sanitizeBookmarks(bookmarks) {
  const sanitized = []
  for (const bookmark of bookmarks) {
    if (Number.isFinite(bookmark.y) || bookmark.y === undefined) {
      sanitized.push(bookmark)
    } else {
      const y = sanitized.reduce((max, item) => {
        const bottom = (Number.isFinite(item.y) ? item.y : 0) + (item.h || 1)
        return Math.max(max, bottom)
      }, 0)
      sanitized.push({ ...bookmark, y })
    }
  }
  return sanitized
}

export function stringifyBoard(board) {
  return JSON.stringify(board, (key, value) => (value === Infinity ? INFINITY_SENTINEL : value))
}

export function parseBoard(json) {
  return normalizeBoard(JSON.parse(json, (key, value) => (value === INFINITY_SENTINEL ? Infinity : value)))
}

function mapLayoutY(layout, mapY) {
  if (!layout || typeof layout !== 'object') return {}
  const next = {}
  for (const [id, slot] of Object.entries(layout)) {
    next[id] = {
      ...slot,
      y: mapY(slot.y),
    }
  }
  return next
}

export function toFirestoreBoard(board) {
  return {
    items: board.items,
    layouts: Object.fromEntries(
      LAYOUT_BREAKPOINTS.map((breakpoint) => [
        breakpoint,
        mapLayoutY(board.layouts[breakpoint], (y) => (y === Infinity ? INFINITY_SENTINEL : y)),
      ]),
    ),
  }
}

export function fromFirestoreBoard(data) {
  if (Array.isArray(data?.bookmarks) && !data?.items) {
    // Legacy cloud docs only had a single shared layout.
    return normalizeBoard(data.bookmarks.map((bookmark) => ({
      ...bookmark,
      y: bookmark.y === INFINITY_SENTINEL ? Infinity : bookmark.y,
    })))
  }

  const layouts = emptyLayouts()
  for (const breakpoint of LAYOUT_BREAKPOINTS) {
    layouts[breakpoint] = mapLayoutY(data?.layouts?.[breakpoint], (y) =>
      y === INFINITY_SENTINEL ? Infinity : y,
    )
  }

  return normalizeBoard({
    items: data?.items ?? [],
    layouts,
  })
}

// Back-compat helpers used by older call sites / tests of the flat format.
export function stringifyBookmarks(bookmarks) {
  return stringifyBoard(normalizeBoard(bookmarks))
}

export function parseBookmarks(json) {
  const board = parseBoard(json)
  return withLayout(board.items, board.layouts.desktop, 'desktop')
}

export function toFirestoreBookmarks(bookmarks) {
  return toFirestoreBoard(normalizeBoard(bookmarks)).items
}

export function fromFirestoreBookmarks(bookmarks) {
  return fromFirestoreBoard({ bookmarks }).items
}

export function resetLayoutPositions(bookmarks, breakpoint = 'desktop') {
  const board = normalizeBoard(bookmarks)
  const reset = resetBoardLayout(board, breakpoint)
  return withLayout(reset.items, reset.layouts[breakpoint], breakpoint)
}
