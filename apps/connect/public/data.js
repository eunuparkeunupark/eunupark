// Data layer: Firebase Auth (SSO) + Firestore. 서버 없음, Storage 없음(Blaze 요금제 없이 동작).
// Connect = 옛 Diary + 옛 Connect 통합. 데이터는 Diary 가 쓰던 diary_* 컬렉션을 그대로 이어 쓴다(기존 일기·팔로우·알림 보존).
//   diary_users/{uid}            username, name, bio, avatar, accountType(글의 기본 공개범위 anyone|members|friends|close|only), commentPolicy(allowed|friends|banned), postCount(지금 있는 글 수), lastSub 99 = 옛 글 가져오기를 끝냄, createdAt, notifSeenAt
//   diary_usernames/{username}   { uid }
//   diary_follows/{a_b}          follower(a), followee(b), createdAt
//   diary_entries/{id}           uid, type(새 글은 파일이 있으면 mixed, 글만 있으면 post. 옛 글: photo|video|music|article, 없으면 post. 화면에는 종류를 안 보여 준다),
//                                seq(몇 번째 글), date(YYYY-MM-DD), title(새 글은 빈 문자열), mood(옛 일기만 1-5, 새 글 0),
//                                thumbs[≤20], body(글, article 은 글 전체의 평문), visibility(accountType 과 같은 다섯), own(true = 이 글만 따로 정함), likes, views, comments, createdAt, w·h(첫 그림 크기)
//                                items(mixed: [{k:'p'} | {k:'v'|'a'|'f'(영상·음악·그 밖의 파일), mime, size, p0(첫 조각 번호), parts, dur, w?, h?, name?}], thumbs[i] = 그 파일의 그림(없으면 ''))
//                                caps(파일마다 캡션, items 와 같은 순서) / 옛 글만: blocks(article: [{side, html, photo(사진 번호|null)}]), media(video|music|post 의 파일 하나: {mime, size, parts, dur, name?})
//                                → 어떤 글이든 filesOf(entry) 로 같은 모양의 파일 목록을 얻는다
//     /photos/{0..19}            { data }  원본(압축) 사진
//     /media/{0..}               { data }  영상·음악·파일(base64 조각, 한 조각 ≤ 700KB 원본)
//     /likes/{uid}  /views/{uid}(작성자만 봄)  /comments/{id}(uid, parentId, body, createdAt)
//   diary_notifs/{id}            to, from, kind(like|comment|follow, 서버만: link|link_close|shared), entryId, createdAt
// 글·알림 문서 ID 는 "최신이 먼저" 정렬되게 만든다(timeId) → orderBy 없이도 최신순이라 복합 색인이 필요 없다.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithCustomToken, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where, orderBy, limit,
  writeBatch, increment, serverTimestamp, deleteField, connectFirestoreEmulator, onSnapshot, startAfter,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { localDate } from './ui.js';
import { slimThumbs } from './image.js';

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
  postCount: typeof d.postCount === 'number' ? d.postCount : null, oldDone: d.lastSub === OLD_DONE, notifSeenAt: ms(d.notifSeenAt),
  share: d.share === true, listPublic: d.listPublic === true, familyPublic: d.familyPublic === true,
  recHide: Array.isArray(d.recHide) ? d.recHide : [],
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

export const idToken = () => auth.currentUser.getIdToken();
export async function logout() {
  if (sso) { await sso.logout({ authOrigin: SSO_ORIGIN }); saveSsoProfile(null); ssoProfile = null; }
  await signOut(auth);
  userCache.clear();
}

export const refreshMe = () => getUserById(currentUid(), true);

