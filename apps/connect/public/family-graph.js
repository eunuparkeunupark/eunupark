// Ancestry: 가족 그래프 — 순수 함수(DOM 없음). 화면(family.js), 서버(/api/recs), 테스트가 같이 쓴다.
//
// 가족 문서 하나 = connect_family/{uid}
//   nodes   { id: {name, sex('m'|'f'|''), born(''|'YYYY'), avatar(data URL|null), uid(연결된 계정|null), ph(자리표시: 이름 모르는 부모)} }
//           'me' = 나(이름·사진은 프로필 것을 쓴다)
//   parents { childId: [parentId, parentId?] }
//   spouses [[a, b], ...]      (저장할 때는 ['a|b', ...]: Firestore 는 배열 안 배열을 못 넣는다 → toStored / normFamily)
// 같은 아이의 두 부모는 따로 spouses 에 없어도 부부로 그린다.

export const ME = 'me'
export const MAX_NODES = 150

export const emptyFamily = () => ({ nodes: { [ME]: { name: '', sex: '', born: '', avatar: null, uid: null } }, parents: {}, spouses: [] })

/** 저장된 값을 안전한 모양으로. */
export function normFamily(f) {
  const out = emptyFamily()
  if (!f || typeof f !== 'object') return out
  for (const [id, n] of Object.entries(f.nodes || {})) {
    if (!/^[A-Za-z0-9_]{1,24}$/.test(id) || !n || typeof n !== 'object') continue
    out.nodes[id] = {
      name: String(n.name || '').slice(0, 40), sex: ['m', 'f'].includes(n.sex) ? n.sex : '',
      born: /^\d{4}$/.test(n.born || '') ? n.born : '', avatar: typeof n.avatar === 'string' ? n.avatar : null,
      uid: typeof n.uid === 'string' ? n.uid : null, ...(n.ph ? { ph: true } : {}),
    }
  }
  for (const [c, ps] of Object.entries(f.parents || {})) {
    if (!out.nodes[c] || !Array.isArray(ps)) continue
    const list = [...new Set(ps.filter((p) => out.nodes[p] && p !== c))].slice(0, 2)
    if (list.length) out.parents[c] = list
  }
  const seen = new Set()
  for (const raw of Array.isArray(f.spouses) ? f.spouses : []) {
    const s = typeof raw === 'string' ? raw.split('|') : raw
    if (!Array.isArray(s) || s.length !== 2 || s[0] === s[1] || !out.nodes[s[0]] || !out.nodes[s[1]]) continue
    const k = [...s].sort().join('|')
    if (!seen.has(k)) { seen.add(k); out.spouses.push([s[0], s[1]]) }
  }
  return out
}

/** Firestore 에 넣을 모양 */
export function toStored(f) {
  return { nodes: f.nodes, parents: f.parents, spouses: f.spouses.map((s) => s.join('|')) }
}

export const parentsOf = (f, id) => f.parents[id] || []
export const childrenOf = (f, id) => Object.keys(f.parents).filter((c) => f.parents[c].includes(id))
/** 배우자 + 같은 아이의 다른 부모 */
export function partnersOf(f, id) {
  const s = new Set()
  for (const [a, b] of f.spouses) { if (a === id) s.add(b); if (b === id) s.add(a) }
  for (const ps of Object.values(f.parents)) if (ps.length === 2 && ps.includes(id)) s.add(ps[0] === id ? ps[1] : ps[0])
  s.delete(id)
  return [...s]
}
export function siblingsOf(f, id) {
  const ps = parentsOf(f, id)
  if (!ps.length) return []
  return Object.keys(f.parents).filter((c) => c !== id && f.parents[c].some((p) => ps.includes(p)))
}

let counter = 0
export const newId = () => `n${Date.now().toString(36).slice(-5)}${(counter++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 5)}`

