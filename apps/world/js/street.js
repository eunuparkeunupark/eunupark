// 행인(NPC): 울타리 밖 인도를 걷고, 신호에 맞춰 횡단보도를 건너고, 건물 문을 열고 들어갔다 나온다.
// 가게 문으로 들어가면 유리 너머 가게 안을 돌아다니다 나오고, 가게마다 점원이 카운터에서 움직인다(PC).
// 움직임은 모두 Date.now() 의 함수(사람마다 시드로 정한 일정)라서 접속한 모두에게 같은 장면이 보인다. 네트워크는 쓰지 않는다.
import * as THREE from 'three';
import { Q } from './quality.js';
import { NOW } from './daytime.js';
import { makeFolk, stride } from './v/folk.js';
import { dress } from './look.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { rng, simplify } from './gfx.js';
import { cachedGeo, hasGeo } from './geocache.js';
import { STREET, SIG_T } from './city.js';

const S = 2.0;
const npcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
// 행인 옷차림: 손으로 맞춘 코디(look.js 필드). 받는 머리(lib:)는 쓰지 않고 직접 만든 머리만 → 스타일·색마다 캐시를 같이 쓴다
// hs 1 버즈·2 뽀글·3 올빽·4 가르마·5 뾰족·6 생머리·7 똥머리·8 포니 / top 0 티·2 후드·3 셔츠·5 맨투맨·6 터틀넥·7 폴로
// bot 0 청바지·1 치마·3 슬랙스·4 조거·5 반바지 / ow 1 트렌치·2 패딩·3 가디건·4 점퍼·5 블레이저·6 데님·7 야구점퍼
// 색: 0 빨강 1 파랑 2 보라 3 노랑 4 초록 5 흰 6 회 7 검정 8 커피 9 카멜 10 네이비 11 올리브 12 크림
const NPC_LOOKS = [
  { hs: 4, hc: 2, top: 3, tc: 5, bot: 3, bc: 10, ow: 5, oc: 9 },
  { hs: 6, hc: 4, fr: 1, ln: 1, top: 6, tc: 12, bot: 1, bc: 7, ow: 1, oc: 9 },
  { hs: 1, hc: 4, top: 2, tc: 6, bot: 4, bc: 7 },
  { hs: 7, hc: 3, fr: 2, top: 0, tc: 5, bot: 0, bc: 1, ow: 3, oc: 12, ew: 3, ec: 1 },
  { hs: 2, hc: 4, top: 7, tc: 4, bot: 5, bc: 9 },
  { hs: 3, hc: 2, top: 6, tc: 7, bot: 3, bc: 6, ow: 5, oc: 6, bd: 1 },
  { hs: 8, hc: 1, fr: 0, ln: 1, top: 5, tc: 12, bot: 0, bc: 1, ow: 4, oc: 11 },
  { hs: 5, hc: 1, top: 0, tc: 7, bot: 0, bc: 1, ow: 7, oc: 0, ew: 1 },
  { hs: 6, hc: 2, fr: 0, ln: 0, top: 3, tc: 5, bot: 1, bc: 10, ow: 3, oc: 9 },
  { hs: 4, hc: 4, top: 5, tc: 10, bot: 3, bc: 9, ew: 4 },
  { hs: 7, hc: 4, fr: 1, ln: 1, top: 0, tc: 5, bot: 1, bc: 0 },
  { hs: 3, hc: 0, top: 3, tc: 5, bot: 3, bc: 7, ow: 1, oc: 7, ew: 2 },
  { hs: 8, hc: 2, fr: 2, ln: 0, top: 2, tc: 12, bot: 4, bc: 6 },
  { hs: 2, hc: 2, top: 0, tc: 3, bot: 0, bc: 1, ow: 6, oc: 10, bd: 3 },
  { hs: 1, hc: 2, top: 7, tc: 5, bot: 3, bc: 10, ow: 2, oc: 11 },
  { hs: 6, hc: 3, fr: 2, ln: 1, top: 5, tc: 6, bot: 0, bc: 1, ow: 4, oc: 7 },
  { hs: 4, hc: 3, top: 6, tc: 8, bot: 3, bc: 12, ow: 1, oc: 12, ew: 3, ec: 0 },
  { hs: 8, hc: 4, fr: 1, ln: 1, top: 7, tc: 2, bot: 1, bc: 6 },
];
// Folk 에 옷을 입히고 부위별(몸·팔·발)로 합친 가벼운 사람: 메시 5개(색은 정점 색으로, 머리 명암 같은 원래 정점 색은 곱함)
// 행인은 멀리서 보는 사람이라 합친 메시를 칸 묶기로 줄인다(약 1/8). 같은 코디끼리는 줄인 메시를 같이 쓴다
const NPC_GEO = new Map(), NPC_CELL = 0.014, NEAR_NPC = 16;
// 코디 하나를 처음 만들 때 옷 SDF 메시를 짓느라 수십~수백 ms 멈춘다: 휴대폰은 코디 8가지만 돌려 쓴다
const NPC_KINDS = 8; // PC 도 8가지(예전 19): 첫 방문에 코디마다 옷 메시를 짓는 멈춤이 줄어든다
function makeNPC(seed) {
  const h = Math.imul(seed + 7, 2654435761) >>> 0, li = h % NPC_KINDS, look = NPC_LOOKS[li];
  const f = makeFolk({ torso: '#FFFFFF', hair: 'none', glasses: false });
  f.head.position.y = 0.62;
  for (const [arm, sd] of [[f.armL, -1], [f.armR, 1]]) { arm.position.x = sd * 0.11; arm.children[0].position.set(sd * 0.035, -0.15, 0.07); }
  // 같은 코디를 이미 만들었거나 줄인 메시가 저장돼 있으면 옷 메시를 짓지 않는다(코디마다 휴대폰에서 1초 가까이)
  const ready = ['b', 'l', 'r'].every((ck) => NPC_GEO.has(li + ':' + ck) || (Q.touch && hasGeo('npc:' + JSON.stringify(look) + ':' + ck + ':lo')));
  if (!ready) dress(f, look);
  f.root.updateMatrixWorld(true);
  const bake = (part, skip, ck) => {
    let cached = NPC_GEO.get(li + ':' + ck);
    if (!cached && ready) { const lo = cachedGeo('npc:' + JSON.stringify(look) + ':' + ck + ':lo', () => new THREE.BufferGeometry()); cached = { full: lo, lo }; }
    const inv = new THREE.Matrix4().copy(part.matrixWorld).invert(), list = [], drop = [];
    part.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      for (let p = o; p && p !== part; p = p.parent) if (skip.includes(p) || !p.visible) return;
      if (!o.visible || cached) { drop.push(o); return; }
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const vc = o.material.vertexColors && g.attributes.color ? g.attributes.color : null;
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const c = (o.material.color || new THREE.Color('#ffffff')), n = g.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const k = vc ? [vc.getX(i), vc.getY(i), vc.getZ(i)] : null; arr[i * 3] = c.r * (k ? k[0] : 1); arr[i * 3 + 1] = c.g * (k ? k[1] : 1); arr[i * 3 + 2] = c.b * (k ? k[2] : 1); }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); list.push(g); drop.push(o);
    });
    for (const o of drop) o.parent.remove(o);
    // 가까이(NEAR_NPC m 안)는 줄이지 않은 메시, 멀리는 칸 묶기로 줄인 메시(얇은 옷 앞뒤 면이 한 점으로 모여 얼룩지던 것을 가까이서는 안 보이게)
    // 합친 메시·줄인 메시도 브라우저에 저장(geocache.js): 다음 방문엔 합치기·줄이기 없이(키에 코디를 넣어 NPC_LOOKS 가 바뀌어도 안전)
    const gk = 'npc:' + JSON.stringify(look) + ':' + ck;
    // 휴대폰은 원본 메시를 들고 있지 않는다(코디마다 수 MB): 줄인 메시만 만들어 가까이서도 그것을 쓴다
    const geo = cached || (list.length ? (Q.touch
      ? (() => { const lo = cachedGeo(gk + ':lo', () => { const f = mergeGeometries(list), l = simplify(f, NPC_CELL); f.dispose(); return l; }); return { full: lo, lo }; })()
      : (() => { const full = cachedGeo(gk, () => mergeGeometries(list)); return { full, lo: cachedGeo(gk + ':lo', () => simplify(full, NPC_CELL)) }; })()) : null);
    if (geo) { NPC_GEO.set(li + ':' + ck, geo); const hi = new THREE.Mesh(geo.full, npcMat), lo = new THREE.Mesh(geo.lo, npcMat); hi.castShadow = lo.castShadow = true; hi.visible = false; part.add(hi, lo); lods.push([hi, lo]); }
  };
  const lods = [];
  bake(f.body, [f.armL, f.armR], 'b'); bake(f.armL, [], 'l'); bake(f.armR, [], 'r');
  for (const ft of [f.footL, f.footR]) { // 발은 메시 하나라 색만 입혀 공용 재질로
    const g = ft.geometry.clone(), c = ft.material.color, arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); ft.geometry = g; ft.material = npcMat; ft.castShadow = false;
  }
  f.root.scale.setScalar(S);
  const g = new THREE.Group(); g.add(f.root);
  return { g, f, lods, near: false };
}

