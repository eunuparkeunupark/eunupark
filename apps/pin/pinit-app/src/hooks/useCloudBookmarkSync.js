import { useEffect, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { fromFirestoreBoard, toFirestoreBoard } from '../utils/bookmarkSerialization'

// Syncs the shared icon *list* and per-breakpoint *layouts* to Firestore.
// Mobile and desktop positions stay independent maps, so rearranging on a
// phone never overwrites a PC arrangement (and vice versa).
export function useCloudBookmarkSync(user, board, replaceBoard) {
  const [syncError, setSyncError] = useState(null)

  const boardRef = useRef(board)
  useEffect(() => {
    boardRef.current = board
  }, [board])

  const skipNextCloudSaveRef = useRef(false)
  const cloudSyncReadyUidRef = useRef(null)

  useEffect(() => {
    if (!user) {
      cloudSyncReadyUidRef.current = null
      return
    }

    let isCancelled = false
    setSyncError(null)

    ;(async () => {
      try {
        const userDocRef = doc(db, 'pin_users', user.uid)
        const snapshot = await getDoc(userDocRef)
        if (isCancelled) return

        const data = snapshot.data()
        if (data && (Array.isArray(data.items) || Array.isArray(data.bookmarks))) {
          skipNextCloudSaveRef.current = true
          replaceBoard(fromFirestoreBoard(data))
        } else {
          await setDoc(userDocRef, toFirestoreBoard(boardRef.current), { merge: true })
        }
      } catch (error) {
        console.error('Failed to load board from Firestore:', error)
        if (!isCancelled) setSyncError(error)
      } finally {
        if (!isCancelled) cloudSyncReadyUidRef.current = user.uid
      }
    })()

    return () => {
      isCancelled = true
    }
  }, [user, replaceBoard])

  useEffect(() => {
    if (!user || cloudSyncReadyUidRef.current !== user.uid) return
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false
      return
    }

    setDoc(doc(db, 'pin_users', user.uid), toFirestoreBoard(board), { merge: true })
      .then(() => setSyncError(null))
      .catch((error) => {
        console.error('Failed to save board to Firestore:', error)
        setSyncError(error)
      })
  }, [board, user])

  return syncError
}