/**
 * 가족 더하기. kind = parent | spouse | child | sibling. 고친 새 가족과 새 사람 id 를 돌려준다(원본은 그대로).
 * child: coParent 를 주면 그 사람과의 아이, 안 주면 배우자가 한 명일 때 그 사람과의 아이.
 * sibling: 부모가 없으면 이름 없는 부모(ph) 하나를 만들어 같이 묶는다.
 */
export function addRelative(f0, id, kind, node, { coParent } = {}) {
  const f = structuredClone(f0)
  if (Object.keys(f.nodes).length >= MAX_NODES) throw new Error('Family tree is full')
  const nid = newId()
  f.nodes[nid] = { name: '', sex: '', born: '', avatar: null, uid: null, ...node }
  if (kind === 'parent') {
    const ps = parentsOf(f, id)
    if (ps.length >= 2) throw new Error('Already has two parents')
    // 자리표시 부모가 있으면 그 자리를 채운다
    const ph = ps.find((p) => f.nodes[p]?.ph)
    if (ph) { replaceNode(f, ph, nid); return { family: f, id: nid } }
    f.parents[id] = [...ps, nid]
  } else if (kind === 'spouse') {
    f.spouses.push([id, nid])
  } else if (kind === 'child') {
    const partners = partnersOf(f, id)
    const other = coParent !== undefined ? coParent : (partners.length === 1 ? partners[0] : null)
    f.parents[nid] = other ? [id, other] : [id]
  } else if (kind === 'sibling') {
    let ps = parentsOf(f, id)
    if (!ps.length) {
      const pid = newId()
      f.nodes[pid] = { name: '', sex: '', born: '', avatar: null, uid: null, ph: true }
      f.parents[id] = [pid]
      ps = [pid]
    }
    f.parents[nid] = ps.slice()
  } else throw new Error(`unknown kind ${kind}`)
  return { family: f, id: nid }
}

/** a 를 b 로 바꿔 끼운다(관계는 그대로). */
function replaceNode(f, a, b) {
  for (const c of Object.keys(f.parents)) f.parents[c] = f.parents[c].map((p) => (p === a ? b : p))
  if (f.parents[a]) { f.parents[b] = f.parents[a]; delete f.parents[a] }
  f.spouses = f.spouses.map((s) => s.map((x) => (x === a ? b : x)))
  delete f.nodes[a]
}

/** 사람 지우기(나는 못 지움). 아이가 없어진 자리표시 부모도 지운다. */
export function removeNode(f0, id) {
  if (id === ME) return f0
  const f = structuredClone(f0)
  delete f.nodes[id]
  delete f.parents[id]
  for (const c of Object.keys(f.parents)) {
    f.parents[c] = f.parents[c].filter((p) => p !== id)
    if (!f.parents[c].length) delete f.parents[c]
  }
  f.spouses = f.spouses.filter((s) => !s.includes(id))
  for (const [nid, n] of Object.entries(f.nodes)) if (n.ph && !childrenOf(f, nid).length) return removeNode(f, nid)
  return f
}

/** 나에게서 닿지 않는 사람 지우기(가족을 지우다 끊긴 가지). */
export function pruneUnreachable(f0) {
  const reach = new Set([ME])
  const q = [ME]
  while (q.length) {
    const x = q.shift()
    for (const y of [...parentsOf(f0, x), ...childrenOf(f0, x), ...partnersOf(f0, x)]) if (!reach.has(y)) { reach.add(y); q.push(y) }
  }
  let f = f0
  for (const id of Object.keys(f0.nodes)) if (!reach.has(id) && f.nodes[id]) f = removeNode(f, id)
  return f
}

/* ---------- 관계 이름 ---------- */
const w = (sex, m, fem, n) => (sex === 'm' ? m : sex === 'f' ? fem : n)
function greats(n) { return n <= 0 ? '' : 'Great-'.repeat(n) }

