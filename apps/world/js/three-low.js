// World 의 모든 코드가 'three' 로 불러오는 곳(index.html importmap · tools/build.mjs · tools/make-preload.mjs).
// 그림체를 Games Village(apps/games/village)와 같은 로우폴리로 맞추는 길목: 곡면은 면 수를 줄이고(뾰족하게), 재질은 언제나 면마다 단색 음영,
// 면마다 밝기를 조금씩 다르게(Village kit.ts 의 tint). 매끈한 곡면이 꼭 필요하면 재질에 smooth: true(물·유리·빛무리).
// 원본 three 는 ../vendor/three.module.min.js. 후처리(vendor/postprocessing)도 여기를 지난다.
import * as T from '../vendor/three.module.min.js';
export * from '../vendor/three.module.min.js';

// ── 면 수 ── 반지름 r 인 둥근 것의 둘레 면 수: 큰 것은 8·12·16·32(4의 배수라 바닥·벽·테두리의 꼭짓점이 맞물린다), 작은 것은 5~8
const ROUND = [[0.03, 4], [0.08, 5], [0.2, 6], [0.45, 7], [1.2, 8], [3.2, 10], [7, 12], [10, 16], [1e9, 32]];
const around = (r) => ROUND.find(([m]) => Math.abs(r) < m)[1];
const TAU = Math.PI * 2;
// n = 코드가 달라고 한 면 수(더 적으면 그대로: 네모 기둥·육각 너트), arc = 도는 각도
export const segs = (r, n, arc = TAU) => { const full = around(r); return arc > TAU - 1e-3 ? Math.min(n, full) : Math.max(1, Math.min(n, Math.ceil((full * arc) / TAU - 1e-6))); };

export class CylinderGeometry extends T.CylinderGeometry {
  constructor(rt = 1, rb = 1, h = 1, n = 32, hs = 1, open = false, a0 = 0, arc = TAU) { super(rt, rb, h, segs(Math.max(rt, rb), n, arc), hs > 2 && hs < 40 ? Math.ceil(hs / 2) : hs, open, a0, arc); }
}
export class ConeGeometry extends T.ConeGeometry {
  constructor(r = 1, h = 1, n = 32, hs = 1, open = false, a0 = 0, arc = TAU) { super(r, h, segs(r, n, arc), hs, open, a0, arc); }
}
export class SphereGeometry extends T.SphereGeometry {
  constructor(r = 1, ws = 32, hs = 16, p0 = 0, pl = TAU, t0 = 0, tl = Math.PI) {
    const big = r > 4, tiny = r < 0.05;
    super(r, Math.min(ws, Math.max(pl < 6.28 ? 2 : 3, Math.ceil((big ? 16 : tiny ? 5 : r < 0.35 ? 7 : 8) * pl / TAU))), Math.min(hs, Math.max(1, Math.ceil((big ? 9 : tiny ? 3 : r < 0.35 ? 5 : 6) * tl / Math.PI))), p0, pl, t0, tl);
  }
}
// 네모 한 면의 두 삼각형이 서로 다른 밝기를 갖게: 둘째 삼각형의 마지막 꼭짓점을 바꿔 둔다(아래 vFacet)
const turn = (g) => { const a = g.index.array; for (let i = 3; i + 2 < a.length; i += 6) { const c = a[i + 2]; a[i + 2] = a[i + 1]; a[i + 1] = a[i]; a[i] = c; } return g; };
export class BoxGeometry extends T.BoxGeometry { constructor(...a) { super(...a); turn(this); } }
export class PlaneGeometry extends T.PlaneGeometry { constructor(...a) { super(...a); turn(this); } }
export class IcosahedronGeometry extends T.IcosahedronGeometry { constructor(r = 1, d = 0) { super(r, Math.min(d, r > 3 ? 2 : 1)); } }
export class DodecahedronGeometry extends T.DodecahedronGeometry { constructor(r = 1) { super(r, 0); } }
export class TorusGeometry extends T.TorusGeometry {
  constructor(r = 1, t = 0.4, rs = 12, ts = 48, arc = TAU) { super(r, t, Math.min(rs, t < 0.12 ? 4 : 5), segs(r * 1.3, ts, arc), arc); }
}
export class CircleGeometry extends T.CircleGeometry { constructor(r = 1, n = 32, a0 = 0, arc = TAU) { super(r, segs(r, n, arc), a0, arc); } }
export class RingGeometry extends T.RingGeometry { constructor(a = 0.5, b = 1, n = 32, ph = 1, a0 = 0, arc = TAU) { super(a, b, segs(b, n, arc), ph, a0, arc); } }
export class CapsuleGeometry extends T.CapsuleGeometry { constructor(r = 1, l = 1, cs = 4, rs = 8) { super(r, l, Math.min(cs, 2), segs(r, rs)); } }
// 돌려 만든 몰딩: 둘레 면을 줄이고, 거의 일직선인 점은 뺀다(결이 큰 면으로 남게)
export class LatheGeometry extends T.LatheGeometry {
  constructor(pts = [new T.Vector2(0, -0.5), new T.Vector2(0.5, 0), new T.Vector2(0, 0.5)], n = 12, a0 = 0, arc = TAU) {
    let R = 0; for (const p of pts) R = Math.max(R, Math.abs(p.x));
    super(thin(pts, R * 0.025), segs(R, n, arc), a0, arc);
  }
}
function thin(p, tol) { // Douglas-Peucker
  if (p.length < 4) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const go = (a, b) => { let m = 0, k = -1; const dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, L = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const ex = p[i].x - p[a].x, ey = p[i].y - p[a].y, d = L > 1e-6 ? Math.abs(ex * dy - ey * dx) / L : Math.hypot(ex, ey); if (d > m) { m = d; k = i; } } if (k > 0 && m > tol) { keep[k] = 1; go(a, k); go(k, b); } };
  go(0, p.length - 1); return p.filter((_, i) => keep[i]);
}
export class TubeGeometry extends T.TubeGeometry { constructor(path, n = 64, r = 1, rs = 8, closed = false) { super(path, n, r, Math.min(rs, r < 0.1 ? 4 : 6), closed); } }
export class ExtrudeGeometry extends T.ExtrudeGeometry {
  constructor(s, o = {}) { super(s, { ...o, curveSegments: Math.min(o.curveSegments ?? 12, 4), bevelSegments: Math.min(o.bevelSegments ?? 3, 1) }); }
}

