// 공원 밖(보기만): 울타리 밖 인도 → 4차선 차도(차가 다님) → 건너편 인도 → 빌딩.
//  북: Beacon Hill 풍 벽돌 타운하우스 + 금색 돔 State House 풍 건물
//  동: 4~6층 상가 건물(1층마다 가게, 유리 너머로 가게 안이 보임) + 흰 교회 첨탑
//  남: 석조 중층 + 가운데 2층 상가 블록(가게가 줄지어 있음), 서: 브라운스톤(돌출 베이 창·높은 계단)
//  집은 js/boston.js, 바닥·차선은 무늬 그림 없이 면으로(parkkit.js Flat)
//  신호등: 50초 주기, 앞 18초는 차가 횡단보도 앞에서 서고 사람이 건넌다
import * as THREE from 'three';
import { mk, lit, at, rng, canvasTex, floor, boxGeo } from './gfx.js';
import { Flat, flatAt } from './parkkit.js';
import { Block, shadeOf } from './block.js';
import { townhouse, pickBoston, bostonChurch } from './boston.js';
import { PARK } from './map.js';
import { makeCar, CAR_KINDS } from './car.js';
import { NOW } from './daytime.js';
import { freeSegs, fillSeg, lotMid, nearLot } from './lots.js';
import { AM, rrPath, AMX } from './amlayout.js';

const SW = 5, ROAD = 14, SW2 = 5;                  // 인도, 차도, 건너편 인도 폭
const RX = PARK.x1 + SW, RZ = PARK.z1 + SW;        // 차도 안쪽 가장자리(반폭)
const BX = RX + ROAD + SW2, BZ = RZ + ROAD + SW2;   // 빌딩 앞면
const CR = 8;                                       // 모퉁이 안쪽 반지름(차가 도는 길 rr 과 같음: 차선 반지름 = CR + off)
// 신호 주기 50초(모두 같은 시계): 0~18 사람 건넘·차 빨강, 18~48 차 초록, 48~50 노랑
export const SIG_T = 50;
export const sigPhase = (now = Date.now() / 1000) => ((now % SIG_T) + SIG_T) % SIG_T;
export const carLight = (ph = sigPhase()) => (ph < 18 ? 'R' : ph >= 48 ? 'Y' : 'G'); // 차량 신호(보행 빨강은 차가 R 이 아닐 때)

