// Who is here: the shared *.eunupark.com login. Village can be walked alone without it; meeting people, chat and voice need it.
import { fireStore, localStore } from './store.js';

const AUTH = 'https://auth.eunupark.com', SDK = 'https://www.gstatic.com/firebasejs/10.14.1', KEY = 'wae_sso_profile';
const host = /(^|\.)eunupark\.com$/i.test(location.hostname);
const shell = () => import(/* @vite-ignore */ new URL('../wae/wae-shell.js', location.href).href);
export interface Session { store: any | null; name: string; login: (() => void) | null }

export async function openSession(slot: HTMLElement): Promise<Session> {
  if (!host) { // development: tabs of one browser see each other
    const q = new URLSearchParams(location.search); let uid = ''; try { uid = sessionStorage.getItem('village:uid') ?? ''; if (!uid) sessionStorage.setItem('village:uid', (uid = 'g' + Math.random().toString(36).slice(2, 10))); } catch { uid = 'g' + Math.random().toString(36).slice(2, 10); }
    if (q.has('solo') || location.protocol === 'file:') return { store: null, name: '', login: null };
    return { store: localStore({ uid, name: q.get('name') ?? '', handle: '', photo: '' }), name: q.get('name') ?? '', login: null };
  }
  const sso = await import(/* @vite-ignore */ `${AUTH}/client.js`), login = () => sso.goLogin(location.href, AUTH);
  const [r, [{ initializeApp }, A, F]] = await Promise.all([fetch(`${AUTH}/api/config`, { cache: 'no-store' }), Promise.all([import(/* @vite-ignore */ `${SDK}/firebase-app.js`), import(/* @vite-ignore */ `${SDK}/firebase-auth.js`), import(/* @vite-ignore */ `${SDK}/firebase-firestore.js`)])]);
  if (!r.ok) throw new Error(`config ${r.status}`);
  const cfg = await r.json(), app = initializeApp(cfg), auth = A.getAuth(app), db = F.getFirestore(app); await auth.authStateReady();
  const s = await sso.fetchSession(AUTH).catch(() => ({ user: null, error: true })); let p = s.user ?? null;
  if (s.error) { try { p = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* */ } } // the login server is down: that is not a sign-out
  else if (!p) { if (auth.currentUser) await A.signOut(auth).catch(() => {}); } else if (auth.currentUser?.uid !== p.uid) await A.signInWithCustomToken(auth, s.customToken);
  const u = auth.currentUser; if (!u || u.isAnonymous || /^guest_/.test(u.uid)) return { store: null, name: '', login };
  if (p?.uid !== u.uid) p = {};
  const me = { uid: u.uid, name: p.name || u.displayName || '', handle: p.handle || '', photo: u.photoURL || p.picture || '', email: u.email || p.email || '' };
  shell().then((m) => m.mountProfile(slot, { fullscreen: false, user: { name: me.name, picture: me.photo }, onSignOut: async () => { try { await sso.logout({ authOrigin: AUTH }); } catch { /* */ } await A.signOut(auth).catch(() => {}); location.reload(); } })).catch(() => {});
  document.addEventListener('visibilitychange', async () => { if (document.hidden) return; const t = await sso.fetchSession(AUTH).catch(() => null); if (t && !t.error && (t.user?.uid ?? null) !== u.uid) location.reload(); });
  return { store: fireStore(F, db, me, { app, base: SDK, url: cfg.databaseURL || `https://${cfg.projectId}-default-rtdb.firebaseio.com` }), name: me.name, login: null };
}
