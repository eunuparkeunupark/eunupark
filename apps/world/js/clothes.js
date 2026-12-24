// 옷(상의·외투)을 거리 함수(js/sdf.js)로 짜서 매끈한 한 덩어리 메시로 만든다. look.js 의 dress 가 붙인다.
// 어깨 이음새: 몸통 옷에는 팔 회전축(±0.11, 0.4)을 중심으로 한 어깨 공이 부드럽게 붙어 있고, 소매(팔 그룹)는 같은 회전축에서
// 그 공 안쪽부터 시작하는 원뿔이라 팔을 어떻게 돌려도 소매가 어깨에서 끊기지 않고 자연스럽게 나온다.
// 시보리(밑단·소맷부리·목둘레)·안감·주머니 테두리는 정점 색(tint)으로 어둡게, 니트는 재질 셰이더의 결(knit)로.
// 좌표는 Folk 기준(avatar.js 가 2배): 몸통 원기둥 y 0.06~0.44(반지름 0.16→0.1), 머리 중심 y 0.62·r 0.21, 손 = 팔 회전축 + (±0.035, -0.15, 0.07).
import * as THREE from 'three';
import { len3, smin, smax, ss, mesh } from './sdf.js';
import { cachedGeo } from './geocache.js';

export const rAt = (y) => 0.16 - ((y - 0.06) / 0.38) * 0.06; // 몸통 반지름(높이 y)
const PX = 0.11, PY = 0.4; // 팔 회전축
const HAND = new THREE.Vector3(0.035, -0.15, 0.07); // 오른팔(왼팔은 x 반대)
const H = 0.0065; // 메시 칸 크기
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── 도형 ──
// 몸통 옷: 반지름 prof(y), 밑단 hem 에서 평평하게 끊고 top 위는 둥근 지붕(머리 속). zk < 1 이면 앞뒤로 조금 넓게
// 허리를 덮는 옷(밑단이 허리띠보다 아래)은 밑단 바로 위 고리만 바지·치마 바깥까지 살짝 벌려 바지가 뚫고 나오지 않게(덮인 바지는 그 위로 안쪽으로 줄어듦, PANTS 의 cover)
export const PANTS_ENV = (y) => rAt(Math.max(0.06, y)) + 0.021 + 0.022 * ss(0.185, 0.06, y);
const SKIRT_R = (y) => rAt(0.2) + 0.006 + (0.205 - rAt(0.2) - 0.006) * Math.min(1, Math.max(0, (0.2 - y) / 0.155));
export const UNDER_ENV = (y) => Math.max(PANTS_ENV(y), SKIRT_R(y)) + 0.003;
function body(prof0, hem, top = 0.43) {
  const prof = hem < 0.18 ? (y) => { const p = prof0(y); const w = ss(hem + 0.014, hem + 0.004, y); return w > 0 ? Math.max(p, p + (UNDER_ENV(y) - p) * w) : p; } : prof0;
  const rTop = prof(top);
  return (x, y, z) => {
    const rad = Math.hypot(x, z);
    if (y > top) return Math.hypot(rad, (y - top) * 1.5) - rTop;
    return Math.max(rad - prof(Math.max(y, hem)), hem - y);
  };
}
const shoulders = (rs) => (x, y, z) => len3(Math.abs(x) - PX, y - PY, z) - rs;
// 몸통 옷 겉면에 덧댄 것(주머니·라펠·앞섶): 범위 inside(x,y,z) ≤ 0 에서 겉면을 off + th 만큼 도톰하게(속은 꽉 차서 얇은 판처럼 구멍이 나지 않음)
const plate = (prof, off, th, inside) => (x, y, z) => Math.max(Math.hypot(x, z) - prof(y) - off - th, inside(x, y, z));
// 높이 y 의 앞(+z) 가운데에서 잰 몸통 둘레 거리(주머니 자리 정하기)
const arcX = (x, z) => Math.atan2(x, z) * Math.hypot(x, z);

// 소매(팔 그룹 기준, 원점 = 회전축): frac 만큼 손 쪽으로, 굵기 r0 → r1. puffs 있으면 마디마다 부풀어(패딩)
function sleeveSDF(side, frac, r0, r1, o = {}) {
  const d = HAND.clone().setX(HAND.x * side), L = d.length() * frac, u = d.clone().normalize();
  const end = u.clone().multiplyScalar(L), cuffL = o.cuff ?? 0;
  return {
    L, u,
    f: (x, y, z) => {
      const t = clamp(x * u.x + y * u.y + z * u.z, 0, L), px = x - u.x * t, py = y - u.y * t, pz = z - u.z * t, k = t / L;
      let r = r0 + (r1 - r0) * k;
      if (o.puffs) r += o.puffs * Math.pow(Math.abs(Math.sin((k * o.n + 0.5) * Math.PI)), 0.7) - o.puffs * 0.5;
      if (cuffL && t > L - cuffL) r = o.cuffR ?? r * 0.92; // 시보리는 조금 좁게
      let dd = Math.hypot(px, py, pz) - r;
      const e = (x - end.x) * u.x + (y - end.y) * u.y + (z - end.z) * u.z; // 끝 단면은 평평하게
      dd = Math.max(dd, e);
      return dd;
    },
    end,
    box: [Math.min(0, end.x) - 0.09, Math.min(0, end.y) - 0.09, Math.min(0, end.z) - 0.09, Math.max(0, end.x) + 0.09, Math.max(0, end.y) + 0.09, Math.max(0, end.z) + 0.09],
    // 손목 시보리 가까이(0..1)
    cuffK: (x, y, z) => cuffL ? ss(L - cuffL - 0.004, L - cuffL + 0.002, x * u.x + y * u.y + z * u.z) : 0,
  };
}

