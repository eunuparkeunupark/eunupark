// whystudy 데이터를 한 Firebase 프로젝트에서 다른 프로젝트로 복사한다.
//   node copy.mjs <원본프로젝트ID> <대상프로젝트ID> <구글이메일> [--apply]
// - 기본은 dry-run(읽기만 하고 개수만 출력). --apply 를 붙여야 실제로 쓴다.
// - bank / figs / figures 는 그대로, users/{원본uid}/** 는 users/{대상uid}/** 로 uid 를 바꿔서 복사한다.
// - 같은 경로의 문서는 덮어쓴다. 원본은 읽기만 한다.
// - 인증: 기본은 Application Default Credentials(Cloud Shell 에서 바로 동작).
//   안 되면 서비스 계정 키: SRC_KEY=원본키.json DST_KEY=대상키.json node copy.mjs ...
import { readFileSync } from 'node:fs'
import { initializeApp, applicationDefault, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'

const [SRC, DST, EMAIL, flag] = process.argv.slice(2)
if (!SRC || !DST || !EMAIL) {
  console.error('usage: node copy.mjs <srcProjectId> <dstProjectId> <email> [--apply]')
  process.exit(1)
}
if (SRC === DST) { console.error('원본과 대상이 같습니다.'); process.exit(1) }
const apply = flag === '--apply'

const credential = (keyPath) => (keyPath ? cert(JSON.parse(readFileSync(keyPath, 'utf8'))) : applicationDefault())
const srcApp = initializeApp({ credential: credential(process.env.SRC_KEY), projectId: SRC }, 'src')
const dstApp = initializeApp({ credential: credential(process.env.DST_KEY), projectId: DST }, 'dst')
const srcDb = getFirestore(srcApp)
const dstDb = getFirestore(dstApp)

async function uidOf(app, label) {
  try {
    return (await getAuth(app).getUserByEmail(EMAIL)).uid
  } catch (e) {
    console.error(`${label} 프로젝트에서 ${EMAIL} 계정을 찾지 못했습니다 (${e.code ?? e.message}).`)
    console.error('대상 프로젝트라면 새 사이트에서 이 구글 계정으로 한 번 로그인한 뒤 다시 실행하세요.')
    process.exit(1)
  }
}
const srcUid = await uidOf(srcApp, '원본')
const dstUid = await uidOf(dstApp, '대상')
console.log(`원본 uid ${srcUid}  →  대상 uid ${dstUid}`)
console.log(apply ? '모드: APPLY (실제로 씁니다)' : '모드: DRY-RUN (쓰지 않습니다. 실제 복사는 --apply)')

const writer = dstDb.bulkWriter()
writer.onWriteError((err) => {
  if (err.failedAttempts < 5) return true
  console.error('쓰기 실패:', err.documentRef.path, err.message)
  return false
})
const counts = {}
const bump = (top) => { counts[top] = (counts[top] ?? 0) + 1 }

async function copyDoc(srcRef, dstRef, top) {
  const snap = await srcRef.get()
  if (snap.exists) {
    bump(top)
    if (apply) writer.set(dstRef, snap.data())
  }
  for (const col of await srcRef.listCollections()) await copyCol(col, dstRef.collection(col.id), top)
}

async function copyCol(srcCol, dstCol, top) {
  const refs = await srcCol.listDocuments() // 하위 컬렉션만 있는 "빈" 문서도 포함
  for (let i = 0; i < refs.length; i += 20) {
    await Promise.all(refs.slice(i, i + 20).map((r) => copyDoc(r, dstCol.doc(r.id), top)))
  }
}

for (const name of ['bank', 'figs', 'figures']) {
  await copyCol(srcDb.collection(name), dstDb.collection(name), name)
}
await copyDoc(srcDb.doc(`users/${srcUid}`), dstDb.doc(`users/${dstUid}`), 'users/{uid}')

await writer.close()
console.log(apply ? '복사한 문서 수:' : '복사 대상 문서 수(dry-run):', counts)
if (!Object.keys(counts).length) console.log('문서가 하나도 없습니다. 프로젝트 ID 와 복원 여부를 확인하세요.')