// ── 재질 ── 언제나 무광 단색 면. flat: false·거칠기·금속감을 준 옛 코드도 그대로 두고 여기서 바꾼다
// 반복 무늬(벽돌·널빤지·대리석…)는 그리지 않는다: gfx.js toneTex 가 그 그림의 평균색만 userData.tone 에 담아 주고, 여기서 재질 색에 곱하고 그림을 뺀다
const low = (p = {}) => {
  const { smooth, ...q } = p, t = q.map?.userData?.tone;
  if (t) { q.color = new T.Color(q.color ?? '#ffffff').multiply(C0.setRGB(t[0], t[1], t[2], T.SRGBColorSpace)); for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) delete q[k]; }
  return smooth ? q : { ...q, flatShading: true };
};
const C0 = new T.Color();
export class MeshStandardMaterial extends T.MeshStandardMaterial {
  constructor(p) { super(low(p)); if (!p?.smooth) { this.metalness = Math.min(this.metalness, 0.25); this.roughness = Math.max(this.roughness, 0.55); } }
}
export class MeshPhysicalMaterial extends T.MeshPhysicalMaterial { constructor(p) { super(low(p)); } }
export class MeshLambertMaterial extends T.MeshLambertMaterial { constructor(p) { super(p?.map?.userData?.tone ? low(p) : p); } }
export class MeshBasicMaterial extends T.MeshBasicMaterial { constructor(p) { const { flatShading, ...q } = p?.map?.userData?.tone ? low(p) : p || {}; super(q); } }

// 면마다 밝기를 ±4% 다르게: 그 면의 마지막 꼭짓점 자리로 정하므로(flat varying) 정점을 늘리지 않는다. 정점 색을 이미 면마다 다르게 준 것(low/kit.js Lump)은 flatShading 이 아니라 그대로
const VD = '#ifdef FLAT_SHADED\nflat varying float vFacet;\n#endif\n', VS = '#ifdef FLAT_SHADED\n vFacet = fract(sin(dot(floor(position * 256.0 + 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);\n#endif\n';
for (const k of ['lambert', 'standard', 'physical']) {
  const s = T.ShaderLib[k]; if (!s || s.userFacet) continue;
  s.vertexShader = VD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VS);
  s.fragmentShader = VD + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n#if defined(FLAT_SHADED) && !defined(USE_MAP)\n diffuseColor.rgb *= 0.955 + 0.09 * vFacet;\n#endif\n');
}
