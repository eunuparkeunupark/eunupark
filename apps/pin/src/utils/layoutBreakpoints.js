// Must stay in sync with BookmarkGrid's phone density threshold.
export const LAYOUT_BREAKPOINT_PX = 640

export const LAYOUT_BREAKPOINTS = ['mobile', 'desktop']

// Grid size setting: small icons on a dense grid ... large icons on a sparse one.
export const DENSITIES = ['s', 'm', 'l']
export const DEFAULT_DENSITY = 'm'

// Fixed home-screen grids (like a phone launcher's 4x6). The number of cells
// never changes with the window; the cells stretch to fill the screen.
const GRIDS = {
  mobile: {
    s: { cols: 6, rows: 11 },
    m: { cols: 5, rows: 10 },
    l: { cols: 4, rows: 8 },
  },
  desktop: {
    s: { cols: 18, rows: 9 },
    m: { cols: 15, rows: 8 },
    l: { cols: 12, rows: 6 },
  },
}

// Bump when GRIDS changes; saved layouts from an older grid are rescaled.
export const GRID_VERSION = 2

// Grids used before GRID_VERSION 2 (to rescale old saves).
export const GRIDS_V1 = {
  mobile: { s: { cols: 5, rows: 8 }, m: { cols: 4, rows: 7 }, l: { cols: 3, rows: 6 } },
  desktop: { s: { cols: 12, rows: 7 }, m: { cols: 10, rows: 6 }, l: { cols: 8, rows: 5 } },
}

// Icon size per grid size (px), shrunk only if a cell is too small for it.
const ICON_PX = {
  mobile: { s: 40, m: 50, l: 60 },
  desktop: { s: 44, m: 56, l: 68 },
}

export function iconSizeFor(breakpoint, density) {
  return ICON_PX[breakpoint === 'mobile' ? 'mobile' : 'desktop'][normalizeDensity(density)]
}

export function normalizeDensity(value) {
  return DENSITIES.includes(value) ? value : DEFAULT_DENSITY
}

export function gridFor(breakpoint, density) {
  return GRIDS[breakpoint === 'mobile' ? 'mobile' : 'desktop'][normalizeDensity(density)]
}

// Each (device, grid size) pair keeps its own arrangement.
export function layoutKey(breakpoint, density) {
  return `${breakpoint}-${normalizeDensity(density)}`
}

export const LAYOUT_KEYS = LAYOUT_BREAKPOINTS.flatMap((breakpoint) =>
  DENSITIES.map((density) => ({ key: layoutKey(breakpoint, density), breakpoint, density })),
)

export function getLayoutBreakpoint(width) {
  if (!width || width < LAYOUT_BREAKPOINT_PX) return 'mobile'
  return 'desktop'
}
