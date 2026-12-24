// 장신구 3D 부품: 안경·선글라스(look.ew/ec), 목걸이(look.ch), 시계(look.wt/wm/wb). look.js 의 dress 가 붙인다.
// 좌표는 Folk 기준(avatar.js 가 2배): 머리 중심 (0,0)·r 0.21, 눈 (±0.075, 0.02, 0.19) 반지름 0.038,
// 몸통 원기둥 반지름 rAt(y), 목(머리와 몸통이 만나는 곳) y ≈ 0.43. 기하는 종류마다 한 번만 만들어 같이 쓴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { rAt } from './clothes.js';

const GEO = new Map();
const keep = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); g.userData.shared = true; GEO.set(k, g); } return g; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mesh = (g, m) => new THREE.Mesh(g, m);

// ── 안경·선글라스 ──
export const EYEWEAR = [{ k: 'none', n: '없음' }, { k: 'aviator', n: '보잉 선글라스' }, { k: 'wayfarer', n: '뿔테 선글라스' }, { k: 'round', n: '동그란 안경' }, { k: 'square', n: '네모 안경' }, { k: 'sheep', n: '양머리 수건' }]; // 마지막(양머리)은 사우나(spa.js) 전용, 꾸미기에는 PICK_EYEWEAR 개만
export const PICK_EYEWEAR = 5;
// 테 색: 검정·호피(대모)·금·은·빨강·남색·흰색·분홍
export const EYE_COLORS = ['#151515', '#6B3E1E', '#C9A646', '#B9BEC6', '#A3262A', '#1F3A68', '#EDEDED', '#D98CA8'];
const EYE_METAL = [false, false, true, true, false, false, false, false];
export const EYE_DEF = [0, 2, 0, 1, 0, 0]; // 고를 때 처음 테 색

// 렌즈 모양(렌즈 중심 기준, x 바깥(관자놀이 쪽)+, y 위+): 닫힌 곡선 점들
const OUTLINE = {
  // 보잉: 위는 거의 일자, 바깥 아래로 크게 처지는 물방울
  aviator: [[-0.058, 0.04], [-0.02, 0.047], [0.03, 0.047], [0.062, 0.038], [0.072, 0.012], [0.066, -0.022], [0.045, -0.05], [0.012, -0.064], [-0.022, -0.06], [-0.048, -0.04], [-0.062, -0.012]],
  // 뿔테(웨이페어러): 위가 넓은 사다리꼴, 모서리 둥글게
  wayfarer: [[-0.062, 0.046], [0.07, 0.05], [0.064, -0.03], [0.04, -0.05], [-0.042, -0.048], [-0.062, -0.022]],
  round: Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2) * 0.058, Math.sin((i / 12) * Math.PI * 2) * 0.056]),
  square: [[-0.062, 0.041], [0.066, 0.043], [0.064, -0.041], [-0.06, -0.042]],
};
// 닫힌 곡선을 n 점으로 고르게 + 반시계 방향으로
const CORNER = { wayfarer: 0.016, square: 0.014 }; // 이 모양들은 곧은 변 + 둥근 모서리
function ring2(k, n = 64) {
  if (CORNER[k]) {
    const P = OUTLINE[k].map(([x, y]) => new THREE.Vector2(x, y)), out = [];
    P.forEach((c, i) => {
      const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], r = CORNER[k];
      const p1 = c.clone().add(a.clone().sub(c).setLength(r)), p2 = c.clone().add(b.clone().sub(c).setLength(r));
      for (let j = 0; j <= 6; j++) { const t = j / 6, u = 1 - t; out.push(new THREE.Vector2(u * u * p1.x + 2 * u * t * c.x + t * t * p2.x, u * u * p1.y + 2 * u * t * c.y + t * t * p2.y)); }
      const nx = P[(i + 1) % P.length], q2 = nx.clone().add(c.clone().sub(nx).setLength(r)); // 변 가운데 점 몇 개(테 두께를 고르게)
      for (let j = 1; j < 4; j++) out.push(p2.clone().lerp(q2, j / 4));
    });
    if (THREE.ShapeUtils.isClockWise(out)) out.reverse();
    return out;
  }
  const c = new THREE.CatmullRomCurve3(OUTLINE[k].map(([x, y]) => V(x, y, 0)), true, 'centripetal');
  const p = c.getSpacedPoints(n).slice(0, n).map((v) => new THREE.Vector2(v.x, v.y));
  if (THREE.ShapeUtils.isClockWise(p)) p.reverse();
  return p;
}
// 점마다 바깥으로 t(점의 y 에 따라) 만큼 민 곡선
function offset(p, t) {
  const n = p.length;
  return p.map((q, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
    const d = typeof t === 'function' ? t(q) : t;
    return new THREE.Vector2(q.x + (ty / l) * d, q.y - (tx / l) * d); // 반시계 → 오른쪽 법선이 바깥
  });
}
const sideX = (p, sd) => p.map((q) => new THREE.Vector2(q.x * sd, q.y));
// 렌즈 자리: 눈 방향으로 머리 중심에서 D 만큼, 눈을 정면으로 보게 돌림
const EYE = V(0.075, 0.02, 0.19).normalize();
function lensFrame(sd, D) {
  const o = new THREE.Object3D();
  o.position.set(EYE.x * sd * D, EYE.y * D + 0.004, EYE.z * D);
  o.rotation.set(-0.06, sd * Math.atan2(EYE.x, EYE.z) * 1.05, 0);
  o.updateMatrix();
  return o;
}
const at = (o, x, y, z) => V(x, y, z).applyMatrix4(o.matrix);
const tube = (pts, r, closed = false, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), seg, r, 8, closed);

