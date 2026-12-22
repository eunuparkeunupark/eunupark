// 공원 맵: 보스턴 커먼 같은 도심 공원. 단위 m, y 위, 북쪽 = -z, 동쪽 = +x.
//  · 가운데 분수 광장(방사형 길), 북서 연못, 남쪽 책상 광장, 동쪽 스포츠 구역(농구·배드민턴·복싱·풋살)
//  · 둘레는 검은 철 울타리(넘어갈 수 없음). 울타리 밖 인도·차도·빌딩은 city.js(보기만)
import * as THREE from 'three';
import { Q } from './quality.js';
import { C, mk, lit, at, rng, textTexture, canvasTex, floor, roundedBox, blobTexture } from './gfx.js';
import { tmat } from './v/tex.js';
import { quack } from './sound.js';
import { wind } from './v/sway.js';
import { buildCourt, COURT } from './court.js';
import { addFace } from './cat.js';
import { K, SDX } from './layout.js';
import { concertClear, onStage } from './concert.js';
import { nearPlay, SPOTS } from './swings.js';
import { buildPond } from './pond.js';
import { onGolf } from './golf.js';
import { amuseDeco, amSurface, PATHS as AM_PATHS_L, PATHS_W as AM_PATHS, PLAZAS_W as AM_PLAZAS, amW, AMX } from './amlayout.js';
import { plazaTexture, deskPlazaTexture, flagTexture, basinTexture, deskTopTexture, fountainParts, deskParts, makeProps, mapBoardTexture, lathe } from './mapdeco.js';
import { offer, withdraw } from './lightpool.js';

export const PARK = { x0: -80 * K, x1: 80 * K, z0: -60 * K, z1: 60 * K }; // 1.5배(240×180m)
export const WALK = { x0: PARK.x0 + 1.2, x1: PARK.x1 - 1.2, z0: PARK.z0 + 1.2, z1: PARK.z1 - 1.2 }; // 걸을 수 있는 곳
export const PLAZA = { x: 0, z: 0, r: 12 };
export const DESKS = { x: 0, z: 51, r: 17.25 };
const DESK_RING = 8.6; // 둘레 책상 6개가 놓이는 반지름
export const POND = { x: -63, z: -45, rx: 19, rz: 11 };
const PD_DEPTH = -1.0; // 연못 바닥 높이(수영)
// 연못 가장자리까지 거리: 방향 (c, s) 의 타원 반지름, 그리고 점에서 가장자리까지(안쪽이면 음수)
const pondR = (c, s) => 1 / Math.sqrt((c / POND.rx) ** 2 + (s / POND.rz) ** 2);
export function pondDist(x, z) { const dx = x - POND.x, dz = z - POND.z, d = Math.hypot(dx, dz) || 1e-4; const r = pondR(dx / d, dz / d); return { e: d - r, r, d, nx: dx / d, nz: dz / d }; }
const swimmers = []; // main 이 매 프레임 채움(오리가 피함)
export const SPORTS = { x0: 40 + SDX, x1: 76 + SDX, z0: -50, z1: 52 };
export const FUTSAL = { x: 55 + SDX, z: 40, w: 12, l: 20 };
export const LOOP = { x: 73 + SDX, z: 83, r: 8 }; // 울타리 안 둘레길(둥근 직사각형)
export const LOOP_W = 2.4; // 둘레길 폭
// 둘레길 가운데 선까지의 거리(둥근 직사각형)
export function loopDist(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax > LOOP.x - LOOP.r && az > LOOP.z - LOOP.r) return Math.abs(Math.hypot(ax - (LOOP.x - LOOP.r), az - (LOOP.z - LOOP.r)) - LOOP.r);
  return Math.min(ax > LOOP.x - LOOP.r - 1 ? Math.abs(ax - LOOP.x) : 99, az > LOOP.z - LOOP.r - 1 ? Math.abs(az - LOOP.z) : 99);
}

// 길(중심선). 폭은 w
const PATHS = [
  { w: 2.6, pts: [[0, -12], [0, -54], [0, -90]] },                                      // 북문
  { w: 2.6, pts: [[0, 12], [0, DESKS.z - DESKS.r + 0.5]] },                                                    // 남 → 책상 광장
  { w: 2.6, pts: [[0, DESKS.z + DESKS.r - 0.5], [0, 90]] },                                                    // 책상 광장 → 남문
  { w: 2.6, pts: [[-12, 0], [-60, 0], [-120, 0]] },                                       // 서문
  { w: 3.0, pts: [[12, 0], [45, 0], [84, 0], [120, 0]] },                                 // 동문(스포츠 구역 가운데로)
  { w: 2.2, pts: [[-8.5, -8.5], [-30, -22], [-52, -29], [-78, -30], [-96, -48], [-108, -78], [-108, -90]] }, // 북서(연못 남쪽으로)
  { w: 2.2, pts: [[-8.5, 8.5], [-36, 30], [-66, 48], [-90, 66], [-108, 80], [-108, 90]] }, // 남서
  { w: 2.2, pts: [[8.5, -8.5], [30, -27], [52, -38], [82.8, -32]] },                      // 북동 → 농구장
  { w: 2.2, pts: [[8.5, 8.5], [30, 27], [52, 34], [82.8, 26]] },                          // 남동 → 복싱
  { w: 2.4, pts: [[84, -48], [84, -24], [84, 0], [84, 24], [84, 50]], sports: true },    // 스포츠 구역 길(발판 앞)
];

function blobs(list, op) {
  const m = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m, list.length), M = new THREE.Matrix4();
  list.forEach((b, i) => im.setMatrixAt(i, M.makeScale(b.r, 1, b.r).setPosition(b.x, 0.03, b.z)));
  im.renderOrder = 1; im.name = 'liveBlobs'; return im;
}

