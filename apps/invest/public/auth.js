// Firebase(Google 로그인 + Firestore 즐겨찾기). 설정이 비어 있으면 비활성.
//
// 로그인 방식
//  - *.eunupark.com : SSO(auth.eunupark.com). 세션 쿠키를 확인해 커스텀 토큰으로 로그인한다. 로그인 UI 는 인증 서버가 담당.
//  - 그 밖의 호스트(예: *.vercel.app) : 기존 Google 팝업 로그인.
const cfg = window.WI_FIREBASE || {};
const enabled = !!(cfg.apiKey && cfg.projectId && cfg.authDomain);
const emit = (user, extra = {}) => {
  window.WIAuthLast = { user, ...extra };
  window.dispatchEvent(new CustomEvent('wi-auth', { detail: window.WIAuthLast }));
};

const SSO_ORIGIN = 'https://auth.eunupark.com';
const ssoHost = /(^|\.)eunupark\.com$/i.test(location.hostname);
const PROFILE_KEY = 'wae_sso_profile';
const loadProfile = () => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; } };
const saveProfile = (p) => { try { p ? localStorage.setItem(PROFILE_KEY, JSON.stringify(p)) : localStorage.removeItem(PROFILE_KEY); } catch { /* noop */ } };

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
    // 통합 프로젝트에서 다른 앱(pin/connect 등)의 users/{uid} 와 겹치지 않게 앱별 컬렉션을 쓴다
    const ref = () => F.doc(db, 'invest_users', auth.currentUser.uid);

    // SSO 클라이언트(인증 서버가 서빙). 못 불러오면 기존 팝업 로그인으로 동작한다.
    let sso = null;
    if (ssoHost) {
      try { sso = await import(`${SSO_ORIGIN}/client.js`); } catch (e) { console.warn('SSO 클라이언트를 불러오지 못해 기존 로그인으로 동작합니다', e); }
    }

    // 커스텀 토큰 사용자는 User 에 이름/이메일이 없어 세션 프로필을 함께 쓴다.
    let profile = ssoHost ? loadProfile() : null;
    let ready = !sso; // SSO 는 세션 확인이 끝나기 전의 null 을 "로그아웃"으로 내보내지 않는다
    const current = () => {
      const u = auth.currentUser;
      if (!u) return null;
      const p = profile && profile.uid === u.uid ? profile : null;
      return { uid: u.uid, name: u.displayName || (p && (p.name || p.email)) || null, email: u.email || (p && p.email) || null, photo: u.photoURL || (p && p.picture) || null };
    };
    const publish = () => { if (ready) emit(current(), { enabled: true }); };

    async function syncSession() {
      if (auth.authStateReady) await auth.authStateReady(); // 저장된 로그인 복원이 끝난 뒤에 비교
      let s;
      try { s = await sso.fetchSession(SSO_ORIGIN); } catch { s = { user: null, error: true }; }
      if (s.error) return; // 서버 장애는 로그아웃이 아니다 — 기존 상태 유지
      profile = s.user || null;
      saveProfile(profile);
      if (!s.user) {
        if (auth.currentUser) await A.signOut(auth).catch(() => {});
      } else if (!auth.currentUser || auth.currentUser.uid !== s.user.uid) {
        await A.signInWithCustomToken(auth, s.customToken);
      }
    }

    window.WIAuth = {
      enabled: true,
      async signIn() {
        if (sso) { sso.goLogin(location.href, SSO_ORIGIN); return null; }
        const provider = new A.GoogleAuthProvider();
        try {
          return await A.signInWithPopup(auth, provider);
        } catch (e) {
          // 팝업이 막히거나 지원되지 않는 환경(앱 내 브라우저 등)이면 페이지 이동 방식으로 전환
          if (e && ['auth/popup-blocked', 'auth/operation-not-supported-in-environment'].includes(e.code)) {
            await A.signInWithRedirect(auth, provider);
            return null;
          }
          throw e;
        }
      },
      async signOut() {
        if (sso) { await sso.logout({ authOrigin: SSO_ORIGIN }); saveProfile(null); profile = null; }
        return A.signOut(auth);
      },
      async loadFavs() {
        const snap = await F.getDoc(ref());
        const f = snap.exists() ? snap.data().favs : [];
        return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
      },
      idToken: () => auth.currentUser.getIdToken(),
      saveFavs: (favs) => F.setDoc(ref(), { favs, updatedAt: F.serverTimestamp() }),
    };
    if (!sso) {
      A.getRedirectResult(auth).catch((e) =>
        window.dispatchEvent(new CustomEvent('wi-auth-error', { detail: (e && (e.code || e.message)) || 'unknown' })));
    }
    A.onAuthStateChanged(auth, publish);

    if (sso) {
      const sync = async () => {
        try { await syncSession(); } catch (e) { console.error('SSO sync failed', e); }
        ready = true;
        publish();
      };
      sync();
      // 다른 탭/서비스에서 로그인·로그아웃하고 돌아왔을 때 반영
      document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    }
  } catch (e) {
    console.error('Firebase 로드 실패', e);
    window.WIAuth = { enabled: false };
    emit(null, { enabled: false, error: String(e && e.message) });
  }
}
