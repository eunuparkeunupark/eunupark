// Data layer: Firebase Auth (SSO) + Firestore. 서버 없음, Storage 없음.
//   diary_users/{uid}            username, name, bio, avatar, accountType(anyone|friends|only), commentPolicy(allowed|friends|banned), postCount(쓴 일기 수), createdAt, notifSeenAt
//   diary_usernames/{username}   { uid }
//   diary_follows/{a_b}          follower(a), followee(b), createdAt
//   diary_entries/{id}           uid, seq(몇 번째 일기), date(YYYY-MM-DD), title, mood(1-5), thumbs[≤3], body, visibility, likes, views, comments, createdAt
//     /photos/{0|1|2}            { data }  원본(압축) 사진
//     /likes/{uid}  /views/{uid}(Read more 로 읽은 사람, 작성자만 봄)  /comments/{id}(uid, parentId, body, createdAt)
//   diary_notifs/{id}            to, from, kind(like|comment|follow), entryId, createdAt
// 일기·알림 문서 ID 는 "최신이 먼저" 정렬되게 만든다(timeId) → orderBy 없이도 최신순이라 복합 색인이 필요 없다.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithCustomToken, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where, orderBy, limit,
  writeBatch, increment, serverTimestamp, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { localDate } from './ui.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 로컬 개발(에뮬레이터): http://localhost:3000/?emulator=1
const emulatorMode = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulator');
if (emulatorMode) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  // 팝업 없이 가짜 Google 계정으로 로그인(그 뒤 새로고침)
  window.wdEmulatorSignIn = (email, name = email) => signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: email, email, email_verified: true, display_name: name, provider_id: 'google.com' })));
}

const ms = (t) => (typeof t?.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : Date.now());
const timeId = () => `${String(1e13 - Date.now()).padStart(13, '0')}${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}`;
export const currentUid = () => auth.currentUser?.uid ?? null;

/* ---------- SSO (auth.eunupark.com) — apps/connect 와 같은 방식 ---------- */
const SSO_ORIGIN = 'https://auth.eunupark.com';
const ssoHost = /(^|\.)eunupark\.com$/i.test(location.hostname) && !emulatorMode;
const PROFILE_KEY = 'wae_sso_profile';
const loadSsoProfile = () => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; } };
const saveSsoProfile = (p) => { try { p ? localStorage.setItem(PROFILE_KEY, JSON.stringify(p)) : localStorage.removeItem(PROFILE_KEY); } catch { /* noop */ } };
let sso = null;
let ssoProfile = null;

async function loadSso() {
  if (!ssoHost) return null;
  try { return await import(`${SSO_ORIGIN}/client.js`); } catch (e) { console.warn('SSO 클라이언트를 불러오지 못해 기존 로그인으로 동작합니다', e); return null; }
}

async function syncSsoSession() {
  if (auth.authStateReady) await auth.authStateReady();
  let s;
  try { s = await sso.fetchSession(SSO_ORIGIN); } catch { s = { user: null, error: true }; }
  if (s.error) {
    const stored = loadSsoProfile();
    ssoProfile = stored && auth.currentUser && stored.uid === auth.currentUser.uid ? stored : null;
    return;
  }
  ssoProfile = s.user || null;
  saveSsoProfile(ssoProfile);
  if (!s.user) { if (auth.currentUser) await signOut(auth).catch(() => {}); return; }
  if (!auth.currentUser || auth.currentUser.uid !== s.user.uid) await signInWithCustomToken(auth, s.customToken);
}

const identOf = (fbUser) => {
  const p = ssoProfile && ssoProfile.uid === fbUser.uid ? ssoProfile : null;
  return {
    uid: fbUser.uid,
    email: fbUser.email || p?.email || null,
    displayName: fbUser.displayName || p?.name || null,
    photoURL: fbUser.photoURL || p?.picture || null,
  };
};

/* ---------- users ---------- */
const userCache = new Map();
const toUser = (id, d) => ({
  id, username: d.username, name: d.name, bio: d.bio || '', avatar: d.avatar || null,
  accountType: d.accountType || 'anyone', commentPolicy: d.commentPolicy || 'allowed',
  postCount: typeof d.postCount === 'number' ? d.postCount : null, notifSeenAt: ms(d.notifSeenAt),
});

export async function getUserById(uid, fresh = false) {
  if (fresh) userCache.delete(uid);
  if (!userCache.has(uid)) {
    const p = getDoc(doc(db, 'diary_users', uid)).then((s) => (
      s.exists() ? toUser(uid, s.data()) : { id: uid, username: 'deleted', name: 'Deleted user', bio: '', avatar: null, postCount: 0 }));
    p.catch(() => userCache.delete(uid));
    userCache.set(uid, p);
  }
  return userCache.get(uid);
}

