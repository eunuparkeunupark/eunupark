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

/** the picture follows one sharp map round us and, where that ends, a coarser one of the whole island; the second light only carries the map.
 *  Faces turned away from the sun are done at once, without reading any. Against the sun, edges and the ground ahead catch its light */
export function farShadows(src: string) {
  const a = src.indexOf('#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )'), end = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', b = src.indexOf(end, a); if (a < 0 || b < 0) return src;
  const read = (i: string) => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowBias, 1.0, vDirectionalShadowCoord[ ${i} ] )`;
  return `${src.slice(0, a)}#if UNROLLED_LOOP_INDEX == 0
		if ( dot( geometryNormal, directLight.direction ) > 0.0 ) {
			#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
			if ( receiveShadow ) {
				vec2 away = abs( vDirectionalShadowCoord[ 0 ].xy * 2.0 - 1.0 );
				float far = smoothstep( 0.8, 0.97, max( away.x, away.y ) ), lit = 0.0;
				if ( far < 1.0 ) lit += ( 1.0 - far ) * ${read('0')};
				if ( far > 0.0 ) lit += far * ${read('1')};
				directLight.color *= lit;
			}
			#elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 1
			directLight.color *= receiveShadow ? ${read('0')} : 1.0;
			#endif
			${end}
			float rim = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ); rim *= rim * rim * saturate( - dot( geometryViewDir, directLight.direction ) );
			reflectedLight.directDiffuse += rim * 0.12 * directLight.color * ( material.diffuseColor + 0.12 );
		} else { // leaves let some of it through
			float leaf = smoothstep( 0.02, 0.12, material.diffuseColor.g - max( material.diffuseColor.r, material.diffuseColor.b ) );
			reflectedLight.directDiffuse += leaf * 0.2 * saturate( - dot( geometryViewDir, directLight.direction ) ) * saturate( 0.2 - dot( geometryNormal, directLight.direction ) ) * directLight.color * material.diffuseColor * vec3( 1.5, 1.15, 0.5 );
		}
		#elif NUM_DIR_LIGHT_SHADOWS < 2
		${end}
		#endif${src.slice(b + end.length)}`;
}
THREE.ShaderChunk.lights_fragment_begin = farShadows(THREE.ShaderChunk.lights_fragment_begin);

// The sharp box, seen from the sun: 48 m across and 30 m along, which a low sun stretches to some 70 m on the ground; half of that in the lobby, where faces are close.
// It moves in steps of whole texels, so edges never crawl
const HX = 24, HY = 15, CX = 3, CY = 1.875, REST = 2500; // ms between two drawings of the whole island
/**
 * The ground and buildings never move, so their shadows are drawn once per step of the box and kept.
 * Every frame starts from a copy of that and adds only what moves: people, sheep, ducks, the windmill.
 */
export function makeShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, wide: THREE.DirectionalLight, still: THREE.Object3D) {
  const sm = renderer.shadowMap as any, gl = renderer.getContext() as WebGL2RenderingContext, sh = sun.shadow, draw = sm.render, clear = renderer.clear;
  const Z = sun.position.clone().sub(sun.target.position), far = Z.length(), X = new THREE.Vector3(0, 1, 0).cross(Z.normalize()).normalize(), Y = Z.clone().cross(X), p = new THREE.Vector3();
  Object.assign(wide.shadow.camera, { left: -78, right: 78, top: 42, bottom: -42, near: 1, far: 260 }); wide.target.position.set(0, 0, -11); wide.position.copy(wide.target.position).addScaledVector(Z, 130);
  const fbo = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as any).__webglFramebuffer as WebGLFramebuffer;
  let kept: THREE.WebGLRenderTarget | null = null, live: THREE.WebGLRenderTarget | null = null, stale = true, old = true, drawnAt = -1e9, u = NaN, v = NaN, redrawn = 0, level = -1, k = 0;
  sm.render = (lights: THREE.Light[], root: THREE.Scene, cam: THREE.Camera) => {
    if (!sm.enabled || !lights.includes(sun)) { draw.call(sm, lights, root, cam); return; }
    if (old && performance.now() - drawnAt > REST) { old = false; drawnAt = performance.now(); draw.call(sm, [wide], still, cam); }
    if (stale) { stale = false; redrawn++; (sh as any).map = kept; draw.call(sm, [sun], still, cam); kept = sh.map as any; }
    (sh as any).map = live; still.visible = false;
    renderer.clear = (...a) => { const to = sh.map as any; if (renderer.getRenderTarget() !== to) { clear.apply(renderer, a); return; } gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(kept!)); gl.blitFramebuffer(0, 0, to.width, to.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(to)); };
    try { draw.call(sm, [sun], root, cam); } finally { renderer.clear = clear; still.visible = true; live = sh.map as any; }
  };
  const again = () => { stale = old = true; drawnAt = -1e9; };
  renderer.domElement.addEventListener('webglcontextrestored', again);
  return {
    get redrawn() { return redrawn; },
    /** something in `still` left it or came back */
    redraw() { stale = old = true; },
    /** the box follows whoever we watch */
    follow(x: number, z: number, near = false) {
      const n = near ? 0.5 : 1; if (n !== k) { k = n; u = NaN; Object.assign(sh.camera, { left: -HX * k, right: HX * k, top: HY * k, bottom: -HY * k, near: 1, far: far * 2 }); sh.camera.updateProjectionMatrix(); }
      p.set(x, 0, z); const a = p.dot(X), b = p.dot(Y), cx = CX * k, cy = CY * k; if (Math.abs(a - u) < cx * 0.6 && Math.abs(b - v) < cy * 0.6) return;
      u = Math.round(a / cx) * cx; v = Math.round(b / cy) * cy; stale = true; sun.target.position.set(0, 0, 0).addScaledVector(X, u).addScaledVector(Y, v).addScaledVector(Z, p.dot(Z)); sun.position.copy(sun.target.position).addScaledVector(Z, far);
    },
    /** 0 none, 1 light, 2 soft */
    set(n: number) {
      if (n === level) return; level = n; sun.castShadow = wide.castShadow = n > 0; sm.type = n === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; again();
      scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) k.needsUpdate = true; });
    },
  };
}