export function* buildCity(scene, statics) {
  const add = (o) => (statics.add(o), o), live = (o) => (scene.add(o), o);
  const R = rng(21), updaters = [], colliders = []; // colliders: 공원 밖을 걸을 때 부딪히는 가로수·가로등·신호등 기둥

  // ── 바닥: 도시 콘크리트, 인도(벽돌), 차도 ──
  { // 도시 바닥(공원 자리는 뚫음: 잔디 바닥 바로 아래에 큰 판이 겹치면 멀리서 깊이가 섞여 잔디가 회색으로 보인다)
    const s = new THREE.Shape(); s.moveTo(-450, -450); s.lineTo(450, -450); s.lineTo(450, 450); s.lineTo(-450, 450); s.closePath(); // 남쪽 놀이공원(z ~370) 너머까지
    const h = new THREE.Path(); h.moveTo(PARK.x0, PARK.z0); h.lineTo(PARK.x0, PARK.z1); h.lineTo(PARK.x1, PARK.z1); h.lineTo(PARK.x1, PARK.z0); h.closePath(); s.holes.push(h);
    // 놀이공원 잔디 자리도(공원 남쪽: 세계 x ±(AM.z), z = local x + oz → 모양 y = -z)
    const ha = new THREE.Path(); rrPath(ha, AM.z0, -(AM.x1 + AMX.oz), AM.z1, -(AM.x0 + AMX.oz), AM.r); s.holes.push(ha);
    live(floor(new THREE.ShapeGeometry(s, 12), lit('#a9a49a', { rough: 0.95 }), -0.02));
  } yield;
  // 길은 둥근 사각형 띠: 차가 도는 길(rr)과 같은 중심(±(RX-CR), ±(RZ-CR))에서 반지름 CR + off. off 0 = 안쪽 가장자리, ROAD = 바깥
  // 둘레를 마디로 나눠 면(돌판·아스팔트·차선)을 직접 놓는다
  const KX = RX - CR, KZ = RZ - CR;
  const nodes = (step, mst) => { // off → [x, z]. ray = 모서리 원에서 바깥 네모까지 뻗은 점
    const out = [], side = (n, f) => { for (let i = 0; i < n; i++) out.push(f(i / n)); }, nx = Math.ceil((2 * KX) / step), nz = Math.ceil((2 * KZ) / step);
    const arc = (cx, cz, a0) => side(mst, (u) => { const a = a0 + u * Math.PI / 2, c = Math.cos(a), q = Math.sin(a), f = (o) => [cx + c * (CR + o), cz + q * (CR + o)]; f.out = () => { const k = Math.min(Math.abs(c) > 1e-6 ? (BX + 1 - KX) / Math.abs(c) : 1e9, Math.abs(q) > 1e-6 ? (BZ + 1 - KZ) / Math.abs(q) : 1e9); return [cx + c * k, cz + q * k]; }; return f; });
    const line = (n, x0, z0, dx, dz, ox, oz) => side(n, (u) => { const f = (o) => [x0 + dx * u + ox * (CR + o), z0 + dz * u + oz * (CR + o)]; f.mid = Math.abs((u - 0.5) * (Math.abs(dx) + Math.abs(dz))); f.out = () => { const p = f(0); return ox ? [Math.sign(ox) * (BX + 1), p[1]] : [p[0], Math.sign(oz) * (BZ + 1)]; }; return f; });
    line(nx, -KX, -KZ, 2 * KX, 0, 0, -1); arc(KX, -KZ, -Math.PI / 2); line(nz, KX, -KZ, 0, 2 * KZ, 1, 0); arc(KX, KZ, 0); line(nx, KX, KZ, -2 * KX, 0, 0, 1); arc(-KX, KZ, Math.PI / 2); line(nz, -KX, KZ, 0, -2 * KZ, -1, 0); arc(-KX, -KZ, Math.PI);
    return out;
  };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], clampP = ([x, z]) => [Math.max(PARK.x0, Math.min(PARK.x1, x)), Math.max(PARK.z0, Math.min(PARK.z1, z))];
  { // 인도 둘: 큼직한 붉은 돌판 두 줄
    const F = new Flat(31, 0.05), N = nodes(2.6, 8), T = ['#cf8d6c', '#c27f60', '#d99a78', '#b87557'];
    for (let i = 0; i < N.length; i++) {
      const a = N[i], b = N[(i + 1) % N.length], I = [clampP(a(0)), clampP(b(0)), a(0), b(0)], O = [a(ROAD), b(ROAD), a.out(), b.out()];
      for (const [p, q, P, Q2] of [I, O]) for (let k = 0; k < 2; k++) F.quad([mix(p, P, k / 2), mix(q, Q2, k / 2), mix(q, Q2, (k + 1) / 2), mix(p, P, (k + 1) / 2)], T[Math.floor(F.r() * 4)], 0.03);
    }
    add(F.mesh(undefined, 0.04));
  } yield;
  { // 차도: 아스팔트 네 줄 + 가운데 노란 줄·흰 점선·가장자리 줄·횡단보도(흰 띠를 면으로)
    const F = new Flat(32, 0.03), N = nodes(5.2, 5), T = ['#565c66', '#5c626c', '#50565f'];
    for (let i = 0; i < N.length; i++) { const a = N[i], b = N[(i + 1) % N.length]; for (let k = 0; k < 4; k++) F.quad([a(k * ROAD / 4), b(k * ROAD / 4), b((k + 1) * ROAD / 4), a((k + 1) * ROAD / 4)], T[Math.floor(F.r() * 3)], 0.02); }
    add(F.mesh(undefined, 0.03)); yield;
    const L = new Flat(33, 0), M = nodes(3.5, 7), W = '#f4f2ea'; let j = 0;
    for (let i = 0; i < M.length; i++) {
      const a = M[i], b = M[(i + 1) % M.length]; j++; if (a.mid !== undefined && a.mid < 4.5) continue; // 횡단보도 자리
      const bar = (o, w, c) => L.quad([a(o - w / 2), b(o - w / 2), b(o + w / 2), a(o + w / 2)], c, 0.02); bar(ROAD / 2, 0.34, '#f2c94c'); if (j % 2) for (const o of [ROAD / 4, ROAD * 3 / 4]) bar(o, 0.22, W);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const o = 0.9 + i * 1.22, w = 0.66, z = s * (RZ + o), x = s * (RX + o); L.quad([[-2.1, z - w / 2], [2.1, z - w / 2], [2.1, z + w / 2], [-2.1, z + w / 2]], W, 0.03); L.quad([[x - w / 2, -2.1], [x + w / 2, -2.1], [x + w / 2, 2.1], [x - w / 2, 2.1]], W, 0.03); }
    const lm = L.mesh(flatAt(2), 0.05); add(lm);
  } yield;
  // 연석: 곧은 부분 + 모퉁이 원(짧은 토막을 이어 붙임)
  const curb = lit('#c9c4ba', { rough: 0.8 });
  for (const e of [0, ROAD]) {
    const X = RX + e, Z = RZ + e, r = CR + e;
    for (const sg of [-1, 1]) {
      add(at(mk(boxGeo(0.25, 0.16, 2 * (Z - r)), curb), sg * X, 0.08, 0));
      add(at(mk(boxGeo(2 * (X - r), 0.16, 0.25), curb), 0, 0.08, sg * Z));
    } yield;
    const n = Math.ceil(r / 1.2), seg = (Math.PI / 2) * r / n + 0.06;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI / 2, x = sx * (X - r + Math.cos(a) * r), z = sz * (Z - r + Math.sin(a) * r);
      const m = at(mk(boxGeo(0.25, 0.16, seg), curb), x, 0.08, z); m.rotation.y = Math.atan2(-sx * Math.sin(a), sz * Math.cos(a)); add(m); // 긴 쪽(z)을 원의 접선으로
    } yield;
  } yield;
  // 정지선: 횡단보도 가운데에서 양쪽 3.9m, 그쪽으로 다가오는 차선 반쪽만
  const stopM = new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.8 }); yield;
  for (const [cx, cz, alongX] of [[0, -(RZ + ROAD / 2), true], [0, RZ + ROAD / 2, true], [-(RX + ROAD / 2), 0, false], [RX + ROAD / 2, 0, false]]) {
    for (const sg of [-1, 1]) {
      // 차 방향은 시계 반대(둘레 s 증가)가 dir 1: 바깥 반쪽(off>7)이 dir 1. 위쪽 길(z<0)에서 dir 1 차는 +x 로 간다
      const outerSide = alongX ? Math.sign(cz) : Math.sign(cx); // 바깥 반쪽이 길 가운데에서 어느 쪽인지
      const flowOuter = alongX ? (cz < 0 ? 1 : -1) : (cx > 0 ? 1 : -1); // 바깥 반쪽 차가 가는 방향(+x / +z)
      const half = sg === -flowOuter ? -outerSide : outerSide; // sg 쪽에서 다가오는 차선 반쪽(우측통행이라 바깥 반쪽은 flowOuter 반대로 감)
      const g = floor(new THREE.PlaneGeometry(alongX ? 0.4 : ROAD / 2 - 0.4, alongX ? ROAD / 2 - 0.4 : 0.4), stopM, 0.04, 2);
      if (alongX) { g.position.x = cx + sg * 3.9; g.position.z = cz + half * ROAD / 4; } else { g.position.z = cz + sg * 3.9; g.position.x = cx + half * ROAD / 4; }
      add(g);
    } yield;
  } yield;

  // ── 가로수·가로등(건너편 인도) ──
  const leaf = ['#6fb04c', '#5f9f45', '#83bf5a'], post = lit('#1d2024', { flat: false, rough: 0.4 });
  const streetTree = (x, z) => {
    const B = new Block(1 + colliders.length); B.cyl(0.16, 0.26, 2.9, 5, '#8a5f3b', 0, 0, 0, { top: false });
    for (let i = 0; i < 3; i++) { const a = R() * 6.3, d = i ? 0.75 : 0, q = 1.35 + R() * 0.4, c = leaf[i], y = 2.3 + i * 0.75 + R() * 0.3, X = Math.cos(a) * d, Z = Math.sin(a) * d; B.cyl(q, q * 0.62, 0.85, 6, c, X, y, Z, { top: false, bottom: true, a0: a, t: 0.07 }).cyl(q * 0.35, q, 0.95, 6, c, X, y + 0.85, Z, { a0: a, t: 0.07 }); }
    const m = B.mesh(); m.position.set(x, 0, z); add(m); colliders.push({ x, z, r: 0.35 });
  };
  const streetLamp = (x, z) => { colliders.push({ x, z, r: 0.16 }); add(at(mk(new THREE.CylinderGeometry(0.07, 0.1, 5.5, 8), post), x, 2.75, z)); add(at(mk(boxGeo(0.3, 0.2, 0.5), post), x, 5.5, z)); };
  for (let t = -150; t <= 150; t += 12) {
    for (const s of [-1, 1]) {
      if (Math.abs(t) > 4) { if (!nearLot(s < 0 ? 'N' : 'S', t, 3)) streetTree(t, s * (BZ - 2.2)); if (Math.abs(t) < BX && !nearLot(s < 0 ? 'W' : 'E', t * 0.8, 3)) streetTree(s * (BX - 2.2), t * 0.8); }
      if (t % 24 === 0) { streetLamp(t + 6, s * (RZ + ROAD + 0.8)); if (Math.abs(t) < 90) streetLamp(s * (RX + ROAD + 0.8), t * 0.6 + 3); }
    }
    yield;
  } yield;
  // 신호등: 횡단보도 양쪽 끝 기둥마다
  //  - 보행 신호(빨강·초록 2구, 기둥 2.6m): 건너려고 서 있는 사람 쪽과 건너편 쪽을 둘 다 봄. 차가 빨강(서는 동안)이면 초록, 끝 4초는 깜빡임.
  //  - 차량 전용 신호(빨강·노랑·초록 3구): 기둥 꼭대기에서 차도 위로 뻗은 팔(하늘)에 매달려 차선 위에서 오가는 차를 봄.
  // 검은 상자(위가 둥긂) + 차양 + 렌즈(가운데가 밝은 방사형) + 빛무리 스프라이트. 램프·차 정지 모두 carLight() 하나를 따른다.
  const lensTex = (c) => canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const haloTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); yield;
  const LC = { R: '#ff3b2a', Y: '#ffb31f', G: '#2bff7a', W: '#2bff7a' };
  const lens = {}, halo = {};
  for (const k of ['R', 'Y', 'G', 'P', 'W']) {
    const c = LC[k === 'P' ? 'R' : k];
    lens[k] = new THREE.MeshStandardMaterial({ map: lensTex(c), color: '#ffffff', emissive: c, emissiveMap: lensTex(c), emissiveIntensity: 0.05, roughness: 0.15, toneMapped: false });
    halo[k] = new THREE.SpriteMaterial({ map: haloTex, color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    yield;
  } yield;
  const sigM = lit('#121314', { flat: false, rough: 0.45 });
  const capsule = (h) => { const s = new THREE.Shape(), r = 0.17; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 12 }); };
  const capG = { 3: capsule(0.98), 2: capsule(0.7), 1: capsule(0.42) }, lensG = new THREE.SphereGeometry(0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), hoodG = new THREE.CylinderGeometry(0.135, 0.135, 0.16, 14, 1, true, -Math.PI / 2, Math.PI); yield;
  // 신호 머리 하나: (x, y, z) 에 놓고 ry 방향(+z local)을 본다. ks = 위에서부터 램프 종류
  const head = (x, y, z, ry, ks, big = 1) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const n = ks.length, body = mk(capG[n], sigM); body.position.z = -0.1; g.add(body);
    ks.forEach((k, i) => {
      const ly = n === 1 ? 0.2 : n === 2 ? 0.5 - i * 0.29 : 0.79 - i * 0.29;
      const l = new THREE.Mesh(lensG, lens[k]); l.rotation.x = Math.PI / 2; l.position.set(0, ly, 0.06); l.scale.set(1, 1, 0.5); g.add(l);
      const hd = mk(hoodG, sigM); hd.rotation.x = Math.PI / 2; hd.rotation.y = 0; hd.position.set(0, ly + 0.02, 0.17); hd.rotation.z = 0; g.add(hd);
      const sp = new THREE.Sprite(halo[k]); sp.position.set(0, ly, 0.2); sp.scale.setScalar(0.6); sp.renderOrder = 3; sp.userData.k = big; g.add(sp); glowSp.push(sp);
    });
    g.scale.setScalar(big); add(g);
  };
  const glowSp = []; yield;
  // 횡단보도 4곳 × 양쪽 끝: [기둥 x, z, 도로 방향 각(차가 오는 두 방향), 건너편을 보는 각]
  const poles = [];
  for (const s of [-1, 1]) {
    poles.push([-6 * s, s * (RZ - 0.6), Math.PI / 2, s > 0 ? 0 : Math.PI], [6 * s, s * (RZ + ROAD + 0.6), Math.PI / 2, s > 0 ? Math.PI : 0]); // 북·남 도로(x 방향)
    poles.push([s * (RX - 0.6), 6 * s, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2], [s * (RX + ROAD + 0.6), -6 * s, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2]); // 서·동 도로(z 방향)
    yield;
  } yield;
  const H = 6.6, ARM = 5.2; // 기둥 높이, 팔 길이(차선 가운데를 지나 조금 더)
  for (const [x, z, ra, xa] of poles) {
    colliders.push({ x, z, r: 0.14 });
    add(at(mk(new THREE.CylinderGeometry(0.09, 0.12, H, 10), sigM), x, H / 2, z));
    add(at(mk(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10), sigM), x, 0.15, z));
    add(at(mk(new THREE.SphereGeometry(0.13, 10, 8), sigM), x, H, z));
    // 보행 신호: 사람 쪽(차도 반대)과 건너편 쪽
    for (const d of [0, Math.PI]) { const a = xa + d; head(x + Math.sin(a) * 0.15, 2.3, z + Math.cos(a) * 0.15, a, ['P', 'W']); } yield;
    // 차도 쪽(xa)으로 뻗은 팔 + 비스듬한 받침 + 팔 끝 가까이 매단 차량 신호 둘(차선 앞뒤 방향)
    const dx = Math.sin(xa), dz = Math.cos(xa), ay = H - 0.25;
    const arm = mk(new THREE.CylinderGeometry(0.07, 0.09, ARM, 8), sigM); arm.rotation.set(Math.PI / 2, xa, 0, 'YXZ'); arm.position.set(x + dx * ARM / 2, ay, z + dz * ARM / 2); add(arm);
    const br = new THREE.Vector3(dx * 1.6, 1.2, dz * 1.6), brL = br.length(), brace = mk(new THREE.CylinderGeometry(0.035, 0.035, brL, 6), sigM);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), br.clone().normalize()); brace.position.set(x + dx * 0.8, ay - 0.6, z + dz * 0.8); yield; add(brace);
    add(at(mk(new THREE.SphereGeometry(0.1, 8, 6), sigM), x + dx * ARM, ay, z + dz * ARM));
    for (const f of [0.62, 0.9]) { // 차선 둘 위(가까운 차선·건너편 차선 쪽)
      const hx = x + dx * ARM * f, hz = z + dz * ARM * f;
      add(at(mk(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6), sigM), hx, ay - 0.18, hz));
      for (const d of [0, Math.PI]) { const a = ra + d; head(hx + Math.sin(a) * 0.19, ay - 1.62, hz + Math.cos(a) * 0.19, a, ['R', 'Y', 'G'], 1.25); }
    } yield;
  } yield;
  updaters.push(() => {
    const ph = sigPhase(), L = carLight(ph), n = NOW.night || 0, walk = L === 'R' && (ph < 14 || Math.floor(ph * 2.5) % 2 === 0), on = { R: L === 'R', Y: L === 'Y', G: L === 'G', P: L !== 'R', W: walk };
    for (const k in lens) { lens[k].emissiveIntensity = on[k] ? 2.4 : 0.04; halo[k].opacity = on[k] ? 0.75 + 0.25 * n : 0; }
    const sc = 0.55 + n * 0.55; for (const sp of glowSp) sp.scale.setScalar(sc * (sp.userData.k > 1 ? 1.5 : 1));
  });

  // ── 집 ── 한 채: 앞면 local +z. o = { w, n, side } → js/boston.js
  let bIdx = 0;
  function building(x, z, ry, o) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    g.translateZ(((bIdx++ % 3) - 1) * 0.012); // 이웃끼리 앞면 깊이를 1.2cm 씩 엇갈림(같은 평면 겹침 방지)
    const { solids } = townhouse(g, { ...o, st: pickBoston(R, o.side, o.w) });
    add(g); g.updateMatrixWorld(true);
    for (const c of solids) { const v = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(g.matrixWorld); colliders.push({ x: v.x, z: v.z, r: c.r }); }
    return g;
  }
  // 한 줄(앞면이 공원을 향함): lots.js 의 특수 건물 구간을 뺀 빈 구간을 폭을 섞어 빈틈없이 채운다
  function* row(side, wOf, pick) {
    const axis = side === 'N' || side === 'S' ? 'x' : 'z', sgn = side === 'N' || side === 'W' ? -1 : 1;
    for (const [a, b] of freeSegs(side)) for (const [t0, t1] of fillSeg(a, b, wOf)) {
      const w = t1 - t0, c = (t0 + t1) / 2, o = { w, side, ...pick(c, w) };
      if (axis === 'x') building(c, sgn * (BZ + 0.5), sgn > 0 ? Math.PI : 0, o);
      else building(sgn * (BX + 0.5), c, sgn > 0 ? -Math.PI / 2 : Math.PI / 2, o);
      yield;
    }
  }
  // 북쪽: 직접 만든 건물 사이 자투리(lots.js)는 Beacon Hill 벽돌·보우프런트
  yield* row('N', () => 6 + Math.floor(R() * 3) * 1.2, () => ({ n: 3 + Math.floor(R() * 2) })); yield;
  // 가운데(lots 'state')는 statehouse.js 의 흰 의사당이 바깥·안을 모두 짓는다
  // 남쪽(놀이공원 통로 양옆): 석회암 보자르·보우프런트 섞임, 가운데 가까이 1층 가게
  yield* row('S', (t) => (Math.abs(t) < 60 ? 8.4 : 7 + Math.floor(R() * 3) * 1.3), (c, w) => {
    return { n: 3 + Math.floor(R() * 2) };
  });
  // 서쪽: Back Bay 브라운스톤(베이 창)·붉은 벽돌 보우프런트 줄
  yield* row('W', () => 6.4 + Math.floor(R() * 3) * 1.2, () => ({ n: 4 }));
  // 동쪽: 석회암 보자르 + 보우프런트, 군데군데 1층 가게 + 흰 교회 첨탑
  church(add, BX + 0.5, lotMid('church'));
  yield* row('E', () => 7 + Math.floor(R() * 3) * 1.4, () => ({ n: 4 + Math.floor(R() * 2) }));
  // 멀리 스카이라인(유리 고층)
  const towers = [
    { x: 245, z: 40, w: 30, d: 14, h: 120, c: ['#7fa6c9', '#5d82a6'], ry: 0.5 },   // Hancock 풍(놀이공원은 남쪽 z 128~370, x ±112)
    { x: -240, z: -50, w: 26, d: 26, h: 105, c: ['#a6a59c', '#7f7e76'], top: true },  // Prudential 풍
    { x: -150, z: 200, w: 22, d: 22, h: 80, c: ['#8fb3cf', '#6c90ad'] },
    { x: 160, z: 210, w: 24, d: 20, h: 70, c: ['#b8b2a6', '#958f83'] },
    { x: 260, z: -170, w: 22, d: 22, h: 95, c: ["#86a8c4", "#6587a3"] },
    { x: 270, z: 150, w: 26, d: 18, h: 75, c: ['#9db7cc', '#7895ad'] },
    { x: -170, z: 60, w: 22, d: 22, h: 60, c: ['#a9a59a', '#86827a'] },
    { x: 130, z: -210, w: 20, d: 20, h: 55, c: ['#b5ae9f', '#928b7d'] },
  ]; yield;
  for (const t of towers) {
    const B = new Block(3); B.box(t.w, t.h, t.d, t.c[0], 0, t.h / 2, 0, 'u', 0.01); // 가로 띠로 층을 나눈 덩어리
    for (let y = 8; y < t.h - 3; y += 9) B.box(t.w + 0.7, 1.6, t.d + 0.7, y % 2 ? t.c[1] : shadeOf(t.c[1], 0.92), 0, y, 0);
    const m = B.mesh(); m.position.set(t.x, 0, t.z); m.rotation.y = t.ry || 0; add(m);
    if (t.top) add(at(mk(boxGeo(t.w * 0.6, 8, t.d * 0.6), '#8a897f'), t.x, t.h + 4, t.z));
    yield;
  } yield;

  // ── 차(장식) ──
  const carCols = ['#c0392b', '#f4f4f4', '#2c3e50', '#f1c40f', '#7f8c8d', '#2e86c1', '#1e8449', '#111111', '#e67e22'];
  const cars = [];
  const per = (X, Z, r) => 4 * (X - r) + 4 * (Z - r) + 2 * Math.PI * r;
  function rr(X, Z, r, s) { // 둥근 직사각형 둘레의 점(반시계, s 는 0..per)
    const L1 = 2 * (X - r), L2 = 2 * (Z - r), q = (Math.PI / 2) * r, P = per(X, Z, r);
    s = ((s % P) + P) % P;
    const segs = [[L1, (u) => [-X + r + u, -Z, 0]], [q, (u) => { const a = -Math.PI / 2 + u / r; return [X - r + Math.cos(a) * r, -Z + r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L2, (u) => [X, -Z + r + u, Math.PI / 2]], [q, (u) => { const a = u / r; return [X - r + Math.cos(a) * r, Z - r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L1, (u) => [X - r - u, Z, Math.PI]], [q, (u) => { const a = Math.PI / 2 + u / r; return [-X + r + Math.cos(a) * r, Z - r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L2, (u) => [-X, Z - r - u, -Math.PI / 2]], [q, (u) => { const a = Math.PI + u / r; return [-X + r + Math.cos(a) * r, -Z + r + Math.sin(a) * r, a + Math.PI / 2]; }]];
    for (const [len, f] of segs) { if (s <= len) return f(s); s -= len; }
    return segs[0][1](0);
  }
  // 차 불빛은 모든 차가 같은 재질(밤에 함께 밝아짐)
  const headM = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff2c0', emissiveIntensity: 0.6 }), tailM = new THREE.MeshStandardMaterial({ color: '#c0392b', emissive: '#a01010', emissiveIntensity: 0.5 }); yield;
  const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(20, 128); x.lineTo(44, 128); x.lineTo(64, 0); x.lineTo(0, 0); x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const beamG = new THREE.PlaneGeometry(2.6, 6.4), beamM = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); yield;
  function carNight(k) { headM.emissiveIntensity = 0.6 + k * 3; tailM.emissiveIntensity = 0.5 + k * 1.5; beamM.opacity = k * 0.35; beamM.visible = k > 0.02; }
  function car(color, i) {
    const g = makeCar(color, CAR_KINDS[i % CAR_KINDS.length], { headM, tailM });
    // 밤에 켜지는 헤드라이트 빛줄기(앞 땅에 비치는 반투명 판)
    const beam = new THREE.Mesh(beamG, beamM); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, g.userData.front + 3.2); beam.renderOrder = 1; g.add(beam);
    return g;
  }
  const lanes = [{ off: 1.9, dir: 1 }, { off: 5.2, dir: 1 }, { off: 8.8, dir: -1 }, { off: 12.1, dir: -1 }]; yield; // 우측통행: 공원 쪽 차선이 시계 반대(dir 1)
  lanes.forEach((ln, li) => {
    const X = RX + ln.off, Z = RZ + ln.off, r = 8 + ln.off, P = per(X, Z, r), n = 4;
    for (let i = 0; i < n; i++) {
      const c = car(carCols[(li * 3 + i) % carCols.length], li * 2 + i * 3 + (i >> 1)); live(c);
      cars.push({ g: c, X, Z, r, P, s: (P / n) * i + R() * 20, v: (8 + R() * 3) * ln.dir });
    }
  });
  // 차: 빨간불이면 횡단보도 앞에서 서고, 앞차와 간격을 둔다
  const crossS = (c) => { const L1 = 2 * (c.X - c.r), L2 = 2 * (c.Z - c.r), q = (Math.PI / 2) * c.r; return [c.X - c.r, L1 + q + c.Z - c.r, L1 + q + L2 + q + c.X - c.r, 2 * L1 + 2 * q + L2 + q + c.Z - c.r]; };
  for (const c of cars) c.cs = crossS(c); yield;
  const ahead = (c, s2) => { const d = c.v > 0 ? s2 - c.s : c.s - s2; return ((d % c.P) + c.P) % c.P; };
  updaters.push((t, dt) => {
    const L = carLight(), red = L !== 'G';
    for (const c of cars) {
      // 빨간불: 정지선(횡단보도 가운데 3.9m 앞, 차 가운데는 6.5m)까지 남은 거리만큼만 간다(프레임이 느려도 넘지 않게)
      let room = Infinity;
      if (red) for (const sc of c.cs) { const d = ahead(c, sc); if (d > 5.9 && d < 30 && (L === 'R' || d - 6.5 > 6)) room = Math.min(room, d - 6.5); } // 노랑은 정지선까지 6m 넘게 남은 차만
      for (const o of cars) if (o !== c && o.X === c.X) { const d = ahead(c, o.s); if (d > 0 && d < 30) room = Math.min(room, d - 6.5); }
      room = Math.max(0, room);
      const x0 = c.g.position.x, z0 = c.g.position.z;
      const want = Math.min(Math.abs(c.v), room * 1.6);
      c.spd = (c.spd ?? Math.abs(c.v)) + (want - (c.spd ?? Math.abs(c.v))) * Math.min(1, dt * 3);
      c.s += Math.sign(c.v) * Math.min(c.spd * dt, room);
      if (c.fix) { const k = c.fix * Math.min(1, dt * 1.5); c.s += k; c.fix -= k; if (Math.abs(c.fix) < 0.01) c.fix = 0; }
      const [x, z, a] = rr(c.X, c.Z, c.r, c.s);
      c.g.position.set(x, 0.04, z);
      c.g.rotation.y = Math.PI / 2 - a + (c.v < 0 ? Math.PI : 0);
      c.mv = dt > 0 ? Math.hypot(x - x0, z - z0) / dt : 0; c.fx = Math.sin(c.g.rotation.y); c.fz = Math.cos(c.g.rotation.y);
    }
  }); yield;

  // 사람(나·남) 자리에 부딪힌 차: 차 몸통 안이고 4 m/s 넘게 움직이면 { vx, vz } (차 방향으로)
  const hitBy = (x, z) => {
    for (const c of cars) { if (!(c.mv > 4)) continue; const dx = x - c.g.position.x, dz = z - c.g.position.z, al = dx * c.fx + dz * c.fz, lat = dx * c.fz - dz * c.fx;
      if (al > -2.3 && al < 2.6 && Math.abs(lat) < 1.15) return { vx: c.fx * c.mv * 0.9 + c.fz * Math.sign(lat || 1) * 2.5, vz: c.fz * c.mv * 0.9 - c.fx * Math.sign(lat || 1) * 2.5 }; }
    return null;
  };
  return { cars, carNight, colliders, hitBy, sig: sigPhase, update(t, dt) { for (const u of updaters) u(t, dt); },
    // 호스트(uid 가 가장 작은 사람)가 보내는 차 상태: 모두가 같은 자리에 차를 본다
    carState() { return { at: Date.now(), s: cars.map((c) => Math.round(c.s * 10) / 10), v: cars.map((c) => Math.round((c.spd ?? Math.abs(c.v)) * 10) / 10) }; },
    syncCars(m) {
      if (!Array.isArray(m.s) || m.s.length !== cars.length) return;
      const lag = Math.max(0, Math.min(1.5, (Date.now() - (+m.at || Date.now())) / 1000));
      cars.forEach((c, i) => {
        const v = +m.v[i] || 0, want = (+m.s[i] || 0) + Math.sign(c.v) * v * lag;
        let d = want - c.s; d = ((d % c.P) + c.P * 1.5) % c.P - c.P / 2; // 둘레를 감아 가장 가까운 차이
        if (Math.abs(d) > 25 || !c.synced) { c.s += d; c.spd = v; c.synced = true; } else c.fix = d; // 크게 어긋나면 바로, 아니면 1초에 걸쳐
      });
    } };
}

// 흰 교회 첨탑(Park Street Church 풍)
function church(add, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
  bostonChurch(g);
  add(g);
}
