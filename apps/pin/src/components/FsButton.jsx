import { useEffect, useState } from 'react'
import { fsActive, fsIcon, fsLabel, fsSupported, onFs, toggleFs } from '../wae/wae-fullscreen.js'

/** 프로필 왼쪽 전체화면 버튼(공통 규격). 못 쓰는 브라우저면 안 보인다. */
function FsButton() {
  const [on, setOn] = useState(fsActive())
  useEffect(() => onFs(() => setOn(fsActive())), [])
  if (!fsSupported()) return null
  return (
    <button type="button" className="w-icon-btn w-fs" title={fsLabel(on)} aria-label={fsLabel(on)} onClick={toggleFs} dangerouslySetInnerHTML={{ __html: fsIcon(on) }} />
  )
}

export default FsButton
