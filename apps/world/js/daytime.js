// 시간: 모두에게 같은 시계(Date.now() 기준). 실제 1분 = 공원 1시간, 하루 24분.
// 6시 해 뜸 → 12시 한낮 → 18~19시 노을 → 밤(달·별·가스등·켜진 창) → 5~6시 새벽.
// ?t=21 처럼 시각을 고정할 수 있다(테스트·스크린샷).
import * as THREE from 'three';

const FIXED = (() => { const m = /[?&]t=([\d.]+)/.exec(location.search); return m ? +m[1] % 24 : null; })();
let OVERRIDE = null; // 로비 동안 밤으로 고정(lobby.js)
export const setHour = (h) => { OVERRIDE = h; };
export const hourAt = (ms = Date.now()) => (OVERRIDE ?? FIXED ?? (ms / 60000) % 24);

// 지금 상태: h 시각, night 0(낮)~1(밤), lamp 0~1(불 켜짐), sunUp 해가 떠 있는지
export const NOW = { h: 12, night: 0, lamp: 0, sunUp: true };

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function nightAt(h) { return 1 - Math.min(ss(4.9, 6.4, h), 1 - ss(18.2, 19.8, h)); }

// 하늘·빛 키프레임: [시각, 하늘 위·가운데·아래, 안개, 반구광 하늘·땅·세기, 해(달)빛 색·세기, 노출]
// 값은 Games Village(village.ts 의 해 2.35·반구광 1.95·하늘 #4f9fe0 → #cfeaf6)에서 출발. 톤 매핑을 쓰지 않으므로(gfx.js) 여기 색이 그대로 보인다
const KF = [
  [0, '#16224c', '#2b3c78', '#4a5f9c', '#3b4f86', '#a9baf0', '#5b6a86', 1.2, '#b9c6ff', 0.95, 1],
  [4.8, '#16224c', '#2b3c78', '#4a5f9c', '#3b4f86', '#a9baf0', '#5b6a86', 1.2, '#b9c6ff', 0.95, 1],
  [5.6, '#4a5f9e', '#c99aa8', '#f7c8a4', '#d3aeb0', '#e6d2e0', '#9a8f86', 1.35, '#ffb98a', 1.3, 1],
  [6.8, '#4f9fe0', '#9fd0ee', '#d9eef4', '#cfe6f2', '#e9f3ff', '#c3c29a', 1.85, '#ffe6c0', 2.1, 1],
  [12, '#4f9fe0', '#8fc9ee', '#cfeaf6', '#cbe6f3', '#e9f3ff', '#c3c29a', 1.95, '#fff3dc', 2.35, 1],
  [16.8, '#4f9bd8', '#a0cfe9', '#e0eeea', '#d6e6e8', '#eff1f2', '#c5bd94', 1.9, '#ffe7bf', 2.25, 1],
  [18.3, '#5a73b4', '#f0ab82', '#ffd79e', '#eec3a0', '#f6d4ba', '#a98f74', 1.5, '#ffb070', 1.7, 1],
  [19.2, '#283468', '#6a5c94', '#c08a90', '#5d5680', '#b0b2e0', '#6a6a80', 1.25, '#c0c4ff', 0.95, 1],
  [20.2, '#16224c', '#2b3c78', '#4a5f9c', '#3b4f86', '#a9baf0', '#5b6a86', 1.2, '#b9c6ff', 0.95, 1],
  [24, '#16224c', '#2b3c78', '#4a5f9c', '#3b4f86', '#a9baf0', '#5b6a86', 1.2, '#b9c6ff', 0.95, 1],
].map((k) => k.map((v) => (typeof v === 'string' ? new THREE.Color(v) : v)));

const out = { top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color(), hSky: new THREE.Color(), hGnd: new THREE.Color(), hI: 1, lCol: new THREE.Color(), lI: 1, exp: 1, dir: new THREE.Vector3(), moon: false, night: 0 };
// 해(낮)·달(밤)이 하늘을 도는 방향. 정오에 예전 해 방향(남서쪽 위)과 비슷하다
function orbit(u, v) { // u: 0(뜸)~1(짐)
  const a = Math.PI * Math.min(1, Math.max(0, u)), el = Math.max(0.12, Math.sin(a));
  return v.set(-Math.cos(a) * 0.9, el * 0.85, 0.35 + 0.35 * Math.sin(a)).normalize();
}
export function skyAt(h) {
  let i = 0; while (i < KF.length - 2 && h >= KF[i + 1][0]) i++;
  const A = KF[i], B = KF[i + 1], t = (h - A[0]) / (B[0] - A[0] || 1);
  const c = (k, o) => o.copy(A[k]).lerp(B[k], t), n = (k) => A[k] + (B[k] - A[k]) * t;
  c(1, out.top); c(2, out.mid); c(3, out.bot); c(4, out.fog); c(5, out.hSky); c(6, out.hGnd); out.hI = n(7); c(8, out.lCol); out.lI = n(9); out.exp = n(10);
  out.moon = h < 5.5 || h >= 18.9;
  orbit(out.moon ? (((h - 18.9 + 24) % 24) / 10.6) : (h - 5.5) / 13.4, out.dir);
  out.night = nightAt(h);
  return out;
}
// 매 프레임: NOW 갱신
export function tick() {
  const h = hourAt();
  NOW.h = h; NOW.night = nightAt(h); NOW.lamp = ss(0.3, 0.7, NOW.night); NOW.sunUp = h >= 5.5 && h < 18.9;
  return NOW;
}
