// 옷·머리 SDF 메시를 브라우저(IndexedDB)에 저장해 두고 다음 방문 때 다시 계산하지 않는다(로딩 몇 초 절약).
// 판 키 = clothes.js·hair.js·sdf.js 내용의 해시: 코드가 바뀌면 옛 메시는 버리고 새로 계산한다.
// 쓰는 법: cachedGeo(key, make) — 저장된 것이 있으면 그것으로 BufferGeometry 를 만들고, 없으면 make() 결과를 저장 예약.
// 첫 방문: 행인·점원·요리사 옷처럼 누구나 보게 되는 메시는 미리 구워 배포한 data/people.bin(tools/bake-people.cjs)에서 읽는다.
// 같은 판(소스 해시)일 때만 쓰고, 못 받거나 판이 다르면 예전처럼 계산한다.
import * as THREE from 'three';

const DB = 'epw-geo', ST = 'g', MAX_BYTES = 48e6;
const mem = new Map(); let ver = null, db = null, used = 0;
const pend = new Map(), saved = new Set(); let flushT = 0;

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

// 시작할 때 한 번: 판 키 계산 → DB 열기 → 이 판의 메시를 모두 읽어 둠(옛 판은 지움). 실패하면 조용히 캐시 없이
export const geoReady = (async () => {
  try {
    // 배포본은 묶을 때(tools/build.mjs) 넣어 준 값을 쓴다(소스를 다시 받지 않음)
    if (typeof __GEO_VER__ === 'string') ver = __GEO_VER__;
    else {
      const src = await Promise.all(['./clothes.js', './hair.js', './sdf.js', './look.js', './v/folk.js'].map((f) => fetch(new URL(f, import.meta.url)).then((r) => r.text())));
      ver = hash(src.join('\n'));
    }
    if (!('indexedDB' in window)) return;
    const open = indexedDB.open(DB, 1); open.onupgradeneeded = () => open.result.createObjectStore(ST);
    db = await req(open);
    const tx = db.transaction(ST, 'readwrite'), os = tx.objectStore(ST);
    const keys = await req(os.getAllKeys()), vals = await req(os.getAll());
    keys.forEach((k, i) => { if (BAKE) return; if (String(k).startsWith(ver + '|')) { mem.set(String(k).slice(ver.length + 1), vals[i]); used += vals[i].bytes || 0; } else os.delete(k); });
  } catch (e) { db = null; } // 저장소가 막혀도(시크릿 창) 판 키는 남겨 미리 구운 것은 쓴다
})();

// ── 미리 구운 메시(people.bin = gzip[머리말 길이 u32][머리말 JSON][자료]): 위치 12비트·노멀 8비트·색 제곱근 8비트 → 읽을 때 원래 Float32 로 되돌린다 ──
const pre = new Map(), BAKE = /[?&]bakepeople\b/.test(location.search) ? (window.__geoBake = new Map()) : null;
export const peopleReady = (async () => {
  try {
    await geoReady; if (!ver || BAKE || !('DecompressionStream' in window)) return;
    const res = await fetch(new URL('../data/people.bin?v=' + ver, import.meta.url)); if (!res.ok) return;
    const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    if (head.ver !== ver) return;
    const base = 4 + hl + ((4 - (hl % 4)) % 4);
    for (const it of head.items) pre.set(it.k, { it, buf, base });
    setTimeout(() => pre.clear(), 180000); // 다 쓴 뒤엔 메모리에서 놓는다
  } catch { /* 없으면 계산 */ }
})();
// 숫자 줄: 성분마다 따로, 바로 앞 값과의 차이만(gzip 이 잘 줄이게). 16비트는 zigzag 뒤 아래·위 바이트 줄로 나눔(meshoptimizer 필터와 같은 생각)
function unpack({ it, buf, base }) {
  const g = new THREE.BufferGeometry(), U = new Uint8Array(buf, base);
  for (const [n, a] of Object.entries(it.a)) {
    const z = a.z, m = it.v, out = new Float32Array(m * z);
    for (let j = 0; j < z; j++) {
      let p = 0;
      if (a.c) { const lo = a.o + j * 2 * m, hi = lo + m, c = a.c[j], h = a.h[j] / a.q; for (let i = 0; i < m; i++) { const u = U[lo + i] | (U[hi + i] << 8); p += (u >>> 1) ^ -(u & 1); out[i * z + j] = c + p * h; } }
      else { const o = a.o + j * m; for (let i = 0; i < m; i++) { p = (p + U[o + i]) & 255; if (a.m) { const v = p / 255; out[i * z + j] = v * v * a.m; } else out[i * z + j] = (p - 127) / 127; } }
    }
    g.setAttribute(n, new THREE.BufferAttribute(out, z));
  }
  if (it.i) { const N = it.i.n, ix = it.v > 65535 ? new Uint32Array(N) : new Uint16Array(N), o = it.i.o; let p = 0; for (let i = 0; i < N; i++) { const u = U[o + i] | (U[o + N + i] << 8) | (U[o + 2 * N + i] << 16); p += (u >>> 1) ^ -(u & 1); ix[i] = p; } g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  for (const [s, c, m] of it.g || []) g.addGroup(s, c, m);
  return g;
}
// 지금 바로 꺼낼 수 있나(만들지 않고): 행인은 줄인 메시가 다 있으면 옷 입히기를 통째로 건너뛴다(street.js)
export const hasGeo = (key) => !BAKE && !!((ver && mem.has(key)) || pre.has(key));

function toGeo(o) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(o.attrs)) g.setAttribute(n, new THREE.BufferAttribute(a.array, a.size, a.norm));
  if (o.index) g.setIndex(new THREE.BufferAttribute(o.index, 1));
  for (const gr of o.groups || []) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}
function fromGeo(g) {
  const attrs = {}; let bytes = 0;
  for (const [n, a] of Object.entries(g.attributes)) { if (a.isInterleavedBufferAttribute) return null; attrs[n] = { array: a.array.slice(), size: a.itemSize, norm: a.normalized }; bytes += a.array.byteLength; }
  const index = g.index ? g.index.array.slice() : null; if (index) bytes += index.byteLength;
  return { attrs, index, groups: g.groups.map((x) => ({ ...x })), bytes };
}
function flush() {
  flushT = 0; if (!db || !pend.size) return;
  try { const tx = db.transaction(ST, 'readwrite'), os = tx.objectStore(ST); for (const [k, v] of pend) os.put(v, ver + '|' + k); } catch (e) { /* 가득 찼거나 막힘: 버림 */ }
  // 이번에 새로 만든 메시의 사본은 저장했으니 메모리에서 놓는다(만든 쪽이 이미 자기 지오메트리를 들고 있고, 같은 키는 거의 다시 안 묻는다)
  for (const k of pend.keys()) { mem.delete(k); saved.add(k); }
  pend.clear();
}

export function cachedGeo(key, make) {
  const hit = ver && mem.get(key);
  if (hit) return toGeo(hit);
  if (pre.has(key)) return unpack(pre.get(key));
  const g = make();
  if (BAKE && g && g.isBufferGeometry) { const o = fromGeo(g); if (o) BAKE.set(key, o); return g; }
  if (db && g && g.isBufferGeometry && !mem.has(key) && !saved.has(key)) {
    const o = fromGeo(g);
    if (o && used + o.bytes < MAX_BYTES) { used += o.bytes; mem.set(key, o); pend.set(key, o); if (!flushT) flushT = setTimeout(() => (window.requestIdleCallback || setTimeout)(flush), 4000); }
  }
  return g;
}