let tortTex = null;
function tortoise() {
  if (tortTex) return tortTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#4a2a10'; g.fillRect(0, 0, 64, 64);
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) { g.fillStyle = ['#a8682a', '#c98a3c', '#2a160a', '#7a4618'][i % 4]; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(R() * 64, R() * 64, 2 + R() * 6, 1.5 + R() * 4, R() * 3, 0, Math.PI * 2); g.fill(); }
  tortTex = new THREE.CanvasTexture(c); tortTex.wrapS = tortTex.wrapT = THREE.RepeatWrapping; tortTex.repeat.set(24, 24); tortTex.colorSpace = THREE.SRGBColorSpace;
  return tortTex;
}
function frameMat(ci, metalLook) {
  const metal = EYE_METAL[ci];
  const m = new THREE.MeshPhysicalMaterial({ color: ci === 1 ? '#ffffff' : EYE_COLORS[ci], metalness: metal ? 1 : metalLook ? 0.35 : 0, roughness: metal ? 0.22 : 0.3, clearcoat: metal ? 0 : 1, clearcoatRoughness: 0.12 });
  if (ci === 1) m.map = tortoise();
  return m;
}

// 안경 부품(머리 그룹에 붙임)
export function eyewearMeshes(ew, ci) {
  const k = EYEWEAR[ew]?.k, out = [];
  if (!k || k === 'none') return out;
  if (k === 'sheep') return sheepTowel();
  const sun = k === 'aviator' || k === 'wayfarer', metalRim = k === 'aviator';
  const fm = frameMat(ci, metalRim);
  const lm = sun
    ? new THREE.MeshPhysicalMaterial({ color: k === 'aviator' ? '#2f3a2c' : '#141414', metalness: 0.55, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, vertexColors: true, side: THREE.DoubleSide })
    : new THREE.MeshPhysicalMaterial({ color: '#e6f1ff', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, side: THREE.DoubleSide });
  const D = sun ? 0.227 : 0.229;
  const thick = { wayfarer: (q) => 0.006 + 0.009 * ss(-0.01, 0.04, q.y), round: 0.0065, square: 0.0075 }[k];
  for (const sd of [-1, 1]) {
    const o = lensFrame(sd, D), base = ring2(k), p = sideX(base, sd);
    if (THREE.ShapeUtils.isClockWise(p)) p.reverse();
    // 렌즈: 가장자리를 테 속으로 조금 넣고, 가운데가 살짝 볼록. 선글라스는 위가 더 어둡게(그라데이션)
    const lens = keep(`lens:${k}:${sd}`, () => {
      const g = new THREE.ShapeGeometry(new THREE.Shape(offset(p, 0.0015)), 1), pos = g.attributes.position, col = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, 0.004 - 0.9 * (x * x + y * y));
        const t = sun ? 0.55 + 0.45 * ss(0.045, -0.05, y) : 1; col.push(t, t, t);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
    });
    const lo = mesh(lens, lm); lo.position.copy(o.position); lo.rotation.copy(o.rotation); out.push(lo);
    // 테
    const rim = keep(`rim:${k}:${sd}`, () => {
      if (metalRim) return tube(p.map((q) => V(q.x, q.y, 0.002)), 0.0032, true, 80);
      const sh = new THREE.Shape(offset(p, thick)); sh.holes.push(new THREE.Path(p.slice().reverse()));
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0018, bevelSegments: 2, curveSegments: 4 });
      g.translate(0, 0, -0.003); return g;
    });
    const ro = mesh(rim, fm); ro.position.copy(o.position); ro.rotation.copy(o.rotation); out.push(ro);
    // 경첩 쪽 끝(엔드피스) → 다리(관자놀이를 따라 뒤로, 끝은 아래로 휘어 귀 뒤)
    const ox = Math.max(...base.map((q) => q.x)) + (metalRim ? 0.002 : typeof thick === 'number' ? thick : 0.012);
    const hy = metalRim ? 0.03 : 0.028;
    const e0 = at(o, sd * ox, hy, 0), e1 = at(o, sd * (ox + 0.006), hy, -0.014);
    const temple = keep(`tmp:${k}:${sd}`, () => tube([e0, e1, V(sd * 0.172, 0.04, 0.132), V(sd * 0.21, 0.041, 0.045), V(sd * 0.212, 0.016, -0.03), V(sd * 0.198, -0.012, -0.078)], metalRim ? 0.0026 : 0.0042, false, 28));
    out.push(mesh(temple, fm));
    if (metalRim) { // 다리 끝 고무(어둡게)
      out.push(mesh(keep(`tip:${sd}`, () => tube([V(sd * 0.212, 0.016, -0.03), V(sd * 0.198, -0.012, -0.078)], 0.0038, false, 8)), new THREE.MeshStandardMaterial({ color: '#1d1d1d', roughness: 0.5 })));
      // 코받침
      const pad = mesh(keep('pad', () => new THREE.SphereGeometry(0.007, 10, 8).scale(0.6, 1, 0.4)), new THREE.MeshPhysicalMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.7, roughness: 0.1 }));
      pad.position.copy(at(o, sd * -0.046, -0.02, -0.014)); out.push(pad);
    } else {
      const hb = mesh(keep(`hinge:${k}`, () => new THREE.BoxGeometry(0.012, 0.014, 0.016)), fm); hb.position.copy(at(o, sd * (ox - 0.002), hy, -0.004)); hb.rotation.copy(o.rotation); out.push(hb);
    }
  }
  // 코다리(브리지)
  const L = lensFrame(-1, D), R = lensFrame(1, D);
  const inner = (o, sd, y) => at(o, sd * -0.06, y, 0);
  if (k === 'aviator') {
    out.push(mesh(keep('br:av1', () => tube([inner(L, -1, 0.04), V(0, 0.046, D + 0.005), inner(R, 1, 0.04)], 0.0028)), fm)); // 위 일자 바
    out.push(mesh(keep('br:av2', () => tube([inner(L, -1, 0.008), V(-0.012, 0.022, D + 0.006), V(0.012, 0.022, D + 0.006), inner(R, 1, 0.008)], 0.0028)), fm)); // 아래 아치
  } else if (k === 'wayfarer') {
    out.push(mesh(keep('br:wf', () => tube([inner(L, -1, 0.026), V(0, 0.03, D + 0.004), inner(R, 1, 0.026)], 0.0065)), fm));
  } else {
    // 키홀 브리지(가운데가 살짝 솟은 아치)
    out.push(mesh(keep('br:' + k, () => tube([inner(L, -1, 0.006), V(-0.014, 0.02, D + 0.003), V(0.014, 0.02, D + 0.003), inner(R, 1, 0.006)], 0.0045)), fm));
  }
  return out;
}

