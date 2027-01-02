// 아쿠아리움 생물(aquarium.js 가 수조마다 배치). 모양은 게임 그림체: 동그란 검은 점 눈, 타원 몸 + 삼각 꼬리.
// 움직임은 모두 Date.now() + 생물마다 시드의 함수라서 접속한 모두에게 같다(겁주기 Hit 만 내 화면에서).
// 꼬리·지느러미는 JS 로 돌리고, 휘는 몸(돌고래·상어·곰치)·흔들리는 해초·촉수·가오리 날개는 정점 셰이더(uT)로.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { rng, toneTex } from './gfx.js';

// 셰이더 시간: 628.3초(=2π·100)마다 되돌아가며, 셰이더 주파수는 0.01 의 배수만 써서 끊기지 않는다
const TP = Math.PI * 200;
export const U = { uT: { value: 0 } };
export const nowS = () => Date.now() / 1000 - 1.7e9;

// ── 재질 ──
// 실내라 해 그림자를 받지 않고, 은은한 자체 발광으로 수조 안이 밝게 보인다
export function sm(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.45, metalness: o.metal ?? 0, flatShading: !!o.flat,
    emissive: new THREE.Color(o.em ?? color), emissiveIntensity: o.ei ?? 0.28, side: o.side ?? THREE.FrontSide, map: o.map || null });
  if (o.map) m.emissiveMap = o.map;
  if (o.op != null) { m.transparent = true; m.opacity = o.op; m.depthWrite = !!o.dw; }
  if (o.vc) m.vertexColors = true;
  return m;
}
// 정점 셰이더를 덧붙인 재질(begin_vertex 뒤에 code). decl 은 추가 attribute/uniform 선언, u 는 재질별 uniform
export function shaderMat(m, code, decl = '', u = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = U.uT; Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uT;\n' + decl + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code);
  };
  m.customProgramCacheKey = () => decl + code;
  m.userData.keep = true;
  return m;
}
const SEED = 'float sd = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 2.3 + modelMatrix[3].y * 0.9;';
// 아래(y=0)는 고정, 위로 갈수록 크게 흔들림: aH(0..1 높이), aSeed, aAmp(흔들 크기 m)
export function swayMat(color, o = {}) {
  return shaderMat(sm(color, { side: THREE.DoubleSide, ei: o.ei ?? 0.32, rough: 0.7, ...o }),
    `${SEED} float k = pow(aH, 1.5) * aAmp; float s2 = sd + aSeed;
     transformed.x += sin(uT * ${o.f1 || '1.2'} + aH * 2.6 + s2) * k;
     transformed.z += cos(uT * ${o.f2 || '0.9'} + aH * 2.1 + s2 * 1.7) * k * 0.7;`,
    'attribute float aH; attribute float aSeed; attribute float aAmp;');
}
// 몸을 따라 물결(머리 +z, 길이 L): 꼬리 쪽일수록 크게. axis 'x' 는 옆(물고기·상어), 'y' 는 위아래(돌고래)
function bendMat(m, L, axis, u) {
  return shaderMat(m, `float s = clamp((${(L / 2).toFixed(3)} - position.z) / ${L.toFixed(3)}, 0.0, 1.0);
    transformed.${axis} += sin(uT * uW - s * 3.2) * uA * s * s;`, 'uniform float uA; uniform float uW;', u);
}
const geoAttr = (g, name, f) => { const n = g.attributes.position.count, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i); g.setAttribute(name, new THREE.BufferAttribute(a, 1)); return g; };
const clean = (g) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aH', 'aSeed', 'aAmp'].includes(n)) g.deleteAttribute(n); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
const merge = (list) => mergeGeometries(list.map(clean), false);
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = false; return o; };
const tex = (w, h, draw) => { const q = draw.pat && toneTex(w, h, draw); if (q) return q; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

const BLACK = sm('#111111', { ei: 0, rough: 0.35 }), WHITE = sm('#ffffff', { ei: 0.35 });
// 눈: 몸 옆면에 붙은 납작한 검은 공(양쪽)
function eyes(g, x, y, z, r, ring = 0) { // 두 눈을 한 메시로(그리기 횟수 줄이기)
  if (ring) g.add(mesh(merge([-1, 1].map((s) => new THREE.SphereGeometry(r * ring, 14, 10).scale(0.3, 1, 1).translate(s * x * 0.98, y, z))), WHITE));
  g.add(mesh(merge([-1, 1].map((s) => new THREE.SphereGeometry(r, 14, 10).scale(0.45, 1, 1).translate(s * x, y, z))), BLACK));
}

// ── 헤엄 경로: 수조 상자 안 사인 합(모두에게 같음) + 겁주기 오프셋(내 화면만) ──
// box {x0,x1,y0,y1,z0,z1}, sp 빠르기, seed
export function swimPath(box, seed, sp = 1) {
  const r = rng(seed * 7919 + 13); const ph = Array.from({ length: 9 }, () => r() * 6.283);
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, cz = (box.z0 + box.z1) / 2;
  const ax = (box.x1 - box.x0) / 2, ay = (box.y1 - box.y0) / 2, az = (box.z1 - box.z0) / 2;
  // 긴 쪽은 느린 주파수(속도를 비슷하게)
  const wx = (0.5 + r() * 0.3) * sp / Math.max(1, ax), wy = (0.35 + r() * 0.3) * sp / Math.max(1, ay), wz = (0.5 + r() * 0.3) * sp / Math.max(1, az);
  return (t, out) => {
    const tt = t + 1.6 * Math.sin(t * 0.21 + ph[8]) / Math.max(0.3, sp); // 가끔 빨라졌다 느려졌다
    out.set(cx + ax * (0.62 * Math.sin(tt * wx + ph[0]) + 0.3 * Math.sin(tt * wx * 2.3 + ph[1])),
      cy + ay * (0.6 * Math.sin(tt * wy + ph[2]) + 0.3 * Math.sin(tt * wy * 2.7 + ph[3])),
      cz + az * (0.62 * Math.sin(tt * wz + ph[4]) + 0.3 * Math.sin(tt * wz * 1.9 + ph[5])));
    return out;
  };
}
const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tV = new THREE.Vector3();
// 경로를 따라 몸 방향(머리 +z): 부드럽게 돌고, 돌 때 기울어진다
export function swimmer(obj, path, box, o = {}) {
  const S = { obj, path, box, off: new THREE.Vector3(), ov: new THREE.Vector3(), yaw: null, pitch: 0, roll: 0, spd: 0, ...o };
  S.update = (t, dt) => {
    path(t - 0.12, tA); path(t + 0.12, tB); tV.subVectors(tB, tA).divideScalar(0.24);
    path(t, obj.position);
    // 겁주기: 튕겨 나갔다가 천천히 제자리로
    S.off.addScaledVector(S.ov, dt); S.ov.multiplyScalar(Math.exp(-2.2 * dt)); S.off.multiplyScalar(Math.exp(-0.5 * dt));
    obj.position.add(S.off);
    const b = S.box, m = S.margin ?? 0.15;
    obj.position.set(Math.max(b.x0 + m, Math.min(b.x1 - m, obj.position.x)), Math.max(b.y0 + m, Math.min(b.y1 - m, obj.position.y)), Math.max(b.z0 + m, Math.min(b.z1 - m, obj.position.z)));
    tV.add(S.ov);
    const h = Math.hypot(tV.x, tV.z), want = Math.atan2(tV.x, tV.z);
    if (S.yaw == null) S.yaw = want;
    let d = want - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = d * Math.min(1, dt * (h > 0.05 ? 3 : 0.5));
    S.yaw += turn;
    const wantP = Math.max(-0.55, Math.min(0.55, Math.atan2(-tV.y, Math.max(0.05, h)))) * (S.flat ? 0.25 : 1);
    S.pitch += (wantP - S.pitch) * Math.min(1, dt * 3);
    S.roll += (Math.max(-0.5, Math.min(0.5, -turn / Math.max(dt, 1e-3) * 0.35)) * (S.bank ?? 1) - S.roll) * Math.min(1, dt * 4);
    obj.rotation.set(S.pitch, S.yaw, S.roll, 'YXZ');
    S.spd = tV.length();
  };
  S.scare = (p, k = 1) => { tV.subVectors(obj.position, p); const d = tV.length(); if (d > 2.6) return; tV.normalize().multiplyScalar((2.8 - d) * 1.6 * k); S.ov.add(tV); };
  return S;
}

// ── 물고기(그림처럼 타원 몸 + 삼각 꼬리) ──
// spec: { c 몸색, s 줄무늬색, n 줄 수, tail 꼬리색, L 길이, H 키(길이 비), mus 수염, ring 흰 눈테, dorsal 등지느러미, bands [[v0,v1,color]] }
const fishTexCache = new Map();
function fishTex(spec) {
  const key = JSON.stringify([spec.c, spec.s, spec.n, spec.bands, spec.spots, spec.belly]);
  if (fishTexCache.has(key)) return fishTexCache.get(key);
  // u: 몸 둘레, v: 길이(위 = 머리). 줄무늬는 몸을 감는 띠(옆에서 보면 세로 줄)
  const t = tex(64, 256, (x, w, h) => {
    x.fillStyle = spec.c; x.fillRect(0, 0, w, h);
    if (spec.belly) { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, spec.belly); g.addColorStop(0.22, 'rgba(0,0,0,0)'); g.addColorStop(0.78, 'rgba(0,0,0,0)'); g.addColorStop(1, spec.belly); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    if (spec.n) for (let i = 0; i < spec.n; i++) { const v = 0.3 + (i / Math.max(1, spec.n - 1)) * 0.55; x.fillStyle = spec.s; x.fillRect(0, v * h - 5, w, 10); }
    if (spec.bands) for (const [a, b, c, edge] of spec.bands) { if (edge) { x.fillStyle = edge; x.fillRect(0, a * h - 3, w, (b - a) * h + 6); } x.fillStyle = c; x.fillRect(0, a * h, w, (b - a) * h); }
    if (spec.spots) { const r = rng(3); x.fillStyle = spec.spots; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(r() * w, r() * h, 2 + r() * 3, 0, 7); x.fill(); } }
  });
  fishTexCache.set(key, t); return t;
}
export function makeFish(spec) {
  const L = spec.L || 0.45, H = (spec.H || 0.7) * L, T = (spec.T || 0.32) * L;
  const g = new THREE.Group();
  const bodyM = sm('#ffffff', { map: fishTex(spec), ei: spec.ei ?? 0.3 });
  const bg = new THREE.SphereGeometry(0.5, 22, 16).rotateX(Math.PI / 2); // 위(v=1)가 +z(머리)
  const body = mesh(bg, bodyM); body.scale.set(T, H, L); g.add(body);
  // 꼬리: 꼭짓점이 몸 뒤에 붙은 삼각형(줄무늬도 같이)
  const tl = (spec.tl || 0.55) * L, th = (spec.th || 0.85) * H / 2;
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(tl, th); sh.quadraticCurveTo(tl * 0.86, 0, tl, -th); sh.lineTo(0, 0);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 6 });
  { const p = tg.attributes.position, uv = tg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tl, p.getY(i) / (2 * th) + 0.5); }
  tg.translate(0, 0, -0.01).rotateY(Math.PI / 2); // 모양 +x → 몸 뒤(-z)
  const tailM = spec.tail ? sm(spec.tail, { ei: 0.3 }) : sm('#ffffff', { map: tailTex(spec), ei: spec.ei ?? 0.3 });
  const tail = new THREE.Group(); tail.position.z = -L * 0.4; g.add(tail);
  tail.add(mesh(tg, tailM));
  // 등지느러미·가슴지느러미
  if (spec.dorsal) { const ds = new THREE.Shape(); ds.moveTo(-0.25 * L, 0); ds.quadraticCurveTo(0, spec.dorsal * H, 0.18 * L, 0); const d = mesh(new THREE.ShapeGeometry(ds).rotateY(-Math.PI / 2), spec.tail ? tailM : sm(spec.fin || spec.c, { side: THREE.DoubleSide })); d.material.side = THREE.DoubleSide; d.position.y = H * 0.42; g.add(d); }
  const finM = sm(spec.fin || spec.c, { side: THREE.DoubleSide, ei: 0.3 }), fins = [];
  for (const s of [-1, 1]) { const f = new THREE.Group(); f.position.set(s * T * 0.42, -H * 0.12, L * 0.12); const fm = mesh(new THREE.SphereGeometry(0.5, 10, 8), finM); fm.scale.set(0.02, H * 0.22, L * 0.24); fm.position.z = -L * 0.1; f.add(fm); f.userData.s = s; g.add(f); fins.push(f); }
  // 눈(+ 흰 눈테), 수염
  const ey = H * 0.1, ez = L * 0.28, ex = (T / 2) * Math.sqrt(Math.max(0.05, 1 - (ey / (H / 2)) ** 2 - (ez / (L / 2)) ** 2));
  eyes(g, ex, ey, ez, (spec.eye || 0.075) * L, spec.ring ? 1.75 : 0);
  if (spec.mus) { // 콧수염: 주둥이 앞을 가로지르는 카이저(핸들바) 수염 하나. 가운데 살짝 처지고 양끝이 위로 말림, 얼굴 면에 붙음
    const on = (n, m, out = 0.014) => new THREE.Vector3(n * T / 2, m * H / 2, (L / 2) * Math.sqrt(Math.max(0.02, 1 - n * n - m * m)) + L * out);
    const half = [[0.0, -0.3], [0.22, -0.34], [0.45, -0.31], [0.64, -0.2], [0.74, -0.05], [0.68, 0.06], [0.58, 0.02]];
    const pts = [...half.slice(1).reverse().map(([n, m]) => on(-n, m)), ...half.map(([n, m]) => on(n, m))];
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, L * 0.022, 7, false);
    // 끝으로 갈수록 가늘게(가운데 굵게): 관 정점을 곡선 쪽으로 당긴다
    { const p = tg.attributes.position, seg = 48, ring = 8, c = new THREE.Vector3(), v = new THREE.Vector3(), cv = new THREE.CatmullRomCurve3(pts);
      for (let i = 0; i <= seg; i++) { const u = i / seg, k = 0.35 + 0.65 * Math.sin(Math.PI * u) ** 0.7; cv.getPointAt(u, c);
        for (let j = 0; j < ring; j++) { const q = i * ring + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(k).add(c); p.setXYZ(q, v.x, v.y, v.z); } }
      tg.computeVertexNormals(); }
    g.add(mesh(tg, BLACK));
  }
  g.userData.anim = (t, spd) => { // 빠를수록 꼬리를 빨리, 크게
    const f = 2.6 + Math.min(3, spd * 2.5), a = 0.32 + Math.min(0.3, spd * 0.25); // 천천히 크게
    tail.rotation.y = Math.sin(t * f + (spec.ph || 0)) * a; body.rotation.y = -Math.sin(t * f + (spec.ph || 0)) * 0.06;
    for (const fn of fins) fn.rotation.y = fn.userData.s * (0.45 + Math.sin(t * 2.5 + fn.userData.s) * 0.35);
  };
  return g;
}
function tailTex(spec) {
  return tex(128, 64, (x, w, h) => {
    x.fillStyle = spec.c; x.fillRect(0, 0, w, h);
    if (spec.n) { x.strokeStyle = spec.s; x.lineWidth = 7; for (let i = 0; i < 3; i++) { const u = (0.3 + i * 0.25) * w; x.beginPath(); x.moveTo(u, 0); x.quadraticCurveTo(u - 14, h / 2, u, h); x.stroke(); } }
  });
}

