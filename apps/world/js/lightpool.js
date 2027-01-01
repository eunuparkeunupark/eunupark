// 실제 PointLight 를 한곳에서 나눠 쓴다(가스등·조명탑·도서관·레스토랑).
// PointLight 는 장면에 있기만 해도 모든 MeshStandard 픽셀마다 계산되므로(세기 0 이어도) 개수가 곧 비용이다.
// 그래서 품질 단계마다 정한 개수(Q.lights)만 처음에 만들어 두고, 모듈들이 낸 후보 중 카메라에 가까운(세기로 가중) 것을 골라
// 자리·색·세기·거리만 옮긴다. 개수가 바뀌지 않으니 셰이더도 다시 컴파일되지 않는다.
import * as THREE from 'three';
import { Q } from './quality.js';

const N = Q.lights | 0, K = 0.42; // 톤 매핑이 없으니(gfx.js) 빛을 약하게: 세면 색이 하얗게 날아간다
const lights = [];
const cands = new Map(); // key → { x, y, z, color, i, d, decay, w }
let scene = null;

export function initLights(sc) {
  scene = sc;
  for (let i = 0; i < N; i++) { const l = new THREE.PointLight('#ffffff', 0, 20, 1.5); l.position.set(0, -50, 0); sc.add(l); lights.push(l); }
}
// 후보 내기: 세기 0 이하면 뺀다. w = 우선 가중(1 기본, 실내처럼 꼭 켜야 하는 빛은 크게)
export function offer(key, x, y, z, color, intensity, distance, decay = 1.5, w = 1) {
  if (!(intensity > 0)) { cands.delete(key); return; }
  const c = cands.get(key) || {}; c.x = x; c.y = y; c.z = z; c.color = color; c.i = intensity; c.d = distance; c.decay = decay; c.w = w; cands.set(key, c);
}
export function withdraw(prefix) { for (const k of cands.keys()) if (k.startsWith(prefix)) cands.delete(k); }

const col = new THREE.Color(), list = [];
export function updateLights(cam) {
  if (!N) return;
  list.length = 0;
  for (const c of cands.values()) { const dd = Math.hypot(c.x - cam.x, c.z - cam.z); if (dd < c.d + 25) { c.s = dd / c.w - c.d * 0.3; list.push(c); } }
  list.sort((a, b) => a.s - b.s);
  for (let i = 0; i < N; i++) {
    const l = lights[i], c = list[i];
    if (!c) { if (l.intensity) l.intensity = 0; continue; }
    l.position.set(c.x, c.y, c.z); l.intensity = c.i * K; l.distance = c.d; l.decay = c.decay;
    if (l.userData.c !== c.color) { l.userData.c = c.color; l.color.copy(col.set(c.color)); }
  }
}
