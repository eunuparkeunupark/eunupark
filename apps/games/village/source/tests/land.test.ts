import { describe, expect, it } from 'vitest';
import { HOUSES, MILL, PATHS, POND, VOID, Walls, canStand, edge, faceSquare, floor, ground, pathDist } from '../src/low/land';
import { DEFAULT_LOOK, cleanLook } from '../src/low/person';

describe('the island', () => {
  it('every path can be walked end to end: on the island, no steps', () => {
    for (const p of PATHS) for (let i = 1; i < p.length; i++) for (let k = 0; k < 40; k++) {
      const t = k / 40, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, dx = (p[i][0] - p[i - 1][0]) / 40, dz = (p[i][1] - p[i - 1][1]) / 40;
      expect(canStand(x, z) && floor(x, z) > VOID, `${x},${z}`).toBe(true);
      expect(Math.abs(floor(x + dx, z + dz) - floor(x, z))).toBeLessThan(0.75);
    }
  });
  it('the pond stops you; past the edge there is nothing', () => {
    expect(canStand(POND.x, POND.z)).toBe(false);
    for (let a = 0; a < 6.3; a += 0.05) { const R = 1 / edge(Math.cos(a), Math.sin(a)); expect(R).toBeGreaterThan(48); expect(floor(Math.cos(a) * (R + 0.5), Math.sin(a) * (R + 0.5))).toBe(VOID); expect(floor(Math.cos(a) * (R - 0.5), Math.sin(a) * (R - 0.5))).toBeGreaterThan(0); }
  });
  it('houses stand on level, dry ground and do not overlap', () => {
    for (const h of HOUSES) {
      expect(edge(h.x, h.z)).toBeLessThan(0.85);
      const c = Math.cos(faceSquare(h.x, h.z)), s = Math.sin(faceSquare(h.x, h.z));
      for (const a of [-1, 1]) for (const b of [-1, 1]) { const lx = (a * h.w) / 2, lz = (b * h.d) / 2; expect(Math.abs(ground(h.x + lx * c + lz * s, h.z - lx * s + lz * c) - ground(h.x, h.z))).toBeLessThan(0.05); }
      for (const o of [...HOUSES, MILL]) if (o !== h) expect(Math.hypot(o.x - h.x, o.z - h.z)).toBeGreaterThan(8);
      expect(pathDist(h.x, h.z)).toBeGreaterThan(1.9);
    }
  });
});
describe('walls', () => {
  it('push you out of circles and turned boxes', () => {
    const w = new Walls(); w.add({ x: 5, z: 5, r: 1, h: 3 }); w.add({ x: -5, z: 0, w: 4, d: 2, ry: 0.7, h: 3 });
    const [x, z] = w.push(5.2, 5); expect(Math.hypot(x - 5, z - 5)).toBeGreaterThan(1.3);
    const [a, b] = w.push(-5, 0.5); expect(w.push(a, b)[0]).toBeCloseTo(a); expect(Math.hypot(a + 5, b)).toBeGreaterThan(1.2);
    expect(w.push(0, 20)).toEqual([0, 20]);
  });
});
describe('look', () => {
  it('keeps good values and drops broken ones', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK);
    expect(cleanLook({ hair: 2, hat: 99, top: '1', pants: -1, hc: 1.5 })).toEqual({ ...DEFAULT_LOOK, hair: 2 });
  });
});