// ── 몸통 회전체(돌고래·상어): 꼬리(-z)에서 머리(+z)까지 반지름 함수 ──
function lathe(L, rf, n = 40, seg = 18) {
  const pts = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push(new THREE.Vector2(Math.max(0.002, rf(u)), -L / 2 + u * L)); }
  return new THREE.LatheGeometry(pts, seg).rotateX(Math.PI / 2); // y → z(머리). u=0(옆 각도 0) 이 배 쪽
}
const bellyTex = (top, belly) => tex(128, 16, (x, w) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, belly); g.addColorStop(0.22, belly); g.addColorStop(0.36, top); g.addColorStop(0.64, top); g.addColorStop(0.78, belly); g.addColorStop(1, belly); x.fillStyle = g; x.fillRect(0, 0, w, 16); });
// 휘는 몸 한 덩어리: 재질별로 합친 부품들(같은 uniform 공유)
function bentBody(parts, L, axis, u) {
  const g = new THREE.Group(), byM = new Map();
  for (const [geo, m] of parts) { if (!byM.has(m)) byM.set(m, []); byM.get(m).push(geo); }
  for (const [m, list] of byM) g.add(mesh(merge(list), bendMat(m, L, axis, u)));
  return g;
}
const smileGeo = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 6, false);

export function makeDolphin() { // 그림의 회색 웃는 돌고래(벨루가처럼 둥근 머리)
  const L = 2.2, R = 0.34, u = { uA: { value: 0.12 }, uW: { value: 3.0 } };
  const rf = (t) => R * Math.pow(Math.sin(Math.PI * Math.min(0.995, t * 0.97 + 0.015)), 0.55) * (0.3 + 0.7 * Math.min(1, t / 0.55));
  const gray = sm('#ffffff', { map: bellyTex('#c9ced3', '#eef0f2'), ei: 0.28, rough: 0.35 }), dark = sm('#aab1b8', { ei: 0.25, side: THREE.DoubleSide }), black = sm('#151515', { ei: 0 });
  const body = lathe(L, rf); body.scale(0.9, 1, 1);
  const beak = new THREE.SphereGeometry(0.5, 14, 10).scale(0.2, 0.14, 0.26).translate(0, -0.08, L / 2 - 0.02);
  const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.bezierCurveTo(0.15, -0.05, 0.42, -0.1, 0.5, -0.3); fl.bezierCurveTo(0.32, -0.26, 0.12, -0.2, 0, -0.14); fl.bezierCurveTo(-0.12, -0.2, -0.32, -0.26, -0.5, -0.3); fl.bezierCurveTo(-0.42, -0.1, -0.15, -0.05, 0, 0);
  const fluke = new THREE.ExtrudeGeometry(fl, { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 0, -L / 2 + 0.06);
  const df = new THREE.Shape(); df.moveTo(-0.22, 0); df.quadraticCurveTo(-0.05, 0.12, 0.12, 0.26); df.quadraticCurveTo(0.12, 0.05, 0.2, 0); const dorsal = new THREE.ExtrudeGeometry(df, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateY(Math.PI / 2).translate(0, R * 0.85, -0.05);
  const pec = [-1, 1].map((s) => new THREE.SphereGeometry(0.5, 10, 8).scale(0.32, 0.04, 0.16).rotateZ(s * 0.5).rotateY(s * -0.4).translate(s * R * 0.85, -R * 0.45, L * 0.18));
  const eye = [-1, 1].map((s) => new THREE.SphereGeometry(0.045, 12, 10).scale(0.5, 1, 1).translate(s * R * 0.66, R * 0.12, L * 0.33));
  const smile = [-1, 1].map((s) => smileGeo([[s * R * 0.5, -R * 0.12, L * 0.47], [s * R * 0.7, -R * 0.3, L * 0.39], [s * R * 0.78, -R * 0.2, L * 0.33]], 0.017));
  const g = bentBody([[body, gray], [beak, gray], [fluke, dark], [dorsal, dark], ...pec.map((p) => [p, dark]), ...eye.map((e) => [e, black]), ...smile.map((s) => [s, black])], L, 'y', u);
  g.userData.anim = (t, spd) => { u.uW.value = 1.3 + Math.min(1.5, spd * 0.85); u.uA.value = 0.08 + Math.min(0.1, spd * 0.06); };
  return g;
}
export function makeShark() {
  const L = 2.0, R = 0.24, u = { uA: { value: 0.16 }, uW: { value: 2.6 } };
  const rf = (t) => R * Math.pow(Math.sin(Math.PI * Math.min(0.995, t * 0.9 + 0.02)), 0.7) * (0.25 + 0.75 * Math.min(1, t / 0.6));
  const skin = sm('#ffffff', { map: bellyTex('#6f8597', '#f1f3f4'), ei: 0.25, rough: 0.4 }), fin = sm('#62788a', { ei: 0.22, side: THREE.DoubleSide }), black = sm('#151515', { ei: 0 });
  const body = lathe(L, rf); body.scale(0.85, 1, 1);
  const tri = (pts, d = 0.03) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
  const dorsal = tri([[-0.18, 0], [0.02, 0.34], [0.16, 0]]).rotateY(Math.PI / 2).translate(0, R * 0.82, 0.05);
  const tailF = tri([[0, 0], [-0.25, 0.5], [-0.12, 0.05], [-0.18, -0.3]]).rotateY(Math.PI / 2).translate(0, 0, -L / 2 + 0.08);
  const pec = [-1, 1].map((s) => tri([[0, 0], [0.42, -0.08], [0.1, -0.12]]).rotateX(Math.PI / 2).rotateZ(s * -0.3).scale(s, 1, 1).translate(s * R * 0.7, -R * 0.4, L * 0.12));
  const eye = [-1, 1].map((s) => new THREE.SphereGeometry(0.035, 12, 10).scale(0.5, 1, 1).translate(s * R * 0.55, R * 0.18, L * 0.34));
  const smile = [-1, 1].map((s) => smileGeo([[s * R * 0.25, -R * 0.42, L * 0.44], [s * R * 0.5, -R * 0.5, L * 0.38], [s * R * 0.62, -R * 0.38, L * 0.34]], 0.012));
  const g = bentBody([[body, skin], [dorsal, fin], [tailF, fin], ...pec.map((p) => [p, fin]), ...eye.map((e) => [e, black]), ...smile.map((s) => [s, black])], L, 'x', u);
  g.userData.anim = (t, spd) => { u.uW.value = 1.4 + Math.min(1.2, spd * 0.7); };
  return g;
}
export function makeTurtle() {
  const g = new THREE.Group();
  const shellT = tex(128, 128, (x, w, h) => { x.fillStyle = '#5d7d3a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3d5426'; x.lineWidth = 4; for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const cx = i * 26 + (j % 2) * 13, cy = j * 30; x.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; x.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); } x.closePath(); x.fillStyle = (i + j) % 2 ? '#6f8f45' : '#7a9a4c'; x.fill(); x.stroke(); } });
  const shell = mesh(new THREE.SphereGeometry(0.5, 20, 12, 0, 6.283, 0, Math.PI / 2), sm('#ffffff', { map: shellT, ei: 0.25 })); shell.scale.set(1.0, 0.42, 1.25); g.add(shell);
  const skin = sm('#8fa06a', { ei: 0.25 });
  const under = mesh(new THREE.SphereGeometry(0.5, 16, 8), sm('#d8c99a', { ei: 0.25 })); under.scale.set(0.95, 0.12, 1.2); g.add(under);
  const head = new THREE.Group(); head.position.set(0, 0.04, 0.66); g.add(head);
  const hm = mesh(new THREE.SphereGeometry(0.15, 14, 10), skin); hm.scale.set(1, 0.85, 1.2); head.add(hm);
  eyes(head, 0.11, 0.04, 0.09, 0.03);
  const flip = [];
  for (const [s, z, big] of [[-1, 0.3, 1], [1, 0.3, 1], [-1, -0.42, 0], [1, -0.42, 0]]) {
    const p = new THREE.Group(); p.position.set(s * 0.42, -0.02, z); g.add(p);
    const m = mesh(new THREE.SphereGeometry(0.5, 12, 8), skin); m.scale.set(big ? 0.62 : 0.3, 0.05, big ? 0.24 : 0.16); m.position.x = s * (big ? 0.28 : 0.13); m.rotation.y = s * (big ? -0.5 : 0.6); p.add(m);
    p.userData = { s, big }; flip.push(p);
  }
  g.userData.anim = (t) => {
    for (const p of flip) { const a = Math.sin(t * 1.6 + (p.userData.big ? 0 : 1.2)); p.rotation.z = p.userData.s * a * (p.userData.big ? 0.55 : 0.25); p.rotation.y = p.userData.s * Math.cos(t * 1.6) * 0.25; }
    head.rotation.y = Math.sin(t * 0.5) * 0.25; head.rotation.x = Math.sin(t * 0.7) * 0.1;
  };
  return g;
}
export function makeRay() { // 쥐가오리: 그물 판 하나를 날개 모양으로, 날개 끝이 물결치며 퍼덕
  const span = 1.3, len = 1.1, nx = 24, nz = 12, pos = [], idx = [];
  const half = (v) => { const a = (v - 0.15); return span * Math.max(0.04, Math.sin(Math.PI * Math.min(1, Math.max(0, v))) ** 0.8) * (1 - 0.35 * Math.max(0, a)); }; // v 0(뒤)..1(앞)
  for (let j = 0; j <= nz; j++) { const v = j / nz, w = half(v); for (let i = 0; i <= nx; i++) { const k = i / nx * 2 - 1; pos.push(k * w, 0.11 * (1 - k * k) * Math.sin(Math.PI * v) ** 0.6, -len / 2 + v * len - Math.abs(k) * 0.25 * w); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = shaderMat(sm('#2d3b4f', { side: THREE.DoubleSide, ei: 0.25, rough: 0.5 }), `float ax = abs(position.x) / ${span.toFixed(2)}; transformed.y += sin(uT * 1.6 - ax * 2.2) * 0.42 * pow(ax, 1.5);`);
  const g = new THREE.Group(); g.add(mesh(geo, m));
  eyes(g, 0.16, 0.06, len * 0.38, 0.035);
  const tailG = new THREE.CylinderGeometry(0.008, 0.015, 0.9, 6).rotateX(Math.PI / 2).translate(0, 0, -len / 2 - 0.4); g.add(mesh(tailG, sm('#2d3b4f')));
  for (const s of [-1, 1]) { const c = mesh(new THREE.SphereGeometry(0.5, 8, 6), sm('#2d3b4f')); c.scale.set(0.05, 0.1, 0.18); c.position.set(s * 0.12, 0.02, len / 2 + 0.02); c.rotation.x = 0.5; g.add(c); }
  g.userData.anim = () => {};
  return g;
}
// 한 무리(인스턴스): 움직이는 중심 둘레를 돌며 함께 헤엄
export function makeSchool(n, color, size, box, seed) {
  const L = size, body = new THREE.SphereGeometry(0.5, 10, 8).scale(L * 0.25, L * 0.5, L);
  const tailS = new THREE.Shape(); tailS.moveTo(0, 0); tailS.lineTo(L * 0.45, L * 0.3); tailS.lineTo(L * 0.45, -L * 0.3); tailS.lineTo(0, 0);
  const tail = new THREE.ShapeGeometry(tailS).rotateY(Math.PI / 2).translate(0, 0, -L * 0.42);
  const eyeG = [-1, 1].map((s) => new THREE.SphereGeometry(L * 0.07, 6, 5).translate(s * L * 0.1, L * 0.05, L * 0.28));
  const geo = merge([body, tail]), eg = merge(eyeG);
  const mat = sm(color, { metal: 0.55, rough: 0.3, ei: 0.35, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(geo, mat, n), ie = new THREE.InstancedMesh(eg, BLACK, n);
  im.frustumCulled = ie.frustumCulled = false;
  const center = swimPath({ x0: box.x0 + 1, x1: box.x1 - 1, y0: box.y0 + 0.6, y1: box.y1 - 0.6, z0: box.z0 + 1, z1: box.z1 - 1 }, seed, 0.9);
  const r = rng(seed + 5), F = Array.from({ length: n }, () => ({ a: r() * 6.283, rad: 0.3 + r() * 0.9, h: (r() - 0.5) * 0.8, w: 0.8 + r() * 0.5, p: r() * 6.283 }));
  const c = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  const at = (f, t, out) => { center(t, c); const a = f.a + t * f.w; return out.set(c.x + Math.cos(a) * f.rad, c.y + f.h + Math.sin(t * 1.3 + f.p) * 0.12, c.z + Math.sin(a) * f.rad * 1.6); };
  const clampB = (p) => p.set(Math.max(box.x0 + 0.1, Math.min(box.x1 - 0.1, p.x)), Math.max(box.y0 + 0.1, Math.min(box.y1 - 0.1, p.y)), Math.max(box.z0 + 0.1, Math.min(box.z1 - 0.1, p.z)));
  const scared = new THREE.Vector3(); let scareT = 0;
  return { meshes: [im, ie], update(t, dt) {
    scareT = Math.max(0, scareT - dt);
    for (let i = 0; i < n; i++) {
      const f = F[i]; at(f, t, p0); at(f, t + 0.1, p1);
      if (scareT > 0) { const d = p0.distanceTo(scared); if (d < 2.5) { const k = (2.5 - d) * scareT; p1.sub(p0).multiplyScalar(1); p0.addScaledVector(p0.clone().sub(scared).normalize(), k); p1.add(p0); } }
      clampB(p0);
      const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
      e.set(Math.atan2(-dy, Math.hypot(dx, dz)) * 0.6, Math.atan2(dx, dz) + Math.sin(t * 6 + f.p) * 0.12, 0, 'YXZ'); q.setFromEuler(e);
      M.compose(p0, q, s1); im.setMatrixAt(i, M); ie.setMatrixAt(i, M);
    }
    im.instanceMatrix.needsUpdate = ie.instanceMatrix.needsUpdate = true;
  }, scare(p) { scared.copy(p); scareT = 1.2; } };
}

// ── 해파리: 오므렸다 펴며 위로, 촉수는 셰이더로 하늘하늘 ──
const tentMat = new Map();
function tentacleMat(color, op) {
  const k = color + op; if (tentMat.has(k)) return tentMat.get(k);
  const m = shaderMat(sm(color, { op, ei: 0.9, side: THREE.DoubleSide }), `${SEED} float s = clamp(-position.y / 1.4, 0.0, 1.0); float a = pow(s, 1.3);
    float q = sd + position.x * 9.0 + position.z * 7.0;
    transformed.x += sin(uT * 1.8 + s * 5.0 + q) * 0.12 * a; transformed.z += cos(uT * 1.3 + s * 4.0 + q * 1.3) * 0.1 * a;`);
  tentMat.set(k, m); return m;
}
export function makeJelly(color = '#ffc3d3', size = 1, glow = '#ff9fc0') {
  const g = new THREE.Group(), bell = new THREE.Group(); g.add(bell);
  const R = 0.32 * size, H = 0.3 * size, pts = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2) * 1.08; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(Math.min(a, Math.PI / 2)) * R * (a > Math.PI / 2 ? 0.96 : 1)), Math.cos(a) * H)); }
  const bm = sm(color, { op: 0.55, ei: 0.75, em: glow, side: THREE.DoubleSide, rough: 0.2 });
  bell.add(mesh(new THREE.LatheGeometry(pts, 24), bm));
  const inner = mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p.x * 0.55, p.y * 0.6)), 16), sm(glow, { op: 0.5, ei: 1.1 })); inner.position.y = 0.02; bell.add(inner);
  const rim = mesh(new THREE.TorusGeometry(R * 0.97, 0.025 * size, 6, 28).rotateX(Math.PI / 2), sm(color, { op: 0.8, ei: 1.0, em: glow })); rim.position.y = -0.01; bell.add(rim);
  eyes(bell, R * 0.62, H * 0.35, R * 0.45, 0.032 * size); // 그림체: 작은 검은 눈
  // 촉수·입팔은 각각 한 메시(셰이더가 자리마다 위상을 달리 함)
  const tl = [mesh(merge(Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.283, len = (1.0 + (i % 3) * 0.2) * size; return new THREE.CylinderGeometry(0.022 * size, 0.008 * size, len, 6, 14).translate(Math.cos(a) * R * 0.8, -len / 2, Math.sin(a) * R * 0.8); })), tentacleMat(color, 0.75))];
  g.add(tl[0]);
  g.add(mesh(merge(Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * 6.283 + 0.4, len = 0.7 * size; return new THREE.PlaneGeometry(0.07 * size, len, 1, 14).translate(0, -len / 2, 0).rotateY(a).translate(Math.cos(a) * 0.05, -0.02, Math.sin(a) * 0.05); })), tentacleMat(glow, 0.6)));
  g.userData.anim = (t, ph) => { // ph: 맥박 위상(0..1)
    const c = ph < 0.22 ? Math.sin((ph / 0.22) * Math.PI / 2) : Math.cos(((ph - 0.22) / 0.78) * Math.PI / 2);
    bell.scale.set(1 - 0.24 * c, 1 + 0.12 * c, 1 - 0.24 * c);
    for (const t2 of tl) t2.scale.y = 1 - 0.12 * c;
  };
  return g;
}

