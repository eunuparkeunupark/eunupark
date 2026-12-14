// 콘서트장(공원 북동쪽 잔디). 무대에 올라가 마이크 앞에서 Hit 를 누르면 메뉴(비트·오토튠 세기)가 뜨고,
// 비트를 고르면 공연이 시작된다. 공연자는 1인칭으로 서고, 공중에 뜬 패널(재생바·시간·톱니)과 End 를 가운데 + 로 조준해 누른다.
// 소리: 비트 + 오토튠·보컬 이펙트(chain)한 목소리를 공연자 쪽에서 섞어 리미터를 거쳐 음성 트랙으로 보낸다(net.stage). 관객은 가까이 오면 BGM 이 꺼지고 C 로 박수.
import * as THREE from 'three';
import { mk, lit, at, textTexture, canvasTex, rng } from './gfx.js';
import { BEATS, beatById, loadBeat, scaleOf, parseKey, keyName, NOTE_NAMES } from './beats.js';

// 무대: 가운데 (x, z), 폭 w(x), 깊이 d(z), 높이 h. 앞(관객 쪽)은 +z
export const CONCERT = { x: 40, z: -73, w: 12, d: 6, h: 0.9 };
const S = CONCERT, FRONT = S.z + S.d / 2, BACK = S.z - S.d / 2;
const STEP_W = 0.5, STEPS = 3;                    // 양옆 계단(3단, 한 단 0.5m)
export const MIC = { x: S.x, z: FRONT - 1.0 };    // 마이크 스탠드
export const SPOT = { x: S.x, z: FRONT - 1.55 };  // 공연자가 서는 곳
const ZONE_R = 32;                                // 이 안이면 관객(BGM 꺼짐, 박수)

// 발밑 높이(무대 0.9, 계단 0.225 단위)
export function concertGround(x, z) {
  if (z < BACK || z > FRONT) return 0;
  const ax = Math.abs(x - S.x) - S.w / 2;
  if (ax <= 0) return S.h;
  if (ax < STEP_W * STEPS) return S.h * (STEPS - Math.floor(ax / STEP_W)) / (STEPS + 1);
  return 0;
}
// 무대 앞(관객 쪽) 가운데까지의 거리
export const stageDist = (x, z) => Math.hypot(x - S.x, Math.max(0, z - FRONT), Math.min(0, z - BACK));
// 3인칭 카메라: 무대 위에서 뒤판 쪽을 보면 뒤판 앞까지만 물러난다(dz 는 카메라가 가는 방향)
export function camLimit(tx, tz, dx, dz) {
  if (Math.abs(tx - S.x) > S.w / 2 || tz < BACK || tz > FRONT + 1 || dz > -1e-3) return 99;
  return Math.max(0.6, (tz - (BACK + 0.8)) / -dz);
}
// 나무·벤치·꽃밭을 두지 않는 곳(무대 + 객석)
export const concertClear = (x, z, m = 0) => Math.abs(x - S.x) < S.w / 2 + STEP_W * STEPS + 6 + m && z > BACK - 3 - m && z < FRONT + 24 + m;
// 무대 위·계단(풀 대신 나무 바닥, 고양이 등은 피한다)
export const onStage = (x, z, m = 0) => Math.abs(x - S.x) < S.w / 2 + STEP_W * STEPS + m && z > BACK - 0.6 - m && z < FRONT + m;

