// Scanned faces travel from person to person: everyone announces a short number for the face they wear, and whoever has not got it asks for it.
// Nothing is stored on a server.
import { cleanFace, type FaceData } from '../face/build';

const CHUNK = 12000;
/** the number of a face (same face = same number) */
export function faceId(f: FaceData) { let a = 0x811c9dc5, b = 0x1b873593; const s = f.p + f.e + f.t + f.s + f.hc + f.hair; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b + s.charCodeAt(i), 2654435761) ^ (b >>> 13); } return (a >>> 0).toString(36).slice(0, 6) + (b >>> 0).toString(36).slice(0, 6); }
type Send = (uid: string, m: unknown) => boolean;
export function faceMail(send: Send, mine: () => { id: string; face: FaceData } | null, now = () => Date.now()) {
  const known = new Map<string, FaceData>(), asked = new Map<string, number>(), told = new Map<string, number>(), parts = new Map<string, { id: string; n: number; got: (string | undefined)[] }>();
  return {
    /** the face with this number, asking its owner for it when we have not got it yet */
    get(uid: string, id: string | null): FaceData | null {
      if (!id) return null; const f = known.get(id); if (f) return f;
      const k = uid + id; if (now() - (asked.get(k) ?? -1e9) > 6000 && send(uid, { t: 'face?', id })) asked.set(k, now());
      return null;
    },
    on(uid: string, m: any) {
      if (m?.t === 'face?') {
        const f = mine(); if (!f || m.id !== f.id || now() - (told.get(uid) ?? -1e9) < 4000) return; told.set(uid, now());
        const j = JSON.stringify(f.face), n = Math.ceil(j.length / CHUNK); for (let i = 0; i < n; i++) send(uid, { t: 'face', id: f.id, i, n, d: btoa(j.slice(i * CHUNK, (i + 1) * CHUNK)) });
      } else if (m?.t === 'face') {
        const { id, i, n, d } = m; if (typeof id !== 'string' || !asked.has(uid + id) || !Number.isInteger(n) || n < 1 || n > 7 || !Number.isInteger(i) || i < 0 || i >= n || typeof d !== 'string' || d.length > CHUNK * 1.4) return;
        let p = parts.get(uid); if (!p || p.id !== id || p.n !== n) parts.set(uid, (p = { id, n, got: new Array(n).fill(undefined) })); p.got[i] = d;
        if (p.got.some((x) => x === undefined)) return; parts.delete(uid);
        try { const f = cleanFace(JSON.parse(p.got.map((x) => atob(x!)).join(''))); if (f && faceId(f) === id) { if (known.size > 40) known.delete(known.keys().next().value!); known.set(id, f); } } catch { /* broken: ask again later */ }
      }
    },
    forget(uid: string) { parts.delete(uid); told.delete(uid); for (const k of asked.keys()) if (k.startsWith(uid)) asked.delete(k); },
  };
}
