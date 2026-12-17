// 공원 밖(보기만): 울타리 밖 인도 → 4차선 차도(차가 다님) → 건너편 인도 → 빌딩.
//  북: Beacon Hill 풍 벽돌 타운하우스 + 금색 돔 State House 풍 건물
//  동: 4~6층 상가 건물(1층마다 가게, 유리 너머로 가게 안이 보임) + 흰 교회 첨탑
//  남: 석조 중층 + 가운데 2층 상가 블록(가게가 줄지어 있음), 서: 브라운스톤(돌출 베이 창·높은 계단)
//  창문·문·벽돌은 js/facade.js(입체 창틀·커튼·덧창·현관). 행인·가게 안 사람은 js/street.js
//  신호등: 50초 주기, 앞 18초는 차가 횡단보도 앞에서 서고 사람이 건넌다
import * as THREE from 'three';
import { mk, lit, at, rng, canvasTex, floor } from './gfx.js';
import { tmat, glass } from './v/tex.js';
import { brick, stone as stoneM, plain as plainM, box, windowUnit, doorway, storefront, SHOP_KINDS } from './facade.js';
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
// 행인이 걷는 줄: 바깥 인도(빌딩 앞)·안쪽 인도(울타리 밖)
export const STREET = { OX: BX - 1.0, OZ: BZ - 1.0, IX: PARK.x1 + 2.2, IZ: PARK.z1 + 2.2 };