// ── 해마(노랑): 구슬 사슬로 S자 몸 + 말린 꼬리, 등지느러미가 파르르 ──
export function makeSeahorse(color = '#ffb500', k = 1.6) {
  const sp = [[0, 0.33, 0.03, 0.045], [0, 0.27, 0.0, 0.05], [0, 0.21, -0.01, 0.06], [0, 0.15, 0.0, 0.064], [0, 0.09, 0.01, 0.058], [0, 0.04, 0.0, 0.048], [0, 0.0, -0.015, 0.04], [0, -0.035, -0.035, 0.033], [0, -0.055, -0.06, 0.027], [0, -0.05, -0.085, 0.022], [0, -0.025, -0.095, 0.018], [0, -0.005, -0.085, 0.015], [0, 0.0, -0.065, 0.012]];
  const list = [];
  for (let i = 0; i < sp.length; i++) { const [x, y, z, r] = sp[i]; list.push(new THREE.SphereGeometry(r, 12, 10).translate(x, y, z)); if (i < sp.length - 1) { const n = sp[i + 1]; for (let f = 0.33; f < 1; f += 0.33) list.push(new THREE.SphereGeometry(r + (n[3] - r) * f, 10, 8).translate(x + (n[0] - x) * f, y + (n[1] - y) * f, z + (n[2] - z) * f)); } }
  list.push(new THREE.CylinderGeometry(0.016, 0.022, 0.09, 8).rotateX(Math.PI / 2).translate(0, 0.32, 0.1)); // 주둥이
  list.push(new THREE.ConeGeometry(0.02, 0.05, 6).translate(0, 0.39, 0.0)); // 머리 장식
  const g = new THREE.Group(), body = mesh(merge(list), sm(color, { ei: 0.4 })); g.add(body);
  eyes(g, 0.04, 0.34, 0.035, 0.015);
  const fin = mesh(new THREE.CircleGeometry(0.06, 10, Math.PI / 2, Math.PI).rotateY(Math.PI / 2), sm('#ffd76a', { op: 0.8, ei: 0.5, side: THREE.DoubleSide })); fin.position.set(0, 0.13, -0.05); g.add(fin);
  g.scale.setScalar(k);
  g.userData.anim = (t) => { fin.scale.z = 0.7 + Math.abs(Math.sin(t * 22)) * 0.4; fin.rotation.y = Math.sin(t * 22) * 0.3; };
  return g;
}

