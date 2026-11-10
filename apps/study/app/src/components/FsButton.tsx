import { useEffect, useState } from 'react'
import { enterFullscreen, exitFullscreen } from '../lib/fullscreen'

/** Chrome fullscreen toggle — shown on every screen. */
export default function FsButton({ className = '' }: { className?: string }) {
  const [fs, setFs] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  return (
    <button className={`fs-btn ${fs ? 'on' : ''} ${className}`} title={fs ? '전체화면 끝내기 (Esc)' : '전체화면'} aria-label="전체화면" onClick={() => (fs ? exitFullscreen() : enterFullscreen())}>
      <svg viewBox="0 0 16 16" aria-hidden="true">{fs
        ? <path d="M6 1v5H1M10 1v5h5M6 15v-5H1M10 15v-5h5" />
        : <path d="M1 6V1h5M15 6V1h-5M1 10v5h5M15 10v5h-5" />}</svg>
    </button>
  )
}
