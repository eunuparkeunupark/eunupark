// 놀이공원(EP WORLD PARK): 공원 동문 건너편, 동쪽 건물 줄 틈(lots.js 'amuse')으로 들어가는 둥근 사각형 땅(232×224m).
// 땅·판석 길·광장·벤치·가스등·나무는 map.js 가 amlayout.js 의 amuseDeco 로 공원과 같은 부품으로 깐다(밤 불빛 웅덩이·흔들기·과일 그대로).
// 여기는 울타리·입구(WORLD WORLD 간판)·기구(rides.js·coaster.js)·가게·귀신의 집 앞면·범퍼카 자리·푸드코트·탑승.
// 기구는 사람이 탔을 때만 운행: 기구마다 지금 탄 사람들의 탄 시각(P2P 상태 ra) 중 가장 이른 값 = 세션 시작 t0.
//   B 초 탑승 대기(이때만 타고 내림, "출발까지 N초") → RUN 초 운행 → 끝나면 모두 출구로. 아무도 없으면 멈춘 자세.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { NOW } from './daytime.js';
import { M, tex } from './bkit.js';
import { CITY_WALK } from './aquarium.js';
import { AM, PASS, inRR, rrPath, POS, STATIONS, SHOPS, BUILD } from './amlayout.js';
import { put, mats, rod, bulbs, fontTex, carousel, viking, ferris, dropTower } from './rides.js';
import { coaster, flume } from './coaster.js';

export { AM };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const NAMES = { co: 'Roller coaster', ca: 'Carousel', vk: 'Viking', fw: 'Ferris wheel', dt: 'Gyro drop', lf: 'Log flume' };

