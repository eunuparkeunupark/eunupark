// The hour just before sunset, which the village always has: where the sun stands, the sky round it, the colour grading,
// and how little of the sky reaches the corners (worked out once while the island is built, so it costs nothing to draw).
import * as THREE from 'three';
import { Lump, clamp, rng, smooth } from './kit';

/** colours brighter than white glow even in the shade: lamps, lit windows */
export const glowing = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
/** towards the sun: low, over the shoulder of whoever looks at the square from the south */
export const SUN = new THREE.Vector3(0.79, 0.45, 0.61).normalize();
export const LIGHT = { sun: '#ffca98', power: 4.5, sky: '#c3cdf0', earth: '#cfa67a', fill: 1.75, haze: '#f4cb9c' };

// ---------- sky ----------
const TOP = new THREE.Color('#4f86cc'), MID = new THREE.Color('#a9c6e4'), LOW = new THREE.Color('#f8cf9c'), FAR = new THREE.Color('#e3c4c8'), DEEP = new THREE.Color('#d9b9a6'), GLOW = new THREE.Color('#ffae52'), HOT = new THREE.Color('#ffe6b4');
/** the sky's colour in a direction (unit vector) */
export function skyAt(d: THREE.Vector3, c: THREE.Color) {
  const near = d.dot(SUN), side = (d.x * SUN.x + d.z * SUN.z) / (Math.hypot(d.x, d.z) * Math.hypot(SUN.x, SUN.z) || 1) * 0.5 + 0.5;
  c.copy(FAR).lerp(LOW, side); c.lerp(MID, smooth(0.02, 0.34, d.y)).lerp(TOP, smooth(0.26, 0.95, d.y)).lerp(DEEP, smooth(0, -0.5, d.y));
  return c.lerp(GLOW, 0.75 * clamp(near, 0, 1) ** 7).lerp(HOT, 0.85 * clamp(near, 0, 1) ** 60);
}
export function makeSky() {
  const g = new THREE.IcosahedronGeometry(1, 8), p = g.attributes.position, L = new Lump(6), r = rng(8), a = new THREE.Vector3(), b = a.clone(), d = a.clone(), m = a.clone(), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2); m.copy(a).add(b).add(d).normalize(); L.tri(a, b, d, skyAt(m, c).multiplyScalar(0.99 + r() * 0.02)); }
  const dome = new THREE.Mesh(L.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  // the sun itself: a cut disc with two paler rings
  const disc = (r0: number, n: number, color: string, opacity: number, k: number) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r0, n), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, fog: false, depthWrite: false })); o.position.copy(SUN).multiplyScalar(0.93 - k * 0.005); o.lookAt(0, 0, 0); o.rotateZ(k); o.renderOrder = -1 + k * 0.1; dome.add(o); };
  disc(0.16, 11, '#ffd890', 0.22, 0); disc(0.098, 10, '#ffe7ae', 0.5, 1); disc(0.06, 9, '#fffbe6', 1, 2);
  dome.scale.setScalar(290); dome.renderOrder = -1; return dome;
}

// ---------- colour grading ----------
// Done in the last line of every material instead of a pass over the finished picture, so the graphics card hardly notices.
// Shade leans blue, light leans gold, a little more contrast and colour, and the brightest parts roll off instead of clipping.
export const GRADE = `vec3 CustomToneMapping( vec3 c ) {
	c *= toneMappingExposure;
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c *= mix( vec3( 0.94, 0.98, 1.09 ), vec3( 1.03, 1.0, 0.94 ), smoothstep( 0.03, 0.6, l ) );
	c = max( mix( vec3( l ), c, 1.06 ), 0.0 );
	c *= 1.1 * ( c + 0.06 ) / ( c + 0.09 );
	vec3 over = max( c - 0.65, 0.0 );
	return min( c, 0.65 ) + over / ( 1.0 + over / 0.35 );
}`;
const PARS = 'tonemapping_pars_fragment', PLAIN = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
if (THREE.ShaderChunk[PARS].includes(PLAIN)) THREE.ShaderChunk[PARS] = THREE.ShaderChunk[PARS].replace(PLAIN, GRADE);

