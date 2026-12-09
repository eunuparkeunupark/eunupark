import { DEFAULT_DENSITY, GRIDS_V1, GRID_VERSION, LAYOUT_KEYS, gridFor, layoutKey, normalizeDensity } from './layoutBreakpoints'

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

const INFINITY_SENTINEL = '__Infinity__'

export const isWidgetType = (type) => type === 'clock' || type === 'search'

// How far each widget may be resized, in grid cells. Icons are always 1x1.
export function widgetLimits(type, grid) {
  if (type === 'clock') return { minW: 2, minH: 1, maxW: grid.cols, maxH: Math.min(5, grid.rows) }
  if (type === 'search') return { minW: 2, minH: 1, maxW: grid.cols, maxH: Math.min(2, grid.rows) }
  return { minW: 1, minH: 1, maxW: 1, maxH: 1 }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

// Keeps a slot inside the grid and within the item's size limits.
export function fitSlot(slot, type, grid) {
  const limits = widgetLimits(type, grid)
  const w = clamp(Math.round(slot.w ?? 1), limits.minW, limits.maxW)
  const h = clamp(Math.round(slot.h ?? 1), limits.minH, limits.maxH)
  const x = clamp(Math.round(Number.isFinite(slot.x) ? slot.x : 0), 0, Math.max(0, grid.cols - w))
  const y = clamp(Math.round(Number.isFinite(slot.y) ? slot.y : 0), 0, Math.max(0, grid.rows - h))
  return { x, y, w, h }
}

function stripPosition(item) {
  const { x, y, w, h, custom, ...identity } = item
  void x
  void y
  void w
  void h
  void custom
  return identity
}

function widgetDefault(type, breakpoint, grid) {
  const mobile = breakpoint === 'mobile'
  if (type === 'clock') {
    const w = mobile ? grid.cols : Math.max(2, Math.round(grid.cols * 0.4))
    const h = Math.max(2, Math.round(grid.rows * 0.22))
    return { x: Math.floor((grid.cols - w) / 2), y: 0, w, h }
  }
  const w = mobile ? grid.cols : Math.max(2, Math.round(grid.cols * 0.5))
  const clockH = Math.max(2, Math.round(grid.rows * 0.22))
  return { x: Math.floor((grid.cols - w) / 2), y: clockH, w, h: 1 }
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

// First free 1x1 cell in reading order, or below everything if the grid is full.
function firstFreeCell(occupied, grid, startY = 0) {
  for (let y = startY; y < grid.rows; y += 1) {
    for (let x = 0; x < grid.cols; x += 1) {
      const cell = { x, y, w: 1, h: 1 }
      if (!occupied.some((slot) => overlaps(cell, slot))) return cell
    }
  }
  return { x: 0, y: grid.rows, w: 1, h: 1 }
}

// Default arrangement: clock and search on top, icons packed below.
export function packLayout(items, breakpoint, density) {
  const grid = gridFor(breakpoint, density)
  const layout = {}
  const occupied = []
  for (const item of items) {
    if (isWidgetType(item.type) && item.visible !== false) {
      layout[item.id] = widgetDefault(item.type, breakpoint, grid)
      occupied.push(layout[item.id])
    }
  }
  // Icons start under the widgets, like a fresh home screen.
  const belowWidgets = occupied.reduce((max, slot) => Math.max(max, slot.y + slot.h), 0)
  const iconStartY = belowWidgets < grid.rows ? belowWidgets : 0
  for (const item of items) {
    if (isWidgetType(item.type)) {
      if (!layout[item.id]) layout[item.id] = widgetDefault(item.type, breakpoint, grid)
      continue
    }
    layout[item.id] = firstFreeCell(occupied, grid, iconStartY)
    occupied.push(layout[item.id])
  }
  return layout
}

function scaleSlot(slot, from, to) {
  return {
    x: Math.round((slot.x * to.cols) / from.cols),
    y: Math.round((slot.y * to.rows) / from.rows),
    w: Math.round((slot.w * to.cols) / from.cols),
    h: Math.round((slot.h * to.rows) / from.rows),
  }
}

export function ensureDefaultWidgets(items) {
  const hasClock = items.some((item) => item.type === 'clock')
  const hasSearch = items.some((item) => item.type === 'search')
  const stripped = items.map(stripPosition)
  if (hasClock && hasSearch) return stripped
  return [
    ...(hasClock ? [] : [CLOCK_WIDGET]),
    ...(hasSearch ? [] : [SEARCH_WIDGET]),
    ...stripped,
  ]
}

function isFiniteSlot(slot) {
  return slot && Number.isFinite(slot.x) && Number.isFinite(slot.y)
}

// Builds one layout map from what was saved for it (if anything).
// Legacy saves (before fixed grids) only kept widget positions the user had
// moved (`custom`); un-moved widgets fall back to the default spot.
function buildLayout(items, breakpoint, density, saved, { legacy = false } = {}) {
  const grid = gridFor(breakpoint, density)
  const packed = packLayout(items, breakpoint, density)
  const layout = {}
  for (const item of items) {
    const slot = saved?.[item.id]
    const usable = isFiniteSlot(slot) && (!legacy || !isWidgetType(item.type) || slot.custom)
    layout[item.id] = usable ? fitSlot(slot, item.type, grid) : packed[item.id]
  }
  return layout
}

// Shared items + one layout map per (device, grid size) + the chosen grid size.
export function normalizeBoard(raw) {
  if (Array.isArray(raw)) {
    // Oldest format: a flat array with one shared (desktop) layout.
    const items = ensureDefaultWidgets(raw)
    const inherited = Object.fromEntries(raw.filter(isFiniteSlot).map((item) => [item.id, item]))
    return buildBoard(items, { 'desktop-m': inherited }, DEFAULT_DENSITY, true)
  }

  const items = ensureDefaultWidgets(Array.isArray(raw?.items) ? raw.items : initialBookmarks)
  let savedLayouts = raw?.layouts && typeof raw.layouts === 'object' ? raw.layouts : {}
  if (raw?.gridVersion !== GRID_VERSION) savedLayouts = rescaleV1Layouts(savedLayouts, items)
  return buildBoard(items, savedLayouts, normalizeDensity(raw?.density))
}

// Layouts saved on the version-1 grids (fewer cells) → same spots on today's grids.
function rescaleV1Layouts(savedLayouts, items) {
  const typeById = new Map(items.map((item) => [item.id, item.type]))
  const next = { ...savedLayouts }
  for (const { key, breakpoint, density } of LAYOUT_KEYS) {
    const layout = savedLayouts[key]
    if (!layout || typeof layout !== 'object') continue
    const from = GRIDS_V1[breakpoint][density]
    const to = gridFor(breakpoint, density)
    const scaled = {}
    for (const [id, slot] of Object.entries(layout)) {
      if (!isFiniteSlot(slot)) continue
      const s = scaleSlot({ w: 1, h: 1, ...slot }, from, to)
      scaled[id] = isWidgetType(typeById.get(id)) ? s : { ...s, w: 1, h: 1 }
    }
    next[key] = scaled
  }
  return next
}

function buildBoard(items, savedLayouts, density, forceLegacy = false) {
  const layouts = {}
  for (const breakpoint of ['mobile', 'desktop']) {
    const mediumKey = layoutKey(breakpoint, 'm')
    // Before fixed grids, layouts were keyed by device only ('mobile'/'desktop').
    const legacy = forceLegacy || !savedLayouts[mediumKey]
    const mediumSaved = savedLayouts[mediumKey] ?? savedLayouts[breakpoint]
    layouts[mediumKey] = buildLayout(items, breakpoint, 'm', mediumSaved, { legacy })

    for (const other of ['s', 'l']) {
      const key = layoutKey(breakpoint, other)
      if (savedLayouts[key]) {
        layouts[key] = buildLayout(items, breakpoint, other, savedLayouts[key])
      } else if (mediumSaved) {
        // First time on this grid size: start from the medium arrangement, scaled.
        const from = gridFor(breakpoint, 'm')
        const to = gridFor(breakpoint, other)
        const scaled = {}
        for (const item of items) {
          const slot = layouts[mediumKey][item.id]
          scaled[item.id] = isWidgetType(item.type) ? scaleSlot(slot, from, to) : { ...scaleSlot(slot, from, to), w: 1, h: 1 }
        }
        layouts[key] = buildLayout(items, breakpoint, other, scaled)
      } else {
        layouts[key] = packLayout(items, breakpoint, other)
      }
    }
  }
  return { items, layouts, density, gridVersion: GRID_VERSION }
}

export function createInitialBoard() {
  return normalizeBoard({ items: initialBookmarks })
}

export function mergeLayoutIntoBoard(board, key, positionedItems) {
  const nextLayout = { ...board.layouts[key] }
  for (const item of positionedItems) {
    nextLayout[item.id] = { x: item.x, y: item.y, w: item.w, h: item.h }
  }
  return {
    ...board,
    layouts: {
      ...board.layouts,
      [key]: nextLayout,
    },
  }
}

export function updateBoardItem(board, id, patch) {
  const identityPatch = stripPosition(patch)
  return {
    ...board,
    items: board.items.map((item) => (item.id === id ? { ...item, ...identityPatch } : item)),
  }
}

export function setBoardDensity(board, density) {
  return { ...board, density: normalizeDensity(density) }
}

export function addBookmarkToBoard(board, bookmark) {
  const identity = stripPosition(bookmark)
  const items = [...board.items, identity]
  const layouts = { ...board.layouts }

  for (const { key, breakpoint, density } of LAYOUT_KEYS) {
    const grid = gridFor(breakpoint, density)
    const layout = { ...layouts[key] }
    const visible = board.items.filter((item) => item.visible !== false && layout[item.id])
    const occupied = visible.map((item) => layout[item.id])
    // New icons go to the first free cell under the widgets (top of the grid if that's full).
    const belowWidgets = visible
      .filter((item) => isWidgetType(item.type))
      .reduce((max, item) => Math.max(max, layout[item.id].y + layout[item.id].h), 0)
    let cell = firstFreeCell(occupied, grid, belowWidgets < grid.rows ? belowWidgets : 0)
    if (cell.y >= grid.rows) cell = firstFreeCell(occupied, grid, 0)
    layout[identity.id] = cell
    layouts[key] = layout
  }

  return { ...board, items, layouts }
}

export function removeFromBoard(board, id) {
  const items = board.items.filter((item) => item.id !== id)
  const layouts = {}
  for (const { key } of LAYOUT_KEYS) {
    const next = { ...board.layouts[key] }
    delete next[id]
    layouts[key] = next
  }
  return { ...board, items, layouts }
}

export function resetBoardLayout(board, breakpoint, density) {
  return {
    ...board,
    layouts: {
      ...board.layouts,
      [layoutKey(breakpoint, density)]: packLayout(board.items, breakpoint, density),
    },
  }
}

// Merged view (identity + position) for one device and grid size.
export function withLayout(items, layoutMap, breakpoint, density) {
  const map = layoutMap ?? {}
  const packed = packLayout(items, breakpoint, density)
  return items.map((item) => {
    const slot = map[item.id] ?? packed[item.id]
    return { ...item, x: slot.x, y: slot.y, w: slot.w, h: slot.h }
  })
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
    next[id] = { ...slot, y: mapY(slot.y) }
  }
  return next
}

export function toFirestoreBoard(board) {
  return {
    items: board.items,
    density: board.density ?? DEFAULT_DENSITY,
    gridVersion: GRID_VERSION,
    layouts: Object.fromEntries(
      LAYOUT_KEYS.map(({ key }) => [
        key,
        mapLayoutY(board.layouts[key], (y) => (y === Infinity ? INFINITY_SENTINEL : y)),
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

  const layouts = {}
  for (const [key, layout] of Object.entries(data?.layouts ?? {})) {
    layouts[key] = mapLayoutY(layout, (y) => (y === INFINITY_SENTINEL ? Infinity : y))
  }

  return normalizeBoard({
    items: data?.items ?? [],
    layouts,
    density: data?.density,
    gridVersion: data?.gridVersion,
  })
}
