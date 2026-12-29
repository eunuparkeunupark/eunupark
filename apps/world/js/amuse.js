// 놀이공원(EP WORLD PARK): 공원 동문 건너편, 동쪽 건물 줄 틈(lots.js 'amuse')으로 들어가는 둥근 사각형 땅(242×224m).
// 땅·판석 길·광장·벤치·가스등·나무는 map.js 가 amlayout.js 의 amuseDeco 로 공원과 같은 부품으로 깐다(밤 불빛 웅덩이·흔들기·과일 그대로).
// 여기는 울타리·입구(WORLD WORLD 간판)·기구(rides.js·coaster.js)·가게·귀신의 집 앞면·범퍼카 자리·푸드코트·탑승.
// 탑승은 걸어서: 계단으로 승강장(amlayout DECKS)에 올라가 실제 자리(열차 칸·배·곤돌라·드롭 의자·말) 옆에서 Shift → 가장 가까운 빈자리.
// 기구는 사람이 탔을 때만 운행: 기구마다 지금 탄 사람들의 탄 시각(P2P 상태 ra) 중 가장 이른 값 = 세션 시작 t0.
//   B 초 탑승 대기(이때만 타고 내림, "출발까지 N초") → RUN 초 운행 → 끝나면 모두 출구로. 아무도 없으면 멈춘 자세.
import * as THREE from 'three';
import { mergeGeometries as mergeGeos } from 'three/addons/BufferGeometryUtils.js';
import { mk, splitAllStill } from './gfx.js';
import { NOW } from './daytime.js';
import { Q } from './quality.js';
import { M, tex } from './bkit.js';
import { CITY_WALK } from './aquarium.js';
import { AM, PASS, inRR, rrPath, POS, SHOPS, BUILD, DECKS, deckAt, amW, amL, amLV, amRectW, amPlace, AMX } from './amlayout.js';
import { put, mats, rod, bulbs, fontTex, carousel, viking, ferris, dropTower } from './rides.js';
import { coaster, coasterBlue, flume } from './coaster.js';
import { buildBumper } from './bumper.js';
import { buildScary } from './scary.js';
import { buildFireworks } from './fireworks.js';

export { AM };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const NAMES = { co: 'Roller coaster', cb: 'Blue coaster', ca: 'Carousel', vk: 'Viking', fw: 'Ferris wheel', dt: 'Gyro drop', lf: 'Log flume' };

