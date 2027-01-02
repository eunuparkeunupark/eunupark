import { Color, ShaderChunk, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Lump } from '../src/low/kit';
import { GRADE, SUN, makeCorners, skyAt } from '../src/low/light';
import { PRESETS, everyNth, makeBeat, pixelScale, presetOf } from '../src/play/gfx';
import { prefs } from '../src/play/prefs';

const run = (hz: number, target: number, s = 4) => { const b = makeBeat(); let n = 0; for (let i = 0; i < hz * (s + 1); i++) if (b.due(1000 + (i * 1000) / hz, target) && i >= hz) n++; return n / s; };
describe('how much is drawn', () => {
  it('draws on whole refreshes near the wanted rate, and never skips without a limit', () => {
    expect([60, 75, 90, 120, 144, 165, 240].map((h) => everyNth(h, 60))).toEqual([1, 1, 1, 2, 2, 3, 4]);
    for (const h of [60, 144, 240]) { expect(run(h, 0)).toBeCloseTo(h, 0); expect(run(h, 60)).toBeLessThan(80); expect(run(h, 60)).toBeGreaterThan(45); expect(run(h, 30)).toBeLessThan(40); }
  });
  it('a cleared canvas is drawn at once', () => { const b = makeBeat(); let t = 0; for (let i = 0; i < 60; i++) b.due((t += 7), 30); while (!b.due((t += 7), 30)); expect(b.due((t += 7), 30)).toBe(false); b.now(); expect(b.due((t += 7), 30)).toBe(true); });
  it('automatic size: untouched on small screens, smaller on big ones, never under 65 %', () => {
    expect(pixelScale(1920, 1080, 1, false, 0)).toBe(1); expect(pixelScale(390, 844, 3, true, 0)).toBe(1.75);
    expect(pixelScale(2560, 1440, 1, false, 0)).toBeCloseTo(0.84, 2); expect(pixelScale(3840, 2160, 1, false, 0)).toBeCloseTo(0.65, 5); expect(pixelScale(3840, 2160, 1, false, 1)).toBe(1); expect(pixelScale(1920, 1080, 2, false, 0.5)).toBe(1);
  });
  it('starts on the middle preset', () => { expect(presetOf(prefs)).toBe('mid'); expect(new Set(PRESETS.map((p) => presetOf(p.v))).size).toBe(3); });
  it('the evening: shade before reading shadows, the far map, the grading, and a sky that is golden by the sun and blue overhead', () => {
    const f = ShaderChunk.lights_fragment_begin; expect(f).toContain('directionalShadowMap[ 1 ]'); expect(f.indexOf('> 0.0 ) {')).toBeLessThan(f.indexOf('getShadow(')); expect(ShaderChunk.tonemapping_pars_fragment).toContain(GRADE);
    const c = (v: Vector3) => skyAt(v.normalize(), new Color()), sun = c(SUN.clone()), up = c(new Vector3(0, 1, 0)), low = c(new Vector3(SUN.x, 0.02, SUN.z)); expect(sun.r).toBeGreaterThan(sun.b * 1.5); expect(low.r).toBeGreaterThan(low.b * 1.3); expect(up.b).toBeGreaterThan(up.r * 1.5);
  });
  it('corners darken, open ground does not', () => {
    const at = (m: Mesh) => { m.updateMatrixWorld(); m.geometry.applyMatrix4(m.matrixWorld); return m; }, L = new Lump(1).box(20, 0.1, 20, '#ffffff', { tint: 0 }), g = at(L.mesh()), wall = at(new Lump(2).box(20, 6, 0.4, '#ffffff', { at: [0, 3, 10], tint: 0 }).mesh()), k = makeCorners(); k.add(g); k.add(wall); k.shade(g, 0.6);
    const p = g.geometry.attributes.position, c = g.geometry.attributes.color; for (let i = 0; i < p.count; i++) if (g.geometry.attributes.normal.getY(i) > 0.9) { if (p.getZ(i) > 0) expect(c.getX(i)).toBeLessThan(0.85); else expect(c.getX(i)).toBeGreaterThan(0.97); }
  });
  it('the nine-read shadow is in the shader', () => { expect(ShaderChunk.shadowmap_pars_fragment).toContain('wx[ i ] * wy[ j ]'); });
});
