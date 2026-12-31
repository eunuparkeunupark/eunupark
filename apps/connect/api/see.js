// POST /api/see {owner}                      그 사람의 글 가운데 내가 볼 수 있는 회원·친구·친한 친구 글의 번호 → { ids }
// POST /api/see {entry}                      글 하나 → { entry }
// POST /api/see {entry, sub, n}              글에 딸린 사진·파일 조각 하나 → { data }
// 브라우저가 Firestore 에서 바로 못 읽었을 때만 부른다(data.js). 볼 수 있는지는 규칙 diaryCanSee 와 같은 조건으로 여기서 다시 본다.
import { adminDb } from './_lib/admin.js'
import { endpoint, readBody } from './_lib/http.js'
import { seeEntry, seeIds, seePart } from './_lib/see.js'

export default endpoint(['POST'], async (uid, req) => {
  const b = readBody(req) || {}
  if (b.owner) return seeIds(adminDb(), uid, b.owner)
  return b.sub ? seePart(adminDb(), uid, b.entry, b.sub, b.n) : seeEntry(adminDb(), uid, b.entry)
})