export function* buildAmuse(statics, scene0) {
  // 놀이공원 local 좌표로 만들고 두 뿌리 그룹(장면·정적)을 돌려 공원 남쪽에 놓는다(amlayout AMX). 폭죽만 세계 좌표
  const scene = amPlace(new THREE.Group()); scene.name = 'amuse-root'; scene0.add(scene);
  const m = mats(), colliders = [], rects = [], seats = [], labels = [];
  const st = amPlace(new THREE.Group()); statics.add(st);
  const add = (o) => (st.add(o), o);
  const glowList = []; // 밤에 밝아지는 전구 묶음

  // ── 울타리: 흰 난간 + 빨간 기둥 머리(입구 통로만 비움) ──
  {
    const W = AM.x1 - AM.x0, H = AM.z1 - AM.z0, pts = [], c = new THREE.Path(); rrPath(c, AM.x0 + 0.4, AM.z0 + 0.4, AM.x1 - 0.4, AM.z1 - 0.4, AM.r - 0.4);
    for (const q of c.getSpacedPoints(Math.round(((W + H) * 2) / 2.6))) { if (q.x < AM.x0 + 1 && Math.abs(q.y) < PASS + 1) continue; pts.push(q); yield; } yield;
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8), m.white, pts.length), cm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, Q.touch ? 6 : 10, Q.touch ? 5 : 8), m.red, pts.length), mt = new THREE.Matrix4();
    pts.forEach((q, i) => { mt.makeTranslation(q.x, 0.6, q.y); pm.setMatrixAt(i, mt); mt.makeTranslation(q.x, 1.25, q.y); cm.setMatrixAt(i, mt); });
    pm.castShadow = true; pm.name = 'live-fence'; cm.name = 'live-fencecap'; pm.userData.still = cm.userData.still = true; yield; scene.add(pm, cm);
    const rails = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), m.white, pts.length * 2); let ri = 0; const q = new THREE.Quaternion(), d = V(0, 0, 0);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(a.x - b.x, a.y - b.y); if (L > 4) continue; d.set(b.x - a.x, 0, b.y - a.y).normalize(); q.setFromUnitVectors(V(0, 1, 0), d); for (const y of [0.45, 1.05]) { mt.compose(V(a.x, y, a.y), q, V(1, L, 1)); rails.setMatrixAt(ri++, mt); } yield; } yield;
    rails.count = ri; rails.name = 'live-rails'; rails.userData.still = true; scene.add(rails);
  } yield;

  // ── 입구: 파란 탑 둘 + 아치 + 양면 간판 WORLD WORLD(검정 WORLD + 초록 리본 흰 WORLD, EP 배너 모양) + 매표소 넷·회전문 ──
  {
    const gx = AM.x0 + 1.5, g = new THREE.Group(); g.position.set(gx, 0, 0); add(g);
    const blue = M('#0b5394', { rough: 0.4, metal: 0.2 }), tipM = M('#cc0000', { rough: 0.4 }), TZ = PASS + 1.6;
    for (const s of [-1, 1]) {
      g.add(put(mk(new THREE.CylinderGeometry(1.6, 1.9, 13, 20), blue), { position: V(0, 6.5, s * TZ) }));
      for (const y of [0.4, 3.2, 8, 12.6]) g.add(put(mk(new THREE.CylinderGeometry(1.78, 1.78, 0.36, 20), m.white), { position: V(0, y, s * TZ) })); yield;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.add(put(mk(new THREE.BoxGeometry(0.3, 0.9, 0.3), m.white), { position: V(Math.cos(a) * 1.7, 13.4, s * TZ + Math.sin(a) * 1.7) })); } yield;
      g.add(put(mk(new THREE.ConeGeometry(2.1, 4.4, 20), tipM), { position: V(0, 16.2, s * TZ) }));
      g.add(put(mk(new THREE.SphereGeometry(0.4, 12, 10), m.gold), { position: V(0, 18.6, s * TZ) }));
      rod(g, V(0, 18.7, s * TZ), V(0, 21.5, s * TZ), 0.05, m.gold, 6);
      g.add(put(mk(new THREE.BoxGeometry(0.03, 0.9, 1.5), [M('#e69138'), M('#6aa84f')][(s + 1) / 2]), { position: V(0, 21, s * TZ + 0.78) }));
      colliders.push({ x: gx, z: s * TZ, r: 1.95 });
      // 매표소 둘씩(통로 밖 옆, 창이 통로 쪽)
      for (const bx of [-4, 3.6]) {
        const bz = s * (PASS + 5.2);
        g.add(put(mk(new THREE.BoxGeometry(3, 2.8, 3), m.white), { position: V(bx, 1.4, bz) }));
        g.add(put(mk(new THREE.BoxGeometry(3.3, 0.3, 3.3), blue), { position: V(bx, 2.95, bz) }));
        g.add(put(mk(new THREE.ConeGeometry(2.5, 1.5, 4), m.red), { position: V(bx, 3.85, bz), rotation: new THREE.Euler(0, Math.PI / 4, 0) }));
        g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.0), m.glass), { position: V(bx, 1.7, bz - s * 1.51), rotation: new THREE.Euler(0, s > 0 ? Math.PI : 0, 0) })); yield;
        g.add(put(mk(new THREE.BoxGeometry(2.2, 0.08, 0.4), m.gold), { position: V(bx, 1.15, bz - s * 1.6) }));
        const tk = fontTex(256, 64, (x, w, h) => { x.fillStyle = '#0b5394'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 44px Outfit, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TICKETS', w / 2, h / 2 + 2); });
        g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: tk, roughness: 0.5 })), { position: V(bx, 2.55, bz - s * 1.52), rotation: new THREE.Euler(0, s > 0 ? Math.PI : 0, 0) })); yield;
        colliders.push({ x: gx + bx, z: bz, r: 2.0 });
      } yield;
    } yield;
    // 회전문 줄(사이로 지나갈 수 있음)
    for (let z = -6; z <= 6; z += 2) {
      g.add(put(mk(new THREE.BoxGeometry(0.5, 1.0, 1.0), m.steel), { position: V(5.5, 0.5, z) }));
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; rod(g, V(5.5, 0.95, z), V(5.5 + Math.cos(a) * 0.05, 0.95 + Math.sin(a) * 0.5, z + 0.6), 0.025, m.steel, 6); }
      colliders.push({ x: gx + 5.5, z, r: 0.45 });
      yield;
    } yield;
    // 아치(두 겹) + 간판
    const arc = new THREE.CatmullRomCurve3([V(0, 11, -TZ + 0.6), V(0, 14.4, -PASS * 0.5), V(0, 15.2, 0), V(0, 14.4, PASS * 0.5), V(0, 11, TZ - 0.6)]);
    g.add(mk(new THREE.TubeGeometry(arc, 48, 0.4, 10), blue));
    const arc2 = new THREE.CatmullRomCurve3(arc.points.map((p) => V(0, p.y - 1.3, p.z * 0.96)));
    g.add(mk(new THREE.TubeGeometry(arc2, 48, 0.2, 8), m.gold));
    const sign = fontTex(2048, 360, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.textBaseline = 'middle';
      const fit = (t, px, max) => { x.font = `900 ${px}px Outfit, sans-serif`; const m2 = x.measureText(t).width; if (m2 > max) { px = Math.floor(px * max / m2); x.font = `900 ${px}px Outfit, sans-serif`; } return x.measureText(t).width; };
      const a = fit('WORLD', 240, 880); x.fillStyle = '#111'; x.textAlign = 'left'; x.fillText('WORLD', 40, h / 2 + 12);
      const rx = 40 + a + 34, rw = w - rx - 30, t = 50;
      const gr = x.createLinearGradient(0, t, 0, h - t); gr.addColorStop(0, '#7cb264'); gr.addColorStop(1, '#5d9446'); // 로고 그라데이션(위 연하게·아래 진하게)
      x.fillStyle = gr; x.beginPath(); x.moveTo(rx + 94, t); x.lineTo(rx + rw, t); x.lineTo(rx + rw - 94, h / 2); x.lineTo(rx + rw, h - t); x.lineTo(rx + 94, h - t); x.lineTo(rx, h / 2); x.closePath(); x.fill();
      fit('WORLD', 190, rw - 280); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText('WORLD', rx + rw / 2, h / 2 + 10);
    }, '900 100px Outfit'); yield;
    const sm = new THREE.MeshStandardMaterial({ map: sign, transparent: true, alphaTest: 0.4, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0 });
    const SW = 12.4, SH = SW * 360 / 2048;
    const back = mk(new THREE.BoxGeometry(0.4, SH + 0.8, SW + 0.8), m.white); back.position.set(0, 9.6, 0); g.add(back);
    const trim = mk(new THREE.BoxGeometry(0.5, SH + 1.0, SW + 1.0), blue); trim.position.set(0, 9.6, 0); trim.scale.set(0.7, 1, 1); g.add(trim);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), sm); b.position.set(s * 0.27, 9.6, 0); b.rotation.y = s * Math.PI / 2; g.add(b); yield; } yield;
    const bl = []; for (let i = 0; i <= 56; i++) { const q = arc.getPoint(i / 56); for (const s of [-1, 1]) bl.push(V(gx + s * 0.45, q.y + 0.45, q.z)); yield; } yield;
    for (let i = 0; i <= 30; i++) { const z = -SW / 2 - 0.4 + (i / 30) * (SW + 0.8); for (const s of [-1, 1]) for (const y of [9.6 - SH / 2 - 0.4, 9.6 + SH / 2 + 0.4]) bl.push(V(gx + s * 0.3, y, z)); yield; } yield;
    const gLights = bulbs(bl, 0.7, '#ffe2a0'); scene.add(gLights); glowList.push(gLights);
    amuse.sign = sm;
  } yield;

  // ── 기구들 ──
  const rides = {
    ca: (yield* carousel(add, scene, POS.ca.x, POS.ca.z)),
    vk: (yield* viking(add, scene, POS.vk.x, POS.vk.z)),
    fw: (yield* ferris(add, scene, POS.fw.x, POS.fw.z)),
    dt: (yield* dropTower(add, scene, POS.dt.x, POS.dt.z)),
    co: (yield* coaster(add, scene)),
    cb: (yield* coasterBlue(add, scene)),
    lf: (yield* flume(add, scene)),
  };
  // 회전목마: 난간 기둥마다 작은 원(북쪽 문 자리만 비움) + 가운데 거울 기둥. 운행 중에는 clampWalk 가 밖으로 밀어냄
  { const R = rides.ca.R + 1.7; for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; if (Math.cos(a) < -0.97) continue; colliders.push({ x: POS.ca.x + Math.sin(a) * R, z: POS.ca.z + Math.cos(a) * R, r: 0.75 }); yield; } yield; colliders.push({ x: POS.ca.x, z: POS.ca.z, r: 2.7 }); } yield;
  { const K = rides.vk.K, x = POS.vk.x, z = POS.vk.z; // 바이킹: 배가 지나가는 칸(승강장 아래·북쪽)은 못 들어감, 다리 넷, 승강장 바깥 난간(계단 자리만 비움)
    rects.push({ x0: x - 18, x1: x + 18, z0: z - 7.2, z1: z + 6.95 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) colliders.push({ x: x + sx * 7.2 * K, z: z + sz * 5.2 * K, r: 1.2 }); yield;
    for (let px = -11; px <= 11.01; px += 1) if (Math.abs(px) > 2.3) colliders.push({ x: x + px, z: z + 9.7, r: 0.25 }); yield;
    for (const sx of [-11.2, 11.2]) for (let pz = 7.2; pz <= 9.6; pz += 0.8) colliders.push({ x: x + sx, z: z + pz, r: 0.25 }); yield; } yield;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) colliders.push({ x: POS.fw.x + sx * 3.6, z: POS.fw.z + sz * 14.5, r: 1.3 }); yield; // 관람차 다리
  colliders.push({ x: POS.fw.x, z: POS.fw.z, r: 1.35 }); // 맨 아래 곤돌라(승강장 위)
  { const x = POS.dt.x, z = POS.dt.z; colliders.push({ x, z, r: 2.75 }); for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; if (Math.cos(a) < -0.94) continue; colliders.push({ x: x + Math.sin(a) * 6.1, z: z + Math.cos(a) * 6.1, r: 0.3 }); yield; } yield; } // 드롭: 탑·링 + 받침 난간(북쪽 문만 비움)
  colliders.push(...rides.co.colliders, ...rides.cb.colliders, ...rides.lf.colliders); rects.push(...rides.co.rects, ...rides.cb.rects, ...rides.lf.rects);
  // 기구 안내판(이름·상태): 승강장 계단·입구 옆 기둥 위, 오는 쪽(to)을 봄
  const boardSigns = {};
  const CA_GATE = { x: POS.ca.x, z: POS.ca.z - rides.ca.R - 1.9 }; yield;
  const SIGNS = {
    co: { x: 167.6, z: 6.4, to: [167.6, 0] }, cb: { x: 175.4, z: 6.4, to: [175.4, 0] },
    vk: { x: POS.vk.x + 3.6, z: POS.vk.z + 17, to: [POS.vk.x, POS.vk.z + 30] }, fw: { x: POS.fw.x - 8.4, z: POS.fw.z + 3.4, to: [POS.fw.x - 20, POS.fw.z] },
    dt: { x: POS.dt.x + 2.4, z: POS.dt.z - 7.6, to: [POS.dt.x, POS.dt.z - 20] }, lf: { x: POS.lf.x + 4, z: POS.lf.z - 6, to: [POS.lf.x + 6, POS.lf.z - 20] },
    ca: { x: CA_GATE.x - 1.6 + 1.9, z: CA_GATE.z - 1.0, to: [POS.ca.x, POS.ca.z] },
  }; yield;
  for (const [rid, s] of Object.entries(SIGNS)) {
    // 안내판: 글자는 0.5초마다 다시 그림(이름 + 대기/운행)
    const c = document.createElement('canvas'); c.width = 512; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 });
    const pg = new THREE.Group(); pg.position.set(s.x, 0, s.z); pg.rotation.y = Math.atan2(s.to[0] - s.x, s.to[1] - s.z); add(pg); colliders.push({ x: s.x, z: s.z, r: 0.2 });
    pg.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), m.black), { position: V(0, 1.3, 0) })); yield;
    pg.add(put(mk(new THREE.BoxGeometry(1.7, 0.7, 0.08), m.black), { position: V(0, 2.55, -0.05) }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), bm); face.position.set(pg.position.x, 2.55, pg.position.z); face.rotation.y = pg.rotation.y; face.translateZ(0.0); face.name = 'live-rsign'; scene.add(face);
    const back = face.clone(); back.rotation.y += Math.PI; back.position.copy(face.position); back.translateZ(0.11); scene.add(back);
    boardSigns[rid] = { c, t, last: '' };
  } yield;
  const drawSign = (rid, text2, hot) => {
    const S = boardSigns[rid]; if (!S) return; const key = text2 + hot; if (S.last === key) return; S.last = key;
    const x = S.c.getContext('2d'), w = 512, h = 192; x.fillStyle = '#111316'; x.fillRect(0, 0, w, h); x.fillStyle = '#6aa84f'; x.fillRect(0, 0, 14, h);
    x.fillStyle = '#fff'; x.font = '800 64px Outfit, sans-serif'; x.textBaseline = 'middle'; x.fillText(NAMES[rid].toUpperCase(), 40, 62);
    x.fillStyle = hot ? '#ffb000' : '#9fe28a'; x.font = '700 48px Outfit, sans-serif'; x.fillText(text2, 40, 140); S.t.needsUpdate = true;
  };

  // ── 포차 둘(빨간 줄무늬 차양 수레) ──
  const stall = (x, z, ry, title, color, items) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; add(g);
    const body = M(color, { rough: 0.45 }), wood = M('#8a5a32', { rough: 0.8 });
    g.add(put(mk(new THREE.BoxGeometry(3.6, 1.1, 1.6), body), { position: V(0, 0.75, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(3.8, 0.08, 1.9), wood), { position: V(0, 1.34, 0.12) }));
    for (const sx of [-1.4, 1.4]) { const w = mk(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16), M('#222')); w.rotation.x = Math.PI / 2; w.position.set(sx, 0.32, 0.82); g.add(w); }
    for (const sx of [-1.7, 1.7]) g.add(put(mk(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), m.white), { position: V(sx, 2.3, -0.6) }));
    const aw = tex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0000'; c.fillRect((i * w) / 8, 0, w / 8 + 1, h); } });
    const awn = mk(new THREE.BoxGeometry(4.0, 0.06, 2.2), M('#fff', { map: aw, rough: 0.6 })); awn.position.set(0, 3.25, 0.1); awn.rotation.x = 0.22; g.add(awn);
    const scal = tex(512, 64, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#fff' : '#cc0000'; c.beginPath(); c.arc((i + 0.5) * w / 10, 0, w / 20, 0, Math.PI); c.fill(); } });
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.45), new THREE.MeshStandardMaterial({ map: scal, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })); sc.position.set(0, 2.87, 1.22); g.add(sc);
    const sg = fontTex(512, 128, (c, w, h) => { c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cc0000'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#cc0000'; c.font = '700 70px Outfit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, w / 2, h / 2 + 4); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5 })); sgn.position.set(0, 3.75, 0.25); sgn.rotation.x = -0.1; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(2.7, 0.7, 0.06), m.white), { position: V(0, 3.75, 0.2) }));
    items(g);
    const bl = []; for (let i = 0; i <= 10; i++) { const u = i / 10, wx = -1.8 + u * 3.6, wy = 2.75 - Math.sin(u * Math.PI) * 0.18; const p = V(wx, wy, 1.25).applyAxisAngle(V(0, 1, 0), ry).add(V(x, 0, z)); bl.push(p); }
    const lb = bulbs(bl, 0.4, '#ffe9a8'); scene.add(lb); glowList.push(lb);
    const c = Math.cos(ry), s = Math.sin(ry); rects.push({ x0: x - 2.1 * Math.abs(c) - 1.0 * Math.abs(s), x1: x + 2.1 * Math.abs(c) + 1.0 * Math.abs(s), z0: z - 2.1 * Math.abs(s) - 1.0 * Math.abs(c), z1: z + 2.1 * Math.abs(s) + 1.0 * Math.abs(c) });
  };
  stall(BUILD.churro.x, BUILD.churro.z, BUILD.churro.ry, 'CHURROS', '#cc0000', (g) => { const ch = M('#c98a3a', { rough: 0.7 }); for (let k = 0; k < 7; k++) { const o = mk(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), ch); o.position.set(-1.2 + k * 0.12, 1.66, 0.2); o.rotation.z = 0.2; g.add(o); } g.add(put(mk(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 12), m.white), { position: V(-0.85, 1.53, 0.2) })); }); yield;
  stall(BUILD.cotton.x, BUILD.cotton.z, BUILD.cotton.ry, 'COTTON CANDY', '#e88fb6', (g) => { const pinks = [M('#ffb3d1', { rough: 0.95 }), M('#b8e2ff', { rough: 0.95 }), M('#fff1a8', { rough: 0.95 })]; for (let k = 0; k < 6; k++) { const s = mk(new THREE.IcosahedronGeometry(0.2, 1), pinks[k % 3]); s.position.set(-1.1 + k * 0.42, 1.85, 0.25); g.add(s); g.add(put(mk(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), m.white), { position: V(-1.1 + k * 0.42, 1.55, 0.25) })); } g.add(put(mk(new THREE.CylinderGeometry(0.45, 0.3, 0.35, 20), m.steel), { position: V(0.9, 1.55, 0) })); }); yield;
  stall(BUILD.icecream.x, BUILD.icecream.z, BUILD.icecream.ry, 'ICE CREAM', '#6fa8dc', (g) => { const fl = ['#fff3d6', '#ffb3c6', '#8a5a3a', '#b6e3a8', '#ffe599'].map((c) => M(c, { rough: 0.6 })); for (let k = 0; k < 5; k++) { g.add(put(mk(new THREE.BoxGeometry(0.42, 0.12, 0.32), m.steel), { position: V(-1.2 + k * 0.5, 1.4, 0.15) })); g.add(put(mk(new THREE.SphereGeometry(0.15, 12, 8, 0, TAU, 0, Math.PI / 2), fl[k]), { position: V(-1.2 + k * 0.5, 1.45, 0.15), scale: V(1.2, 0.8, 0.9) })); } const cone = mk(new THREE.ConeGeometry(0.5, 1.6, 16), M('#d8a45c', { rough: 0.8 })); cone.rotation.x = Math.PI; cone.position.set(0, 4.9, 0.2); g.add(cone); g.add(put(mk(new THREE.SphereGeometry(0.62, 16, 12), fl[1]), { position: V(0, 5.95, 0.2) })); }); yield;

  // ── 식당(EP DINER)·굿즈샵: 큰길 양옆, 앞면(유리·계산대)이 큰길 쪽 ──
  const shop = (x, z, w, d, h, title, bodyC, roofC, ry = 0) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; add(g);
    const body = M(bodyC, { rough: 0.6 }), trim = M('#ffffff', { rough: 0.5 });
    // 뒤·옆 벽 + 앞은 큰 유리
    g.add(put(mk(new THREE.BoxGeometry(w, h, 0.3), body), { position: V(0, h / 2, d / 2) }));
    for (const s of [-1, 1]) g.add(put(mk(new THREE.BoxGeometry(0.3, h, d), body), { position: V(s * (w / 2 - 0.15), h / 2, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(w, 0.9, 0.3), body), { position: V(0, 0.45, -d / 2) }));
    g.add(put(mk(new THREE.BoxGeometry(w, h - 3.1, 0.3), body), { position: V(0, 3.1 + (h - 3.1) / 2, -d / 2) }));
    g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, 2.2), m.glass), { position: V(0, 2.0, -d / 2 - 0.02), rotation: new THREE.Euler(0, Math.PI, 0) }));
    for (let k = -2; k <= 2; k++) g.add(put(mk(new THREE.BoxGeometry(0.08, 2.2, 0.1), trim), { position: V((k * (w - 0.6)) / 4, 2.0, -d / 2) }));
    g.add(put(mk(new THREE.BoxGeometry(w + 0.4, 0.4, d + 0.4), M(roofC, { rough: 0.5 })), { position: V(0, h + 0.2, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(w - 0.4, 0.2, d - 0.4), M('#e9e2d4')), { position: V(0, 0.1, 0) }));
    const aw = tex(256, 64, (c, ww, hh) => { for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#fff' : roofC; c.fillRect((i * ww) / 10, 0, ww / 10 + 1, hh); } });
    const awn = mk(new THREE.BoxGeometry(w, 0.06, 1.6), M('#fff', { map: aw, rough: 0.6 })); awn.position.set(0, 3.35, -d / 2 - 0.7); awn.rotation.x = -0.3; g.add(awn);
    const sg = fontTex(1024, 192, (c, ww, hh) => { c.fillStyle = roofC; c.fillRect(0, 0, ww, hh); c.fillStyle = '#fff'; c.font = '700 130px Outfit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, ww / 2, hh / 2 + 6); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, w * 0.8 * 0.1875), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5, emissive: '#fff', emissiveMap: sg, emissiveIntensity: 0.1 })); sgn.position.set(0, h + 0.9, -d / 2 + 0.2); sgn.rotation.y = Math.PI; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(w * 0.82, w * 0.82 * 0.1875 + 0.15, 0.12), trim), { position: V(0, h + 0.9, -d / 2 + 0.28) }));
    // 계산대(창 안쪽)
    g.add(put(mk(new THREE.BoxGeometry(w - 1.2, 1.0, 0.6), trim), { position: V(0, 0.7, -d / 2 + 0.7) }));
    rects.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    return g;
  };
  const B = BUILD; yield;
  const diner = shop(B.diner.x, B.diner.z, B.diner.w, B.diner.d, 5, 'EP DINER', '#f4f2ec', '#cc0000');
  // 식당 안: 메뉴판·빨간 부스·지붕 위 큰 핫도그
  diner.add(put(mk(new THREE.BoxGeometry(B.diner.w - 3, 1.8, 0.1), M('#222')), { position: V(0, 2.9, B.diner.d / 2 - 0.25) }));
  const menu = fontTex(512, 256, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe599'; c.font = '700 44px Outfit, sans-serif'; c.textAlign = 'left'; ['CORN DOG  3', 'BURGER  6', 'FRIES  3', 'SODA  2'].forEach((t, i) => c.fillText(t, 30, 50 + i * 55)); }); yield;
  diner.add(put(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshStandardMaterial({ map: menu, emissive: '#fff', emissiveMap: menu, emissiveIntensity: 0.3 })), { position: V(-2.6, 2.9, B.diner.d / 2 - 0.31), rotation: new THREE.Euler(0, Math.PI, 0) }));
  for (const sx of [-5, -1.5, 2, 5.5]) { // 부스(창 안쪽, 밖에서 보임)
    diner.add(put(mk(new THREE.BoxGeometry(1.4, 0.06, 0.8), m.white), { position: V(sx, 0.95, 0.6) }));
    diner.add(put(mk(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), m.steel), { position: V(sx, 0.55, 0.6) }));
    for (const dz of [-0.75, 1.95]) diner.add(put(mk(new THREE.BoxGeometry(1.5, 1.1, 0.5), M('#b20000', { rough: 0.45 })), { position: V(sx, 0.75, dz) }));
    yield;
  } yield;
  const cd = new THREE.Group(); cd.position.set(4, 5 + 1.8, 0); cd.scale.setScalar(1.5); diner.add(cd);
  cd.add(put(mk(new THREE.CapsuleGeometry(0.42, 2.2, 6, 14), M('#d9993f', { rough: 0.7 })), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), M('#e8d6b0')), { position: V(1.5, 0, 0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.TorusGeometry(0.4, 0.05, 6, 20, Math.PI * 1.6), M('#cc0000')), { position: V(-0.4, 0.3, 0.1), rotation: new THREE.Euler(Math.PI / 2, 0, 0) })); yield;
  const goods = shop(B.goods.x, B.goods.z, B.goods.w, B.goods.d, 4.6, 'GOODS', '#ffe599', '#0b5394', Math.PI);
  const plushC = ['#e69138', '#ffffff', '#3b3b3b', '#f1c232'];
  for (let k = 0; k < 9; k++) { const p = new THREE.Group(); p.position.set(-4.2 + k * 1.05, 1.45, -B.goods.d / 2 + 1.0); goods.add(p); const c = M(plushC[k % 4], { rough: 0.9 }); p.add(put(mk(new THREE.SphereGeometry(0.3, 12, 10), c), { scale: V(1, 0.9, 0.9) })); p.add(put(mk(new THREE.SphereGeometry(0.24, 12, 10), c), { position: V(0, 0.38, 0) })); for (const s of [-0.13, 0.13]) { p.add(put(mk(new THREE.ConeGeometry(0.08, 0.14, 4), c), { position: V(s, 0.6, 0) })); p.add(put(mk(new THREE.SphereGeometry(0.03, 6, 5), M('#111')), { position: V(s * 0.6, 0.42, -0.21) })); } yield; } yield;
  const balloonCols = ['#cc0000', '#e69138', '#f1c232', '#6aa84f', '#1474c8', '#674ea7', '#ff6fa3'].map((c) => M(c, { rough: 0.2, metal: 0.05 }));
  const bun = new THREE.Group(); bun.position.set(B.goods.x + 8.5, 0, B.goods.z + 6); add(bun);
  for (let k = 0; k < 18; k++) { const a = k * 2.4, r = 0.25 + (k % 4) * 0.2, y = 3.3 + (k % 5) * 0.34; const b = mk(new THREE.SphereGeometry(0.34, 14, 12), balloonCols[k % 7]); b.scale.set(1, 1.18, 1); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); bun.add(b); rod(bun, V(0, 1.1, 0), V(b.position.x, y - 0.4, b.position.z), 0.006, m.white, 3); yield; } yield;
  bun.add(put(mk(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), m.steel), { position: V(0, 0.55, 0) }));
  colliders.push({ x: bun.position.x, z: bun.position.z, r: 0.3 });

  // ── 푸드코트: 광장 둘레 파라솔 테이블 6 × 의자 4(앉기 am:t:*) ──
  {
    const tblM = M('#ffffff', { rough: 0.5 }), chairM = M('#cc0000', { rough: 0.5 }), C = B.court;
    const pt = tex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : ['#cc0000', '#0b5394', '#6aa84f'][i % 3]; c.fillRect((i * w) / 8, 0, w / 8 + 1, h); } });
    const paraM = M('#fff', { map: pt, side: THREE.DoubleSide, rough: 0.6 });
    for (let ti = 0; ti < 6; ti++) {
      const a = (ti / 6) * TAU + 0.3, tx = C.x + Math.cos(a) * (C.r - 4), tz = C.z + Math.sin(a) * (C.r - 4);
      add(put(mk(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), tblM), { position: V(tx, 0.74, tz) }));
      add(put(mk(new THREE.CylinderGeometry(0.05, 0.08, 0.74, 8), m.steel), { position: V(tx, 0.37, tz) }));
      add(put(mk(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), m.steel), { position: V(tx, 1.3, tz) }));
      add(put(mk(new THREE.ConeGeometry(1.7, 0.6, 8, 1, true), paraM), { position: V(tx, 2.45, tz) })); yield;
      colliders.push({ x: tx, z: tz, r: 0.55 });
      for (let k = 0; k < 4; k++) {
        const b = k * Math.PI / 2 + Math.PI / 4, sx = tx + Math.sin(b) * 1.0, sz = tz + Math.cos(b) * 1.0, ry = b + Math.PI;
        const ch = new THREE.Group(); ch.position.set(sx, 0, sz); ch.rotation.y = ry; add(ch);
        ch.add(put(mk(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 14), chairM), { position: V(0, 0.46, 0) }));
        for (const dx of [-0.15, 0.15]) for (const dz of [-0.15, 0.15]) ch.add(put(mk(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 6), m.steel), { position: V(dx, 0.23, dz) })); yield;
        ch.add(put(mk(new THREE.BoxGeometry(0.44, 0.38, 0.04), chairM), { position: V(0, 0.7, -0.21) }));
        seats.push({ id: `am:t:${ti}:${k}`, x: sx, z: sz, ry, out: 0.7 });
      } yield;
    } yield;
    // 가운데 푸드트럭 간판 기둥
    const sg = fontTex(512, 128, (c, w, h) => { c.fillStyle = '#cc0000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 76px Outfit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FOOD COURT', w / 2, h / 2 + 4); });
    add(put(mk(new THREE.CylinderGeometry(0.12, 0.14, 4, 10), m.black), { position: V(C.x, 2, C.z) })); colliders.push({ x: C.x, z: C.z, r: 0.3 });
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: sg, emissiveIntensity: 0.2 })); b.position.set(C.x, 3.7, C.z); b.rotation.y = (k / 3) * Math.PI; b.translateZ(0.0); add(b); yield; } yield;
  } yield;

  // ── 귀신의 집 미로(scary.js)·범퍼카(bumper.js)·밤 폭죽(fireworks.js) ──
  const scary = yield* buildScary(add, scene, POS.gh.x, POS.gh.z);
  const bumper = yield* buildBumper(add, scene, POS.bc.x, POS.bc.z);
  const fireworks = buildFireworks(scene0);
  colliders.push(...scary.colliders, ...bumper.colliders); rects.push(...scary.rects, ...bumper.rects);

  // ── 대기줄 차단봉: 탑승 원(입구) 앞에 지그재그 줄. (tx,tz) 입구, (dx,dz) 사람이 오는 쪽 ──
  {
    const post = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8).translate(0, 0.5, 0), base = new THREE.CylinderGeometry(0.17, 0.2, 0.05, 12).translate(0, 0.025, 0), top = new THREE.SphereGeometry(0.07, 8, 6).translate(0, 1.02, 0);
    const pg = mergeGeos([post, base, top]);
    const posts = [], belts = [];
    const queue = (tx, tz, dx, dz, rows = 3, len = 6, color = '#cc0000') => {
      const l = Math.hypot(dx, dz); dx /= l; dz /= l; const px = -dz, pz = dx, gap = 1.1;
      const at = (along, side) => [tx + dx * along + px * side, tz + dz * along + pz * side];
      for (let i = 0; i <= rows; i++) {
        const along = 1.8 + i * gap, open = i % 2 ? 1 : -1; // 줄마다 끝 하나를 번갈아 비움(지그재그로 걸어 들어감)
        const s0 = -len / 2 + (open < 0 ? 1.1 : 0), s1 = len / 2 - (open > 0 ? 1.1 : 0);
        const nP = Math.max(2, Math.round((s1 - s0) / 2.2) + 1);
        let prev = null;
        for (let k = 0; k < nP; k++) { const sd = s0 + ((s1 - s0) * k) / (nP - 1), p = at(along, sd); posts.push(p); colliders.push({ x: p[0], z: p[1], r: 0.16 }); if (prev) belts.push({ a: prev, b: p, color }); prev = p; }
      }
    };
    queue(POS.vk.x, POS.vk.z + 16, 0.0001, 1, 3, 6); yield; queue(POS.fw.x - 7.2, POS.fw.z, -1, 0.0001, 2, 5); queue(POS.dt.x, POS.dt.z - 6.6, 0.0001, -1, 3, 6);
    queue(POS.lf.x, POS.lf.z - 4.6, 0.0001, -1, 2, 5, '#1474c8'); queue(CA_GATE.x, CA_GATE.z, 0.0001, -1, 2, 6);
    queue(POS.bc.x - 15, POS.bc.z, -1, 0.0001, 3, 6, '#ff4fd8'); queue(POS.gh.x, POS.gh.z + 14.6, 0.0001, 1, 3, 7, '#5a1a2a');
    const pm = new THREE.InstancedMesh(pg, m.black, posts.length), mt = new THREE.Matrix4();
    posts.forEach((p, i) => { mt.makeTranslation(p[0], 0, p[1]); pm.setMatrixAt(i, mt); }); yield; pm.castShadow = true; pm.name = 'live-qposts'; scene.add(pm);
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 0.02), new THREE.MeshStandardMaterial({ roughness: 0.6 }), belts.length), q = new THREE.Quaternion(), sc = V(1, 1, 1), cc = new THREE.Color();
    belts.forEach((b, i) => { const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), a = Math.atan2(-(b.b[1] - b.a[1]), b.b[0] - b.a[0]); q.setFromAxisAngle(V(0, 1, 0), a); sc.set(L - 0.1, 1, 1); mt.compose(V((b.a[0] + b.b[0]) / 2, 0.92, (b.a[1] + b.b[1]) / 2), q, sc); bm.setMatrixAt(i, mt); bm.setColorAt(i, cc.set(b.color)); }); yield;
    bm.name = 'live-qbelts'; scene.add(bm);
  } yield;

  // ── 밤: 놀이공원 안에서만 따뜻한 반구광(처음부터 장면에 있고 세기만 바꿈 → 다시 컴파일 없음) ──
  // 빛 개수가 바뀌면 모든 재질 셰이더가 다시 컴파일되므로 main.js 가 처음부터 같은 이름으로 만들어 둔 것을 쓴다(건물은 로비 동안 나중에 지어짐)
  const warm = scene0.getObjectByName('live-amwarm') || new THREE.HemisphereLight(); warm.color.set('#ffd9a0'); warm.groundColor.set('#5a4a30'); warm.intensity = 0; warm.name = 'live-amwarm'; if (!warm.parent) scene0.add(warm);

  // ── 라벨(미니맵) ──
  labels.push({ n: '놀이공원', x: 186, z: 0 }, { n: '회전목마', x: POS.ca.x, z: POS.ca.z }, { n: '바이킹', x: POS.vk.x, z: POS.vk.z }, { n: '대관람차', x: POS.fw.x, z: POS.fw.z }, { n: '자이로드롭', x: POS.dt.x, z: POS.dt.z }, { n: '후룹라이드', x: 284, z: 55 }, { n: '롤러코스터', x: 171.5, z: 40 }, ...scary.labels, ...bumper.labels, { n: '푸드코트', x: B.court.x, z: B.court.z }); yield;

  // ── 세션·탑승 ──
  // sess[rid] = t0(가장 먼저 탄 시각) | null. 여러 배가 따로 도는 기구(r.multi, 후룹라이드)는 { 배 번호: t0 }
  const sess = {}; for (const rid in rides) { sess[rid] = rides[rid].multi ? {} : null; yield; } yield;
  const tmpP = V(0, 0, 0), upV = V(0, 1, 0), fwdV = V(0, 0, 1);
  let posedAt = -1;
  const poseAll = (now) => { if (Math.abs(now - posedAt) < 2) return; posedAt = now; for (const [rid, r] of Object.entries(rides)) r.pose(now, sess[rid]); };
  const parse = (sit) => { if (typeof sit !== 'string' || !sit.startsWith('am:')) return null; const [, rid, i] = sit.split(':'); const r = rides[rid]; const n = +i; return r && Number.isInteger(n) && n >= 0 && n < r.seats.length ? { r, i: n, rid } : null; };
  const t0Of = (p) => (p.r.multi ? sess[p.rid][p.r.groupOf(p.i)] ?? null : sess[p.rid]);
  const e0 = (p, at, now) => (t0Of(p) ?? at ?? now);
  const out = { colliders, rects, seats, labels, rides, sess, scary, bumper, fireworks }; yield;
  // list: [{ sit, ra }] 나 + 다른 사람. 오래된 ra(운행 시간 + 10초 지남)는 무시
  out.setRiders = (list, now) => {
    const mn = {};
    for (const { sit, ra } of list) {
      const p = parse(sit); if (!p || !ra) continue; if (now - ra > (p.r.B + p.r.RUN + 10) * 1000 || ra > now + 5000) continue;
      if (p.r.multi) { const g = p.r.groupOf(p.i), o = (mn[p.rid] ||= {}); o[g] = Math.min(o[g] ?? Infinity, ra); } else mn[p.rid] = Math.min(mn[p.rid] ?? Infinity, ra);
    }
    for (const rid in rides) sess[rid] = rides[rid].multi ? mn[rid] || {} : mn[rid] ?? null;
  };
  const stateT = (r, t0, now) => { if (t0 == null) return 'idle'; const e = (now - t0) / 1000; if (e < r.B) return { wait: Math.ceil(r.B - e) }; return { run: Math.max(0, Math.ceil(r.B + r.RUN - e)) }; };
  // 상태: 'idle' | { wait: 남은 초 } | { run: 남은 초 }. 여러 배 기구는 타는 중인 배가 있으면 그 배, 아니면 idle(빈 배를 탈 수 있음)
  out.state = (rid, now) => { const r = rides[rid]; if (!r.multi) return stateT(r, sess[rid], now); for (const t0 of Object.values(sess[rid])) { const s = stateT(r, t0, now); if (s.wait) return s; } return 'idle'; }; yield;
  out.isRide = (sit) => !!parse(sit);
  out.wait = (sit, now) => { const p = parse(sit); if (!p) return null; const s = stateT(p.r, t0Of(p), now); return s === 'idle' ? null : s; }; // { wait: 남은 초 } | { run: 남은 초 } | null
  out.mountOf = (sit, now, pos, quat, eye) => {
    const p = parse(sit); if (!p) return false; poseAll(now);
    const a = p.r.seats[p.i]; a.getWorldPosition(pos); a.getWorldQuaternion(quat);
    tmpP.copy(upV).applyQuaternion(quat);
    if (eye) { eye.copy(pos).addScaledVector(tmpP, 1.3); eye.addScaledVector(fwdV.set(0, 0, 1).applyQuaternion(quat), 0.12); }
    pos.addScaledVector(tmpP, -0.46);
    return true;
  }; yield;
  out.arms = (sit, now) => { const p = parse(sit); return p ? p.r.arms(p.i, now, sess[p.rid]) : null; };
  // 탄 사람 화면 흔들림·바람(0..1): 드롭 낙하·바이킹 끝·코스터 빠를 때
  out.rush = (sit, now) => { const p = parse(sit); if (!p || !p.r.rush) return 0; return p.r.rush(now, t0Of(p)); };
  out.canLeave = (sit, now, at) => { const p = parse(sit); return !p || now - e0(p, at, now) < (p.r.B - 1.5) * 1000; };
  out.done = (sit, now, at) => { const p = parse(sit); return !!p && now - e0(p, at, now) > (p.r.B + p.r.RUN + 0.8) * 1000; };
  out.exit = (sit) => { const p = parse(sit); return p ? p.r.exit(p.i) : null; }; yield;
  out.nameOf = (sit) => parse(sit)?.r.name || '';
  out.status = (sit, now) => { const p = parse(sit); if (!p) return ''; const s = stateT(p.r, t0Of(p), now); return s === 'idle' ? '' : s.wait ? `출발까지 ${s.wait}초` : ''; };
  const CA = rides.ca;
  const caRunning = (now) => { const t0 = sess.ca; return t0 != null && now - t0 > (CA.B - 1) * 1000; };
  const dtRunning = (now) => { const t0 = sess.dt, r = rides.dt; return t0 != null && now - t0 > (r.B - 1) * 1000 && now - t0 < (r.B + r.RUN) * 1000; };
  // 탑승: 승강장(DECKS)·드롭 받침·회전목마 판 위에서 실제 자리 가까이 → { rid, i(가장 가까운 자리), d, name } | { rid, none }(자리가 떠나 있음) | null
  const REACH = { co: 4.3, cb: 4.3, vk: 9.5, fw: 4.5, lf: 5, dt: 2.4, ca: 1.6 }; yield;
  const onDeck = (id, x, z) => DECKS.some((d) => d.id === id && x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1);
  const nearSeatOf = (rid, x, z, taken) => {
    const r = rides[rid]; let bi = -1, bd = REACH[rid];
    r.seats.forEach((a, k) => { if (taken && taken(k)) return; amLV(a.getWorldPosition(tmpP)); const d = Math.hypot(tmpP.x - x, tmpP.z - z); if (d < bd) { bd = d; bi = k; } });
    return bi < 0 ? null : { i: bi, d: bd };
  };
  const zoneRides = (x, z) => {
    const c = [];
    if (onDeck('coaster', x, z)) c.push('co', 'cb');
    if (onDeck('viking', x, z)) c.push('vk');
    if (onDeck('ferris', x, z)) c.push('fw');
    if (onDeck('flume', x, z)) c.push('lf');
    const dd = Math.hypot(x - POS.dt.x, z - POS.dt.z); if (dd < 6.1 && dd > 2.5) c.push('dt');
    if (Math.hypot(x - POS.ca.x, z - POS.ca.z) < CA.R + 0.3) c.push('ca');
    return c;
  };
  out.station = (x, z, taken) => {
    const c = zoneRides(x, z); if (!c.length) return null;
    poseAll(Date.now()); let best = null;
    for (const rid of c) { const s2 = nearSeatOf(rid, x, z, taken ? (k) => taken.has(`am:${rid}:${k}`) : null); if (s2 && (!best || s2.d < best.d)) best = { rid, i: s2.i, d: s2.d, name: rides[rid].name }; }
    if (best) return best;
    const now = Date.now(), rid = c.find((r) => r !== 'ca' && out.state(r, now) !== 'idle' && !out.state(r, now).wait); return rid ? { rid, none: true, name: rides[rid].name } : null; // 열차가 떠나 있을 때만 '운행 중'
  }; yield;
  // taken(Set of 자리 id) → { id, name } | { msg } | null
  out.board = (x, z, now, taken) => {
    const s = out.station(x, z); if (!s) return null; const r = rides[s.rid];
    poseAll(now);
    if (r.multi) { const i = r.pickMulti((k) => taken.has(`am:${s.rid}:${k}`), now, sess[s.rid]); return typeof i === 'number' ? { id: `am:${s.rid}:${i}`, name: r.name } : i || { msg: '자리가 다 찼어요' }; }
    const t0 = sess[s.rid];
    if (s.none || (t0 != null && now - t0 > (r.B - 2) * 1000)) return { msg: '운행 중이에요, 끝나면 탈 수 있어요' };
    const f = out.station(x, z, taken);
    return f && !f.none && f.rid === s.rid ? { id: `am:${s.rid}:${f.i}`, name: r.name } : f && !f.none ? { id: `am:${f.rid}:${f.i}`, name: rides[f.rid].name } : { msg: '자리가 다 찼어요' };
  }; yield;
  out.onWet = null; // 후룹라이드 물보라: (배 번호, x, z, 세기 0..1)
  rides.lf.onSplash = (b, x, z, k) => out.onWet?.(b, x, z, k);
  out.boatOf = (sit) => { const p = parse(sit); return p && p.rid === 'lf' ? p.i >> 2 : -1; };
  out.isFlume = (sit) => parse(sit)?.rid === 'lf';
  // 바닥 높이: 회전목마 받침(0.32)·판(0.6), 승강장·계단(DECKS), 드롭 받침(0.5)
  out.ground = (x, z) => {
    if (x < AM.x0 - 1 || x > AM.x1) return 0;
    const d = Math.hypot(x - POS.ca.x, z - POS.ca.z); if (d < CA.R) return 0.6; if (d < CA.R + 0.7) return 0.32;
    const g = deckAt(x, z); if (g != null) return g;
    return Math.hypot(x - POS.dt.x, z - POS.dt.z) < 6.2 ? 0.5 : 0;
  }; yield;
  out.shopAt = (x, z) => SHOPS.find((s) => Math.hypot(x - s.x, z - s.z) < 2.4) || null;
  // 걷기: 통로·공원 땅
  out.inWalk = (x, z) => (x > CITY_WALK.x1 - 0.01 && x < AM.x0 + 1 && Math.abs(z) < PASS + 0.2) || (x >= AM.x0 && x <= AM.x1 && z >= AM.z0 && z <= AM.z1 && !inRR(x, z, 0));
  out.clampWalk = (P) => {
    if (P.x <= CITY_WALK.x1) return false;
    if (P.x < AM.x0 + 1.2) {
      const az = Math.abs(P.z); if (az <= PASS) return true;
      const dW = P.x - CITY_WALK.x1, dS = az - PASS, dE = AM.x0 + 1.2 - P.x;
      if (dW <= dS && dW <= dE) P.x = CITY_WALK.x1; else if (dE <= dS) P.x = AM.x0 + 1.2; else P.z = Math.sign(P.z) * PASS;
      return true;
    }
    const q = inRR(P.x, P.z, 1.2); if (q) { P.x = q.x; P.z = q.z; }
    if (!P.sit && dtRunning(Date.now())) { const dx = P.x - POS.dt.x, dz = P.z - POS.dt.z, d = Math.hypot(dx, dz); if (d < 6.7) { const k = 6.7 / (d || 1); P.x = POS.dt.x + (d ? dx : 0) * k; P.z = POS.dt.z + (d ? dz : -6.7) * (d ? k : 1); } } // 드롭이 돌면 받침 밖으로
    if (!P.sit && caRunning(Date.now())) { const dx = P.x - POS.ca.x, dz = P.z - POS.ca.z, d = Math.hypot(dx, dz), R2 = CA.R + 2.2; if (d < R2) { const k = R2 / (d || 1); P.x = POS.ca.x + (d ? dx : 0) * k; P.z = POS.ca.z + (d ? dz : R2) * (d ? k : 1); } } // 회전목마가 돌면 문이 닫히고 판 밖으로
    return true;
  }; yield;
  out.camBox = (x, z) => scary.camBox(x, z);
  let fxSndW = null, farT = 0, signT = 0;
  out.setFx = (o) => { fxSndW = o.sound; };
  // 거리 숨기기: 놀이공원이 장면에 바로 올린 움직이는 물체(기구·차·전구…)는 bake·칸 스트리밍 밖이라 어디서나 그려졌다.
  // 물체마다 감싸는 그룹을 두고, 카메라가 (보는 거리 + 물체 반지름) 밖이면 그룹째 숨긴다. 빛·폭죽·선로처럼 큰 것은 그대로
  const culls = [];
  {
    const bx = new THREE.Box3(), wp = V(0, 0, 0), bs = new THREE.Sphere(), VIEW = Q.view || 300;
    for (const o of [...scene.children]) {
      if (o.isLight || o.userData.noCull || o.userData.still) continue; // 인스턴스(열차·곤돌라·배)는 자리 물체가 숨으면 알아서 0 크기
      let light = false; o.traverse((q) => { if (q.isLight) light = true; }); if (light) continue;
      o.updateMatrixWorld(true); bx.setFromObject(o); if (bx.isEmpty()) continue; bx.getBoundingSphere(bs);
      if (bs.radius > 70) continue; // 선로·울타리 같은 큰 것
      const w = new THREE.Group(); w.name = 'cull-' + (o.name || 'am'); scene.remove(o); w.add(o); scene.add(w);
      culls.push({ w, o, off: bs.center.clone().sub(o.getWorldPosition(wp)), r: bs.radius, lim: VIEW + bs.radius + (bs.radius > 20 ? 120 : 0) }); yield;
    } yield;
  } yield;
  yield* splitAllStill(scene); // 울타리·선로·받침을 칸으로 쪼개 안개 너머·등 뒤는 안 그린다(main 이 streamer.add 로 등록)
  let cullT = 1;
  const cullTick = (cam, dt) => {
    if ((cullT += dt) < 0.3) return; cullT = 0;
    const wp = V(0, 0, 0);
    for (const c of culls) { c.o.getWorldPosition(wp).add(c.off); const v = wp.distanceTo(cam) < c.lim; if (c.w.visible !== v) c.w.visible = v; }
  };
  out.showNear = () => {};
  // 효과음: 기구들이 local 좌표로 부르니 위치 인자(x, y, z)를 세계로 바꿔 넘긴다
  let sndL = null, sndSrc = null;
  const wrapSnd = (snd) => {
    if (!snd) return null; if (snd === sndSrc) return sndL; sndSrc = snd;
    const cv = (a) => { if (a.length >= 3 && typeof a[0] === 'number' && typeof a[2] === 'number') { const q = amW(a[0], a[2]); a[0] = q.x; a[2] = q.z; } return a; };
    sndL = new Proxy(snd, { get(o, k) { const f = o[k]; if (typeof f !== 'function') return f; if (k === 'rumble') return (...a) => { const r = f.apply(o, a); return r && { ...r, set: (...b) => r.set(...cv(b)) }; }; return (...a) => f.apply(o, cv(a)); } });
    return sndL;
  };
  const camL = V(0, 0, 0), PL = { x: 0, z: 0 }; yield;
  out.tick = (t, dt, P, camW, riderSit, camera) => {
    cullTick(camW, dt);
    const cam = amLV(camL.copy(camW)); if (P) { Object.assign(PL, P); const q = amL(P.x, P.z); PL.x = q.x; PL.z = q.z; }
    const fxSnd = wrapSnd(fxSndW);
    const now = Date.now(), far = cam.x < 60;
    const inside = cam.x > AM.x0 - 20 && cam.x < AM.x1 + 20 && cam.z > AM.z0 - 20 && cam.z < AM.z1 + 20;
    if (camera) fireworks.update(now, camera, fxSndW);
    warm.intensity = (inside ? NOW.lamp * 1.1 : 0) + fireworks.flash * 0.6;
    bumper.update(dt, cam, now); scary.update(dt, P && PL, cam, far ? null : fxSnd, now);
    out.rushK = out.rush(riderSit, now); // 바람 소리·흔들림은 main.js rideFeel 이 속도·g 와 합쳐서
    farT += dt; if (far && farT < 0.25) return; farT = 0;
    poseAll(now);
    const rr = parse(riderSit);
    for (const [rid, r] of Object.entries(rides)) r.update?.(now, dt, cam, far ? null : fxSnd, rr?.rid === rid, sess[rid]);
    const k = 0.3 + 0.7 * NOW.lamp; for (const g of glowList) g.material.opacity = k;
    if (amuse.sign) amuse.sign.emissiveIntensity = NOW.lamp * 0.9;
    if ((signT += dt) > 0.5 && inside) { signT = 0; for (const rid in rides) { const s = out.state(rid, now); drawSign(rid, s === 'idle' ? (rid === 'ca' ? '말 옆에서 Shift' : rid === 'dt' ? '의자 앞에서 Shift' : '자리 옆에서 Shift') : s.wait ? `출발까지 ${s.wait}초` : `운행 중 · ${s.run}초`, s !== 'idle' && !s.wait); } }
  }; yield;
  out.hint = (P, holding) => {
    const s = !P.sit && out.station(P.x, P.z);
    if (s) { const st2 = out.state(s.rid, Date.now()); return s.none || (st2 !== 'idle' && !st2.wait) ? `${NAMES[s.rid]} running${st2.run ? '  ·  ' + st2.run + 's' : ''}` : st2 === 'idle' ? 'Shift  Ride ' + NAMES[s.rid] : `Shift  Ride ${NAMES[s.rid]}  ·  ${st2.wait}s`; }
    const sh = !P.sit && !holding && out.shopAt(P.x, P.z); if (sh) return 'Click  Buy ' + sh.name;
    if (!P.sit && P.bump == null && bumper.near(P.x, P.z, new Set()) != null) return 'Shift  Drive bumper car';
    return null;
  }; yield;
  // ── main.js 쪽 API(세계 좌표). 안쪽 함수끼리는 out.*(local)을 그대로 부르니 api 는 out 을 상속해 덮어쓴다 ──
  const Wp = (o) => o && { ...o, ...amW(o.x, o.z), ...(o.ry != null ? { ry: o.ry + AMX.ry } : {}) };
  const Lq = (x, z) => amL(x, z);
  const api = Object.create(out);
  Object.assign(api, { colliders: colliders.map(Wp), rects: rects.map(amRectW), seats: seats.map(Wp), labels: labels.map(Wp) });
  api.station = (x, z, taken) => { const q = Lq(x, z); return out.station(q.x, q.z, taken); };
  api.board = (x, z, now, taken) => { const q = Lq(x, z); return out.board(q.x, q.z, now, taken); };
  api.ground = (x, z) => { const q = Lq(x, z); return out.ground(q.x, q.z); }; yield;
  api.shopAt = (x, z) => { const q = Lq(x, z); return out.shopAt(q.x, q.z); };
  api.inWalk = (x, z) => { const q = Lq(x, z); return out.inWalk(q.x, q.z); };
  api.clampWalk = (P) => { const q = Lq(P.x, P.z), o = { x: q.x, z: q.z, sit: P.sit }; const r = out.clampWalk(o); if (r && (o.x !== q.x || o.z !== q.z)) { const w = amW(o.x, o.z); P.x = w.x; P.z = w.z; } return r; };
  api.camBox = (x, z) => { const q = Lq(x, z), b = out.camBox(q.x, q.z); return b && amRectW(b); };
  api.exit = (sit) => Wp(out.exit(sit)); yield;
  api.hint = (P, holding) => out.hint({ ...P, ...Lq(P.x, P.z) }, holding);
  Object.defineProperty(api, 'onWet', { get: () => out.onWet, set: (f) => { out.onWet = f && ((b, x, z, k) => { const q = amW(x, z); f(b, q.x, q.z, k); }); } });
  const bw = Object.create(bumper);
  bw.near = (x, z, taken) => { const q = Lq(x, z); return bumper.near(q.x, q.z, taken); };
  bw.enter = (i, uid) => Wp(bumper.enter(i, uid));
  bw.leave = () => Wp(bumper.leave());
  bw.carPos = (i) => Wp(bumper.carPos(i));
  bw.drive = (dt, thr, steer, snd) => Wp(bumper.drive(dt, thr, steer, wrapSnd(snd))); yield;
  api.bumper = bw;
  return api;
}
const amuse = {}; // 모듈 안 공유(간판 재질)
