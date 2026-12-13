// 농구장: 회색 바닥 + 흰 라인, 철조망 펜스(사이로 안이 보임), 양쪽 골대, 펜스 앞(서쪽 길) 흰 발판 2개.
// 길이 방향이 남북(z). 1v1 은 북쪽 반 코트에서 한다.
import * as THREE from 'three';
import { mk, lit, at } from './gfx.js';
import { chainFence, makePads, courtSign, courtFloor } from './courtkit.js';
import { SDX } from './layout.js';

const CX = 55 + SDX, CZ = -34;
export const COURT = {
  x: CX, z: CZ, w: 9.5, l: 15,                       // 라인 안쪽 코트
  fence: { x0: CX - 5.4, x1: CX + 5.4, z0: CZ - 8.3, z1: CZ + 8.3 },
  rimY: 2.9, rimR: 0.42, bbZ: -0.62, // 림 반지름(공 지름 0.52m 가 들어가게), 백보드 앞면(골대 중심에서 뒤로)
  hoopN: { x: CX, z: CZ - 6 }, hoopS: { x: CX, z: CZ + 6 },
  arc: 4.6,                                         // 3점 라인 반지름(골대 중심에서)
  half: { x0: CX - 4.4, x1: CX + 4.4, z0: CZ - 7.2, z1: CZ - 0.2 }, // 1v1 에서 선수가 있을 수 있는 곳
  pads: [{ x: CX - 7.6, z: CZ - 2.1, color: '#cc0000' }, { x: CX - 7.6, z: CZ + 2.1, color: '#0b5394' }],
  padR: 0.8,
  check: { off: { x: CX, z: CZ - 0.7, ry: Math.PI }, def: { x: CX, z: CZ - 3.1, ry: 0 } },
  practice: { x: CX, z: CZ - 1.6, ry: Math.PI },
  exit: { x: CX - 4.05, z: CZ - 3.7 }, // 서쪽 펜스 문 앞(경기 중 설 수 있는 곳 안)
};

export function buildCourt(statics) {
  const C = COURT, F = C.fence, add = (o) => (statics.add(o), o);
  courtFloor(add, F, (g, X, Z, PX) => {
    g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, 9999, 9999);
    g.fillStyle = '#666666'; g.fillRect(X(C.x - C.w / 2), Z(C.z - C.l / 2), C.w * PX, C.l * PX);
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 0.07 * PX;
    g.strokeRect(X(C.x - C.w / 2), Z(C.z - C.l / 2), C.w * PX, C.l * PX);
    g.beginPath(); g.moveTo(X(C.x - C.w / 2), Z(C.z)); g.lineTo(X(C.x + C.w / 2), Z(C.z)); g.stroke();
    g.beginPath(); g.arc(X(C.x), Z(C.z), 1.5 * PX, 0, Math.PI * 2); g.stroke();
    for (const [h, s] of [[C.hoopN, 1], [C.hoopS, -1]]) {
      const base = C.z - (s * C.l) / 2;
      g.strokeRect(X(h.x - 1.6), s > 0 ? Z(base) : Z(base - 4.6), 3.2 * PX, 4.6 * PX);            // 페인트
      g.beginPath(); g.arc(X(h.x), Z(base + s * 4.6), 1.5 * PX, 0, Math.PI * 2); g.stroke();        // 자유투 원
      const cx = 4.25, dz = Math.sqrt(C.arc * C.arc - cx * cx);                                    // 3점: 코너 직선 + 호
      g.beginPath(); g.moveTo(X(h.x - cx), Z(base)); g.lineTo(X(h.x - cx), Z(h.z + s * dz));
      const a0 = Math.atan2(s * dz, -cx), a1 = Math.atan2(s * dz, cx);
      g.arc(X(h.x), Z(h.z), C.arc * PX, a0, a1, s > 0); g.lineTo(X(h.x + cx), Z(base)); g.stroke();
    }
  });

  // 골대: 흰 기둥 + 흰 백보드 + 파란 림 + 흰 그물
  const rims = [], white = lit('#f3f3f3', { flat: false, rough: 0.5 });
  for (const [h, s] of [[C.hoopN, 1], [C.hoopS, -1]]) {
    const grp = new THREE.Group(); grp.position.set(h.x, 0, h.z); grp.rotation.y = s > 0 ? 0 : Math.PI; add(grp);
    grp.add(at(mk(new THREE.BoxGeometry(0.22, C.rimY + 0.9, 0.22), white), 0, (C.rimY + 0.9) / 2, C.bbZ - 1.03));
    grp.add(at(mk(new THREE.BoxGeometry(0.12, 0.12, 1.1), white), 0, C.rimY + 0.75, C.bbZ - 0.53));
    grp.add(at(mk(new THREE.BoxGeometry(1.8, 1.2, 0.06), white), 0, C.rimY + 0.5, C.bbZ - 0.03));
    // 슈팅 사각형(가로 59cm·세로 45cm, 아래 변이 림 15cm 위): 굵기 5cm 의 막대 4개
    const blue = lit('#0b5394'), sqW = 0.8, sqH = 0.55, ln = 0.05, sqY = C.rimY + 0.15 + sqH / 2;
    for (const [w, h, x, y] of [[sqW, ln, 0, sqY - sqH / 2 + ln / 2], [sqW, ln, 0, sqY + sqH / 2 - ln / 2], [ln, sqH, -sqW / 2 + ln / 2, sqY], [ln, sqH, sqW / 2 - ln / 2, sqY]]) grp.add(at(mk(new THREE.BoxGeometry(w, h, 0.012), blue), x, y, C.bbZ + 0.006));
    grp.add(at(mk(new THREE.BoxGeometry(0.12, 0.05, 0.24), '#0b5394'), 0, C.rimY - 0.01, C.bbZ + 0.1)); // 림 받침(백보드와 림을 잇는다)
    const rim = mk(new THREE.TorusGeometry(C.rimR, 0.03, 8, 36), '#0b5394', { flat: false }); rim.rotation.x = Math.PI / 2; grp.add(at(rim, 0, C.rimY, 0));
    const net = new THREE.Mesh(new THREE.CylinderGeometry(C.rimR, C.rimR * 0.66, 0.6, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.85 }));
    net.name = 'live-net'; grp.add(at(net, 0, C.rimY - 0.31, 0)); rims.push({ net, s });
  }
  const doors = chainFence(add, F, 3.2, undefined, [{ side: 'w', at: C.exit.z, w: 1.3 }]);
  const pads = makePads(statics.parent, C.pads);
  const colliders = [];
  courtSign(add, C.pads[0].x - 1.7, F.z0 + 0.6, 'Basketball', '1v1', colliders);
  return { pads, rims, colliders, doors };
}

export const insideFence = (x, z, m = 0) => x > COURT.fence.x0 - m && x < COURT.fence.x1 + m && z > COURT.fence.z0 - m && z < COURT.fence.z1 + m;
