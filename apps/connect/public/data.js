// Data layer: Firebase Auth + Firestore + Storage (no server needed).
// Data model
//   connect_users/{uid}         username (lowercase, unique), name, bio, avatar, createdAt
//   connect_usernames/{username} { uid }   – claims a username
//   connect_posts/{postId}      uid, title, type, media, mediaPath, thumb, thumbPath, width, height, views, likes, comments, createdAt
//   connect_posts/{postId}/likes/{uid}  { createdAt }
//   connect_posts/{postId}/comments/{id} uid, parentId, body, createdAt
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithCustomToken, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, addDoc, updateDoc, collection, query, where, orderBy, limit,
  writeBatch, increment, serverTimestamp, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {
  getStorage, ref, uploadBytes, uploadBytesResumable, getDownloadURL, deleteObject, connectStorageEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js';
import { firebaseConfig, storageEnabled } from './firebase-config.js';
import { plainText } from './richtext.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// local development against the Firebase emulators: http://localhost:3000/?emulator=1
if (['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulator')) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
  // dev helper: sign in with a fake Google account without the popup (then reload the page)
  window.wcEmulatorSignIn = (email, name = email) => signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: email, email, email_verified: true, display_name: name, provider_id: 'google.com' })));
}

const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};
const ms = (t) => (typeof t?.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : Date.now());
export const currentUid = () => auth.currentUser?.uid ?? null;

/* ---------- SSO (auth.eunupark.com) ----------
 * *.eunupark.com 에서는 로그인 UI/세션을 인증 서버가 담당한다(세션 쿠키 → 커스텀 토큰으로 Firebase 로그인).
 * 그 밖의 호스트(에뮬레이터 개발 등)는 기존 Google 팝업 로그인. 커스텀 토큰 사용자는 User 에 이메일/이름/사진이 없어
 * 세션 프로필을 함께 쓴다(첫 로그인 시 사용자명을 이메일에서 만들기 때문). */
const SSO_ORIGIN = 'https://auth.eunupark.com';
const emulatorMode = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulator');
const ssoHost = /(^|\.)eunupark\.com$/i.test(location.hostname) && !emulatorMode;
const PROFILE_KEY = 'wae_sso_profile';
const loadSsoProfile = () => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; } };
const saveSsoProfile = (p) => { try { p ? localStorage.setItem(PROFILE_KEY, JSON.stringify(p)) : localStorage.removeItem(PROFILE_KEY); } catch { /* noop */ } };
let sso = null;       // client.js 모듈(SSO 사용 시)
let ssoProfile = null; // 마지막으로 확인한 세션 프로필

async function loadSso() {
  if (!ssoHost) return null;
  try { return await import(`${SSO_ORIGIN}/client.js`); } catch (e) { console.warn('SSO 클라이언트를 불러오지 못해 기존 로그인으로 동작합니다', e); return null; }
}

