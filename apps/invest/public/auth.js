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
    const sameOrigin = (cfg.sameOriginHosts || []).includes(location.hostname);
    const { sameOriginHosts, ...fbCfg } = cfg;
    const app = initializeApp({ ...fbCfg, authDomain: sameOrigin ? location.host : cfg.authDomain });
    const auth = A.getAuth(app);
    const db = F.getFirestore(app);
    const ref = () => F.doc(db, 'users', auth.currentUser.uid);
    window.WIAuth = {
      enabled: true,
      // 팝업 우선, 차단/미지원 환경(앱 내 브라우저 등)이면 페이지 이동 방식으로 전환
      async signIn() {
        const provider = new A.GoogleAuthProvider();
        try {
          return await A.signInWithPopup(auth, provider);
        } catch (e) {
          if (e && ['auth/popup-blocked', 'auth/operation-not-supported-in-environment'].includes(e.code)) {
            await A.signInWithRedirect(auth, provider);
            return null;
          }
          throw e;
        }
      },
      signOut: () => A.signOut(auth),
      async loadFavs() {
        const snap = await F.getDoc(ref());
        const f = snap.exists() ? snap.data().favs : [];
        return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
      },
      saveFavs: (favs) => F.setDoc(ref(), { favs, updatedAt: F.serverTimestamp() }),
    };
    A.getRedirectResult(auth).catch((e) =>
      window.dispatchEvent(new CustomEvent('wi-auth-error', { detail: (e && (e.code || e.message)) || 'unknown' })));
    A.onAuthStateChanged(auth, (u) =>
      emit(u ? { uid: u.uid, name: u.displayName, email: u.email, photo: u.photoURL } : null, { enabled: true }));
  } catch (e) {
    console.error('Firebase 로드 실패', e);
    window.WIAuth = { enabled: false };
    emit(null, { enabled: false, error: String(e && e.message) });
  }
}
