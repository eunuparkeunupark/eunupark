// WhyDaily(옛 이름) → WhyDiary 데이터 합치기: daily_* 를 diary_* 로 옮긴다. 이미 diary_* 에 있는 것은 건드리지 않는다.
//
// - 프로필(daily_users / daily_usernames): WhyDiary 에 아직 없는 사람만 복사. 이미 있으면 지금 프로필 그대로.
// - 일기(daily_entries): 이미 있으면(앱이 가져온 글) 번호(seq)는 그대로. 없으면 복사하고 그 사람 번호 뒤로 이어 붙인다.
//   하위 likes / views / comments / photos 는 없는 문서만 복사. 끝으로 좋아요·댓글 수는 실제 문서 수로, 조회수는 옛 값과 비교해 큰 쪽으로 맞춘다.
// - 팔로우(daily_follows), 알림(daily_notifs): 없는 것만 복사.
// 옛 daily_* 는 지우지 않는다. 여러 번 돌려도 결과가 같다. 기본은 확인만(dry-run), --write 를 붙여야 쓴다.
//
// 보통은 GitHub Actions → diary-migrate → Run workflow 로 돌린다(Secret FIREBASE_SERVICE_ACCOUNT 필요).
// 직접 돌릴 때: cd apps/diary && npm i --no-save firebase-admin@13 && GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/migrate-from-daily.mjs [--write]
import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const WRITE = process.argv.includes('--write');
const PROJECT = 'whyhot-60910';

let credential;
if (process.env.FIRESTORE_EMULATOR_HOST) credential = undefined;
else if (process.env.FIREBASE_SERVICE_ACCOUNT) credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
else credential = applicationDefault();
initializeApp(credential ? { credential, projectId: PROJECT } : { projectId: PROJECT });
const db = getFirestore();

const writer = WRITE ? db.bulkWriter() : null;
const counts = {};
const note = (k) => { counts[k] = (counts[k] || 0) + 1; };
const put = (path, data, k) => { note(k); if (writer) writer.set(db.doc(path), data); };
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);

async function ids(col) { return new Set((await db.collection(col).select().get()).docs.map((d) => d.id)); }

/* ---- 프로필 ---- */
const diaryUsers = new Map((await db.collection('diary_users').get()).docs.map((d) => [d.id, d.data()]));
const diaryNames = new Map((await db.collection('diary_usernames').get()).docs.map((d) => [d.id, d.data().uid]));
const postCount = new Map([...diaryUsers].map(([uid, u]) => [uid, Number.isInteger(u.postCount) ? u.postCount : 0]));
const newUsers = new Set();
for (const d of (await db.collection('daily_users').get()).docs) {
  if (diaryUsers.has(d.id)) continue;
  const u = d.data();
  const owner = diaryNames.get(u.username);
  if (owner && owner !== d.id) { console.warn(`! 사용자명 ${u.username} 은 WhyDiary 에서 다른 사람이 쓰고 있어 ${d.id} 프로필을 건너뜀`); continue; }
  newUsers.add(d.id);
  postCount.set(d.id, 0);
  put(`diary_users/${d.id}`, { ...u, postCount: 0 }, 'profiles');
  if (!owner) put(`diary_usernames/${u.username}`, { uid: d.id }, 'usernames');
}

/* ---- 일기 ---- */
const diaryEntryIds = await ids('diary_entries');
const oldEntries = (await db.collection('daily_entries').get()).docs
  .sort((a, b) => ms(a.data().createdAt) - ms(b.data().createdAt) || (a.id < b.id ? 1 : -1));
const fix = []; // [id, oldViews]
for (const d of oldEntries) {
  const e = d.data();
  if (!diaryUsers.has(e.uid) && !newUsers.has(e.uid)) { console.warn(`! 일기 ${d.id}: 작성자 ${e.uid} 프로필이 없어 건너뜀`); continue; }
  const path = `diary_entries/${d.id}`;
  if (!diaryEntryIds.has(d.id)) {
    const seq = (postCount.get(e.uid) || 0) + 1;
    postCount.set(e.uid, seq);
    const { day, sub, ...rest } = e; // 옛 Day 번호 필드는 버린다
    put(path, { ...rest, seq }, 'entries');
  }
  for (const sub of ['likes', 'views', 'comments', 'photos']) {
    const have = diaryEntryIds.has(d.id) ? await ids(`${path}/${sub}`) : new Set();
    for (const s of (await d.ref.collection(sub).get()).docs) {
      if (!have.has(s.id)) put(`${path}/${sub}/${s.id}`, s.data(), `entries/*/${sub}`);
    }
  }
  fix.push([d.id, e.views || 0]);
}
for (const [uid, n] of postCount) {
  const before = diaryUsers.get(uid);
  if (newUsers.has(uid) || (before && (before.postCount ?? 0) !== n)) {
    note('postCount');
    if (writer) writer.set(db.doc(`diary_users/${uid}`), { postCount: n }, { merge: true });
  }
}

/* ---- 팔로우·알림 ---- */
for (const [from, to, k] of [['daily_follows', 'diary_follows', 'follows'], ['daily_notifs', 'diary_notifs', 'notifs']]) {
  const have = await ids(to);
  for (const d of (await db.collection(from).get()).docs) if (!have.has(d.id)) put(`${to}/${d.id}`, d.data(), k);
}

if (writer) await writer.close();

/* ---- 숫자 맞추기(쓴 뒤에만) ---- */
if (WRITE) {
  for (const [id, oldViews] of fix) {
    const ref = db.doc(`diary_entries/${id}`);
    const [likes, views, comments] = await Promise.all(['likes', 'views', 'comments'].map(async (s) => (await ref.collection(s).count().get()).data().count));
    await ref.set({ likes, comments, views: Math.max(views, oldViews) }, { merge: true });
  }
}

for (const [k, n] of Object.entries(counts)) console.log(`${String(n).padStart(6)}  ${k}`);
if (!Object.keys(counts).length) console.log('옮길 것이 없다(이미 다 옮겨졌다).');
console.log(WRITE ? '완료.' : '확인만 했다(dry-run). 실제로 옮기려면 write 를 켜고 다시 실행한다.');
