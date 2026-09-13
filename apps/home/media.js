/**
 * Owns every Firebase call the site makes: listing media, uploading it, and the
 * admin sign-in behind the upload gate. Nothing else in the app touches Firebase.
 *
 * Layout in the bucket:
 *   gallery/<id>.<ext>        photo or video   (contentType tells which)
 *   music/audio/<id>.<ext>    track
 *   music/covers/<id>.<ext>   optional artwork for that track
 *
 * Display title and cover path travel as Storage custom metadata, so there is no
 * second database to keep in sync.
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'
import {
  getStorage,
  ref,
  listAll,
  getMetadata,
  getDownloadURL,
  uploadBytesResumable,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js'

import { firebaseConfig, ADMIN_EMAIL, isConfigured } from './firebase-config.js'

let auth = null
let storage = null

if (isConfigured()) {
  const app = initializeApp(firebaseConfig)
  auth = getAuth(app)
  storage = getStorage(app)
}

export { isConfigured }

/** Sortable, collision-resistant id so listAll() comes back in upload order. */
function newId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function extensionOf(file) {
  const dot = file.name.lastIndexOf('.')
  return dot > -1 ? file.name.slice(dot) : ''
}

function titleOf(file) {
  const dot = file.name.lastIndexOf('.')
  return dot > -1 ? file.name.slice(0, dot) : file.name
}

/**
 * Reads one Storage item into the shape the UI renders.
 * Returns null for items that fail (a half-finished upload, say) so one bad
 * file cannot blank out the whole grid.
 */
async function describe(item) {
  try {
    const [meta, url] = await Promise.all([getMetadata(item), getDownloadURL(item)])
    const custom = meta.customMetadata || {}
    let coverUrl = null
    if (custom.coverPath) {
      coverUrl = await getDownloadURL(ref(storage, custom.coverPath)).catch(() => null)
    }
    return {
      name: item.name,
      url,
      coverUrl,
      title: custom.title || titleOf({ name: item.name }),
      contentType: meta.contentType || '',
      isVideo: (meta.contentType || '').startsWith('video/'),
    }
  } catch {
    return null
  }
}

/**
 * @param {'gallery'|'music'} kind
 * @returns {Promise<Array>} newest first
 */
export async function listMedia(kind) {
  if (!storage) return []
  const path = kind === 'music' ? 'music/audio' : 'gallery'
  const { items } = await listAll(ref(storage, path))
  const described = await Promise.all(items.map(describe))
  return described.filter(Boolean).sort((a, b) => b.name.localeCompare(a.name))
}

/**
 * @param {'gallery'|'music'} kind
 * @param {File} file            photo/video for gallery, audio for music
 * @param {{cover?: File, onProgress?: (pct: number) => void}} [opts]
 */
export async function uploadMedia(kind, file, opts = {}) {
  if (!storage) throw new Error('Firebase is not configured yet — see SETUP.md')
  const { cover, onProgress } = opts
  const id = newId()

  // The cover goes up first so the track's metadata can point at a file that exists.
  let coverPath = null
  if (kind === 'music' && cover) {
    coverPath = `music/covers/${id}${extensionOf(cover)}`
    await uploadBytesResumable(ref(storage, coverPath), cover)
  }

  const path =
    kind === 'music' ? `music/audio/${id}${extensionOf(file)}` : `gallery/${id}${extensionOf(file)}`

  const task = uploadBytesResumable(ref(storage, path), file, {
    contentType: file.type || 'application/octet-stream',
    customMetadata: { title: titleOf(file), ...(coverPath ? { coverPath } : {}) },
  })

  await new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (snap) => onProgress?.(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      reject,
      resolve,
    )
  })
}

/** Signs in as the admin account. Throws if the password is wrong. */
export async function signInAdmin(password) {
  if (!auth) throw new Error('Firebase is not configured yet — see SETUP.md')
  await signInWithEmailAndPassword(auth, ADMIN_EMAIL, password)
}

export async function signOutAdmin() {
  if (auth) await signOut(auth)
}

/** @param {(signedIn: boolean) => void} cb */
export function onAdminChange(cb) {
  if (!auth) return cb(false)
  onAuthStateChanged(auth, (user) => cb(Boolean(user)))
}