export function buildCity(scene, statics) {
  const add = (o) => (statics.add(o), o), live = (o) => (scene.add(o), o);
  const R = rng(21), updaters = [], colliders = []; // colliders: 공원 밖을 걸을 때 부딪히는 가로수·가로등·신호등 기둥

  // ── 바닥: 도시 콘크리트, 인도(벽돌), 차도 ──
  { // 도시 바닥(공원 자리는 뚫음: 잔디 바닥 바로 아래에 큰 판이 겹치면 멀리서 깊이가 섞여 잔디가 회색으로 보인다)
    const s = new THREE.Shape(); s.moveTo(-450, -450); s.lineTo(450, -450); s.lineTo(450, 450); s.lineTo(-450, 450); s.closePath(); // 남쪽 놀이공원(z ~370) 너머까지
    const h = new THREE.Path(); h.moveTo(PARK.x0, PARK.z0); h.lineTo(PARK.x0, PARK.z1); h.lineTo(PARK.x1, PARK.z1); h.lineTo(PARK.x1, PARK.z0); h.closePath(); s.holes.push(h);
    // 놀이공원 잔디 자리도(공원 남쪽: 세계 x ±(AM.z), z = local x + oz → 모양 y = -z)
    const ha = new THREE.Path(); rrPath(ha, AM.z0, -(AM.x1 + AMX.oz), AM.z1, -(AM.x0 + AMX.oz), AM.r); s.holes.push(ha);
    live(floor(new THREE.ShapeGeometry(s, 12), lit('#a9a49a', { rough: 0.95 }), -0.02));
  }
  const brickWalk = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#7d4a36'; x.fillRect(0, 0, w, h); const r = rng(5), bw = 32, bh = 16;
    for (let yy = 0; yy < h; yy += bh) for (let xx = -bw; xx < w; xx += bw) { const o = (yy / bh) % 2 ? bw / 2 : 0; x.fillStyle = `hsl(${10 + r() * 8},${38 + r() * 12}%,${36 + r() * 10}%)`; x.fillRect(xx + o + 1, yy + 1, bw - 2, bh - 2); }
  }, { repeat: [60, 60] }), roughness: 0.9 });
  // 길 모퉁이는 둥글게: 차가 도는 길(rr)과 같은 중심(±(RX-CR), ±(RZ-CR))에서 반지름 CR(안쪽 가장자리)~CR+ROAD(바깥)
  //  안쪽 인도는 바깥 모서리를, 건너편 인도는 안쪽 모서리를 같은 원으로 깎는다(모양 UV 는 미터라 벽돌 텍스처를 따로)
  const roundRect = (p, X, Z, r) => {
    p.moveTo(-X + r, -Z); p.lineTo(X - r, -Z); p.absarc(X - r, -Z + r, r, -Math.PI / 2, 0, false);
    p.lineTo(X, Z - r); p.absarc(X - r, Z - r, r, 0, Math.PI / 2, false);
    p.lineTo(-X + r, Z); p.absarc(-X + r, Z - r, r, Math.PI / 2, Math.PI, false);
    p.lineTo(-X, -Z + r); p.absarc(-X + r, -Z + r, r, Math.PI, Math.PI * 1.5, false); p.closePath();
  };
  const walkMap = brickWalk.map.clone(); walkMap.repeat.set(1 / 4.2, 1 / 4.2); walkMap.needsUpdate = true;
  const walkM = new THREE.MeshStandardMaterial({ map: walkMap, roughness: 0.9 });
  { // 안쪽 인도: 둥근 바깥 - 공원
    const sh = new THREE.Shape(); roundRect(sh, RX, RZ, CR);
    const h = new THREE.Path(); h.moveTo(PARK.x0, PARK.z0); h.lineTo(PARK.x0, PARK.z1); h.lineTo(PARK.x1, PARK.z1); h.lineTo(PARK.x1, PARK.z0); h.closePath(); sh.holes.push(h);
    add(floor(new THREE.ShapeGeometry(sh, 24), walkM, 0.04));
  }
  { // 건너편 인도: 바깥 사각형 - 둥근 안쪽
    const sh = new THREE.Shape(); sh.moveTo(-(BX + 1), -(BZ + 1)); sh.lineTo(BX + 1, -(BZ + 1)); sh.lineTo(BX + 1, BZ + 1); sh.lineTo(-(BX + 1), BZ + 1); sh.closePath();
    const h = new THREE.Path(); roundRect(h, RX + ROAD, RZ + ROAD, CR + ROAD); sh.holes.push(h);
    add(floor(new THREE.ShapeGeometry(sh, 24), walkM, 0.04));
  }
  // 차도: 아스팔트 + 차선(가로 방향 텍스처, 길이 방향 반복)
  const roadTex = (len) => canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#3b3d40'; x.fillRect(0, 0, w, h);
    const r = rng(8); for (let i = 0; i < 4000; i++) { x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; x.fillRect(r() * w, r() * h, 2, 2); }
    const L = (u) => u * h; // 세로 = 도로 폭 방향
    x.fillStyle = '#e8c547'; x.fillRect(0, L(0.5) - 7, w, 5); x.fillRect(0, L(0.5) + 2, w, 5);
    x.fillStyle = 'rgba(255,255,255,.85)'; for (const u of [0.25, 0.75]) for (let i = 0; i < 2; i++) x.fillRect(i * 256 + 40, L(u) - 3, 150, 6);
    x.fillRect(0, L(0.02), w, 5); x.fillRect(0, L(0.98) - 5, w, 5);
  }, { repeat: [len / 14, 1] });
  const roadStrip = (cx, cz, len, alongX) => {
    const m = floor(new THREE.PlaneGeometry(len, ROAD), new THREE.MeshStandardMaterial({ map: roadTex(len), roughness: 0.8 }), 0.03);
    m.position.x = cx; m.position.z = cz; if (!alongX) m.rotation.z = Math.PI / 2; add(m);
  };
  roadStrip(0, -(RZ + ROAD / 2), 2 * (RX - CR), true); roadStrip(0, RZ + ROAD / 2, 2 * (RX - CR), true);
  roadStrip(-(RX + ROAD / 2), 0, 2 * (RZ - CR), false); roadStrip(RX + ROAD / 2, 0, 2 * (RZ - CR), false);
  { // 모퉁이: 4분의 1 고리(차선이 원을 따라 이어짐). 텍스처 세로 = 도로 폭, 가로 = 가운데 반지름 기준 길이/14m
    const N = 32, pos = [], uv = [], idx = [], rm = CR + ROAD / 2;
    const tex = roadTex(14); tex.repeat.set(1, 1);
    for (const [cx, cz, a0] of [[RX - CR, -(RZ - CR), -Math.PI / 2], [RX - CR, RZ - CR, 0], [-(RX - CR), RZ - CR, Math.PI / 2], [-(RX - CR), -(RZ - CR), Math.PI]]) {
      const b = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = a0 + (i / N) * Math.PI / 2, u = (i / N) * (Math.PI / 2) * rm / 14;
        for (const [r, v] of [[CR, 0], [CR + ROAD, 1]]) { pos.push(cx + Math.cos(a) * r, -(cz + Math.sin(a) * r), 0); uv.push(u, v); }
      }
      for (let i = 0; i < N; i++) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getZ(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
    add(floor(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), 0.03));
  }
  // 연석: 곧은 부분 + 모퉁이 원(짧은 토막을 이어 붙임)
  const curb = lit('#c9c4ba', { rough: 0.8 });
  for (const e of [0, ROAD]) {
    const X = RX + e, Z = RZ + e, r = CR + e;
    for (const sg of [-1, 1]) {
      add(at(mk(new THREE.BoxGeometry(0.25, 0.16, 2 * (Z - r)), curb), sg * X, 0.08, 0));
      add(at(mk(new THREE.BoxGeometry(2 * (X - r), 0.16, 0.25), curb), 0, 0.08, sg * Z));
    }
    const n = Math.ceil(r / 1.2), seg = (Math.PI / 2) * r / n + 0.06;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI / 2, x = sx * (X - r + Math.cos(a) * r), z = sz * (Z - r + Math.sin(a) * r);
      const m = at(mk(new THREE.BoxGeometry(0.25, 0.16, seg), curb), x, 0.08, z); m.rotation.y = Math.atan2(-sx * Math.sin(a), sz * Math.cos(a)); add(m); // 긴 쪽(z)을 원의 접선으로
    }
  }
  // 횡단보도(문 앞): 걷는 방향과 수직인 흰 띠를 길 폭 전체에 0.5m 간격으로(차선 위를 아스팔트로 덮고 그 위에 그림, 살짝 닳음)
  const CW = 4.2; // 건너는 폭
  const crossTex = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#3b3d40'; x.fillRect(0, 0, w, h);
    const r = rng(31); for (let i = 0; i < 2500; i++) { x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; x.fillRect(r() * w, r() * h, 2, 2); }
    const n = 13, bar = h / (n * 2); // 띠 13개(0.5m), 사이 0.5m
    for (let i = 0; i < n; i++) {
      const y = bar * 0.5 + i * bar * 2 + (h - n * bar * 2) / 2;
      x.fillStyle = '#ecebe6'; x.fillRect(w * 0.03, y, w * 0.94, bar);
      for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(59,61,64,${0.25 + r() * 0.5})`; x.fillRect(w * 0.03 + r() * w * 0.94, y + r() * bar, 2 + r() * 6, 1 + r() * 3); } // 닳은 자국
    }
  });
  const crossM = new THREE.MeshStandardMaterial({ map: crossTex, roughness: 0.85 });
  const cross = (x, z, alongX) => {
    const m = floor(new THREE.PlaneGeometry(CW, ROAD), crossM, 0.04, 2); // 평면 세로(v) = 도로 폭 방향
    m.position.x = x; m.position.z = z; if (!alongX) m.rotation.z = Math.PI / 2; add(m);
  };
  cross(0, -(RZ + ROAD / 2), true); cross(0, RZ + ROAD / 2, true); cross(-(RX + ROAD / 2), 0, false); cross(RX + ROAD / 2, 0, false);
  // 정지선: 횡단보도 가운데에서 양쪽 3.9m, 그쪽으로 다가오는 차선 반쪽만
  const stopM = new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.8 });
  for (const [cx, cz, alongX] of [[0, -(RZ + ROAD / 2), true], [0, RZ + ROAD / 2, true], [-(RX + ROAD / 2), 0, false], [RX + ROAD / 2, 0, false]]) {
    for (const sg of [-1, 1]) {
      // 차 방향은 시계 반대(둘레 s 증가)가 dir 1: 바깥 반쪽(off>7)이 dir 1. 위쪽 길(z<0)에서 dir 1 차는 +x 로 간다
      const outerSide = alongX ? Math.sign(cz) : Math.sign(cx); // 바깥 반쪽이 길 가운데에서 어느 쪽인지
      const flowOuter = alongX ? (cz < 0 ? 1 : -1) : (cx > 0 ? 1 : -1); // 바깥 반쪽 차가 가는 방향(+x / +z)
      const half = sg === -flowOuter ? -outerSide : outerSide; // sg 쪽에서 다가오는 차선 반쪽(우측통행이라 바깥 반쪽은 flowOuter 반대로 감)
      const g = floor(new THREE.PlaneGeometry(alongX ? 0.4 : ROAD / 2 - 0.4, alongX ? ROAD / 2 - 0.4 : 0.4), stopM, 0.04, 2);
      if (alongX) { g.position.x = cx + sg * 3.9; g.position.z = cz + half * ROAD / 4; } else { g.position.z = cz + sg * 3.9; g.position.x = cx + half * ROAD / 4; }
      add(g);
    }
  }

  // ── 가로수·가로등(건너편 인도) ──
  const leaf = lit('#4c9f45'), bark = lit('#6b4a2b'), post = lit('#1d2024', { flat: false, rough: 0.4 });
  const streetTree = (x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(at(mk(new THREE.CylinderGeometry(0.16, 0.24, 2.6, 7), bark), 0, 1.3, 0));
    for (let i = 0; i < 4; i++) { const a = R() * 6.3, d = i ? 0.8 : 0; const b = mk(new THREE.IcosahedronGeometry(1.2 + R() * 0.5, 1), leaf); b.scale.y = 0.85; g.add(at(b, Math.cos(a) * d, 3.5 + R() * 0.6, Math.sin(a) * d)); }
    add(g); colliders.push({ x, z, r: 0.35 });
  };
  const streetLamp = (x, z) => { colliders.push({ x, z, r: 0.16 }); add(at(mk(new THREE.CylinderGeometry(0.07, 0.1, 5.5, 8), post), x, 2.75, z)); add(at(mk(new THREE.BoxGeometry(0.3, 0.2, 0.5), post), x, 5.5, z)); };
  for (let t = -150; t <= 150; t += 12) {
    for (const s of [-1, 1]) {
      if (Math.abs(t) > 4) { if (!nearLot(s < 0 ? 'N' : 'S', t, 3)) streetTree(t, s * (BZ - 2.2)); if (Math.abs(t) < BX && !nearLot(s < 0 ? 'W' : 'E', t * 0.8, 3)) streetTree(s * (BX - 2.2), t * 0.8); }
      if (t % 24 === 0) { streetLamp(t + 6, s * (RZ + ROAD + 0.8)); if (Math.abs(t) < 90) streetLamp(s * (RX + ROAD + 0.8), t * 0.6 + 3); }
    }
  }
  // 신호등: 횡단보도 양쪽 끝 기둥마다
  //  - 보행 신호(빨강·초록 2구, 기둥 2.6m): 건너려고 서 있는 사람 쪽과 건너편 쪽을 둘 다 봄. 차가 빨강(서는 동안)이면 초록, 끝 4초는 깜빡임.
  //  - 차량 전용 신호(빨강·노랑·초록 3구): 기둥 꼭대기에서 차도 위로 뻗은 팔(하늘)에 매달려 차선 위에서 오가는 차를 봄.
  // 검은 상자(위가 둥긂) + 차양 + 렌즈(가운데가 밝은 방사형) + 빛무리 스프라이트. 램프·차 정지 모두 carLight() 하나를 따른다.
  const lensTex = (c) => canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const haloTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const LC = { R: '#ff3b2a', Y: '#ffb31f', G: '#2bff7a', W: '#2bff7a' };
  const lens = {}, halo = {};
  for (const k of ['R', 'Y', 'G', 'P', 'W']) {
    const c = LC[k === 'P' ? 'R' : k];
    lens[k] = new THREE.MeshStandardMaterial({ map: lensTex(c), color: '#ffffff', emissive: c, emissiveMap: lensTex(c), emissiveIntensity: 0.05, roughness: 0.15, toneMapped: false });
    halo[k] = new THREE.SpriteMaterial({ map: haloTex, color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  }
  const sigM = lit('#121314', { flat: false, rough: 0.45 });
  const capsule = (h) => { const s = new THREE.Shape(), r = 0.17; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 12 }); };
  const capG = { 3: capsule(0.98), 2: capsule(0.7), 1: capsule(0.42) }, lensG = new THREE.SphereGeometry(0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), hoodG = new THREE.CylinderGeometry(0.135, 0.135, 0.16, 14, 1, true, -Math.PI / 2, Math.PI);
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
  const glowSp = [];
  // 횡단보도 4곳 × 양쪽 끝: [기둥 x, z, 도로 방향 각(차가 오는 두 방향), 건너편을 보는 각]
  const poles = [];
  for (const s of [-1, 1]) {
    poles.push([-6 * s, s * (RZ - 0.6), Math.PI / 2, s > 0 ? 0 : Math.PI], [6 * s, s * (RZ + ROAD + 0.6), Math.PI / 2, s > 0 ? Math.PI : 0]); // 북·남 도로(x 방향)
    poles.push([s * (RX - 0.6), 6 * s, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2], [s * (RX + ROAD + 0.6), -6 * s, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2]); // 서·동 도로(z 방향)
  }
  const H = 6.6, ARM = 5.2; // 기둥 높이, 팔 길이(차선 가운데를 지나 조금 더)
  for (const [x, z, ra, xa] of poles) {
    colliders.push({ x, z, r: 0.14 });
    add(at(mk(new THREE.CylinderGeometry(0.09, 0.12, H, 10), sigM), x, H / 2, z));
    add(at(mk(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10), sigM), x, 0.15, z));
    add(at(mk(new THREE.SphereGeometry(0.13, 10, 8), sigM), x, H, z));
    // 보행 신호: 사람 쪽(차도 반대)과 건너편 쪽
    for (const d of [0, Math.PI]) { const a = xa + d; head(x + Math.sin(a) * 0.15, 2.3, z + Math.cos(a) * 0.15, a, ['P', 'W']); }
    // 차도 쪽(xa)으로 뻗은 팔 + 비스듬한 받침 + 팔 끝 가까이 매단 차량 신호 둘(차선 앞뒤 방향)
    const dx = Math.sin(xa), dz = Math.cos(xa), ay = H - 0.25;
    const arm = mk(new THREE.CylinderGeometry(0.07, 0.09, ARM, 8), sigM); arm.rotation.set(Math.PI / 2, xa, 0, 'YXZ'); arm.position.set(x + dx * ARM / 2, ay, z + dz * ARM / 2); add(arm);
    const br = new THREE.Vector3(dx * 1.6, 1.2, dz * 1.6), brL = br.length(), brace = mk(new THREE.CylinderGeometry(0.035, 0.035, brL, 6), sigM);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), br.clone().normalize()); brace.position.set(x + dx * 0.8, ay - 0.6, z + dz * 0.8); add(brace);
    add(at(mk(new THREE.SphereGeometry(0.1, 8, 6), sigM), x + dx * ARM, ay, z + dz * ARM));
    for (const f of [0.62, 0.9]) { // 차선 둘 위(가까운 차선·건너편 차선 쪽)
      const hx = x + dx * ARM * f, hz = z + dz * ARM * f;
      add(at(mk(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6), sigM), hx, ay - 0.18, hz));
      for (const d of [0, Math.PI]) { const a = ra + d; head(hx + Math.sin(a) * 0.19, ay - 1.62, hz + Math.cos(a) * 0.19, a, ['R', 'Y', 'G'], 1.25); }
    }
  }
  updaters.push(() => {
    const ph = sigPhase(), L = carLight(ph), n = NOW.night || 0, walk = L === 'R' && (ph < 14 || Math.floor(ph * 2.5) % 2 === 0), on = { R: L === 'R', Y: L === 'Y', G: L === 'G', P: L !== 'R', W: walk };
    for (const k in lens) { lens[k].emissiveIntensity = on[k] ? 2.4 : 0.04; halo[k].opacity = on[k] ? 0.75 + 0.25 * n : 0; }
    const sc = 0.55 + n * 0.55; for (const sp of glowSp) sp.scale.setScalar(sc * (sp.userData.k > 1 ? 1.5 : 1));
  });

  // ── 빌딩: 입체 창문·현관·벽돌/석재(js/facade.js). 상점은 큰 건물 1층에 ──
  const lite = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  const doors = [], shops = [];
  const STYLES = {
    beacon: [ // Beacon Hill 붉은 벽돌 + 검은 덧창 + 흰 창틀
      { wall: '#a4553a', trim: '#f4f1ea', shutter: '#1d2a24', door: '#1d2a24', lintel: 'flat', muntin: true },
      { wall: '#8e4630', trim: '#f4f1ea', shutter: '#1d2a24', door: '#5a1d1d', lintel: 'key', muntin: true },
      { wall: '#b5654a', trim: '#ffffff', shutter: '#253a5c', door: '#253a5c', lintel: 'flat', muntin: true, pediment: true },
      { wall: '#9a4b35', trim: '#efe9dc', shutter: null, door: '#2e3b2f', lintel: 'arch' },
    ],
    brown: [ // 브라운스톤: 석재 벽 + 돌출 창(베이) + 높은 계단
      { stone: '#6f4e3a', trim: '#3b2a20', door: '#2a1c14', lintel: 'hood', sill: '#7d5c47', bay: true },
      { stone: '#7a5a44', trim: '#efe7d8', door: '#3a2416', lintel: 'hood', sill: '#8a6a53', bay: true },
    ],
    stoneMid: [ // 석회암·크림 석조 중층
      { stone: '#d8ccb2', trim: '#f6f2ea', door: '#2e3b2f', lintel: 'key', sill: '#c8bb9f', belt: true },
      { stone: '#c9c1b2', trim: '#ffffff', door: '#1d2430', lintel: 'flat', sill: '#b8b0a1', belt: true },
      { wall: '#b06a4c', trim: '#efe9dc', door: '#3a2e25', lintel: 'key', sill: '#cfc6b4', belt: true },
    ],
    mixed: [ // 상가 건물 위층
      { wall: '#a4553a', trim: '#efe9dc', door: '#1d2a24', lintel: 'key', sill: '#cfc6b4' },
      { wall: '#7d8a8f', trim: '#ffffff', door: '#1d2430', lintel: 'flat', sill: '#d8d8d2', paint: true },
      { stone: '#d3c6aa', trim: '#ffffff', door: '#2e3b2f', lintel: 'hood', sill: '#bdb196' },
      { wall: '#8e4630', trim: '#f4f1ea', door: '#5a1d1d', lintel: 'arch', sill: '#cfc6b4' },
    ],
  };
  const wallOf = (st) => (st.stone ? stoneM(st.stone, 4) : st.paint ? plainM(st.wall, 0.85) : brick(st.wall));
  // 한 채: 앞면 local +z. o = { w, n, st, kind, shop, liveDoor }
  let bIdx = 0;
  function building(x, z, ry, o) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const { w, n, st } = o, D = 12, fh = 3.25;
    g.translateZ(((bIdx++ % 3) - 1) * 0.012); // 이웃끼리 앞면 깊이를 1.2cm 씩 엇갈림(같은 평면 겹침 방지)
    const gh = o.shop ? 4.2 : 0.6 + fh, H = gh + fh * (n - 1) + 0.3, wm = wallOf(st), trim = plainM(st.trim, 0.55), sillM = plainM(st.sill || '#b9b2a4', 0.8);
    // 몸통: 상점이면 1층 앞 5.2m 를 비운다(가게 안)
    if (o.shop) { box(g, w, H - gh, D, wm, 0, gh + (H - gh) / 2, -D / 2, true); box(g, w, gh, D - 5.2, wm, 0, gh / 2, -5.2 - (D - 5.2) / 2, true); for (const s of [-1, 1]) box(g, 0.12, gh, 5.2, wm, s * (w / 2 - 0.06), gh / 2, -2.6); }
    else box(g, w, H, D, wm, 0, H / 2, -D / 2, true);
    const bays = Math.max(2, Math.round(w / 2.7)), bw = w / bays, r = R;
    const ww = Math.min(1.25, bw * 0.48), wst = { trim: st.trim, sill: st.sill, shutter: st.shutter, lintel: st.lintel, muntin: st.muntin };
    // 1층
    let doorInfo = null;
    if (o.shop) {
      const sf = storefront(g, w, o.shop, { live: o.liveDoor });
      doorInfo = { lx: sf.door.x, lz: 0, leaf: sf.door.pivot, shop: o.shop, spots: sf.spots, seats: sf.seats, clerk: sf.clerk, out: 1.4 };
      box(g, w - 0.02, 0.3, 0.3, sillM, 0, gh + 0.05, 0.15); // 1층 위 띠 (옆집과 같은 면에서 겹치지 않게 폭 안쪽으로)
    } else {
      const di = st.bay ? bays - 1 : (r() < 0.5 ? 0 : bays - 1), steps = st.bay ? 6 : 3, base = st.bay ? 1.3 : 0.6;
      box(g, w - 0.02, base, 0.32, plainM(st.stone ? '#5d4434' : '#8a847a', 0.85), 0, base / 2, 0.12); // 기초
      const dx = -w / 2 + bw * (di + 0.5);
      const dr = doorway(g, dx, { ...st, step: st.stone ? '#6a5040' : '#a39c90' }, { steps, live: o.liveDoor, base });
      doorInfo = { lx: dx, lz: 0, leaf: dr.pivot, out: 0.36 * steps + 0.8 };
      for (let b = 0; b < bays; b++) if (b !== di && !(st.bay && b < 2 && bays > 2)) windowUnit(g, -w / 2 + bw * (b + 0.5), base + 1.5, ww, 2.1, wst, r, lite);
    }
    // 위층 창문(브라운스톤은 돌출 베이 창)
    for (let f = 1; f < n; f++) {
      const y = gh + fh * (f - 1) + 1.55, tall = f === 1 && !o.shop ? 2.25 : 1.95;
      for (let b = 0; b < bays; b++) { if (st.bay && b < 2 && bays > 2) continue; windowUnit(g, -w / 2 + bw * (b + 0.5), y, ww, tall, wst, r, lite); }
      if (st.belt) box(g, w - 0.02, 0.16, 0.16, sillM, 0, gh + fh * (f - 1) - 0.05, 0.08);
    }
    if (st.bay && bays > 2) { // 돌출 베이: 1층~꼭대기 아래까지, 앞면 창 2개 + 옆면 창
      const bx = -w / 2 + bw, bwid = bw * 2 - 0.3, top = H - fh * 0.6, y0 = 1.3, dep = 1.0;
      const bay = new THREE.Group(); bay.position.set(bx, 0, 0); g.add(bay);
      box(bay, bwid, top - y0, dep, wm, 0, y0 + (top - y0) / 2, dep / 2, true);
      box(bay, bwid + 0.2, 0.3, dep + 0.2, sillM, 0, top + 0.15, dep / 2);
      const face = new THREE.Group(); face.position.z = dep; bay.add(face);
      for (let f = 0; f < n; f++) { const y = (f === 0 ? 1.3 + 1.5 : gh + fh * (f - 1) + 1.55); if (y + 1.1 > top) break; for (const s of [-1, 1]) windowUnit(face, s * bwid * 0.25, y, Math.min(1.0, bwid * 0.36), 1.95, wst, r, lite); }
    }
    // 처마 장식 + 까치발 + 굴뚝·지붕
    box(g, w - 0.02, 0.38, 0.65, trim, 0, H + 0.1, 0.2, true);
    box(g, w - 0.02, 0.2, 0.32, sillM, 0, H - 0.22, 0.12);
    if (!lite) for (let i = 0; i <= Math.floor(w / 1.3); i++) box(g, 0.14, 0.32, 0.36, sillM, -w / 2 + 0.25 + i * ((w - 0.5) / Math.floor(w / 1.3)), H - 0.45, 0.18);
    if (o.mansard) { const roof = box(g, w - 0.02, 1.7, 3.6, plainM('#4f555c', 0.6), 0, H + 0.95, -1.9, true); roof.rotation.x = -0.32; for (let b = 0; b < bays; b++) { const dg = new THREE.Group(); dg.position.set(-w / 2 + bw * (b + 0.5), H + 0.95, -0.95); g.add(dg); box(dg, 0.9, 1.0, 0.6, plainM('#4f555c', 0.6), 0, 0, 0); windowUnit(dg, 0, 0, 0.55, 0.7, { ...wst, shutter: null, lintel: 'flat' }, r, true); } }
    for (const sx of [-1, 1]) if (r() < 0.8) box(g, 0.8, 1.5, 0.8, wm, sx * (w / 2 - 0.7), H + 0.75, -D * 0.6, true);
    if (!lite && r() < 0.4) box(g, 1.6, 1.0, 1.6, plainM('#8f9499', 0.5, 0.4), (r() - 0.5) * w * 0.4, H + 0.5, -D * 0.5, true); // 옥상 설비
    add(g);
    g.updateMatrixWorld(true);
    if (doorInfo && o.liveDoor) {
      const p = new THREE.Vector3(doorInfo.lx, 0, 0.05).applyMatrix4(g.matrixWorld), nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
      const d = { x: p.x, z: p.z, nx: nrm.x, nz: nrm.z, out: doorInfo.out, leaf: doorInfo.leaf, open: 0, want: 0, shop: doorInfo.shop || null, ry };
      if (doorInfo.shop) {
        const toW = (q) => { const v = new THREE.Vector3(q.x, 0, q.z).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z }; };
        d.spots = doorInfo.spots.map(toW); d.seats = doorInfo.seats.map((q) => ({ ...toW(q), ry: q.ry + ry })); d.clerk = toW(doorInfo.clerk); d.ry = ry;
        shops.push(d);
      }
      doors.push(d);
    }
    return g;
  }
  let shopI = 0;
  const nextShop = () => SHOP_KINDS[shopI++ % SHOP_KINDS.length];
  // 한 줄(앞면이 공원을 향함): lots.js 의 특수 건물 구간을 뺀 빈 구간을 폭을 섞어 빈틈없이 채운다
  function row(side, wOf, pick) {
    const axis = side === 'N' || side === 'S' ? 'x' : 'z', sgn = side === 'N' || side === 'W' ? -1 : 1;
    for (const [a, b] of freeSegs(side)) for (const [t0, t1] of fillSeg(a, b, wOf)) {
      const w = t1 - t0, c = (t0 + t1) / 2, o = { w, ...pick(c, w) };
      if (o.liveDoor === undefined) o.liveDoor = !!o.shop || (Math.abs(c) < 110 && R() < 0.35);
      if (axis === 'x') building(c, sgn * (BZ + 0.5), sgn > 0 ? Math.PI : 0, o);
      else building(sgn * (BX + 0.5), c, sgn > 0 ? -Math.PI / 2 : Math.PI / 2, o);
    }
  }
  const pickOf = (arr) => arr[Math.floor(R() * arr.length)];
  // 북쪽: Beacon Hill 타운하우스(망사드 지붕 섞임). State House·레스토랑·꽃집·볼링장 자리는 lots.js. 가운데 근처 두 채는 1층 가게
  row('N', (t) => (Math.abs(t + 40) < 4 || Math.abs(t - 70) < 4 ? 8.4 : 6 + Math.floor(R() * 3) * 1.4), (c, w) => {
    const shop = w > 8 && w < 8.8 && (Math.abs(c + 36) < 4 || Math.abs(c - 74) < 4) ? nextShop() : null;
    return { n: 3 + Math.floor(R() * 3), st: pickOf(shop ? STYLES.mixed : STYLES.beacon), shop, mansard: !shop && R() < 0.45 };
  });
  stateHouse(add, 0, -(BZ + 0.5));
  // 남쪽: 석조 중층. 가운데에는 가게가 줄지어 있는 상가 블록(2층), 군데군데 1층 가게. 카페·공방·도서관 자리는 lots.js
  row('S', (t) => (t >= -42 && t < 6 ? 8 : 9 + Math.floor(R() * 3) * 2), (c, w) => {
    if (c > -42 && c < 6 && w <= 8.5) return { n: 2, st: STYLES.mixed[(Math.floor((c + 42) / 8)) % 4], shop: nextShop(), liveDoor: true };
    const shop = Math.abs(c) < 110 && w > 8 && R() < 0.25 ? nextShop() : null;
    return { n: 4 + Math.floor(R() * 3), st: pickOf(shop ? STYLES.mixed : STYLES.stoneMid), shop };
  });
  // 서쪽: 브라운스톤 줄(베이 창·높은 계단). 가운데(서문 건너편)는 아쿠아리움
  row('W', () => 7.6 + Math.floor(R() * 2) * 1.2, () => ({ n: 4, st: pickOf(R() < 0.75 ? STYLES.brown : STYLES.beacon) }));
  // 동쪽: 4~6층 상가 건물(1층마다 가게) + 흰 교회 첨탑
  church(add, BX + 0.5, lotMid('church'));
  row('E', () => 9 + Math.floor(R() * 3) * 1.5, (c, w) => ({ n: 4 + Math.floor(R() * 3), st: pickOf(STYLES.mixed), shop: w > 8 ? nextShop() : null, mansard: R() < 0.2 }));
  // 멀리 스카이라인(유리 고층)
  const towerTex = (c1, c2) => canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = c1; x.fillRect(0, 0, w, h);
    for (let yy = 0; yy < h; yy += 8) { x.fillStyle = c2; x.fillRect(0, yy, w, 2); }
    for (let xx = 0; xx < w; xx += 16) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(xx, 0, 2, h); }
  }, { aniso: 2 });
  const towers = [
    { x: 245, z: 40, w: 30, d: 14, h: 120, c: ['#7fa6c9', '#5d82a6'], ry: 0.5 },   // Hancock 풍(놀이공원은 남쪽 z 128~370, x ±112)
    { x: -240, z: -50, w: 26, d: 26, h: 105, c: ['#a6a59c', '#7f7e76'], top: true },  // Prudential 풍
    { x: -150, z: 200, w: 22, d: 22, h: 80, c: ['#8fb3cf', '#6c90ad'] },
    { x: 160, z: 210, w: 24, d: 20, h: 70, c: ['#b8b2a6', '#958f83'] },
    { x: 260, z: -170, w: 22, d: 22, h: 95, c: ["#86a8c4", "#6587a3"] },
    { x: 270, z: 150, w: 26, d: 18, h: 75, c: ['#9db7cc', '#7895ad'] },
    { x: -170, z: 60, w: 22, d: 22, h: 60, c: ['#a9a59a', '#86827a'] },
    { x: 130, z: -210, w: 20, d: 20, h: 55, c: ['#b5ae9f', '#928b7d'] },
  ];
  for (const t of towers) {
    const mat = new THREE.MeshStandardMaterial({ map: towerTex(...t.c), roughness: 0.25, metalness: 0.4 });
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping; mat.map.repeat.set(Math.round(t.w / 4), Math.round(t.h / 16));
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mat); m.position.set(t.x, t.h / 2, t.z); m.rotation.y = t.ry || 0; add(m);
    if (t.top) add(at(mk(new THREE.BoxGeometry(t.w * 0.6, 8, t.d * 0.6), '#8a897f'), t.x, t.h + 4, t.z));
  }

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
  const headM = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff2c0', emissiveIntensity: 0.6 }), tailM = new THREE.MeshStandardMaterial({ color: '#c0392b', emissive: '#a01010', emissiveIntensity: 0.5 });
  const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(20, 128); x.lineTo(44, 128); x.lineTo(64, 0); x.lineTo(0, 0); x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const beamG = new THREE.PlaneGeometry(2.6, 6.4), beamM = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  function carNight(k) { headM.emissiveIntensity = 0.6 + k * 3; tailM.emissiveIntensity = 0.5 + k * 1.5; beamM.opacity = k * 0.35; beamM.visible = k > 0.02; }
  function car(color, i) {
    const g = makeCar(color, CAR_KINDS[i % CAR_KINDS.length], { headM, tailM });
    // 밤에 켜지는 헤드라이트 빛줄기(앞 땅에 비치는 반투명 판)
    const beam = new THREE.Mesh(beamG, beamM); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, g.userData.front + 3.2); beam.renderOrder = 1; g.add(beam);
    return g;
  }
  const lanes = [{ off: 1.9, dir: 1 }, { off: 5.2, dir: 1 }, { off: 8.8, dir: -1 }, { off: 12.1, dir: -1 }]; // 우측통행: 공원 쪽 차선이 시계 반대(dir 1)
  lanes.forEach((ln, li) => {
    const X = RX + ln.off, Z = RZ + ln.off, r = 8 + ln.off, P = per(X, Z, r), n = 4;
    for (let i = 0; i < n; i++) {
      const c = car(carCols[(li * 3 + i) % carCols.length], li * 2 + i * 3 + (i >> 1)); live(c);
      cars.push({ g: c, X, Z, r, P, s: (P / n) * i + R() * 20, v: (8 + R() * 3) * ln.dir });
    }
  });
  // 차: 빨간불이면 횡단보도 앞에서 서고, 앞차와 간격을 둔다
  const crossS = (c) => { const L1 = 2 * (c.X - c.r), L2 = 2 * (c.Z - c.r), q = (Math.PI / 2) * c.r; return [c.X - c.r, L1 + q + c.Z - c.r, L1 + q + L2 + q + c.X - c.r, 2 * L1 + 2 * q + L2 + q + c.Z - c.r]; };
  for (const c of cars) c.cs = crossS(c);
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
  });

  // 사람(나·남) 자리에 부딪힌 차: 차 몸통 안이고 4 m/s 넘게 움직이면 { vx, vz } (차 방향으로)
  const hitBy = (x, z) => {
    for (const c of cars) { if (!(c.mv > 4)) continue; const dx = x - c.g.position.x, dz = z - c.g.position.z, al = dx * c.fx + dz * c.fz, lat = dx * c.fz - dz * c.fx;
      if (al > -2.3 && al < 2.6 && Math.abs(lat) < 1.15) return { vx: c.fx * c.mv * 0.9 + c.fz * Math.sign(lat || 1) * 2.5, vz: c.fz * c.mv * 0.9 - c.fx * Math.sign(lat || 1) * 2.5 }; }
    return null;
  };
  return { doors, shops, cars, carNight, colliders, hitBy, sig: sigPhase, update(t, dt) { for (const u of updaters) u(t, dt); },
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

// 금색 돔 건물(State House 풍): 붉은 벽돌 본관 + 양 날개, 흰 석재 모서리(퀸)·화강암 밑단·치형 코니스·난간,
// 1층 아치 회랑 위에 기둥 8개 현관·박공, 흰 드럼(창·기둥) 위 갈빗대 금색 돔과 랜턴. 모두 정적이라 bake 가 재질별로 합친다
function stateHouse(add, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); // 앞면 +z, 본관 앞면 z=0
  const bm = brick('#a5482f', '#d9cdbd'), granite = stoneM('#8f8b84', 2), white = plainM('#f4f1ea', 0.6), cream = plainM('#ebe5d8', 0.7), dark = plainM('#2b2623', 0.9);
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a62a', metalness: 0.85, roughness: 0.28 }), gold2 = new THREE.MeshStandardMaterial({ color: '#e7bf4d', metalness: 0.85, roughness: 0.22 });
  const r = rng(1795), B = 1.2; // B: 화강암 밑단 높이
  const wst = { trim: '#f4f1ea', sill: '#efeae0', muntin: true };
  // 몸체: 본관(26×13) + 날개(9×11, 1m 뒤로)
  box(g, 46, B, 25, granite, 0, B / 2, -12, true);
  // 본관은 속이 빈 껍데기(안은 statehouse.js): 앞벽(가운데 문 2.4×3.6)·옆·뒤·지붕
  box(g, 25.18, 13, 0.4, bm, 0, B + 6.5, -23.8, true); for (const s of [-1, 1]) box(g, 0.4, 13, 23.98, bm, s * 12.8, B + 6.5, -12.01, true); // 모서리 끝면이 앞면과 같은 평면에 겹치지 않게
  box(g, 25.96, 0.52, 23.96, bm, 0, B + 12.76, -12.02, true); box(g, 25.96, 9.4, 0.4, bm, 0, B + 3.6 + 4.7, -0.2, true);
  for (const s of [-1, 1]) box(g, 11.78, 3.6, 0.4, bm, s * 7.09, B + 1.8, -0.2, true);
  for (const s of [-1, 1]) box(g, 9, 11, 22, bm, s * 17.5, B + 5.5, -12.5, true);
  // 모서리 퀸: 크고 작은 흰 돌을 번갈아(앞면에서 살짝 나옴)
  const quoins = (cx, y0, y1, zf, dir) => { for (let y = y0, i = 0; y + 0.45 <= y1; y += 0.5, i++) { const w = i % 2 ? 0.55 : 0.85; box(g, w, 0.44, 0.1, white, cx - dir * w / 2, y + 0.22, zf + 0.05); } };
  for (const s of [-1, 1]) { quoins(s * 13, B, B + 13, 0, s); quoins(s * 22, B, B + 11, -1.5, s); quoins(s * 13.05, B, B + 11, -1.5, -s); }
  // 코니스 + 치형(dentil)
  const cornice = (cx, w, y, zf, d) => {
    box(g, w + 0.6, 0.35, d + 0.6, white, cx, y + 0.5, zf - d / 2 + 0.3, true);
    box(g, w + 0.3, 0.25, d + 0.3, cream, cx, y + 0.2, zf - d / 2 + 0.15);
    for (let xx = cx - w / 2 + 0.2; xx <= cx + w / 2 - 0.1; xx += 0.42) box(g, 0.2, 0.2, 0.16, white, xx, y - 0.02, zf + 0.08);
  };
  cornice(0, 26, B + 13, 0, 24);
  for (const s of [-1, 1]) cornice(s * 17.5, 9, B + 11, -1.5, 22);
  // 난간(날개 지붕 앞)
  const balus = (cx, w, y, zf) => {
    box(g, w, 0.18, 0.4, white, cx, y + 0.09, zf); box(g, w, 0.16, 0.42, white, cx, y + 0.95, zf);
    for (let xx = cx - w / 2 + 0.2; xx <= cx + w / 2 - 0.1; xx += 0.32) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.7, 8), white); b.position.set(xx, y + 0.53, zf); g.add(b); }
    for (const s of [-1, 1]) box(g, 0.4, 1.1, 0.46, white, cx + s * (w / 2 - 0.2), y + 0.55, zf);
  };
  for (const s of [-1, 1]) balus(s * 17.5, 9, B + 11.85, -1.2);
  // 날개 창: 1층 키스톤, 2층 아치, 창 사이 띠
  for (const s of [-1, 1]) {
    const wf = new THREE.Group(); wf.position.set(s * 17.5, 0, -1.5); g.add(wf);
    for (const bx of [-2.4, 2.4]) { windowUnit(wf, bx, B + 2.4, 1.3, 2.4, { ...wst, lintel: 'key' }, r); windowUnit(wf, bx, B + 7.4, 1.3, 2.6, { ...wst, lintel: 'arch' }, r); }
    box(wf, 9, 0.3, 0.14, white, 0, B + 5.0, 0.07);
  }
  // 본관 앞면 회랑 양옆 창
  const cf = new THREE.Group(); g.add(cf);
  for (const s of [-1, 1]) { windowUnit(cf, s * 11.4, B + 2.6, 1.1, 2.4, { ...wst, lintel: 'key' }, r); windowUnit(cf, s * 11.4, B + 8.2, 1.1, 2.8, { ...wst, lintel: 'arch' }, r); }
  // 1층 아치 회랑(7칸): 기둥 + 아치 위 벽(아치 모양 구멍), 안쪽은 어두운 그늘
  const AW = 20, n = 7, bw = AW / n, pier = 0.7, ar = (bw - pier) / 2, h0 = B + 3.0;
  box(g, AW + 0.7, B, 2.5, granite, 0, B / 2, 1.75, true); // 회랑 바닥
  for (const s of [-1, 1]) box(g, AW / 2 - 1.2, 4.4, 0.1, dark, s * (AW / 4 + 0.6), B + 2.2, 0.05); box(g, 2.4, 0.8, 0.1, dark, 0, B + 4.0, 0.05);
  for (const s of [-1, 1]) box(g, 0.25, 3.8, 0.3, white, s * 1.32, B + 1.9, 0.1); box(g, 2.9, 0.3, 0.3, white, 0, B + 3.75, 0.1); // 문틀
  for (let i = 0; i <= n; i++) box(g, pier, 3.0, 3, white, -AW / 2 + i * bw, B + 1.5, 1.5, true);
  const sp = new THREE.Shape(); sp.moveTo(-bw / 2, 0); sp.lineTo(-ar, 0); sp.absarc(0, 0, ar, Math.PI, 0, true); sp.lineTo(bw / 2, 0); sp.lineTo(bw / 2, 1.5); sp.lineTo(-bw / 2, 1.5); sp.closePath();
  const spG = new THREE.ExtrudeGeometry(sp, { depth: 3, bevelEnabled: false, curveSegments: 10 });
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(spG, white); m.position.set(-AW / 2 + (i + 0.5) * bw, h0, 0); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  for (let i = 0; i < n; i++) box(g, 0.32, 0.5, 0.1, cream, -AW / 2 + (i + 0.5) * bw, h0 + ar - 0.1, 3.05); // 키스톤
  // 2층 현관: 바닥판, 기둥 8개(받침·주두), 엔타블러처 + 치형, 박공
  box(g, AW + 0.8, 0.5, 3.6, white, 0, h0 + 1.75, 1.6, true);
  const y1 = h0 + 2.0, CH = 6.2;
  for (let i = 0; i < 8; i++) {
    const cx = -8.75 + i * 2.5;
    box(g, 0.95, 0.35, 0.95, white, cx, y1 + 0.17, 2.4);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, CH, 16), white); sh.position.set(cx, y1 + 0.35 + CH / 2, 2.4); sh.castShadow = true; g.add(sh);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.38, 0.55, 16), white); cap.position.set(cx, y1 + 0.35 + CH + 0.27, 2.4); g.add(cap);
    box(g, 1.15, 0.2, 1.15, white, cx, y1 + 0.35 + CH + 0.65, 2.4);
  }
  for (const xx of [-5, 0, 5]) windowUnit(cf, xx, y1 + 3.0, 1.4, 3.0, { ...wst, lintel: 'arch' }, r);
  const ey = y1 + 0.35 + CH + 0.75;
  box(g, AW + 1, 0.6, 3.8, white, 0, ey + 0.3, 1.7, true); box(g, AW + 1.3, 0.3, 4.0, cream, 0, ey + 0.75, 1.75);
  for (let xx = -AW / 2; xx <= AW / 2; xx += 0.42) box(g, 0.2, 0.2, 0.16, white, xx, ey + 0.5, 3.68);
  const ped = new THREE.Shape(); ped.moveTo(-(AW + 1.3) / 2, 0); ped.lineTo((AW + 1.3) / 2, 0); ped.lineTo(0, 3.0); ped.closePath();
  const pm = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 3.9, bevelEnabled: false }), white); pm.position.set(0, ey + 0.9, -0.2); pm.castShadow = true; g.add(pm);
  const ang = Math.atan2(3.0, (AW + 1.3) / 2), rake = Math.hypot(3.0, (AW + 1.3) / 2);
  for (const s of [-1, 1]) { const rk = box(g, rake + 0.3, 0.25, 0.3, cream, s * (AW + 1.3) / 4, ey + 0.9 + 1.5, 3.85); rk.rotation.z = -s * ang; }
  const ocu = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 24), dark); ocu.rotation.x = Math.PI / 2; ocu.position.set(0, ey + 1.9, 3.72); g.add(ocu);
  const ocr = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.12, 8, 24), white); ocr.position.set(0, ey + 1.9, 3.76); g.add(ocr);
  // 돔: 흰 드럼(기둥·창) + 금색 반구와 갈빗대 + 랜턴(작은 기둥·작은 돔·솔방울)
  const DZ = -11, dy = B + 13.85;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.5, 3.4, 40), white); drum.position.set(0, dy + 1.7, DZ); drum.castShadow = true; g.add(drum);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, pil = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 0.25), cream);
    pil.position.set(Math.sin(a) * 7.45, dy + 1.7, DZ + Math.cos(a) * 7.45); pil.rotation.y = a; g.add(pil);
    const wa = a + Math.PI / 16, wn = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.1), dark);
    wn.position.set(Math.sin(wa) * 7.42, dy + 1.6, DZ + Math.cos(wa) * 7.42); wn.rotation.y = wa; g.add(wn);
  }
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(7.75, 7.75, 0.45, 40), white); ring.position.set(0, dy + 3.6, DZ); g.add(ring);
  const domeY = dy + 3.8;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), gold); dome.position.set(0, domeY, DZ); dome.castShadow = true; g.add(dome);
  for (let i = 0; i < 8; i++) { const rb = new THREE.Mesh(new THREE.TorusGeometry(7.04, 0.09, 6, 32, Math.PI), gold2); rb.position.set(0, domeY, DZ); rb.rotation.y = (i / 8) * Math.PI; g.add(rb); }
  const ly = domeY + 6.9;
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 20), white); lb.position.set(0, ly + 0.3, DZ); g.add(lb);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.8, 8), white); c.position.set(Math.sin(a) * 1.25, ly + 1.5, DZ + Math.cos(a) * 1.25); g.add(c); }
  const lr = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.3, 20), white); lr.position.set(0, ly + 2.55, DZ); g.add(lr);
  const ld = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold); ld.position.set(0, ly + 2.7, DZ); g.add(ld);
  const pc = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), gold2); pc.scale.y = 1.5; pc.position.set(0, ly + 4.4, DZ); g.add(pc);
  const pcs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.5, 8), gold2); pcs.position.set(0, ly + 3.95, DZ); g.add(pcs);
  // 앞 계단(화강암)
  for (let i = 0; i < 3; i++) { const d = (3 - i) * 0.8 + 0.1; box(g, 22, 0.3, d, granite, 0, 0.15 + i * 0.3, 2.95 + d / 2); }
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  add(g);
}

// 흰 교회 첨탑(Park Street Church 풍)
function church(add, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
  const brick = lit('#9e4a33', { rough: 0.85 }), white = lit('#f6f3ec', { flat: false, rough: 0.6 });
  g.add(at(mk(new THREE.BoxGeometry(14, 12, 20), brick), 0, 6, -10));
  const roof = new THREE.Shape(); roof.moveTo(-7.4, 0); roof.lineTo(7.4, 0); roof.lineTo(0, 4); roof.closePath();
  g.add(at(mk(new THREE.ExtrudeGeometry(roof, { depth: 20, bevelEnabled: false }), tmat('roofSlate', 3, 2)), 0, 12, -20));
  g.add(at(mk(new THREE.BoxGeometry(6, 16, 6), brick), 0, 8, 1));
  g.add(at(mk(new THREE.BoxGeometry(5, 4, 5), white), 0, 18, 1));
  g.add(at(mk(new THREE.CylinderGeometry(2, 2.3, 4, 8), white), 0, 22, 1));
  g.add(at(mk(new THREE.CylinderGeometry(1.4, 1.6, 3, 8), white), 0, 25.5, 1));
  g.add(at(mk(new THREE.ConeGeometry(1.4, 9, 8), white), 0, 31.5, 1));
  const door = lit('#2a2420'); g.add(at(mk(new THREE.BoxGeometry(2, 3.4, 0.1), door), 0, 1.7, 4.02));
  for (const y of [7, 11]) g.add(at(mk(new THREE.BoxGeometry(1.2, 2.2, 0.1), lit('#2c3e50', { rough: 0.3 })), 0, y, 4.02));
  add(g);
}
