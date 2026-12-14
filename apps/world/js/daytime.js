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
const KF = [
  [0, '#08102a', '#16244a', '#2a3a62', '#1e2a46', '#5a6fa8', '#1e3320', 0.55, '#9fb2ff', 0.85, 1.05],
  [4.8, '#08102a', '#16244a', '#2a3a62', '#1e2a46', '#5a6fa8', '#1e3320', 0.55, '#9fb2ff', 0.85, 1.05],
  [5.6, '#2c3f78', '#b77a8c', '#f2b48c', '#a8909a', '#c6b0c8', '#3a3a32', 0.5, '#ffae78', 1.2, 0.95],
  [6.8, '#5a95d2', '#a8cde8', '#e8eef0', '#c6d8e4', '#e4f0ff', '#3e5a2e', 0.9, '#ffe0b0', 3.3, 1.0],
  [12, '#4f8fd0', '#9cc8ea', '#dcebf2', '#c9dce8', '#e4f0ff', '#3e5a2e', 0.95, '#ffe6be', 3.9, 1.0],
  [16.8, '#4d89c8', '#a3c9e4', '#e6ebe6', '#cdd9e0', '#eef0f4', '#44582e', 0.92, '#ffdcaa', 3.5, 1.0],
  [18.3, '#3a5a9a', '#e39a6c', '#ffcf8c', '#ddb28e', '#f0c8a8', '#4a3a2a', 0.68, '#ff9a50', 2.1, 1.0],
  [19.2, '#141c3e', '#4a3e6a', '#a86a6a', '#3a3550', '#5f68a0', '#1e2a20', 0.6, '#a8b0ff', 0.85, 1.03],
  [20.2, '#08102a', '#16244a', '#2a3a62', '#1e2a46', '#5a6fa8', '#1e3320', 0.55, '#9fb2ff', 0.85, 1.05],
  [24, '#08102a', '#16244a', '#2a3a62', '#1e2a46', '#5a6fa8', '#1e3320', 0.55, '#9fb2ff', 0.85, 1.05],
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
