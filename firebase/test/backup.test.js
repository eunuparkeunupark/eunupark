// 백업(scripts/backup/backup.mjs): 에뮬레이터에서 백업 → 지움 → 되돌리기, 틀린 키·깨진 파일, 빠진 컬렉션
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

process.env.GCLOUD_PROJECT = 'demo-backup'; process.env.BACKUP_KEY = 'k'.repeat(40)
const { COLLECTIONS, SKIP, dump, open, restore } = await import('../../scripts/backup/backup.mjs')
const need = createRequire(new URL('../../apps/auth/package.json', import.meta.url))
const { initializeApp } = need('firebase-admin/app')
const { getFirestore, Timestamp } = need('firebase-admin/firestore')
const db = getFirestore(initializeApp({ projectId: 'demo-backup' }))
const dir = mkdtempSync(join(tmpdir(), 'epb-')), file = join(dir, 'a.epb')
test.after(() => rmSync(dir, { recursive: true, force: true }))

test('규칙에 있는 모든 컬렉션은 백업하거나 빼는 까닭이 적혀 있다', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const cols = new Set([...rules.matchAll(/^ {4}match \/([A-Za-z_]+)\//gm)].map((m) => m[1]))
  assert.ok(cols.size > 40)
  assert.deepEqual([...cols].filter((c) => !COLLECTIONS.includes(c) && !SKIP[c]), [])
})

test('백업 → 다 지움 → 되돌리면 하위 컬렉션·시각·중첩 값까지 그대로, 일부만 되돌리기도 된다', async () => {
  const at = Timestamp.fromMillis(1700000000123)
  const seed = { 'users/u1/memos/m1': { t: '비밀 메모', at, a: [1, { b: 2.5 }], n: null }, 'users/u2/memos/m1': { t: 'x' }, 'wae_members/u1': { email: 'a@b.c' }, 'world_chat/c1': { t: '안 넣음' } }
  for (let i = 0; i < 230; i++) seed[`pin_users/p${i}`] = { i } // 한 쪽(100개)을 넘게
  const b = db.bulkWriter(); for (const [p, d] of Object.entries(seed)) b.set(db.doc(p), d); await b.close()
  const r = await dump(file)
  assert.equal(r.total, 233); assert.equal(r.cut, false); assert.equal(r.counts.users, 2)
  assert.ok(!readFileSync(file).includes('비밀 메모'))
  for (const p of Object.keys(seed)) if (!p.startsWith('pin_users/p2')) await db.doc(p).delete()
  assert.equal(await restore(file, 'users/u1'), 1)
  assert.equal((await db.doc('users/u2/memos/m1').get()).exists, false)
  assert.deepEqual((await db.doc('users/u1/memos/m1').get()).data(), seed['users/u1/memos/m1'])
  assert.equal(await restore(file), 233)
  assert.equal((await db.collection('pin_users').count().get()).data().count, 230)
  assert.equal((await db.doc('world_chat/c1').get()).exists, false)
})

test('키가 다르거나 한 글자라도 깨지면 열리지 않고, 짧은 키는 거절', async () => {
  const all = async (f) => { for await (const _ of open(f)); }
  process.env.BACKUP_KEY = 'z'.repeat(40); await assert.rejects(all(file), /열 수 없어요/)
  process.env.BACKUP_KEY = 'k'.repeat(40)
  const bad = readFileSync(file); bad[60] ^= 1; const f2 = join(dir, 'b.epb'); writeFileSync(f2, bad); await assert.rejects(all(f2), /열 수 없어요/)
  process.env.BACKUP_KEY = 'short'; await assert.rejects(dump(join(dir, 'c.epb')), /32자/); process.env.BACKUP_KEY = 'k'.repeat(40)
})
