import { useEffect, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import {
  ensureDefaultWidgets,
  fromFirestoreBookmarks,
  sanitizeBookmarks,
  toFirestoreBookmarks,
} from '../utils/bookmarkSerialization'

// Mirrors `bookmarks` to/from the signed-in user's Firestore document, so
// the same layout shows up after logging in on another device/browser.
// Pass the same `bookmarks`/`setBookmarks` pair used for local
// (localStorage-backed) state - this hook only adds the cloud side effects.
export function useCloudBookmarkSync(user, bookmarks, setBookmarks) {
  // Firestore permission errors (by far the most common cause of "sync just
  // doesn't work") were previously only logged to the console, so failures
  // were invisible in the UI. Surfacing the last error lets the caller show
  // a visible warning instead.
  const [syncError, setSyncError] = useState(null)

  // Always holds the latest bookmarks so the async cloud-fetch effect below
  // can read the current value without depending on `bookmarks` (which would
  // re-trigger the Firestore fetch on every local edit).
  const bookmarksRef = useRef(bookmarks)
  useEffect(() => {
    bookmarksRef.current = bookmarks
  }, [bookmarks])

  // Guards against the cloud fetch (which calls setBookmarks) immediately
  // triggering a redundant write straight back to Firestore.
  const skipNextCloudSaveRef = useRef(false)
  // Set to the signed-in uid once that user's initial cloud fetch/upload has
  // finished, so the "save to Firestore" effect doesn't race ahead of it and
  // overwrite cloud data with stale local data right after login.
  const cloudSyncReadyUidRef = useRef(null)

  // Load: when a user logs in, pull their bookmarks down from Firestore. If
  // they have no cloud data yet (first login), upload the current local
  // bookmarks so the cloud copy is seeded from this device.
  useEffect(() => {
    if (!user) {
      cloudSyncReadyUidRef.current = null
      return
    }

    let isCancelled = false
    setSyncError(null)

    ;(async () => {
      try {
        const userDocRef = doc(db, 'users', user.uid)
        const snapshot = await getDoc(userDocRef)
        if (isCancelled) return

        const cloudBookmarks = snapshot.data()?.bookmarks
        if (Array.isArray(cloudBookmarks)) {
          skipNextCloudSaveRef.current = true
          setBookmarks(ensureDefaultWidgets(sanitizeBookmarks(fromFirestoreBookmarks(cloudBookmarks))))
        } else {
          await setDoc(userDocRef, { bookmarks: toFirestoreBookmarks(bookmarksRef.current) })
        }
      } catch (error) {
        console.error('Firestore에서 북마크를 불러오지 못했습니다:', error)
        if (!isCancelled) setSyncError(error)
      } finally {
        if (!isCancelled) cloudSyncReadyUidRef.current = user.uid
      }
    })()

    return () => {
      isCancelled = true
    }
  }, [user, setBookmarks])

  // Save: whenever bookmarks change while logged in, mirror them to
  // Firestore so the same layout shows up after logging in on another
  // device/browser.
  useEffect(() => {
    if (!user || cloudSyncReadyUidRef.current !== user.uid) return
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false
      return
    }

    setDoc(doc(db, 'users', user.uid), { bookmarks: toFirestoreBookmarks(bookmarks) }, { merge: true })
      .then(() => setSyncError(null))
      .catch((error) => {
        console.error('Firestore에 북마크를 저장하지 못했습니다:', error)
        setSyncError(error)
      })
  }, [bookmarks, user])

  return syncError
}