/** 세션 쿠키에 맞춰 Firebase 로그인 상태를 맞춘다. 서버 장애는 로그아웃으로 보지 않는다. */
async function syncSsoSession() {
  if (auth.authStateReady) await auth.authStateReady(); // 저장된 로그인 복원이 끝난 뒤에 비교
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

// Cloud Storage 는 Blaze 요금제가 필요하다(firebase-config.js 의 storageEnabled). 꺼져 있으면 업로드를 막고 안내한다.
const uploadsOff = () => Object.assign(new Error('Photo and video uploads are not available yet. Text posts still work.'), { code: 'uploads-disabled' });

/* ---------- users ---------- */
const userCache = new Map();
const toUser = (id, d) => ({ id, username: d.username || id, name: d.name || d.username || 'User', bio: d.bio || '', avatar: d.avatar || null });

export async function getUserById(uid) {
  if (!userCache.has(uid)) {
    userCache.set(uid, getDoc(doc(db, 'connect_users', uid)).then((s) => (
      s.exists() ? toUser(uid, s.data()) : { id: uid, username: 'deleted', name: 'Deleted user', bio: '', avatar: null })));
  }
  return userCache.get(uid);
}

export async function getUserByUsername(username) {
  const s = await getDoc(doc(db, 'connect_usernames', String(username).toLowerCase()));
  return s.exists() ? getUserById(s.data().uid) : null;
}

async function ensureProfile(rawUser) {
  const fbUser = identOf(rawUser);
  const uid = fbUser.uid;
  userCache.delete(uid);
  const existing = await getDoc(doc(db, 'connect_users', uid));
  if (existing.exists()) return getUserById(uid);

  // first login: claim a username derived from the email prefix
  const base = ((fbUser.email || 'user').split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'user')
    .slice(0, 18).padEnd(3, '_');
  for (let i = 0; i < 8; i++) {
    const username = i === 0 ? base : `${base}${Math.floor(100 + Math.random() * 99900)}`;
    if ((await getDoc(doc(db, 'connect_usernames', username))).exists()) continue;
    const batch = writeBatch(db);
    batch.set(doc(db, 'connect_usernames', username), { uid });
    batch.set(doc(db, 'connect_users', uid), {
      username, name: (fbUser.displayName || username).slice(0, 40), bio: '',
      avatar: fbUser.photoURL || null, createdAt: serverTimestamp(),
    });
    try { await batch.commit(); break; } catch (e) { if (e.code !== 'permission-denied' || i === 7) throw e; }
  }
  return getUserById(uid);
}

/** 로그인은 됐지만 프로필을 불러오지 못했을 때의 오류(예: Firestore 규칙 미게시). 앱이 화면에 알려준다. */
export let authError = null;

/** Resolves once with the signed-in profile (or null) after Firebase restores the session. */
export async function initAuth() {
  sso = await loadSso();
  if (sso) {
    try { await syncSsoSession(); } catch (e) { console.error('SSO sync failed', e); }
    // 다른 탭/서비스에서 로그인·로그아웃하고 돌아왔을 때: 세션이 달라졌으면 새로고침해서 반영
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
    sso.goLogin(location.href, SSO_ORIGIN); // 인증 서버로 이동한다. 돌아오면 initAuth 가 로그인 상태를 복원한다.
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

export async function updateProfile({ name, bio, avatarFile }) {
  const uid = currentUid();
  const data = { name, bio };
  if (avatarFile) {
    if (!storageEnabled) throw uploadsOff();
    const path = `connect/avatars/${uid}/${Date.now()}.${EXT[avatarFile.type] || 'jpg'}`;
    await uploadBytes(ref(storage, path), avatarFile, { contentType: avatarFile.type });
    data.avatar = await getDownloadURL(ref(storage, path));
  }
  await updateDoc(doc(db, 'connect_users', uid), data);
  userCache.delete(uid);
  return getUserById(uid);
}

/* ---------- posts ---------- */
async function toPost(id, d) {
  return {
    id, title: d.title, type: d.type, media: d.media || null, thumb: d.thumb || null,
    mediaPath: d.mediaPath || null, thumbPath: d.thumbPath || null, excerpt: d.excerpt || '',
    blocks: (d.blocks || []).map((b) => ({
      side: b.side === 'right' ? 'right' : 'left', html: String(b.html || ''),
      media: b.media || null, mediaType: b.mediaType || null, mediaPath: b.mediaPath || null,
      thumb: b.thumb || null, thumbPath: b.thumbPath || null, width: b.width || 0, height: b.height || 0,
    })),
    width: d.width, height: d.height, views: d.views || 0, likes: d.likes || 0, comments: d.comments || 0,
    createdAt: ms(d.createdAt), author: await getUserById(d.uid),
  };
}

export async function listPosts({ type, uid } = {}) {
  const col = collection(db, 'connect_posts');
  // single-field queries only, so no composite indexes are needed; type filter and sort happen here
  const q = uid ? query(col, where('uid', '==', uid), limit(200)) : query(col, orderBy('createdAt', 'desc'), limit(100));
  const snap = await getDocs(q);
  let posts = await Promise.all(snap.docs.map((d) => toPost(d.id, d.data())));
  if (type) posts = posts.filter((p) => p.type === type);
  return posts.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getPost(id) {
  const snap = await getDoc(doc(db, 'connect_posts', id));
  if (!snap.exists()) return null;
  const post = await toPost(snap.id, snap.data());
  const uid = currentUid();
  const [liked, cs] = await Promise.all([
    uid ? getDoc(doc(db, 'connect_posts', id, 'likes', uid)).then((s) => s.exists()) : false,
    getDocs(query(collection(db, 'connect_posts', id, 'comments'), orderBy('createdAt'))),
  ]);
  post.liked = liked;
  const comments = await Promise.all(cs.docs.map(async (d) => ({
    id: d.id, parentId: d.data().parentId || null, body: d.data().body,
    createdAt: ms(d.data().createdAt), author: await getUserById(d.data().uid),
  })));
  return { post, comments };
}

export const addView = (id) => updateDoc(doc(db, 'connect_posts', id), { views: increment(1) });

export async function toggleLike(postId) {
  const likeRef = doc(db, 'connect_posts', postId, 'likes', currentUid());
  const postRef = doc(db, 'connect_posts', postId);
  const liked = (await getDoc(likeRef)).exists();
  const batch = writeBatch(db);
  if (liked) { batch.delete(likeRef); batch.update(postRef, { likes: increment(-1) }); }
  else { batch.set(likeRef, { createdAt: serverTimestamp() }); batch.update(postRef, { likes: increment(1) }); }
  await batch.commit();
  return { liked: !liked, likes: (await getDoc(postRef)).data().likes };
}

export async function addComment(postId, body, parent) {
  const uid = currentUid();
  const parentId = parent ? (parent.parentId ?? parent.id) : null; // replies are one level deep
  const cRef = doc(collection(db, 'connect_posts', postId, 'comments'));
  const batch = writeBatch(db);
  batch.set(cRef, { uid, parentId, body, createdAt: serverTimestamp() });
  batch.update(doc(db, 'connect_posts', postId), { comments: increment(1) });
  await batch.commit();
  return { id: cRef.id, parentId, body, createdAt: Date.now(), author: await getUserById(uid) };
}

export async function deleteComments(postId, ids) {
  const batch = writeBatch(db);
  ids.forEach((id) => batch.delete(doc(db, 'connect_posts', postId, 'comments', id)));
  batch.update(doc(db, 'connect_posts', postId), { comments: increment(-ids.length) });
  await batch.commit();
}

export async function createPost({ file, thumb, title, width, height, onProgress, signal }) {
  if (!storageEnabled) throw uploadsOff();
  const uid = currentUid();
  const id = crypto.randomUUID().replaceAll('-', '');
  const mediaPath = `connect/posts/${uid}/${id}.${EXT[file.type]}`;
  let thumbPath = null; let thumbUrl = null;
  if (thumb) {
    thumbPath = `connect/posts/${uid}/${id}-thumb.jpg`;
    await uploadBytes(ref(storage, thumbPath), thumb, { contentType: 'image/jpeg' });
    thumbUrl = await getDownloadURL(ref(storage, thumbPath));
  }
  const task = uploadBytesResumable(ref(storage, mediaPath), file, { contentType: file.type });
  signal?.addEventListener('abort', () => task.cancel());
  await new Promise((resolve, reject) => task.on('state_changed',
    (s) => onProgress?.(s.bytesTransferred / s.totalBytes), reject, resolve));
  const media = await getDownloadURL(task.snapshot.ref);
  const docRef = await addDoc(collection(db, 'connect_posts'), {
    uid, title, type: file.type.startsWith('video/') ? 'video' : 'photo',
    media, mediaPath, thumb: thumbUrl, thumbPath, width, height,
    views: 0, likes: 0, comments: 0, createdAt: serverTimestamp(),
  });
  return docRef.id;
}

/** A "Post": a title plus rows of text (rich HTML) with optional photo/video, placed left or right. */
export async function createArticle({ title, blocks, onProgress, signal }) {
  if (!storageEnabled && blocks.some((b) => b.file)) throw uploadsOff();
  const uid = currentUid();
  const id = crypto.randomUUID().replaceAll('-', '');
  const total = blocks.flatMap((b) => [b.file, b.thumb]).filter(Boolean).reduce((n, f) => n + f.size, 0) || 1;
  let done = 0;
  const uploaded = [];
  const upload = async (path, blob, contentType) => {
    const r = ref(storage, path);
    const task = uploadBytesResumable(r, blob, { contentType });
    signal?.addEventListener('abort', () => task.cancel(), { once: true });
    await new Promise((resolve, reject) => task.on('state_changed',
      (s) => onProgress?.((done + s.bytesTransferred) / total), reject, resolve));
    done += blob.size;
    uploaded.push(path);
    return getDownloadURL(r);
  };
  try {
    const out = [];
    for (const [i, b] of blocks.entries()) {
      const o = { side: b.side, html: b.html, media: null, mediaType: null, mediaPath: null, thumb: null, thumbPath: null, width: 0, height: 0 };
      if (b.file) {
        o.mediaPath = `connect/posts/${uid}/${id}-${i}.${EXT[b.file.type]}`;
        o.media = await upload(o.mediaPath, b.file, b.file.type);
        o.mediaType = b.file.type.startsWith('video/') ? 'video' : 'photo';
        o.width = b.width; o.height = b.height;
        if (b.thumb) {
          o.thumbPath = `connect/posts/${uid}/${id}-${i}-thumb.jpg`;
          o.thumb = await upload(o.thumbPath, b.thumb, 'image/jpeg');
        }
      }
      out.push(o);
    }
    const cover = out.find((o) => o.media && (o.thumb || o.mediaType === 'photo'));
    const text = out.map((o) => plainText(o.html).trim()).find(Boolean) || '';
    const docRef = await addDoc(collection(db, 'connect_posts'), {
      uid, title, type: 'post', blocks: out, excerpt: text.slice(0, 160),
      thumb: cover ? (cover.thumb || cover.media) : null, thumbPath: null,
      width: cover?.width || 1, height: cover?.height || 1,
      views: 0, likes: 0, comments: 0, createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (e) {
    await Promise.allSettled(uploaded.map((p) => deleteObject(ref(storage, p))));
    throw e;
  }
}

export async function deletePost(post) {
  // sub-collections first (the rules look at the parent post), best effort
  try {
    for (const sub of ['comments', 'likes']) {
      const docs = (await getDocs(collection(db, 'connect_posts', post.id, sub))).docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (e) { console.warn('cleanup failed', e); }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'connect_posts', post.id));
  await batch.commit();
  const paths = [post.mediaPath, post.thumbPath, ...post.blocks.flatMap((b) => [b.mediaPath, b.thumbPath])];
  await Promise.allSettled(paths.filter(Boolean).map((p) => deleteObject(ref(storage, p))));
}