export function buildAmuse(statics, scene) {
  const m = mats(), colliders = [], rects = [], seats = [], labels = [];
  const st = new THREE.Group(); statics.add(st);
  const add = (o) => (st.add(o), o);
  const glowList = []; // 밤에 밝아지는 전구 묶음

  // ── 울타리: 흰 난간 + 빨간 기둥 머리(입구 통로만 비움) ──
  {
    const W = AM.x1 - AM.x0, H = AM.z1 - AM.z0, pts = [], c = new THREE.Path(); rrPath(c, AM.x0 + 0.4, AM.z0 + 0.4, AM.x1 - 0.4, AM.z1 - 0.4, AM.r - 0.4);
    for (const q of c.getSpacedPoints(Math.round(((W + H) * 2) / 2.6))) { if (q.x < AM.x0 + 1 && Math.abs(q.y) < PASS + 1) continue; pts.push(q); }
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8), m.white, pts.length), cm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), m.red, pts.length), mt = new THREE.Matrix4();
    pts.forEach((q, i) => { mt.makeTranslation(q.x, 0.6, q.y); pm.setMatrixAt(i, mt); mt.makeTranslation(q.x, 1.25, q.y); cm.setMatrixAt(i, mt); });
    pm.castShadow = true; pm.name = 'live-fence'; cm.name = 'live-fencecap'; scene.add(pm, cm);
    const rails = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), m.white, pts.length * 2); let ri = 0; const q = new THREE.Quaternion(), d = V(0, 0, 0);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(a.x - b.x, a.y - b.y); if (L > 4) continue; d.set(b.x - a.x, 0, b.y - a.y).normalize(); q.setFromUnitVectors(V(0, 1, 0), d); for (const y of [0.45, 1.05]) { mt.compose(V(a.x, y, a.y), q, V(1, L, 1)); rails.setMatrixAt(ri++, mt); } }
    rails.count = ri; rails.name = 'live-rails'; scene.add(rails);
  }

  // ── 입구: 파란 탑 둘 + 아치 + 양면 간판 WORLD WORLD(검정 WORLD + 초록 리본 흰 WORLD, EP 배너 모양) + 매표소 넷·회전문 ──
  {
    const gx = AM.x0 + 1.5, g = new THREE.Group(); g.position.set(gx, 0, 0); add(g);
    const blue = M('#0b5394', { rough: 0.4, metal: 0.2 }), tipM = M('#cc0000', { rough: 0.4 }), TZ = PASS + 1.6;
    for (const s of [-1, 1]) {
      g.add(put(mk(new THREE.CylinderGeometry(1.6, 1.9, 13, 20), blue), { position: V(0, 6.5, s * TZ) }));
      for (const y of [0.4, 3.2, 8, 12.6]) g.add(put(mk(new THREE.CylinderGeometry(1.78, 1.78, 0.36, 20), m.white), { position: V(0, y, s * TZ) }));
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.add(put(mk(new THREE.BoxGeometry(0.3, 0.9, 0.3), m.white), { position: V(Math.cos(a) * 1.7, 13.4, s * TZ + Math.sin(a) * 1.7) })); }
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
        g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.0), m.glass), { position: V(bx, 1.7, bz - s * 1.51), rotation: new THREE.Euler(0, s > 0 ? Math.PI : 0, 0) }));
        g.add(put(mk(new THREE.BoxGeometry(2.2, 0.08, 0.4), m.gold), { position: V(bx, 1.15, bz - s * 1.6) }));
        const tk = fontTex(256, 64, (x, w, h) => { x.fillStyle = '#0b5394'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 44px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TICKETS', w / 2, h / 2 + 2); });
        g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: tk, roughness: 0.5 })), { position: V(bx, 2.55, bz - s * 1.52), rotation: new THREE.Euler(0, s > 0 ? Math.PI : 0, 0) }));
        colliders.push({ x: gx + bx, z: bz, r: 2.0 });
      }
    }
    // 회전문 줄(사이로 지나갈 수 있음)
    for (let z = -6; z <= 6; z += 2) {
      g.add(put(mk(new THREE.BoxGeometry(0.5, 1.0, 1.0), m.steel), { position: V(5.5, 0.5, z) }));
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; rod(g, V(5.5, 0.95, z), V(5.5 + Math.cos(a) * 0.05, 0.95 + Math.sin(a) * 0.5, z + 0.6), 0.025, m.steel, 6); }
      colliders.push({ x: gx + 5.5, z, r: 0.45 });
    }
    // 아치(두 겹) + 간판
    const arc = new THREE.CatmullRomCurve3([V(0, 11, -TZ + 0.6), V(0, 14.4, -PASS * 0.5), V(0, 15.2, 0), V(0, 14.4, PASS * 0.5), V(0, 11, TZ - 0.6)]);
    g.add(mk(new THREE.TubeGeometry(arc, 48, 0.4, 10), blue));
    const arc2 = new THREE.CatmullRomCurve3(arc.points.map((p) => V(0, p.y - 1.3, p.z * 0.96)));
    g.add(mk(new THREE.TubeGeometry(arc2, 48, 0.2, 8), m.gold));
    const sign = fontTex(2048, 360, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.textBaseline = 'middle';
      const fit = (t, px, max) => { x.font = `900 ${px}px Montserrat, Outfit, sans-serif`; const m2 = x.measureText(t).width; if (m2 > max) { px = Math.floor(px * max / m2); x.font = `900 ${px}px Montserrat, Outfit, sans-serif`; } return x.measureText(t).width; };
      const a = fit('WORLD', 240, 880); x.fillStyle = '#111'; x.textAlign = 'left'; x.fillText('WORLD', 40, h / 2 + 12);
      const rx = 40 + a + 34, rw = w - rx - 30, t = 50;
      x.fillStyle = '#6aa84f'; x.beginPath(); x.moveTo(rx, t); x.lineTo(rx + rw, t); x.lineTo(rx + rw - 60, h / 2); x.lineTo(rx + rw, h - t); x.lineTo(rx, h - t); x.lineTo(rx + 48, h / 2); x.closePath(); x.fill();
      fit('WORLD', 170, rw - 200); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText('WORLD', rx + rw / 2 - 6, h / 2 + 10);
    }, '900 100px Montserrat');
    const sm = new THREE.MeshStandardMaterial({ map: sign, transparent: true, alphaTest: 0.4, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0 });
    const SW = 12.4, SH = SW * 360 / 2048;
    const back = mk(new THREE.BoxGeometry(0.4, SH + 0.8, SW + 0.8), m.white); back.position.set(0, 9.6, 0); g.add(back);
    const trim = mk(new THREE.BoxGeometry(0.5, SH + 1.0, SW + 1.0), blue); trim.position.set(0, 9.6, 0); trim.scale.set(0.7, 1, 1); g.add(trim);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), sm); b.position.set(s * 0.27, 9.6, 0); b.rotation.y = s * Math.PI / 2; g.add(b); }
    const bl = []; for (let i = 0; i <= 56; i++) { const q = arc.getPoint(i / 56); for (const s of [-1, 1]) bl.push(V(gx + s * 0.45, q.y + 0.45, q.z)); }
    for (let i = 0; i <= 30; i++) { const z = -SW / 2 - 0.4 + (i / 30) * (SW + 0.8); for (const s of [-1, 1]) for (const y of [9.6 - SH / 2 - 0.4, 9.6 + SH / 2 + 0.4]) bl.push(V(gx + s * 0.3, y, z)); }
    const gLights = bulbs(bl, 0.7, '#ffe2a0'); scene.add(gLights); glowList.push(gLights);
    amuse.sign = sm;
  }

  // ── 기구들 ──
  const rides = {
    ca: carousel(add, scene, POS.ca.x, POS.ca.z),
    vk: viking(add, scene, POS.vk.x, POS.vk.z),
    fw: ferris(add, scene, POS.fw.x, POS.fw.z),
    dt: dropTower(add, scene, POS.dt.x, POS.dt.z),
    co: coaster(add, scene),
    lf: flume(add, scene),
  };
  colliders.push({ x: POS.ca.x, z: POS.ca.z, r: 10.6 }); // 회전목마 난간
  rects.push({ x0: POS.vk.x - 10.6, x1: POS.vk.x + 10.6, z0: POS.vk.z - 5.6, z1: POS.vk.z + 5.6 }); // 바이킹 다리·발판
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) colliders.push({ x: POS.fw.x + sx * 3.6, z: POS.fw.z + sz * 14.5, r: 1.3 }); // 관람차 다리
  rects.push({ x0: POS.fw.x - 5.8, x1: POS.fw.x + 2.2, z0: POS.fw.z - 3.5, z1: POS.fw.z + 3.5 }); // 관람차 탑승장
  colliders.push({ x: POS.dt.x, z: POS.dt.z, r: 6.4 }); // 드롭 링·탑
  colliders.push(...rides.co.colliders, ...rides.lf.colliders); rects.push(...rides.co.rects, ...rides.lf.rects);
  // 탑승 원 + 기구 안내판(이름·상태)
  const ringM = new THREE.MeshBasicMaterial({ color: '#6aa84f', transparent: true, opacity: 0.9, depthWrite: false });
  const boardSigns = {};
  for (const [rid, s] of Object.entries(STATIONS)) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 40).rotateX(-Math.PI / 2), ringM); r.position.set(s.x, 0.045, s.z); r.name = 'live-ring'; scene.add(r);
    // 안내판: 탑승 원 옆 기둥 위, 글자는 매 초 다시 그림(이름 + 대기/운행)
    const c = document.createElement('canvas'); c.width = 512; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 });
    const pg = new THREE.Group(); pg.position.set(s.x + 1.9, 0, s.z); pg.rotation.y = Math.atan2(POS.ca.x - s.x, POS.ca.z - s.z); add(pg);
    pg.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), m.black), { position: V(0, 1.3, 0) }));
    pg.add(put(mk(new THREE.BoxGeometry(1.7, 0.7, 0.08), m.black), { position: V(0, 2.55, -0.05) }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), bm); face.position.set(pg.position.x, 2.55, pg.position.z); face.rotation.y = pg.rotation.y; face.translateZ(0.0); face.name = 'live-rsign'; scene.add(face);
    const back = face.clone(); back.rotation.y += Math.PI; back.position.copy(face.position); back.translateZ(0.11); scene.add(back);
    boardSigns[rid] = { c, t, last: '' };
  }
  const drawSign = (rid, text2, hot) => {
    const S = boardSigns[rid], key = text2 + hot; if (S.last === key) return; S.last = key;
    const x = S.c.getContext('2d'), w = 512, h = 192; x.fillStyle = '#111316'; x.fillRect(0, 0, w, h); x.fillStyle = '#6aa84f'; x.fillRect(0, 0, 14, h);
    x.fillStyle = '#fff'; x.font = '800 64px Outfit, Montserrat, sans-serif'; x.textBaseline = 'middle'; x.fillText(NAMES[rid].toUpperCase(), 40, 62);
    x.fillStyle = hot ? '#ffb000' : '#9fe28a'; x.font = '700 48px Outfit, Montserrat, sans-serif'; x.fillText(text2, 40, 140); S.t.needsUpdate = true;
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
    const sg = fontTex(512, 128, (c, w, h) => { c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cc0000'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#cc0000'; c.font = '700 70px Outfit, Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, w / 2, h / 2 + 4); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5 })); sgn.position.set(0, 3.75, 0.25); sgn.rotation.x = -0.1; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(2.7, 0.7, 0.06), m.white), { position: V(0, 3.75, 0.2) }));
    items(g);
    const bl = []; for (let i = 0; i <= 10; i++) { const u = i / 10, wx = -1.8 + u * 3.6, wy = 2.75 - Math.sin(u * Math.PI) * 0.18; const p = V(wx, wy, 1.25).applyAxisAngle(V(0, 1, 0), ry).add(V(x, 0, z)); bl.push(p); }
    const lb = bulbs(bl, 0.4, '#ffe9a8'); scene.add(lb); glowList.push(lb);
    const c = Math.cos(ry), s = Math.sin(ry); rects.push({ x0: x - 2.1 * Math.abs(c) - 1.0 * Math.abs(s), x1: x + 2.1 * Math.abs(c) + 1.0 * Math.abs(s), z0: z - 2.1 * Math.abs(s) - 1.0 * Math.abs(c), z1: z + 2.1 * Math.abs(s) + 1.0 * Math.abs(c) });
  };
  stall(BUILD.churro.x, BUILD.churro.z, BUILD.churro.ry, 'CHURROS', '#cc0000', (g) => { const ch = M('#c98a3a', { rough: 0.7 }); for (let k = 0; k < 7; k++) { const o = mk(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), ch); o.position.set(-1.2 + k * 0.12, 1.66, 0.2); o.rotation.z = 0.2; g.add(o); } g.add(put(mk(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 12), m.white), { position: V(-0.85, 1.53, 0.2) })); });
  stall(BUILD.cotton.x, BUILD.cotton.z, BUILD.cotton.ry, 'COTTON CANDY', '#e88fb6', (g) => { const pinks = [M('#ffb3d1', { rough: 0.95 }), M('#b8e2ff', { rough: 0.95 }), M('#fff1a8', { rough: 0.95 })]; for (let k = 0; k < 6; k++) { const s = mk(new THREE.IcosahedronGeometry(0.2, 1), pinks[k % 3]); s.position.set(-1.1 + k * 0.42, 1.85, 0.25); g.add(s); g.add(put(mk(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), m.white), { position: V(-1.1 + k * 0.42, 1.55, 0.25) })); } g.add(put(mk(new THREE.CylinderGeometry(0.45, 0.3, 0.35, 20), m.steel), { position: V(0.9, 1.55, 0) })); });
  stall(BUILD.icecream.x, BUILD.icecream.z, BUILD.icecream.ry, 'ICE CREAM', '#6fa8dc', (g) => { const fl = ['#fff3d6', '#ffb3c6', '#8a5a3a', '#b6e3a8', '#ffe599'].map((c) => M(c, { rough: 0.6 })); for (let k = 0; k < 5; k++) { g.add(put(mk(new THREE.BoxGeometry(0.42, 0.12, 0.32), m.steel), { position: V(-1.2 + k * 0.5, 1.4, 0.15) })); g.add(put(mk(new THREE.SphereGeometry(0.15, 12, 8, 0, TAU, 0, Math.PI / 2), fl[k]), { position: V(-1.2 + k * 0.5, 1.45, 0.15), scale: V(1.2, 0.8, 0.9) })); } const cone = mk(new THREE.ConeGeometry(0.5, 1.6, 16), M('#d8a45c', { rough: 0.8 })); cone.rotation.x = Math.PI; cone.position.set(0, 4.9, 0.2); g.add(cone); g.add(put(mk(new THREE.SphereGeometry(0.62, 16, 12), fl[1]), { position: V(0, 5.95, 0.2) })); });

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
    const sg = fontTex(1024, 192, (c, ww, hh) => { c.fillStyle = roofC; c.fillRect(0, 0, ww, hh); c.fillStyle = '#fff'; c.font = '700 130px Outfit, Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, ww / 2, hh / 2 + 6); });
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, w * 0.8 * 0.1875), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5, emissive: '#fff', emissiveMap: sg, emissiveIntensity: 0.1 })); sgn.position.set(0, h + 0.9, -d / 2 + 0.2); sgn.rotation.y = Math.PI; g.add(sgn);
    g.add(put(mk(new THREE.BoxGeometry(w * 0.82, w * 0.82 * 0.1875 + 0.15, 0.12), trim), { position: V(0, h + 0.9, -d / 2 + 0.28) }));
    // 계산대(창 안쪽)
    g.add(put(mk(new THREE.BoxGeometry(w - 1.2, 1.0, 0.6), trim), { position: V(0, 0.7, -d / 2 + 0.7) }));
    rects.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    return g;
  };
  const B = BUILD;
  const diner = shop(B.diner.x, B.diner.z, B.diner.w, B.diner.d, 5, 'EP DINER', '#f4f2ec', '#cc0000');
  // 식당 안: 메뉴판·빨간 부스·지붕 위 큰 핫도그
  diner.add(put(mk(new THREE.BoxGeometry(B.diner.w - 3, 1.8, 0.1), M('#222')), { position: V(0, 2.9, B.diner.d / 2 - 0.25) }));
  const menu = fontTex(512, 256, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe599'; c.font = '700 44px Outfit, sans-serif'; c.textAlign = 'left'; ['CORN DOG  3', 'BURGER  6', 'FRIES  3', 'SODA  2'].forEach((t, i) => c.fillText(t, 30, 50 + i * 55)); });
  diner.add(put(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshStandardMaterial({ map: menu, emissive: '#fff', emissiveMap: menu, emissiveIntensity: 0.3 })), { position: V(-2.6, 2.9, B.diner.d / 2 - 0.31), rotation: new THREE.Euler(0, Math.PI, 0) }));
  for (const sx of [-5, -1.5, 2, 5.5]) { // 부스(창 안쪽, 밖에서 보임)
    diner.add(put(mk(new THREE.BoxGeometry(1.4, 0.06, 0.8), m.white), { position: V(sx, 0.95, 0.6) }));
    diner.add(put(mk(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), m.steel), { position: V(sx, 0.55, 0.6) }));
    for (const dz of [-0.75, 1.95]) diner.add(put(mk(new THREE.BoxGeometry(1.5, 1.1, 0.5), M('#b20000', { rough: 0.45 })), { position: V(sx, 0.75, dz) }));
  }
  const cd = new THREE.Group(); cd.position.set(4, 5 + 1.8, 0); cd.scale.setScalar(1.5); diner.add(cd);
  cd.add(put(mk(new THREE.CapsuleGeometry(0.42, 2.2, 6, 14), M('#d9993f', { rough: 0.7 })), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), M('#e8d6b0')), { position: V(1.5, 0, 0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  cd.add(put(mk(new THREE.TorusGeometry(0.4, 0.05, 6, 20, Math.PI * 1.6), M('#cc0000')), { position: V(-0.4, 0.3, 0.1), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  const goods = shop(B.goods.x, B.goods.z, B.goods.w, B.goods.d, 4.6, 'GOODS', '#ffe599', '#0b5394', Math.PI);
  const plushC = ['#e69138', '#ffffff', '#3b3b3b', '#f1c232'];
  for (let k = 0; k < 9; k++) { const p = new THREE.Group(); p.position.set(-4.2 + k * 1.05, 1.45, -B.goods.d / 2 + 1.0); goods.add(p); const c = M(plushC[k % 4], { rough: 0.9 }); p.add(put(mk(new THREE.SphereGeometry(0.3, 12, 10), c), { scale: V(1, 0.9, 0.9) })); p.add(put(mk(new THREE.SphereGeometry(0.24, 12, 10), c), { position: V(0, 0.38, 0) })); for (const s of [-0.13, 0.13]) { p.add(put(mk(new THREE.ConeGeometry(0.08, 0.14, 4), c), { position: V(s, 0.6, 0) })); p.add(put(mk(new THREE.SphereGeometry(0.03, 6, 5), M('#111')), { position: V(s * 0.6, 0.42, -0.21) })); } }
  const balloonCols = ['#cc0000', '#e69138', '#f1c232', '#6aa84f', '#1474c8', '#674ea7', '#ff6fa3'].map((c) => M(c, { rough: 0.2, metal: 0.05 }));
  const bun = new THREE.Group(); bun.position.set(B.goods.x + 8.5, 0, B.goods.z + 6); add(bun);
  for (let k = 0; k < 18; k++) { const a = k * 2.4, r = 0.25 + (k % 4) * 0.2, y = 3.3 + (k % 5) * 0.34; const b = mk(new THREE.SphereGeometry(0.34, 14, 12), balloonCols[k % 7]); b.scale.set(1, 1.18, 1); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); bun.add(b); rod(bun, V(0, 1.1, 0), V(b.position.x, y - 0.4, b.position.z), 0.006, m.white, 3); }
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
      add(put(mk(new THREE.ConeGeometry(1.7, 0.6, 8, 1, true), paraM), { position: V(tx, 2.45, tz) }));
      colliders.push({ x: tx, z: tz, r: 0.55 });
      for (let k = 0; k < 4; k++) {
        const b = k * Math.PI / 2 + Math.PI / 4, sx = tx + Math.sin(b) * 1.0, sz = tz + Math.cos(b) * 1.0, ry = b + Math.PI;
        const ch = new THREE.Group(); ch.position.set(sx, 0, sz); ch.rotation.y = ry; add(ch);
        ch.add(put(mk(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 14), chairM), { position: V(0, 0.46, 0) }));
        for (const dx of [-0.15, 0.15]) for (const dz of [-0.15, 0.15]) ch.add(put(mk(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 6), m.steel), { position: V(dx, 0.23, dz) }));
        ch.add(put(mk(new THREE.BoxGeometry(0.44, 0.38, 0.04), chairM), { position: V(0, 0.7, -0.21) }));
        seats.push({ id: `am:t:${ti}:${k}`, x: sx, z: sz, ry, out: 0.7 });
      }
    }
    // 가운데 푸드트럭 간판 기둥
    const sg = fontTex(512, 128, (c, w, h) => { c.fillStyle = '#cc0000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 76px Outfit, Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FOOD COURT', w / 2, h / 2 + 4); });
    add(put(mk(new THREE.CylinderGeometry(0.12, 0.14, 4, 10), m.black), { position: V(C.x, 2, C.z) })); colliders.push({ x: C.x, z: C.z, r: 0.3 });
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.5, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: sg, emissiveIntensity: 0.2 })); b.position.set(C.x, 3.7, C.z); b.rotation.y = (k / 3) * Math.PI; b.translateZ(0.0); add(b); }
  }

  // ── 귀신의 집(앞면만, 안은 다음에, 1.6배): 북서, 회전목마 쪽(남동)을 봄 ──
  {
    const HX = POS.gh.x, HZ = POS.gh.z, GS = 1.6;
    const g = new THREE.Group(); g.position.set(HX, 0, HZ); g.rotation.y = 0.6; g.scale.setScalar(GS); add(g); // 로컬 +z 가 (sin .63, cos .63) = 남동(회전목마 쪽)
    const FW = 13, FH = 8.4, D = 9;
    const wall = M('#2a2a2c', { rough: 0.85 });
    g.add(put(mk(new THREE.BoxGeometry(FW - 0.4, FH - 1, D), wall), { position: V(0, (FH - 1) / 2, -D / 2) }));
    // 앞면: 검정 → #434343 그라데이션 + 흰 SCARYSCARY HOUSE + 어두운 아치 통로
    const face = fontTex(1024, 680, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000000'); gr.addColorStop(1, '#434343'); x.fillStyle = gr;
      x.beginPath(); x.moveTo(0, h); x.lineTo(0, 90); for (let i = 0; i <= 12; i++) x.lineTo((i / 12) * w, 70 + (i % 2 ? 40 : 0) + Math.sin(i * 1.7) * 14); x.lineTo(w, h); x.closePath(); x.fill();
      for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; x.fillRect(Math.random() * w, 90 + Math.random() * (h - 90), 30 + Math.random() * 90, 2); }
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 132px Outfit, Montserrat, sans-serif';
      x.fillText('SCARYSCARY', w / 2, 200); x.fillText('HOUSE', w / 2, 330);
      // 흘러내림
      for (let i = 0; i < 16; i++) { const px = 150 + i * 46 + (i % 3) * 7; x.fillRect(px, 258 + (i % 2) * 6, 6, 18 + (i * 13) % 26); x.beginPath(); x.arc(px + 3, 278 + (i % 2) * 6 + (i * 13) % 26, 5, 0, TAU); x.fill(); }
      // 아치 통로(그림으로 테두리, 실제 구멍은 메시)
      x.fillStyle = '#000'; x.beginPath(); x.moveTo(w / 2 - 120, h); x.lineTo(w / 2 - 120, h - 190); x.arc(w / 2, h - 190, 120, Math.PI, 0); x.lineTo(w / 2 + 120, h); x.closePath(); x.fill();
      x.strokeStyle = '#6aa84f'; x.lineWidth = 10; x.stroke();
    }, '800 100px Outfit');
    const facade = new THREE.Mesh(new THREE.PlaneGeometry(FW, FW * 680 / 1024), new THREE.MeshStandardMaterial({ map: face, transparent: true, alphaTest: 0.5, roughness: 0.8 })); facade.position.set(0, (FW * 680 / 1024) / 2, 0.02); facade.castShadow = true; g.add(facade);
    g.add(put(mk(new THREE.BoxGeometry(FW, FW * 680 / 1024 - 1, 0.3), M('#1a1a1a')), { position: V(0, (FW * 680 / 1024 - 1) / 2, -0.17) }));
    // 통로 안쪽 어둠
    const dark = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.2, 3), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide })); dark.position.set(0, 1.6, -1.45); g.add(dark);
    // 유령(왼쪽 위): 둥근 머리 + 물결 밑단 + 검은 눈·입
    const ghost = new THREE.Group(); ghost.position.set(-4.6, FW * 680 / 1024 + 0.8, -0.3); g.add(ghost);
    const gM = M('#fbfbfb', { rough: 0.6 });
    const gp = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = 1.1 - t * 2.4, r = t < 0.45 ? Math.sin((t / 0.45) * Math.PI / 2) * 1.0 : 1.0 + (t - 0.45) * 0.25; gp.push(new THREE.Vector2(Math.max(0.01, r), y)); }
    const gb = new THREE.LatheGeometry(gp, 24), gpos = gb.attributes.position; for (let i = 0; i < gpos.count; i++) { const y = gpos.getY(i); if (y < -1.1) { const a = Math.atan2(gpos.getZ(i), gpos.getX(i)); gpos.setY(i, y + Math.sin(a * 6) * 0.18); } } gb.computeVertexNormals();
    ghost.add(mk(gb, gM));
    for (const s of [-0.32, 0.32]) ghost.add(put(mk(new THREE.SphereGeometry(0.17, 10, 8), M('#111')), { position: V(s, 0.55, 0.88), scale: V(0.8, 1.2, 0.5) }));
    ghost.add(put(mk(new THREE.SphereGeometry(0.16, 10, 8), M('#111')), { position: V(0, 0.05, 0.95), scale: V(1, 1.3, 0.5) }));
    for (const s of [-1, 1]) ghost.add(put(mk(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), gM), { position: V(s * 1.05, -0.1, 0.1), rotation: new THREE.Euler(0, 0, s * 1.1) }));
    ghost.name = 'live-ghost'; // 둥실
    // 좀비 머리(오른쪽 위) + 분홍 뇌
    const zom = new THREE.Group(); zom.position.set(4.4, FW * 680 / 1024 + 0.6, -0.3); g.add(zom);
    const zM = M('#7fb069', { rough: 0.7 }), brainM = M('#ff9ec4', { rough: 0.5 });
    zom.add(put(mk(new THREE.SphereGeometry(1.15, 20, 16), zM), { scale: V(1, 1.05, 0.95) }));
    for (let k = 0; k < 12; k++) { const a = k * 0.9, b = mk(new THREE.SphereGeometry(0.34, 10, 8), brainM); b.position.set(Math.cos(a) * 0.5 * (k % 3 ? 1 : 0.5), 0.95 + (k % 2) * 0.12, Math.sin(a) * 0.45 - 0.05); b.scale.set(1.3, 0.7, 0.8); zom.add(b); }
    for (const s of [-0.42, 0.42]) { zom.add(put(mk(new THREE.SphereGeometry(0.26, 12, 10), M('#fffbe6')), { position: V(s, 0.15, 0.95) })); zom.add(put(mk(new THREE.SphereGeometry(0.1, 8, 6), M('#b00')), { position: V(s * 1.05, 0.12, 1.18) })); }
    zom.add(put(mk(new THREE.BoxGeometry(0.9, 0.22, 0.2), M('#2a1010')), { position: V(0, -0.45, 1.0), rotation: new THREE.Euler(0, 0, 0.12) }));
    for (let k = 0; k < 4; k++) zom.add(put(mk(new THREE.BoxGeometry(0.12, 0.16, 0.08), M('#fffbe6')), { position: V(-0.3 + k * 0.2, -0.36, 1.08) }));
    zom.add(put(mk(new THREE.BoxGeometry(0.06, 0.6, 0.06), M('#3a2a20')), { position: V(-0.7, 0.5, 0.85), rotation: new THREE.Euler(0, 0, 0.5) })); // 꿰맨 자국
    // 해골 손: 양 옆 가장자리를 손바닥으로 붙잡고 손가락이 앞면으로 감김
    const bone = M('#ece6d4', { rough: 0.6 });
    for (const s of [-1, 1]) {
      const hg = new THREE.Group(); hg.position.set(s * (FW / 2 + 0.15), 4.2, -0.6); hg.rotation.y = s > 0 ? 0 : Math.PI; g.add(hg); hg.scale.setScalar(1.7);
      // 손바닥 뼈(옆면에 붙음) + 팔뚝 두 뼈(뒤로)
      for (let k = 0; k < 4; k++) rod(hg, V(0.12, -0.35 + k * 0.08, -0.1), V(0.12, -0.15 + k * 0.23, 0.25), 0.035, bone, 6);
      rod(hg, V(0.16, -0.45, -0.1), V(0.3, -1.6, -1.2), 0.07, bone, 8); rod(hg, V(0.08, -0.4, -0.05), V(0.18, -1.55, -1.25), 0.055, bone, 8);
      hg.add(put(mk(new THREE.SphereGeometry(0.1, 8, 6), bone), { position: V(0.12, -0.42, -0.08) }));
      for (let k = 0; k < 4; k++) { // 손가락: 앞면 가장자리를 넘어 앞쪽으로 구부러짐
        const y = -0.15 + k * 0.23, a = V(0.12, y, 0.25), b = V(0.05, y + 0.03, 0.55), c = V(-0.22, y, 0.62), d = V(-0.42, y - 0.06, 0.55);
        rod(hg, a, b, 0.035, bone, 6); rod(hg, b, c, 0.03, bone, 6); rod(hg, c, d, 0.026, bone, 6);
        for (const p of [a, b, c]) hg.add(put(mk(new THREE.SphereGeometry(0.045, 6, 5), bone), { position: p }));
      }
      rod(hg, V(0.15, -0.4, 0.05), V(0.3, -0.5, 0.45), 0.035, bone, 6); rod(hg, V(0.3, -0.5, 0.45), V(0.05, -0.55, 0.6), 0.03, bone, 6); // 엄지
    }
    // 앞 초록 등(밤)
    const gl = bulbs([V(-2.2, 3.6, 0.3), V(2.2, 3.6, 0.3), V(-5.5, 1.2, 0.6), V(5.5, 1.2, 0.6)].map((p) => p.multiplyScalar(GS).applyAxisAngle(V(0, 1, 0), 0.6).add(V(HX, 0, HZ))), 3.4, '#8dff7a'); scene.add(gl); glowList.push(gl);
    // 걷기: 건물 덩어리(돌린 사각형을 원 세 개로) + 통로 1.5m 에서 막힘
    for (const lx of [-4.2, 0, 4.2]) { const p = V(lx * GS, 0, (-D / 2) * GS).applyAxisAngle(V(0, 1, 0), 0.6); colliders.push({ x: HX + p.x, z: HZ + p.z, r: 4.6 * GS }); }
    amuse.ghost = ghost;
  }
  // ── 범퍼카 자리(준비 중): 낮은 펜스 + 안내판 ──
  {
    const g = new THREE.Group(); g.position.set(POS.bc.x, 0, POS.bc.z); add(g);
    const fM = M('#f1c232', { rough: 0.5 }), dM = M('#1b1c1f');
    for (const [x0, z0, x1, z1] of [[-14, -10, 14, -10], [14, -10, 14, 10], [14, 10, -14, 10], [-14, 10, -14, 1.5], [-14, -1.5, -14, -10]]) { rod(g, V(x0, 0.5, z0), V(x1, 0.5, z1), 0.12, fM, 8); rod(g, V(x0, 0.9, z0), V(x1, 0.9, z1), 0.06, dM, 6); }
    g.add(put(mk(new THREE.BoxGeometry(27.6, 0.06, 19.6), M('#3a3d42', { rough: 0.6 })), { position: V(0, 0.03, 0) }));
    const sg = fontTex(1024, 384, (c, w, h) => { c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { c.fillStyle = i % 2 ? '#f1c232' : '#1b1c1f'; c.beginPath(); c.moveTo(i * 60, 0); c.lineTo(i * 60 + 30, 0); c.lineTo(i * 60 - 10, 40); c.lineTo(i * 60 - 40, 40); c.fill(); c.beginPath(); c.moveTo(i * 60, h - 40); c.lineTo(i * 60 + 30, h - 40); c.lineTo(i * 60 - 10, h); c.lineTo(i * 60 - 40, h); c.fill(); } c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 110px Outfit, sans-serif'; c.fillText('BUMPER CARS', w / 2, h / 2 - 40); c.fillStyle = '#f1c232'; c.font = '700 70px Outfit, sans-serif'; c.fillText('COMING SOON', w / 2, h / 2 + 70); });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.25), new THREE.MeshStandardMaterial({ map: sg, roughness: 0.6 })); board.position.set(-14.3, 2.5, 0); board.rotation.y = -Math.PI / 2; g.add(board);
    for (const s of [-2.6, 2.6]) g.add(put(mk(new THREE.BoxGeometry(0.1, 3.6, 0.1), dM), { position: V(-14.25, 1.8, s) }));
    rects.push({ x0: POS.bc.x - 14, x1: POS.bc.x + 14, z0: POS.bc.z - 10, z1: POS.bc.z + 10 });
  }

  // ── 밤: 놀이공원 안에서만 따뜻한 반구광(처음부터 장면에 있고 세기만 바꿈 → 다시 컴파일 없음) ──
  const warm = new THREE.HemisphereLight('#ffd9a0', '#5a4a30', 0); warm.name = 'live-amwarm'; scene.add(warm);

  // ── 라벨(미니맵) ──
  labels.push({ n: '놀이공원', x: 172, z: 0 }, { n: '회전목마', x: POS.ca.x, z: POS.ca.z }, { n: '바이킹', x: POS.vk.x, z: POS.vk.z }, { n: '대관람차', x: POS.fw.x, z: POS.fw.z }, { n: '자이로드롭', x: POS.dt.x, z: POS.dt.z }, { n: '후룹라이드', x: 254, z: 72 }, { n: '롤러코스터', x: 174, z: 42 }, { n: '귀신의 집', x: POS.gh.x, z: POS.gh.z }, { n: '푸드코트', x: B.court.x, z: B.court.z });

  // ── 세션·탑승 ──
  const sess = {}; for (const rid in rides) sess[rid] = null;
  const tmpP = V(0, 0, 0), upV = V(0, 1, 0), fwdV = V(0, 0, 1);
  let posedAt = -1;
  const poseAll = (now) => { if (Math.abs(now - posedAt) < 2) return; posedAt = now; for (const [rid, r] of Object.entries(rides)) r.pose(now, sess[rid]); };
  const parse = (sit) => { if (typeof sit !== 'string' || !sit.startsWith('am:')) return null; const [, rid, i] = sit.split(':'); const r = rides[rid]; const n = +i; return r && Number.isInteger(n) && n >= 0 && n < r.seats.length ? { r, i: n, rid } : null; };
  const e0 = (rid, at, now) => (sess[rid] ?? at ?? now);
  const out = { colliders, rects, seats, labels, rides, sess };
  // list: [{ sit, ra }] 나 + 다른 사람. 오래된 ra(운행 시간 + 10초 지남)는 무시
  out.setRiders = (list, now) => {
    const mn = {};
    for (const { sit, ra } of list) { const p = parse(sit); if (!p || !ra) continue; if (now - ra > (p.r.B + p.r.RUN + 10) * 1000 || ra > now + 5000) continue; mn[p.rid] = Math.min(mn[p.rid] ?? Infinity, ra); }
    for (const rid in rides) sess[rid] = mn[rid] ?? null;
  };
  // 상태: 'idle' | { wait: 남은 초 } | { run: 남은 초 }
  out.state = (rid, now) => { const r = rides[rid], t0 = sess[rid]; if (t0 == null) return 'idle'; const e = (now - t0) / 1000; if (e < r.B) return { wait: Math.ceil(r.B - e) }; return { run: Math.max(0, Math.ceil(r.B + r.RUN - e)) }; };
  out.isRide = (sit) => !!parse(sit);
  out.mountOf = (sit, now, pos, quat, eye) => {
    const p = parse(sit); if (!p) return false; poseAll(now);
    const a = p.r.seats[p.i]; a.getWorldPosition(pos); a.getWorldQuaternion(quat);
    tmpP.copy(upV).applyQuaternion(quat);
    if (eye) { eye.copy(pos).addScaledVector(tmpP, 1.3); eye.addScaledVector(fwdV.set(0, 0, 1).applyQuaternion(quat), 0.12); }
    pos.addScaledVector(tmpP, -0.46);
    return true;
  };
  out.arms = (sit, now) => { const p = parse(sit); return p ? p.r.arms(p.i, now, sess[p.rid]) : null; };
  out.canLeave = (sit, now, at) => { const p = parse(sit); return !p || now - e0(p.rid, at, now) < (p.r.B - 1.5) * 1000; };
  out.done = (sit, now, at) => { const p = parse(sit); return !!p && now - e0(p.rid, at, now) > (p.r.B + p.r.RUN + 0.8) * 1000; };
  out.exit = (sit) => { const p = parse(sit); return p ? p.r.exit(p.i) : null; };
  out.nameOf = (sit) => parse(sit)?.r.name || '';
  out.status = (sit, now) => { const p = parse(sit); if (!p) return ''; const s = out.state(p.rid, now); return s === 'idle' ? '' : s.wait ? `출발까지 ${s.wait}초` : ''; };
  out.station = (x, z) => { for (const [rid, s] of Object.entries(STATIONS)) if (Math.hypot(x - s.x, z - s.z) < 1.6) return { rid, name: rides[rid].name }; return null; };
  // taken(Set of 자리 id) → { id, name } | { msg } | null
  out.board = (x, z, now, taken) => {
    const s = out.station(x, z); if (!s) return null; const r = rides[s.rid], t0 = sess[s.rid];
    if (t0 != null && now - t0 > (r.B - 2) * 1000) return { msg: '운행 중이에요, 끝나면 탈 수 있어요' };
    poseAll(now);
    const i = r.pick((k) => taken.has(`am:${s.rid}:${k}`), x, z);
    return i == null ? { msg: '자리가 다 찼어요' } : { id: `am:${s.rid}:${i}`, name: r.name };
  };
  out.onWet = null; // 후룹라이드 물보라: (배 번호, x, z)
  rides.lf.onSplash = (b, x, z) => out.onWet?.(b, x, z);
  out.boatOf = (sit) => { const p = parse(sit); return p && p.rid === 'lf' ? p.i >> 2 : -1; };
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
    return true;
  };
  out.camBox = () => null;
  let fxSnd = null, farT = 0, signT = 0;
  out.setFx = (o) => { fxSnd = o.sound; };
  out.showNear = () => {};
  out.tick = (t, dt, P, cam, riderSit) => {
    const now = Date.now(), far = cam.x < 60;
    const inside = cam.x > AM.x0 - 20 && cam.x < AM.x1 + 20 && cam.z > AM.z0 - 20 && cam.z < AM.z1 + 20;
    warm.intensity = inside ? NOW.lamp * 1.1 : 0;
    farT += dt; if (far && farT < 0.25) return; farT = 0;
    poseAll(now);
    const rr = parse(riderSit);
    for (const [rid, r] of Object.entries(rides)) r.update?.(now, dt, cam, far ? null : fxSnd, rr?.rid === rid, sess[rid]);
    const k = 0.3 + 0.7 * NOW.lamp; for (const g of glowList) g.material.opacity = k;
    if (amuse.sign) amuse.sign.emissiveIntensity = NOW.lamp * 0.9;
    if (amuse.ghost) { const gh = amuse.ghost; gh.userData.y0 ??= gh.position.y; gh.position.y = gh.userData.y0 + Math.sin(now / 900) * 0.25; }
    if ((signT += dt) > 0.5 && inside) { signT = 0; for (const rid in rides) { const s = out.state(rid, now); drawSign(rid, s === 'idle' ? 'Shift 로 타기' : s.wait ? `출발까지 ${s.wait}초` : `운행 중 · ${s.run}초`, s !== 'idle' && !s.wait); } }
  };
  out.hint = (P, holding) => {
    const s = out.station(P.x, P.z);
    if (s && !P.sit) { const st2 = out.state(s.rid, Date.now()); return st2 === 'idle' ? 'Shift  Ride ' + NAMES[s.rid] : st2.wait ? `Shift  Ride ${NAMES[s.rid]}  ·  ${st2.wait}s` : `${NAMES[s.rid]} running  ·  ${st2.run}s`; }
    const sh = !P.sit && !holding && out.shopAt(P.x, P.z); if (sh) return 'Click  Buy ' + sh.name;
    return null;
  };
  return out;
}
const amuse = {}; // 모듈 안 공유(유령·간판 재질)
