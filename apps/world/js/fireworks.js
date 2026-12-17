// 밤 폭죽(남쪽 놀이공원 맨 끝 울타리 밖 발사대 셋, 세계 좌표): 공원 밤(NOW.lamp > 0.6)에만, Date.now() 로만 정해져 모두가 같은 폭죽을 본다.
// 0.7초 칸마다 해시로 쏠지·어떤 모양인지 정함(국화·링·하트·야자·버드나무·크로세트·스트로브), 21시·0시 첫 30초는 피날레.
// 그리기: THREE.Points 하나(PC 6000·모바일 2000점, 가산, 정점 색). 터진 뒤 입자 위치는 시간식(공기 저항 + 중력)이라 상태가 없다.
// 카메라 far 밖이어도 보이게, 폭죽 구역이 멀면 점들을 카메라 쪽으로 같은 비율로 당기고(보이는 각은 그대로) 점 크기를 그만큼 줄인다.
// 소리는 거리/340 초 늦게 '펑'(sound.boom). out.flash 는 터질 때 잠깐 하늘을 밝히는 값(반구광 세기에 더함).
import * as THREE from 'three';
import { NOW } from './daytime.js';
import { LOW } from './rides.js';

const PADS = [[-40, 380], [0, 382], [40, 380]]; // 놀이공원 남쪽 울타리(z 370) 바로 밖
const SLOT = 700, RISE = 1.7, WIN = 8000;
const hash = (a, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
const PAL = [['#ff3b3b', '#ffd23b'], ['#3bb8ff', '#ffffff'], ['#b06bff', '#ff6bd6'], ['#5dff7a', '#fff36b'], ['#ffffff', '#ffd27a'], ['#ff8a3b', '#ff3b8a'], ['#6bf0ff', '#6b7bff']].map((p) => p.map((c) => new THREE.Color(c)));
const GOLD = new THREE.Color('#ffc46b');
const TYPES = ['peony', 'peony', 'ring', 'heart', 'palm', 'willow', 'crossette', 'strobe', 'chrys'];

function shellAt(k, finale) {
  const r = hash(k, 1); if (r > (finale ? 0.92 : 0.33)) return null;
  const tL = k * SLOT + hash(k, 2) * SLOT, pad = PADS[Math.floor(hash(k, 3) * 3)], type = TYPES[Math.floor(hash(k, 4) * TYPES.length)];
  const big = finale ? 1.15 : 1;
  return { k, tL, tB: tL + RISE * 1000, type, x: pad[0] + (hash(k, 5) - 0.5) * 30, z: pad[1] + (hash(k, 6) - 0.5) * 24, y: 80 + hash(k, 7) * 55, pal: PAL[Math.floor(hash(k, 8) * PAL.length)], v: (18 + hash(k, 9) * 10) * big, n: Math.floor((type === 'palm' ? 84 : type === 'crossette' ? 40 : type === 'heart' ? 90 : 140) * (LOW ? 0.5 : 1) * big), life: type === 'willow' ? 4.8 : type === 'palm' ? 3.4 : 2.6 };
}

export function buildFireworks(scene) {
  const N = LOW ? 2000 : 6000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ size: 1.6, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, sizeAttenuation: true });
  const pts = new THREE.Points(g, mat); pts.name = 'live-fireworks'; pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts);
  const out = { flash: 0 };
  const dir = new THREE.Vector3(), tmpC = new THREE.Color(), cam0 = new THREE.Vector3();
  let lastSnd = Date.now(), n = 0, sc = 1;
  const put = (px, py, pz, color, b) => { if (n >= N) return; const i = n * 3; pos[i] = cam0.x + (px - cam0.x) * sc; pos[i + 1] = cam0.y + (py - cam0.y) * sc; pos[i + 2] = cam0.z + (pz - cam0.z) * sc; col[i] = color.r * b; col[i + 1] = color.g * b; col[i + 2] = color.b * b; n++; };
  // 입자 i 의 터진 뒤 t 초 위치(공기 저항 k, 중력 gs)
  const fly = (s, t, dx, dy, dz, v, k, gs) => { const f = (1 - Math.exp(-k * t)) / k; return [s.x + dx * v * f, s.y + dy * v * f - 0.5 * 9.8 * gs * t * t, s.z + dz * v * f]; };
  const sphere = (s, i) => { const u = hash(s.k * 977 + i, 11) * 2 - 1, a = hash(s.k * 977 + i, 12) * Math.PI * 2, r = Math.sqrt(1 - u * u); return dir.set(r * Math.cos(a), u, r * Math.sin(a)); };
  out.update = (now, camera, snd) => {
    const cam = camera.position;
    n = 0; out.flash = 0;
    const night = NOW.lamp > 0.6;
    if (!night) { g.setDrawRange(0, 0); pts.visible = false; lastSnd = now; return; }
    pts.visible = true;
    const hf = NOW.h % 24, finale = (hf >= 21 && hf < 21.5) || hf < 0.5;
    // 폭죽 구역이 멀면 카메라 쪽으로 당김
    cam0.copy(cam); const D = Math.hypot(411 - cam.x, 110 - cam.y, 0 - cam.z), far = camera.far || 200;
    sc = Math.min(1, (far * 0.8) / Math.max(1, D + 60)); mat.size = 1.7 * sc * (LOW ? 1.3 : 1);
    for (let k = Math.floor((now - WIN) / SLOT); k <= Math.floor(now / SLOT); k++) {
      const s = shellAt(k, finale); if (!s || s.tL > now) continue;
      const tr = (now - s.tL) / 1000;
      if (now < s.tB) { // 올라가는 꼬리
        const u = tr / RISE, ease = 1 - (1 - u) * (1 - u), y = s.y * ease;
        for (let j = 0; j < 6; j++) put(s.x + Math.sin(j * 7) * 0.3 * j * 0.2, y - j * 1.4, s.z, GOLD, (1 - j / 6) * 0.9);
        continue;
      }
      const t = (now - s.tB) / 1000; if (t > s.life + 0.5) continue;
      out.flash += Math.max(0, 1 - t / 0.35) * 0.5;
      const fade = Math.max(0, 1 - t / s.life), b0 = Math.pow(fade, 1.4) * 1.3, c0 = s.pal[0], c1 = s.pal[1];
      if (t < 0.12) put(s.x, s.y, s.z, tmpC.setRGB(1, 1, 1), 3); // 터지는 순간 흰 섬광
      if (s.type === 'peony' || s.type === 'strobe' || s.type === 'chrys') {
        for (let i = 0; i < s.n; i++) {
          sphere(s, i); const [px, py, pz] = fly(s, t, dir.x, dir.y, dir.z, s.v, 1.3, 0.35);
          let b = b0; if (s.type === 'strobe' && t > 0.8) b *= hash(s.k * 31 + i, Math.floor(t * 18)) > 0.5 ? 1.4 : 0.05;
          const cc = i % 3 === 0 ? c1 : c0; put(px, py, pz, s.type === 'chrys' && t > 0.6 ? GOLD : cc, b);
          if (s.type === 'chrys' || i % 2 === 0) { const [qx, qy, qz] = fly(s, Math.max(0, t - 0.12), dir.x, dir.y, dir.z, s.v, 1.3, 0.35); put(qx, qy, qz, cc, b * 0.35); }
        }
      } else if (s.type === 'ring') {
        const tilt = hash(s.k, 13) * 1.2, ry = hash(s.k, 14) * Math.PI;
        for (let i = 0; i < s.n; i++) { const a = (i / s.n) * Math.PI * 2; dir.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ry); const [px, py, pz] = fly(s, t, dir.x, dir.y, dir.z, s.v, 1.3, 0.3); put(px, py, pz, i % 2 ? c0 : c1, b0); }
        for (let i = 0; i < 24; i++) { sphere(s, i); const [px, py, pz] = fly(s, t, dir.x, dir.y, dir.z, s.v * 0.3, 1.3, 0.3); put(px, py, pz, c1, b0 * 0.8); }
      } else if (s.type === 'heart') {
        for (let i = 0; i < s.n; i++) { const a = (i / s.n) * Math.PI * 2, hx = 16 * Math.pow(Math.sin(a), 3) / 17, hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17; const [px, py, pz] = fly(s, t, 0, hy, hx, s.v, 1.3, 0.25); put(px, py, pz, PAL[2][1], b0 * 1.1); }
      } else if (s.type === 'palm') {
        const arms = 7, per = Math.floor(s.n / arms);
        for (let a = 0; a < arms; a++) { const th = (a / arms) * Math.PI * 2 + hash(s.k, 15), el = 0.35 + hash(s.k * 7 + a, 16) * 0.4; for (let j = 0; j < per; j++) { const f = 0.45 + (j / per) * 0.6; dir.set(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el)); const [px, py, pz] = fly(s, t, dir.x, dir.y, dir.z, s.v * f * 1.1, 0.9, 0.6); put(px, py, pz, j % 4 ? GOLD : c0, b0 * (0.5 + f * 0.6)); } }
      } else if (s.type === 'willow') {
        for (let i = 0; i < s.n; i++) { sphere(s, i); const [px, py, pz] = fly(s, t, dir.x, dir.y, dir.z, s.v * 0.85, 2.2, 0.9); put(px, py, pz, GOLD, Math.pow(fade, 0.8) * 1.1); if (i % 2 === 0) { const [qx, qy, qz] = fly(s, Math.max(0, t - 0.3), dir.x, dir.y, dir.z, s.v * 0.85, 2.2, 0.9); put(qx, qy, qz, GOLD, Math.pow(fade, 0.8) * 0.4); } }
      } else if (s.type === 'crossette') {
        const T1 = 0.85;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, el = (hash(s.k * 3 + i, 17) - 0.3) * 0.8; dir.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
          const dx = dir.x, dy = dir.y, dz = dir.z;
          if (t < T1) { const [px, py, pz] = fly(s, t, dx, dy, dz, s.v, 1.1, 0.3); put(px, py, pz, c0, 1.4); continue; }
          const [bx, by, bz] = fly(s, T1, dx, dy, dz, s.v, 1.1, 0.3), s2 = { x: bx, y: by, z: bz };
          for (let j = 0; j < 5; j++) { const a2 = a + (j / 5) * Math.PI * 2; const ex = Math.cos(a2) * 0.7 + dx * 0.5, ey = Math.sin(a2) * 0.7 + dy * 0.5, ez = Math.sin(a2 + 1) * 0.5 + dz * 0.5; const [px, py, pz] = fly(s2, t - T1, ex, ey, ez, s.v * 0.55, 1.4, 0.35); put(px, py, pz, j % 2 ? c1 : c0, b0 * 1.2); }
        }
      }
      // 소리: 터진 뒤 거리/340 초
      const at = s.tB + (Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z) / 340) * 1000;
      if (snd && at > lastSnd && at <= now) snd.boom?.(s.x, s.y, s.z, s.type === 'willow' || s.type === 'palm' ? 1.2 : 1, s.type === 'strobe' || s.type === 'crossette' || s.type === 'willow');
    }
    // 쏘아 올리는 휘파람(가까우면)
    for (let k = Math.floor(lastSnd / SLOT); k <= Math.floor(now / SLOT); k++) { const s = shellAt(k, finale); if (s && s.tL > lastSnd && s.tL <= now && snd && Math.hypot(s.x - cam.x, s.z - cam.z) < 260) snd.whistle?.(s.x, 5, s.z); }
    lastSnd = now;
    for (let i = n; i < Math.min(N, n + 64); i++) pos[i * 3 + 1] = -1e4;
    g.setDrawRange(0, n); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    out.flash = Math.min(1.2, out.flash);
  };
  return out;
}
