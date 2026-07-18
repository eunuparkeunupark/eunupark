import { useCallback, useEffect, useState } from 'react'

// Mirrors react-grid-layout's own useContainerWidth, but for height. The
// library only measures width out of the box, so without this the grid has
// no idea how tall the viewport actually is and will happily place/push
// items below the visible screen. Observing the same containerRef gives a
// live height that adapts to whatever device it's rendered on (short mobile
// screen vs. tall desktop window), including orientation changes.
export function useContainerHeight(containerRef) {
  const [height, setHeight] = useState(0)

  const measureHeight = useCallback(() => {
    const node = containerRef.current
    if (node) setHeight(node.offsetHeight)
  }, [containerRef])

  useEffect(() => {
    const node = containerRef.current
    if (!node) return

    measureHeight()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setHeight(entry.contentRect.height)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [containerRef, measureHeight])

  return height
}
