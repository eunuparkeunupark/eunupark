// 농구장: 회색 바닥 + 흰 라인, 철조망 펜스(사이로 안이 보임), 양쪽 골대, 펜스 앞(길 쪽) 흰 발판 2개.
// 길이 방향이 남북(z)이라 긴 옆면이 서쪽 길을 본다. 1v1 은 북쪽 반 코트에서 한다.
import * as THREE from 'three';
import { mk, flat, at, roundedBox, textTexture } from './gfx.js';

export const COURT = {
  x: 48, z: -10.5, w: 9.5, l: 15,                 // 라인 안쪽 코트
  fence: { x0: 42.6, x1: 53.4, z0: -18.8, z1: -2.2 },
  rimY: 2.9, rimR: 0.24,
  hoopN: { x: 48, z: -16.5 }, hoopS: { x: 48, z: -4.5 },
  arc: 4.6,                                         // 3점 라인 반지름(골대 중심에서)
  half: { x0: 43.6, x1: 52.4, z0: -17.7, z1: -10.7 }, // 1v1 에서 선수가 있을 수 있는 곳
  pads: [{ x: 41.2, z: -12.6, color: '#cc0000' }, { x: 41.2, z: -8.4, color: '#0b5394' }],
  padR: 0.8,
  check: { off: { x: 48, z: -11.2, ry: Math.PI }, def: { x: 48, z: -13.6, ry: 0 } },
};

export function buildCourt(scene) {
  const C = COURT, F = C.fence, add = (o) => (scene.add(o), o);
  // 바닥(펜스 안 전체) — 라인은 캔버스로
  const W = F.x1 - F.x0, L = F.z1 - F.z0, PX = 48;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * PX); cv.height = Math.round(L * PX);
  const g = cv.getContext('2d');
  g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, cv.width, cv.height);
  const X = (x) => (x - F.x0) * PX, Z = (z) => (z - F.z0) * PX; // 캔버스 위 = 북쪽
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
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), flat(0xffffff, { map: tex, depthWrite: false, depthTest: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.set((F.x0 + F.x1) / 2, 0.02, (F.z0 + F.z1) / 2); floor.renderOrder = -7; add(floor);

  // 골대: 흰 기둥 + 흰 백보드 + 파란 림 + 흰 그물
  const rims = [];
  for (const [h, s] of [[C.hoopN, 1], [C.hoopS, -1]]) {
    const grp = new THREE.Group(); grp.position.set(h.x, 0, h.z); grp.rotation.y = s > 0 ? 0 : Math.PI; add(grp);
    grp.add(at(mk(new THREE.BoxGeometry(0.22, C.rimY + 0.9, 0.22), 0xf3f3f3), 0, (C.rimY + 0.9) / 2, -1.45));
    grp.add(at(mk(new THREE.BoxGeometry(0.12, 0.12, 1.1), 0xf3f3f3), 0, C.rimY + 0.75, -0.95));
    const board = mk(new THREE.BoxGeometry(1.8, 1.1, 0.06), 0xf3f3f3); grp.add(at(board, 0, C.rimY + 0.45, -0.42));
    const sqLine = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.3, 4, 1), flat(0x0b5394)); sqLine.rotation.z = Math.PI / 4; sqLine.scale.set(1.15, 0.85, 1); grp.add(at(sqLine, 0, C.rimY + 0.27, -0.385));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(C.rimR, 0.025, 8, 28), flat(0x0b5394)); rim.rotation.x = Math.PI / 2; grp.add(at(rim, 0, C.rimY, 0));
    const net = new THREE.Mesh(new THREE.CylinderGeometry(C.rimR, C.rimR * 0.62, 0.42, 14, 1, true), flat(0xffffff, { wireframe: true, transparent: true, opacity: 0.85 }));
    grp.add(at(net, 0, C.rimY - 0.22, 0)); rims.push({ net, s });
  }

  // 철조망: 다이아몬드 무늬(알파 컷) + 진회색 기둥·위 난간
  const lc = document.createElement('canvas'); lc.width = lc.height = 64;
  const lx = lc.getContext('2d'); lx.strokeStyle = '#3a3a3a'; lx.lineWidth = 5;
  lx.beginPath(); lx.moveTo(0, 0); lx.lineTo(64, 64); lx.moveTo(64, 0); lx.lineTo(0, 64); lx.stroke();
  const ltex = new THREE.CanvasTexture(lc); ltex.wrapS = ltex.wrapT = THREE.RepeatWrapping;
  const H = 3.2;
  const side = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), t = ltex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.35, H / 0.35);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
    m.position.set((x0 + x1) / 2, H / 2, (z0 + z1) / 2); m.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); add(m);
    const rail = mk(new THREE.CylinderGeometry(0.05, 0.05, len, 8), 0x434343, false); rail.rotation.z = Math.PI / 2; rail.rotation.y = m.rotation.y;
    rail.position.set(m.position.x, H, m.position.z); add(rail);
    const n = Math.ceil(len / 2.7);
    for (let i = 0; i <= n; i++) { const u = i / n; add(at(mk(new THREE.CylinderGeometry(0.07, 0.07, H, 8), 0x434343), x0 + (x1 - x0) * u, H / 2, z0 + (z1 - z0) * u)); }
  };
  side(F.x0, F.z0, F.x1, F.z0); side(F.x1, F.z0, F.x1, F.z1); side(F.x1, F.z1, F.x0, F.z1); side(F.x0, F.z1, F.x0, F.z0);

  // 발판: 흰 둥근 사각형 + 테두리(서 있으면 초록)
  const pads = C.pads.map((p) => {
    const grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); add(grp);
    const ring = mk(roundedBox(1.7, 1.7, 0.1, 0.3), 0xffffff); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; grp.add(ring);
    const top = new THREE.Mesh(roundedBox(1.25, 1.25, 0.1, 0.2), flat(0xffffff)); top.rotation.x = -Math.PI / 2; top.position.y = 0.065; grp.add(top);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), flat(new THREE.Color(p.color))); dot.rotation.x = -Math.PI / 2; dot.position.set(-0.42, 0.12, -0.42); grp.add(dot);
    return { ...p, ring, set(on) { ring.material.color.set(on ? 0x6aa84f : 0xffffff); } };
  });

  // 입구 표지판
  const sg = new THREE.Group(); sg.position.set(40.4, 0, -14.4); sg.rotation.y = -Math.PI / 2; add(sg);
  sg.add(at(mk(new THREE.BoxGeometry(0.14, 1.6, 0.14), 0x603f24), 0, 0.8, 0));
  const stex = textTexture([{ t: 'Basketball', size: 70 }, { t: '1v1', size: 44, font: 600 }], { bg: '#cc0000' });
  sg.add(at(mk(new THREE.BoxGeometry(2.4, 1.2, 0.08), 0xcc0000), 0, 2.1, 0));
  for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.1), flat(0xffffff, { map: stex })); f.position.set(0, 2.1, s * 0.045); if (s < 0) f.rotation.y = Math.PI; sg.add(f); }

  return { pads, rims, colliders: [{ x: 40.4, z: -14.4, r: 0.3 }] };
}

// 펜스: 안팎을 넘나들지 못하게(1v1 할 때만 순간이동으로 들어간다)
export const insideFence = (x, z, m = 0) => x > COURT.fence.x0 - m && x < COURT.fence.x1 + m && z > COURT.fence.z0 - m && z < COURT.fence.z1 + m;