// ── 목걸이 ── 목 둘레만: 머리 아래로는 앞 가운데 좁고 깊은 U 자만 보인다. 사슬 고리를 하나하나
export const CHAINS = [{ k: 'none', n: '없음' }, { k: 'thin', n: '얇은 체인' }, { k: 'thick', n: '굵은 체인' }];
// 고리 모양: 얇은 = 앵커 체인(고리가 90° 씩 엇갈림), 굵은 = 쿠반 체인(납작한 고리가 비스듬히 촘촘히 맞물림)
function chainGeo(kind, off) {
  const thick = kind === 'thick';
  // 둘레 각 th(0 = 앞) → 점. 목 둘레 고리는 머리 속(y 0.45, 머리 아랫면보다 위)에 숨기고, 앞 가운데 ±TH0 에서만
  // 머리 아래로 좁고 깊은 U 자가 내려온다: 다리는 거의 세로, 바닥은 둥글게
  const TH0 = 0.66, DIP = 0.06, Y0 = 0.452, ex = thick ? 0.004 : 0.002;
  const P = (th) => {
    th = Math.atan2(Math.sin(th), Math.cos(th));
    const u = Math.abs(th) < TH0 ? th / TH0 : 1, y = Y0 - DIP * Math.sqrt(Math.max(0, 1 - u * u)); // 완만한 반원
    // 고리(머리 속)는 옷 두께와 상관없이 작게(r 0.088), 머리 아래로 내려오면 옷 겉면에 붙는다
    const r = 0.088 + (rAt(Math.min(y, 0.44)) + off + ex - 0.088) * ss(Y0 - 0.002, Y0 - 0.022, y);
    return V(r * Math.sin(th), y, r * Math.cos(th));
  };
  const N = 2400, pts = Array.from({ length: N }, (_, i) => P((i / N) * Math.PI * 2));
  let len = 0; const acc = [0];
  for (let i = 1; i <= N; i++) { len += pts[i % N].distanceTo(pts[i - 1]); acc.push(len); }
  const step = thick ? 0.0098 : 0.0062, n = Math.round(len / step), parts = [];
  const link = thick ? new THREE.TorusGeometry(0.0072, 0.0029, 6, 14).scale(1.4, 1, 0.55) : new THREE.TorusGeometry(0.0034, 0.0011, 5, 10).scale(1.55, 1, 1);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * len; while (acc[j + 1] < s) j++;
    const u = (s - acc[j]) / (acc[j + 1] - acc[j]), p = pts[j].clone().lerp(pts[(j + 1) % N], u);
    const T = pts[(j + 1) % N].clone().sub(pts[j]).normalize();
    const out = V(p.x, 0, p.z).normalize().add(V(0, 0.35, 0)).normalize(); // 몸 바깥(살짝 위로 기운 몸통 면)
    const B = new THREE.Vector3().crossVectors(out, T).normalize(), Nn = new THREE.Vector3().crossVectors(T, B);
    const m = new THREE.Matrix4().makeBasis(T, B, Nn);
    if (thick) m.multiply(new THREE.Matrix4().makeRotationX((i % 2 ? 1 : -1) * 0.5));
    else if (i % 2) m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    m.setPosition(p.addScaledVector(Nn, thick ? 0.002 : 0.001));
    parts.push(link.clone().applyMatrix4(m));
  }
  const g = mergeGeometries(parts); g.computeBoundingSphere(); return g;
}
const GOLD = () => new THREE.MeshStandardMaterial({ color: '#E7B53F', roughness: 0.2, metalness: 1 });
// off: 입은 옷 두께(몸통 겉에서)
export function chainMeshes(ch, off) {
  const k = CHAINS[ch]?.k; if (!k || k === 'none') return [];
  return [mesh(keep(`chain:${k}:${off.toFixed(3)}`, () => chainGeo(k, off)), GOLD())];
}

