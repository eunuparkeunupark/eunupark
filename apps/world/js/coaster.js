// 롤러코스터(놀이공원 둘레 전체)와 후룹라이드(남쪽 물길). 둘 다 닫힌 곡선 위를 Date.now() 시간표로 달린다(모두에게 같음).
// 속도는 높이로 정한다(리프트·역·물길 구간만 일정 속도). 탄 사람의 '위'는 중력 + 원심 가속(기울어 도는 느낌), 루프 안에서는 루프 가운데.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { NOW } from './daytime.js';
import { M, tex } from './bkit.js';
import { put, mats, rod, seatAnchor, rideSeat, bulbs, speedTable, posAt, LOW, fontTex } from './rides.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// 곡선을 ds 간격 점으로: 점·접선·위·옆(오른쪽) 배열
function sample(ctrl, ds) {
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
  const L = curve.getLength(), n = Math.round(L / ds), pts = curve.getSpacedPoints(n).slice(0, n);
  const T = pts.map((p, i) => pts[(i + 1) % n].clone().sub(pts[(i - 1 + n) % n]).normalize());
  return { curve, L, n, ds: L / n, pts, T };
}
// 위 벡터: g·위 + 원심 가속(수평), 루프는 가운데 쪽. 몇 번 이웃과 평균해 부드럽게
function frames(S, v, loop) {
  const { n, pts, T, ds } = S, up = [], acc = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const dT = T[(i + 1) % n].clone().sub(T[(i - 1 + n) % n]).divideScalar(2 * ds); // 곡률 벡터
    acc.copy(dT).multiplyScalar(v[i] * v[i]); acc.y = 0; if (acc.length() > 9.8 * 1.6) acc.setLength(9.8 * 1.6);
    let u = UP.clone().multiplyScalar(9.8).add(acc);
    if (loop) { const w = loop(pts[i]); if (w > 0) { const c = loop.c, d = V(0, c.y - pts[i].y, c.z - pts[i].z).normalize(); u.normalize().lerp(d, w); } }
    u.addScaledVector(T[i], -u.dot(T[i])).normalize(); up.push(u);
  }
  for (let k = 0; k < 4; k++) { const cp = up.map((u) => u.clone()); for (let i = 0; i < n; i++) { const a = cp[(i - 1 + n) % n], b = cp[(i + 1) % n]; up[i].add(a).add(b).addScaledVector(T[i], -up[i].dot(T[i])).normalize(); } }
  const R = up.map((u, i) => T[i].clone().cross(u).normalize()); // 오른쪽
  return { up, R };
}
// i(실수) 위치의 점·기저
const tmpM = new THREE.Matrix4();
function frameAt(S, F, f, outP, outQ) {
  const n = S.n, i0 = Math.floor(f), k = f - i0, a = ((i0 % n) + n) % n, b = (a + 1) % n;
  outP.copy(S.pts[a]).lerp(S.pts[b], k);
  const t = S.T[a].clone().lerp(S.T[b], k).normalize(), u = F.up[a].clone().lerp(F.up[b], k).normalize(), r = t.clone().cross(u).normalize(); u.copy(r).cross(t);
  tmpM.makeBasis(r.negate(), u, t); outQ.setFromRotationMatrix(tmpM); // 로컬 +x = 왼쪽(오른손 좌표), +y 위, +z 앞
  return outP;
}
// 두 곡선 리본(왼·오른 가장자리 점) → 삼각형 띠
function ribbon(L, R, closed = true, uScale = 1) {
  const n = L.length, pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) { pos.push(L[i].x, L[i].y, L[i].z, R[i].x, R[i].y, R[i].z); uv.push(0, i * uScale, 1, i * uScale); }
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 점 목록을 따라가는 관(열린 곡선 여러 토막 지원)
const tube = (pts, r, closed, seg = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0), pts.length * (closed ? 1 : 1), r, seg, closed);