export async function getUserByUsername(username) {
  const s = await getDoc(doc(db, 'diary_usernames', String(username).toLowerCase()));
  return s.exists() ? getUserById(s.data().uid, true) : null;
}

async function ensureProfile(rawUser) {
  const fbUser = identOf(rawUser);
  const uid = fbUser.uid;
  const existing = await getDoc(doc(db, 'diary_users', uid));
  if (existing.exists()) return getUserById(uid, true);

  // 첫 로그인: 이메일 앞부분으로 사용자명을 만든다
  const base = ((fbUser.email || 'user').split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'user')
    .slice(0, 18).padEnd(3, '_');
  for (let i = 0; i < 8; i++) {
    const username = i === 0 ? base : `${base}${Math.floor(100 + Math.random() * 99900)}`;
    if ((await getDoc(doc(db, 'diary_usernames', username))).exists()) continue;
    const batch = writeBatch(db);
    batch.set(doc(db, 'diary_usernames', username), { uid });
    batch.set(doc(db, 'diary_users', uid), {
      username, name: (fbUser.displayName || username).slice(0, 40), bio: '',
      avatar: fbUser.photoURL && fbUser.photoURL.startsWith('https://') ? fbUser.photoURL : null,
      accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 0,
      createdAt: serverTimestamp(), notifSeenAt: serverTimestamp(),
    });
    try { await batch.commit(); break; } catch (e) { if (e.code !== 'permission-denied' || i === 7) throw e; }
  }
  return getUserById(uid, true);
}

export let authError = null;

export async function initAuth() {
  sso = await loadSso();
  if (sso) {
    try { await syncSsoSession(); } catch (e) { console.error('SSO sync failed', e); }
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      let s;
      try { s = await sso.fetchSession(SSO_ORIGIN); } catch { return; }
      if (s.error) return;
      if ((s.user?.uid ?? null) !== (auth.currentUser?.uid ?? null)) location.reload();
    });
  }
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, async (fbUser) => {
      off();
      try { resolve(fbUser ? await ensureProfile(fbUser) : null); } catch (e) { console.error(e); authError = e; resolve(null); }
    });
  });
}

export async function loginWithGoogle() {
  if (sso) {
    sso.goLogin(location.href, SSO_ORIGIN);
    return new Promise(() => {});
  }
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  return ensureProfile(user);
}

export async function logout() {
  if (sso) { await sso.logout({ authOrigin: SSO_ORIGIN }); saveSsoProfile(null); ssoProfile = null; }
  await signOut(auth);
  userCache.clear();
}

export const refreshMe = () => getUserById(currentUid(), true);

/** 프로필 수정. 공개범위(accountType)를 바꾸면 내 일기 전부의 visibility 도 같이 바꾼다. */
export async function updateProfile({ name, bio, avatar, accountType, commentPolicy }) {
  const uid = currentUid();
  const before = await getUserById(uid, true);
  const data = { name, bio, accountType, commentPolicy };
  if (avatar !== undefined) data.avatar = avatar;
  const userRef = doc(db, 'diary_users', uid);
  if (accountType === before.accountType) {
    const batch = writeBatch(db);
    batch.update(userRef, data);
    await batch.commit();
  } else {
    const mine = (await getDocs(query(collection(db, 'diary_entries'), where('uid', '==', uid)))).docs;
    for (let i = 0; i < Math.max(1, mine.length); i += 400) {
      const batch = writeBatch(db);
      if (i === 0) batch.update(userRef, data);
      mine.slice(i, i + 400).forEach((d) => batch.update(d.ref, { visibility: accountType }));
      await batch.commit();
    }
  }
  return getUserById(uid, true);
}

/* ---------- follows ---------- */
const followRef = (a, b) => doc(db, 'diary_follows', `${a}_${b}`);

export async function relation(owner) {
  const me = currentUid();
  if (!me || me === owner) return { self: me === owner, following: false, followedBy: false, friends: me === owner };
  const [a, b] = await Promise.all([getDoc(followRef(me, owner)), getDoc(followRef(owner, me))]);
  return { self: false, following: a.exists(), followedBy: b.exists(), friends: a.exists() && b.exists() };
}

