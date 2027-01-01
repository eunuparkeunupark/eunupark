// How much the graphics card has to do: how often we draw, at what size, and the sun's shadows.
// The village is light, so left alone it draws at the monitor's full rate and size for nothing (and a card that
// bursts at full rate can be heard through speakers as electrical noise). The defaults keep it calm; settings (I) change it.
import * as THREE from 'three';
import type { Prefs } from './prefs';

/** draw on every n-th screen refresh, so frames stay evenly spaced (144 Hz, 60 wanted -> every 2nd = 72) */
export const everyNth = (hz: number, target: number) => (target > 0 && hz > 0 ? Math.max(1, Math.round(hz / target - 0.01)) : 1);

const ENOUGH = 2.6e6; // pixels: between 1080p and 1440p
/** canvas pixels per CSS pixel. res 0 = automatic: full size up to ENOUGH, then less, but never under 65 % */
export function pixelScale(w: number, h: number, dpr: number, touch: boolean, res: number) {
  const full = Math.min(dpr || 1, touch ? 1.75 : 2);
  return res > 0 ? full * res : Math.min(full, Math.max(full * 0.65, Math.sqrt(ENOUGH / Math.max(1, w * h))));
}

export type Gfx = Pick<Prefs, 'fps' | 'res' | 'shadow'>;
export const PRESETS: { id: string; name: string; v: Gfx }[] = [
  { id: 'calm', name: '가볍게', v: { fps: 30, res: 0.5, shadow: 0 } },
  { id: 'mid', name: '보통 (기본)', v: { fps: 60, res: 0, shadow: 1 } },
  { id: 'best', name: '최고 화질', v: { fps: 0, res: 1, shadow: 2 } },
];
export const presetOf = (p: Gfx) => PRESETS.find(({ v }) => v.fps === p.fps && v.res === p.res && v.shadow === p.shadow)?.id ?? '';

/** decides, on every screen refresh, whether this one is drawn */
export function makeBeat() {
  const gaps: number[] = []; let last = 0, n = 0, hz = 0, force = true;
  return {
    get hz() { return hz; },
    /** the canvas was cleared (resized): draw at the very next refresh */
    now() { force = true; },
    due(now: number, target: number) {
      if (last) { gaps.push(now - last); if (gaps.length > 40) gaps.shift(); } last = now;
      if (gaps.length >= 12 && gaps.length % 4 === 0) hz = 1000 / Math.max(1, [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.3)]);
      if (!force && ++n < everyNth(hz, target)) return false; force = false; n = 0; return true;
    },
  };
}

// ---------- shadows ----------
// "light" shadows: nine reads per pixel instead of sixteen, edges still smooth. Takes the place of three's own PCF, which we don't use
const CHUNK = 'shadowmap_pars_fragment', FROM = '#if defined( SHADOWMAP_TYPE_PCF )', TO = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
export function lightShadows(src: string) {
  const a = src.indexOf(FROM), b = src.indexOf(TO, a); if (a < 0 || b < 0) return src;
  return `${src.slice(0, a + FROM.length)}
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize, at = shadowCoord.xy * shadowMapSize, mid = floor( at ), f = at - mid - 0.5;
			vec3 wx = vec3( 0.5 * ( 0.5 - f.x ) * ( 0.5 - f.x ), 0.75 - f.x * f.x, 0.5 * ( 0.5 + f.x ) * ( 0.5 + f.x ) ), wy = vec3( 0.5 * ( 0.5 - f.y ) * ( 0.5 - f.y ), 0.75 - f.y * f.y, 0.5 * ( 0.5 + f.y ) * ( 0.5 + f.y ) );
			shadow = 0.0;
			for ( int i = 0; i < 3; i ++ ) for ( int j = 0; j < 3; j ++ ) shadow += wx[ i ] * wy[ j ] * texture2DCompare( shadowMap, ( mid + vec2( i, j ) - 0.5 ) * texelSize, shadowCoord.z );
		${src.slice(b)}`;
}
THREE.ShaderChunk[CHUNK] = lightShadows(THREE.ShaderChunk[CHUNK]);

const HALF = 32, CELL = 4; // the sun's box is 64 m wide and moves in 4 m steps: whole texels, so edges never crawl
/**
 * The ground and buildings never move, so their shadows are drawn once per step of the box and kept.
 * Every frame starts from a copy of that and adds only what moves: people, sheep, ducks, the windmill.
 */
export function makeShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, still: THREE.Object3D) {
  const sm = renderer.shadowMap as any, gl = renderer.getContext() as WebGL2RenderingContext, sh = sun.shadow, draw = sm.render, clear = renderer.clear;
  const Z = sun.position.clone().sub(sun.target.position), far = Z.length(), X = new THREE.Vector3(0, 1, 0).cross(Z.normalize()).normalize(), Y = Z.clone().cross(X), p = new THREE.Vector3();
  Object.assign(sh.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF });
  const fbo = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as any).__webglFramebuffer as WebGLFramebuffer;
  let kept: THREE.WebGLRenderTarget | null = null, live: THREE.WebGLRenderTarget | null = null, stale = true, u = NaN, v = NaN, redrawn = 0, level = -1;
  sm.render = (lights: THREE.Light[], root: THREE.Scene, cam: THREE.Camera) => {
    if (!sm.enabled || lights.length !== 1 || lights[0] !== sun) { draw.call(sm, lights, root, cam); return; }
    if (stale) { stale = false; redrawn++; (sh as any).map = kept; draw.call(sm, lights, still, cam); kept = sh.map as any; }
    (sh as any).map = live; still.visible = false;
    renderer.clear = (...a) => { const to = sh.map as any; if (renderer.getRenderTarget() !== to) { clear.apply(renderer, a); return; } gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(kept!)); gl.blitFramebuffer(0, 0, to.width, to.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(to)); };
    try { draw.call(sm, lights, root, cam); } finally { renderer.clear = clear; still.visible = true; live = sh.map as any; }
  };
  renderer.domElement.addEventListener('webglcontextrestored', () => { stale = true; });
  return {
    get redrawn() { return redrawn; },
    /** something in `still` left it or came back */
    redraw() { stale = true; },
    /** the box follows whoever we watch */
    follow(x: number, z: number) {
      p.set(x, 0, z); const a = p.dot(X), b = p.dot(Y); if (Math.abs(a - u) < CELL * 0.6 && Math.abs(b - v) < CELL * 0.6) return;
      u = Math.round(a / CELL) * CELL; v = Math.round(b / CELL) * CELL; stale = true; sun.target.position.set(0, 0, 0).addScaledVector(X, u).addScaledVector(Y, v).addScaledVector(Z, p.dot(Z)); sun.position.copy(sun.target.position).addScaledVector(Z, far);
    },
    /** 0 none, 1 light, 2 soft */
    set(n: number) {
      if (n === level) return; level = n; sun.castShadow = n > 0; sm.type = n === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; stale = true;
      scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) k.needsUpdate = true; });
    },
  };
}
