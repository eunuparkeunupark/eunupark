// Must stay in sync with BookmarkGrid's phone density threshold.
export const LAYOUT_BREAKPOINT_PX = 640

export const LAYOUT_BREAKPOINTS = ['mobile', 'desktop']

export function getLayoutBreakpoint(width) {
  if (!width || width < LAYOUT_BREAKPOINT_PX) return 'mobile'
  return 'desktop'
}

export function colsForBreakpoint(breakpoint) {
  return breakpoint === 'mobile' ? 4 : 6
}