export async function follow(owner) {
  const me = currentUid();
  const batch = writeBatch(db);
  batch.set(followRef(me, owner), { follower: me, followee: owner, createdAt: serverTimestamp() });
  batch.set(doc(db, 'diary_notifs', timeId()), { to: owner, from: me, kind: 'follow', entryId: null, createdAt: serverTimestamp() });
  await batch.commit();
}

export async function unfollow(owner) {
  const batch = writeBatch(db);
  batch.delete(followRef(currentUid(), owner));
  await batch.commit();
}

export async function followCounts(uid) {
  const col = collection(db, 'diary_follows');
  const [a, b] = await Promise.all([
    getDocs(query(col, where('followee', '==', uid), limit(1000))),
    getDocs(query(col, where('follower', '==', uid), limit(1000))),
  ]);
  return { followers: a.size, following: b.size, followingIds: b.docs.map((d) => d.data().followee) };
}

/* ---------- entries ---------- */
async function toEntry(id, d) {
  return {
    id, uid: d.uid, seq: d.seq ?? d.day ?? 0, hasSeq: typeof d.seq === 'number', date: d.date || localDate(ms(d.createdAt)), title: d.title || '', mood: d.mood || 3, thumbs: d.thumbs || [], body: d.body || '',
    visibility: d.visibility || 'anyone', likes: d.likes || 0, views: d.views || 0, comments: d.comments || 0,
    createdAt: ms(d.createdAt), author: await getUserById(d.uid),
  };
}
const byNewest = (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1);

/** 한 사람의 일기 중 지금 사용자가 볼 수 있는 것만(규칙과 똑같은 조건으로 쿼리해야 한다). */
export async function listUserEntries(owner, rel) {
  rel = rel || await relation(owner);
  const col = collection(db, 'diary_entries');
  const queries = rel.self
    ? [query(col, where('uid', '==', owner), limit(300))]
    : (rel.friends ? ['anyone', 'friends'] : ['anyone']).map((v) => query(col, where('uid', '==', owner), where('visibility', '==', v), limit(300)));
  const snaps = await Promise.all(queries.map(getDocs));
  const entries = await Promise.all(snaps.flatMap((s) => s.docs).map((d) => toEntry(d.id, d.data())));
  entries.sort(byNewest);
  if (rel.self && owner === currentUid()) {
    const me = await getUserById(owner);
    if (me.postCount === null || entries.some((e) => !e.hasSeq)) {
      try { await renumber(owner, entries); } catch (e) { console.warn('renumber failed', e); }
    }
  }
  return entries;
}

/** 번호(seq)가 없던 예전 일기: 올린 순서대로 1, 2, 3… 을 매기고 프로필 postCount 를 맞춘다(본인만). */
async function renumber(uid, entries) {
  const oldest = entries.slice().sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? 1 : -1));
  const writes = [];
  oldest.forEach((e, i) => { if (e.seq !== i + 1 || !e.hasSeq) { writes.push([e.id, i + 1]); } e.seq = i + 1; e.hasSeq = true; });
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    writes.slice(i, i + 400).forEach(([id, seq]) => batch.update(doc(db, 'diary_entries', id), { seq }));
    await batch.commit();
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'diary_users', uid), { postCount: oldest.length });
  await batch.commit();
  userCache.delete(uid);
}

/**
 * 임시: WhyDaily(옛 이름) 시절 내 일기(daily_entries)를 WhyDiary 로 가져온다. 같은 문서 ID 로 복사해서 두 번 들어오지 않는다.
 * 옛 글은 규칙상 본인만 읽을 수 있다. 가져온 개수를 돌려준다. (모두 옮기고 daily_* 를 지우면 이 함수와 규칙을 뺀다)
 */
export async function importFromDaily() {
  const uid = currentUid();
  if (!uid) return 0;
  const old = (await getDocs(query(collection(db, 'daily_entries'), where('uid', '==', uid), limit(300)))).docs;
  if (!old.length) return 0;
  const have = new Set((await getDocs(query(collection(db, 'diary_entries'), where('uid', '==', uid), limit(300)))).docs.map((d) => d.id));
  const todo = old.filter((d) => !have.has(d.id)).sort((a, b) => ms(a.data().createdAt) - ms(b.data().createdAt));
  let n = 0;
  for (const d of todo) {
    const o = d.data();
    const me = await getUserById(uid, true);
    const seq = (me.postCount ?? 0) + 1;
    const photos = (await getDocs(collection(db, 'daily_entries', d.id, 'photos'))).docs
      .filter((p) => ['0', '1', '2'].includes(p.id) && typeof p.data().data === 'string');
    const date = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : localDate(ms(o.createdAt));
    const ref = doc(db, 'diary_entries', d.id);
    const batch = writeBatch(db);
    batch.set(ref, {
      uid, seq, date,
      title: String(o.title || 'Untitled').slice(0, 100),
      mood: Number.isInteger(o.mood) && o.mood >= 1 && o.mood <= 5 ? o.mood : 3,
      body: String(o.body || '').slice(0, 5000),
      thumbs: (o.thumbs || o.images || []).filter((t) => typeof t === 'string').slice(0, 3),
      visibility: me.accountType || 'anyone',
      likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'diary_users', uid), { postCount: seq });
    photos.forEach((p) => batch.set(doc(ref, 'photos', p.id), { data: p.data().data }));
    await batch.commit();
    userCache.delete(uid);
    n += 1;
  }
  return n;
}