// ──────────────── 롤러코스터 ────────────────
export function coaster(add, scene) {
  const m = mats();
  const LC = { y: 10.5, z: 20.5, r: 8 }; // 루프(동쪽, 북쪽으로 달림)
  const loopPts = []; for (let k = 1; k < 16; k++) { const f = k / 16, a = f * Math.PI * 2; loopPts.push(V(266 - 3 * f, LC.y - LC.r * Math.cos(a), LC.z - LC.r * Math.sin(a))); }
  const ctrl = [
    V(167, 0.6, -26), V(167, 0.6, -18), V(167, 0.7, -11), // 역 → 리프트 시작
    V(167, 3.5, -6), V(167, 9.6, 2), V(167, 15.7, 10), V(167, 21.8, 18), V(167, 27.2, 25.5), V(167, 29.6, 30.5), V(167.4, 30.4, 34), // 리프트
    V(168.8, 30, 37.5), V(171.5, 28.3, 41.5), V(175.5, 24.5, 45.5), V(181, 17.5, 49), V(187, 9.5, 51.2), V(193, 3.6, 52), V(199, 2.2, 52.2), // 첫 낙하(남서 모퉁이)
    V(205, 3.6, 52.2), V(211, 9.5, 52.2), V(217, 14.5, 52.2), V(222.5, 15.6, 52.2), V(228, 12.8, 52.2), V(234, 6, 52.2), V(240, 3, 52), V(247, 3.6, 51.2), // 언덕
    V(254, 4.6, 49.5), V(260, 5, 46), V(264.5, 4.6, 40.5), V(266, 3.6, 34), V(266, 2.6, 27.5), // 남동 모퉁이
    V(266, 2.5, LC.z), ...loopPts, V(263, 2.5, LC.z - 0.01), // 루프
    V(263, 2.7, 12), V(263.5, 5, 4), V(264.2, 10, -5), V(264.8, 13.4, -12), V(265, 12.6, -18.5), V(265, 8.5, -26), V(264.6, 4.6, -34), V(263.6, 4.4, -40), // 동쪽 언덕
    V(260.5, 5, -46), V(254.5, 5.8, -50), V(247, 6.4, -51.6), // 북동 모퉁이
    V(239, 10.5, -51.8), V(232, 18.5, -51.8), V(226.5, 24, -51.8), V(221.5, 25.4, -51.8), V(216.5, 23.6, -51.8), V(211, 16, -51.8), V(205, 7.5, -51.8), V(199, 3.4, -51.8), // 큰 스파이크 언덕
    V(192, 4.8, -51.6), V(185.5, 5, -50.8), V(179.5, 3.8, -48.6), V(174, 2.4, -45), V(170, 1.4, -40.5), V(167.6, 0.8, -35), // 북서 모퉁이 → 브레이크
  ];
  const S = sample(ctrl, 0.5), n = S.n, ds = S.ds;
  const inStation = (p) => p.x < 169 && p.z > -42 && p.z < -10.5 && p.y < 1.2;
  const inLift = (p, i) => p.x < 169.2 && p.z > -11 && p.z < 34.5 && i < n * 0.25;
  const nb = Math.round(24 / ds);
  const tab = speedTable(S.pts, ds, (i) => (inStation(S.pts[i]) && i < n * 0.5 ? 2.2 : inLift(S.pts[i], i) ? 3.2 : null), {
    vMin: 3, fric: 0.011, brake: (i, v) => (i > n - nb ? 2.2 + (v - 2.2) * Math.pow((n - i) / nb, 2) : null),
  });
  const loopW = (p) => (Math.abs(p.x - 264.5) < 2.4 && Math.abs(p.z - LC.z) < LC.r + 1.5 && p.y > 3 && Math.hypot(p.y - LC.y, p.z - LC.z) < LC.r + 1.5 ? 1 : 0); loopW.c = LC;
  const F = frames(S, tab.v, loopW);
  // 트랙: 레일 둘·가운데 등뼈·침목(인스턴스)
  const rails = [[], []], spine = [];
  for (let i = 0; i < n; i++) { const p = S.pts[i], u = F.up[i], r = F.R[i]; rails[0].push(p.clone().addScaledVector(r, -0.55)); rails[1].push(p.clone().addScaledVector(r, 0.55)); spine.push(p.clone().addScaledVector(u, -0.42)); }
  const trk = new THREE.Group(); add(trk);
  const railM = M('#cc0000', { rough: 0.35, metal: 0.5 }), spineM = M('#b30000', { rough: 0.45, metal: 0.35 });
  for (const r of rails) trk.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(r, true), n, 0.075, 6, true), railM));
  trk.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine, true), n, 0.2, 8, true), spineM));
  const step = LOW ? 4 : 2, nt = Math.floor(n / step);
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.1, 0.14), m.black, nt), q = new THREE.Quaternion(), P = V(0, 0, 0), mt = new THREE.Matrix4(), one = V(1, 1, 1);
  const braces = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), m.black, nt * 2);
  for (let k = 0; k < nt; k++) {
    const i = k * step; frameAt(S, F, i, P, q); P.addScaledVector(F.up[i], -0.12); mt.compose(P, q, one); ties.setMatrixAt(k, mt);
    for (const s of [0, 1]) { const b = S.pts[i].clone().addScaledVector(F.R[i], s ? 0.42 : -0.42).addScaledVector(F.up[i], -0.3); mt.compose(b, q, one); braces.setMatrixAt(k * 2 + s, mt); }
  }
  ties.castShadow = braces.castShadow = true; ties.receiveShadow = true; scene.add(ties, braces);
  // 기둥: 5m 마다 땅까지(뒤집힌 곳·역 빼고), 루프는 바깥 A자 다리
  const posts = [], colliders = [], rects = [];
  for (let i = 0; i < n; i += Math.round(5 / ds)) {
    const p = S.pts[i], u = F.up[i]; if (u.y < 0.55 || p.y < 1.6 || inStation(p) || loopW(p)) continue;
    if (p.x < 170 && Math.abs(p.z) < 5) continue; // 입구 길 위는 비움
    const top = p.y - 0.55; posts.push({ x: p.x - u.x * 0.6, z: p.z - u.z * 0.6, h: top, wide: top > 12 });
  }
  const postG = new THREE.CylinderGeometry(0.22, 0.28, 1, 10); postG.translate(0, 0.5, 0);
  const pm = new THREE.InstancedMesh(postG, M('#cc0000', { rough: 0.45, metal: 0.3 }), posts.length + 8);
  posts.forEach((s, k) => { mt.compose(V(s.x, 0, s.z), q.identity(), V(s.wide ? 1.4 : 1, s.h, s.wide ? 1.4 : 1)); pm.setMatrixAt(k, mt); colliders.push({ x: s.x, z: s.z, r: s.wide ? 0.4 : 0.3 }); });
  let pk = posts.length;
  for (const dz of [-6.5, 6.5]) { const a = V(270, 0, LC.z + dz), b = V(266.2, LC.y + LC.r - 0.2, LC.z); rod(trk, a, b, 0.32, M('#cc0000', { rough: 0.45, metal: 0.3 }), 10); colliders.push({ x: a.x, z: a.z, r: 0.4 }); }
  for (const dz of [-4, 4]) { const a = V(269, 0, LC.z + dz), b = V(265.6, 2.2, LC.z + dz * 0.6); rod(trk, a, b, 0.22, M('#cc0000', { rough: 0.45, metal: 0.3 }), 8); }
  pm.count = pk; pm.castShadow = true; scene.add(pm);
  // 낮은 트랙은 걸어서 못 지나간다(1.8m 아래)
  for (let i = 0; i < n; i += 3) { const p = S.pts[i]; if (p.y < 2.4 && !inStation(p)) colliders.push({ x: p.x, z: p.z, r: 0.9 }); }
  // 역: 검은 건물(트랙 서쪽 벽·지붕), 동쪽 플랫폼·출입문, 빨간 간판
  const st = new THREE.Group(); add(st);
  const blk = M('#141518', { rough: 0.6 }), stripe = M('#cc0000', { rough: 0.4 });
  st.add(put(mk(new THREE.BoxGeometry(0.4, 4.2, 30), blk), { position: V(164.6, 2.1, -26) }));
  st.add(put(mk(new THREE.BoxGeometry(9.6, 0.4, 31), blk), { position: V(168.6, 4.4, -26) }));
  st.add(put(mk(new THREE.BoxGeometry(9.7, 0.25, 31.1), stripe), { position: V(168.6, 4.15, -26) }));
  for (const z of [-41, -11]) st.add(put(mk(new THREE.BoxGeometry(9.6, 1.3, 0.4), blk), { position: V(168.6, 3.6, z) }));
  for (const z of [-40.5, -33, -26, -19, -11.5]) { st.add(put(mk(new THREE.BoxGeometry(0.3, 4.2, 0.3), blk), { position: V(173.2, 2.1, z) })); colliders.push({ x: 173.2, z, r: 0.25 }); }
  st.add(put(mk(new THREE.BoxGeometry(4.6, 0.1, 30), M('#5b5f66', { rough: 0.7 })), { position: V(170.9, 0.05, -26) }));
  st.add(put(mk(new THREE.BoxGeometry(0.12, 0.05, 30), M('#f1c232', { rough: 0.5 })), { position: V(168.7, 0.11, -26) })); // 노란 안전선
  for (let z = -38; z <= -14; z += 2.6) st.add(put(mk(new THREE.BoxGeometry(0.06, 1, 1.0), M('#9aa1a7', { metal: 0.8, rough: 0.3 })), { position: V(169.3, 0.8, z) })); // 출입 게이트
  const sign = fontTex(1024, 256, (x, w, h) => { x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '700 150px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EP COASTER', w / 2, h / 2 + 8); });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.15 })); sg.position.set(173.45, 5.4, -26); sg.rotation.y = Math.PI / 2; st.add(sg);
  rects.push({ x0: 164.2, x1: 168.9, z0: -42, z1: -10.5 });
  // 열차: 5량 × 2자리
  const cars = [], seats = [], CAR = 2.55, NC = 5;
  const bodyM = M('#cc0000', { rough: 0.3, metal: 0.4 }), trimM = M('#f1c232', { rough: 0.3, metal: 0.7 }), wheelM = M('#2a2a2a', { metal: 0.6, rough: 0.4 });
  for (let c = 0; c < NC; c++) {
    const g = new THREE.Group(); g.name = 'live-car'; scene.add(g);
    const tubShape = new THREE.Shape(); tubShape.moveTo(-0.95, 0); tubShape.lineTo(0.95, 0); tubShape.lineTo(1.0, 0.55); tubShape.lineTo(-1.0, 0.55); tubShape.closePath();
    const body = mk(new THREE.ExtrudeGeometry(tubShape, { depth: 2.1, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3 }), bodyM); body.position.set(0, 0.18, -1.05); g.add(body);
    g.add(put(mk(new THREE.BoxGeometry(2.15, 0.08, 2.3), trimM), { position: V(0, 0.76, 0) }));
    if (c === 0) { const nose = mk(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bodyM); nose.scale.set(1.02, 0.6, 0.9); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.5, 1.15); g.add(nose); for (const sx of [-0.5, 0.5]) { const hl = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: '#fff6d0', toneMapped: false })); hl.position.set(sx, 0.55, 2.03); g.add(hl); } }
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.8, 0.8]) { const w = mk(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), wheelM); w.rotation.z = Math.PI / 2; w.position.set(sx, 0.02, sz); g.add(w); }
    for (const sx of [-0.45, 0.45]) {
      const sgp = new THREE.Group(); sgp.position.set(sx, 0.78, -0.2); g.add(sgp); rideSeat(sgp, m, { bar: true, foot: false, back: 0.8 });
      seats.push(seatAnchor(g, sx, 0.78, -0.18, 0));
    }
    cars.push(g);
  }
  const D = 24, T = D + tab.total, BOARD = D - 3;
  const sAt = (now) => { const c = (now / 1000) % T; return c < D ? 0 : posAt(tab, c - D); };
  const tq = new THREE.Quaternion();
  let lastI = 0, rumble = null;
  const out = {
    id: 'co', name: '롤러코스터', seats, center: { x: 171, z: -26 }, T, D, colliders, rects, S, tab,
    pose(now) {
      const f = sAt(now);
      cars.forEach((g, c) => { frameAt(S, F, f - c * CAR / ds, g.position, tq); g.quaternion.copy(tq); });
    },
    update(now, dt, cam, snd, rider) {
      const f = sAt(now), i = Math.floor(f);
      // 리프트 딸깍딸깍(근처), 탄 사람은 덜컹 소리
      if (snd) {
        const p = S.pts[i % n], d = cam.distanceTo(p);
        if (inLift(p, i) && Math.floor(f / 2) !== Math.floor(lastI / 2) && d < 60) snd.chain?.(p.x, p.y, p.z, 2.2);
        if (snd.rumble) { rumble ||= snd.rumble(); const v = (now / 1000) % T < D ? 0 : tab.v[i % n]; rumble.set(p.x, p.y, p.z, rider ? Math.min(1, v / 18) : d < 80 ? Math.min(0.6, v / 25) : 0); }
      }
      lastI = f;
    },
    board(now, taken) { if ((now / 1000) % T > BOARD) return { msg: '열차가 출발했어요. 다음 열차를 기다려요' }; for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return { msg: '자리가 다 찼어요' }; },
    canLeave(i, now) { return (now / 1000) % T < BOARD; },
    done(i, now, at) { return Math.floor(now / 1000 / T) !== Math.floor(at / 1000 / T) && (now / 1000) % T > 1; },
    exit(i) { const c = i >> 1; return { x: 171.4, z: -26 - c * CAR + 0.5, ry: Math.PI / 2 }; },
    arms(i, now) { const c = (now / 1000) % T; if (c < D) return 'ride'; const f = posAt(tab, c - D), v = tab.v[Math.floor(f) % n]; return v > 13 ? 'rideUp' : 'ride'; },
  };
  return out;
}