/** 나에게서 가장 짧은 길(P=부모로, C=자식으로, S=배우자로). */
export function pathsFrom(f, from = ME) {
  const path = { [from]: '' }
  const q = [from]
  while (q.length) {
    const x = q.shift()
    const steps = [
      ...parentsOf(f, x).map((y) => [y, 'P']),
      ...childrenOf(f, x).map((y) => [y, 'C']),
      ...partnersOf(f, x).map((y) => [y, 'S']),
    ]
    for (const [y, s] of steps) if (!(y in path)) { path[y] = path[x] + s; q.push(y) }
  }
  return path
}

/** 길 문자열 + 그 사람 성별 → 영어 관계 이름. */
export function labelOf(p, sex) {
  if (p === '') return 'Me'
  let m
  if ((m = p.match(/^P+$/))) {
    const n = p.length
    if (n === 1) return w(sex, 'Father', 'Mother', 'Parent')
    return greats(n - 2) + w(sex, 'Grandfather', 'Grandmother', 'Grandparent')
  }
  if ((m = p.match(/^C+$/))) {
    const n = p.length
    if (n === 1) return w(sex, 'Son', 'Daughter', 'Child')
    return greats(n - 2) + w(sex, 'Grandson', 'Granddaughter', 'Grandchild')
  }
  if ((m = p.match(/^(P+)C(C*)$/))) {
    const up = m[1].length; const down = m[2].length
    if (up === 1 && down === 0) return w(sex, 'Brother', 'Sister', 'Sibling')
    if (down === 0) return greats(up - 2) + w(sex, 'Uncle', 'Aunt', "Parent's sibling")
    if (up === 1) return greats(down - 1) + w(sex, 'Nephew', 'Niece', "Sibling's child")
    if (up === 2 && down === 1) return 'Cousin'
    return 'Cousin'
  }
  if ((m = p.match(/^(P{2,})CS$/))) return greats(m[1].length - 2) + w(sex, 'Uncle', 'Aunt', "Parent's sibling")
  if (p === 'S') return w(sex, 'Husband', 'Wife', 'Spouse')
  if (p === 'PS') return w(sex, 'Stepfather', 'Stepmother', 'Step-parent')
  if (/^P{2,}S$/.test(p)) return greats(p.length - 3) + w(sex, 'Grandfather', 'Grandmother', 'Grandparent')
  if (p === 'PSC') return w(sex, 'Stepbrother', 'Stepsister', 'Step-sibling')
  if (p === 'SC') return w(sex, 'Stepson', 'Stepdaughter', 'Stepchild')
  if (p === 'CS') return w(sex, 'Son-in-law', 'Daughter-in-law', 'Child-in-law')
  if (/^S(P+)$/.test(p)) {
    const n = p.length - 1
    return (n === 1 ? '' : greats(n - 2)) + (n === 1 ? w(sex, 'Father-in-law', 'Mother-in-law', 'Parent-in-law') : w(sex, 'Grandfather-in-law', 'Grandmother-in-law', 'Grandparent-in-law'))
  }
  if (p === 'SPC' || p === 'PCS') return w(sex, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law')
  if (p === 'CC' + 'S') return w(sex, 'Grandson-in-law', 'Granddaughter-in-law', 'Grandchild-in-law')
  if (/^SPCC$|^PCSC$/.test(p)) return w(sex, 'Nephew', 'Niece', "Sibling's child")
  return 'Relative'
}

/** 모든 사람의 관계 이름 {id: 'Father'} (from = 기준이 되는 사람). */
export function relationLabels(f, from = ME) {
  const paths = pathsFrom(f, from)
  const out = {}
  for (const id of Object.keys(f.nodes)) out[id] = id in paths ? labelOf(paths[id], f.nodes[id].sex) : 'Relative'
  return out
}

/**
 * 계정 연결 요청에서: 상대(id)가 나에게 직접 어떤 관계인지 → 받는 사람 쪽 트리에 넣을 kind.
 * 상대가 내 parent 면, 받는 사람(상대) 입장에서 나는 child. 직접 관계가 아니면 null(트리에 자동으로 넣지 않음).
 */
export function inverseKind(f, id) {
  const p = pathsFrom(f)[id]
  return { P: 'child', C: 'parent', S: 'spouse', PC: 'sibling' }[p] || null
}

/* ---------- 배치 ---------- */
export const SP = 2.5    // 부부 사이(동그라미 중심 거리, 동그라미 지름 = 1). 디자인처럼 부부 선이 길게
export const GAP = 1.62  // 다른 묶음 사이 최소 거리
export const ROW = 2.3   // 세대 사이

/**
 * 트리 배치. 단위: 동그라미 지름 = 1.
 * @returns {pos:{id:{x,y,gen}}, couples:[[a,b]], families:[{parents:[..], children:[..]}], minX, maxX, minY, maxY}
 */
export function layout(f) {
  const ids = Object.keys(f.nodes)
  // 1) 세대: 나 = 0, 부모 -1, 자식 +1, 배우자 같은 세대
  const gen = {}
  const order = []
  const bfs = (start, g0) => {
    gen[start] = g0; order.push(start)
    const q = [start]
    while (q.length) {
      const x = q.shift()
      const steps = [...parentsOf(f, x).map((y) => [y, -1]), ...partnersOf(f, x).map((y) => [y, 0]), ...childrenOf(f, x).map((y) => [y, 1])]
      for (const [y, d] of steps) if (!(y in gen)) { gen[y] = gen[x] + d; order.push(y); q.push(y) }
    }
  }
  bfs(ME in f.nodes ? ME : ids[0], 0)
  for (const id of ids) if (!(id in gen)) bfs(id, 0)

  // 2) 묶음(부부): 같은 세대의 배우자끼리
  const unitOf = {}
  const units = []
  for (const id of order) {
    if (id in unitOf) continue
    const members = []
    const stack = [id]
    while (stack.length) {
      const x = stack.pop()
      if (x in unitOf) continue
      unitOf[x] = units.length; members.push(x)
      for (const y of partnersOf(f, x)) if (gen[y] === gen[x] && !(y in unitOf)) stack.push(y)
    }
    // 사슬 순서: 배우자가 하나뿐인 사람부터 이어 간다
    const inUnit = new Set(members)
    const deg = (x) => partnersOf(f, x).filter((y) => inUnit.has(y)).length
    let start = members.find((x) => deg(x) <= 1) || members[0]
    const chain = []; const used = new Set()
    while (start && !used.has(start)) {
      chain.push(start); used.add(start)
      start = partnersOf(f, start).find((y) => inUnit.has(y) && !used.has(y))
    }
    for (const x of members) if (!used.has(x)) chain.push(x)
    // 혈육(부모가 트리에 있는 사람)이 가운데 쪽이 되도록, 부부 둘이면 부모가 있는 사람을 먼저 둔다(아래 순서 정리에서 바로잡힘)
    units.push({ id: units.length, members: chain, gen: gen[id], x: 0 })
  }
  const off = (u, i) => (i - (u.members.length - 1) / 2) * SP
  const xOf = {}
  const place = (u) => u.members.forEach((m, i) => { xOf[m] = u.x + off(u, i) })
  const half = (u) => ((u.members.length - 1) / 2) * SP

  const gens = [...new Set(units.map((u) => u.gen))].sort((a, b) => a - b)
  const rows = Object.fromEntries(gens.map((g) => [g, units.filter((u) => u.gen === g)]))
  // 처음: 왼쪽부터 차례로
  for (const g of gens) {
    let x = 0
    for (const u of rows[g]) { u.x = x + half(u); x = u.x + half(u) + GAP; place(u) }
  }

  const desired = (u) => {
    const c = []
    u.members.forEach((m, i) => {
      const ps = parentsOf(f, m).filter((p) => gen[p] === gen[m] - 1)
      if (ps.length) c.push(ps.reduce((s, p) => s + xOf[p], 0) / ps.length - off(u, i))
    })
    const inU = new Set(u.members)
    const kids = Object.keys(f.parents).filter((k) => gen[k] === u.gen + 1 && f.parents[k].some((p) => inU.has(p)))
    if (kids.length) {
      const pm = new Set(kids.flatMap((k) => f.parents[k].filter((p) => inU.has(p))))
      const o = [...pm].reduce((s, p) => s + off(u, u.members.indexOf(p)), 0) / pm.size
      c.push(kids.reduce((s, k) => s + xOf[k], 0) / kids.length - o)
    }
    return c.length ? c.reduce((a, b) => a + b, 0) / c.length : u.x
  }

  // 같은 세대 안 순서: 부모(위)·자식(아래) 위치의 평균으로 정렬
  const reorder = () => {
    for (const g of gens) {
      rows[g].forEach((u, i) => { u.key = desired(u) + i * 1e-6 })
      rows[g].sort((a, b) => a.key - b.key)
    }
  }
  // 겹침 풀기(PAV): 순서는 두고, 원하는 자리에서 가장 덜 움직이게
  const resolve = (row) => {
    const blocks = row.map((u) => ({ us: [u], want: [u.want] }))
    const widthOf = (b) => b.us.reduce((s, u, i) => s + (i ? half(b.us[i - 1]) + GAP + half(u) : 0), 0)
    const centerOf = (b) => {
      // 블록 안 각 묶음의 원하는 자리에서 블록 시작점 후보를 평균
      let acc = 0; let d = 0
      b.us.forEach((u, i) => { acc += u.want - d; if (i < b.us.length - 1) d += half(u) + GAP + half(b.us[i + 1]) })
      return acc / b.us.length
    }
    const stack = []
    for (const b of blocks) {
      b.start = centerOf(b)
      stack.push(b)
      while (stack.length > 1) {
        const r = stack[stack.length - 1]; const l = stack[stack.length - 2]
        const lEnd = l.start + widthOf(l)
        const need = half(l.us[l.us.length - 1]) + GAP + half(r.us[0])
        if (r.start - lEnd >= need - 1e-9) break
        stack.pop(); stack.pop()
        const m = { us: [...l.us, ...r.us] }
        m.start = centerOf(m)
        stack.push(m)
      }
    }
    for (const b of stack) {
      let x = b.start
      b.us.forEach((u, i) => { u.x = x; if (i < b.us.length - 1) x += half(u) + GAP + half(b.us[i + 1]) })
    }
  }

  for (let it = 0; it < 40; it++) {
    if (it < 8) reorder()
    for (const g of (it % 2 ? [...gens].reverse() : gens)) {
      for (const u of rows[g]) u.want = desired(u)
      resolve(rows[g])
      rows[g].forEach(place)
    }
  }

  // 결과
  const pos = {}
  for (const id of ids) pos[id] = { x: xOf[id], y: gen[id] * ROW, gen: gen[id] }
  // 나를 x=0 에
  const sx = pos[ME] ? pos[ME].x : 0
  for (const p of Object.values(pos)) p.x = Math.round((p.x - sx) * 1000) / 1000
  const couples = []
  const ck = new Set()
  for (const id of ids) for (const y of partnersOf(f, id)) {
    if (gen[y] !== gen[id]) continue
    const k = [id, y].sort().join('|')
    if (!ck.has(k)) { ck.add(k); couples.push(pos[id].x <= pos[y].x ? [id, y] : [y, id]) }
  }
  const fam = new Map()
  for (const [c, ps] of Object.entries(f.parents)) {
    const k = [...ps].sort().join('|')
    if (!fam.has(k)) fam.set(k, { parents: [...ps].sort((a, b) => pos[a].x - pos[b].x), children: [] })
    fam.get(k).children.push(c)
  }
  for (const fm of fam.values()) fm.children.sort((a, b) => pos[a].x - pos[b].x)
  const xs = Object.values(pos).map((p) => p.x); const ys = Object.values(pos).map((p) => p.y)
  return { pos, couples, families: [...fam.values()], minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}
