/**
 * Firebase web config. These values are NOT secret — they are meant to ship in
 * the page. What actually protects the bucket is the Storage rules in SETUP.md.
 *
 * Paste your project's values here (Firebase console > Project settings > Your apps).
 * Until you do, the site still works: Gallery and Music just show as empty.
 */
export const firebaseConfig = {
  apiKey: 'PASTE_API_KEY',
  authDomain: 'PASTE_PROJECT.firebaseapp.com',
  projectId: 'PASTE_PROJECT_ID',
  storageBucket: 'PASTE_PROJECT.appspot.com',
  appId: 'PASTE_APP_ID',
}

/** The account the upload gate signs in as. Not secret; the password is. */
export const ADMIN_EMAIL = 'eunupark@eunupark.com'

export function isConfigured() {
  return !firebaseConfig.apiKey.startsWith('PASTE_')
}