// ── 시계 ── (왼손 손목) 디지털·아날로그, 철(스틸)·금, 가죽·금속 줄. 캐릭터 비율에 맞게 큼직하고 단순하게
export const WATCHES = [{ k: 'none', n: '없음' }, { k: 'digital', n: '디지털' }, { k: 'analog', n: '아날로그' }];
export const WMETALS = [{ k: 'steel', n: '철' }, { k: 'gold', n: '금' }];
export const WBANDS = [{ k: 'leather', n: '가죽' }, { k: 'metal', n: '금속' }];
let lcdTex = null;
function lcd() { // 디지털 화면: 회녹색 액정에 7세그먼트 느낌 숫자
  if (lcdTex) return lcdTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 80;
  const g = c.getContext('2d'); g.fillStyle = '#a7b49a'; g.fillRect(0, 0, 128, 80);
  g.fillStyle = '#1d231b'; g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('10:08', 64, 46);
  g.font = 'bold 13px monospace'; g.fillText('SU  12-13', 64, 14);
  lcdTex = new THREE.CanvasTexture(c); lcdTex.colorSpace = THREE.SRGBColorSpace; return lcdTex;
}
const roundRect = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
// 손목 고리 축은 z, 시계 얼굴은 -x 쪽(바깥)을 본다. r = 줄 안쪽 반지름
export function watchGroup(wt, wm, wb, r = 0.056) {
  const k = WATCHES[wt]?.k; if (!k || k === 'none') return null;
  const gold = wm === 1, metalC = gold ? '#E2B13C' : '#C9CDD3';
  const metal = new THREE.MeshStandardMaterial({ color: metalC, roughness: 0.22, metalness: 1 });
  const w = new THREE.Group(), W = k === 'digital' ? 0.034 : 0.03; // 줄 폭
  // 줄
  if (wb === 0) {
    const strap = new THREE.MeshStandardMaterial({ color: k === 'digital' ? '#1c1c1c' : '#5b3a24', roughness: 0.75 });
    w.add(mesh(keep(`strap:${W}:${r}`, () => { const s = new THREE.Shape(); s.absarc(0, 0, r + 0.007, 0, Math.PI * 2); s.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true)); const g = new THREE.ExtrudeGeometry(s, { depth: W - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 40 }); g.translate(0, 0, -(W - 0.004) / 2); return g; }), strap));
    if (k === 'analog') for (const z of [-1, 1]) { // 박음질
      const st = mesh(keep(`stitch:${W}:${r}`, () => new THREE.TorusGeometry(r + 0.0092, 0.0007, 4, 60)), new THREE.MeshStandardMaterial({ color: '#d8c7a6', roughness: 0.8 }));
      st.position.z = z * (W / 2 - 0.004); w.add(st);
    }
  } else {
    // 금속 줄: 마디마다 가운데(광택)·양옆 세 조각
    w.add(mesh(keep(`brace:${W}:${r}`, () => {
      const parts = [], n = 34;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (const [z, wz, rr] of [[-W * 0.34, W * 0.3, 0.0046], [0, W * 0.34, 0.0052], [W * 0.34, W * 0.3, 0.0046]]) {
          const b = new THREE.CylinderGeometry(rr, rr, wz, 10).rotateX(Math.PI / 2).scale(0.8, 1, 1).translate(r + 0.0045, 0, z);
          b.rotateZ(a); parts.push(b);
        }
      }
      const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
    }), metal));
  }
  // 몸체(얼굴 틀): +y 가 얼굴 방향인 틀을 만들어 -x 로 돌린다
  const face = new THREE.Group(); face.rotation.z = Math.PI / 2; face.position.x = -(r + 0.008); w.add(face);
  if (k === 'analog') {
    face.add(mesh(keep('wcase', () => new THREE.CylinderGeometry(0.031, 0.032, 0.012, 32).translate(0, 0.004, 0)), metal));
    const bz = mesh(keep('wbezel', () => new THREE.TorusGeometry(0.0285, 0.0042, 8, 36)), metal); bz.rotation.x = Math.PI / 2; bz.position.y = 0.0105; face.add(bz);
    for (const s of [-1, 1]) { const lug = mesh(keep('wlug', () => new THREE.BoxGeometry(0.012, 0.008, 0.022)), metal); lug.position.set(s * 0.028, 0.002, 0); face.add(lug); }
    const crown = mesh(keep('wcrown', () => new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 10)), metal); crown.rotation.x = Math.PI / 2; crown.position.set(0, 0.004, 0.0335); face.add(crown);
    const dial = mesh(keep('wdial', () => new THREE.CircleGeometry(0.0245, 32)), new THREE.MeshStandardMaterial({ color: gold ? '#d9c48e' : '#151a22', roughness: 0.35, metalness: 0.2 }));
    dial.rotation.x = -Math.PI / 2; dial.position.y = 0.0102; face.add(dial);
    const mk = new THREE.MeshStandardMaterial({ color: gold ? '#7a5a14' : '#f4f4f4', roughness: 0.3, metalness: gold ? 0.8 : 0 });
    face.add(mesh(keep('wmarks', () => mergeGeometries(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, b = new THREE.BoxGeometry(i % 3 ? 0.0024 : 0.0034, 0.0012, i % 3 ? 0.005 : 0.007).translate(0, 0.0112, 0.0185); b.rotateY(a); return b; }))), mk));
    const hand = (len, wd, ang, y) => { const h = mesh(keep(`whand:${len}:${wd}`, () => new THREE.BoxGeometry(wd, 0.0012, len).translate(0, 0, len / 2 - 0.002)), mk); h.rotation.y = ang; h.position.y = y; face.add(h); };
    hand(0.013, 0.0032, 2.6, 0.0122); hand(0.019, 0.0022, 0.5, 0.0132); // 10:10 쯤
  } else {
    // 디지털: 둥근 네모 몸체(금속) + 검은 판 + 액정, 옆 버튼 넷
    face.add(mesh(keep('dcase', () => { const g = new THREE.ExtrudeGeometry(roundRect(0.05, 0.044, 0.008), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); return g; }), metal));
    const plate = mesh(keep('dplate', () => new THREE.PlaneGeometry(0.042, 0.034)), new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4 })); plate.rotation.x = -Math.PI / 2; plate.position.y = 0.0112; face.add(plate);
    const scr = mesh(keep('dscr', () => new THREE.PlaneGeometry(0.032, 0.02)), new THREE.MeshStandardMaterial({ map: lcd(), roughness: 0.25 })); scr.rotation.set(-Math.PI / 2, 0, Math.PI / 2); scr.position.y = 0.0114; face.add(scr);
    for (const [x, z] of [[-0.012, 1], [0.012, 1], [-0.012, -1], [0.012, -1]]) { const b = mesh(keep('dbtn', () => new THREE.CylinderGeometry(0.0028, 0.0028, 0.005, 8)), metal); b.rotation.x = Math.PI / 2; b.position.set(x, 0.004, z * 0.0275); face.add(b); }
  }
  return w;
}