// ──────────────── 후룹라이드 ────────────────
// 남쪽 물길 고리 + 파란 레일 언덕(리프트 → 높은 물길 → 큰 낙하, 아래는 물에 잠김). 통나무 배 3척이 같은 시간표를 엇갈려 탄다.
export function flume(add, scene, fx) {
  const m = mats(), WY = 0.3;
  const ctrl = [
    V(186, WY, 36), V(193, WY, 36), V(200, WY, 36), V(204.5, 0.55, 36), V(209, 2.6, 36), V(214, 5.4, 36), V(219, 8.1, 36), V(222.5, 9, 36.2),
    V(226.5, 9.05, 37.2), V(229.4, 9.05, 39.8), V(230, 9.05, 42.4), V(228.6, 9.05, 45.4), V(225.5, 9.05, 47.4), V(221.5, 9, 48),
    V(218.5, 7.6, 48), V(216, 4.6, 48), V(213.4, 1.6, 48), V(210.5, WY + 0.02, 48), V(206.5, WY, 48),
    V(199, WY, 48), V(191, WY, 48), V(183.5, WY, 47.6), V(179, WY, 45.2), V(177.4, WY, 41.8), V(179, WY, 38.2), V(182.5, WY, 36.2),
  ];
  const S = sample(ctrl, 0.4), n = S.n, ds = S.ds;
  const isWater = (p) => p.y < WY + 0.05;
  let dropEnd = 0; for (let i = 0; i < n; i++) if (S.pts[i].x < 214 && S.pts[i].x > 205 && S.pts[i].z > 47) { dropEnd = i; break; }
  const tab = speedTable(S.pts, ds, (i) => { const p = S.pts[i]; if (p.y > 8.8) return 2.6; if (p.z < 40 && p.x > 203 && p.x < 223) return 1.9; if (isWater(p) && !(i >= dropEnd && i < dropEnd + 40)) return 2.3; return null; },
    { vMin: 2, fric: 0.02, brake: (i, v) => (i >= dropEnd && i < dropEnd + 40 ? 2.3 + (v - 2.3) * Math.exp(-(i - dropEnd) / 10) : null) });
  const F = frames(S, tab.v.map((x) => x * 0.6), null);
  const g = new THREE.Group(); add(g);
  // 물길(물에 뜬 구간): 물 리본 + 콘크리트 벽 둘 + 바닥, 올라간 구간: 파란 U자 홈통 + 기둥
  const W = 1.5, wallM = M('#c9c2b4', { rough: 0.85 }), capM = M('#e7e1d4', { rough: 0.7 }), troughM = M('#0b5394', { rough: 0.35, metal: 0.25 });
  const waterT = tex(128, 256, (x, w, h) => { x.fillStyle = '#58b6e8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.3})`; x.lineWidth = 2; const y = Math.random() * h, xx = Math.random() * w; x.beginPath(); x.moveTo(xx, y); x.quadraticCurveTo(xx + 10, y + 6, xx + 22, y); x.stroke(); } }, [1, 1]);
  const waterM = new THREE.MeshStandardMaterial({ map: waterT, color: '#9fd9ff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 });
  const runs = []; let cur = null; // 같은 종류가 이어지는 토막들
  for (let i = 0; i <= n; i++) { const p = S.pts[i % n], w = isWater(p) ? 'w' : 't'; if (!cur || cur.k !== w) { cur = { k: w, ix: [] }; runs.push(cur); } cur.ix.push(i % n); }
  if (runs.length > 1 && runs[0].k === runs[runs.length - 1].k) { runs[0].ix = runs.pop().ix.concat(runs[0].ix); }
  const off = (i, s, dy = 0) => { const p = S.pts[i], r = F.R[i]; const rh = V(r.x, 0, r.z).normalize(); return V(p.x + rh.x * s, p.y + dy, p.z + rh.z * s); };
  const colliders = [];
  for (const run of runs) {
    const ix = run.ix.concat(run.ix.length > 2 ? [] : []), closed = run.ix.length >= n;
    if (run.k === 'w') {
      const L = ix.map((i) => off(i, -W, 0)), R = ix.map((i) => off(i, W, 0));
      const wg = ribbon(R.map((p) => p.clone().setY(WY)), L.map((p) => p.clone().setY(WY)), closed, 0.08); const wm = new THREE.Mesh(wg, waterM); wm.receiveShadow = true; wm.name = 'live-water'; scene.add(wm);
      for (const s of [-1, 1]) {
        const a = ix.map((i) => off(i, s * (W + 0.15), -0.2)), b = ix.map((i) => off(i, s * (W + 0.15), 0.62));
        g.add(mk(ribbon(a, b, closed), M('#c9c2b4', { rough: 0.85, side: THREE.DoubleSide })));
        const c1 = ix.map((i) => off(i, s * (W + 0.0), 0.62)), c2 = ix.map((i) => off(i, s * (W + 0.35), 0.62)); g.add(mk(ribbon(s < 0 ? c1 : c2, s < 0 ? c2 : c1, closed), capM));
      }
      for (let k = 0; k < ix.length; k += 3) { const p = S.pts[ix[k]]; colliders.push({ x: p.x, z: p.z, r: W + 0.45 }); }
    } else {
      const TW = 0.95;
      const fl = ix.map((i) => S.pts[i].clone().addScaledVector(F.R[i], -TW)), fr = ix.map((i) => S.pts[i].clone().addScaledVector(F.R[i], TW));
      const lowL = fl.map((p, k) => p.clone().addScaledVector(F.up[ix[k]], -0.25)), lowR = fr.map((p, k) => p.clone().addScaledVector(F.up[ix[k]], -0.25));
      g.add(mk(ribbon(lowR, lowL, false), M('#0b5394', { rough: 0.35, metal: 0.25, side: THREE.DoubleSide })));
      for (const [lo, side] of [[lowL, -1], [lowR, 1]]) { const hi = lo.map((p, k) => p.clone().addScaledVector(F.up[ix[k]], 0.85).addScaledVector(F.R[ix[k]], side * 0.12)); g.add(mk(ribbon(lo, hi, false), M('#0b5394', { rough: 0.35, metal: 0.25, side: THREE.DoubleSide }))); g.add(mk(tube(hi, 0.07, false), M('#e7eef5', { rough: 0.4, metal: 0.4 }))); }
      // 홈통 속 흐르는 물(얕게)
      const wl = ix.map((i) => S.pts[i].clone().addScaledVector(F.R[i], -TW + 0.05).addScaledVector(F.up[i], -0.12)), wr = ix.map((i) => S.pts[i].clone().addScaledVector(F.R[i], TW - 0.05).addScaledVector(F.up[i], -0.12));
      const tw = new THREE.Mesh(ribbon(wr, wl, false, 0.1), waterM); tw.name = 'live-twater'; scene.add(tw);
      // 기둥(흰·파랑 쌍)
      for (let k = 0; k < ix.length; k += Math.round(3 / ds)) {
        const i = ix[k], p = S.pts[i]; if (p.y < 1.2) continue;
        for (const s of [-1, 1]) { const b = p.clone().addScaledVector(F.R[i], s * 0.95); b.y = p.y - 0.3; rod(g, V(b.x, 0, b.z), b, 0.11, m.white, 8); colliders.push({ x: b.x, z: b.z, r: 0.2 }); }
        rod(g, p.clone().addScaledVector(F.R[i], -0.95).setY(p.y * 0.55), p.clone().addScaledVector(F.R[i], 0.95).setY(p.y * 0.55), 0.06, m.white, 6);
      }
      for (let k = 0; k < ix.length; k += 2) { const p = S.pts[ix[k]]; if (p.y < 1.9) colliders.push({ x: p.x, z: p.z, r: 1.3 }); }
    }
  }
  // 타는 곳: 갈색 나무 역(지붕·기둥·난간), 물길 북쪽 가장자리
  const st = new THREE.Group(); add(st);
  const wood = M('#6b4d24', { rough: 0.75 }), roofT = tex(256, 128, (x, w, h) => { x.fillStyle = '#5a3d1a'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) { x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, y, w, 2); } }, [4, 2]);
  st.add(put(mk(new THREE.BoxGeometry(14, 0.3, 3.2), M('#8a6a42', { rough: 0.8 })), { position: V(192, 0.15, 32.6) }));
  for (const x of [185.5, 192, 198.5]) for (const z of [31.2, 34.4]) st.add(put(mk(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 8), wood), { position: V(x, 1.8, z) }));
  const roof = mk(new THREE.CylinderGeometry(3.2, 3.2, 14.4, 3, 1, false), M('#fff', { map: roofT, rough: 0.8 })); roof.geometry.rotateZ(Math.PI / 2); roof.geometry.rotateX(-Math.PI / 2); roof.scale.set(1, 0.6, 1); roof.position.set(192, 4.3, 33.2); st.add(roof);
  const sign = fontTex(1024, 192, (x, w, h) => { x.fillStyle = '#0b5394'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '700 120px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LOG FLUME', w / 2, h / 2 + 6); });
  const sgm = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5 })); sgm.position.set(192, 3.3, 30.95); sgm.rotation.y = Math.PI; st.add(sgm);
  // 배 3척
  const NB = 3, boats = [], seats = [];
  const logM = M('#7a5530', { rough: 0.7 }), logD = M('#4e321c', { rough: 0.8 }), ringT = M('#c79a63', { rough: 0.7 });
  for (let b = 0; b < NB; b++) {
    const bg = new THREE.Group(); bg.name = 'live-boat'; scene.add(bg);
    const hull = mk(new THREE.CylinderGeometry(0.72, 0.72, 3.6, 16, 1, false, Math.PI / 2, Math.PI), logM); hull.rotation.x = Math.PI / 2; hull.rotation.y = Math.PI; hull.position.y = 0.3; bg.add(hull);
    const hull2 = mk(new THREE.CylinderGeometry(0.72, 0.72, 3.6, 16, 1, true, Math.PI / 2, Math.PI), logD); hull2.rotation.copy(hull.rotation); hull2.position.y = 0.32; hull2.scale.set(0.93, 1, 0.93); bg.add(hull2);
    for (const z of [1.8, -1.8]) { const cap = mk(new THREE.CircleGeometry(0.72, 16, Math.PI, Math.PI), ringT); cap.position.set(0, 0.3, z); cap.rotation.y = z > 0 ? 0 : Math.PI; bg.add(cap); }
    const nose = mk(new THREE.ConeGeometry(0.5, 0.9, 12), logM); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.15, 2.2); bg.add(nose);
    for (const z of [0.9, 0.3, -0.3, -0.9]) { bg.add(put(mk(new THREE.BoxGeometry(0.9, 0.12, 0.35), logD), { position: V(0, 0.25, z - 0.05) })); bg.add(put(mk(new THREE.BoxGeometry(0.9, 0.35, 0.08), logD), { position: V(0, 0.42, z - 0.24) })); }
    for (let k = 0; k < 4; k++) seats.push(seatAnchor(bg, 0, 0.34, [0.95, 0.35, -0.25, -0.85][k], 0));
    boats.push({ g: bg, last: 0 });
  }
  const D = 15, T = D + tab.total, BOARD = D - 2;
  const tB = (b, now) => now / 1000 + (b * T) / NB;
  const sOf = (b, now) => { const c = ((tB(b, now) % T) + T) % T; return c < D ? 0 : posAt(tab, c - D); };
  const tq = new THREE.Quaternion();
  return {
    id: 'lf', name: '후룹라이드', seats, center: { x: 192, z: 33 }, T, colliders,
    pose(now) {
      for (let b = 0; b < NB; b++) { const f = sOf(b, now); frameAt(S, F, f, boats[b].g.position, tq); boats[b].g.quaternion.copy(tq); boats[b].g.position.y += isWater(S.pts[Math.floor(f) % n]) ? Math.sin(now / 500 + b) * 0.03 - 0.05 : 0; }
    },
    update(now, dt, cam, snd) {
      waterT.offset.y -= dt * 0.5;
      for (let b = 0; b < NB; b++) {
        const f = sOf(b, now), B = boats[b];
        if (B.last < dropEnd && f >= dropEnd && f < dropEnd + 30) { const p = S.pts[dropEnd]; if (cam.distanceTo(p) < 60) { fx?.water?.burst(p.x, WY + 0.2, p.z, LOW ? 40 : 90, 6.5, WY); fx?.water?.ring(p.x, WY + 0.02, p.z, 3.2); snd?.splash?.(p.x, 1, p.z, 1.3); } }
        B.last = f;
      }
    },
    board(now, taken) {
      for (let b = 0; b < NB; b++) { const c = ((tB(b, now) % T) + T) % T; if (c < BOARD) { for (let j = 0; j < 4; j++) if (!taken(b * 4 + j)) return b * 4 + j; } }
      return { msg: '배가 들어오면 타요' };
    },
    canLeave(i, now) { const c = ((tB(i >> 2, now) % T) + T) % T; return c < BOARD; },
    done(i, now, at) { const b = i >> 2; return Math.floor(tB(b, now) / T) !== Math.floor(tB(b, at) / T) && ((tB(b, now) % T) + T) % T > 1; },
    exit(i) { return { x: 189 + (i & 3) * 0.8, z: 32.4, ry: Math.PI }; },
    arms(i, now) { const f = sOf(i >> 2, now), p = S.pts[Math.floor(f) % n]; return p.y > 1 && tab.v[Math.floor(f) % n] > 4 ? 'rideUp' : 'ride'; },
  };
}
