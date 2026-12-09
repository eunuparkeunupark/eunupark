import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addBookmarkToBoard,
  createInitialBoard,
  mergeLayoutIntoBoard,
  normalizeBoard,
  parseBoard,
  removeFromBoard,
  resetBoardLayout,
  setBoardDensity,
  stringifyBoard,
  updateBoardItem,
  withLayout,
} from '../utils/bookmarkSerialization'
import { gridFor, layoutKey } from '../utils/layoutBreakpoints'
import { useLanguage } from '../i18n/LanguageContext'
import { useLayoutBreakpoint } from './useLayoutBreakpoint'

const BOARD_STORAGE_KEY = 'pinit:board'
const LEGACY_BOOKMARKS_KEY = 'pinit:bookmarks'

function loadStoredBoard() {
  try {
    const boardJson = localStorage.getItem(BOARD_STORAGE_KEY)
    if (boardJson) return parseBoard(boardJson)

    // One-time migration from the old flat bookmarks array.
    const legacy = localStorage.getItem(LEGACY_BOOKMARKS_KEY)
    if (legacy) {
      const board = parseBoard(legacy)
      localStorage.setItem(BOARD_STORAGE_KEY, stringifyBoard(board))
      return board
    }
  } catch (error) {
    console.error('Failed to load saved board from localStorage:', error)
  }
  return createInitialBoard()
}

export function usePersistedBookmarks() {
  const { t } = useLanguage()
  const breakpoint = useLayoutBreakpoint()
  const [board, setBoard] = useState(loadStoredBoard)

  useEffect(() => {
    try {
      localStorage.setItem(BOARD_STORAGE_KEY, stringifyBoard(board))
    } catch (error) {
      console.error('Failed to save board to localStorage:', error)
      alert(t.storageFull)
    }
  }, [board, t.storageFull])

  const density = board.density
  const key = layoutKey(breakpoint, density)
  const grid = gridFor(breakpoint, density)

  // Merged view for the current device + grid size — what BookmarkGrid renders.
  const bookmarks = useMemo(
    () => withLayout(board.items, board.layouts[key], breakpoint, density),
    [board, key, breakpoint, density],
  )

  // Drag/resize: write positions into the *current* layout only.
  const applyLayoutChange = useCallback(
    (positionedItems) => {
      setBoard((prev) => mergeLayoutIntoBoard(prev, key, positionedItems))
    },
    [key],
  )

  // Visibility / settings never touch positions.
  const updateItem = useCallback((id, patch) => {
    setBoard((prev) => updateBoardItem(prev, id, patch))
  }, [])

  const setDensity = useCallback((next) => {
    setBoard((prev) => setBoardDensity(prev, next))
  }, [])

  const addBookmark = useCallback((bookmark) => {
    setBoard((prev) => addBookmarkToBoard(prev, bookmark))
  }, [])

  const deleteBookmark = useCallback((id) => {
    setBoard((prev) => removeFromBoard(prev, id))
  }, [])

  const resetLayout = useCallback(() => {
    setBoard((prev) => resetBoardLayout(prev, breakpoint, density))
  }, [breakpoint, density])

  // Full replace used by cloud sync (items + both layout maps).
  const replaceBoard = useCallback((nextBoard) => {
    setBoard(normalizeBoard(nextBoard))
  }, [])

  return {
    bookmarks,
    board,
    breakpoint,
    grid,
    density,
    setDensity,
    setBookmarks: applyLayoutChange,
    updateItem,
    addBookmark,
    deleteBookmark,
    resetLayout,
    replaceBoard,
  }
}