export function buildMap(scene) {
  const colliders = []; // {x, z, r}
  const rects = [];     // {x0,x1,z0,z1} 못 들어가는 상자(코트 펜스 등)
  const updaters = [];
  const statics = new THREE.Group(); statics.name = 'statics'; scene.add(statics); // main 이 bake 한다
  const add = (o) => (statics.add(o), o);
  const live = (o) => (scene.add(o), o);
  let R = rng(11);

  // ── 바닥 ──
  // 풀뿌리 바닥: 옅은 얼룩 + 짧은 풀결 + 군데군데 흙(대비는 낮게, 풀잎이 위를 덮는다)
  const meadow = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, map: canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#2f7a1c'; x.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let i = 0; i < 60; i++) { const cx = r() * w, cy = r() * h, rr = 30 + r() * 70, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      const c = r() < 0.5 ? '90,160,45' : '40,100,25'; g.addColorStop(0, `rgba(${c},.22)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
    // 촘촘한 잔디결: 짧은 선을 아주 많이(어두운 결 위에 밝은 잎끝)
    x.lineWidth = 1;
    for (let i = 0; i < 26000; i++) { const px = r() * w, py = r() * h, l = 2 + r() * 4, a = -1.57 + (r() - 0.5) * 1.6, v = r();
      x.strokeStyle = v < 0.4 ? 'rgba(25,70,15,.45)' : v < 0.85 ? 'rgba(110,185,55,.45)' : 'rgba(170,220,90,.5)';
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  }, { repeat: [(PARK.x1 - PARK.x0) / 3, (PARK.z1 - PARK.z0) / 3] }) });
  { // 잔디 바닥: 연못 자리는 구멍(수영하는 몸이 바닥 면에 가려 투명해 보이지 않게)
    const s = new THREE.Shape(); s.moveTo(PARK.x0, PARK.z0); s.lineTo(PARK.x1, PARK.z0); s.lineTo(PARK.x1, PARK.z1); s.lineTo(PARK.x0, PARK.z1); s.closePath();
    const h = new THREE.Path(); h.absellipse(POND.x, -POND.z, POND.rx, POND.rz, 0, Math.PI * 2, true); s.holes.push(h);
    const g = new THREE.ShapeGeometry(s, 64), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - PARK.x0) / (PARK.x1 - PARK.x0), (p.getY(i) - PARK.z0) / (PARK.z1 - PARK.z0));
    live(floor(g, meadow, 0));
  }
  const gravel = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = C.path; x.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 2600; i++) { const v = r(); x.fillStyle = v > 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(90,70,40,.16)'; x.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5); }
  }, { repeat: [1, 1] }), roughness: 0.95 });

  // 길: 판석 포장 곡선 띠(uv 는 길이 방향으로 반복) + 양옆 경계석
  const flags = new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.9 }), curbM = lit('#b8b1a4', { flat: false, rough: 0.8 });
  const pathPts = [], curves = [], curbRuns = [];
  for (const p of PATHS) {
    // 길끼리 겹치는 갈림목·둘레길·스포츠 바닥과 깊이가 섞이지 않게 길마다 polygonOffset 층을 따로(재질 복제, 텍스처는 공유)
    const pm = flags.clone(), lay = 3 + curves.length; pm.polygonOffset = true; pm.polygonOffsetFactor = -lay; pm.polygonOffsetUnits = -lay * 4;
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    curves.push({ curve, p });
    const len = curve.getLength(), N = Math.max(8, Math.round(len / 1.5)), P = curve.getSpacedPoints(N);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], t = b.clone().sub(a).normalize();
      const n = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(p.w / 2);
      pos.push(P[i].x + n.x, 0, P[i].z + n.z, P[i].x - n.x, 0, P[i].z - n.z);
      uv.push(0, (i * len) / N / 3, 1, (i * len) / N / 3);
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      pathPts.push([P[i].x, P[i].z, p.w / 2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, pm); m.position.y = 0.014; m.receiveShadow = true; add(m);
    curbRuns.push({ P, N, p, pi: curves.length - 1 });
  }
  // 양옆 경계석(낮은 화강암 띠): 광장·둘레길·다른 길·스포츠 바닥 안으로 들어가는 칸은 끊는다(이음새가 겹쳐 보이지 않게)
  {
    const own = (x, z, pi) => { // 다른 무언가의 바닥 위인가
      for (const q of [PLAZA, DESKS]) if (Math.hypot(x - q.x, z - q.z) < q.r + 0.3) return true;
      if (x > 82 && z > SPORTS.z0 && z < SPORTS.z1) return true;
      if (loopDist(x, z) < 1.4) return true;
      for (const r of curbRuns) if (r.pi !== pi) for (const v of r.P) if ((v.x - x) ** 2 + (v.z - z) ** 2 < (r.p.w / 2 + 0.35) ** 2) return true;
      return false;
    };
    for (const { P, N, p, pi } of curbRuns) for (const sd of [1, -1]) {
      const cp = [], ci = [], ok = [];
      for (let i = 0; i <= N; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], t = b.clone().sub(a).normalize(), nx = -t.z * sd, nz = t.x * sd, h = p.w / 2;
        cp.push(P[i].x + nx * h, 0.04, P[i].z + nz * h, P[i].x + nx * (h + 0.14), 0.04, P[i].z + nz * (h + 0.14), P[i].x + nx * (h + 0.16), 0, P[i].z + nz * (h + 0.16));
        ok.push(!own(P[i].x + nx * (h + 0.08), P[i].z + nz * (h + 0.08), pi));
      }
      for (let i = 0; i < N; i++) if (ok[i] && ok[i + 1]) { const k = i * 3; ci.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5); }
      if (!ci.length) continue;
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
      if (cg.attributes.normal.getY(ci[0]) < 0) { cg.setIndex(ci.map((v, i) => ci[i - (i % 3) + [0, 2, 1][i % 3]])); cg.computeVertexNormals(); }
      add(mk(cg, curbM, { cast: false }));
    }
  }
  // 둘레길(둥근 직사각형 띠)
  {
    const s = new THREE.Shape(), h = new THREE.Path(), W = LOOP_W;
    const rr = (sh, X, Z, r) => { sh.moveTo(-X + r, -Z); sh.lineTo(X - r, -Z); sh.quadraticCurveTo(X, -Z, X, -Z + r); sh.lineTo(X, Z - r); sh.quadraticCurveTo(X, Z, X - r, Z); sh.lineTo(-X + r, Z); sh.quadraticCurveTo(-X, Z, -X, Z - r); sh.lineTo(-X, -Z + r); sh.quadraticCurveTo(-X, -Z, -X + r, -Z); };
    rr(s, LOOP.x + W / 2, LOOP.z + W / 2, LOOP.r + W / 2); rr(h, LOOP.x - W / 2, LOOP.z - W / 2, LOOP.r - W / 2); s.holes.push(h);
    const g = new THREE.ShapeGeometry(s, 8); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
    add(floor(g, gravel, 0.01, 2));
  }
  // 광장: 벽돌 포장 + 돌 테두리
  // 분수 광장은 동심원 화강암, 책상 광장은 헤링본 벽돌 + 책상 밑 원판(mapdeco.js)
  const deskSpots = [[0, 0], ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return [Math.cos(a) * DESK_RING, Math.sin(a) * DESK_RING]; })];
  for (const [p, tex] of [[PLAZA, plazaTexture(PLAZA.r)], [DESKS, deskPlazaTexture(DESKS.r, deskSpots)]]) {
    const m = floor(new THREE.CircleGeometry(p.r, 96), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 }), 0.026, 14); m.position.x = p.x; m.position.z = p.z; add(m);
    add(at(mk(lathe([[p.r + 0.2, 0], [p.r + 0.2, 0.05], [p.r + 0.15, 0.07], [p.r - 0.02, 0.07], [p.r - 0.04, 0.02]], 128), C.stone, { flat: false }), p.x, 0, p.z));
  }
  // 스포츠 구역 바닥(밝은 콘크리트)
  { const X0 = 82.4; const m = floor(new THREE.PlaneGeometry(SPORTS.x1 - X0, SPORTS.z1 - SPORTS.z0), lit('#c9c4b8', { rough: 0.95 }).clone(), 0.005, 1); m.position.x = (SPORTS.x1 + X0) / 2; m.position.z = (SPORTS.z0 + SPORTS.z1) / 2; add(m); }

  // ── 분수(Brewer Fountain 풍: 넓은 수반, 기둥, 접시 두 단) ──
  const stone = lit('#d9d2c3', { flat: false, rough: 0.7 }), stone2 = lit('#bfb6a4', { flat: false, rough: 0.7 });
  const waterNormal = canvasTex(256, 256, (x, w, h) => { // 잔물결 노멀맵(파란 바탕에 둥근 물결)
    x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, w, h); const r = rng(31);
    for (let i = 0; i < 90; i++) { const cx = r() * w, cy = r() * h, rr = 6 + r() * 26; const g = x.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, 1, cx, cy, rr); g.addColorStop(0, 'rgba(160,160,255,.55)'); g.addColorStop(1, 'rgba(96,96,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
  }, { repeat: [3, 3] });
  waterNormal.colorSpace = THREE.NoColorSpace;
  const water = new THREE.MeshStandardMaterial({ color: '#2f7fb8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.82, normalMap: waterNormal, normalScale: new THREE.Vector2(0.6, 0.6), depthWrite: false });
  water.name = 'water';
  {
    const f = new THREE.Group(); f.position.set(PLAZA.x, 0, PLAZA.z);
    // 수반(몰딩 테두리·계단·장식 기둥·갈빗대 접시·꼭대기 항아리는 mapdeco.js) + 모자이크 바닥(0.12), 물은 0.5 높이까지
    fountainParts(f, stone, stone2);
    f.add(floor(new THREE.CircleGeometry(4.0, 64), new THREE.MeshStandardMaterial({ map: basinTexture(), roughness: 0.6 }), 0.121));
    const pool = floor(new THREE.CircleGeometry(4.0, 64), water, 0.5); pool.name = 'live-water'; live(pool); pool.position.x = PLAZA.x; pool.position.z = PLAZA.z;
    for (const [y, r] of [[2.46, 1.75], [3.8, 0.9]]) { const w = floor(new THREE.CircleGeometry(r, 40), water, y); w.position.x = PLAZA.x; w.position.z = PLAZA.z; live(w); }
    // 접시 가장자리에서 떨어지는 물줄기(반투명 원뿔 띠)
    // 흐르는 줄무늬(세로 물결 알파맵, 아래로 흐름) + 가장자리 반짝임
    const streak = canvasTex(256, 128, (x, w, h) => {
      x.fillStyle = '#4a4a4a'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) { const sx = R() * w, sw = 1 + R() * 3, a = 0.3 + R() * 0.7; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(sx, R() * h * 0.3, sw, h * (0.4 + R() * 0.8)); }
    }, { repeat: [10, 1] });
    const sheetMat = new THREE.MeshStandardMaterial({ color: '#e3f3ff', roughness: 0.03, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, normalMap: waterNormal, alphaMap: streak, envMapIntensity: 2.2 });
    updaters.push((t) => { streak.offset.y = (t * 1.6) % 1; });
    for (const [y, r0, r1, h] of [[3.78, 0.95, 1.2, 1.3], [2.44, 1.8, 2.2, 1.9]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40, 1, true), sheetMat); c.position.set(PLAZA.x, y - h / 2, PLAZA.z); live(c); }
    updaters.push((t) => { waterNormal.offset.set(t * 0.03, t * 0.02); });
    add(f);
    // 떨어지는 물방울·튀는 물은 water.js(createWater 의 fountain)가 그린다
  }

  // ── 연못(Frog Pond 풍) ──
  let pondK = null;
  {
    // 물·진흙 바닥·회색 돌·연잎·갈대는 pond.js
    pondK = buildPond({ POND, pondR, depth: PD_DEPTH, add, live, updaters });
    // 오리(생물 그림체): 둥근 흰 몸·큰 둥근 머리·주황 부리·동그란 검은 눈과 팔자 수염, 물에서 까딱이다 가끔 머리를 숙인다
    const ducks = [], duckW = lit('#ffffff', { flat: false, rough: 0.6 }), beakM = lit('#f2a33a', { flat: false, rough: 0.5 });
    const duckBody = new THREE.SphereGeometry(0.26, 16, 12), duckHead = new THREE.SphereGeometry(0.17, 16, 12);
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Group(), body = new THREE.Group(); d.add(body);
      const b = mk(duckBody, duckW); b.scale.set(1, 0.75, 1.25); body.add(at(b, 0, 0.12, 0));
      const tail = mk(new THREE.ConeGeometry(0.09, 0.2, 8), duckW); tail.rotation.x = -1.0; body.add(at(tail, 0, 0.24, -0.33));
      for (const s of [-1, 1]) { const w = mk(duckBody, duckW); w.scale.set(0.25, 0.42, 0.75); body.add(at(w, s * 0.24, 0.16, -0.03)); }
      const neck = new THREE.Group(); neck.position.set(0, 0.24, 0.18); body.add(neck);
      const head = new THREE.Group(); head.position.set(0, 0.16, 0.04); neck.add(head);
      head.add(mk(duckHead, i ? duckW : lit('#2f6b3a', { flat: false, rough: 0.5 })));
      const beak = mk(new THREE.SphereGeometry(0.075, 12, 8), beakM); beak.scale.set(1.1, 0.42, 1.3); head.add(at(beak, 0, -0.06, 0.17));
      addFace(head, { r: 0.036, gap: 0.062, y: 0.06, z: 0.145, mus: 0 });
      d.userData = { a: R() * 6, r: 0.35 + R() * 0.45, sp: 0.05 + R() * 0.05, neck, body, dip: 4 + R() * 8 };
      live(d); ducks.push(d);
    }
    updaters.push((t) => {
      for (const d of ducks) {
        const u = d.userData, a = u.a + t * u.sp;
        let dx0 = POND.x + Math.cos(a) * POND.rx * u.r, dz0 = POND.z + Math.sin(a) * POND.rz * u.r;
        // 수영하는 사람은 피한다(1.3m 밖으로 비켜 감, 부드럽게)
        let ox = 0, oz = 0; for (const w of swimmers) { const ex = dx0 - w.x, ez = dz0 - w.z, e = Math.hypot(ex, ez); if (e < 1.3) { ox += (ex / (e || 1)) * (1.3 - e); oz += (ez / (e || 1)) * (1.3 - e); } }
        u.ox = (u.ox || 0) + (ox - (u.ox || 0)) * 0.08; u.oz = (u.oz || 0) + (oz - (u.oz || 0)) * 0.08;
        d.position.set(dx0 + u.ox, 0.05 + Math.sin(t * 2 + u.a) * 0.02, dz0 + u.oz); d.rotation.y = -a;
        u.body.rotation.x = Math.sin(t * 2 + u.a) * 0.05; u.body.rotation.z = Math.sin(t * 1.3 + u.a) * 0.04;
        const ph = (t + u.a * 3) % (u.dip + 1.6), k = ph > u.dip ? Math.sin(((ph - u.dip) / 1.6) * Math.PI) : 0; // 가끔 머리를 물에 숙였다 든다
        u.neck.rotation.x = k * 1.1;
        if (t > (u.qAt ??= u.a * 7 + 4)) { u.qAt = t + 9 + Math.random() * 20; quack(d.position.x, 0.3, d.position.z); } // 가끔 꽥
      }
    });
  }

  // ── 책상 광장: 둥근 책상 7개(가운데 + 둘레 6), 책상마다 의자 4개(앉을 수 있다. 자리는 벤치 쪽에서 만든다) ──
  const deskTop = new THREE.MeshStandardMaterial({ map: deskTopTexture(), roughness: 0.35 }), deskStone = lit('#cfc8ba', { flat: false, rough: 0.5 }), castIron = lit('#22262a', { flat: false, rough: 0.5 });
  const chairSpots = [];
  for (const [dx, dz] of deskSpots) {
    const x = DESKS.x + dx, z = DESKS.z + dz, g = new THREE.Group(); g.position.set(x, 0, z);
    deskParts(g, deskTop, deskStone, castIron);
    add(g); colliders.push({ x, z, r: 1.1, k: 'desk' });
    const a0 = Math.atan2(dz, dx) + Math.PI / 4;
    for (let k = 0; k < 4; k++) { const a = a0 + (k * Math.PI) / 2; chairSpots.push({ x: x + Math.cos(a) * 1.55, z: z + Math.sin(a) * 1.55, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
  }

  // ── 농구장(court.js). 배드민턴·복싱은 main 이 각 게임 모듈로 짓는다 ──
  const court = buildCourt(statics);
  rects.push({ ...COURT.fence, tag: 'bb' });

  // ── 무언가 있는 곳(나무·풀·벤치를 두지 않는 곳) ──
  function busy(x, z, m = 0) {
    if (x < PARK.x0 + 2 + m || x > PARK.x1 - 2 - m || z < PARK.z0 + 2 + m || z > PARK.z1 - 2 - m) return true;
    for (const p of [PLAZA, DESKS]) if (Math.hypot(x - p.x, z - p.z) < p.r + 0.8 + m) return true;
    if (((x - POND.x) / (POND.rx + 1.5 + m)) ** 2 + ((z - POND.z) / (POND.rz + 1.5 + m)) ** 2 < 1) return true;
    if (x > 82.4 - m && z > SPORTS.z0 - m && z < SPORTS.z1 + m) return true;
    if (onStage(x, z, m)) return true; // 콘서트 무대(concert.js)
    if (onGolf(x, z, Math.max(0, m))) return true; // 미니골프(golf.js)
    if (m >= 0 && nearPlay(x, z, m + 1)) return true; // 그네·흔들의자(swings.js). 풀은 그 아래에도 난다
    for (const [px, pz, w] of pathPts) if ((x - px) ** 2 + (z - pz) ** 2 < (w + 0.8 + m) ** 2) return true;
    return loopDist(x, z) < 2 + m; // 둘레길
  }

  // 발밑 바닥 종류(발소리): 공원 밖 인도·길·광장은 돌, 분수 안은 물, 나머지는 잔디
  function surface(x, z) {
    if (x < PARK.x0 || x > PARK.x1 || z < PARK.z0 || z > PARK.z1) return amSurface(x, z) || 'stone';
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < 4.0) return 'water';
    if (((x - POND.x) / (POND.rx + 1.5)) ** 2 + ((z - POND.z) / (POND.rz + 1.5)) ** 2 < 1) return 'grass';
    return busy(x, z, -0.8) ? 'stone' : 'grass';
  }

  // ── 벤치(갈색 나무살 + 검은 철 다리), 3자리 ──
  const benches = [];
  const slat = new THREE.MeshStandardMaterial({ roughness: 0.75, map: canvasTex(256, 32, (x, w, h) => {
    x.fillStyle = '#8a5a32'; x.fillRect(0, 0, w, h); const r = rng(17);
    for (let i = 0; i < 40; i++) { x.strokeStyle = r() > 0.5 ? 'rgba(60,32,14,.35)' : 'rgba(200,150,100,.25)'; x.lineWidth = 1 + r(); x.beginPath(); const y = r() * h; x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 6, w * 0.7, y + (r() - 0.5) * 6, w, y + (r() - 0.5) * 4); x.stroke(); }
  }) }), ironM = lit(C.iron, { flat: false, rough: 0.45 });
  const slatGeo = new THREE.BoxGeometry(2.6, 0.05, 0.11), backGeo = new THREE.BoxGeometry(2.66, 0.05, 0.11);
  const up = new THREE.Vector3(0, 1, 0);
  function bench(x, z, ry) {
    if (loopDist(x, z) < LOOP_W / 2 + 1.4) return; // 둘레길(자전거 길) 위에는 두지 않는다
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; // local +z 가 앉은 사람이 보는 쪽
    for (let i = 0; i < 4; i++) g.add(at(mk(slatGeo, slat), 0, 0.46, -0.2 + i * 0.13));
    for (let i = 0; i < 3; i++) { const s = mk(backGeo, slat); s.rotation.x = -0.25; g.add(at(s, 0, 0.66 + i * 0.15, -0.34 - i * 0.04)); }
    // 옆 프레임: 앞다리가 팔걸이까지 올라와 받치고, 팔걸이는 뒷기둥에서 앞다리까지
    for (const lx of [-1.33, 1.33]) {
      g.add(at(mk(new THREE.BoxGeometry(0.06, 0.72, 0.06), ironM), lx, 0.36, 0.15));
      g.add(at(mk(new THREE.BoxGeometry(0.06, 1.02, 0.06), ironM), lx, 0.51, -0.36));
      g.add(at(mk(new THREE.BoxGeometry(0.06, 0.05, 0.6), ironM), lx, 0.43, -0.1));
      g.add(at(mk(new THREE.BoxGeometry(0.09, 0.045, 0.62), ironM), lx, 0.73, -0.09));
      g.add(at(mk(new THREE.SphereGeometry(0.05, 10, 8), ironM), lx, 0.73, 0.21));
    }
    add(g);
    const bi = benches.length;
    const seats = [-0.85, 0, 0.85].map((lx, si) => { const v = new THREE.Vector3(lx, 0, 0.02).applyAxisAngle(up, ry).add(g.position); return { id: `${bi}:${si}`, x: v.x, z: v.z, ry }; });
    benches.push({ x, z, ry, seats });
    for (const lx of [-0.9, 0, 0.9]) { const v = new THREE.Vector3(lx, 0, -0.1).applyAxisAngle(up, ry).add(g.position); colliders.push({ x: v.x, z: v.z, r: 0.5, bench: true }); }
  }
  // 의자: 1인석. 일어나면 책상 반대쪽(뒤)으로
  function chair({ x, z, ry }, ci) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    for (let i = 0; i < 3; i++) g.add(at(mk(chairSeat, slat), 0, 0.46, -0.16 + i * 0.13));
    for (let i = 0; i < 2; i++) { const s = mk(chairSeat, slat); s.rotation.x = -0.18; g.add(at(s, 0, 0.7 + i * 0.16, -0.28 - i * 0.03)); }
    for (const lx of [-0.24, 0.24]) {
      g.add(at(mk(new THREE.BoxGeometry(0.045, 0.44, 0.045), ironM), lx, 0.22, 0.17));
      g.add(at(mk(new THREE.BoxGeometry(0.045, 0.94, 0.045), ironM), lx, 0.47, -0.26));
      g.add(at(mk(new THREE.BoxGeometry(0.045, 0.04, 0.46), ironM), lx, 0.43, -0.05));
    }
    add(g);
    const bi = benches.length;
    benches.push({ x, z, ry, seats: [{ id: `${bi}:0`, x, z, ry, out: -0.85 }], chair: true, desk: Math.floor(ci / 4) });
    const v = new THREE.Vector3(0, 0, -0.08).applyAxisAngle(up, ry).add(g.position); colliders.push({ x: v.x, z: v.z, r: 0.33, bench: true });
  }
  const chairSeat = new THREE.BoxGeometry(0.54, 0.045, 0.11);
  chairSpots.forEach(chair);
  // 책상 게임(js/table): 책상마다 자리 4개
  const desks = deskSpots.map(([dx, dz], i) => ({ x: DESKS.x + dx, z: DESKS.z + dz, seats: benches.filter((b) => b.desk === i).map((b) => b.seats[0].id) }));
  const benchOk = (x, z) => !benches.some((b) => Math.hypot(b.x - x, b.z - z) < 5) && !colliders.some((c) => !c.bench && Math.hypot(c.x - x, c.z - z) < c.r + 1.6);
  [45, 135, 225, 315].forEach((deg) => { const a = (deg * Math.PI) / 180, r = 8.6; bench(PLAZA.x + Math.cos(a) * r, PLAZA.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); });
  for (const deg of [15, 165, 195, 345]) { const a = (deg * Math.PI) / 180, r = DESKS.r - 1.3; bench(DESKS.x + Math.cos(a) * r, DESKS.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  // 길가: 일정 간격으로, 양쪽 번갈아, 길을 바라보게
  for (const { curve, p } of curves) {
    if (p.sports) continue;
    const len = curve.getLength(); let side = 1;
    for (let d = 5; d < len - 3; d += 8) {
      const u = d / len, pt = curve.getPointAt(u), t = curve.getTangentAt(u), n = new THREE.Vector3(-t.z, 0, t.x);
      const s = side; side = -side;
      const off = p.w / 2 + 1.05, x = pt.x + n.x * off * s, z = pt.z + n.z * off * s;
      if (x > 81 && z > SPORTS.z0 - 2 && z < SPORTS.z1 + 2) continue;
      if (!benchOk(x, z) || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 2 || Math.hypot(x - DESKS.x, z - DESKS.z) < DESKS.r + 1.5) continue;
      if (((x - POND.x) / (POND.rx + 1.5)) ** 2 + ((z - POND.z) / (POND.rz + 1.5)) ** 2 < 1) continue;
      if (Math.abs(x) > PARK.x1 - 3 || Math.abs(z) > PARK.z1 - 3) continue;
      bench(x, z, Math.atan2(-n.x * s, -n.z * s));
    }
  }
  // 스포츠 구역 관람 벤치(길 서쪽, 코트를 바라보게)
  for (const z of [-44, -30, -18, -6, 8, 22, 34, 46]) if (benchOk(81.3, z)) bench(81.3, z, Math.PI / 2);
  // 연못 둘레: 물을 바라보게
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), r = pondR(c, s);
    const x = POND.x + c * (r + 4.2), z = POND.z + s * (r + 4.2);
    if (!benchOk(x, z) || busy(x, z, 1.4) || Math.abs(x) > PARK.x1 - 3 || Math.abs(z) > PARK.z1 - 3) continue;
    bench(x, z, Math.atan2(POND.x - x, POND.z - z));
  }
  // 잔디밭 곳곳: 한두 개씩 마주 보거나 나란히
  { const Rb = rng(29); let made = 0;
    for (let t = 0; t < 900 && made < 18; t++) {
      const x = PARK.x0 + 8 + Rb() * (SPORTS.x0 - PARK.x0 - 14), z = PARK.z0 + 8 + Rb() * (PARK.z1 - PARK.z0 - 16), ry = Rb() * Math.PI * 2;
      const pair = Rb() < 0.5, dx = Math.sin(ry) * 3.4, dz = Math.cos(ry) * 3.4;
      const spots = pair ? [[x, z, ry], [x + dx, z + dz, ry + Math.PI]] : [[x, z, ry]];
      if (spots.some(([bx, bz]) => busy(bx, bz, 2.2) || concertClear(bx, bz, 2) || !benchOk(bx, bz) || Math.hypot(bx - PLAZA.x, bz - PLAZA.z) < PLAZA.r + 4 || Math.hypot(bx - DESKS.x, bz - DESKS.z) < DESKS.r + 4 || ((bx - POND.x) / (POND.rx + 4)) ** 2 + ((bz - POND.z) / (POND.rz + 4)) ** 2 < 1)) continue;
      if (benches.some((b) => Math.hypot(b.x - x, b.z - z) < 14)) continue;
      spots.forEach(([bx, bz, r]) => bench(bx, bz, r)); made++;
    }
  }

  // ── 가로등(가스등 모양) ──
  const lampPost = lit('#1d2024', { flat: false, rough: 0.4 }), lampGlass = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffe1a0', emissiveIntensity: 0.6, roughness: 0.2 });
  const lamps = [];
  function lamp(x, z) {
    if (loopDist(x, z) < LOOP_W / 2 + 0.5) return; // 둘레길 위에는 두지 않는다
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(at(mk(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), lampPost), 0, 0.25, 0));
    g.add(at(mk(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 10), lampPost), 0, 2.0, 0));
    g.add(at(mk(new THREE.CylinderGeometry(0.22, 0.12, 0.55, 6), lampGlass, { cast: false }), 0, 3.85, 0));
    g.add(at(mk(new THREE.ConeGeometry(0.3, 0.3, 6), lampPost), 0, 4.27, 0));
    g.add(at(mk(new THREE.SphereGeometry(0.06, 8, 6), lampPost), 0, 4.47, 0));
    add(g); lamps.push(g); colliders.push({ x, z, r: 0.28, k: 'lamp' });
  }
  for (const { curve, p } of curves) {
    const len = curve.getLength();
    for (let d = 4, k = 0; d < len; d += 13, k++) {
      const u = d / len, pt = curve.getPointAt(u), t = curve.getTangentAt(u), n = new THREE.Vector3(-t.z, 0, t.x), s = k % 2 ? 1 : -1;
      const x = pt.x + n.x * (p.w / 2 + 0.5) * s, z = pt.z + n.z * (p.w / 2 + 0.5) * s;
      if (lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < 6) || benches.some((b) => Math.hypot(b.x - x, b.z - z) < 2.4)) continue;
      if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 0.5 || Math.abs(x) > PARK.x1 - 2 || Math.abs(z) > PARK.z1 - 2) continue;
      if (x > 84.8 && z > SPORTS.z0 && z < SPORTS.z1) continue;
      lamp(x, z);
    }
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; lamp(PLAZA.x + Math.cos(a) * (PLAZA.r - 0.6), PLAZA.z + Math.sin(a) * (PLAZA.r - 0.6)); }
  // 책상 광장: 가장자리 10개(남북 길 입구 빼고) + 책상 사이 6개
  for (let i = 0; i < 12; i++) { if (i === 3 || i === 9) continue; const a = (i / 12) * Math.PI * 2; lamp(DESKS.x + Math.cos(a) * (DESKS.r - 0.5), DESKS.z + Math.sin(a) * (DESKS.r - 0.5)); }
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; lamp(DESKS.x + Math.cos(a) * 12.8, DESKS.z + Math.sin(a) * 12.8); }
  // 벤치 옆: 가까이(4m)에 가스등이 없으면 벤치 한쪽 끝 뒤에 하나
  { const v = new THREE.Vector3();
    benches.forEach((b, i) => {
      if (b.desk != null || b.seats.length < 3) return;
      v.set(i % 2 ? 1.75 : -1.75, 0, -0.25).applyAxisAngle(up, b.ry); const x = b.x + v.x, z = b.z + v.z;
      if (lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < 4)) return;
      if (colliders.some((c) => !c.bench && Math.hypot(c.x - x, c.z - z) < c.r + 0.5) || Math.abs(x) > PARK.x1 - 1.5 || Math.abs(z) > PARK.z1 - 1.5) return;
      lamp(x, z);
    });
  }
  // 그네·흔들의자 옆: 틀 옆쪽 3.4m(앞뒤로 흔들리는 길은 비움)
  for (const sp of SPOTS) {
    const sx = Math.cos(sp.ry), sz = -Math.sin(sp.ry);
    for (const sd of [1, -1]) {
      const x = sp.x + sx * 3.4 * sd, z = sp.z + sz * 3.4 * sd;
      if (lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < 5) || colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.6)) continue;
      lamp(x, z); break;
    }
  }
  // 잔디 빈 곳: 가장 가까운 가스등에서 가장 먼 자리부터 하나씩(남은 가장 어두운 곳이 15m 안쪽이 될 때까지)
  {
    const cand = [];
    for (let x = PARK.x0 + 6; x <= PARK.x1 - 6; x += 4) for (let z = PARK.z0 + 6; z <= PARK.z1 - 6; z += 4) {
      if (busy(x, z, 0.8) || concertClear(x, z, 1) || (Math.abs(x) < 10 && z > 12 && z < DESKS.z - DESKS.r) || benches.some((b) => Math.hypot(b.x - x, b.z - z) < 3)) continue;
      if (colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1)) continue;
      cand.push({ x, z, d: Math.min(...lamps.map((l) => Math.hypot(l.position.x - x, l.position.z - z))) });
    }
    for (let n = 0; n < 80; n++) {
      let best = null; for (const c of cand) if (!best || c.d > best.d) best = c;
      if (!best || best.d < 15) break;
      lamp(best.x, best.z);
      for (const c of cand) c.d = Math.min(c.d, Math.hypot(best.x - c.x, best.z - c.z));
    }
  }


  // ── 울타리(검은 철 창살) + 문 기둥 ──
  {
    const bar = new THREE.CylinderGeometry(0.025, 0.025, 1.5, 5), tip = new THREE.ConeGeometry(0.05, 0.14, 5), rail = lit(C.iron, { flat: false, rough: 0.4 });
    const gates = [[0, PARK.z0], [0, PARK.z1], [PARK.x0, 0], [PARK.x1, 0], [-108, PARK.z0], [-108, PARK.z1], [PARK.x0, -79]]; // 서문(-79): 오락실·경찰청 사이
    const isGate = (x, z) => gates.some(([gx, gz]) => Math.abs(x - gx) + Math.abs(z - gz) < 2.2);
    const side = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.16), pts = [];
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; if (!isGate(x, z)) pts.push([x, z]); }
      const ib = new THREE.InstancedMesh(bar, rail, pts.length), it = new THREE.InstancedMesh(tip, rail, pts.length), M = new THREE.Matrix4();
      pts.forEach(([x, z], i) => { ib.setMatrixAt(i, M.makeTranslation(x, 0.75, z)); it.setMatrixAt(i, M.makeTranslation(x, 1.55, z)); });
      ib.castShadow = it.castShadow = true; ib.receiveShadow = true; ib.userData.still = it.userData.still = true; add(ib); add(it); // bake 가 칸으로 쪼갬(gfx.js splitStill): 등 뒤·먼 울타리는 안 그린다
      for (const y of [0.18, 1.32]) {
        let s = 0; const segs = [];
        for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; if (isGate(x, z) || i === n) { if (i - s > 1) segs.push([s, i - 1]); s = i + 1; } }
        for (const [a, b] of segs) {
          const ax = x0 + ((x1 - x0) * a) / n, az = z0 + ((z1 - z0) * a) / n, bx = x0 + ((x1 - x0) * b) / n, bz = z0 + ((z1 - z0) * b) / n;
          const len = Math.hypot(bx - ax, bz - az); const r = mk(new THREE.BoxGeometry(len, 0.05, 0.05), rail); r.rotation.y = -Math.atan2(bz - az, bx - ax); add(at(r, (ax + bx) / 2, y, (az + bz) / 2));
        }
      }
    };
    side(PARK.x0, PARK.z0, PARK.x1, PARK.z0); side(PARK.x0, PARK.z1, PARK.x1, PARK.z1); side(PARK.x0, PARK.z0, PARK.x0, PARK.z1); side(PARK.x1, PARK.z0, PARK.x1, PARK.z1);
    // 걸어서 못 넘는 울타리: 문(기둥 사이 틈)만 비우고 얇은 상자로 막는다(밖 인도·차도·건물 앞까지 걸어 나갈 수 있음)
    const fenceRun = (alongX, c, lo, hi) => {
      const gs = gates.filter(([gx, gz]) => (alongX ? gz === c : gx === c)).map(([gx, gz]) => (alongX ? gx : gz)).sort((a, b) => a - b);
      let s = lo; const T = 0.15;
      for (const g of [...gs, Infinity]) {
        const e = g === Infinity ? hi : g - 1.85;
        if (e > s) rects.push(alongX ? { x0: s, x1: e, z0: c - T, z1: c + T, tag: 'fence' } : { x0: c - T, x1: c + T, z0: s, z1: e, tag: 'fence' });
        s = g + 1.85;
      }
    };
    fenceRun(true, PARK.z0, PARK.x0 - 0.2, PARK.x1 + 0.2); fenceRun(true, PARK.z1, PARK.x0 - 0.2, PARK.x1 + 0.2);
    fenceRun(false, PARK.x0, PARK.z0, PARK.z1); fenceRun(false, PARK.x1, PARK.z0, PARK.z1);
    const brick = tmat('brick', 1, 2);
    for (const [gx, gz] of gates) for (const s of [-1, 1]) {
      const alongX = gz === PARK.z0 || gz === PARK.z1, x = gx + (alongX ? s * 2.2 : 0), z = gz + (alongX ? 0 : s * 2.2);
      add(at(mk(new THREE.BoxGeometry(0.7, 2.2, 0.7), brick), x, 1.1, z));
      add(at(mk(new THREE.BoxGeometry(0.85, 0.15, 0.85), stone), x, 2.27, z));
      add(at(mk(new THREE.SphereGeometry(0.22, 12, 10), stone), x, 2.52, z));
    }
  }

  // ── 나무: 8가지(느릅·참나무·둥근·소나무·자작·포플러·단풍·벚꽃). 크기는 예전의 0.7배 ──
  const trees = [];
  const TREE_K = 0.7;
  const bark = lit('#6b4a2b', { rough: 0.9 }), barkDark = lit('#4f3620', { rough: 0.9 });
  const birchBark = new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#efece4'; x.fillRect(0, 0, w, h); const r = rng(21);
    for (let i = 0; i < 26; i++) { x.fillStyle = r() > 0.3 ? '#2b2b2b' : '#8a8478'; x.fillRect(r() * w * 0.7, r() * h, 6 + r() * 22, 2 + r() * 4); }
  }) });
  const leafHex = ['#3e8e3e', '#4c9f45', '#5aae4c', '#367f3b', '#2f7a3e', '#6dbb55', '#2d6e35', '#7fbf5a', '#45953f'];
  const leaves = leafHex.map((c) => lit(c));
  const autumn = ['#e07b28', '#d0452b', '#f0b43c', '#c9622a'].map((c) => lit(c));
  const blossom = ['#f7b7cc', '#f49ab6', '#fbd3e0', '#ffffff'].map((c) => lit(c));
  const UPV = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion();
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  // 줄기 꼭대기(y0)에서 바깥으로 비스듬히 뻗는 가지. 끝 좌표를 돌려준다
  function branch(g, y0, a, len, tilt, r0, r1, m = bark) {
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize();
    const b = mk(new THREE.CylinderGeometry(r1, r0, len, 6), m);
    b.quaternion.copy(tmpQ.setFromUnitVectors(UPV, dir));
    b.position.set(dir.x * len / 2, y0 + dir.y * len / 2, dir.z * len / 2);
    g.add(b);
    return new THREE.Vector3(dir.x * len, y0 + dir.y * len, dir.z * len);
  }
  const blob = (g, r, m, x, y, z, sy = 0.85, detail = 1) => { const b = mk(new THREE.IcosahedronGeometry(r, detail), m); b.scale.set(1, sy, 1); b.rotation.y = R() * 6; g.add(at(b, x, y, z)); return b; };
  const TOPS = { // 3인칭 카메라가 잎 속에 들어가지 않게 쓰는 잎 범위(k=1 기준)
    pine: { r: 2.0, bot: 1.1, top: 6.5 }, elm: { r: 3.4, bot: 4.0, top: 8 }, oak: { r: 3.6, bot: 3.0, top: 6.6 }, round: { r: 2.3, bot: 2.0, top: 5.3 },
    birch: { r: 1.6, bot: 2.8, top: 7.2 }, poplar: { r: 1.2, bot: 1.4, top: 8.2 }, maple: { r: 2.6, bot: 2.4, top: 6.2 }, cherry: { r: 2.6, bot: 2.0, top: 5.0 },
  };
  // 흔들기: 나무 재질만 복제해 셰이더를 붙인다. aTree(나무 번호+1)가 uTS[i].x 와 같은 나무만 높이에 비례해 감쇠 진동
  const shake = { uTS: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 1)) }, uTD: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(1, 0)) }, uNow: { value: 0 } };
  const treeMats = new Map();
  const treeMat = (m) => {
    let c = treeMats.get(m); if (c) return c;
    c = Q.lambert && m.isMeshStandardMaterial ? new THREE.MeshLambertMaterial({ color: m.color.clone(), map: m.map, vertexColors: m.vertexColors, flatShading: m.flatShading, side: m.side }) : m.clone(); // 하: Lambert
    c.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shake);
      sh.vertexShader = 'attribute float aTree; uniform vec4 uTS[4]; uniform vec2 uTD[4]; uniform float uNow;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  for (int i = 0; i < 4; i++) {
    if (aTree > 0.5 && abs(aTree - uTS[i].x) < 0.5) {
      float dt = uNow - uTS[i].y;
      if (dt > 0.0 && dt < 2.0) {
        float h = clamp(transformed.y / uTS[i].w, 0.0, 1.2);
        float a = uTS[i].z * exp(-dt * 3.2) * sin(dt * 19.0) * h * h;
        transformed.xz += uTD[i] * a;
        transformed.y -= abs(a) * 0.15;
      }
    }
  }`);
    };
    c.customProgramCacheKey = () => 'eptree';
    treeMats.set(m, c); return c;
  };
  function tree(x, z, k0, kind) {
    const k = k0 * TREE_K;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); g.rotation.y = R() * 6;
    const T = TOPS[kind]; g.userData = { r: T.r * k, bot: T.bot * k, top: T.top * k, kind };
    if (kind === 'pine') {
      g.add(at(mk(new THREE.CylinderGeometry(0.16, 0.28, 1.8, 7), barkDark), 0, 0.9, 0));
      const c1 = pick([leaves[3], leaves[4], leaves[6]]), c2 = pick([leaves[4], leaves[6]]);
      const n = 4 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) { const c = mk(new THREE.ConeGeometry(2.0 - i * (1.6 / n), 2.0, 8), i % 2 ? c2 : c1); c.rotation.y = R() * 3; c.rotation.z = (R() - 0.5) * 0.08; g.add(at(c, 0, 2.0 + i * (4.4 / n), 0)); }
    } else if (kind === 'elm') { // 꽃병 모양: 굵은 줄기 위로 가지 3~4개가 바깥으로 벌어지고 그 끝에 잎
      g.add(at(mk(new THREE.CylinderGeometry(0.3, 0.5, 3.2, 9), bark), 0, 1.6, 0));
      const col = pick(leaves), n = 3 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R() * 0.5, e = branch(g, 3.0, a, 2.4 + R() * 0.6, 0.55 + R() * 0.2, 0.22, 0.1);
        blob(g, 1.6 + R() * 0.5, R() > 0.3 ? col : pick(leaves), e.x * 1.15, e.y + 0.6, e.z * 1.15, 0.75);
      }
      branch(g, 3.0, 0, 2.2, 0, 0.2, 0.1); blob(g, 2.0, col, 0, 6.2, 0, 0.7);
    } else if (kind === 'oak') { // 짧고 굵은 줄기, 옆으로 길게 갈라진 가지, 넓고 납작한 잎
      g.add(at(mk(new THREE.CylinderGeometry(0.42, 0.62, 2.4, 9), barkDark), 0, 1.2, 0));
      const col = pick([leaves[0], leaves[3], leaves[6], leaves[8]]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + R() * 0.6, e = branch(g, 2.2, a, 2.0 + R() * 0.8, 0.95 + R() * 0.25, 0.24, 0.1, barkDark);
        blob(g, 1.5 + R() * 0.5, R() > 0.25 ? col : pick(leaves), e.x * 1.1, e.y + 0.7, e.z * 1.1, 0.6);
      }
      branch(g, 2.2, 0, 1.9, 0, 0.3, 0.14, barkDark); blob(g, 2.1, col, 0, 4.8, 0, 0.6); blob(g, 1.4, pick(leaves), (R() - 0.5) * 1.5, 5.6, (R() - 0.5) * 1.5, 0.7);
    } else if (kind === 'birch') { // 흰 줄기 두세 개, 좁은 잎
      const n = 1 + Math.floor(R() * 3), col = pick([leaves[5], leaves[7], leaves[2]]);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.28, lean = n > 1 ? 0.12 + R() * 0.1 : 0.03, h = 5.0 + R() * 1.2;
        const e = branch(g, 0, a, h, lean, 0.15, 0.08, birchBark);
        for (let j = 0; j < 3; j++) blob(g, 0.9 + R() * 0.35, col, e.x * (0.6 + j * 0.2) + (R() - 0.5) * 0.6, e.y - 1.6 + j * 0.9, e.z * (0.6 + j * 0.2) + (R() - 0.5) * 0.6, 1.25);
      }
    } else if (kind === 'poplar') { // 기둥처럼 길쭉
      g.add(at(mk(new THREE.CylinderGeometry(0.14, 0.24, 1.6, 7), bark), 0, 0.8, 0));
      const col = pick([leaves[4], leaves[6], leaves[1]]);
      for (let i = 0; i < 4; i++) blob(g, 1.15 - i * 0.18, i % 2 ? col : pick(leaves), (R() - 0.5) * 0.25, 2.2 + i * 1.45, (R() - 0.5) * 0.25, 1.7);
    } else if (kind === 'maple') { // 단풍이 섞인 둥근 나무
      g.add(at(mk(new THREE.CylinderGeometry(0.2, 0.34, 3.4, 8), bark), 0, 1.7, 0));
      const autumnal = R() < 0.55;
      for (let i = 0; i < 3; i++) { const e = branch(g, 1.9, (i / 3) * 6.28 + R(), 1.3, 0.6, 0.14, 0.07); blob(g, 1.2 + R() * 0.4, autumnal ? pick(autumn) : pick(leaves), e.x * 1.2, e.y + 0.7, e.z * 1.2, 0.85); }
      blob(g, 1.6, autumnal ? pick(autumn) : pick(leaves), 0, 4.4, 0, 0.85);
      if (autumnal) blob(g, 0.9, pick(leaves), (R() - 0.5) * 1.2, 3.6, (R() - 0.5) * 1.2, 0.85);
    } else if (kind === 'cherry') { // 낮게 퍼진 분홍 꽃
      g.add(at(mk(new THREE.CylinderGeometry(0.18, 0.3, 1.6, 8), barkDark), 0, 0.8, 0));
      for (let i = 0; i < 4; i++) {
        const e = branch(g, 1.5, (i / 4) * 6.28 + R() * 0.6, 1.6 + R() * 0.5, 0.9 + R() * 0.3, 0.13, 0.06, barkDark);
        blob(g, 1.0 + R() * 0.4, pick(blossom), e.x * 1.1, e.y + 0.45, e.z * 1.1, 0.7);
      }
      branch(g, 1.5, 0, 1.6, 0, 0.15, 0.08, barkDark); blob(g, 1.4, pick(blossom), 0, 3.6, 0, 0.7);
    } else { // round: 줄기가 가운데 잎 속까지 올라가고, 옆 잎덩이마다 가지가 닿는다
      g.add(at(mk(new THREE.CylinderGeometry(0.2, 0.36, 3.6, 8), bark), 0, 1.8, 0));
      const col = pick(leaves), n = 3 + Math.floor(R() * 2);
      blob(g, 1.7, pick(leaves), 0, 4.0, 0, 0.9);
      for (let i = 0; i < n; i++) {
        const e = branch(g, 2.4 + R() * 0.4, (i / n) * 6.28 + R() * 0.8, 1.3 + R() * 0.4, 0.75 + R() * 0.25, 0.13, 0.06);
        blob(g, 1.1 + R() * 0.4, col, e.x * 1.15, e.y + 0.35, e.z * 1.15, 0.9);
      }
    }
    const id = trees.length + 1;
    g.traverse((o) => { if (!o.isMesh) return; o.material = treeMat(o.material); o.geometry.setAttribute('aTree', new THREE.Float32BufferAttribute(new Float32Array(o.geometry.attributes.position.count).fill(id), 1)); });
    g.userData.trunk = (kind === 'elm' || kind === 'oak' ? 0.55 : 0.4) * k;
    add(g); trees.push(g); colliders.push({ x, z, r: g.userData.trunk, k: 'tree' });
  }
  const KINDS = [['elm', 16], ['oak', 14], ['round', 14], ['pine', 12], ['birch', 12], ['maple', 12], ['poplar', 8], ['cherry', 8]];
  const KSUM = KINDS.reduce((a, b) => a + b[1], 0);
  const randomKind = () => { let v = R() * KSUM; for (const [n, w] of KINDS) { if ((v -= w) < 0) return n; } return 'round'; };
  const treeOk = (x, z, gap) => !(Math.abs(x) < 10 && z > 12 && z < DESKS.z - DESKS.r) && !lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < 2.2) && !busy(x, z, 1.6) && !concertClear(x, z, 1) && !trees.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < gap) && !benches.some((b) => Math.hypot(b.x - x, b.z - z) < 3.5);
  for (let x = -105; x <= 78; x += 9) for (const z of [PARK.z0 + 2.7, PARK.z1 - 2.7]) if (!trees.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < 6) && Math.abs(x) > 3 && Math.abs(x + 108) > 3) tree(x, z, 0.85 + R() * 0.25, ['elm', 'oak', 'poplar'][Math.floor(R() * 3)]);
  for (let z = -78; z <= 78; z += 9) if (Math.abs(z) > 3) tree(PARK.x0 + 2.7, z, 0.85 + R() * 0.25, ['elm', 'oak', 'poplar'][Math.floor(R() * 3)]);
  let tries = 0;
  while (trees.length < 330 && tries++ < 12000) {
    const x = PARK.x0 + 4 + R() * (SPORTS.x0 - PARK.x0 - 4), z = PARK.z0 + 4 + R() * (PARK.z1 - PARK.z0 - 8);
    const clump = Math.sin(x / K * 0.11) * Math.cos(z / K * 0.13) + Math.sin((x - z) / K * 0.05) * 0.6;
    if (clump < 0.1 && R() > 0.15) continue;
    if (!treeOk(x, z, 4.4)) continue;
    const pd = Math.hypot((x - POND.x) / (POND.rx + 5), (z - POND.z) / (POND.rz + 5));
    tree(x, z, 0.8 + R() * 0.45, pd < 1.15 && R() < 0.7 ? (R() < 0.5 ? 'round' : 'maple') : randomKind());
  }
  // ── 놀이공원(amlayout.js): 공원과 똑같은 잔디·판석 길·광장·벤치·가스등·나무를 깐다(공원 쪽 배치가 바뀌지 않게 난수만 따로) ──
  {
    let amLay = 40;
    const amPath = (pts, w) => {
      const pm = flags.clone(), lay = amLay++; pm.polygonOffset = true; pm.polygonOffsetFactor = -lay * 0.25; pm.polygonOffsetUnits = -lay;
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.2);
      const len = curve.getLength(), N = Math.max(8, Math.round(len / 1.5)), P = curve.getSpacedPoints(N);
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], t = b.clone().sub(a).normalize(), n = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(w / 2);
        pos.push(P[i].x + n.x, 0, P[i].z + n.z, P[i].x - n.x, 0, P[i].z - n.z); uv.push(0, (i * len) / N / 3, w / 2.6, (i * len) / N / 3);
        if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
      const m = new THREE.Mesh(g, pm); m.position.y = 0.014; m.receiveShadow = true; add(m);
      curves.push({ curve, p: { w, pts, am: true } });
      // 경계석: 광장·다른 길 위로 들어가는 칸은 끊는다
      const inside = (x, z) => AM_PLAZAS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.3) || AM_PATHS.some((q) => q.pts !== pts && q.pts.some(([qx, qz], j) => { const r = q.pts[j + 1]; if (!r) return false; const dx = r[0] - qx, dz = r[1] - qz, l2 = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((x - qx) * dx + (z - qz) * dz) / l2)); return Math.hypot(x - qx - dx * u, z - qz - dz * u) < q.w / 2 + 0.35; }));
      for (const sd of [1, -1]) {
        const cp = [], ci = [], ok = [];
        for (let i = 0; i <= N; i++) {
          const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], t = b.clone().sub(a).normalize(), nx = -t.z * sd, nz = t.x * sd, h = w / 2;
          cp.push(P[i].x + nx * h, 0.04, P[i].z + nz * h, P[i].x + nx * (h + 0.14), 0.04, P[i].z + nz * (h + 0.14), P[i].x + nx * (h + 0.16), 0, P[i].z + nz * (h + 0.16));
          ok.push(!inside(P[i].x + nx * (h + 0.08), P[i].z + nz * (h + 0.08)));
        }
        for (let i = 0; i < N; i++) if (ok[i] && ok[i + 1]) { const k = i * 3; ci.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5); }
        if (!ci.length) continue;
        const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
        if (cg.attributes.normal.getY(ci[0]) < 0) { cg.setIndex(ci.map((v, i) => ci[i - (i % 3) + [0, 2, 1][i % 3]])); cg.computeVertexNormals(); }
        add(mk(cg, curbM, { cast: false }));
      }
    };
    const amPlaza = (x, z, r) => {
      const m = floor(new THREE.CircleGeometry(r, 96), new THREE.MeshStandardMaterial({ map: plazaTexture(r), roughness: 0.88 }), 0.03, 16); m.position.x = x; m.position.z = z; add(m);
      add(at(mk(lathe([[r + 0.2, 0], [r + 0.2, 0.05], [r + 0.15, 0.07], [r - 0.02, 0.07], [r - 0.04, 0.02]], 128), C.stone, { flat: false }), x, 0, z));
    };
    const amGround = (fn) => {
      const g = new THREE.ShapeGeometry(fn(THREE), 24), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - PARK.x0) / (PARK.x1 - PARK.x0), (p.getY(i) - PARK.z0) / (PARK.z1 - PARK.z0));
      live(floor(g, meadow, 0));
    };
    const R0 = R; R = rng(77);
    // amlayout 은 놀이공원 local 좌표 → 세계(공원 남쪽)로 돌려서 깐다
    const W2 = (x, z) => amW(x, z);
    amuseDeco({
      rng: () => R(),
      bench: (x, z, ry) => { const q = W2(x, z); return bench(q.x, q.z, ry + AMX.ry); },
      lamp: (x, z) => { const q = W2(x, z); return lamp(q.x, q.z); },
      tree: (x, z, k, kind) => { const q = W2(x, z); return tree(q.x, q.z, k, kind); },
      path: (pts, w) => { const i = AM_PATHS_L.findIndex((p) => p.pts === pts); return amPath(i >= 0 ? AM_PATHS[i].pts : pts.map(([x, z]) => { const q = W2(x, z); return [q.x, q.z]; }), w); },
      plaza: (x, z, r) => { const q = W2(x, z); return amPlaza(q.x, q.z, r); },
      // 모양 좌표는 (x, -z): local (xs, ys) = (lx, -lz) → 세계 (-lz, lx + oz) → 모양 (ys, -(xs + oz))
      ground: (fn) => amGround((S) => { const sh = fn(S), pts = sh.getPoints(24).map((p) => new S.Vector2(p.y, -(p.x + AMX.oz))); return new S.Shape(pts); }),
    });
    R = R0;
  }
  // 하(실그림자 없음): 나무 밑에 동그란 그림자 판 한 장씩(인스턴스 하나)
  if (!Q.shadow) live(blobs(trees.map((t) => ({ x: t.position.x, z: t.position.z, r: 1.6 + t.scale.x * 1.2 })), 0.45));
  // 꽃 화단(분수 광장 둘레)
  {
    const petals = ['#e84a6b', '#ffb3c7', '#f2c94c', '#ffffff', '#b07ad6'].map((c) => lit(c)), leaf = lit('#3a7d3a');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, rr = PLAZA.r + 2.2, x = PLAZA.x + Math.cos(a) * rr, z = PLAZA.z + Math.sin(a) * rr;
      if (busy(x, z, -1.5)) continue;
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const l = mk(new THREE.IcosahedronGeometry(0.75, 1), leaf); l.scale.y = 0.6; g.add(at(l, 0, 0.35, 0));
      for (let k = 0; k < 9; k++) { const b = mk(new THREE.IcosahedronGeometry(0.11, 0), petals[(i + k) % 5]); b.position.set((R() - 0.5) * 1.1, 0.55 + R() * 0.2, (R() - 0.5) * 1.1); g.add(b); }
      add(g); colliders.push({ x, z, r: 0.8 });
    }
  }

  // ── 꽃밭(잔디 빈 곳, 나비·벌이 모인다. critters.js) ──
  const beds = [];
  {
    const cols = ['#e84a6b', '#ffb3c7', '#f2c94c', '#ffffff', '#b07ad6', '#ff8a3d', '#6fa8ff'].map((c) => lit(c, { flat: false, rough: 0.6 }));
    const stemM = lit('#3f8a35', { flat: false }), mid = lit('#f6c431', { flat: false }), leafM = lit('#357a30');
    const stemG = new THREE.CylinderGeometry(0.014, 0.018, 1, 5), petalG = new THREE.SphereGeometry(0.05, 6, 4), midG = new THREE.SphereGeometry(0.035, 6, 4), leafG = new THREE.IcosahedronGeometry(0.16, 0);
    // 한 송이: 줄기 + 꽃잎 5장 + 가운데
    const flower = (g, fx, fz, c, h, out) => {
      const st = mk(stemG, stemM); st.scale.y = h; st.position.set(fx, h / 2, fz); st.castShadow = false; g.add(st);
      const hd = new THREE.Group(); hd.position.set(fx, h, fz); hd.rotation.set((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5); g.add(hd);
      for (let k = 0; k < 5; k++) { const pa = (k / 5) * Math.PI * 2, p = mk(petalG, c); p.scale.set(1, 0.4, 0.7); p.position.set(Math.cos(pa) * 0.055, 0, Math.sin(pa) * 0.055); p.rotation.y = -pa; p.castShadow = false; hd.add(p); }
      const m = mk(midG, mid); m.position.y = 0.012; m.castShadow = false; hd.add(m);
      if (out) out.push({ x: g.position.x + fx, y: h + 0.03, z: g.position.z + fz, c: '#' + c.color.getHexString() });
    };
    const spotOk = (x, z, m) => !busy(x, z, m) && !lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < 1.8) && !concertClear(x, z, 0.5) && !trees.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < 2.2) && !(Math.abs(x) < 10 && z > 12 && z < DESKS.z - DESKS.r);
    const X0 = PARK.x0 + 4, X1 = Math.min(SPORTS.x0 + 4, PARK.x1 - 4), Z0 = PARK.z0 + 4, Z1 = PARK.z1 - 4;
    // 무더기: 작은 덩이 2~4개가 촘촘히 붙은 꽃밭(12~24송이, 한두세 가지 색). 한 송이짜리는 두지 않는다
    let tries = 0; const NB = Q.tier === 'low' ? 30 : Q.touch ? 70 : 150;
    while (beds.length < NB && tries++ < 20000) {
      const x = X0 + R() * (X1 - X0), z = Z0 + R() * (Z1 - Z0);
      if (!spotOk(x, z, 1.6) || beds.some((b) => Math.hypot(b.x - x, b.z - z) < 4.5)) continue;
      const n = 12 + Math.floor(R() * 13), rad = 0.6 + R() * 0.7, nc = 1 + Math.floor(R() * 3);
      const pal = Array.from({ length: nc }, () => cols[Math.floor(R() * cols.length)]);
      const subs = Array.from({ length: 2 + Math.floor(R() * 3) }, () => { const a = R() * Math.PI * 2, d = R() * rad * 0.55; return [Math.cos(a) * d, Math.sin(a) * d, 0.16 + R() * 0.18]; });
      const bed = { x, z, r: rad + 0.35, flowers: [] }, g = new THREE.Group(); g.position.set(x, 0, z);
      for (let i = 0; i < n; i++) {
        const [sx, sz, sr] = subs[i % subs.length], a = R() * Math.PI * 2, d = Math.sqrt(R()) * sr;
        const fx = sx + Math.cos(a) * d, fz = sz + Math.sin(a) * d;
        flower(g, fx, fz, pal[i % 5 === 0 ? Math.floor(R() * nc) : 0], 0.16 + R() * 0.24, bed.flowers);
        if (i % 3 === 0) { const l = mk(leafG, leafM); l.scale.set(0.8, 0.4, 0.8); l.position.set(fx + 0.07, 0.05, fz); l.castShadow = false; g.add(l); }
      }
      add(g); beds.push(bed);
    }
  }

  // ── 디테일 소품(mapdeco.js): 책상 광장 생울타리·돌 화분, 분수 광장 볼라드·화분, 길가 쓰레기통·음수대·자전거 거치대·안내판, 잔디 관목·바위 ──
  {
    const MOB = Q.touch || Q.tier === 'low', props = makeProps(ironM), flowerM = ['#e84a6b', '#f2c94c', '#ffffff', '#b07ad6', '#ff8a3d'].map((c) => lit(c));
    const clear = (x, z, r) => !colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r) && !beds.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r) && !lamps.some((l) => Math.hypot(l.position.x - x, l.position.z - z) < r + 0.4);
    const put = (o, x, z, ry, cs) => { o.position.set(x, 0, z); o.rotation.y = ry; add(o); for (const c of cs) colliders.push(c); };
    // 책상 광장 생울타리(회양목): 바깥 12.7m, 60도마다 틈(남북 길 쪽 포함)
    const hedgeM = lit('#2e5e2c', { rough: 0.95 }), hedgeG = roundedBox(0.6, 0.72, 1.3, 0.2);
    { const RR = DESKS.r + 1.2, n = Math.round((2 * Math.PI * RR) / 1.3);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI * 2, gapD = Math.min(...[0, 1, 2, 3, 4, 5].map((k) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2 - (k * Math.PI) / 3), Math.cos(a - Math.PI / 2 - (k * Math.PI) / 3)))));
        if (gapD * RR < 1.6) continue;
        const x = DESKS.x + Math.cos(a) * RR, z = DESKS.z + Math.sin(a) * RR;
        if (!clear(x, z, 0.4)) continue;
        const h = mk(hedgeG, hedgeM); h.position.y = 0.36; const g = new THREE.Group(); g.add(h);
        for (let k = 0; k < 3; k++) { const b = mk(new THREE.IcosahedronGeometry(0.24 + R() * 0.06, 1), hedgeM); b.position.set((R() - 0.5) * 0.2, 0.62, (R() - 0.5) * 0.9); b.scale.set(1.1, 0.45, 1.3); g.add(b); }
        put(g, x, z, -a, [{ x, z, r: 0.42, k: 'hedge', ry: -a }]);
      }
    }
    // 돌 화분: 책상 광장 가장자리 6, 분수 광장 8
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 12, x = DESKS.x + Math.cos(a) * 15, z = DESKS.z + Math.sin(a) * 15; if (clear(x, z, 0.6)) put(props.urn(flowerM), x, z, 0, [{ x, z, r: 0.55, k: 'urn' }]); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = PLAZA.x + Math.cos(a) * 8.6, z = PLAZA.z + Math.sin(a) * 8.6; if (clear(x, z, 0.6)) put(props.urn(flowerM), x, z, 0, [{ x, z, r: 0.55, k: 'urn' }]); }
    // 볼라드: 분수 광장으로 들어오는 길 8개 입구 양옆
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, tx = -Math.sin(a), tz = Math.cos(a);
      for (const sd of [-1, 1]) { const x = PLAZA.x + Math.cos(a) * 12.5 + tx * sd * 1.75, z = PLAZA.z + Math.sin(a) * 12.5 + tz * sd * 1.75; if (clear(x, z, 0.3)) put(props.bollard(), x, z, 0, [{ x, z, r: 0.18, k: 'bollard' }]); } }
    // 길가: 30m 마다 쓰레기통·음수대·자전거 거치대·안내판을 돌아가며(길 바깥 0.9m)
    const kinds = ['trash', 'drink', 'trash', 'rack', 'trash', 'board'], boardTex = mapBoardTexture(); let ki = 0;
    for (const { curve, p } of curves) {
      if (p.sports) continue;
      const len = curve.getLength();
      for (let d = 15; d < len - 6; d += MOB ? 60 : 30) {
        const u = d / len, pt = curve.getPointAt(u), t = curve.getTangentAt(u);
        for (const sd of [1, -1]) {
          const kind = kinds[ki % kinds.length], off = p.w / 2 + (kind === 'rack' ? 1.0 : kind === 'board' ? 1.1 : 0.75);
          const nx = -t.z * sd, nz = t.x * sd, x = pt.x + nx * off, z = pt.z + nz * off;
          if (Math.abs(x) > PARK.x1 - 3 || Math.abs(z) > PARK.z1 - 3 || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 2 || Math.hypot(x - DESKS.x, z - DESKS.z) < DESKS.r + 2 || concertClear(x, z, 1)) continue;
          if (loopDist(x, z) < LOOP_W / 2 + (kind === 'rack' ? 1.4 : 0.8)) continue; // 둘레길 위는 비운다
          if (!clear(x, z, kind === 'rack' ? 1.4 : 0.8) || trees.some((tr) => Math.hypot(tr.position.x - x, tr.position.z - z) < 1.6)) continue;
          const ry = Math.atan2(-nx, -nz); // 길 쪽을 본다
          if (kind === 'rack') { const ax = Math.cos(ry), az = -Math.sin(ry); put(props.rack(), x, z, ry, [-1, 0, 1].map((k) => ({ x: x + ax * k * 0.9, z: z + az * k * 0.9, r: 0.4, k: 'rack', ry }))); }
          else put(kind === 'board' ? props.board(boardTex) : props[kind](), x, z, ry, [{ x, z, r: kind === 'board' ? 0.7 : 0.35, k: kind, ry }]);
          ki++; break;
        }
      }
    }
    // 잔디: 관목 무더기·바위
    const shrubM = ['#2f6b2f', '#3d7a34', '#285a2a'].map((c) => lit(c)), rockM = [lit('#9a958b'), lit('#b3ada2'), lit('#86817a')];
    let ns = 0, nr = 0, tries = 0; const NS = MOB ? 35 : 80, NR = MOB ? 18 : 40;
    while ((ns < NS || nr < NR) && tries++ < 6000) {
      const x = PARK.x0 + 6 + R() * (PARK.x1 - PARK.x0 - 12), z = PARK.z0 + 6 + R() * (PARK.z1 - PARK.z0 - 12);
      if (busy(x, z, 1.2) || concertClear(x, z, 1) || (Math.abs(x) < 10 && z > 12 && z < DESKS.z - DESKS.r) || x > SPORTS.x0 + 4 || !clear(x, z, 1.3)) continue;
      const g = new THREE.Group();
      if (ns < NS && (nr >= NR || R() < 0.65)) {
        const n = 3 + Math.floor(R() * 4), m = shrubM[Math.floor(R() * 3)];
        for (let k = 0; k < n; k++) { const b = mk(new THREE.IcosahedronGeometry(0.35 + R() * 0.3, 1), m); b.position.set((R() - 0.5) * 1.3, 0.25 + R() * 0.2, (R() - 0.5) * 1.3); b.scale.y = 0.7 + R() * 0.3; g.add(b); }
        if (R() < 0.5) for (let k = 0; k < 6; k++) { const f = mk(new THREE.IcosahedronGeometry(0.05, 0), flowerM[Math.floor(R() * flowerM.length)]); f.position.set((R() - 0.5) * 1.2, 0.55 + R() * 0.2, (R() - 0.5) * 1.2); g.add(f); }
        put(g, x, z, R() * 6, [{ x, z, r: 0.75, k: 'shrub' }]); ns++;
      } else {
        const n = 1 + Math.floor(R() * 3);
        for (let k = 0; k < n; k++) { const b = mk(new THREE.DodecahedronGeometry(0.22 + R() * 0.35, 0), rockM[Math.floor(R() * 3)]); b.position.set((R() - 0.5) * 0.9, 0.05, (R() - 0.5) * 0.9); b.scale.set(1, 0.5 + R() * 0.3, 0.8 + R() * 0.4); b.rotation.set(R() * 0.4, R() * 6, R() * 0.3); g.add(b); }
        put(g, x, z, 0, [{ x, z, r: 0.55, k: 'rock' }]); nr++;
      }
    }
  }

  // ── 구름 ──
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, emissive: '#dde8f2', emissiveIntensity: 0.35, fog: false });
  const NCL = Q.tier === 'low' ? 4 : 12;
  for (let i = 0; i < NCL; i++) {
    const a = (i / NCL) * Math.PI * 2 + R(), rr = 210 + R() * 80;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * rr, 60 + R() * 30, Math.sin(a) * rr);
    for (let k = 0; k < 5; k++) g.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(7 + R() * 5, 1), cloudMat), (k - 2) * 7, R() * 3, R() * 4));
    g.scale.y = 0.55; live(g);
  }

  // 나비는 critters.js(디자인한 나비 하나로 통일)
  updaters.push((t, dt) => {
    wind.value = t;
  });

  // ── 안내 표지판(코트 입구) ──
  function sign(x, z, title, sub) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
    g.add(at(mk(new THREE.BoxGeometry(0.12, 2.2, 0.12), C.iron, { flat: false }), 0, 1.1, 0));
    const tex = textTexture(sub ? [{ t: title, size: 70 }, { t: sub, size: 40, font: 600 }] : [{ t: title, size: 80 }], { bg: '#1f4f2b' });
    g.add(at(mk(new THREE.BoxGeometry(1.9, 0.95, 0.07), '#163a20'), 0, 2.15, 0));
    const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    for (const s of [1, -1]) { const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.85), fm); face.position.set(0, 2.15, s * 0.04); if (s < 0) face.rotation.y = Math.PI; g.add(face); }
    add(g); colliders.push({ x, z, r: 0.25, k: 'sign' });
  }
  const signs = { sign };
  sign(46.2 + SDX, FUTSAL.z - FUTSAL.l / 2 - 0.4, 'Futsal', 'Coming soon');

  // ── 풋살장(아직 장식) ──
  {
    const tex = canvasTex(512, 854, (x, w, h) => {
      x.fillStyle = '#3f8f4a'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; x.fillRect(0, (h / 10) * i, w, h / 10); }
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 6; const m = 14;
      x.strokeRect(m, m, w - 2 * m, h - 2 * m); x.beginPath(); x.moveTo(m, h / 2); x.lineTo(w - m, h / 2); x.stroke();
      x.beginPath(); x.arc(w / 2, h / 2, 70, 0, Math.PI * 2); x.stroke();
      for (const s of [0, 1]) { x.beginPath(); x.arc(w / 2, s ? h - m : m, 120, s ? Math.PI : 0, s ? 2 * Math.PI : Math.PI); x.stroke(); }
    });
    const f = floor(new THREE.PlaneGeometry(FUTSAL.w, FUTSAL.l), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), 0.03); f.position.x = FUTSAL.x; f.position.z = FUTSAL.z; add(f);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(FUTSAL.x, 0, FUTSAL.z + s * (FUTSAL.l / 2 - 0.2)); g.rotation.y = s > 0 ? Math.PI : 0;
      for (const x of [-1.5, 1.5]) g.add(at(mk(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), '#ffffff', { flat: false }), x, 1, 0));
      g.add(at(mk(new THREE.BoxGeometry(3.1, 0.1, 0.1), '#ffffff'), 0, 2, 0));
      const net = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.35 })); g.add(at(net, 0, 1, -0.5));
      add(g);
      for (const x of [-1.5, 1.5]) colliders.push({ x: FUTSAL.x + x, z: FUTSAL.z + s * (FUTSAL.l / 2 - 0.2), r: 0.2 });
    }
  }

  // ── 밤: 가스등 유리가 밝아지고, 내 근처 가스등 몇 개에만 실제 불빛(PointLight)을 옮겨 단다 ──
  // 밤에는 모든 가스등이 같은 밝기로 켜져 보이게: 바닥 불빛 웅덩이(가산 원판) + 등 둘레 빛무리(점 스프라이트).
  // 실제 PointLight 는 성능 때문에 가까운 몇 개에만(몸·벤치를 비춘다)
  const glowTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,220,160,1)'); g.addColorStop(0.35, 'rgba(255,200,130,.45)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.clearRect(0, 0, w, h); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffcf8a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2), poolMat, lamps.length);
  { const m4 = new THREE.Matrix4(); lamps.forEach((l, i) => pools.setMatrixAt(i, m4.makeTranslation(l.position.x, 0.06, l.position.z))); }
  pools.frustumCulled = false; pools.renderOrder = 1; pools.visible = false; scene.add(pools);
  const haloGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.position.x, 3.85, l.position.z]), 3));
  const haloMat = new THREE.PointsMaterial({ map: glowTex, color: '#ffd9a0', size: 2.6, sizeAttenuation: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const halos = new THREE.Points(haloGeo, haloMat); halos.frustumCulled = false; halos.visible = false; scene.add(halos);
  // 실제 빛은 lightpool.js 가 나눠 씀: 가까운 가스등 Q.lamps 개를 후보로 낸다
  const lampPos = lamps.map((l) => l.position);
  let lampAt = -9, cloudK = -1;
  function night(N, x, z, t) {
    pondK.night(N);
    lampGlass.emissiveIntensity = 0.6 + N.lamp * 4.5;
    pools.visible = halos.visible = N.lamp > 0.01; poolMat.opacity = N.lamp * 0.55; haloMat.opacity = N.lamp * 0.9;
    if (Math.abs(cloudK - N.night) > 0.01) { cloudK = N.night; cloudMat.emissiveIntensity = 0.35 * (1 - N.night * 0.85); cloudMat.color.setScalar(1 - N.night * 0.75); }
    if (t - lampAt > 0.5 || !N.lamp) {
      lampAt = t;
      const near = N.lamp ? [...lampPos].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)) : [];
      withdraw('lamp:'); for (let i = 0; i < Q.lamps && i < near.length; i++) offer('lamp:' + i, near[i].x, 3.7, near[i].z, '#ffcf8a', N.lamp * 30, 18, 1.3);
    }
  }

  return {
    night, surface,
    benches, desks, colliders, rects, trees, treeShake: shake, court, statics, busy, signs, beds, park: PARK,
    lamps: lamps.map((l) => ({ x: l.position.x, z: l.position.z })),
    // 미니맵(js/minimap.js)용 길 중심선
    paths: curves.map(({ curve, p }) => ({ w: p.w, am: !!p.am, pts: curve.getSpacedPoints(Math.max(8, Math.round(curve.getLength() / 3))).map((v) => [v.x, v.z]) })),
    plaza: PLAZA, deskArea: DESKS,
    swimmers,
    pond: { ...POND, water: 0.05, depth: PD_DEPTH, rim: 0.75, top: 0.3, dist: pondDist },
    fountain: { x: PLAZA.x, z: PLAZA.z, rIn: 4.0, rim: 4.45, top: 0.655, floor: 0.12, water: 0.5, pillar: 0.9 },
    spawn: () => ({ x: 0.5 + (Math.random() - 0.5) * 1.2, z: -6.4 - Math.random() * 0.5, ry: Math.PI }), // 공지판·건의함(notice.js)이 바로 앞
    update(t, dt, people) { for (const u of updaters) u(t, dt, people || []); },
  };
}