// ── 해초 덤불: 잎마다 aSeed, 높이마다 aH ──
const swayCache = new Map();
export function makeWeed(seed, o = {}) {
  const r = rng(seed), n = o.n || 5, list = [];
  for (let b = 0; b < n; b++) {
    const h = (o.h || 1.2) * (0.6 + r() * 0.6), w = (o.w || 0.2) * (0.7 + r() * 0.6), segs = 14;
    const g = new THREE.PlaneGeometry(1, 1, 1, segs), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, side = Math.sign(p.getX(i)); const Y = v * h; p.setXYZ(i, side * w * 0.5 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(0.95, v * 0.9 + 0.1))) * (1 - v * 0.5) + Math.sin(Y * 5 + b) * 0.04, Y, 0); }
    g.rotateY(r() * Math.PI).translate((r() - 0.5) * (o.spread || 0.4), 0, (r() - 0.5) * (o.spread || 0.4));
    geoAttr(g, 'aH', (i) => g.attributes.position.getY(i) / h); geoAttr(g, 'aSeed', () => b * 1.9 + r()); geoAttr(g, 'aAmp', () => Math.min(0.6, h * 0.16));
    g.computeVertexNormals(); list.push(g);
  }
  const c = o.color || '#3e964e';
  if (!swayCache.has(c)) swayCache.set(c, swayMat(c));
  return mesh(merge(list), swayCache.get(c));
}
// 말미잘: 짧은 촉수 다발(같은 흔들기 셰이더, 촉수 끝은 분홍)
export function makeAnemone(seed, color = '#ff8fb3', base = '#c85a7a') {
  const r = rng(Math.abs(Math.round(seed)) + 1), list = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.22, h = 0.18 + r() * 0.14;
    const g = new THREE.CylinderGeometry(0.008, 0.016, h, 5, 5).translate(0, h / 2, 0).rotateZ((r() - 0.5) * 0.6).rotateY(a).translate(Math.cos(a) * d, 0.05, Math.sin(a) * d);
    geoAttr(g, 'aH', (k) => Math.max(0, (g.attributes.position.getY(k) - 0.05) / h)); geoAttr(g, 'aSeed', () => i * 0.7); geoAttr(g, 'aAmp', () => 0.06);
    list.push(g);
  }
  const g = new THREE.Group();
  g.add(mesh(merge(list), swayMat(color, { f1: '2.4', f2: '2.0', ei: 0.6 })));
  const b = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.1, 14), sm(base, { ei: 0.35 })); b.position.y = 0.04; g.add(b);
  return g;
}

