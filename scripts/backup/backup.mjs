// Firestore 백업(매주 .github/workflows/backup.yml). 문서를 REST 의 원래 모양(JSON 한 줄에 하나) → gzip → AES-256-GCM 으로 잠근 파일 하나로 만든다.
// 이 저장소는 공개라 Actions 에 올린 파일을 아무나 받을 수 있다. 그래서 BACKUP_KEY 로 반드시 잠근다. 이 키를 잃어버리면 백업을 열 수 없다.
//   node scripts/backup/backup.mjs dump out.epb                 전체 백업
//   node scripts/backup/backup.mjs open in.epb > all.ndjson      풀어 보기
//   node scripts/backup/backup.mjs restore in.epb users/abc --yes  그 경로 아래만 되돌리기(지금 값을 덮어씀, 백업 뒤에 생긴 문서는 그대로)
// env: BACKUP_KEY(32자 이상), FIREBASE_SERVICE_ACCOUNT(JSON). 에뮬레이터는 FIRESTORE_EMULATOR_HOST + GCLOUD_PROJECT
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { createReadStream, createWriteStream, openSync, readSync, closeSync, statSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { createRequire } from 'node:module'
import { parseServiceAccount } from '../../apps/auth/lib/serviceAccount.js'

// 중요한 것부터. 무료 한도(하루 읽기 5만 번, 모든 앱이 같이 씀)를 넘기지 않게 READ_MAX 에서 멈추고 실패로 알린다.
// firestore.rules 에 새 컬렉션이 생기면 여기나 SKIP 에 넣어야 테스트가 통과한다(firebase/test/backup.test.js)
export const COLLECTIONS = [
  'wae_members', 'wae_prefs', 'wae_avatars', 'wae_plan', 'users', 'pin_users', 'invest_users', 'fitness_users', 'games_users',
  'design_users', 'house_users', 'music_users', 'video_users', 'imageedit_users',
  'connect_users', 'connect_usernames', 'connect_posts', 'connect_lists', 'connect_family', 'connect_famreq', 'connect_friends', 'connect_blocks',
  'diary_users', 'diary_usernames', 'diary_follows', 'diary_entries', 'daily_entries', 'connect_chats',
  'group_groups', 'group_invites', 'chill_plus', 'chill_packs', 'chill_pals', 'tbh_users',
  'wae_reports', 'world_reports', 'world_notices', 'world_suggestions', 'world_boards', 'world_homes',
]
export const SKIP = {
  connect_here: '지금 위치', connect_seen: '지금 만남', connect_days: '위치 기록(31일 뒤 지움)', diary_notifs: '알림', connect_calls: '걸려 있는 전화',
  chill_rooms: '통화방', chill_users: '접속 표시', chill_push: '알림 받을 기기(다시 켜면 됨)', chill_rings: '횟수', connect_push: '알림 받을 기기(다시 켜면 됨)', connect_rings: '횟수', connect_links: '공유 링크 열쇠(다시 만들면 됨)', chill_turn: '횟수', chill_ai: '횟수', games_parties: '대기방',
  world_players: '접속 표시', world_signals: '신호', world_chat: '1분 채팅', world_chat_log: '채팅 기록', world_visits: '방문 기록', world_screens: '없앤 기능',
  lightworld_players: '접속 표시', lightworld_signals: '신호', lightworld_chat: '1분 채팅', lightworld_chat_log: '채팅 기록', lightworld_visits: '방문 기록',
  village_players: '접속 표시', village_signals: '신호', village_chat: '1분 채팅', village_chat_log: '채팅 기록', village_visits: '방문 기록',
  wae_records: '이용 기록', wae_errors: '오류 기록', keywordReactions: '반응', dailyTrends: '검색 순위', searchEvents: '방문 기록',
  fitness_photos: '몸 사진(잠근 파일이라도 밖에 두지 않음)',
  bank: '원본이 따로 있음(College Board)', figures: '원본이 따로 있음', figs: '원본이 따로 있음',
}
const READ_MAX = Number(process.env.READ_MAX || 20000), PAGE = 100
const MAGIC = Buffer.from('EPB1'), HEAD = 4 + 16 + 12

function secret() {
  const k = process.env.BACKUP_KEY || ''
  if (k.length < 32) throw new Error('BACKUP_KEY 가 없거나 32자보다 짧아요')
  return k
}
const keyOf = (salt) => scryptSync(secret(), salt, 32, { N: 1 << 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })

let conn = null
async function connect() {
  if (conn) return conn
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return (conn = { root: `projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`, base: `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/`, token: async () => 'owner' })
  }
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT || '')
  if (!sa?.project_id) throw new Error('FIREBASE_SERVICE_ACCOUNT 를 읽을 수 없어요')
  const { cert } = createRequire(new URL('../../apps/auth/package.json', import.meta.url))('firebase-admin/app')
  const c = cert(sa); let t = null, at = 0
  return (conn = { root: `projects/${sa.project_id}/databases/(default)/documents`, base: 'https://firestore.googleapis.com/v1/',
    token: async () => { if (Date.now() - at > 30 * 60e3) { t = (await c.getAccessToken()).access_token; at = Date.now() } return t } })
}
async function call(path, body) {
  const c = await connect()
  for (let i = 0; ; i++) {
    let r = null, err = null
    try { r = await fetch(c.base + path, { method: 'POST', headers: { Authorization: `Bearer ${await c.token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } catch (e) { err = e }
    if (r?.ok) return r.json()
    if (i >= 3 || (r && r.status < 500 && r.status !== 429)) throw err || new Error(`Firestore ${r.status}: ${(await r.text()).slice(0, 300)}`)
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i))
  }
}

/** 한 컬렉션과 그 아래 모든 하위 컬렉션을 이름 순서로 한 번씩 읽는다(문서 하나 = 읽기 1). */
async function* docsOf(col, budget) {
  const { root } = await connect(), name = (p) => ({ referenceValue: `${root}/${p}` })
  // 이름 범위: <col>/<가장 작은 id> 부터 <col>\0/… 앞까지(firebase-admin recursiveDelete 와 같은 방식)
  const MIN = '__id-9223372036854775808__'
  let after = null
  while (budget.left > 0) {
    const limit = Math.min(PAGE, budget.left)
    const rows = await call(`${root}:runQuery`, { structuredQuery: {
      from: [{ allDescendants: true }], orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }], limit,
      where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: '__name__' }, op: 'GREATER_THAN_OR_EQUAL', value: name(`${col}/${MIN}`) } },
        { fieldFilter: { field: { fieldPath: '__name__' }, op: 'LESS_THAN', value: name(`${col}\0/${MIN}`) } }] } },
      ...(after ? { startAt: { values: [{ referenceValue: after }], before: false } } : {}),
    } })
    const docs = rows.filter((r) => r.document).map((r) => r.document)
    budget.left -= Math.max(1, docs.length)
    yield* docs
    if (docs.length < limit) return
    after = docs.at(-1).name
  }
  budget.cut = true
}

export async function dump(file) {
  const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', keyOf(salt), iv)
  const gz = createGzip(), out = createWriteStream(file), counts = {}, budget = { left: READ_MAX, cut: false }
  out.write(Buffer.concat([MAGIC, salt, iv]))
  gz.pipe(cipher).pipe(out, { end: false })
  const { root } = await connect()
  for (const col of COLLECTIONS) {
    if (budget.left <= 0) { budget.cut = true; break }
    counts[col] = 0
    for await (const d of docsOf(col, budget)) { counts[col]++; if (!gz.write(JSON.stringify({ p: d.name.slice(root.length + 1), f: d.fields || {} }) + '\n')) await once(gz, 'drain') }
  }
  gz.end(); await once(cipher, 'end')
  out.end(cipher.getAuthTag()); await once(out, 'close')
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), cut: budget.cut }
}

/** 잠긴 파일 → 한 줄씩 { p, f }. 먼저 끝까지 확인한 뒤(위조·깨짐·틀린 키면 에러) 내보낸다. */
export async function* open(file) {
  const size = statSync(file).size, fd = openSync(file, 'r'), head = Buffer.alloc(HEAD), tag = Buffer.alloc(16)
  readSync(fd, head, 0, HEAD, 0); readSync(fd, tag, 0, 16, size - 16); closeSync(fd)
  if (!head.subarray(0, 4).equals(MAGIC)) throw new Error('EP 백업 파일이 아니에요')
  const key = keyOf(head.subarray(4, 20))
  const plain = () => createDecipheriv('aes-256-gcm', key, head.subarray(20, HEAD)).setAuthTag(tag)
  const body = () => createReadStream(file, { start: HEAD, end: size - 17 })
  await pipeline(body(), plain(), async (s) => { for await (const _ of s); }).catch(() => { throw new Error('열 수 없어요: 키가 다르거나 파일이 깨졌어요') })
  const gz = body().pipe(plain()).pipe(createGunzip())
  for await (const line of createInterface({ input: gz, crlfDelay: Infinity })) if (line) yield JSON.parse(line)
}

export async function restore(file, prefix = '') {
  const { root } = await connect(); let batch = [], bytes = 0, n = 0
  const old = /projects\/[^/]+\/databases\/\(default\)\/documents/
  const flush = async () => { if (batch.length) await call(`${root}:commit`, { writes: batch }); n += batch.length; batch = []; bytes = 0 }
  for await (const { p, f } of open(file)) {
    if (prefix && p !== prefix && !p.startsWith(prefix + '/')) continue
    const s = JSON.stringify(f)
    if (batch.length >= 200 || bytes + s.length > 4e6) await flush()
    batch.push({ update: { name: `${root}/${p}`, fields: JSON.parse(s, (k, v) => (k === 'referenceValue' ? v.replace(old, root) : v)) } }); bytes += s.length
  }
  await flush()
  return n
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [cmd, file, ...rest] = process.argv.slice(2)
  try {
    if (cmd === 'dump' && file) {
      const r = await dump(file)
      console.log(`문서 ${r.total}개, ${(statSync(file).size / 1e6).toFixed(1)}MB`); console.log(r.counts)
      if (r.cut) { console.error(`읽기 상한(${READ_MAX})에 걸려 뒤쪽 컬렉션이 빠졌어요`); process.exitCode = 1 }
    } else if (cmd === 'open' && file) for await (const d of open(file)) { if (!process.stdout.write(JSON.stringify(d) + '\n')) await once(process.stdout, 'drain') }
    else if (cmd === 'restore' && file) {
      const prefix = rest.find((a) => a !== '--yes') || ''
      if (!rest.includes('--yes')) { console.log(`${prefix || '전체'} 를 덮어써요. 맞으면 끝에 --yes 를 붙이세요`); process.exitCode = 1 } else console.log(`${await restore(file, prefix)}개 되돌림`)
    } else { console.log('dump <파일> | open <파일> | restore <파일> [경로] --yes'); process.exitCode = 1 }
  } catch (e) { console.error(e.message); process.exitCode = 1 }
}
