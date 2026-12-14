// 사람 얼굴 아이콘(미니맵·왼쪽 위 접속자 목록·파티 칸 공용): 그 사람의 실제 3D 캐릭터(avatar.js 의 makeAvatar)를
// 작은 오프스크린 렌더러로 앞에서 찍은 머리 사진. 흰 얼굴·검은 점 눈·머리 모양·머리색·수염·안경이 게임 그대로.
// look 마다 한 번 찍어 캐시(받는 머리 lib:* 는 파일을 먼저 받고 찍음), 한 프레임에 한 장씩. 찍기 전에는 흰 얼굴 + 검은 눈.
// 테두리(ring): 보통 겉옷 색, 나는 흰색, 파티원은 초록.
import * as THREE from 'three';
import { decode, defaultLook, topColor, HAIRS } from './look.js';
import { makeAvatar } from './avatar.js';
import { loadLib } from './hair.js';

export const PARTY_RING = '#2ecc71';
const PX = 128, MAX = 200;

let R = null, sc = null, cam = null, failed = false;
function setup() {
  if (R || failed) return !!R;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = PX;
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch { failed = true; return false; }
  R.setSize(PX, PX, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight('#ffffff', '#c9c2b8', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 2.2); dl.position.set(2, 4, 3); sc.add(dl);
  const fl = new THREE.DirectionalLight('#ffffff', 0.7); fl.position.set(-3, 1, -2); sc.add(fl);
  cam = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
  // 정면 약간 위에서 머리를 본다(머리·머리카락이 원을 채우고 아래에 어깨·깃이 조금)
  const t = new THREE.Vector3(0, 1.24, 0), dist = 1.85, el = 0.08;
  cam.position.set(t.x, t.y + Math.sin(el) * dist, t.z + Math.cos(el) * dist); cam.lookAt(t);
  return true;
}

const cache = new Map(), queue = [], listeners = new Set();
let busy = false;
export const faceicon = { version: 0, onReady(fn) { listeners.add(fn); return () => listeners.delete(fn); } };

const keyOf = (look, uid) => (decode(look) ? look : 'u:' + (uid || ''));
const lookOf = (look, uid) => decode(look) || defaultLook(uid || '');

async function shoot(key, L) {
  const hk = HAIRS[L.hs]?.k || '';
  if (hk.startsWith('lib:')) { try { await loadLib(hk.slice(4)); } catch { /* 없으면 머리 없이 */ } }
  const av = makeAvatar({ seed: 'icon', look: L });
  const st = { moving: false, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 };
  av.update(0.016, st); av.update(0.5, st);
  av.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  sc.add(av.g); av.g.updateMatrixWorld(true);
  R.render(sc, cam);
  const out = document.createElement('canvas'); out.width = out.height = PX;
  out.getContext('2d').drawImage(R.domElement, 0, 0);
  sc.remove(av.g); av.g.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); }); av.label.remove();
  if (cache.size >= MAX) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  faceicon.version++;
  for (const fn of listeners) { try { fn(); } catch { /* 무시 */ } }
}
function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const [key, L] = queue.shift();
  requestAnimationFrame(() => {
    shoot(key, L).catch(() => cache.set(key, null)).finally(() => { busy = false; pump(); });
  });
}
// 찍어 둔 머리 사진(없으면 null, 찍기를 줄 세움)
function headImg(look, uid) {
  const key = keyOf(look, uid);
  if (cache.has(key)) return cache.get(key);
  if (!setup()) return null;
  if (!queue.some((q) => q[0] === key)) { queue.push([key, lookOf(look, uid)]); pump(); }
  return null;
}

// ctx 의 (x, y) 를 가운데로, 바깥 반지름 size(px). opts.ring 테두리 색(없으면 겉옷 색, false 면 없음), opts.ringW 굵기(px)
export function drawHead(ctx, x, y, size, look, uid, opts = {}) {
  const L = lookOf(look, uid), ring = opts.ring === false ? '' : (opts.ring || topColor(L));
  const rw = ring ? (opts.ringW || Math.max(1.5, size * 0.14)) : 0, r = size - rw;
  if (ring) { ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill(); }
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#e4e9ee'; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  const img = headImg(look, uid);
  if (img) ctx.drawImage(img, x - r, y - r, 2 * r, 2 * r);
  else { // 찍기 전: 흰 얼굴 + 검은 점 눈
    ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.78, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.fillStyle = '#111'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.28, y + r * 0.05, Math.max(1, r * 0.1), 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  return topColor(L);
}
// 캔버스 하나를 통째로 아이콘으로(접속자 목록). 캔버스 크기 = CSS 크기 × dpr
export function paintHead(cv, look, uid, opts = {}) {
  const css = opts.css || cv.clientWidth || 22, dpr = Math.min(2, devicePixelRatio || 1), n = Math.round(css * dpr);
  if (cv.width !== n) { cv.width = cv.height = n; }
  const c = cv.getContext('2d'); c.clearRect(0, 0, n, n);
  return drawHead(c, n / 2, n / 2, n / 2, look, uid, { ...opts, ringW: (opts.ringW || 2) * dpr });
}
