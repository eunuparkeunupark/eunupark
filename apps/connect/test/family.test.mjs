import test from 'node:test'
import assert from 'node:assert/strict'
import { ME, emptyFamily, addRelative, removeNode, pruneUnreachable, relationLabels, inverseKind, layout, normFamily, toStored, GAP } from '../public/family-graph.js'

/** 디자인의 가족: 할아버지·할머니, 아빠·엄마, 아빠의 형제 둘, 나, 동생 */
function designFamily() {
  let f = emptyFamily(); let r
  r = addRelative(f, ME, 'parent', { name: 'Kim Jinwoo', sex: 'm' }); f = r.family; const dad = r.id
  r = addRelative(f, ME, 'parent', { name: 'Lee Sujin', sex: 'f' }); f = r.family; const mom = r.id
  r = addRelative(f, dad, 'parent', { name: 'Kim Sanghoon', sex: 'm' }); f = r.family; const gpa = r.id
  r = addRelative(f, dad, 'parent', { name: 'Park Okja', sex: 'f' }); f = r.family; const gma = r.id
  r = addRelative(f, dad, 'sibling', { name: 'Kim Minwoo', sex: 'm' }); f = r.family; const uncle = r.id
  r = addRelative(f, dad, 'sibling', { name: 'Kim Jiyeon', sex: 'f' }); f = r.family; const aunt = r.id
  r = addRelative(f, ME, 'sibling', { name: 'Kim Dahee', sex: 'f' }); f = r.family; const sis = r.id
  r = addRelative(f, uncle, 'child', { name: 'Kim Junho', sex: 'm' }); f = r.family; const cousin = r.id
  return { f, dad, mom, gpa, gma, uncle, aunt, sis, cousin }
}

test('관계 이름', () => {
  const { f, dad, mom, gpa, gma, uncle, aunt, sis, cousin } = designFamily()
  const L = relationLabels(f)
  assert.equal(L[dad], 'Father'); assert.equal(L[mom], 'Mother')
  assert.equal(L[gpa], 'Grandfather'); assert.equal(L[gma], 'Grandmother')
  assert.equal(L[uncle], 'Uncle'); assert.equal(L[aunt], 'Aunt')
  assert.equal(L[sis], 'Sister'); assert.equal(L[cousin], 'Cousin')
  // 아빠 입장에서 나는 아들/딸(성별 모르면 Child)
  assert.match(relationLabels(f, dad)[ME], /^(Son|Daughter|Child)$/)
})

test('계정 연결: 받는 사람 쪽 kind', () => {
  const { f, dad, sis, cousin } = designFamily()
  assert.equal(inverseKind(f, dad), 'child')
  assert.equal(inverseKind(f, sis), 'sibling')
  assert.equal(inverseKind(f, cousin), null)
  let g = addRelative(f, ME, 'spouse', { name: 'S' })
  assert.equal(inverseKind(g.family, g.id), 'spouse')
  g = addRelative(f, ME, 'child', { name: 'C' })
  assert.equal(inverseKind(g.family, g.id), 'parent')
})

test('배치: 같은 세대 동그라미가 겹치지 않고, 부모는 자식 위', () => {
  const { f, dad, mom, gpa, gma, sis } = designFamily()
  const L = layout(f)
  const byGen = {}
  for (const [id, p] of Object.entries(L.pos)) (byGen[p.y] ||= []).push([id, p.x])
  for (const row of Object.values(byGen)) {
    row.sort((a, b) => a[1] - b[1])
    for (let i = 1; i < row.length; i++) assert.ok(row[i][1] - row[i - 1][1] >= 1.2, `겹침 ${row[i - 1][0]} ${row[i][0]}`)
  }
  assert.ok(L.pos[gpa].y < L.pos[dad].y && L.pos[dad].y < L.pos[ME].y)
  assert.equal(L.pos[dad].y, L.pos[mom].y)
  // 부부 가운데가 아이들 사이
  const mid = (L.pos[dad].x + L.pos[mom].x) / 2
  const kids = [L.pos[ME].x, L.pos[sis].x]
  assert.ok(mid >= Math.min(...kids) - 0.01 && mid <= Math.max(...kids) + 0.01)
  const gmid = (L.pos[gpa].x + L.pos[gma].x) / 2
  assert.ok(Math.abs(gmid - L.pos[dad].x) < 3)
  assert.ok(GAP > 1)
})

test('지우기·저장 모양', () => {
  const { f, dad, gpa, uncle, cousin } = designFamily()
  // 아빠를 지우면 할아버지·삼촌 가지는 끊겨서 정리된다
  const g = pruneUnreachable(removeNode(f, dad))
  assert.ok(!g.nodes[gpa] && !g.nodes[uncle] && !g.nodes[cousin])
  assert.ok(g.nodes[ME])
  // 나는 못 지움
  assert.equal(removeNode(f, ME), f)
  // Firestore: 배열 안 배열 없음, 되돌리면 같다
  const s = toStored(addRelative(f, ME, 'spouse', { name: 'S' }).family)
  assert.ok(s.spouses.every((x) => typeof x === 'string'))
  assert.deepEqual(normFamily(s).spouses.length, 1)
})

test('형제: 부모가 없으면 이름 없는 부모로 묶고, 부모를 넣으면 그 자리를 채운다', () => {
  let f = emptyFamily()
  let r = addRelative(f, ME, 'sibling', { name: 'B' }); f = r.family
  const ph = f.parents[ME][0]
  assert.ok(f.nodes[ph].ph)
  assert.deepEqual(f.parents[r.id], [ph])
  r = addRelative(f, ME, 'parent', { name: 'Dad', sex: 'm' }); f = r.family
  assert.ok(!f.nodes[ph])
  assert.deepEqual(f.parents[ME], [r.id])
  assert.equal(relationLabels(f)[r.id], 'Father')
})