// ── 길: 직사각형 둘레(시작 (-X,-Z), 반시계로 +x → +z → -x → -z) ──
const rectP = (X, Z) => 4 * X + 4 * Z;
function rectAt(X, Z, s) {
  const P = rectP(X, Z); s = ((s % P) + P) % P;
  if (s < 2 * X) return { x: -X + s, z: -Z }; s -= 2 * X;
  if (s < 2 * Z) return { x: X, z: -Z + s }; s -= 2 * Z;
  if (s < 2 * X) return { x: X - s, z: Z }; s -= 2 * X;
  return { x: -X, z: Z - s };
}
function rectS(X, Z, x, z) { // 가장 가까운 변 위의 s
  const c = [[Math.abs(z + Z), () => x + X], [Math.abs(x - X), () => 2 * X + z + Z], [Math.abs(z - Z), () => 4 * X + 2 * Z - (x + X) + 0], [Math.abs(x + X), () => 4 * X + 2 * Z + (Z - z)]];
  c.sort((a, b) => a[0] - b[0]); return c[0][1]();
}
const CORNERS = (X, Z) => [[0, -X, -Z], [2 * X, X, -Z], [2 * X + 2 * Z, X, Z], [4 * X + 2 * Z, -X, Z]];
// s1 → s2 를 dir(±1) 방향으로: 지나는 모서리 + 끝점
function rectRoute(X, Z, s1, s2, dir) {
  const P = rectP(X, Z), out = [], len = (((s2 - s1) * dir) % P + P) % P;
  const cs = CORNERS(X, Z).map(([s, x, z]) => ({ s, x, z }));
  const passed = cs.map((c) => ({ ...c, d: (((c.s - s1) * dir) % P + P) % P })).filter((c) => c.d > 0.01 && c.d < len).sort((a, b) => a.d - b.d);
  for (const c of passed) out.push({ x: c.x, z: c.z });
  out.push(rectAt(X, Z, s2));
  return out;
}

