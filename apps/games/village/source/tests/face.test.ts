import { describe, expect, it } from 'vitest';
import { XYZ } from '../../../../chill/js/facemesh.js';
import { NV, align, cleanFace, solve, turned, type View } from '../src/face/build';
import { faceId, faceMail } from '../src/net/faces';
import { packLook, openLook } from '../src/low/person';

/** somebody's face: the standard one with a longer nose, wider jaw and deeper eyes */
const face = Float32Array.from(XYZ); for (let i = 0; i < NV; i++) { const [x, y, z] = [XYZ[3 * i], XYZ[3 * i + 1], XYZ[3 * i + 2]]; face[3 * i] = x * (y < -3 ? 1.15 : 1.03); if (Math.abs(x) < 1.3 && Math.abs(y) < 1.6) face[3 * i + 2] = z + 0.7; if (y > 2 && Math.abs(x) > 1.5) face[3 * i + 2] = z - 0.3; }
/** what the landmark model would say about it, seen turned by `yaw` from 45 cm; its depth is much less sure than its x and y */
const see = (yaw: number, squash = 1): View => {
  const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = 640, h = 480, D = 45, f = 620, lm = new Float32Array(NV * 3);
  for (let i = 0; i < NV; i++) { const x = face[3 * i], y = face[3 * i + 1], z = face[3 * i + 2], X = x * c + z * s, Z = -x * s + z * c, k = f / (D - Z); lm[3 * i] = 0.5 + (X * k) / w; lm[3 * i + 1] = 0.5 - (y * k) / h; lm[3 * i + 2] = (-(Z * squash) * f) / D / w; }
  return { lm, m: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, -D, 1], w, h, px: new Uint8ClampedArray(w * h * 4) };
};
const miss = (P: Float32Array) => { const a = align(P, face); let e = 0; for (let i = 0; i < NV; i++) { const q = [0, 1, 2].map((r) => a.s * (a.R[3 * r] * P[3 * i] + a.R[3 * r + 1] * P[3 * i + 1] + a.R[3 * r + 2] * P[3 * i + 2]) + a.t[r]); e += Math.hypot(q[0] - face[3 * i], q[1] - face[3 * i + 1], q[2] - face[3 * i + 2]); } return e / NV; };

describe('a scanned face', () => {
  it('knows which way the head is turned', () => { expect(turned(see(30).m).yaw).toBeCloseTo(30); expect(turned(see(-30).m).yaw).toBeCloseTo(-30); });
  it('comes back with its own shape (cm), and the side views put right a poor sense of depth', () => {
    expect(miss(solve([see(0), see(32), see(-32)]).P)).toBeLessThan(0.12);
    const one = miss(solve([see(0, 0.6)]).P), three = miss(solve([see(0, 0.6), see(32, 0.6), see(-32, 0.6)]).P); expect(three).toBeLessThan(one * 0.75);
    expect(three).toBeLessThan(miss(Float32Array.from(XYZ)));
  });
});
const good = { v: 1 as const, p: btoa('\0'.repeat(2808)), t: 'data:image/jpeg;base64,' + 'A'.repeat(30000), s: '#c89a80', e: btoa('\x80'.repeat(108)), hair: 3, hc: '#201810' };
describe('a face from somebody else', () => {
  it('only the exact shape gets in', () => {
    expect(cleanFace(good)).toEqual(good); expect(cleanFace({ ...good, x: 1 })).toEqual(good);
    for (const bad of [null, 1, {}, { ...good, v: 2 }, { ...good, t: 'https://x.test/a.jpg' }, { ...good, t: good.t + '"><img>' }, { ...good, s: 'red' }, { ...good, hair: 99 }, { ...good, p: good.p.slice(4) }, { ...good, t: good.t + 'A'.repeat(70000) }, { ...good, p: btoa('\x7f'.repeat(2808)) }]) expect(cleanFace(bad)).toBeNull();
  });
  it('travels in pieces, only when asked for, and only if it is the one that was announced', () => {
    const A = faceMail((_, m) => { B.on('a', JSON.parse(JSON.stringify(m))); return true; }, () => ({ id, face: good })), id = faceId(good), sent: unknown[] = [], B = faceMail((_, m) => { sent.push(m); return true; }, () => null);
    expect(B.get('a', id)).toBeNull(); B.get('a', id); expect(sent).toEqual([{ t: 'face?', id }]); A.on('b', sent[0]); expect(B.get('a', id)).toEqual(good);
    const C = faceMail(() => true, () => null); C.on('a', { t: 'face', id, i: 0, n: 1, d: btoa(JSON.stringify(good)) }); expect(C.get('a', id)).toBeNull(); // nobody asked
    C.get('a', 'zzzz'); C.on('a', { t: 'face', id: 'zzzz', i: 0, n: 1, d: btoa(JSON.stringify(good)) }); expect(C.get('a', 'zzzz')).toBeNull();
  });
  it('clothes travel as six digits', () => { const l = openLook('134215'); expect(packLook(l)).toBe('134215'); expect(openLook('999999')).toEqual(openLook(null)); expect(openLook('<b>')).toEqual(openLook(null)); });
});