// ---------- corners ----------
const CELL = 0.5, X0 = -72, Y0 = -3, Z0 = -96, NX = 288, NY = 52, NZ = 320;
/** marks where things are, then darkens every corner of a mesh by how much stands close around it */
export function makeCorners() {
  const full = new Uint8Array(NX * NY * NZ), A = new THREE.Vector3(), B = A.clone(), C = A.clone();
  const spot = (x: number, y: number, z: number) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL), k = Math.floor((z - Z0) / CELL); return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : (k * NY + j) * NX + i; };
  // ways to look out from a face, in the face's own frame (z = straight out), and how much each counts
  const ways: [number, number, number, number][] = []; for (const [n, up] of [[7, 0.42], [4, 0.82]]) for (let i = 0; i < n; i++) { const a = ((i + up) / n) * Math.PI * 2, s = Math.sqrt(1 - up * up); ways.push([Math.cos(a) * s, Math.sin(a) * s, up, up]); }
  const sum = ways.reduce((n, w) => n + w[3], 0), STEPS = [[0.5, 1], [1.2, 0.7], [2, 0.4]];
  return {
    add(mesh: THREE.Mesh) {
      const p = mesh.geometry.attributes.position;
      for (let t = 0; t < p.count; t += 3) {
        A.fromBufferAttribute(p, t); B.fromBufferAttribute(p, t + 1).sub(A); C.fromBufferAttribute(p, t + 2).sub(A);
        const n = Math.min(60, Math.ceil(Math.max(B.length(), C.length()) / (CELL * 0.8)) + 1);
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const q = spot(A.x + (B.x * i + C.x * j) / n, A.y + (B.y * i + C.y * j) / n, A.z + (B.z * i + C.z * j) / n); if (q >= 0) full[q] = 1; }
      }
    },
    /** `power` 0..1; `skip` leaves some places alone */
    shade(mesh: THREE.Mesh, power: number, skip?: (x: number, z: number) => boolean) {
      const g = mesh.geometry, p = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array, col = g.attributes.color.array as Float32Array, seen = new Map<number, number>();
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2], a = nor[i], b = nor[i + 1], c = nor[i + 2]; if (skip?.(x, z)) continue;
        // the same corner on the same side is worked out once
        const key = (Math.round(x * 20) + 2000) * 67108864 + (Math.round(z * 20) + 2000) * 16384 + ((Math.round(y * 10) + 60) % 512) * 27 + (Math.round(a) + 1) * 9 + (Math.round(b) + 1) * 3 + Math.round(c) + 1;
        let k = seen.get(key);
        if (k === undefined) {
          const ux = Math.abs(b) < 0.9 ? c : 0, uy = Math.abs(b) < 0.9 ? 0 : -c, uz = Math.abs(b) < 0.9 ? -a : b, ul = Math.hypot(ux, uy, uz) || 1, tx = ux / ul, ty = uy / ul, tz = uz / ul, sx = b * tz - c * ty, sy = c * tx - a * tz, sz = a * ty - b * tx, ox = x + a * CELL, oy = y + b * CELL, oz = z + c * CELL; let hid = 0;
          for (const [u, v, w, much] of ways) { const dx = tx * u + sx * v + a * w, dy = ty * u + sy * v + b * w, dz = tz * u + sz * v + c * w; for (const [d, f] of STEPS) { const q = spot(ox + dx * d, oy + dy * d, oz + dz * d); if (q >= 0 && full[q]) { hid += much * f; break; } } }
          seen.set(key, (k = 1 - power * Math.min(1, hid / sum)));
        }
        col[i] *= k * (0.94 + 0.06 * k); col[i + 1] *= k * (0.97 + 0.03 * k); col[i + 2] *= k; // what is left in the corners is the blue of the sky
      }
      g.attributes.color.needsUpdate = true;
    },
  };
}
