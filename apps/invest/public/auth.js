// Firebase(Google 로그인 + Firestore 즐겨찾기). 설정이 비어 있으면 비활성.
const cfg = window.WI_FIREBASE || {};
const enabled = !!(cfg.apiKey && cfg.projectId && cfg.authDomain);
const emit = (user, extra = {}) => {
  window.WIAuthLast = { user, ...extra };
  window.dispatchEvent(new CustomEvent('wi-auth', { detail: window.WIAuthLast }));
};

if (!enabled) {
  window.WIAuth = { enabled: false };
  emit(null, { enabled: false });
} else {
  try {
    const V = '10.12.2';
    const base = `https://www.gstatic.com/firebasejs/${V}`;
    const [{ initializeApp }, A, F] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`),
    ]);
    const app = initializeApp(cfg);
    const auth = A.getAuth(app);
    const db = F.getFirestore(app);
    const ref = () => F.doc(db, 'users', auth.currentUser.uid);
    window.WIAuth = {
      enabled: true,
      signIn: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
      signOut: () => A.signOut(auth),
      async loadFavs() {
        const snap = await F.getDoc(ref());
        const f = snap.exists() ? snap.data().favs : [];
        return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
      },
      saveFavs: (favs) => F.setDoc(ref(), { favs, updatedAt: F.serverTimestamp() }),
    };
    A.onAuthStateChanged(auth, (u) =>
      emit(u ? { uid: u.uid, name: u.displayName, email: u.email, photo: u.photoURL } : null, { enabled: true }));
  } catch (e) {
    console.error('Firebase 로드 실패', e);
    window.WIAuth = { enabled: false };
    emit(null, { enabled: false, error: String(e && e.message) });
  }
}