// 양머리 수건(찜질방): 머리를 감싼 수건 띠 + 정수리 덮개 + 양옆에 돌돌 만 수건 두 개(양 귀)
let terryTex = null;
function terry() {
  if (terryTex) return terryTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#f7f5ee'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) { const v = 205 + Math.random() * 50 | 0; x.fillStyle = `rgb(${v},${v},${v - 6})`; x.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4); }
  for (let y = 0; y < 128; y += 16) { x.fillStyle = 'rgba(170,160,140,.35)'; x.fillRect(0, y, 128, 1.5); }
  terryTex = new THREE.CanvasTexture(c); terryTex.wrapS = terryTex.wrapT = THREE.RepeatWrapping; terryTex.repeat.set(3, 3); terryTex.colorSpace = THREE.SRGBColorSpace; return terryTex;
}
function sheepTowel() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', map: terry(), roughness: 1 }), out = [];
  // 이마·뒤통수를 감싸는 접힌 띠(두 겹) + 정수리를 덮는 수건
  const band = mesh(keep('sh:band', () => new THREE.TorusGeometry(0.214, 0.042, 10, 36)), m); band.rotation.x = Math.PI / 2 - 0.2; band.position.set(0, 0.085, -0.012); band.scale.set(1, 1, 1.35); out.push(band);
  const band2 = mesh(keep('sh:band2', () => new THREE.TorusGeometry(0.205, 0.03, 8, 36)), m); band2.rotation.x = Math.PI / 2 - 0.2; band2.position.set(0, 0.13, -0.02); out.push(band2);
  const cap = mesh(keep('sh:cap', () => new THREE.SphereGeometry(0.226, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42)), m); cap.position.set(0, 0.03, -0.014); cap.scale.set(1.02, 0.97, 1.04); out.push(cap);
  // 양옆 돌돌 만 수건 끝(양 뿔처럼 옆을 보는 소용돌이): 나선 관을 옆으로 납작하게 + 가운데 심
  const spiral = () => {
    const pts = [], T = 2.6 * Math.PI * 2, N = 90;
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * T, r = 0.02 + t * 0.072; pts.push(new THREE.Vector3(0, Math.sin(a) * r, Math.cos(a) * r)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.026, 10, false); g.scale(2.1, 1, 1); return g;
  };
  for (const sd of [-1, 1]) {
    const roll = mesh(keep('sh:spiral', spiral), m); roll.position.set(sd * 0.262, 0.125, -0.02); roll.rotation.set(0, 0, sd * 0.32); out.push(roll);
    const core = mesh(keep('sh:core2', () => new THREE.CylinderGeometry(0.03, 0.03, 0.1, 14)), m); core.position.copy(roll.position); core.rotation.set(0, 0, Math.PI / 2 + sd * 0.32); out.push(core);
  }
  for (const o of out) o.geometry.userData.shared = true;
  return out;
}
