import { describe, expect, it } from 'vitest';
import { HOUSES, MILL, PATHS, LAKE, POND, VOID, Walls, canStand, edge, faceSquare, floor, ground, pathDist } from '../src/low/land';
import * as THREE from 'three';
import { HAIR, drawHair } from '../../../../world/js/low/hair.js';
import { Lump } from '../../../../world/js/low/kit.js';
import { drawBrow, drawEye, drawHead, drawLid, model } from '../../../../world/js/low/face.js';
import { FACE0, KEYS, cleanFace, isFace, openFace, packFace, sizeOf, someFace } from '../../../../world/js/low/facelook.js';
import { DEFAULT_LOOK, HAIRS, HAIR_COLORS, HAIR_KEYS, HAIR_ORDER, PARTS, cleanLook, openLook, packLook } from '../src/low/person';

describe('the island', () => {
  it('every path can be walked end to end: on the island, no steps', () => {
    for (const p of PATHS) for (let i = 1; i < p.length; i++) for (let k = 0; k < 40; k++) {
      const t = k / 40, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, dx = (p[i][0] - p[i - 1][0]) / 40, dz = (p[i][1] - p[i - 1][1]) / 40;
      expect(canStand(x, z) && floor(x, z) > VOID, `${x},${z}`).toBe(true);
      expect(Math.abs(floor(x + dx, z + dz) - floor(x, z))).toBeLessThan(0.75);
    }
  });
  it('the pond stops you; past the edge there is nothing', () => {
    for (const w of [POND, LAKE]) { expect(canStand(w.x, w.z)).toBe(false); expect(edge(w.x + w.r, w.z)).toBeLessThan(0.9); expect(canStand(w.x + w.r + 0.5, w.z)).toBe(true); }
    for (let a = 0; a < 6.3; a += 0.05) { const R = 1 / edge(Math.cos(a), Math.sin(a)); expect(R).toBeGreaterThan(72); expect(floor(Math.cos(a) * (R + 0.5), Math.sin(a) * (R + 0.5))).toBe(VOID); expect(floor(Math.cos(a) * (R - 0.5), Math.sin(a) * (R - 0.5))).toBeGreaterThan(0); }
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
  it('goes to others in six digits and comes back the same', () => {
    for (const { key, n } of PARTS) for (let i = 0; i < n; i++) { const l = { ...DEFAULT_LOOK, [key]: i }, s = packLook(l); expect(s).toMatch(/^\d{6}$/); expect(openLook(s)).toEqual(l); }
    for (const bad of [null, '', '12', 'abcdef', '999999']) expect(openLook(bad)).toMatchObject({ hair: 0, skin: 0, eye: 0, face: FACE0 });
  });
  it('hair and its colour, skin, eyes and the face, never clothes; of a look from before, the hair stays', () => {
    expect(PARTS.map((p) => p.key)).toEqual(['hair', 'hc', 'skin', 'eye']); expect(HAIR_COLORS.length).toBeLessThanOrEqual(10);
    expect(openLook('134215')).toEqual({ ...DEFAULT_LOOK, hair: 3 }); expect(openLook('199062')).toEqual({ ...DEFAULT_LOOK, hair: 19 }); expect(openLook('242109')).toEqual({ ...DEFAULT_LOOK, hair: 24, skin: 2, eye: 1 });
    expect(cleanLook({ wear: 0, hair: 4, hat: 1, top: 2, pants: 0 })).toEqual({ ...DEFAULT_LOOK, hair: 4 });
  });
  it('the face goes apart: nothing for the plain one, and only what we can draw comes back', () => {
    expect(packFace(FACE0)).toBe(''); expect(KEYS.length).toBeLessThanOrEqual(60); expect(KEYS.every((k) => k in FACE0)).toBe(true);
    for (const k of KEYS) for (let i = 0; i < sizeOf(k); i++) { const f = { ...FACE0, [k]: i }, s = packFace(f); if (s) expect(isFace(s)).toBe(true); expect(openFace(s)).toEqual(f); expect(openLook('000009', s).face).toEqual(f); }
    for (const bad of [null, 7, '', 'x', '<img src=x>', 'a'.repeat(99), {}]) expect(openFace(bad as string)).toEqual(FACE0);
    expect(openFace('aaaaaaaaaa')).toMatchObject({ jc: 0, jw: 10, mt: 5 }); expect(cleanFace({ jw: 11, es: -1, ec: 99, ns: 2.5, mw: 3 })).toEqual({ ...FACE0, mw: 3 });
  });
  it('every slider and kind, to both ends and all at once, draws a whole face that stays on the head', () => {
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, all: Record<string, number>[] = [FACE0];
    for (const k of KEYS) for (const v of sizeOf(k) > 10 ? [0, 10] : Array.from({ length: sizeOf(k) }, (_, i) => i)) all.push({ ...FACE0, [k]: v });
    for (let i = 0; i < 150; i++) all.push(i % 2 ? someFace(r) : cleanFace(Object.fromEntries(KEYS.map((k) => [k, r() < 0.5 ? 0 : sizeOf(k) - 1]))));
    for (const f of all) {
      const M = model(f), tag = packFace(f), draw = (d: (L: any) => void) => { const L = new Lump(3) as any; d(L); for (const v of L.pos) if (!Number.isFinite(v) || Math.abs(v) > 0.75) throw new Error('loose point in ' + tag); return L.pos.length / 9; };
      expect(draw((L) => drawHead(L, '#f3dcc8', M)), tag).toBeGreaterThan(150); expect(draw((L) => drawEye(L, 1, '#3a5a7a', M)), tag).toBeGreaterThan(20); draw((L) => drawLid(L, 1, '#f3dcc8', M)); draw((L) => drawBrow(L, 1, '#2a2320', M));
      // the nose ends above the lips, the lips above the chin, the brow above the eye
      const under = M.nose([0, -0.163, 0.334])[1], top = Math.max(...M.lips.up.map((p: number[]) => p[1]).slice(3)), chin = M.rim[M.rim.length - 1][1];
      expect(top, tag).toBeLessThan(under); expect(M.lips.low[0][1], tag).toBeGreaterThan(chin + 0.02); expect(M.cx, tag).toBeGreaterThan(0.08); if (M.brow) expect(M.brow[1][1][1], tag).toBeGreaterThan(M.lidY);
    }
  });
  it('the editor shows every style once', () => { expect([...HAIR_ORDER].sort((a, b) => a - b)).toEqual(HAIR_KEYS.map((_, i) => i)); expect(HAIRS.every(Boolean)).toBe(true); });
  it('every hairstyle is sound geometry of a fair size, starts on the skull and leaves the eyes free', () => {
    const p = new THREE.Vector3(), opts = [0, 1, 2].flatMap((fr) => [0, 1].map((ln) => ({ fr, ln })));
    for (const k of Object.keys(HAIR).concat('straight', 'bunopt', 'ponyopt')) for (const o of ['straight', 'bunopt', 'ponyopt'].includes(k) ? opts : [{}]) {
      const L = new Lump(9) as any; drawHair(L, k, '#2a2320', '#f3dcc8', o); if (k === 'bald') { expect(L.pos.length).toBe(0); continue; }
      const g = L.geometry().attributes; expect(g.position.count / 3, k).toBeGreaterThan(60); expect(g.position.count / 3, k).toBeLessThan(10000);
      let bad = 0; for (let i = 0; i < g.position.count; i++) { p.fromBufferAttribute(g.position, i); if (!(p.length() < 1.35) || (p.z > 0.3 && Math.abs(p.y) < 0.03 && Math.abs(p.x) < 0.24)) bad++; } expect(bad, k + JSON.stringify(o)).toBe(0);
    }
  });
  it('keeps good values and drops broken ones', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK);
    expect(cleanLook({ hair: 2, skin: 99, eye: '1' })).toEqual({ ...DEFAULT_LOOK, hair: 2 }); expect(cleanLook({ hc: 10, face: { es: 9, zz: 1 } })).toEqual({ ...DEFAULT_LOOK, face: { ...FACE0, es: 9 } });
  });
});
