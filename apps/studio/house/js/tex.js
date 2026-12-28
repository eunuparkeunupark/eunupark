// House — 무늬(pix.js) → three 텍스처. 큰 무늬는 Worker 가 뒤에서 그리고, 아직이면 작은 무늬를 먼저 보여 준 뒤 다 되면 바꾼다
import * as THREE from '../vendor/three.module.min.js';
import { floorCache, drawKey, FLOOR_S, WALLS } from './pix.js';
export * from './pix.js';

const texs = new Map(), jobs = new Map(), listeners = new Set();
export const onTexture = (f) => listeners.add(f); // f(텍스처): 큰 무늬로 바뀌었을 때
function canvasTex(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function texOf(k, make, srgb) { if (!texs.has(k)) texs.set(k, canvasTex(make(), srgb)); return texs.get(k); }

/* ---------- Worker 둘이 차례로 ---------- */
const queue = [], idle = []; let made = 0, broken = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined';
const toCanvas = (b) => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); b.close(); return c; };
function pump() {
  while (queue.length) {
    if (broken) { const j = queue.shift(); setTimeout(() => done(j, drawKey(j.k, j.S))); continue; } // Worker 를 못 쓰면 여기서 하나씩
    let w = idle.pop(); if (!w) { if (made >= 2) return; made++; w = spawn(); if (!w) continue; }
    w.job = queue.shift(); w.postMessage({ k: w.job.k, S: w.job.S });
  }
}
function spawn() {
  try {
    const w = new Worker(new URL('./texwork.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { const j = w.job; w.job = null; idle.push(w); if (data.err) done(j, drawKey(j.k, j.S)); else done(j, floorCache.get(j.id) || { col: toCanvas(data.a), h: data.b && toCanvas(data.b) }); pump(); };
    w.onerror = (e) => { e.preventDefault?.(); broken = true; if (w.job) { queue.unshift(w.job); w.job = null; } pump(); };
    return w;
  } catch { broken = true; return null; }
}
function done(j, o) { floorCache.set(j.id, o); j.ok(o); }
// 무늬 하나를 뒤에서 그려 둔다(이미 있으면 바로)
export function request(k, S) {
  const id = k + '|' + S; if (floorCache.has(id)) return Promise.resolve(floorCache.get(id));
  if (!jobs.has(id)) jobs.set(id, new Promise((ok) => { queue.push({ k, S, id, ok }); pump(); }));
  return jobs.get(id);
}
const wallS = (id) => WALLS[id]?.S || FLOOR_S, wallKey = (id) => 'w:' + (WALLS[id] ? id : 'paint');
// 도면에 쓰인 바닥·벽 무늬를 미리
export function prefetch(floors, walls) { for (const id of walls) request(wallKey(id), wallS(id)); for (const id of floors) request('f:' + id, FLOOR_S); }
export const prefetchView = () => Promise.all([request('lawn', 512), request('sky', 0)]);

function lazy(k, S, part, srgb) {
  const n = k + part; if (texs.has(n)) return texs.get(n);
  const full = floorCache.get(k + '|' + S), low = full || floorCache.get(k + '|512') || drawKey(k, 128), t = canvasTex(low[part], srgb); texs.set(n, t);
  if (!full) request(k, S).then((o) => { t.dispose(); t.image = o[part]; t.needsUpdate = true; for (const f of listeners) f(t); }); // 크기가 달라지므로 GPU 쪽은 새로 잡는다
  return t;
}
export const wallTexture = (id) => lazy(wallKey(id), wallS(id), 'col', true), wallBump = (id) => lazy(wallKey(id), wallS(id), 'h', false);
export const floorTexture = (id) => lazy('f:' + id, FLOOR_S, 'col', true), floorBump = (id) => lazy('f:' + id, FLOOR_S, 'h', false);
// 창밖: 잔디 바닥 무늬와 하늘·먼 나무가 그려진 둥근 배경
export const lawnTexture = () => texOf('lawn', () => (floorCache.get('lawn|512') || drawKey('lawn', 512)).col, true);
export function skyTexture() { const o = floorCache.get('sky|0') || drawKey('sky', 0); floorCache.set('sky|0', o); const t = new THREE.CanvasTexture(o.col); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; }