// ── 짓기: 정적인 것은 statics(굽기), 빛나는 것은 scene ──
export function buildConcert(statics, scene) {
  const colliders = [], rects = [];
  const add = (o) => (statics.add(o), o);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // ── 재질: 무대 판자, 검은 스커트 천, 은색 트러스, 벨벳 커튼, 스피커 그릴 ──
  const plank = std({ roughness: 0.7, map: canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#7a5a3c'; x.fillRect(0, 0, w, h); const r = rng(41), bh = h / 8;
    for (let i = 0; i < 8; i++) for (let xx = -(i % 2) * 96; xx < w; xx += 192) {
      x.fillStyle = `hsl(${26 + r() * 6},${34 + r() * 10}%,${30 + r() * 9}%)`; x.fillRect(xx + 2, i * bh + 2, 188, bh - 4);
      for (let k = 0; k < 10; k++) { x.strokeStyle = `rgba(40,22,10,${0.08 + r() * 0.12})`; x.lineWidth = 1; const yy = i * bh + 4 + r() * (bh - 8); x.beginPath(); x.moveTo(xx + 4, yy); x.bezierCurveTo(xx + 60, yy + (r() - 0.5) * 6, xx + 130, yy + (r() - 0.5) * 6, xx + 186, yy); x.stroke(); }
    }
  }, { repeat: [3, 1.5] }) });
  const skirt = std({ roughness: 1, color: '#ffffff', map: canvasTex(256, 64, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, i % 2 ? '#0c0c0c' : '#222222'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  }, { repeat: [10, 1] }) });
  const deckMats = [skirt, skirt, plank, skirt, skirt, skirt];
  const deck = (g) => { const m = new THREE.Mesh(g, deckMats); m.castShadow = m.receiveShadow = true; return m; };
  const silver = std({ color: '#c7cace', metalness: 0.85, roughness: 0.32 });
  const black = std({ color: '#131313', roughness: 0.55 }), dark = std({ color: '#262626', roughness: 0.5, metalness: 0.3 });
  const grill = std({ roughness: 0.8, map: canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#1b1b1b'; x.fillRect(0, 0, w, h); x.fillStyle = '#070707'; for (let yy = 2; yy < h; yy += 6) for (let xx = (yy / 6) % 2 ? 3 : 0; xx < w; xx += 6) { x.beginPath(); x.arc(xx, yy, 1.6, 0, 7); x.fill(); } }, { repeat: [2, 2] }) });
  const velvet = std({ color: '#b30b12', roughness: 0.95, side: THREE.DoubleSide });
  // ── 무대 바닥(판자 위·검은 천 옆)과 계단, 앞 가장자리 흰 띠 ──
  add(at(deck(new THREE.BoxGeometry(S.w, S.h, S.d)), S.x, S.h / 2, S.z));
  add(at(mk(new THREE.BoxGeometry(S.w + 0.02, 0.035, 0.06), lit('#d8d8d8')), S.x, S.h - 0.017, FRONT + 0.005));
  for (const sd of [-1, 1]) for (let i = 0; i < STEPS; i++) {
    const hh = (S.h * (STEPS - i)) / (STEPS + 1);
    add(at(deck(new THREE.BoxGeometry(STEP_W, hh, S.d)), S.x + sd * (S.w / 2 + STEP_W * (i + 0.5)), hh / 2, S.z));
    add(at(mk(new THREE.BoxGeometry(0.035, 0.03, S.d), lit('#e0c341')), S.x + sd * (S.w / 2 + STEP_W * (i + 1) - 0.02), hh - 0.012, S.z)); // 계단 끝 노란 띠
  }
  // ── 트러스(은색 사각 격자): 무대 네 귀퉁이 기둥 + 위 사각 틀 ──
  const TT = S.h + 6.2, TS = 0.32, chord = new THREE.CylinderGeometry(0.028, 0.028, 1, 6), lace = new THREE.CylinderGeometry(0.013, 0.013, 1, 5);
  const rod = (g, a, b, geo) => { const m = new THREE.Mesh(geo, silver); const d = b.clone().sub(a); m.scale.y = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; g.add(m); };
  function truss(a, b) { // a→b 를 따라가는 사각 트러스
    const g = new THREE.Group(), dir = b.clone().sub(a), len = dir.length(); dir.normalize();
    const u = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(dir, u).normalize(); u.crossVectors(v, dir).normalize();
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => u.clone().multiplyScalar(p * TS / 2).add(v.clone().multiplyScalar(q * TS / 2)));
    for (const c of cs) rod(g, a.clone().add(c), b.clone().add(c), chord);
    const n = Math.max(1, Math.round(len / 0.45));
    for (let i = 0; i < n; i++) for (let f = 0; f < 4; f++) {
      const c0 = cs[f], c1 = cs[(f + 1) % 4], t0 = (i / n) * len, t1 = ((i + 1) / n) * len;
      const p0 = a.clone().addScaledVector(dir, t0).add(i % 2 ? c0 : c1), p1 = a.clone().addScaledVector(dir, t1).add(i % 2 ? c1 : c0);
      rod(g, p0, p1, lace);
    }
    return add(g);
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const TX = S.w / 2 - 0.3, TZ0 = BACK + 0.25, TZ1 = FRONT - 0.3;
  for (const sx of [-1, 1]) for (const tz of [TZ0, TZ1]) {
    truss(V(S.x + sx * TX, S.h, tz), V(S.x + sx * TX, TT + TS / 2, tz));
    add(at(mk(new THREE.BoxGeometry(0.6, 0.03, 0.6), dark), S.x + sx * TX, S.h + 0.015, tz)); // 받침판
    colliders.push({ x: S.x + sx * TX, z: tz, r: 0.28 });
  }
  for (const tz of [TZ0, TZ1]) truss(V(S.x - TX - TS / 2, TT, tz), V(S.x + TX + TS / 2, TT, tz));
  for (const sx of [-1, 1]) truss(V(S.x + sx * TX, TT, TZ0 + TS / 2), V(S.x + sx * TX, TT, TZ1 - TS / 2));
  // ── 뒤: 검은 벽, 가운데 LED 화면(살아 있음), 양옆 주름진 벨벳 커튼과 위 가림막 ──
  const BW = 10.4, BH = 5.2, top = S.h + BH;
  add(at(mk(new THREE.BoxGeometry(BW, BH, 0.2), black), S.x, S.h + BH / 2, BACK + 0.12));
  const SW = 6.0, SH = 3.4, SY = S.h + 0.45 + SH / 2;
  add(at(mk(new THREE.BoxGeometry(SW + 0.24, SH + 0.24, 0.12), dark), S.x, SY, BACK + 0.25));
  const scv = document.createElement('canvas'); scv.width = 640; scv.height = 360;
  const stex = new THREE.CanvasTexture(scv); stex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }));
  screen.position.set(S.x, SY, BACK + 0.32); scene.add(screen);
  function curtain(w, h, folds, amp) {
    const g = new THREE.PlaneGeometry(w, h, folds * 8, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = (x / w + 0.5) * folds * Math.PI * 2; p.setZ(i, Math.sin(k) * amp + (p.getY(i) < 0 ? Math.sin(k * 0.5) * amp * 0.4 : 0)); }
    g.computeVertexNormals(); return g;
  }
  for (const sd of [-1, 1]) { const c = mk(curtain(2.1, BH, 6, 0.09), velvet); c.position.set(S.x + sd * (BW / 2 - 1.05), S.h + BH / 2, BACK + 0.42); add(c); }
  { const c = mk(curtain(BW, 0.85, 22, 0.07), velvet); c.position.set(S.x, top - 0.42, BACK + 0.5); add(c); }
  add(at(mk(new THREE.BoxGeometry(BW, 0.08, 0.12), lit('#d4af37', { flat: false, rough: 0.35 })), S.x, top - 0.02, BACK + 0.55)); // 금색 봉
  rects.push({ x0: S.x - BW / 2 - 0.2, x1: S.x + BW / 2 + 0.2, z0: BACK - 0.2, z1: BACK + 0.62 });
  // ── 간판: 위 트러스 앞에 매단 흰 판 + 빨간 글씨 + 둘레 전구 ──
  const signT = textTexture([{ t: 'EUNUPARK', font: 500, size: 92 }, { t: 'CONCERT', font: 900, size: 112 }], { w: 1024, h: 300, bg: '#ffffff', color: '#d40d0d' });
  const signM = std({ map: signT, roughness: 0.6 }), white = lit('#f4f4f4');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.0, 0.22), [white, white, white, white, signM, white]); sign.castShadow = true;
  sign.position.set(S.x, TT - 0.35 + 1.25, TZ1 + 0.05); add(sign);
  const bulbM = std({ color: '#fff1c8', emissive: '#ffcf6a', emissiveIntensity: 1.6, roughness: 0.3 }), bulbG = new THREE.SphereGeometry(0.045, 8, 6);
  for (let i = 0; i <= 30; i++) for (const yy of [-1.07, 1.07]) add(at(mk(bulbG, bulbM, { cast: false }), S.x - 3.85 + (7.7 * i) / 30, sign.position.y + yy, TZ1 + 0.18));
  for (let i = 1; i < 9; i++) for (const xx of [-3.92, 3.92]) add(at(mk(bulbG, bulbM, { cast: false }), S.x + xx, sign.position.y - 1.07 + (2.14 * i) / 9, TZ1 + 0.18));
  // ── 스피커: 앞 트러스에 매단 라인 어레이(J 모양) + 무대 앞 양쪽 스택 + 공연자 앞 모니터 ──
  const cab = (w, h, d) => { const g = new THREE.Group(); g.add(mk(new THREE.BoxGeometry(w, h, d), black)); const f = mk(new THREE.PlaneGeometry(w - 0.05, h - 0.05), grill); f.position.z = d / 2 + 0.003; g.add(f); return g; };
  for (const sd of [-1, 1]) {
    const arr = new THREE.Group(); arr.position.set(S.x + sd * (TX + 0.85), TT - 0.2, TZ1 + 0.1); add(arr);
    rod(arr, V(0, 0, 0), V(0, 0.22, 0), chord); // 매다는 쇠
    let y = -0.05, a = 0;
    for (let i = 0; i < 7; i++) { const c = cab(1.0, 0.28, 0.6); a += i < 3 ? 0.02 : 0.07; y -= 0.29; c.position.set(0, y, Math.sin(a) * 0.3); c.rotation.x = a; c.rotation.y = -sd * 0.18; arr.add(c); }
    // 무대 위 앞 양쪽: 서브 + 위 스피커(콘 둘)
    const st = new THREE.Group(); st.position.set(S.x + sd * (S.w / 2 - 0.75), S.h, FRONT - 0.55); add(st);
    const sub = cab(0.95, 0.75, 0.62); sub.position.y = 0.375; st.add(sub);
    const hi = cab(0.75, 0.95, 0.5); hi.position.y = 0.75 + 0.475; hi.rotation.y = -sd * 0.12; st.add(hi);
    for (const yy of [0.2, -0.22]) { const c = mk(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 24).rotateX(Math.PI / 2), dark); c.position.set(0, yy, 0.27); hi.add(c); }
    rects.push({ x0: st.position.x - 0.5, x1: st.position.x + 0.5, z0: st.position.z - 0.32, z1: st.position.z + 0.32 });
    // 바닥 모니터(공연자를 향해 비스듬히)
    const mon = cab(0.6, 0.32, 0.42); mon.position.set(S.x + sd * 0.95, S.h + 0.18, FRONT - 0.35); mon.rotation.set(-0.55, Math.PI + sd * 0.25, 0); add(mon);
  }
  // ── 마이크 스탠드(받침·대·붐·마이크) ──
  const stand = new THREE.Group(); stand.position.set(MIC.x, S.h, MIC.z);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; const leg = mk(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), dark); leg.position.set(Math.sin(a) * 0.12, 0.06, Math.cos(a) * 0.12); leg.rotation.set(Math.cos(a) * 1.15, 0, -Math.sin(a) * 1.15); stand.add(leg); }
  stand.add(at(mk(new THREE.CylinderGeometry(0.016, 0.016, 1.2, 8), dark), 0, 0.68, 0));
  const head = new THREE.Group(); head.position.set(0, 1.26, 0.03); head.rotation.x = -0.55; stand.add(head);
  head.add(mk(new THREE.CylinderGeometry(0.026, 0.02, 0.17, 12), black));
  head.add(at(mk(new THREE.SphereGeometry(0.042, 14, 10), std({ color: '#9a9a9a', metalness: 0.8, roughness: 0.35 })), 0, 0.12, 0));
  add(stand);
  colliders.push({ x: MIC.x, z: MIC.z, r: 0.08 });
  // ── 조명: 앞 트러스에 매단 PAR 등 6개(공연 중이면 색 빛줄기가 무대를 훑는다) + 무대 앞 띠 ──
  const glow = std({ color: '#fff3c4', emissive: '#ffcc55', emissiveIntensity: 0.05, roughness: 0.4 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(S.w - 0.4, 0.05, 0.05), glow); strip.position.set(S.x, S.h - 0.06, FRONT + 0.03); scene.add(strip);
  const lights = [];
  const coneG = new THREE.CylinderGeometry(0.08, 1.25, 1, 24, 1, true).translate(0, -0.5, 0);
  for (let i = 0; i < 6; i++) {
    const lx = S.x - 4.5 + i * 1.8;
    const can = new THREE.Group(); can.position.set(lx, TT - TS / 2 - 0.18, TZ1); scene.add(can);
    const body = mk(new THREE.CylinderGeometry(0.13, 0.1, 0.34, 14), black); body.rotation.x = Math.PI / 2; can.add(body);
    const yoke = mk(new THREE.TorusGeometry(0.17, 0.015, 6, 16, Math.PI), dark); yoke.rotation.z = Math.PI; can.add(yoke);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshBasicMaterial({ color: '#333333', toneMapped: false })); lens.position.z = 0.175; can.add(lens);
    const beam = new THREE.Mesh(coneG, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.scale.y = 6.2; beam.rotation.x = Math.PI / 2; beam.position.z = 0.18; beam.visible = false; can.add(beam);
    lights.push({ can, lens, beam, ph: i * 1.1, hue: i / 6 });
  }
  // LED 화면 그리기: 평소에는 로고, 공연 중에는 색이 흐르고 막대가 소리에 맞춰 뛴다
  let drawAt = 0, lvl = 0;
  function paintScreen(t, live, level, title) {
    const x = scv.getContext('2d'), w = 640, h = 360;
    if (!live) {
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#16030a'); g.addColorStop(1, '#2a0610'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < w; i += 4) x.fillRect(i, 0, 1, h);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.font = '900 64px Inter, system-ui, sans-serif'; x.fillText('EUNUPARK', w / 2, h / 2 - 34);
      x.fillStyle = '#ff2d3a'; x.font = '900 72px Inter, system-ui, sans-serif'; x.fillText('CONCERT', w / 2, h / 2 + 40);
    } else {
      const hu = (t * 25) % 360, g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hu},80%,22%)`); g.addColorStop(1, `hsl(${(hu + 90) % 360},80%,12%)`); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const n = 24, bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = Math.max(0.05, Math.min(1, level * (0.55 + 0.45 * Math.sin(t * 7 + i * 0.9) * Math.sin(t * 3.1 + i * 0.37)) + 0.06 * Math.sin(t * 5 + i)));
        x.fillStyle = `hsl(${(hu + i * 8) % 360},90%,60%)`; x.fillRect(i * bw + 3, h - v * h * 0.8, bw - 6, v * h * 0.8);
      }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,255,255,.92)'; x.font = '900 46px Inter, system-ui, sans-serif'; x.fillText(title || 'LIVE', w / 2, 52);
    }
    stex.needsUpdate = true;
  }
  paintScreen(0, false, 0);
  let wasLive = false;
  return {
    colliders, rects, glow, micHead: head,
    // 매 프레임: live = 누군가 공연 중, level = 소리 크기(0..1)
    animate(dt, t, live, level, title) {
      glow.emissiveIntensity += ((live ? 2.2 : 0.05) - glow.emissiveIntensity) * Math.min(1, dt * 4);
      lvl += (level - lvl) * Math.min(1, dt * 12);
      if (live || wasLive) { drawAt -= dt; if (drawAt <= 0 || live !== wasLive) { drawAt = 1 / 15; paintScreen(t, live, lvl, title); } }
      wasLive = live;
      for (const L of lights) {
        L.beam.visible = live;
        const k = live ? 1 : 0;
        L.can.rotation.set(-0.55 + Math.sin(t * 0.9 + L.ph) * 0.25 * k, Math.sin(t * 0.6 + L.ph * 1.7) * 0.45 * k, 0);
        if (live) { const c = new THREE.Color().setHSL((L.hue + t * 0.05) % 1, 0.9, 0.55); L.beam.material.color.copy(c); L.beam.material.opacity = 0.07 + lvl * 0.12; L.lens.material.color.copy(c); }
        else L.lens.material.color.set('#333333');
      }
    },
  };
}

// ── 공연 ──
export function createConcert({ scene, camera, net, me, built, menuRoot, onMic, say, unlock, relock }) {
  const st = {
    me: false,          // 내가 공연 중
    beat: null, buf: null, loading: false,
    playing: false, offset: 0, startAt: 0, src: null,
    strength: 5, wasMic: false,
    fx: null, bus: null, mon: null, workletOk: null,
    listen: false, lis: null, // Listen: 오토튠·이펙트한 내 목소리를 내 스피커로도
    key: null,                // 오토튠 스케일 { root, minor } | null(Chromatic). 곡을 고르면 그 곡의 key 로
    ch: null,                 // 보컬 체인 노드들
  };
  // ── 메뉴(그림 그대로: BEAT 카드 16개(5칸씩), AUTOTUNE Strength 1~10) ──
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  menuRoot.innerHTML = `<div class="cc-card" role="dialog" aria-label="Concert">
    <h2>BEAT</h2><div class="cc-beats">${BEATS.map((b) => `<button type="button" class="cc-beat" data-id="${b.id}"><b>${esc(b.name)}</b><span>${esc(b.genre)}</span></button>`).join('')}</div>
    <h2>AUTOTUNE</h2><div class="cc-lb">Strength</div>
    <div class="cc-sl" role="slider" aria-valuemin="1" aria-valuemax="10" tabindex="0"><i class="cc-fill"></i><b class="cc-knob"></b></div>
    <div class="cc-lb cc-klb">Key</div>
    <div class="cc-keys"><button type="button" class="cc-k cc-chr" data-k="chr">Chromatic</button>${NOTE_NAMES.map((n, i) => `<button type="button" class="cc-k" data-k="${i}">${n}</button>`).join('')}</div>
    <div class="cc-mm"><button type="button" class="cc-k" data-m="0">Major</button><button type="button" class="cc-k" data-m="1">Minor</button></div>
  </div>`;
  const sl = menuRoot.querySelector('.cc-sl'), fill = sl.querySelector('.cc-fill'), knob = sl.querySelector('.cc-knob');
  const paintSl = () => {
    const u = (st.strength - 1) / 9;
    fill.style.width = `calc(${u * 100}% - ${u * 34}px + 34px)`; knob.style.left = `calc(${u * 100}% - ${u * 68}px)`;
    knob.textContent = String(st.strength); sl.setAttribute('aria-valuenow', String(st.strength));
    for (const b of menuRoot.querySelectorAll('.cc-beat')) b.classList.toggle('on', !!st.beat && b.dataset.id === st.beat.id);
    for (const b of menuRoot.querySelectorAll('[data-k]')) b.classList.toggle('on', b.dataset.k === 'chr' ? !st.key : !!st.key && +b.dataset.k === st.key.root);
    for (const b of menuRoot.querySelectorAll('[data-m]')) { b.classList.toggle('on', !!st.key && +b.dataset.m === (st.key.minor ? 1 : 0)); b.disabled = !st.key; }
  };
  const sendScale = () => { if (st.fx) st.fx.port.postMessage({ scale: scaleOf(keyName(st.key)) }); };
  const setKey = (k) => { st.key = k; st.kt = true; paintSl(); sendScale(); };
  for (const b of menuRoot.querySelectorAll('[data-k]')) b.addEventListener('click', () => setKey(b.dataset.k === 'chr' ? null : { root: +b.dataset.k, minor: st.key ? st.key.minor : false }));
  for (const b of menuRoot.querySelectorAll('[data-m]')) b.addEventListener('click', () => { if (st.key) setKey({ root: st.key.root, minor: b.dataset.m === '1' }); });
  const setStrength = (v) => { st.strength = Math.max(1, Math.min(10, Math.round(v))); paintSl(); if (st.fx) st.fx.port.postMessage({ strength: st.strength }); };
  const slAt = (e) => { const r = sl.getBoundingClientRect(); setStrength(1 + 9 * Math.max(0, Math.min(1, (e.clientX - r.left - 34) / Math.max(1, r.width - 68)))); };
  sl.addEventListener('pointerdown', (e) => { e.preventDefault(); sl.setPointerCapture(e.pointerId); slAt(e); sl.onpointermove = slAt; });
  sl.addEventListener('pointerup', () => { sl.onpointermove = null; });
  sl.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setStrength(st.strength + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setStrength(st.strength - 1); });
  for (const b of menuRoot.querySelectorAll('.cc-beat')) b.addEventListener('click', () => { pick(b.dataset.id); relock && relock(); });
  menuRoot.addEventListener('pointerdown', (e) => { if (e.target === menuRoot) { closeMenu(); relock && relock(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menuRoot.hidden) { e.stopImmediatePropagation(); e.preventDefault(); closeMenu(); } }, true);
  const openMenu = () => { unlock && unlock(); st.kt = false; paintSl(); menuRoot.hidden = false; document.documentElement.classList.add('ccmenu'); }; // 창이 뜨면 마우스를 푼다
  function closeMenu() { menuRoot.hidden = true; document.documentElement.classList.remove('ccmenu'); }

  // ── 소리(net 의 AudioContext 안에서 만든다: 보내는 트랙과 같은 그래프여야 한다) ──
  // 보컬 체인: 하이패스 → 오토튠 → 컴프 → EQ(먹먹함 컷·존재감·공기) → 치찰음 살짝 컷 → 메이크업
  //   → 드라이 + 플레이트 리버브(프리딜레이) + 슬랩백 딜레이 = voxMix → [믹스 버스(비트 섞기) → 리미터 → 보내는 트랙], [Listen → 내 스피커]
  function plateIR(c, sec = 1.8) {
    const sr = c.sampleRate, n = Math.floor(sr * sec), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, k = 0.35 + 0.6 * (t / sec);            // 꼬리로 갈수록 어둡게
        lp += (Math.random() * 2 - 1 - lp) * (1 - k * 0.9);
        d[i] = lp * Math.exp(-6.9 * t / sec) * Math.min(1, i / (sr * 0.004));
      }
    }
    return b;
  }
  function chain(c) {
    const biq = (type, f, g = 0, q = 0.707) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.gain.value = g; x.Q.value = q; return x; };
    const gain = (v) => { const x = c.createGain(); x.gain.value = v; return x; };
    const hp = biq('highpass', 90, 0, 0.7);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.ratio.value = 4; comp.knee.value = 6; comp.attack.value = 0.004; comp.release.value = 0.14;
    const mud = biq('peaking', 250, -2.5, 1.0), pres = biq('peaking', 3000, 3, 0.9), air = biq('highshelf', 10000, 2.5), ess = biq('peaking', 7000, -2, 2);
    const makeup = gain(1.7), voxMix = gain(1);
    // 리버브: 센드 → 프리딜레이 25ms → 저역 컷 → 플레이트
    const rSend = gain(0.22), pre = c.createDelay(0.1), rHp = biq('highpass', 220), conv = c.createConvolver();
    pre.delayTime.value = 0.025; conv.buffer = plateIR(c);
    // 슬랩백 딜레이 120ms, 피드백 0.22, 4kHz 위는 깎음
    const dSend = gain(0.1), dly = c.createDelay(1), fb = gain(0.22), dLp = biq('lowpass', 4000);
    dly.delayTime.value = 0.12;
    const pre0 = st.fx || null;
    if (pre0) hp.connect(pre0).connect(comp); else hp.connect(comp);
    comp.connect(mud).connect(pres).connect(air).connect(ess).connect(makeup);
    makeup.connect(voxMix);
    makeup.connect(rSend).connect(pre).connect(rHp).connect(conv).connect(voxMix);
    makeup.connect(dSend).connect(dly).connect(dLp).connect(voxMix); dLp.connect(fb).connect(dly);
    // 믹스 버스: 보컬 + 비트 → 리미터
    const mix = gain(1), lim = c.createDynamicsCompressor();
    lim.threshold.value = -2; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.001; lim.release.value = 0.08;
    voxMix.connect(mix); st.bus.connect(mix); mix.connect(lim);
    st.lis = gain(0); voxMix.connect(st.lis).connect(c.destination);
    return { hp, comp, conv, dly, voxMix, mix, out: lim };
  }
  async function audio() {
    const c = net.ctx();
    if (!st.bus) {
      st.bus = c.createGain(); st.bus.gain.value = 0.55;    // 보내는 비트
      st.mon = c.createGain(); st.mon.gain.value = 0.8;      // 내 스피커로 듣는 비트
      st.bus.connect(st.mon).connect(c.destination);
      st.an = c.createAnalyser(); st.an.fftSize = 512; st.bus.connect(st.an);
    }
    if (st.workletOk == null) {
      try { await c.audioWorklet.addModule(new URL('./autotune-worklet.js', import.meta.url).href); st.workletOk = true; } catch (e) { console.warn('autotune', e); st.workletOk = false; }
    }
    if (st.workletOk && !st.fx) {
      st.fx = new AudioWorkletNode(c, 'ep-autotune', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      st.fx.port.onmessage = (e) => { st.pitch = e.data; };
    }
    if (!st.ch) st.ch = chain(c);
    if (st.fx) st.fx.port.postMessage({ strength: st.strength, scale: scaleOf(keyName(st.key)) });
    return c;
  }
  const dur = () => (st.buf ? st.buf.duration : 0);
  const pos = () => (st.playing ? Math.min(dur(), net.ctx().currentTime - st.startAt) : st.offset);
  function stopSrc() { if (st.src) { st.src.onended = null; try { st.src.stop(); } catch {} try { st.src.disconnect(); } catch {} st.src = null; } }
  function play(from = st.offset) {
    if (!st.buf) return;
    const c = net.ctx(); stopSrc();
    if (from >= dur() - 0.05) from = 0;
    const s = c.createBufferSource(); s.buffer = st.buf; s.connect(st.bus);
    s.onended = () => { if (st.src !== s) return; st.src = null; st.playing = false; st.offset = 0; net.presence(); }; // 곡이 끝나면 멈추고 처음으로
    s.start(0, from); st.src = s; st.startAt = c.currentTime - from; st.playing = true; st.offset = from;
  }
  function pause() { if (!st.playing) return; st.offset = pos(); stopSrc(); st.playing = false; }
  function seek(u) { const t = Math.max(0, Math.min(1, u)) * dur(); if (st.playing) play(t); else st.offset = t; }

  async function pick(id) {
    const beat = beatById(id); if (!beat) return;
    closeMenu();
    const first = !st.me;
    if (first) { if (taken()) { say && say('Someone is performing'); return; } st.wasMic = net.micOn; st.me = true; }
    if (!st.kt) st.key = parseKey(beat.key); /* 메뉴에서 키를 먼저 골랐으면 그대로 */ st.beat = beat; st.loading = true; stopSrc(); st.playing = false; st.offset = 0;
    const c = await audio();
    const buf = await loadBeat(c, beat);
    if (!st.me || st.beat !== beat) return; // 그 사이에 끝냈거나 다른 비트를 골랐다
    st.buf = buf; st.loading = false;
    if (first) { await net.stage(true, { fxIn: st.ch.hp, fxOut: st.ch.out }); onMic && onMic(); }
    play(0); net.presence();
  }
  function setListen(on) {
    st.listen = !!on && !!st.lis;
    if (st.lis) st.lis.gain.setTargetAtTime(st.listen ? 1 : 0, net.ctx().currentTime, 0.03);
    if (st.me) net.setStageEC(!st.listen); // 들으면서 울림 제거가 켜져 있으면 내 목소리를 깎아 끊긴다
  }
  async function end() {
    if (!st.me) return;
    st.listen = false; if (st.lis) st.lis.gain.setTargetAtTime(0, net.ctx().currentTime, 0.03);
    st.me = false; stopSrc(); st.playing = false; st.offset = 0; st.loading = false; st.beat = null; st.buf = null;
    closeMenu();
    await net.stage(false);
    await net.setMic(st.wasMic); onMic && onMic();
    net.presence();
  }

  // 다른 사람이 공연 중인가(가장 작은 uid 가 이긴다)
  const performerUid = () => { let u = st.me ? me.uid : null; for (const [uid, r] of net.remote) if (r.cc && (!u || uid < u)) u = uid; return u; };
  const taken = () => { for (const r of net.remote.values()) if (r.cc) return true; return false; };

  // ── 공중에 뜬 패널(공연자에게만 보인다) ──
  const PW = 1.1, PH = 0.31, CW = 1024, CH = Math.round((CW * PH) / PW);
  const cvs = document.createElement('canvas'); cvs.width = CW; cvs.height = CH;
  const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pmat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), pmat); panel.renderOrder = 20;
  const ecv = document.createElement('canvas'); ecv.width = 384; ecv.height = 168;
  const etex = new THREE.CanvasTexture(ecv); etex.colorSpace = THREE.SRGBColorSpace;
  const endP = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), new THREE.MeshBasicMaterial({ map: etex, transparent: true, depthTest: false, toneMapped: false })); endP.renderOrder = 20;
  // Listen: 재생 바 위 작은 버튼(켜면 오토튠한 내 목소리가 내 스피커에서도 들림)
  const lcv = document.createElement('canvas'); lcv.width = 384; lcv.height = 120;
  const ltex = new THREE.CanvasTexture(lcv); ltex.colorSpace = THREE.SRGBColorSpace;
  const lisP = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.125), new THREE.MeshBasicMaterial({ map: ltex, transparent: true, depthTest: false, toneMapped: false })); lisP.renderOrder = 20;
  // 마이크 앞에 서서 관객 쪽(+z)을 볼 때 아래 왼쪽·오른쪽(카메라 오른쪽 = -x)
  const look = new THREE.Vector3(SPOT.x, S.h + 1.55, SPOT.z);
  panel.position.set(S.x + 0.85, S.h + 1.05, FRONT + 0.6); endP.position.set(S.x - 0.95, S.h + 1.05, FRONT + 0.6);
  lisP.position.set(S.x + 0.85, S.h + 1.05 + PH / 2 + 0.095, FRONT + 0.6);
  for (const p of [panel, endP, lisP]) { p.lookAt(look); p.visible = false; scene.add(p); }
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // 패널 안 버튼 자리(uv, 0..1)
  const HIT = { play: [0.215, 0.33], bar: [0.33, 0.76], gear: [0.87, 1] };
  let hov = '', drawn = '';
  function rr(x, X, Y, W, H, R) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, R) : x.rect(X, Y, W, H); }
  function drawPanel() {
    const t = pos(), d = dur(), key = [Math.floor(t), Math.round(d), st.playing, st.loading, hov, st.listen].join('|');
    if (key === drawn) return; drawn = key;
    const x = cvs.getContext('2d'); x.clearRect(0, 0, CW, CH);
    rr(x, 0, 0, CW, CH, 34); x.fillStyle = 'rgba(0,0,0,.78)'; x.fill();
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = '800 78px Inter, system-ui, sans-serif'; x.textAlign = 'left';
    x.fillText(st.loading ? '0:00' : fmt(t), 30, CH * 0.5);
    // ▶ / ❚❚
    const cx = CW * 0.272, cy = CH * 0.5;
    if (hov === 'play') { x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(cx, cy, 70, 0, 7); x.fill(); }
    x.fillStyle = '#fff';
    if (st.playing) { x.fillRect(cx - 30, cy - 42, 22, 84); x.fillRect(cx + 8, cy - 42, 22, 84); }
    else { x.beginPath(); x.moveTo(cx - 26, cy - 46); x.lineTo(cx + 42, cy); x.lineTo(cx - 26, cy + 46); x.closePath(); x.fill(); }
    // 진행 바
    const bx = CW * 0.345, bw = CW * 0.4, by = CH * 0.5 - 16;
    rr(x, bx, by, bw, 32, 16); x.fillStyle = hov === 'bar' ? '#e6e6e6' : '#cfcfcf'; x.fill();
    const u = d > 0 ? Math.min(1, t / d) : 0;
    rr(x, bx, by, Math.max(32, bw * u), 32, 16); x.fillStyle = '#fff'; x.fill();
    x.font = '800 54px Inter, system-ui, sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left';
    x.fillText(st.loading ? '…' : fmt(d), bx + bw + 18, CH * 0.5);
    // 톱니(메뉴 다시 열기)
    const gx = CW * 0.94, gy = CH * 0.5;
    if (hov === 'gear') { x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(gx, gy, 48, 0, 7); x.fill(); }
    x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(gx, gy, 20, 0, 7); x.stroke();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.beginPath(); x.moveTo(gx + Math.cos(a) * 24, gy + Math.sin(a) * 24); x.lineTo(gx + Math.cos(a) * 36, gy + Math.sin(a) * 36); x.stroke(); }
    tex.needsUpdate = true;
    const e = ecv.getContext('2d'); e.clearRect(0, 0, 384, 168);
    rr(e, 0, 0, 384, 168, 40); e.fillStyle = hov === 'end' ? '#e11d1d' : 'rgba(200,16,16,.88)'; e.fill();
    e.fillStyle = '#fff'; e.font = '800 70px Inter, system-ui, sans-serif'; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillText('End', 192, 86);
    etex.needsUpdate = true;
    const l = lcv.getContext('2d'); l.clearRect(0, 0, 384, 120);
    rr(l, 4, 4, 376, 112, 56); l.fillStyle = st.listen ? (hov === 'listen' ? '#1aa34a' : '#169443') : hov === 'listen' ? 'rgba(40,40,40,.9)' : 'rgba(0,0,0,.78)'; l.fill();
    // 헤드폰
    const hx = 78, hy = 62; l.strokeStyle = '#fff'; l.lineWidth = 8; l.lineCap = 'round';
    l.beginPath(); l.arc(hx, hy + 6, 26, Math.PI, 0); l.stroke();
    l.fillStyle = '#fff'; rr(l, hx - 32, hy + 2, 14, 26, 6); l.fill(); rr(l, hx + 18, hy + 2, 14, 26, 6); l.fill();
    l.font = '800 54px Inter, system-ui, sans-serif'; l.textAlign = 'left'; l.textBaseline = 'middle'; l.fillText('Listen', 126, 64);
    ltex.needsUpdate = true;
  }
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), abuf = new Uint8Array(512); let tt = 0;
  function aimAt(ndc) {
    if (!st.me || !ndc) return '';
    v2.set(ndc.x, ndc.y); ray.setFromCamera(v2, camera);
    const h = ray.intersectObjects(lisP.visible ? [panel, endP, lisP] : [panel, endP], false)[0];
    if (!h) return '';
    if (h.object === endP) return 'end';
    if (h.object === lisP) return 'listen';
    const u = h.uv.x;
    for (const [k, [a, b]] of Object.entries(HIT)) if (u >= a && u <= b) return k === 'bar' ? `bar:${(u - 0.345) / 0.4}` : k;
    return 'panel';
  }

  return {
    get performing() { return st.me; },
    get menuOpen() { return !menuRoot.hidden; },
    get playing() { return st.playing; },
    get debug() { return { pos: pos(), dur: dur(), beat: st.beat && st.beat.id, strength: st.strength, key: keyName(st.key), chain: !!st.ch, listen: st.listen, pitch: st.pitch, loading: st.loading, worklet: st.workletOk }; },
    zone: (x, z) => stageDist(x, z) < ZONE_R,
    // BGM 끄기: 무대 가까이(12m 안)만 완전히, 20m 까지 서서히
    bgmK: (x, z) => Math.max(0, Math.min(1, (ZONE_R - stageDist(x, z)) / 8)),
    // 공연자 목소리(+비트): 객석까지는 크게, 멀어지면 45m 에서 0
    farVol: (x, z) => Math.max(0, Math.min(1, (45 - stageDist(x, z)) / 10)),
    nearMic: (x, z, y = 0) => y < 0.3 && concertGround(x, z) >= S.h - 0.01 && Math.hypot(x - MIC.x, z - MIC.z) < 1.6,
    canMic: (x, z, y) => !st.me && !taken() && Math.hypot(x - MIC.x, z - MIC.z) < 1.6 && concertGround(x, z) >= S.h - 0.01 && y < 0.3,
    taken,
    openMenu, closeMenu, pick, end,
    // 공연 중 클릭(가운데 + 로 조준). 쓰였으면 true
    stageView: false, // main.js: Tab 정면 뷰(패널을 숨기고 클릭은 무시)
    click(ndc) {
      if (!st.me) return false;
      if (this.stageView) return true;
      const a = aimAt(ndc);
      if (a === 'play') { if (st.playing) pause(); else play(); net.presence(); }
      else if (a.startsWith('bar:')) seek(+a.slice(4));
      else if (a === 'gear') openMenu();
      else if (a === 'end') end();
      else if (a === 'listen') setListen(!st.listen);
      drawn = '';
      return true;
    },
    state: () => (st.me ? { b: st.beat ? st.beat.id : '', on: st.playing ? 1 : 0 } : null),
    update(dt, ndc) {
      // 둘이 동시에 시작하면 uid 작은 쪽만 남는다
      if (st.me && performerUid() !== me.uid) { say && say('Someone else is performing'); end(); }
      const live = st.me || taken();
      const pu = performerUid(), pr = pu && pu !== me.uid ? net.remote.get(pu) : null;
      let level = 0;
      if (st.me && st.an) { st.an.getByteTimeDomainData(abuf); let q = 0; for (const v of abuf) { const z = (v - 128) / 128; q += z * z; } level = Math.min(1, Math.sqrt(q / abuf.length) * 4); }
      else if (pr) level = Math.min(1, (pr.heard || pr.lvl || 0) * 1.4 + (pr.cc && pr.cc.on ? 0.25 : 0));
      const bt = st.me ? st.beat : pr && pr.cc ? beatById(pr.cc.b) : null;
      tt += dt; built.animate(dt, tt, live, level, bt ? bt.name.toUpperCase() : 'LIVE');
      const showP = st.me && !this.stageView; panel.visible = endP.visible = showP; lisP.visible = showP && !!st.lis;
      if (!st.me) return;
      hov = aimAt(ndc).split(':')[0];
      drawPanel();
    },
  };
}