// ── 문어: 망토 몸 + 다리 8개(셰이더로 감겼다 풀림), 색이 천천히 바뀜 ──
export function makeOctopus() {
  const g = new THREE.Group(), skin = sm('#e0603a', { ei: 0.35, rough: 0.6 });
  const mantle = mesh(new THREE.SphereGeometry(0.3, 20, 14), skin); mantle.scale.set(1, 1.25, 1.05); mantle.position.set(0, 0.55, -0.08); mantle.rotation.x = -0.4; g.add(mantle);
  eyes(g, 0.2, 0.42, 0.14, 0.05, 1.7);
  const lm = shaderMat(skin.clone(), `${SEED} float s = clamp(-position.y / 0.9, 0.0, 1.0); float a = pow(s, 1.4);
    transformed.x += sin(uT * 1.4 + s * 4.0 + sd) * 0.2 * a; transformed.z += cos(uT * 1.1 + s * 3.0 + sd * 1.3) * 0.16 * a; transformed.y += a * a * 0.25 * (1.0 + sin(uT * 0.9 + sd));`);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283, leg = new THREE.Group(); leg.position.set(Math.cos(a) * 0.14, 0.32, Math.sin(a) * 0.14); leg.rotation.set(0, -a, 0); g.add(leg);
    const m = mesh(new THREE.CylinderGeometry(0.06, 0.012, 0.9, 8, 18).translate(0, -0.45, 0), lm); m.rotation.z = 1.15; leg.add(m);
  }
  const ca = new THREE.Color('#e0603a'), cb = new THREE.Color('#8e4fb0'), cc = new THREE.Color();
  g.userData.anim = (t) => { cc.copy(ca).lerp(cb, 0.5 + 0.5 * Math.sin(t * 0.12)); skin.color.copy(cc); skin.emissive.copy(cc); lm.color.copy(cc); lm.emissive.copy(cc); mantle.scale.y = 1.25 + Math.sin(t * 1.3) * 0.05; };
  return g;
}
// ── 게: 옆으로 종종, 집게를 딱딱 ──
export function makeCrab(color = '#d9452b') {
  const g = new THREE.Group(), m = sm(color, { ei: 0.35 });
  const body = mesh(new THREE.SphereGeometry(0.5, 16, 10), m); body.scale.set(0.3, 0.12, 0.22); body.position.y = 0.12; g.add(body);
  for (const s of [-1, 1]) { const st = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5), m); st.position.set(s * 0.04, 0.2, 0.08); g.add(st); const e = mesh(new THREE.SphereGeometry(0.02, 10, 8), BLACK); e.position.set(s * 0.04, 0.24, 0.08); g.add(e); }
  const legs = [], claws = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const p = new THREE.Group(); p.position.set(s * 0.12, 0.11, 0.05 - i * 0.06); g.add(p);
    const l = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.18, 5).translate(0, -0.09, 0), m); l.rotation.z = s * 0.9; p.add(l); p.userData = { s, i }; legs.push(p);
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.12, 0.13, 0.1); arm.rotation.y = s * -0.5; g.add(arm);
    const a = mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.12, 6).rotateX(Math.PI / 2).translate(0, 0, 0.06), m); arm.add(a);
    const top = new THREE.Group(); top.position.z = 0.13; arm.add(top);
    const c1 = mesh(new THREE.SphereGeometry(0.5, 10, 8), m); c1.scale.set(0.05, 0.04, 0.09); c1.position.z = 0.03; top.add(c1);
    const jaw = mesh(new THREE.ConeGeometry(0.015, 0.07, 6).rotateX(Math.PI / 2), m); jaw.position.set(0, -0.015, 0.07); top.add(jaw); claws.push(jaw);
  }
  g.userData.anim = (t, spd) => {
    for (const p of legs) p.rotation.x = Math.sin(t * 16 + p.userData.i * 2) * 0.5 * Math.min(1, spd * 4);
    for (const c of claws) c.rotation.x = Math.max(0, Math.sin(t * 3)) * 0.6;
  };
  return g;
}
export function makeHermit() {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < 22; i++) { const f = i / 21, a = f * 9.5, r = 0.12 * (1 - f * 0.85); list.push(new THREE.SphereGeometry(r, 10, 8).translate(Math.cos(a) * 0.06 * (1 - f), 0.12 + f * 0.16, Math.sin(a) * 0.06 * (1 - f) - 0.02)); }
  g.add(mesh(merge(list), sm('#e8cfa2', { ei: 0.3 })));
  const m = sm('#e05a35', { ei: 0.35 }), legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const p = new THREE.Group(); p.position.set(s * 0.06, 0.06, 0.1 - i * 0.04); g.add(p); const l = mesh(new THREE.CylinderGeometry(0.01, 0.007, 0.1, 5).translate(0, -0.05, 0), m); l.rotation.z = s * 0.8; p.add(l); legs.push(p); }
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.016, 8, 6), BLACK); e.position.set(s * 0.03, 0.12, 0.15); g.add(e); }
  g.userData.anim = (t, spd) => { legs.forEach((p, i) => { p.rotation.x = Math.sin(t * 10 + i) * 0.5 * Math.min(1, spd * 6); }); };
  return g;
}
export function makeStar(color = '#ff7a3d', r = 0.16) {
  const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, rr = i % 2 ? r * 0.42 : r; if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  return mesh(g, sm(color, { ei: 0.35 }));
}
export function makeUrchin() {
  const list = [new THREE.SphereGeometry(0.1, 12, 10)], r = rng(4), v = new THREE.Vector3();
  for (let i = 0; i < 50; i++) { v.set(r() - 0.5, r() * 0.8, r() - 0.5).normalize(); const c = new THREE.ConeGeometry(0.008, 0.16, 4).translate(0, 0.1, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); c.applyQuaternion(q); list.push(c); }
  return mesh(merge(list), sm('#4a2a63', { ei: 0.3 }));
}
// ── 복어: 20여 초마다 가시 공으로 부풀었다 가라앉음 ──
export function makePuffer() {
  const spec = { c: '#e9cf7a', s: '#a37b3a', spots: '#8a6a30', L: 0.32, H: 0.85, T: 0.75, eye: 0.11, tail: '#d8b85a' };
  const g = makeFish(spec), r = rng(9), list = [], v = new THREE.Vector3();
  for (let i = 0; i < 70; i++) { v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); const c = new THREE.ConeGeometry(0.01, 0.06, 4).translate(0, 0.16, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); list.push(c); }
  const spikes = mesh(merge(list), sm('#c9a550', { ei: 0.3 })); spikes.scale.setScalar(0.01); g.add(spikes);
  const base = g.userData.anim, body = g.children[0], b0 = body.scale.clone();
  g.userData.puff = 0;
  g.userData.anim = (t, spd) => {
    base(t, spd);
    const f = ((t / 23) % 1 + 1) % 1, k = f < 0.04 ? f / 0.04 : f < 0.17 ? 1 : f < 0.23 ? 1 - (f - 0.17) / 0.06 : 0, e = k * k * (3 - 2 * k);
    g.userData.puff = e;
    body.scale.set(b0.x * (1 + 1.3 * e), b0.y * (1 + 0.75 * e), b0.z * (1 + 0.6 * e)); spikes.scale.setScalar(0.01 + e * 1.0);
  };
  return g;
}
// ── 곰치: 바위 구멍에서 들락날락, 입을 뻐끔 ──
export function makeEel() {
  const L = 1.3, u = { uA: { value: 0.1 }, uW: { value: 2.0 } };
  const t = tex(32, 128, (x, w, h) => { x.fillStyle = '#7d8f2f'; x.fillRect(0, 0, w, h); const r = rng(2); x.fillStyle = '#4d5a1c'; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(r() * w, r() * h, 1.5 + r() * 2.5, 0, 7); x.fill(); } });
  const skin = sm('#ffffff', { map: t, ei: 0.3 });
  const bodyG = lathe(L, (s) => 0.075 * Math.pow(Math.sin(Math.PI * Math.min(0.99, 0.5 + s * 0.5)), 0.3) * (0.4 + 0.6 * Math.min(1, s / 0.4)), 30, 12);
  const jaw = new THREE.SphereGeometry(0.5, 10, 8).scale(0.09, 0.05, 0.16).translate(0, -0.04, L / 2 - 0.08);
  const eye = [-1, 1].map((s) => new THREE.SphereGeometry(0.02, 10, 8).translate(s * 0.055, 0.035, L / 2 - 0.1));
  const g = bentBody([[bodyG, skin], [eye[0], BLACK], [eye[1], BLACK]], L, 'x', u);
  const jm = mesh(jaw, skin); g.add(jm);
  g.userData.anim = (tt) => { jm.position.y = -Math.max(0, Math.sin(tt * 1.7)) * 0.03; };
  return g;
}
// 바위: 노이즈로 민 둥근 돌(같은 자리 정점은 같은 값이라 갈라지지 않음)
export function makeRock(seed, r = 0.6, color = '#6d6a63') {
  const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, R = rng(seed);
  const ph = [R() * 9, R() * 9, R() * 9];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.18 * Math.sin(x * 4.1 + ph[0]) * Math.sin(y * 3.7 + ph[1]) + 0.12 * Math.sin(z * 5.3 + ph[2] + x * 2); p.setXYZ(i, x * k, y * k * 0.75, z * k); }
  g.computeVertexNormals();
  return mesh(g, sm(color, { flat: true, ei: 0.22, rough: 0.9 }));
}
// 산호: 가지(원기둥 나무), 뇌산호(울퉁불퉁 반구), 부채산호(격자 판)
export function makeCoral(seed, kind, color) {
  const r = rng(seed);
  if (kind === 'branch') {
    const list = [];
    const grow = (p, dir, len, rad, d) => {
      const e = p.clone().addScaledVector(dir, len);
      const c = new THREE.CylinderGeometry(rad * 0.7, rad, len, 6).translate(0, len / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); c.translate(p.x, p.y, p.z); list.push(c);
      list.push(new THREE.SphereGeometry(rad * 0.72, 6, 5).translate(e.x, e.y, e.z));
      if (d < 3) for (let i = 0; i < 2 + (r() < 0.4 ? 1 : 0); i++) grow(e, dir.clone().add(new THREE.Vector3(r() - 0.5, 0.3, r() - 0.5).multiplyScalar(1.1)).normalize(), len * 0.72, rad * 0.7, d + 1);
    };
    grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.28, 0.05, 0);
    return mesh(merge(list), sm(color, { ei: 0.4 }));
  }
  if (kind === 'brain') {
    const t = tex(128, 64, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 3; for (let i = 0; i < 18; i++) { x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 30; py += (r() - 0.5) * 20; x.lineTo(px, py); } x.stroke(); } });
    const m = mesh(new THREE.SphereGeometry(0.3, 18, 10, 0, 6.283, 0, Math.PI / 2), sm('#ffffff', { map: t, ei: 0.35 })); m.scale.y = 0.7; return m;
  }
  const t = tex(128, 128, (x, w, h) => { x.strokeStyle = color; x.lineWidth = 3; for (let i = 0; i < 14; i++) { x.beginPath(); x.moveTo(w / 2, h); x.lineTo(w / 2 + Math.cos(Math.PI * (i / 13)) * w, h - Math.sin(Math.PI * (i / 13)) * h); x.stroke(); } for (let k = 1; k < 7; k++) { x.beginPath(); x.arc(w / 2, h, (k / 7) * w * 0.5, Math.PI, 2 * Math.PI); x.stroke(); } });
  const m = sm('#ffffff', { map: t, side: THREE.DoubleSide, ei: 0.4 }); m.alphaTest = 0.4;
  return mesh(new THREE.CircleGeometry(0.45, 18, 0, Math.PI), m);
}
// 기포: 기둥마다 아래에서 올라가는 작은 공(인스턴스)
export function makeBubbles(cols, top, perCol = 22) {
  const n = cols.length * perCol, im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), sm('#e8f7ff', { op: 0.55, ei: 0.8 }), n);
  im.frustumCulled = false;
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  return { mesh: im, update(t) {
    let i = 0;
    for (let c = 0; c < cols.length; c++) for (let k = 0; k < perCol; k++, i++) {
      const sp = 0.32 + ((k * 37) % 11) / 30, f = ((t * sp / (top - cols[c].y) + k / perCol) % 1 + 1) % 1, y = cols[c].y + f * (top - cols[c].y);
      p.set(cols[c].x + Math.sin(t * 3 + k * 1.7) * 0.05 * f * 2, y, cols[c].z + Math.cos(t * 2.6 + k) * 0.05 * f * 2);
      s.setScalar((0.018 + ((k * 13) % 7) * 0.005) * (f > 0.97 ? (1 - f) / 0.03 : 1)); M.compose(p, q, s); im.setMatrixAt(i, M);
    }
    im.instanceMatrix.needsUpdate = true;
  } };
}
// 물결 빛 무늬(코스틱): 밝은 선이 얽힌 그물
let causticT = null;
export function causticTex() {
  if (causticT) return causticT;
  causticT = tex(256, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    const r = rng(77), P = Array.from({ length: 26 }, () => [r() * w, r() * h]);
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineCap = 'round';
    for (const [px, py] of P) for (let k = 0; k < 4; k++) { // 이웃 점으로 굽은 선
      const [qx, qy] = P[Math.floor(r() * P.length)]; let dx = qx - px, dy = qy - py; if (Math.hypot(dx, dy) > 90) continue;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { x.lineWidth = 2 + r() * 3; x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + dx / 2 + ox + (r() - 0.5) * 30, py + dy / 2 + oy + (r() - 0.5) * 30, qx + ox, qy + oy); x.stroke(); }
    }
  });
  causticT.wrapS = causticT.wrapT = THREE.RepeatWrapping;
  return causticT;
}
export { TP };