export function createStreet({ scene, city, mobile }) {
  const { OX, OZ, IX, IZ } = STREET;
  const doors = city.doors, shops = city.shops;
  for (const d of doors) if (d.rise) { d.rise.x0 = d.x; d.rise.z0 = d.z; }
  if (!doors.length) return { update() {} };
  // 횡단보도 4곳: 바깥 끝·안쪽 끝
  const CROSS = [
    { o: { x: 1.4, z: -OZ }, i: { x: 1.4, z: -IZ } }, { o: { x: -1.4, z: OZ }, i: { x: -1.4, z: IZ } },
    { o: { x: OX, z: 1.4 }, i: { x: IX, z: 1.4 } }, { o: { x: -OX, z: -1.4 }, i: { x: -IX, z: -1.4 } },
  ];
  // 사람마다 일정 만들기: 구간 {t0,t1,a,b} (걷기) 또는 {t0,t1,at,hide,face} (서 있기·안에 있기)
  function schedule(seed) {
    const r = rng(seed * 7919 + 13), segs = [], v = 1.15 + r() * 0.45;
    let T = 0, pos = null;
    const walk = (b, door, sp = v) => { const d = Math.hypot(b.x - pos.x, b.z - pos.z); if (d < 0.01) return; segs.push({ t0: T, t1: T + d / sp, a: pos, b, door }); T += d / sp; pos = b; };
    const stay = (dur, o = {}) => { segs.push({ t0: T, t1: T + dur, at: pos, ...o }); T += dur; };
    const inner = (d) => ({ x: d.x - d.nx * 0.7, z: d.z - d.nz * 0.7 });
    const stoop = (d) => ({ x: d.x + d.nx * d.out, z: d.z + d.nz * d.out });
    const laneOf = (d) => { const p = stoop(d), s = rectS(OX, OZ, p.x, p.z); return { s, p: rectAt(OX, OZ, s) }; };
    const goOuter = (s2) => { const s1 = rectS(OX, OZ, pos.x, pos.z), P = rectP(OX, OZ), fw = ((s2 - s1) % P + P) % P; for (const q of rectRoute(OX, OZ, s1, s2, fw < P / 2 ? 1 : -1)) walk(q); };
    const goInner = (s2) => { const s1 = rectS(IX, IZ, pos.x, pos.z), P = rectP(IX, IZ), fw = ((s2 - s1) % P + P) % P; for (const q of rectRoute(IX, IZ, s1, s2, fw < P / 2 ? 1 : -1)) walk(q); };
    const waitGreen = (face) => { const ph = ((T % SIG_T) + SIG_T) % SIG_T; if (ph > 3) stay(SIG_T - ph + 0.3 + r() * 1.5, { face }); else stay(0.3 + r() * 0.5, { face }); };
    const exitDoor = (d) => { walk({ x: d.x, z: d.z }, d, 0.9); walk(stoop(d), d, 1.0); walk(laneOf(d).p); };
    const enterDoor = (d) => {
      walk(laneOf(d).p); walk(stoop(d)); walk({ x: d.x, z: d.z }, d, 0.9); walk(inner(d), d, 0.9);
      if (d.shop) { // 가게 안: 진열대·카운터 앞을 들렀다 나온다
        const k = 2 + Math.floor(r() * 2);
        for (let i = 0; i < k; i++) { const q = d.spots[Math.floor(r() * d.spots.length)]; walk(q, null, 0.8); stay(3 + r() * 7, { face: Math.atan2(q.x - d.x, q.z - d.z) }); }
        walk(inner(d), d, 0.8);
      } else stay(8 + r() * 25, { hide: true });
    };
    const home = doors[Math.floor(r() * doors.length)];
    pos = inner(home); stay(r() * 40, { hide: !home.shop });
    exitDoor(home);
    let cur = home;
    const legs = 2 + Math.floor(r() * 3);
    for (let k = 0; k < legs; k++) {
      if (r() < 0.45) { // 길 건너 공원 쪽 인도로 갔다가 다시 건너온다
        const c = CROSS[Math.floor(r() * 4)];
        goOuter(rectS(OX, OZ, c.o.x, c.o.z)); waitGreen(Math.atan2(c.i.x - c.o.x, c.i.z - c.o.z)); walk(c.i, null, 1.5);
        goInner(rectS(IX, IZ, c.i.x, c.i.z) + (r() < 0.5 ? -1 : 1) * (20 + r() * 60));
        let best = CROSS[0], bd = 1e9; for (const cc of CROSS) { const dd = Math.hypot(cc.i.x - pos.x, cc.i.z - pos.z); if (dd < bd) { bd = dd; best = cc; } }
        goInner(rectS(IX, IZ, best.i.x, best.i.z)); waitGreen(Math.atan2(best.o.x - best.i.x, best.o.z - best.i.z)); walk(best.o, null, 1.5);
      } else {
        let d = cur; for (let tries = 0; tries < 6 && d === cur; tries++) d = doors[Math.floor(r() * doors.length)];
        goOuter(laneOf(d).s); enterDoor(d); exitDoor(d); cur = d;
      }
    }
    goOuter(laneOf(home).s); enterDoor(home);
    const P = Math.ceil((T + 5) / SIG_T) * SIG_T;
    stay(P - T, { hide: !home.shop });
    return { segs, P };
  }

  const N = Q.people, people = [];
  // 행인·점원은 로딩을 늦추지 않게 들어온 뒤(대개 로비에 있을 때) 한 프레임에 한 명씩 만든다. 첫 한 명은 바로(재질 미리 컴파일)
  const clerks = [], todo = []; const wait = performance.now() + 2500; let slowN = 0;
  const addPerson = (i) => { const n = makeNPC(i); scene.add(n.g); people.push({ ...n, ...schedule(i + 1), i: 0, phase: 0, k: i }); };
  for (let i = 0; i < N; i++) todo.push(() => addPerson(i));
  // 점원(PC): 카운터 뒤를 천천히 오간다
  if (Q.clerks) shops.forEach((d, k) => todo.push(() => { const n = makeNPC(500 + k); scene.add(n.g); clerks.push({ ...n, d, k }); }));
  // 첫 행인을 바로 만들던 것(약 1초, 옷 SDF)은 없앴다: 재질만 미리 컴파일되도록 보이지 않는 삼각형 하나를 둔다
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -60, 0, 0.01, -60, 0, 0, -60, 0.01], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    const m = new THREE.Mesh(g, npcMat); m.castShadow = true; m.frustumCulled = false; scene.add(m); }
  const tmpV = new THREE.Vector3(), qy = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  return { people,
    update(t, dt, cam) {
      const FAR = Q.view || 140; // 자동 화질이 줄일 수 있어 매번 읽는다
      // 로딩 화면이 걷힌 뒤부터, 직전 프레임이 빨랐을 때만 한 명(한 명 짓는 데 수십 ms). 계속 느린 기기는 20프레임마다 한 명
      if (todo.length && performance.now() > wait && (dt < 0.025 || ++slowN > 20)) { slowN = 0; todo.shift()(); }
      const now = Date.now() / 1000;
      for (const d of doors) d.want = 0;
      for (const p of people) {
        const lt = ((now % p.P) + p.P) % p.P, segs = p.segs;
        if (lt < segs[p.i].t0 || lt >= segs[p.i].t1) { let lo = 0, hi = segs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t0 <= lt) lo = m; else hi = m - 1; } p.i = lo; }
        const s = segs[p.i];
        let x, z, ry = p.g.rotation.y, moving = false;
        if (s.a) { const u = (lt - s.t0) / Math.max(1e-6, s.t1 - s.t0); x = s.a.x + (s.b.x - s.a.x) * u; z = s.a.z + (s.b.z - s.a.z) * u; ry = Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z); moving = true; if (s.door) s.door.want = 1; }
        else { x = s.at.x; z = s.at.z; if (s.face !== undefined) ry = s.face; }
        const far = cam && cam.position.distanceToSquared(tmpV.set(x, 1, z)) > FAR * FAR; // 그리는 반경(Q.view) 밖은 숨기고 걸음 계산도 건너뜀
        p.g.visible = !far && !s.hide && !(NOW.night > 0.6 && p.k % 2); // 밤에는 거리에 사람이 절반
        if (!p.g.visible) continue;
        let y = 0; const dr = s.door && s.door.rise; // 스툽(현관 계단)을 오르내림
        if (dr) { const k = (x - dr.x0) * s.door.nx + (z - dr.z0) * s.door.nz; y = k <= dr.land ? dr.y : k >= dr.len ? 0 : dr.y * (1 - (k - dr.land) / (dr.len - dr.land)); }
        p.g.position.set(x, y, z); p.g.rotation.y = ry;
        const nr = cam ? cam.position.distanceToSquared(tmpV.set(x, 1, z)) < NEAR_NPC * NEAR_NPC : false;
        if (nr !== p.near) { p.near = nr; for (const [hi, lo] of p.lods) { hi.visible = nr; lo.visible = !nr; } }
        p.phase += dt * 7 * (moving ? 1 : 0);
        stride(p.f, p.phase, moving, t + p.P);
      }
      for (const c of clerks) {
        if (cam && cam.position.distanceToSquared(tmpV.set(c.d.clerk.x, 1, c.d.clerk.z)) > FAR * FAR) { c.g.visible = false; continue; } c.g.visible = true;
        const u = Math.sin(now * 0.35 + c.k * 1.7), d = c.d, ax = Math.cos(d.ry), az = -Math.sin(d.ry);
        c.g.position.set(d.clerk.x + ax * u * 0.7, 0.1, d.clerk.z + az * u * 0.7);
        const mv = Math.abs(Math.cos(now * 0.35 + c.k * 1.7)) > 0.3;
        c.g.rotation.y = mv ? Math.atan2(ax * Math.sign(Math.cos(now * 0.35 + c.k * 1.7)), az * Math.sign(Math.cos(now * 0.35 + c.k * 1.7))) : d.ry;
        c.phase = (c.phase || 0) + dt * 5 * (mv ? 1 : 0); stride(c.f, c.phase, mv, t);
      }
      for (const d of doors) {
        if (!d.q0) d.q0 = d.leaf.quaternion.clone(); // 합치기(bake) 뒤의 월드 회전이 기준
        const o = d.open + (d.want - d.open) * Math.min(1, dt * 5); if (Math.abs(o - d.open) < 1e-4 && o === d.open) continue;
        d.open = o; d.leaf.quaternion.copy(d.q0).multiply(qy.setFromAxisAngle(Y, -o * 1.45));
      }
    },
  };
}