/** 홈: 내가 팔로우한 사람들 + 내 일기. 비어 있으면(또는 로그아웃) 공개 일기 둘러보기. */
export async function listHome() {
  const me = currentUid();
  let entries = [];
  if (me) {
    const following = (await getDocs(query(collection(db, 'diary_follows'), where('follower', '==', me), limit(200))))
      .docs.map((d) => d.data().followee);
    const lists = await Promise.all([me, ...following].map(async (uid) => {
      try {
        const rel = uid === me ? { self: true } : { friends: (await getDoc(followRef(uid, me))).exists() };
        return await listUserEntries(uid, rel);
      } catch (e) { console.warn('feed', uid, e); return []; }
    }));
    entries = lists.flat().sort(byNewest).slice(0, 60);
  }
  if (entries.length) return { kind: 'following', entries };
  return { kind: 'discover', entries: await listPublic() };
}

export async function listPublic() {
  const snap = await getDocs(query(collection(db, 'diary_entries'), where('visibility', '==', 'anyone'), limit(40)));
  return (await Promise.all(snap.docs.map((d) => toEntry(d.id, d.data())))).sort(byNewest);
}

export async function getEntry(id) {
  const snap = await getDoc(doc(db, 'diary_entries', id));
  return snap.exists() ? toEntry(snap.id, snap.data()) : null;
}

export async function isLiked(id) {
  const uid = currentUid();
  return uid ? (await getDoc(doc(db, 'diary_entries', id, 'likes', uid))).exists() : false;
}

export async function getPhotos(entry) {
  const snaps = await Promise.all(entry.thumbs.map((_, i) => getDoc(doc(db, 'diary_entries', entry.id, 'photos', String(i)))));
  return snaps.map((s, i) => (s.exists() ? s.data().data : entry.thumbs[i]));
}

export async function getComments(id) {
  const cs = await getDocs(query(collection(db, 'diary_entries', id, 'comments'), orderBy('createdAt')));
  return Promise.all(cs.docs.map(async (d) => ({
    id: d.id, parentId: d.data().parentId || null, body: d.data().body,
    createdAt: ms(d.data().createdAt), author: await getUserById(d.data().uid),
  })));
}

/** 지금 쓰면 붙을 번호(#N). 예전 데이터라 postCount 가 없으면 먼저 번호를 매긴다. */
export async function nextSeq(me) {
  let user = await getUserById(me.id, true);
  if (user.postCount === null) {
    await listUserEntries(me.id, { self: true });
    user = await getUserById(me.id, true);
  }
  return { seq: (user.postCount || 0) + 1, date: localDate() };
}

/** photos: [{ photo, thumb }] (data URL, image.js 의 compressPhoto 결과) */
export async function createEntry({ title, mood, body, photos }) {
  const uid = currentUid();
  const me = await getUserById(uid, true);
  const { seq, date } = await nextSeq(me);
  const id = timeId();
  const entryRef = doc(db, 'diary_entries', id);
  const batch = writeBatch(db);
  batch.set(entryRef, {
    uid, seq, date, title, mood, body, thumbs: photos.map((p) => p.thumb), visibility: me.accountType,
    likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'diary_users', uid), { postCount: increment(1) });
  photos.forEach((p, i) => batch.set(doc(entryRef, 'photos', String(i)), { data: p.photo }));
  await batch.commit();
  userCache.delete(uid);
  return { id, seq };
}

/** photos 가 null 이면 사진은 그대로. 배열이면 전부 교체. */
export async function updateEntry(entry, { title, mood, body, photos }) {
  const entryRef = doc(db, 'diary_entries', entry.id);
  const batch = writeBatch(db);
  const data = { title, mood, body };
  if (photos) {
    data.thumbs = photos.map((p) => p.thumb);
    photos.forEach((p, i) => batch.set(doc(entryRef, 'photos', String(i)), { data: p.photo }));
    for (let i = photos.length; i < 3; i++) batch.delete(doc(entryRef, 'photos', String(i)));
  }
  batch.update(entryRef, data);
  await batch.commit();
}

