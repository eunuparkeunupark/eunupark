// POST /api/link {level:'friends'|'close', reset?}  내 프로필 공유 링크의 열쇠 받기(reset = 새로 만들어 옛 링크 끊기)
// POST /api/link {owner, k}                         남의 링크 열기 → 그 사람의 친구/친한 친구로 들어감
import { adminDb } from './_lib/admin.js'
import { endpoint, readBody } from './_lib/http.js'
import { myLink, openLink } from './_lib/link.js'

export default endpoint(['POST'], async (uid, req) => {
  const b = readBody(req) || {}
  return b.owner ? openLink(adminDb(), uid, b.owner, b.k) : myLink(adminDb(), uid, b.level, b.reset === true)
})
