// 저장소 둘: fireStore(whyhot-60910, tbh_users/{handle} + notes/{id}, 규칙은 firebase/firestore.rules 의 "tbh" 구역)와
// *.eunupark.com 이 아닌 호스트에서 쓰는 localStore(이 브라우저에만, ?owner 를 붙이면 주인 화면).
// 의견은 로그인 없이 익명으로 쓴다. 문서에 쓴 사람 정보(uid·이름·기기)를 넣지 않고, 규칙도 그런 필드를 받지 않는다.
const AUTH = 'https://auth.eunupark.com';
const FB = 'https://www.gstatic.com/firebasejs/10.14.1';
const FLAG = 'tbh.auth'; // 이 브라우저에서 주인으로 로그인한 적이 있음

export async function fireStore(handle) {
  let cfg = null, sso = null;
  for (let i = 0; i < 3 && !cfg; i++) {
    if (i) await new Promise((r) => setTimeout(r, 700 * i));
    try { const r = await fetch(`${AUTH}/api/config`, { cache: 'no-store' }); if (r.ok) cfg = await r.json(); } catch {}
  }
  if (!cfg) throw new Error('config');
  const [{ initializeApp }, F] = await Promise.all([import(`${FB}/firebase-app.js`), import(`${FB}/firebase-firestore.js`)]);
  const app = initializeApp(cfg), db = F.getFirestore(app);
  const page = F.doc(db, 'tbh_users', handle);
  const notes = F.collection(db, 'tbh_users', handle, 'notes');
  const note = (id) => F.doc(db, 'tbh_users', handle, 'notes', id);
  const client = async () => (sso = sso || await import(`${AUTH}/client.js`));
  const flag = (v) => { try { v ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG); } catch {} };
  const flagged = () => { try { return !!localStorage.getItem(FLAG); } catch { return false; } };
  return {
    watchPage: (cb, err) => F.onSnapshot(page, (s) => cb(s.exists() ? s.data() : null), err),
    watchNotes: (n, cb, err) => F.onSnapshot(F.query(notes, F.orderBy('createdAt', 'desc'), F.limit(n)), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), err),
    add: (d) => F.setDoc(F.doc(notes), { text: d.text, img: d.img, c: d.c, createdAt: F.serverTimestamp() }),
    savePage: (d) => F.setDoc(page, { name: d.name, photo: d.photo, bg: d.bg, updatedAt: F.serverTimestamp() }),
    reply: (id, reply) => F.updateDoc(note(id), { reply }),
    remove: (id) => F.deleteDoc(note(id)),
    // 지금 로그인한 사람 { user, mine } | null(로그아웃) | undefined(서버 장애라 모름). mine = 이 페이지 주인: 지금은 페이지가 관리자(eunupark) 것 하나뿐이라 SSO 세션의 admin 으로 본다. 규칙의 tbhOwner() 가 실제로 막는다.
    async session() {
      const s = await (await client()).fetchSession(AUTH);
      const mine = !!(s.user && s.user.admin);
      if (!mine && !flagged()) return s.error ? undefined : s.user ? { user: s.user, mine } : null; // 일반 방문자는 Firebase 로그인 모듈을 받지도 않는다
      const A = await import(`${FB}/firebase-auth.js`), auth = A.getAuth(app);
      await auth.authStateReady();
      if (s.error) return auth.currentUser ? { user: { name: '' }, mine: true } : undefined; // 서버 장애는 로그아웃이 아니다
      if (!mine) { await A.signOut(auth); flag(false); return s.user ? { user: s.user, mine } : null; }
      if (!auth.currentUser || auth.currentUser.uid !== s.user.uid) await A.signInWithCustomToken(auth, s.customToken);
      flag(true);
      return { user: s.user, mine };
    },
    async logout() { await (await client()).logout({ authOrigin: AUTH }); },
    async login(to) { (await client()).goLogin(to, AUTH); },
  };
}

export function localStore(handle) {
  const K = 'tbh.demo.' + handle, subs = new Set();
  const get = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const put = async (f) => { const d = { page: null, notes: [], ...get() }; f(d); localStorage.setItem(K, JSON.stringify(d)); subs.forEach((s) => s()); };
  const sub = (f) => { subs.add(f); setTimeout(f, 0); return () => subs.delete(f); };
  addEventListener('storage', () => subs.forEach((s) => s()));
  return {
    watchPage: (cb) => sub(() => cb(get().page || null)),
    watchNotes: (n, cb) => sub(() => cb((get().notes || []).slice(0, n))),
    add: (d) => put((s) => s.notes.unshift({ ...d, createdAt: Date.now(), id: Math.random().toString(36).slice(2) })),
    savePage: (d) => put((s) => { s.page = d; }),
    reply: (id, reply) => put((s) => { s.notes.find((n) => n.id === id).reply = reply; }),
    remove: (id) => put((s) => { s.notes = s.notes.filter((n) => n.id !== id); }),
    session: async () => (new URLSearchParams(location.search).has('owner') ? { user: { name: 'Eunu Park' }, mine: true } : null),
    logout: async () => { history.replaceState(null, '', location.pathname); },
    login: async (to) => { location.href = to + '?owner'; },
  };
}