export async function deleteEntry(entry) {
  const entryRef = doc(db, 'diary_entries', entry.id);
  try {
    for (const sub of ['comments', 'likes', 'views']) {
      const docs = (await getDocs(collection(entryRef, sub))).docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (e) { console.warn('cleanup failed', e); }
  const batch = writeBatch(db);
  [0, 1, 2].forEach((i) => batch.delete(doc(entryRef, 'photos', String(i))));
  batch.delete(entryRef);
  await batch.commit();
}

/** Read more 를 눌러 끝까지 읽었을 때만 조회로 센다. 한 사람당 한 번, 작성자 본인은 세지 않는다. 셌으면 true. */
export async function addView(entry) {
  const uid = currentUid();
  if (!uid || uid === entry.uid) return false;
  const viewRef = doc(db, 'diary_entries', entry.id, 'views', uid);
  if ((await getDoc(viewRef)).exists()) return false;
  const batch = writeBatch(db);
  batch.set(viewRef, { createdAt: serverTimestamp() });
  batch.update(doc(db, 'diary_entries', entry.id), { views: increment(1) });
  await batch.commit();
  return true;
}

async function people(entry, sub) {
  const snap = await getDocs(query(collection(db, 'diary_entries', entry.id, sub), orderBy('createdAt', 'desc'), limit(500)));
  return Promise.all(snap.docs.map(async (d) => ({ user: await getUserById(d.id), at: ms(d.data().createdAt) })));
}
/** 작성자만: 좋아요 누른 사람 / 읽은 사람 목록(최신순) */
export const listLikers = (entry) => people(entry, 'likes');
export const listViewers = (entry) => people(entry, 'views');

export async function toggleLike(entry) {
  const uid = currentUid();
  const likeRef = doc(db, 'diary_entries', entry.id, 'likes', uid);
  const entryRef = doc(db, 'diary_entries', entry.id);
  const liked = (await getDoc(likeRef)).exists();
  const batch = writeBatch(db);
  if (liked) { batch.delete(likeRef); batch.update(entryRef, { likes: increment(-1) }); }
  else {
    batch.set(likeRef, { createdAt: serverTimestamp() });
    batch.update(entryRef, { likes: increment(1) });
    if (entry.uid !== uid) batch.set(doc(db, 'diary_notifs', timeId()), { to: entry.uid, from: uid, kind: 'like', entryId: entry.id, createdAt: serverTimestamp() });
  }
  await batch.commit();
  return { liked: !liked, likes: (await getDoc(entryRef)).data().likes };
}

export async function addComment(entry, body, parent) {
  const uid = currentUid();
  const parentId = parent ? (parent.parentId ?? parent.id) : null; // 답글은 한 단계만
  const cRef = doc(collection(db, 'diary_entries', entry.id, 'comments'));
  const batch = writeBatch(db);
  batch.set(cRef, { uid, parentId, body, createdAt: serverTimestamp() });
  batch.update(doc(db, 'diary_entries', entry.id), { comments: increment(1) });
  if (entry.uid !== uid) batch.set(doc(db, 'diary_notifs', timeId()), { to: entry.uid, from: uid, kind: 'comment', entryId: entry.id, createdAt: serverTimestamp() });
  await batch.commit();
  return { id: cRef.id, parentId, body, createdAt: Date.now(), author: await getUserById(uid) };
}

export async function deleteComments(entry, ids) {
  const batch = writeBatch(db);
  ids.forEach((id) => batch.delete(doc(db, 'diary_entries', entry.id, 'comments', id)));
  batch.update(doc(db, 'diary_entries', entry.id), { comments: increment(-ids.length) });
  await batch.commit();
}

/* ---------- notifications ---------- */
export async function listNotifs() {
  const snap = await getDocs(query(collection(db, 'diary_notifs'), where('to', '==', currentUid()), limit(40)));
  return Promise.all(snap.docs.map(async (d) => ({
    id: d.id, kind: d.data().kind, entryId: d.data().entryId || null,
    createdAt: ms(d.data().createdAt), from: await getUserById(d.data().from),
  })));
}

export async function markNotifsSeen() {
  const batch = writeBatch(db);
  batch.update(doc(db, 'diary_users', currentUid()), { notifSeenAt: serverTimestamp() });
  await batch.commit();
  userCache.delete(currentUid());
}