// ── 니트·립 결 셰이더(정점 위치로 만든 높이 → 화면 미분으로 법선을 흔듦) ──
// knit 1 = 메리야스(V 코), 2 = 세로 립(골), 3 = 굵은 꽈배기 느낌(가디건), 4 = 데님 사선 능직(바지)
function fabric(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.8, metalness: 0, vertexColors: true });
  if (!o.knit) return m;
  const amt = o.amt ?? 0.0009, kind = o.knit;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKnitP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKnitP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vKnitP;
float knitH(vec3 p) {
  float a = atan(p.x, p.z), cu = a * ${kind === 3 ? '20.0' : '34.0'} / 3.14159, fu = fract(cu), y = p.y * ${kind === 3 ? '150.0' : '210.0'};
  ${kind === 2 ? 'return pow(abs(sin(cu * 3.14159)), 0.6);' : kind === 4 ? 'return 0.5 + 0.5 * sin((cu * 1.6 + y * 1.4) * 3.14159);' : 'float v = fract(y + abs(fu - 0.5) * 1.2); return sin(fu * 3.14159) * (0.55 + 0.45 * sin(v * 3.14159));'}
}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  float kh = knitH(vKnitP) * ${amt.toFixed(5)};
  vec3 R1 = cross(sy, normal), R2 = cross(normal, sx);
  float det = dot(sx, R1) * faceDirection;
  vec3 gr = sign(det) * (dFdx(kh) * R1 + dFdy(kh) * R2);
  normal = normalize(abs(det) * normal - gr);
}`);
  };
  m.customProgramCacheKey = () => 'knit' + kind + amt;
  return m;
}

// ── 만든 기하는 한 번만(사람이 많아도 같이 쓴다) ──
const GEO = new Map();
const keep = (k, make) => { let g = GEO.get(k); if (!g) { g = cachedGeo('c:' + k, make); // 다음 방문엔 브라우저 저장본(geocache.js)
 g.userData.shared = true; GEO.set(k, g); } return g; };
const BOX = [-0.25, 0.0, -0.24, 0.25, 0.56, 0.24];

// ── 상의 ──
// 공용 몸통: 여유 e, 밑단 hem, 어깨 공 rs. 허리 아래로 가며 아주 살짝 주름(옷감 느낌)
const fold = (y, x) => 0.0011 * Math.sin(y * 150 + Math.sin(x * 30) * 2) * ss(0.36, 0.22, y);
function topBody(e, hem, rs, extra) {
  const prof = (y) => rAt(Math.max(0.06, y)) + e;
  const b = body(prof, hem), sh = shoulders(rs);
  return { prof, f: (x, y, z) => { let d = smin(b(x, y, z), sh(x, y, z), 0.045) + fold(y, x); if (extra) d = extra(d, x, y, z); return d; } };
}
// 밑단·목둘레 시보리 어둡게
const hemTint = (hem, band, k = 0.84) => (y) => (y < hem + band ? k : 1);

const TOP = {
  tee: () => {
    const { f } = topBody(0.006, 0.19, 0.057);
    return mesh(f, BOX, H, { ring: 0, ao: 0.8, tint: (x, y) => hemTint(0.19, 0.014, 0.88)(y) });
  },
  // 난닝(민소매): 깊게 판 둥근 목·진동(팔 구멍), 둘레에 바이어스 테두리(조금 도톰하고 어둡게), 세로 골
  tank: () => {
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.005;
    const b = body(prof, 0.19);
    const neckF = (x, y, z) => len3(x / 0.072, (y - 0.47) / 0.085, (z - 0.11) / 0.1) - 1; // 앞 목 파임
    const neckB = (x, y, z) => len3(x / 0.068, (y - 0.475) / 0.06, (z + 0.11) / 0.1) - 1;
    const arm = (x, y, z) => len3((Math.abs(x) - 0.128) / 0.05, (y - 0.445) / 0.085, z / 0.085) - 1;
    const cut = (x, y, z) => Math.min(neckF(x, y, z) * 0.06, neckB(x, y, z) * 0.06, arm(x, y, z) * 0.05);
    const f = (x, y, z) => { const d = smax(b(x, y, z) + fold(y, x), -cut(x, y, z), 0.006); return smin(d, Math.max(Math.abs(cut(x, y, z)) - 0.004, b(x, y, z) - 0.003), 0.003); };
    return mesh(f, BOX, H * 0.9, { ring: 0, ao: 0.7, tint: (x, y, z) => (Math.abs(cut(x, y, z)) < 0.007 ? 0.86 : 1) * hemTint(0.19, 0.012, 0.9)(y) });
  },
  hoodie: () => {
    const hem = 0.165;
    const pocketIn = (x, y, z) => Math.max(Math.abs(arcX(x, z)) - (0.062 + (0.3 - y) * 0.25), Math.abs(y - 0.255) - 0.045, -z);
    const extra = (d, x, y, z) => {
      // 밑단 시보리(도톰), 캥거루 주머니, 등 뒤 모자(접혀 쌓인 두 겹 + 안쪽 오목)
      d = smin(d, Math.max(Math.abs(y - (hem + 0.018)) - 0.016, Math.hypot(x, z) - rAt(hem + 0.016) - 0.0115), 0.004);
      d = smin(d, plate((yy) => rAt(yy) + 0.008, 0.002, 0.005, pocketIn)(x, y, z), 0.003);
      const hoodO = len3(x / 0.135, (y - 0.47) / 0.085, (z + 0.12) / 0.085) - 1, hoodI = len3(x / 0.1, (y - 0.5) / 0.07, (z + 0.095) / 0.07) - 1;
      const roll = len3(x / 0.125, (y - 0.455) / 0.035, (z + 0.03) / 0.12) - 1; // 목 둘레 말린 모자 테두리
      return smin(d, Math.min(smax(hoodO * 0.08, -hoodI * 0.07, 0.01), roll * 0.035), 0.02);
    };
    const { f } = topBody(0.008, hem, 0.06, extra);
    const pocketEdge = (x, y, z) => { if (z <= 0) return 0; const p = pocketIn(x, y, z); return Math.exp(-(((p + 0.004) / 0.004) ** 2)); };
    return mesh(f, BOX, H, { ring: 0, ao: 0.9, tint: (x, y, z) => (y < hem + 0.034 ? 0.86 : 1) * (1 - 0.14 * pocketEdge(x, y, z)) * (y > 0.43 && z < -0.05 ? 0.82 : 1) });
  },
  shirt: () => {
    const { f } = topBody(0.006, 0.19, 0.056);
    return mesh(f, BOX, H, { ring: 0, ao: 0.8 });
  },
  // 맨투맨: 넉넉한 몸통, 도톰한 밑단 시보리, 둥근 목 시보리(목둘레 고리)
  sweat: () => {
    const hem = 0.165;
    const extra = (d, x, y, z) => {
      d = smin(d, Math.max(Math.abs(y - (hem + 0.017)) - 0.016, Math.hypot(x, z) - rAt(hem + 0.016) - 0.0125), 0.004);
      return smin(d, Math.max(Math.abs(Math.hypot(x / 1.04, z) - 0.112) - 0.011, Math.abs(y - 0.438) - 0.017), 0.01);
    };
    const { f } = topBody(0.009, hem, 0.06, extra);
    return mesh(f, BOX, H, { ring: 0, ao: 0.9, tint: (x, y, z) => (y < hem + 0.034 ? 0.87 : 1) * (y > 0.42 && Math.hypot(x, z) < 0.126 ? 0.87 : 1) });
  },
  // 니트 터틀넥: 목을 덮고 한 번 접힌 높은 목(접힌 끝이 도톰), 골지 결
  turtle: () => {
    const hem = 0.175;
    const extra = (d, x, y, z) => {
      const r = Math.hypot(x / 1.03, z);
      const neck = Math.max(Math.abs(r - 0.112) - 0.016, Math.abs(y - 0.455) - 0.04);
      const fold = Math.max(Math.abs(r - 0.13) - 0.009, Math.abs(y - 0.452) - 0.02);
      d = smin(d, Math.max(Math.abs(y - (hem + 0.015)) - 0.014, Math.hypot(x, z) - rAt(hem + 0.014) - 0.011), 0.004);
      return smin(smin(d, neck, 0.02), fold, 0.008);
    };
    const { f } = topBody(0.008, hem, 0.058, extra);
    return mesh(f, BOX, H, { ring: 0, ao: 1, tint: (x, y, z) => (y < hem + 0.03 ? 0.88 : 1) * (y > 0.43 && y < 0.436 && Math.hypot(x, z) > 0.125 ? 0.78 : 1) });
  },
  // 폴로: 티셔츠 몸통 + 시보리 밑단(깃·단추 단은 look.js)
  polo: () => {
    const { f } = topBody(0.007, 0.185, 0.057);
    return mesh(f, BOX, H, { ring: 0, ao: 0.8, tint: (x, y) => hemTint(0.185, 0.012, 0.88)(y) });
  },
};
// 소매: [길이 비율, 굵기 어깨→끝, 시보리 길이]
const SLEEVE = { tee: [0.42, 0.054, 0.05, 0.012], hoodie: [0.8, 0.057, 0.047, 0.022], shirt: [0.8, 0.053, 0.044, 0.014], sweat: [0.8, 0.058, 0.047, 0.022], turtle: [0.82, 0.056, 0.045, 0.026], polo: [0.4, 0.054, 0.049, 0.012] };
export const LONG_TOPS = ['hoodie', 'shirt', 'sweat', 'turtle']; // 1인칭 손목에 소매

// 상의 부품 [[부모, Mesh]] (부모: 'body' | 'armL' | 'armR')
export function topMeshes(k, color) {
  const out = [];
  if (!TOP[k]) return out;
  const knit = k === 'hoodie' || k === 'sweat' ? { knit: 1, amt: 0.0008, r: 0.9 } : k === 'tank' ? { knit: 2, amt: 0.0006, r: 0.8 } : k === 'turtle' ? { knit: 2, amt: 0.0012, r: 0.95 } : k === 'polo' ? { knit: 1, amt: 0.0004, r: 0.82 } : { r: 0.78 };
  out.push(['body', new THREE.Mesh(keep('top:' + k, TOP[k]), fabric(color, knit))]);
  const s = SLEEVE[k];
  if (s) for (const [side, p] of [[-1, 'armL'], [1, 'armR']]) {
    const g = keep(`slv:${k}:${side}`, () => { const S = sleeveSDF(side, s[0], s[1] - 0.004, s[2], { cuff: s[3] }); return mesh(S.f, S.box, H * 0.8, { ring: 0, ao: 0.6, tint: (x, y, z) => 1 - 0.13 * S.cuffK(x, y, z) }); });
    out.push([p, new THREE.Mesh(g, fabric(color, knit))]);
  }
  return out;
}

// ── 외투 ── (상의 위·하의 위에 입는다. 여유를 더 두고 어깨 공·소매도 더 굵게)
export const OUTER_DEF = { trench: 8, puffer: 0, cardigan: 6, jumper: 11, blazer: 10, denim: 1, varsity: 0 }; // 고를 때 처음 색(look.js COLORS 번호)
const OUT = {
  // 트렌치코트: 무릎까지 A 라인, 앞 V 로 열린 넓은 라펠, 더블 단추, 허리 벨트, 어깨 견장, 소맷부리 끈
  trench: () => {
    const hem = 0.03, prof = (y) => rAt(Math.max(0.06, y)) + 0.02 + 0.028 * ss(0.2, 0.03, y);
    const b = body(prof, hem), sh = shoulders(0.068);
    const vOpen = (x, y, z) => Math.max(Math.abs(x) - (y - 0.3) * 0.62, 0.3 - y, -z); // 앞 V(안이 보임)
    const lapel = (x, y, z) => { const w = (y - 0.3) * 0.62; return Math.max(Math.abs(x) - w - 0.04 * ss(0.3, 0.4, y) - 0.008, w + 0.004 - Math.abs(x) - 0.03, 0.3 - y, y - 0.445, -z); };
    const belt = (x, y, z) => Math.max(Math.abs(y - 0.2) - 0.013, Math.hypot(x, z) - prof(0.2) - 0.007);
    const ep = (x, y, z) => len3((Math.abs(x) - 0.12) / 0.05, (y - 0.462) / 0.009, z / 0.03) - 1;
    const f = (x, y, z) => {
      let d = smin(b(x, y, z), sh(x, y, z), 0.05) + fold(y, x) * 1.4;
      d = smax(d, -vOpen(x, y, z), 0.004);
      d = smin(d, plate(prof, 0.004, 0.0045, lapel)(x, y, z), 0.003);
      d = smin(d, belt(x, y, z), 0.004);
      d = Math.min(d, ep(x, y, z) * 0.009);
      return d;
    };
    return mesh(f, [-0.27, -0.01, -0.27, 0.27, 0.56, 0.27], H, { ring: 0, ao: 0.9, tint: (x, y, z) => (Math.abs(y - 0.2) < 0.014 && Math.hypot(x, z) > prof(0.2) + 0.002 ? 0.82 : 1) * (lapel(x, y, z) < 0.002 && z > 0 ? 1.06 : 1) * (vOpen(x, y, z) < 0.006 && y > 0.3 ? 0.8 : 1) });
  },
  // 패딩: 가로 칸마다 빵빵하게 부푼 누빔, 높은 스탠드 칼라, 가운데 지퍼
  puffer: () => {
    const hem = 0.15, band = 0.056;
    const puff = (y) => 0.013 * Math.pow(Math.abs(Math.sin(((y - hem) / band) * Math.PI)), 0.55);
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.02 + puff(y);
    const b = body(prof, hem), sh = shoulders(0.075);
    const collar = (x, y, z) => Math.max(Math.abs(Math.hypot(x / 1.05, z) - 0.1) - 0.016, Math.abs(y - 0.45) - 0.045);
    const f = (x, y, z) => smin(smin(b(x, y, z), sh(x, y, z), 0.05), collar(x, y, z), 0.02);
    return mesh(f, [-0.27, 0.1, -0.27, 0.27, 0.56, 0.27], H, { ring: 0.12, ao: 1.2, tint: (x, y, z) => (z > 0 && Math.abs(x) < 0.0045 ? 0.3 : 1) * (y < hem + 0.01 ? 0.85 : 1) });
  },
  // 가디건: 깊은 V 넥으로 열리고, 앞섶 시보리(단추 단)·단추 4개·덧댄 주머니 둘·밑단 시보리, 니트 결
  cardigan: () => {
    const hem = 0.115, prof = (y) => rAt(Math.max(0.06, y)) + 0.013;
    const b = body(prof, hem), sh = shoulders(0.065);
    const vw = (y) => Math.max(0, (y - 0.25) * 0.5);
    const vOpen = (x, y, z) => Math.max(Math.abs(x) - vw(y), 0.25 - y, -z);
    const band = (x, y, z) => Math.max(Math.abs(Math.abs(x) - vw(y) - 0.011) - 0.011, -z, 0.12 - y, y - 0.46);
    const pocket = (x, y, z) => Math.max(Math.abs(Math.abs(arcX(x, z)) - 0.075) - 0.034, Math.abs(y - 0.165) - 0.036, -z);
    const f = (x, y, z) => {
      let d = smin(b(x, y, z), sh(x, y, z), 0.05) + fold(y, x);
      d = smax(d, -vOpen(x, y, z), 0.003);
      d = smin(d, plate(prof, 0.003, 0.0035, band)(x, y, z), 0.002);
      d = smin(d, plate(prof, 0.004, 0.0035, pocket)(x, y, z), 0.002);
      d = smin(d, Math.max(Math.abs(y - (hem + 0.014)) - 0.014, Math.hypot(x, z) - prof(hem) - 0.004), 0.003);
      return d;
    };
    return mesh(f, [-0.27, 0.08, -0.27, 0.27, 0.56, 0.27], H, { ring: 0, ao: 0.9, tint: (x, y, z) => (band(x, y, z) < 0.001 ? 0.88 : 1) * (y < hem + 0.028 ? 0.88 : 1) * (pocket(x, y, z) < 0 && y > 0.188 ? 0.86 : 1) * (vOpen(x, y, z) < 0.005 && y > 0.25 ? 0.75 : 1) });
  },
  // 점퍼(항공 점퍼): 허리 시보리 위로 불룩, 시보리 칼라, 가운데 지퍼, 앞 사선 주머니
  jumper: () => {
    const hem = 0.165, prof = (y) => rAt(Math.max(0.06, y)) + 0.016 + 0.011 * ss(0.19, 0.25, y) * (1 - ss(0.32, 0.42, y)) - 0.006 * ss(0.2, 0.185, y);
    const b = body(prof, hem), sh = shoulders(0.07);
    const collar = (x, y, z) => Math.max(Math.abs(Math.hypot(x, z) - 0.1) - 0.012, Math.abs(y - 0.44) - 0.024);
    const slit = (x, y, z) => z > 0 && Math.abs(Math.abs(x) - 0.075 + (y - 0.24) * 0.5) < 0.004 && Math.abs(y - 0.24) < 0.035;
    const f = (x, y, z) => smin(smin(b(x, y, z), sh(x, y, z), 0.05) + fold(y, x) * 1.5, collar(x, y, z), 0.012);
    return mesh(f, [-0.27, 0.12, -0.27, 0.27, 0.56, 0.27], H, { ring: 0.08, ao: 1, tint: (x, y, z) => (z > 0 && Math.abs(x) < 0.004 ? 0.35 : 1) * (y < hem + 0.024 ? 0.8 : 1) * (y > 0.418 && Math.hypot(x, z) < 0.118 ? 0.8 : 1) * (slit(x, y, z) ? 0.6 : 1) });
  },
  // 블레이저(정장 재킷): 엉덩이 길이, 각진 어깨, 앞 V 로 열린 노치드 라펠(깃과 라펠 사이 홈), 플랩 주머니 둘, 왼 가슴 웰트, 단추 둘(작은 부품)
  blazer: () => {
    const hem = 0.095, prof = (y) => rAt(Math.max(0.06, y)) + 0.016 + 0.01 * ss(0.2, 0.1, y);
    const b = body(prof, hem), sh = shoulders(0.066);
    const w = (y) => (y - 0.205) * 0.5;
    const vOpen = (x, y, z) => Math.max(Math.abs(x) - w(y), 0.205 - y, -z);
    const notch = (x, y) => Math.max(Math.abs(y - 0.392) - 0.006, w(y) + 0.016 - Math.abs(x));
    const lapel = (x, y, z) => Math.max(Math.abs(x) - w(y) - 0.036 * ss(0.205, 0.34, y) - 0.006, w(y) - Math.abs(x) - 0.002, 0.205 - y, y - 0.44, -z, -notch(x, y));
    const flap = (x, y, z) => Math.max(Math.abs(Math.abs(arcX(x, z)) - 0.085) - 0.03, Math.abs(y - 0.142) - 0.011, -z);
    const f = (x, y, z) => {
      let d = smin(b(x, y, z), sh(x, y, z), 0.035) + fold(y, x) * 0.8;
      d = smax(d, -vOpen(x, y, z), 0.003);
      d = smin(d, plate(prof, 0.003, 0.004, lapel)(x, y, z), 0.002);
      d = smin(d, plate(prof, 0.003, 0.003, flap)(x, y, z), 0.002);
      return d;
    };
    const welt = (x, y, z) => z > 0 && x > 0 && Math.abs(arcX(x, z) - 0.075) < 0.022 && Math.abs(y - 0.335 - (arcX(x, z) - 0.075) * 0.15) < 0.0045;
    const front = (x, y, z) => z > 0 && Math.abs(x) < 0.0025 && y < 0.205; // 앞여밈 선
    return mesh(f, [-0.27, 0.07, -0.27, 0.27, 0.56, 0.27], H, { ring: 0, ao: 0.9, tint: (x, y, z) => (lapel(x, y, z) < 0.002 ? 1.05 : 1) * (vOpen(x, y, z) < 0.005 && y > 0.205 ? 0.72 : 1) * (flap(x, y, z) < 0.003 && Math.abs(y - 0.131) < 0.002 ? 0.7 : 1) * (welt(x, y, z) ? 0.8 : 1) * (front(x, y, z) ? 0.6 : 1) * (z < 0 && Math.abs(x) < 0.002 ? 0.75 : 1) });
  },
  // 데님 재킷: 허리 밴드, 깃 받침, 가운데 단추 단, 가슴 플랩 주머니 둘, 주머니에서 내려가는 세로 솔기·가슴 요크, 능직 결(깃 날개·단추는 작은 부품)
  denim: () => {
    const hem = 0.16, prof = (y) => rAt(Math.max(0.06, y)) + 0.015 + 0.004 * ss(0.19, 0.22, y);
    const b = body(prof, hem), sh = shoulders(0.066);
    const collar = (x, y, z) => Math.max(Math.abs(Math.hypot(x / 1.04, z) - 0.104) - 0.011, Math.abs(y - 0.44) - 0.022);
    const placket = (x, y, z) => Math.max(Math.abs(x) - 0.013, Math.abs(y - 0.295) - 0.13, -z);
    const pocket = (x, y, z) => Math.max(Math.abs(Math.abs(arcX(x, z)) - 0.058) - 0.027, Math.abs(y - 0.325) - 0.024, -z);
    const f = (x, y, z) => {
      let d = smin(b(x, y, z), sh(x, y, z), 0.04) + fold(y, x);
      d = smin(d, collar(x, y, z), 0.012);
      d = smin(d, plate(prof, 0.002, 0.003, placket)(x, y, z), 0.002);
      d = smin(d, plate(prof, 0.003, 0.003, pocket)(x, y, z), 0.002);
      d = smin(d, Math.max(Math.abs(y - (hem + 0.014)) - 0.013, Math.hypot(x, z) - prof(hem + 0.014) - 0.003), 0.003);
      return d;
    };
    const line = (v, wd) => Math.exp(-((v / wd) ** 2));
    const tint = (x, y, z) => {
      const ax = Math.abs(arcX(x, z));
      let k = 1;
      if (z > 0) {
        k *= 1 - 0.3 * line(Math.abs(x) - 0.013, 0.0016) * (y > hem && y < 0.425 ? 1 : 0); // 단추 단 박음질
        k *= 1 - 0.3 * line(ax - 0.058, 0.0018) * (y > hem + 0.028 && y < 0.3 ? 1 : 0); // 세로 솔기
        if (Math.abs(ax - 0.058) < 0.03) k *= 1 - 0.35 * line(y - 0.338, 0.002); // 주머니 플랩 끝
      }
      k *= 1 - 0.28 * line(y - (0.37 + Math.abs(x) * 0.15), 0.0018); // 가슴·등 요크
      if (y < hem + 0.028) k *= 0.86 + 0.1 * line(y - hem - 0.014, 0.004);
      return k;
    };
    return mesh(f, [-0.27, 0.12, -0.27, 0.27, 0.56, 0.27], H, { ring: 0, ao: 0.9, tint });
  },
  // 야구점퍼(바시티): 울 몸통에 시보리 칼라·밑단(크림 줄무늬는 작은 부품), 가운데 똑딱단추, 소매는 크림 가죽
  varsity: () => {
    const hem = 0.165, prof = (y) => rAt(Math.max(0.06, y)) + 0.017 + 0.008 * ss(0.19, 0.25, y) * (1 - ss(0.34, 0.43, y)) - 0.005 * ss(0.2, 0.185, y);
    const b = body(prof, hem), sh = shoulders(0.07);
    const collar = (x, y, z) => Math.max(Math.abs(Math.hypot(x, z) - 0.102) - 0.012, Math.abs(y - 0.44) - 0.026);
    const f = (x, y, z) => smin(smin(b(x, y, z), sh(x, y, z), 0.05) + fold(y, x) * 1.2, collar(x, y, z), 0.012);
    return mesh(f, [-0.27, 0.12, -0.27, 0.27, 0.56, 0.27], H, { ring: 0.05, ao: 1, tint: (x, y, z) => (z > 0 && Math.abs(x) < 0.003 ? 0.55 : 1) * (y < hem + 0.026 ? 0.85 : 1) * (y > 0.416 && Math.hypot(x, z) < 0.12 ? 0.85 : 1) * (Math.abs(Math.hypot(x, z) - prof(y)) < 0.01 && Math.abs(Math.abs(x) - 0.118) < 0.002 && y > 0.3 ? 0.8 : 1) });
  },
};
// 야구점퍼 소매·줄무늬 색: 크림(몸통이 밝으면 네이비)
const VARSITY_ALT = (c) => (new THREE.Color(c).getHSL({}).l > 0.75 ? '#1F2A44' : '#EFE9DC');
// 소매: [길이, 굵기 어깨→끝, 시보리 길이, 시보리 반지름, 패딩 부풂, 마디 수]
const OSLEEVE = { trench: [0.86, 0.066, 0.056, 0.02, 0.058], puffer: [0.84, 0.07, 0.06, 0.018, 0.046, 0.012, 4], cardigan: [0.86, 0.062, 0.05, 0.026, 0.046], jumper: [0.84, 0.066, 0.058, 0.026, 0.045], blazer: [0.88, 0.064, 0.053, 0, 0.05], denim: [0.86, 0.064, 0.055, 0.02, 0.05], varsity: [0.85, 0.067, 0.058, 0.026, 0.046] };
const OMAT = { trench: { r: 0.72 }, puffer: { r: 0.42 }, cardigan: { knit: 3, amt: 0.0011, r: 0.92 }, jumper: { r: 0.55 }, blazer: { knit: 2, amt: 0.00015, r: 0.68 }, denim: { knit: 4, amt: 0.0005, r: 0.85 }, varsity: { r: 0.8 } };

const sph = (r) => new THREE.SphereGeometry(r, 10, 8);
// 외투 부품 [[부모, Mesh]]
export function outerMeshes(k, color) {
  const out = [];
  if (!OUT[k]) return out;
  out.push(['body', new THREE.Mesh(keep('out:' + k, OUT[k]), fabric(color, OMAT[k]))]);
  const s = OSLEEVE[k];
  for (const [side, p] of [[-1, 'armL'], [1, 'armR']]) {
    const g = keep(`oslv:${k}:${side}`, () => {
      const S = sleeveSDF(side, s[0], s[1] - 0.004, s[2], { cuff: s[3], cuffR: s[4], puffs: s[5], n: s[6] });
      return mesh(S.f, S.box, H * 0.8, { ring: k === 'puffer' ? 0.12 : 0, ao: k === 'puffer' ? 1.2 : 0.6, tint: (x, y, z) => 1 - (k === 'trench' ? 0.1 : 0.16) * S.cuffK(x, y, z) });
    });
    out.push([p, new THREE.Mesh(g, k === 'varsity' ? fabric(VARSITY_ALT(color), { r: 0.45 }) : fabric(color, OMAT[k]))]);
  }
  // 작은 부품(다른 색): 단추·지퍼 손잡이·벨트 고리
  const dark = new THREE.MeshStandardMaterial({ color: '#' + new THREE.Color(color).multiplyScalar(0.45).getHexString(), roughness: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: '#c9c3b5', roughness: 0.3, metalness: 0.8 });
  const at = (g, m, x, y, zOff, prof) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, Math.sqrt(Math.max(0, prof(y) ** 2 - x * x)) + zOff); out.push(['body', o]); return o; };
  if (k === 'trench') {
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.02 + 0.028 * ss(0.2, 0.03, y);
    for (const y of [0.27, 0.235]) for (const x of [-0.04, 0.04]) at(keep('btn', () => sph(0.0085)), dark, x, y, 0.004, prof);
    for (const y of [0.15, 0.11]) for (const x of [-0.04, 0.04]) at(keep('btn', () => sph(0.0085)), dark, x, y, 0.004, prof);
    const bk = at(keep('buckle', () => new THREE.TorusGeometry(0.014, 0.003, 6, 4)), dark, 0, 0.2, 0.01, prof); bk.rotation.z = Math.PI / 4;
  }
  if (k === 'cardigan') {
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.013;
    const bm = new THREE.MeshStandardMaterial({ color: '#3b2f28', roughness: 0.35 });
    for (const y of [0.235, 0.2, 0.165, 0.13]) { const o = at(keep('cbtn', () => new THREE.CylinderGeometry(0.0075, 0.0075, 0.004, 12)), bm, 0.011, y, 0.006, prof); o.rotation.x = Math.PI / 2 - 0.16; }
  }
  if (k === 'blazer') {
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.016 + 0.01 * ss(0.2, 0.1, y);
    for (const y of [0.19, 0.15]) at(keep('bbtn', () => new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 14)), dark, 0, y, 0.003, prof).rotation.x = Math.PI / 2 - 0.15;
  }
  if (k === 'denim') {
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.015 + 0.004 * ss(0.19, 0.22, y) + 0.003;
    const cu = new THREE.MeshStandardMaterial({ color: '#b07a45', roughness: 0.35, metalness: 0.7 });
    for (const y of [0.405, 0.35, 0.295, 0.24, 0.182]) at(keep('dbtn', () => sph(0.0068)), cu, 0, y, 0.002, prof);
    for (const x of [-0.057, 0.057]) at(keep('dbtn', () => sph(0.0068)), cu, x, 0.326, 0.003, prof);
    const cm = fabric('#' + new THREE.Color(color).multiplyScalar(0.92).getHexString(), { r: 0.85 });
    for (const sd of [-1, 1]) { const o = new THREE.Mesh(keep('dcollar', () => new THREE.BoxGeometry(0.075, 0.045, 0.01)), cm); o.position.set(sd * 0.05, 0.43, 0.092); o.rotation.set(-0.6, sd * 0.35, sd * 0.6); out.push(['body', o]); }
  }
  if (k === 'varsity') {
    const alt = new THREE.MeshStandardMaterial({ color: VARSITY_ALT(color), roughness: 0.8 });
    const prof = (y) => rAt(Math.max(0.06, y)) + 0.017 - 0.005 * ss(0.2, 0.185, y);
    for (const y of [0.17, 0.181]) { const o = new THREE.Mesh(keep('vs' + y, () => new THREE.TorusGeometry(Math.max(prof(y), y < 0.179 ? UNDER_ENV(y) : 0) + 0.0022, 0.0024, 6, 48)), alt); o.position.y = y; o.rotation.x = Math.PI / 2; out.push(['body', o]); }
    for (const y of [0.428, 0.44]) { const o = new THREE.Mesh(keep('vc' + y, () => new THREE.TorusGeometry(0.1145, 0.0022, 6, 40)), alt); o.position.y = y; o.rotation.x = Math.PI / 2; out.push(['body', o]); }
    const pr = (y) => prof(y) + 0.008 * ss(0.19, 0.25, y) * (1 - ss(0.34, 0.43, y));
    for (const y of [0.395, 0.345, 0.295, 0.245, 0.195]) at(keep('snap', () => sph(0.0062)), metal, 0, y, 0.003, pr);
  }
  if (k === 'puffer' || k === 'jumper') {
    const prof = k === 'puffer' ? (y) => rAt(y) + 0.02 + 0.013 : (y) => rAt(y) + 0.016 + 0.011;
    at(keep('zip', () => new THREE.BoxGeometry(0.009, 0.022, 0.004)), metal, 0, k === 'puffer' ? 0.42 : 0.405, 0.008, prof).rotation.x = -0.2;
  }
  return out;
}

// ── 바지 ── 허리 밴드(벨트 고리)·지퍼 덮개 박음질·앞 주머니 입구·뒤 덧댄 주머니·옆 솔기,
// 가랑이 아래로는 두 다리 사이 골(앞뒤 가운데)이 밑단까지 이어지고 밑단 가운데가 살짝 갈라진다. 다리마다 조금 도톰하게.
const YW = 0.2;
// o: hem 밑단 높이, wide 통(가랑이 아래로 넓어짐), taper 좁아짐, cuff 발목 시보리, press 앞 주름선, stripe 옆 줄
const PANTS = (o = {}) => {
  const hem = o.hem ?? 0.045, yc = 0.165; // 밑단·가랑이
  const cuffY = hem + 0.022;
  const prof = (y) => rAt(Math.max(0.06, y)) + 0.016 + 0.004 * ss(0.12, 0.05, y) + (o.wide || 0) * ss(yc + 0.02, 0.06, y) - (o.taper || 0) * ss(yc, 0.07, y) - (o.cuff ? 0.006 * ss(cuffY + 0.004, cuffY - 0.002, y) : 0);
  const crease = (x, y) => ss(yc + 0.01, yc - 0.03, y) * Math.exp(-((x / 0.009) ** 2)); // 다리 사이 골(0..1)
  const leg = (x, y) => ss(yc + 0.01, yc - 0.02, y) * 0.004 * (1 - Math.exp(-((x / 0.05) ** 2))); // 다리마다 둥글게
  const notch = (x) => hem + 0.015 * Math.exp(-((x / 0.012) ** 2)); // 밑단 가운데 갈라짐
  const bunch = (x, y, z) => 0.0009 * Math.sin(y * 170 + x * 20) * ss(0.15, 0.06, y);
  const bandIn = (x, y) => Math.abs(y - (YW - 0.002)) - 0.014;
  const backPk = (x, y, z) => Math.max(Math.abs(Math.abs(arcX(x, -z)) - 0.062) - 0.03 + (0.16 - y) * 0.12, Math.abs(y - 0.13) - 0.032, z);
  const f0 = (x, y, z) => {
    const rad = Math.hypot(x, z), top = YW + 0.013;
    let d = y > top ? Math.hypot(Math.max(0, rad - prof(top)), (y - top) * 3) - 0.0001 : rad - prof(y);
    d = Math.max(d, notch(x) - y);
    d += 0.013 * crease(x, y) - leg(x, y) + bunch(x, y, z) * (o.cuff ? 2.2 : 1);
    if (o.press && z > 0) d -= 0.0016 * Math.exp(-(((Math.abs(x) - 0.072) / 0.004) ** 2)) * ss(yc + 0.01, yc - 0.02, y); // 앞 주름선
    d = smin(d, Math.max(bandIn(x, y), rad - prof(YW) - 0.004), 0.003); // 허리 밴드
    d = smin(d, Math.max(backPk(x, y, z), rad - prof(y) - 0.0035), 0.002); // 뒤 주머니
    return d;
  };
  // cover: 위에 덮는 옷의 밑단 높이. 그 위로는 몸에 붙은 얇은 통으로 줄여 옷 안에 숨긴다
  const f = o.cover == null ? f0 : (x, y, z) => {
    const w = ss(o.cover - 0.002, o.cover + 0.004, y);
    if (w <= 0) return f0(x, y, z);
    const thin = Math.max(Math.hypot(x, z) - rAt(Math.max(0.06, y)) - 0.003, y - YW - 0.01, notch(x) - y);
    return w >= 1 ? thin : f0(x, y, z) * (1 - w) + thin * w;
  };
  const line = (v, w) => Math.exp(-((v / w) ** 2));
  const tint = (x, y, z) => {
    const ax = arcX(x, z), rad = Math.hypot(x, z);
    let k = (1 - 0.45 * crease(x, y)) * (1 - 0.45 * line(x, 0.0022) * ss(yc + 0.01, yc - 0.01, y)); // 골은 그늘 + 가운데 솔기
    k *= 1 - 0.22 * line(Math.abs(y - (YW - 0.016)), 0.0018); // 밴드 아래 박음질
    if (z > 0) {
      if (y > 0.125 && y < YW - 0.016) k *= 1 - 0.3 * line(Math.hypot(x, Math.max(0, 0.15 - y)) - 0.024, 0.0016) * (x > 0 ? 1 : 0); // 지퍼 덮개 J 박음질
      k *= 1 - 0.3 * line(x, 0.0012) * ss(yc + 0.03, yc - 0.0, y) * ss(YW - 0.012, YW - 0.03, y); // 지퍼 선
      const pk = Math.abs(ax) - (0.075 + (YW - y) * 0.9); // 앞 주머니 입구(허리에서 옆으로 비스듬히)
      if (y > 0.13 && y < YW - 0.012) k *= 1 - 0.35 * line(pk, 0.0025);
    } else {
      const bp = backPk(x, y, z); k *= 1 - 0.25 * line(bp + 0.002, 0.0022);
      k *= 1 - 0.15 * line(Math.abs(y - (YW - 0.05) - Math.abs(ax) * 0.25), 0.002) * ss(0.13, 0.1, Math.abs(ax)); // 뒤 요크
    }
    k *= 1 - 0.25 * line(Math.abs(z) - 0, 0.0018) * (rad > 0.1 ? 1 : 0); // 옆 솔기
    if (o.cuff) { if (y < cuffY) k *= 0.84 + 0.08 * Math.abs(Math.sin(Math.atan2(x, z) * 30)); }
    else if (y < hem + 0.012) k *= 0.88; // 밑단 접은 단
    if (o.stripe && rad > 0.1 && Math.abs(z) < 0.007 && y < YW - 0.02) k *= 0.72; // 옆 줄
    if (o.press && z > 0) k *= 1 - 0.18 * line(Math.abs(x) - 0.072, 0.002) * ss(yc + 0.01, yc - 0.02, y);
    return k;
  };
  return mesh(f, [-0.26, -0.01, -0.26, 0.26, 0.26, 0.26], H * 0.85, { ring: 0, ao: 0.8, tint });
};
const PKIND = { pants: {}, slacks: { hem: 0.03, wide: 0.022, press: 1 }, jogger: { hem: 0.045, taper: 0.004, cuff: 1, stripe: 1 }, shorts: { hem: 0.115, wide: 0.006 } };
const PMAT = { pants: { knit: 4, amt: 0.00045, r: 0.86 }, slacks: { knit: 2, amt: 0.00012, r: 0.7 }, jogger: { knit: 1, amt: 0.0005, r: 0.92 }, shorts: { knit: 4, amt: 0.00045, r: 0.86 } };
// 바지 몸통 메시 + 벨트 고리 자리. covered 면 벨트 없음(look.js 가 벨트·버클을 붙임)
export const PANTS_KINDS = Object.keys(PKIND);
export const COVER_HEM = { hoodie: 0.165, sweat: 0.165, turtle: 0.175, trench: 0.03, puffer: 0.15, cardigan: 0.115, jumper: 0.165, blazer: 0.095, denim: 0.16, varsity: 0.165 };
export function pantsMeshes(color, k = 'pants', cover = null) {
  const g = keep('pants:' + k + ':' + cover, () => PANTS({ ...PKIND[k], cover }));
  return [['body', new THREE.Mesh(g, fabric(color, PMAT[k]))]];
}
export const pantsWaist = (y) => rAt(y) + 0.016;