/** 프로필 수정. 공개범위(accountType)를 바꾸면 내 글의 visibility 도 같이 바꾼다. 따로 정한 글(own)은 그대로 둔다. */
export async function updateProfile({ name, bio, avatar, accountType, commentPolicy }) {
  const uid = currentUid();
  const before = await getUserById(uid, true);
  const data = { name, bio, accountType, commentPolicy };
  if (avatar !== undefined) data.avatar = avatar;
  // 이름·사진은 모든 서비스가 같이 쓰는 EP 프로필: auth 서버가 이 문서의 name·avatar 까지 바꾼다(apps/auth/lib/profile.js)
  if (sso?.saveProfile && ssoProfile?.handle && (name !== before.name || avatar !== undefined)) {
    await sso.saveProfile({ name, ...(avatar !== undefined && { picture: avatar }) }, SSO_ORIGIN);
    delete data.name; delete data.avatar;
  }
  const userRef = doc(db, 'diary_users', uid);
  if (accountType === before.accountType) {
    const batch = writeBatch(db);
    batch.update(userRef, data);
    await batch.commit();
  } else {
    const mine = (await getDocs(query(collection(db, 'diary_entries'), where('uid', '==', uid)))).docs.filter((d) => d.data().own !== true);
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
  if (!me || me === owner) return { self: me === owner, following: false, followedBy: false, friends: me === owner, together: null };
  const [a, b, together, theirs, mine, blocks] = await Promise.all([getDoc(followRef(me, owner)), getDoc(followRef(owner, me)), togetherWith(owner).catch(() => null),
    friendLevel(owner, me), friendLevel(me, owner), myBlocks()]);
  // Friends = 예전 서로 팔로우, 또는 글 주인이 나를 친구로 넣음(규칙 diaryFriends 와 같은 조건)
  const mutual = a.exists() && b.exists();
  return { self: false, following: a.exists(), followedBy: b.exists(), friends: mutual || theirs > 0, close: theirs === 2, unsure: theirs === null, added: mine || 0, mutual, blocked: blocks.has(owner), together };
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

/** 팔로워(kind='followers') 또는 팔로잉(kind='following') 목록, 최신순 */
export async function followList(uid, kind) {
  const col = collection(db, 'diary_follows');
  const field = kind === 'followers' ? 'followee' : 'follower';
  const other = kind === 'followers' ? 'follower' : 'followee';
  const snap = await getDocs(query(col, where(field, '==', uid), limit(1000)));
  const rows = snap.docs.map((d) => ({ uid: d.data()[other], at: ms(d.data().createdAt) })).sort((a, b) => b.at - a.at);
  return Promise.all(rows.map(async (r) => ({ user: await getUserById(r.uid), at: r.at })));
}

/* ---------- entries ---------- */
const TYPES = ['post', 'photo', 'video', 'music', 'article', 'mixed'];
async function toEntry(id, d) {
  const type = TYPES.includes(d.type) ? d.type : 'post';
  return {
    id, uid: d.uid, type, seq: d.seq ?? d.day ?? 0, hasSeq: typeof d.seq === 'number', date: d.date || localDate(ms(d.createdAt)), title: d.title || '',
    mood: type === 'post' ? (d.mood || 3) : (d.mood || 0), thumbs: d.thumbs || [], body: d.body || '',
    w: d.w || 0, h: d.h || 0, blocks: Array.isArray(d.blocks) ? d.blocks : [], media: d.media || null,
    items: Array.isArray(d.items) ? d.items : [], caps: Array.isArray(d.caps) ? d.caps.map((c) => String(c || '')) : null,
    visibility: d.visibility || 'anyone', own: d.own === true, likes: d.likes || 0, views: d.views || 0, comments: d.comments || 0,
    createdAt: ms(d.createdAt), author: await getUserById(d.uid),
  };
}

const kindOf = (mime) => (/^video\/(mp4|webm|quicktime)$/.test(mime) ? 'v' : /^audio\//.test(mime) ? 'a' : 'f');
/**
 * 글 안의 파일을 종류와 상관없이 같은 모양으로: [{ k:'p'|'v'|'a'|'f', i(글 안의 자리 = 사진 번호), thumb, m }]
 * m = 받을 조각 정보(사진은 null). 옛 Photo·Video·Music·Post·Article 글도 여기서 맞춘다. 남이 쓴 문서라 모양을 믿지 않는다.
 */
export function filesOf(e) {
  if (e.type === 'mixed') {
    return e.items.map((m, i) => (m?.k === 'p' ? { k: 'p', i, thumb: e.thumbs[i] || '', m: null }
      : { k: ['v', 'a'].includes(m?.k) ? m.k : 'f', i, thumb: e.thumbs[i] || '', m: m && typeof m === 'object' ? m : {} }));
  }
  if (e.media) {
    const k = e.type === 'video' ? 'v' : e.type === 'music' ? 'a' : kindOf(e.media.mime);
    const m = { k, ...e.media, p0: 0 };
    if (k === 'v' && e.w && e.h) { m.w = e.w; m.h = e.h; }
    return [{ k, i: 0, thumb: e.thumbs[0] || '', m }];
  }
  if (e.type === 'video' || e.type === 'music') return [];
  return e.thumbs.map((thumb, i) => ({ k: 'p', i, thumb, m: null }));
}

/** 보이는 날짜를 따로 정한 글이면 진짜 올린 때(ms), 아니면 0. 옛 서비스에서 가져온 글은 createdAt 이 가져온 때라 뺀다(문서 id 앞자리가 처음 쓴 때) */
export function originalAt(e) {
  if (e.date === localDate(e.createdAt) || e.id.startsWith('cn_')) return 0;
  const made = 1e13 - Number(e.id.slice(0, 13));
  return e.createdAt - made > 2 * 86400e3 ? 0 : e.createdAt;
}

const byNewest = (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1);

/** 모두의 글에서 공개범위 하나. 모두 공개가 아닌 단계는 못 읽어도(규칙 게시 전) 나머지는 보이게 빈 목록으로 */
const listLevel = (v, ...cs) => {
  const p = getDocs(query(collection(db, 'diary_entries'), ...cs));
  return v === 'anyone' ? p : p.catch((e) => { console.warn('posts', v, e); return { docs: [] }; });
};
// 바로 읽기를 거절당하면 서버(/api/see)에 물어본다: 서버도 같은 조건(친구·친한 친구·차단)으로 다시 본다. 게시된 규칙이 옛 것이어도 볼 수 있는 글은 보인다.
const see = (body) => api('/api/see', body);
const refused = (e) => e?.code === 'permission-denied' && !!currentUid();
/** owner 의 글 가운데 공개범위 levels 의 것을 단계마다 n 개까지. 거절된 단계가 있거나 unsure 면 서버에 번호를 물어 빠진 글을 채운다. 그래도 못 받으면 결과에 failed 를 단다 */
async function listLevels(owner, levels, n, unsure = false) {
  let ask = unsure && !!currentUid();
  const got = await Promise.all(levels.map((v) => getDocs(query(collection(db, 'diary_entries'), where('uid', '==', owner), where('visibility', '==', v), limit(n)))
    .catch((e) => { if (v === 'anyone' || !refused(e)) throw e; ask = true; return { docs: [] }; })));
  const out = await Promise.all(got.flatMap((s) => s.docs).map((d) => toEntry(d.id, d.data())));
  if (!ask) return out;
  const have = new Set(out.map((e) => e.id));
  try {
    const rest = (await see({ owner })).ids.filter((id) => !have.has(id)).slice(0, n);
    out.push(...(await Promise.all(rest.map((id) => getEntry(id)))).filter(Boolean));
  } catch (e) { console.warn('posts', e); out.failed = true; }
  return out;
}

const MINE = 1000; // 내 글은 한꺼번에 이만큼. 다 못 받았으면 번호를 건드리지 않는다
/** 한 사람의 일기 중 지금 사용자가 볼 수 있는 것만(규칙과 똑같은 조건으로 쿼리해야 한다). */
export async function listUserEntries(owner, rel) {
  rel = rel || await relation(owner);
  const levels = ['anyone', currentUid() && 'members', rel.friends && 'friends', rel.close && 'close'].filter(Boolean);
  const entries = rel.self ? await Promise.all((await getDocs(query(collection(db, 'diary_entries'), where('uid', '==', owner), limit(MINE)))).docs.map((d) => toEntry(d.id, d.data())))
    : await listLevels(owner, levels, 300, rel.unsure);
  entries.sort(byNewest);
  if (rel.self && owner === currentUid() && entries.length < MINE) {
    const me = await getUserById(owner);
    if (me.postCount !== entries.length || entries.some((e, i) => !e.hasSeq || e.seq !== entries.length - i)) {
      try { await renumber(owner, entries); } catch (e) { console.warn('renumber failed', e); }
    }
  }
  return entries;
}

/** 번호(seq)는 지금 있는 글만 올린 순서대로 1, 2, 3…(사용자가 정함: 지운 글은 세지 않는다). 어긋나 있으면 다시 매기고 프로필 postCount 를 맞춘다(본인만). */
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
 * 임시: 옛 글 가져오기는 한 사람에게 딱 한 번. 끝나면 프로필에 표시하고 다시 하지 않는다(지운 글이 되살아나지 않게).
 * 이미 새 Connect 에 글을 올렸거나 가져온 적이 있으면(postCount > 0) 번호만 바로잡고 표시한다. { n 가져온 개수, moved 번호가 바뀜 } 또는 null.
 */
const OLD_DONE = 99; // diary_users.lastSub: 예전 Day 번호용이라 지금은 안 쓰는 칸
export async function importOld() {
  const uid = currentUid();
  if (!uid) return null;
  const me = await getUserById(uid, true);
  if (me.oldDone) return null;
  const n = me.postCount ? 0 : await importFromDaily() + await importFromConnect();
  const moved = (await listUserEntries(uid, { self: true })).length !== (me.postCount || 0);
  const batch = writeBatch(db);
  batch.update(doc(db, 'diary_users', uid), { lastSub: OLD_DONE });
  await batch.commit();
  userCache.delete(uid);
  return { n, moved };
}

/**
 * 임시: Daily(옛 이름) 시절 내 일기(daily_entries)를 Diary 로 가져온다. 같은 문서 ID 로 복사해서 두 번 들어오지 않는다.
 * 옛 글은 규칙상 본인만 읽을 수 있다. 가져온 개수를 돌려준다. (모두 옮기고 daily_* 를 지우면 이 함수와 규칙을 뺀다)
 */
async function importFromDaily() {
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

/**
 * 임시: 통합 전 Connect(connect_posts) 에 쓴 내 글(Post = 지금의 Article)을 가져온다. 문서 ID 'cn_<옛 ID>' 로 두 번 들어오지 않는다.
 * 옛 Connect 는 Storage 가 꺼져 있어 글만 있었다(사진·영상 주소는 가져오지 않는다). 가져온 개수를 돌려준다.
 */
async function importFromConnect() {
  const uid = currentUid();
  if (!uid) return 0;
  const old = (await getDocs(query(collection(db, 'connect_posts'), where('uid', '==', uid), limit(300)))).docs
    .filter((d) => d.data().type === 'post' && Array.isArray(d.data().blocks));
  if (!old.length) return 0;
  const have = new Set((await getDocs(query(collection(db, 'diary_entries'), where('uid', '==', uid), limit(500)))).docs.map((d) => d.id));
  const todo = old.filter((d) => !have.has(`cn_${d.id}`)).sort((a, b) => ms(a.data().createdAt) - ms(b.data().createdAt));
  let n = 0;
  for (const d of todo) {
    const o = d.data();
    const me = await getUserById(uid, true);
    const seq = (me.postCount ?? 0) + 1;
    const blocks = o.blocks.slice(0, 20).map((b) => ({ side: b.side === 'right' ? 'right' : 'left', html: String(b.html || '').slice(0, 20000), photo: null }));
    const text = String(o.excerpt || '').slice(0, 5000);
    const batch = writeBatch(db);
    batch.set(doc(db, 'diary_entries', `cn_${d.id}`), {
      uid, type: 'article', seq, date: localDate(ms(o.createdAt)), title: String(o.title || 'Untitled').slice(0, 100), mood: 0,
      body: text, thumbs: [], blocks, visibility: me.accountType || 'anyone', likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'diary_users', uid), { postCount: seq });
    await batch.commit();
    userCache.delete(uid);
    n += 1;
  }
  return n;
}

/** 모두·회원 공개 말고 내가 볼 수 있는 글: 나를 친구로 넣은 사람(또는 옛 맞팔)의 친구공개 글(친한 친구면 그 글도) + 내 글 */
async function privateEntries() {
  const me = currentUid();
  const [follows, list, shared] = await Promise.all([
    getDocs(query(collection(db, 'diary_follows'), where('follower', '==', me), limit(200))),
    getDoc(doc(db, 'connect_lists', me)),
    getDocs(query(collection(db, 'diary_notifs'), where('to', '==', me), where('kind', '==', 'shared'), limit(100))), // 공유 링크로 나를 친구로 넣은 사람
  ]);
  const known = Object.entries(list.exists() ? list.data().people || {} : {}).filter(([, v]) => (v.secs || 0) >= KNOWN)
    .sort((x, y) => y[1].secs - x[1].secs).slice(0, 100).map(([id]) => id);
  const followed = new Set(follows.docs.map((d) => d.data().followee));
  const groups = [listLevels(me, ['friends', 'close', 'only'], 60)];
  await Promise.all([...new Set([...known, ...followed, ...shared.docs.map((d) => d.data().from)])].map(async (id) => {
    const lv = await friendLevel(id, me);
    const friend = lv || (followed.has(id) && (await getDoc(followRef(id, me))).exists());
    if (friend || lv === null) groups.push(listLevels(id, [friend && 'friends', lv === 2 && 'close'].filter(Boolean), 60, lv === null));
  }));
  // 한 사람 것을 못 받아도 나머지는 보인다
  return (await Promise.all(groups.map((g) => g.catch((e) => { console.warn('feed', e); return []; })))).flat().sort(byNewest);
}

/**
 * 홈 피드: 모두의 공개 글(anyone·members 두 줄기) + privateEntries(), 최신순. next(n) 을 부를 때마다 다음 n 개, 끝이면 빈 배열.
 * 글 ID 가 최신이 앞에 오게 만들어져 있어(timeId) 공개 글은 정렬 없이 차례로 받아도 최신순이다.
 */
export function feedPager() {
  const seen = new Set();
  const streams = ['anyone', 'members'].map((v) => ({ v, last: null, more: true }));
  let queue = []; let first = true;
  let blocks = new Set();
  const add = (list) => { list.forEach((e) => { if (!seen.has(e.id) && !blocks.has(e.uid)) { seen.add(e.id); queue.push(e); } }); };
  return async function next(n = 10) {
    if (first) blocks = await myBlocks();
    if (first) { first = false; add(await privateEntries().catch((e) => { console.warn('feed', e); return []; })); }
    // 줄기마다 n 개씩은 있어야 합쳐서 고른 n 개가 정말 최신순이다
    await Promise.all(streams.map(async (s) => {
      while (s.more && queue.filter((e) => e.visibility === s.v).length < n) {
        const size = n * 2;
        const snap = await listLevel(s.v, where('visibility', '==', s.v), ...(s.last ? [startAfter(s.last)] : []), limit(size));
        s.last = snap.docs[snap.docs.length - 1] || s.last;
        s.more = snap.docs.length === size;
        add(await Promise.all(snap.docs.map((d) => toEntry(d.id, d.data()))));
      }
    }));
    queue.sort(byNewest);
    return queue.splice(0, n);
  };
}

export async function getEntry(id) {
  let d;
  try { const snap = await getDoc(doc(db, 'diary_entries', id)); d = snap.exists() ? snap.data() : null; }
  catch (e) { if (!refused(e)) throw e; d = (await see({ entry: id })).entry; }
  return d ? toEntry(id, d) : null;
}

export async function isLiked(id) {
  const uid = currentUid();
  return uid ? (await getDoc(doc(db, 'diary_entries', id, 'likes', uid))).exists() : false;
}

/** 글에 딸린 조각 하나의 data(없으면 null). sub 'photos' | 'media' */
const partOf = (id, sub, n) => getDoc(doc(db, 'diary_entries', id, sub, String(n))).then((s) => (s.exists() ? s.data().data : null), async (e) => {
  if (!refused(e)) throw e;
  return (await see({ entry: id, sub, n })).data;
});

/** 원본 사진 하나(없으면 썸네일). i = filesOf 의 자리 */
export async function getPhoto(entry, i) {
  if (entry.base) { // 채팅 사진: 원본도 조각 하나
    const p = await getDoc(doc(db, entry.base, 'media', '0'));
    return p.exists() ? `data:image/jpeg;base64,${p.data().data}` : entry.thumbs[i];
  }
  return await partOf(entry.id, 'photos', i) || entry.thumbs[i];
}
/** 고치기용: 자리마다 원본 사진(사진이 아닌 자리는 썸네일) */
export async function getPhotos(entry) {
  const out = entry.thumbs.slice();
  await Promise.all(filesOf(entry).filter((f) => f.k === 'p').map(async (f) => { out[f.i] = await getPhoto(entry, f.i); }));
  return out;
}

export async function getComments(id) {
  const [cs, blocks] = await Promise.all([getDocs(query(collection(db, 'diary_entries', id, 'comments'), orderBy('createdAt'))), myBlocks()]);
  return Promise.all(cs.docs.filter((d) => !blocks.has(d.data().uid)).map(async (d) => ({
    id: d.id, uid: d.data().uid, parentId: d.data().parentId || null, body: d.data().body,
    createdAt: ms(d.data().createdAt), author: await getUserById(d.data().uid),
  })));
}

/** 지금 쓰면 붙을 번호(#N). check 면 지운 글 때문에 어긋난 번호부터 바로잡는다. */
export async function nextSeq(me, check = true) {
  let user = await getUserById(me.id, true);
  if (check || user.postCount === null) {
    await listUserEntries(me.id, { self: true });
    user = await getUserById(me.id, true);
  }
  return { seq: (user.postCount || 0) + 1, date: localDate() };
}

/* ---------- 영상·음악·파일: Storage 없이 Firestore 문서 여러 개에 base64 조각으로 ---------- */
export const PART = 700_000;                 // 조각 하나의 원본 바이트(base64 로 약 934KB, 문서 한도 1MiB 안)
export const MAX_ITEMS = 20;                  // 글 하나의 사진·파일 수(규칙 diaryValidEntry 와 같게)
export const MAX_FILE = 30 * 1024 * 1024;     // 글 하나의 파일 합계(사진은 따로 압축해서 안 셈)

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(r.error || new Error('Could not read the file'));
  r.readAsDataURL(blob);
});

const partsOf = (file) => Math.max(1, Math.ceil(file.size / PART));
const mimeOf = (file) => (/^[a-z]+\/[a-z0-9.+-]+$/.test((file.type || '').toLowerCase()) ? file.type.toLowerCase() : 'application/octet-stream');
/** extra: 조각마다 같이 적을 칸(채팅은 보낸 사람 from) */
async function writeMedia(entryRef, file, p0, onProgress, extra = {}) {
  const parts = partsOf(file);
  for (let i = 0; i < parts; i += 6) { // 한 번에 최대 6조각(요청 하나 10MiB 한도 안)
    const batch = writeBatch(db);
    for (let k = i; k < Math.min(parts, i + 6); k++) {
      batch.set(doc(entryRef, 'media', String(p0 + k)), { ...extra, data: await toBase64(file.slice(k * PART, (k + 1) * PART)) });
    }
    await batch.commit();
    onProgress(Math.min(parts, i + 6) / parts);
  }
}

const mediaUrls = new Map();
// 받은 파일을 그 형식 그대로 여는 것은 영상·음악뿐. 나머지(HTML·SVG 등)는 이 사이트의 스크립트로 열리지 않게 이름 없는 형식으로 준다.
const blobType = (mime) => (/^(video|audio)\/[a-z0-9.+-]+$/.test(mime) ? mime : 'application/octet-stream');
/** 영상·음악·파일을 받아 blob: 주소로. 같은 파일은 한 번만 받는다. m = filesOf 의 m(p0 부터 parts 개). onProgress(0..1). entry.base 가 있으면 글이 아니라 그 문서(채팅 메시지) 밑의 조각 */
export async function loadMedia(entry, m, onProgress) {
  if (!m?.parts) throw new Error('No media');
  const p0 = m.p0 || 0;
  const key = `${entry.id}:${p0}:${m.parts}:${m.size}`;
  if (mediaUrls.has(key)) return mediaUrls.get(key);
  const bufs = [];
  for (let i = 0; i < m.parts; i++) {
    const part = entry.base ? (await getDoc(doc(db, entry.base, 'media', String(p0 + i)))).data()?.data : await partOf(entry.id, 'media', p0 + i);
    if (!part) throw new Error('This file is still uploading or incomplete.');
    const bin = atob(part);
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    bufs.push(bytes);
    onProgress?.((i + 1) / m.parts);
  }
  const url = URL.createObjectURL(new Blob(bufs, { type: blobType(m.mime) }));
  mediaUrls.set(key, url);
  return url;
}

/**
 * 작성기의 파일 목록 → 저장할 모양. items: [{k:'p', photo, thumb} | {k:'v'|'a'|'f', file, dur, thumb, w, h} | 저장된 파일 {k, meta, thumb}], old = 지금 저장된 filesOf(entry).
 * 새 파일은 저장된 조각들 뒤에 이어 붙인다(고칠 때 남긴 파일의 조각은 그대로). 빠진 파일의 조각 번호는 drop 으로.
 */
async function layoutFiles(items, old = []) {
  const saved = old.map((f) => f.m).filter(Boolean);
  let next = saved.reduce((n, m) => Math.max(n, (m.p0 || 0) + (m.parts || 0)), 0);
  const uploads = []; const photos = [];
  const meta = items.map((it, i) => {
    if (it.k === 'p') { photos.push([i, it.photo]); return { k: 'p' }; }
    if (it.meta) return it.meta;
    const m = { k: it.k, mime: mimeOf(it.file), size: it.file.size, p0: next, parts: partsOf(it.file), dur: Math.round(it.dur || 0) };
    if (it.w && it.h) { m.w = Math.round(it.w); m.h = Math.round(it.h); }
    if (it.file.name) m.name = String(it.file.name).slice(0, 200);
    uploads.push({ file: it.file, p0: next });
    next += m.parts;
    return m;
  });
  if (next > 100) throw new Error('Too many files in one post. Remove some or make a new post.');
  const kept = new Set(meta.filter((m) => m.k !== 'p').map((m) => m.p0));
  const drop = saved.filter((m) => !kept.has(m.p0)).flatMap((m) => Array.from({ length: m.parts || 0 }, (_, k) => (m.p0 || 0) + k));
  return { meta, thumbs: await slimThumbs(items.map((it) => it.thumb || '')), uploads, photos, drop };
}

/** 원본 사진은 한 번에 10장까지(요청 하나 10MiB 한도). */
const PHOTO_BATCH = 10;
const putPhotos = (batch, entryRef, list) => list.forEach(([i, ph]) => batch.set(doc(entryRef, 'photos', String(i)), { data: ph }));
async function writePhotos(entryRef, list) {
  for (let i = 0; i < list.length; i += PHOTO_BATCH) {
    const batch = writeBatch(db);
    putPhotos(batch, entryRef, list.slice(i, i + PHOTO_BATCH));
    await batch.commit();
  }
}

async function uploadAll(entryRef, uploads, onProgress) {
  const total = uploads.reduce((n, u) => n + u.file.size, 0) || 1;
  let done = 0;
  for (const u of uploads) {
    await writeMedia(entryRef, u.file, u.p0, (f) => onProgress?.((done + f * u.file.size) / total));
    done += u.file.size;
  }
}

/** 이 글의 공개범위: own 이 null 이면 프로필 설정을 따라가고, 값이 있으면 이 글만 따로. create 면 빈 칸을 지우는 표시를 넣지 않는다 */
const levelFields = (me, own, create) => (own ? { visibility: own, own: true } : { visibility: me.accountType, ...(!create && { own: deleteField() }) });
const WIDE = ['anyone', 'members', 'friends', 'close', 'only']; // 넓은 것부터
export async function setVisibility(entry, own) {
  const f = levelFields(await getUserById(currentUid(), true), own);
  const batch = writeBatch(db);
  batch.update(doc(db, 'diary_entries', entry.id), f);
  await batch.commit();
  return { visibility: f.visibility, own: !!own };
}

/** 새 글. 파일(items, layoutFiles)이 있으면 mixed, 글만 있으면 post 로 저장한다. own = 이 글만의 공개범위(없으면 프로필대로) */
export async function createEntry({ title = '', date: picked, body, caps, items = [], w, h, own = null, onProgress }) {
  const uid = currentUid();
  const me = await getUserById(uid, true);
  const { seq, date: today } = await nextSeq(me, false);
  const date = picked || today; // 글에 보일 날짜. 진짜 올린 때는 createdAt
  const id = timeId();
  const entryRef = doc(db, 'diary_entries', id);
  const files = await layoutFiles(items);
  const data = {
    uid, type: items.length ? 'mixed' : 'post', seq, date, title, mood: 0, body, thumbs: files.thumbs, ...levelFields(me, own, true),
    likes: 0, views: 0, comments: 0, createdAt: serverTimestamp(),
  };
  if (items.length) { data.items = files.meta; if (caps) data.caps = caps; }
  if (w && h) { data.w = Math.round(w); data.h = Math.round(h); }
  const batch = writeBatch(db);
  batch.set(entryRef, data);
  batch.update(doc(db, 'diary_users', uid), { postCount: increment(1) });
  putPhotos(batch, entryRef, files.photos.slice(0, PHOTO_BATCH));
  await batch.commit();
  userCache.delete(uid);
  try {
    await writePhotos(entryRef, files.photos.slice(PHOTO_BATCH));
    await uploadAll(entryRef, files.uploads, onProgress);
  } catch (e) {
    await deleteEntry({ id }).catch(() => {});
    throw e;
  }
  return { id, seq };
}

/** 본문. 캡션만 있던 옛 글은 본문에도 캡션을 이어 붙여 두었으므로 그때는 없는 것으로 본다 */
export const bodyOf = (e) => (e.caps?.some(Boolean) && e.body === e.caps.filter(Boolean).join('\n').slice(0, 5000) ? '' : e.body || '');

/** 고친 뒤에도 지금 종류로 저장할 수 있으면 그대로, 아니면 mixed(파일 있음)·post(글만). 옛 종류는 규칙이 받는 모양이 좁다. */
function typeAfter(entry, title, items, caps) {
  const photosOnly = items.every((it) => it.k === 'p');
  if (entry.type === 'photo' && title && items.length && photosOnly) return 'photo';
  if (entry.type === 'post' && photosOnly && items.length <= 3 && !caps) return 'post';
  return items.length ? 'mixed' : 'post';
}

/**
 * 수정. items 는 지금 파일 전부(changed 가 아니면 글만 고친다). caps 가 null 이면 파일마다 캡션을 지움(undefined 면 그대로).
 * 옛 Article 은 blocks·photos 를 넘긴다(사진 전부 교체).
 */
export async function updateEntry(entry, { title, date, body, caps, items, changed, blocks, photos, w, h, own, onProgress }) {
  const entryRef = doc(db, 'diary_entries', entry.id);
  const data = { title, body, ...(date && { date }) };
  if (own !== undefined) { // 좁히는 것이면 먼저, 넓히는 것이면 고친 내용과 함께(고치기 전 내용이 새 사람에게 보이지 않게)
    const f = levelFields(await getUserById(currentUid(), true), own);
    if (WIDE.indexOf(f.visibility) > WIDE.indexOf(entry.visibility)) await setVisibility(entry, own); else Object.assign(data, f);
  }
  if (entry.type === 'post' && entry.mood) data.mood = 0;
  if (w && h) { data.w = Math.round(w); data.h = Math.round(h); }
  if (caps !== undefined) data.caps = caps || deleteField();
  let shots = null; let drop = []; // shots: [자리, 원본 사진] 전부
  if (blocks) {
    data.blocks = blocks; data.thumbs = photos.map((p) => p.thumb);
    shots = photos.map((p, i) => [i, p.photo]);
  } else if (changed || (caps && !['photo', 'mixed'].includes(entry.type))) { // 캡션은 photo·mixed 에만 넣을 수 있다
    const files = await layoutFiles(items, filesOf(entry));
    await uploadAll(entryRef, files.uploads, onProgress);
    const type = typeAfter(entry, title, items, caps);
    if (type !== entry.type) data.type = type;
    data.thumbs = files.thumbs;
    if (type === 'mixed') data.items = files.meta; else if (entry.items.length) data.items = deleteField();
    if (entry.media) data.media = deleteField();
    if (type === 'post' && entry.caps) data.caps = deleteField(); // 파일이 없어졌다
    shots = files.photos; drop = files.drop;
  }
  // 바뀐 사진만 쓴다. 한 번에 다 못 보내면 뒤 자리(새로 늘어난 자리)부터 먼저 올리고, 앞 10장은 글과 함께
  const fresh = (shots || []).filter(([i, ph]) => entry.photos?.[i] !== ph);
  await writePhotos(entryRef, fresh.slice(PHOTO_BATCH).reverse());
  const batch = writeBatch(db);
  if (shots) {
    const have = new Set(shots.map(([i]) => i));
    putPhotos(batch, entryRef, fresh.slice(0, PHOTO_BATCH));
    for (let i = 0; i < MAX_ITEMS; i++) if (!have.has(i)) batch.delete(doc(entryRef, 'photos', String(i)));
  }
  drop.forEach((k) => batch.delete(doc(entryRef, 'media', String(k))));
  batch.update(entryRef, data);
  await batch.commit();
}

export async function deleteEntry(entry) {
  const entryRef = doc(db, 'diary_entries', entry.id);
  try {
    for (const sub of ['comments', 'likes', 'views', 'media']) {
      const docs = (await getDocs(collection(entryRef, sub))).docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (e) { console.warn('cleanup failed', e); }
  const batch = writeBatch(db);
  for (let i = 0; i < MAX_ITEMS; i++) batch.delete(doc(entryRef, 'photos', String(i)));
  batch.delete(entryRef);
  await batch.commit();
  await listUserEntries(currentUid(), { self: true }).catch((e) => console.warn('renumber', e)); // 뒤의 글 번호를 당긴다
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

/* ---------- 검색: 사용자(이름·아이디) / 제목 / 내용. 서버 검색이 없어 볼 수 있는 글을 받아 브라우저에서 거른다 ---------- */
export async function search(q) {
  const k = String(q || '').trim().toLowerCase();
  if (!k) return { users: [], titles: [], contents: [] };
  const [userSnap, mine, pub, mem, blocks] = await Promise.all([
    getDocs(query(collection(db, 'diary_users'), limit(1000))),
    currentUid() ? privateEntries().catch(() => []) : [],
    getDocs(query(collection(db, 'diary_entries'), where('visibility', '==', 'anyone'), limit(400))),
    currentUid() ? listLevel('members', where('visibility', '==', 'members'), limit(400)) : { docs: [] },
    myBlocks(),
  ]);
  const users = userSnap.docs.filter((d) => !blocks.has(d.id)).map((d) => toUser(d.id, d.data()))
    .filter((u) => (u.name || '').toLowerCase().includes(k) || (u.username || '').toLowerCase().includes(k));
  const seen = new Map();
  mine.forEach((e) => seen.set(e.id, e));
  const rest = [...pub.docs, ...mem.docs].filter((d) => !seen.has(d.id) && `${d.data().title || ''}\n${d.data().body || ''}\n${(d.data().caps || []).join('\n')}`.toLowerCase().includes(k));
  (await Promise.all(rest.map((d) => toEntry(d.id, d.data())))).forEach((e) => seen.set(e.id, e));
  const all = [...seen.values()].filter((e) => !blocks.has(e.uid)).sort(byNewest);
  const text = (e) => `${e.body}\n${(e.caps || []).join('\n')}`.toLowerCase();
  return {
    users,
    titles: all.filter((e) => e.title.toLowerCase().includes(k)),
    contents: all.filter((e) => text(e).includes(k)),
  };
}

/* ---------- notifications ---------- */
export async function listNotifs() {
  const snap = await getDocs(query(collection(db, 'diary_notifs'), where('to', '==', currentUid()), limit(40)));
  const blocks = await myBlocks();
  return Promise.all(snap.docs.filter((d) => !blocks.has(d.data().from)).map(async (d) => ({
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

/* ---------- 새 Connect: 함께 있었던 시간 · 가족 ---------- */
// 위치는 서버(/api/*)만 다룬다. 클라이언트는 자기 하루 기록(connect_days)·Lists(connect_lists)만 읽는다.
export const KNOWN = 600; // 이만큼(초) 함께 있었으면 아는 사람

export class ApiError extends Error {
  constructor(status, body) { super(body?.error || `HTTP ${status}`); this.status = status; this.code = body?.code || body?.error || ''; this.data = body; }
}
async function api(path, body) {
  const u = auth.currentUser;
  if (!u) throw new ApiError(401, { error: 'unauthorized' });
  const token = await u.getIdToken();
  const r = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let j = null;
  try { j = await r.json(); } catch { /* not json */ }
  if (!r.ok) throw new ApiError(r.status, j);
  return j;
}

export const sendPing = (p) => api('/api/here', p);
export async function setShare(on, agree) {
  await api('/api/share', { on, agree });
  return getUserById(currentUid(), true);
}
export async function forgetLocation() {
  await api('/api/forget', {});
  return getUserById(currentUid(), true);
}
/** 내 프로필 공유 링크의 열쇠. level 'friends' | 'close', reset = 새로 만들어 옛 링크를 끊는다 */
export const linkKey = (level, reset = false) => api('/api/link', { level, reset }).then((r) => r.k);
/** 남의 공유 링크를 열었다 → { level } 만큼 그 사람의 친구가 된다 */
export const openLink = (owner, k) => api('/api/link', { owner, k });
export const getRecs = () => api('/api/recs').then((r) => r.recs || []);

/** 내 하루 기록: {pts:[[t,lat,lng]], people:[{user, secs, segs:[{s,e,lat,lng,d}]}]} */
export async function getDay(day) {
  const s = await getDoc(doc(db, 'connect_days', currentUid(), 'd', day));
  const d = s.exists() ? s.data() : {};
  const flat = Array.isArray(d.pts) ? d.pts : [];
  const pts = [];
  for (let i = 0; i + 2 < flat.length; i += 3) pts.push([flat[i], flat[i + 1], flat[i + 2]]);
  const people = await Promise.all(Object.entries(d.people || {}).map(async ([uid, v]) => ({
    user: await getUserById(uid), secs: v.secs || 0, segs: Array.isArray(v.segs) ? v.segs : [],
  })));
  return { pts, people: people.filter((p) => p.user.username !== 'deleted') };
}

/** Lists: 함께 보낸 시간순. minSecs 이상만. 공개하지 않은 남의 목록은 permission-denied. */
export async function getList(uid, minSecs = KNOWN) {
  const s = await getDoc(doc(db, 'connect_lists', uid));
  const people = s.exists() ? s.data().people || {} : {};
  const rows = Object.entries(people).filter(([, v]) => (v.secs || 0) >= minSecs)
    .sort((a, b) => b[1].secs - a[1].secs).slice(0, 300);
  const mine = uid === currentUid();
  // 내 목록이면 그 사람을 친구로 넣었는지도(친구만 친구공개 글을 본다)
  const [blocks, added] = await Promise.all([myBlocks(), mine
    ? getDocs(collection(db, 'connect_friends', uid, 'u')).then((x) => new Map(x.docs.map((d) => [d.id, levelIn(d.data())])), () => new Map()) : new Map()]);
  const out = await Promise.all(rows.filter(([id]) => !blocks.has(id)).map(async ([id, v]) => ({ user: await getUserById(id), secs: v.secs || 0, days: v.days || 0, last: v.last || 0, friend: added.get(id) || 0 })));
  return out.filter((r) => r.user.username !== 'deleted');
}
let myListCache = null;
/** 나와 그 사람이 함께한 시간(내 목록 기준). */
export async function togetherWith(uid) {
  const me = currentUid();
  if (!me) return null;
  if (!myListCache || myListCache.uid !== me || Date.now() - myListCache.at > 60_000) {
    const s = await getDoc(doc(db, 'connect_lists', me));
    myListCache = { uid: me, at: Date.now(), people: s.exists() ? s.data().people || {} : {} };
  }
  const v = myListCache.people[uid];
  return v ? { secs: v.secs || 0, days: v.days || 0, last: v.last || 0 } : null;
}

/* ---------- 채팅(1대1) connect_chats/{a_b}, 차단 connect_blocks/{uid}/u/{other} ---------- */
export const MSG_MAX = 1000;
const chatRef = (other) => doc(db, 'connect_chats', [currentUid(), other].sort().join('_'));
const est = { serverTimestamps: 'estimate' }; // 방금 쓴 것은 서버 시각이 오기 전까지 내 시계로

/** 내 채팅 목록을 실시간으로(최근 순). 끊는 함수를 돌려준다. */
export function watchChats(cb, onError) {
  const me = currentUid();
  return onSnapshot(query(collection(db, 'connect_chats'), where('uids', 'array-contains', me), limit(300)), (snap) => {
    cb(snap.docs.map((d) => {
      const c = d.data(est);
      const at = ms(c.at); const read = c.reads?.[me] ? ms(c.reads[me]) : 0;
      return { id: d.id, other: c.uids.find((u) => u !== me), text: c.last?.text || '', mine: c.last?.from === me, at, unread: c.last?.from !== me && at > read };
    }).sort((a, b) => b.at - a.at));
  }, onError);
}
const LABEL = { p: 'Photo', v: 'Video', a: 'Music', f: 'File' };
const int = (v, max) => (Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : 0);
/** 상대가 보낸 첨부 정보는 믿지 않는다: 아는 칸만, 그림은 우리가 만든 JPEG data URL 만 */
function cleanFile(f) {
  if (!f || typeof f !== 'object' || !Object.hasOwn(LABEL, f.k)) return null;
  const parts = int(f.parts, 45);
  if (!parts) return null;
  return {
    k: f.k, i: 0, thumb: typeof f.thumb === 'string' && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(f.thumb) ? f.thumb : '',
    m: { mime: String(f.mime || ''), size: int(f.size, MAX_FILE), parts, p0: 0, dur: int(f.dur, 1e6), w: int(f.w, 20000), h: int(f.h, 20000), name: String(f.name || '').slice(0, 200) },
  };
}
export const callLabel = (c) => (c.s ? (c.k === 'v' ? 'Video call' : 'Voice call') : (c.k === 'v' ? 'Missed video call' : 'Missed call'));
const cleanCall = (c) => (c && typeof c === 'object' ? { k: c.k === 'v' ? 'v' : 'a', s: int(c.s, 864000) } : null);
/** 한 사람과의 마지막 n 마디를 실시간으로(오래된 것부터). file = 첨부(filesOf 의 항목과 같은 모양), base = 그 조각이 있는 문서 */
export function watchMessages(other, n, cb, onError) {
  const me = currentUid();
  return onSnapshot(query(collection(db, chatRef(other).path, 'messages'), orderBy('at', 'desc'), limit(n)), (snap) => {
    cb(snap.docs.map((d) => { const m = d.data(est); return { id: d.id, base: d.ref.path, mine: m.from === me, text: String(m.text || ''), file: cleanFile(m.file), call: cleanCall(m.call), at: ms(m.at) }; }).reverse());
  }, onError);
}
/** 말 하나, 또는 첨부 하나(item = attach.js 의 readItem). 첨부는 조각을 먼저 다 올린 뒤 메시지를 쓴다(받는 쪽이 덜 온 파일을 보지 않게). */
export async function sendMessage(other, text, item, onProgress) {
  const me = currentUid(); const ref = chatRef(other); const id = timeId();
  const msgRef = doc(db, ref.path, 'messages', id);
  if (!item) return writeMessage(ref, msgRef, me, other, text);
  const blob = item.k === 'p' ? await (await fetch(item.photo)).blob() : item.file;
  const file = { k: item.k, mime: mimeOf(blob), size: blob.size, parts: partsOf(blob) };
  if (item.dur) file.dur = Math.round(item.dur);
  if (item.w && item.h) { file.w = Math.round(item.w); file.h = Math.round(item.h); }
  if (item.file?.name) file.name = String(item.file.name).slice(0, 200);
  if (item.thumb) file.thumb = item.thumb;
  try {
    await writeMedia(msgRef, blob, 0, (f) => onProgress?.(f), { from: me });
    await writeMessage(ref, msgRef, me, other, '', file);
  } catch (e) {
    await dropParts(msgRef, file.parts).catch(() => {});
    throw e;
  }
}
async function dropParts(msgRef, parts) {
  const batch = writeBatch(db);
  for (let i = 0; i < parts; i++) batch.delete(doc(msgRef, 'media', String(i)));
  await batch.commit();
}
async function writeMessage(ref, msgRef, me, other, text, file, call) {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  const label = call ? callLabel(call) : file ? LABEL[file.k] : text;
  batch.set(ref, { uids: [me, other].sort(), last: { text: label.slice(0, 100), from: me }, at: now, reads: { [me]: now } }, { merge: true });
  batch.set(msgRef, { from: me, text, at: now, ...(file && { file }), ...(call && { call }) });
  await batch.commit();
}
/** 내 말 지우기. 마지막 말이면 목록에 남은 글자도 지운다. */
export async function deleteMessage(other, id, isLast, parts = 0) {
  const batch = writeBatch(db);
  const msgRef = doc(db, chatRef(other).path, 'messages', id);
  batch.delete(msgRef);
  for (let i = 0; i < parts; i++) batch.delete(doc(msgRef, 'media', String(i)));
  if (isLast) batch.update(chatRef(other), { last: { text: '', from: currentUid() } });
  await batch.commit();
}
export async function markChatRead(other) {
  const batch = writeBatch(db);
  batch.update(chatRef(other), { [`reads.${currentUid()}`]: serverTimestamp() });
  await batch.commit();
}

/* ---------- 채팅 통화 connect_calls/{a_b} (화면은 call.js, WebRTC 는 call/engine.js = EP Chill 과 같은 엔진) ---------- */
const callRef = (id, ...p) => doc(db, 'connect_calls', id, ...p);
export const callId = (other) => [currentUid(), other].sort().join('_');
const one = async (op, ref, v) => { const b = writeBatch(db); if (op === 'set') b.set(ref, v); else if (op === 'update') b.update(ref, v); else b.delete(ref); await b.commit(); };
/** 나와 이어진 통화 문서들을 실시간으로 */
export function watchCalls(cb, onError) {
  const me = currentUid();
  return onSnapshot(query(collection(db, 'connect_calls'), where('uids', 'array-contains', me), limit(20)), (snap) => {
    cb(snap.docs.map((d) => {
      const c = d.data(est);
      return { id: d.id, other: c.uids.find((u) => u !== me), mine: c.by === me, kind: c.kind === 'v' ? 'v' : 'a', sid: String(c.sid || ''), st: c.st, room: typeof c.room === 'string' ? c.room : '', at: ms(c.at) };
    }));
  }, onError);
}
export const ringCall = (other, kind, sid) => one('set', callRef(callId(other)), { uids: [currentUid(), other].sort(), by: currentUid(), to: other, kind, sid, st: 'ring', at: serverTimestamp() });
export const answerCall = (id) => one('update', callRef(id), { st: 'on', at: serverTimestamp() });
export const dropCall = (id) => one('delete', callRef(id));
/** 통화가 끝나면 건 사람이 채팅에 한 줄 남긴다(s = 통화한 초, 0 이면 안 받음) */
export function logCall(other, k, s) {
  const ref = chatRef(other);
  return writeMessage(ref, doc(db, ref.path, 'messages', timeId()), currentUid(), other, '', null, { k, s: Math.round(s) });
}
/** EP Chill 에 방을 만들고(방장 = 나) 이 통화를 그 방으로 옮긴다. 상대도 통화 문서를 보고 따라온다. */
export async function moveCallToChill(id, room) {
  await one('set', doc(db, 'chill_rooms', room), { owner: currentUid(), created: Date.now(), name: '', locked: false });
  await one('update', callRef(id), { st: 'chill', room, at: serverTimestamp() });
}
export const watchCallMembers = (id, cb, onError) => onSnapshot(collection(db, 'connect_calls', id, 'p'), (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
/** 통화 엔진이 쓰는 저장소(chill 의 store-fire.js 와 같은 모양) */
export const callStore = () => {
  const me = currentUid();
  return {
    me: { uid: me },
    // TURN 인증 정보는 EP Chill 의 API 를 같이 쓴다. 못 받으면 null(엔진이 나중에 다시)
    async ice() {
      const r = await fetch('https://chill.eunupark.com/api/turn', { headers: { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` } });
      if (!r.ok) return null;
      const j = await r.json();
      return Array.isArray(j.iceServers) ? j.iceServers : [];
    },
    setCall: (id, state) => (state ? one('set', callRef(id, 'p', me), { ...state, ts: Date.now() }) : one('delete', callRef(id, 'p', me)).catch(() => {})),
    signals(id, cb) {
      const got = new Set();
      return onSnapshot(query(collection(db, 'connect_calls', id, 's'), where('to', '==', me)), (s) => {
        const add = s.docs.filter((d) => !got.has(d.id)).map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        for (const x of add) { got.add(x.id); cb(x); }
      }, (e) => console.warn('call signals', e));
    },
    sendSignal: (id, to, d) => one('set', callRef(id, 's', timeId()), { from: me, to, data: JSON.stringify(d), ts: Date.now() }),
    dropSignal: (id, sig) => one('delete', callRef(id, 's', sig)).catch(() => {}),
  };
};
const blockRef = (other) => doc(db, 'connect_blocks', currentUid(), 'u', other);
export const isBlocked = async (other) => (await getDoc(blockRef(other))).exists();
let blockCache = null;
/** 내가 차단한 사람들(uid 집합). 어느 앱에서 차단했든 여기 있다. */
export async function myBlocks() {
  const me = currentUid();
  if (!me) return new Set();
  if (!blockCache || blockCache.uid !== me || Date.now() - blockCache.at > 60_000) {
    const p = getDocs(collection(db, 'connect_blocks', me, 'u')).then((s) => new Set(s.docs.map((d) => d.id)), (e) => { console.warn('blocks', e); blockCache = null; return new Set(); });
    blockCache = { uid: me, at: Date.now(), ids: p };
  }
  return blockCache.ids;
}
export async function listBlocked() {
  return Promise.all([...await myBlocks()].map((id) => getUserById(id)));
}
const friendRef = (owner, other) => doc(db, 'connect_friends', owner, 'u', other);
const levelIn = (d) => (d.close === true ? 2 : 1);
/** owner 가 other 를 어디까지 넣었나: 0 아님 · 1 친구 · 2 친한 친구 · null 못 읽어서 모름 */
const friendLevel = (owner, other) => getDoc(friendRef(owner, other)).then((s) => (s.exists() ? levelIn(s.data()) : 0), () => null);
/** 내 친구공개 글을 볼 수 있는 사람으로 넣거나 뺀다. level 0 빼기 · 1 친구 · 2 친한 친구 */
export async function setFriend(other, level) {
  const batch = writeBatch(db);
  if (level) batch.set(friendRef(currentUid(), other), { at: serverTimestamp(), ...(level === 2 && { close: true }) }); else batch.delete(friendRef(currentUid(), other));
  await batch.commit();
}
/** 신고 하나를 보낸다(wae-report.js 의 reportDoc) */
export async function sendReport(d) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'wae_reports', timeId()), { ...d, ts: serverTimestamp() });
  await batch.commit();
}
export async function setBlocked(other, on) {
  const batch = writeBatch(db);
  if (on) batch.set(blockRef(other), { at: serverTimestamp() }); else batch.delete(blockRef(other));
  await batch.commit();
  blockCache = null;
  if (on) await setFriend(other, 0).catch(() => {}); // 차단하면 친구에서도 뺀다
}

/** listPublic · familyPublic · recHide */
export async function setPrefs(p) {
  const uid = currentUid();
  const batch = writeBatch(db);
  batch.update(doc(db, 'diary_users', uid), p);
  await batch.commit();
  return getUserById(uid, true);
}

/* 가족 트리 connect_family/{uid} */
export async function getFamily(uid) {
  const s = await getDoc(doc(db, 'connect_family', uid));
  return s.exists() ? s.data() : null;
}
export async function saveFamily(stored) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'connect_family', currentUid()), { ...stored, updatedAt: serverTimestamp() });
  await batch.commit();
}

/* 가족 계정 연결 요청 connect_famreq/{from_to} */
export async function sendFamReq(to, { rel, kind, node }) {
  const from = currentUid();
  const ref = doc(db, 'connect_famreq', `${from}_${to}`);
  const old = await getDoc(ref).catch(() => null);
  const batch = writeBatch(db);
  if (old?.exists()) batch.delete(ref);
  await batch.commit().catch(() => {});
  const b2 = writeBatch(db);
  b2.set(ref, { from, to, rel: String(rel || '').slice(0, 40), kind: kind || null, node, status: 'pending', createdAt: serverTimestamp() });
  await b2.commit();
}
const toReq = async (d) => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt) });
/** 받은(대기 중) 요청과 내가 보낸 요청 */
export async function listFamReqs() {
  const me = currentUid();
  const col = collection(db, 'connect_famreq');
  const [inc, out] = await Promise.all([
    getDocs(query(col, where('to', '==', me), limit(50))),
    getDocs(query(col, where('from', '==', me), limit(100))),
  ]);
  const incoming = await Promise.all(inc.docs.map(toReq));
  for (const r of incoming) r.fromUser = await getUserById(r.from);
  return { incoming: incoming.filter((r) => r.status === 'pending'), outgoing: await Promise.all(out.docs.map(toReq)) };
}
export async function answerFamReq(id, status) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'connect_famreq', id), { status });
  await batch.commit();
}
export async function deleteFamReq(id) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'connect_famreq', id));
  await batch.commit();
}
