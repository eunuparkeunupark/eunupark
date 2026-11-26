// WhyDaily → WhyDiary 데이터 이전: Firestore 의 daily_* 컬렉션을 하위 컬렉션까지 같은 문서 ID 로 diary_* 에 복사한다.
// 옛 daily_* 는 지우지 않는다. 기본은 확인만(dry-run), --write 를 붙여야 실제로 쓴다.
//
//   cd apps/diary
//   npm i --no-save firebase-admin@13
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json node scripts/migrate-from-daily.mjs          # 개수 확인
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json node scripts/migrate-from-daily.mjs --write  # 복사
//
// 서비스 계정 키 파일은 저장소에 넣지 않는다.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const WRITE = process.argv.includes('--write');
const FROM = 'daily_';
const TO = 'diary_';

initializeApp(process.env.FIRESTORE_EMULATOR_HOST
  ? { projectId: 'whyhot-60910' }
  : { credential: applicationDefault(), projectId: 'whyhot-60910' });
const db = getFirestore();
const writer = WRITE ? db.bulkWriter() : null;
const counts = {};

async function copyCollection(src, dstPath, label) {
  const snap = await src.get();
  for (const d of snap.docs) {
    counts[label] = (counts[label] || 0) + 1;
    if (writer) writer.set(db.doc(`${dstPath}/${d.id}`), d.data());
    for (const sub of await d.ref.listCollections()) {
      await copyCollection(sub, `${dstPath}/${d.id}/${sub.id}`, `${label}/*/${sub.id}`);
    }
  }
}

const roots = (await db.listCollections()).filter((c) => c.id.startsWith(FROM));
if (!roots.length) console.log(`${FROM}* 컬렉션이 없다.`);
for (const c of roots) {
  const target = TO + c.id.slice(FROM.length);
  await copyCollection(c, target, `${c.id} → ${target}`);
}
if (writer) await writer.close();
for (const [k, n] of Object.entries(counts)) console.log(`${String(n).padStart(6)}  ${k}`);
console.log(WRITE ? '복사 완료.' : '확인만 했다(dry-run). 실제로 복사하려면 --write 를 붙인다.');
