import { useEffect, useState } from 'react'
import { getLayoutBreakpoint } from '../utils/layoutBreakpoints'

function readBreakpoint() {
  if (typeof window === 'undefined') return 'desktop'
  return getLayoutBreakpoint(window.innerWidth)
}

// Tracks mobile vs desktop for layout storage. Icon *identity* is shared
// across devices; icon *positions* are stored per this breakpoint so a phone
// arrangement never overwrites a PC arrangement (and vice versa).
export function useLayoutBreakpoint() {
  const [breakpoint, setBreakpoint] = useState(readBreakpoint)

  useEffect(() => {
    const onResize = () => setBreakpoint(readBreakpoint())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return breakpoint
}
