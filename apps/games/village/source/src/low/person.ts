// The Village character: the same low-poly person as EP World (apps/world/js/low: face, hair, clothes), here always in a white T-shirt and black trousers.
// The hair and its colour, the skin, the eyes and every part of the face (apps/world/js/low/facelook.js) can be chosen; never clothes, hats or ears. What is in the chosen slot is in the right hand (`tool`).
import * as THREE from 'three';
import { BROW, IRISES, SKINS } from '../../../../../world/js/low/face.js';
import { FACE0, cleanFace, openFace } from '../../../../../world/js/low/facelook.js';
import { HAIR } from '../../../../../world/js/low/hair.js';
import { K, handAt, shapes } from '../../../../../world/js/low/folk.js';
import { Lump as WLump } from '../../../../../world/js/low/kit.js';
import { patch, shade } from '../../../../../world/js/low/wear.js';
import { FLAT, Lump } from './kit';
import { toolMesh } from './tools';
import { play, rest, toolIn, type Rig } from '../play/moves';

export { IRISES, SKINS };
/** saved looks keep the number, so new styles go at the end */
export const HAIR_KEYS = ['buzz', 'hightop', 'spiky', 'bob', 'bun', 'pony', 'curly', 'part', 'slick', 'dandy', 'wolf', 'mush', 'dread', 'corn', 'long', 'wave', 'hipony', 'hime', 'braids', 'undercut', 'shag', 'midbang', 'longside', 'fullbang', 'curlmid', 'curllong', 'bangpony', 'twinwave', 'twinbun', 'topbun', 'sidebraid'];
export const HAIRS: string[] = HAIR_KEYS.map((k) => (HAIR as Record<string, string>)[k]);
/** the order the editor shows them in */
export const HAIR_ORDER = [0, 19, 9, 7, 8, 1, 2, 6, 10, 20, 11, 12, 13, 3, 21, 14, 23, 17, 15, 22, 24, 25, 5, 16, 26, 4, 29, 28, 27, 18, 30];
/** the first one is how hair always was; ten at most, it travels as one digit */
export const HAIR_COLORS = ['#2a2320', '#4b2f20', '#7d4d2b', '#b58450', '#e2bd6c', '#d6d2cb', '#b6492c', '#862338', '#2f5d98', '#dc8aa5'];
export type Face = Record<string, number>;
export interface Look { hair: number; hc: number; skin: number; eye: number; face: Face }
export type Part = Exclude<keyof Look, 'face'>;
export const PARTS: { key: Part; n: number }[] = [{ key: 'hair', n: HAIRS.length }, { key: 'hc', n: HAIR_COLORS.length }, { key: 'skin', n: SKINS.length }, { key: 'eye', n: IRISES.length }];
export const DEFAULT_LOOK: Look = { hair: 0, hc: 0, skin: 0, eye: 0, face: FACE0 as Face };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out: Look = { ...DEFAULT_LOOK, face: cleanFace(o.face) as Face };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}
/** six digits, to send along with where I am (the face goes apart, packFace): skin, hair (ones, tens), eyes, hair colour, and a 9 that tells it from the looks of before (they ended in 0..5) */
export const packLook = (l: Look) => `${l.skin}${l.hair % 10}${Math.floor(l.hair / 10)}${l.eye}${l.hc}9`;
export const openLook = (s: string | null, fc = ''): Look => {
  const face = openFace(fc); if (!s || !/^\d{6}$/.test(s)) return cleanLook({ face }); const d = [...s].map(Number);
  return cleanLook(d[5] === 9 ? { skin: d[0], hair: d[1] + d[2] * 10, eye: d[3], hc: d[4], face } : { hair: d[1] + (d[2] >= 5 ? 10 : 0), face });
};
/** the parts of this look, for shapes(); `more` is only for the village's own people */
const worn = (l: Look, more: object) => ({ hair: HAIR_KEYS[l.hair], hc: HAIR_COLORS[l.hc], face: l.face, fr: 0, ln: 0, bd: 0, skin: SKINS[l.skin], iris: IRISES[l.eye], top: 'tee', tc: '#ffffff', bot: 'pants', bc: '#000000', ow: null, ew: null, ch: null, wt: null, ...more });

export interface Person {
  root: THREE.Group; head: THREE.Group; feetY: number;
  set(l: Look): void;
  /** act = a move from play/moves.ts that began `since` seconds ago */
  pose(t: number, speed: number, air: boolean, dt: number, act?: string | null, since?: number): void;
  /** seen from its own eyes: no head, hands held up in front */
  inside(pitch: number): void;
  blink(t: number): void;
  /** how loud this one is talking, 0..1 */
  talk(level: number, dt: number): void;
  /** what is in the right hand: 0 nothing, or a number from tools.ts */
  tool(n: number): void;
  dispose(): void;
}

/** the smith's apron: a bib, a skirt and the string round the waist */
function apron(color: string) {
  const L = new WLump(4), d = shade(color, 0.86), o = 0.056; patch(L, -1.15, 1.15, 0.13, 0.44, o + 0.01, color, { cols: 6, rows: 2, base: 0 }); patch(L, 0, Math.PI * 2, 0.425, 0.465, o + 0.016, d, { cols: 16, base: 0 }); patch(L, -0.5, 0.5, 0.27, 0.36, o + 0.018, d, { cols: 2 });
  patch(L, -0.72, 0.72, 0.46, 0.665, o - 0.006, color, { cols: 4, base: 0 }); for (const s of [-1, 1]) patch(L, s * 0.62 - 0.09, s * 0.62 + 0.09, 0.66, 0.83, o - 0.008, d, { rows: 2, base: 0 }); return L.geometry(K);
}
/** the head is a little smaller than EP World's; its chin stays where it sat on the body */
const HEAD_K = 0.92, HEAD_AT = 1.172 - 0.42 * (1 - HEAD_K);
export function makePerson(look: Look, more: { bd?: number; hc?: string; apron?: string } = {}): Person {
  const root = new THREE.Group(), all = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), feet: THREE.Group[] = [], arms: THREE.Group[] = [];
  root.add(all); all.add(body); body.add(head); head.position.y = HEAD_AT; head.scale.setScalar(HEAD_K);
  // shapes() draws in EP World's unit: 1 / K brings it to ours. The shapes are shared, never thrown away
  const part = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(undefined, FLAT); m.scale.setScalar(1 / K); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const skull = part(head), gaze = part(head), hair = part(head), lids = [0, 1].map(() => part(head)), brows = [-1, 1].map((s) => part(head, s * BROW[0], BROW[1], BROW[2])), mouth = new Lump(3).ico(1, 1, '#3b1719', { tint: 0 }).mesh(false, false);
  mouth.visible = false; head.add(mouth);
  const trunk = part(body), limbs: THREE.Mesh[][] = [], hands: THREE.Mesh[] = [], shoes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const foot = new THREE.Group(); foot.position.set(s * 0.17, 0.34, 0); all.add(foot); feet.push(foot); shoes.push(part(foot, 0, 0.066 - 0.34, 0.08));
    const a = new THREE.Group(), h = handAt(s).map((v: number) => v / K) as [number, number, number], q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...h).normalize()); a.position.set(s * 0.18, 0.72, 0); body.add(a); arms.push(a);
    limbs.push([part(a), part(a)]); for (const m of limbs[limbs.length - 1]) m.quaternion.copy(q); hands.push(part(a, ...h));
  }
  const rig: Rig = { body, head, arms, feet, all };
  let held: THREE.Mesh | null = null, has = 0, wide = 1, digging = false;
  const put = (m: THREE.Mesh, g: THREE.BufferGeometry | null) => { m.visible = !!g; if (g) m.geometry = g; };
  const set = (l: Look) => {
    const g = shapes(worn(l, more)) as any; put(skull, g.head); put(gaze, g.eyes); put(hair, g.hair); put(trunk, g.body[0]); mouth.position.fromArray(g.mouth); wide = g.mouthW;
    for (const i of [0, 1]) { put(lids[i], g.lid[i]); lids[i].position.y = g.lidY; lids[i].visible = false; put(brows[i], g.brow[i]); put(limbs[i][0], g.arm[i][0]); put(limbs[i][1], g.arm[i][1]); put(hands[i], g.hand[i]); put(shoes[i], g.foot); }
  };
  set(look); if (more.apron) part(body).geometry = apron(more.apron);
  let acting = false, phase = 0, swing = 0, said = 0;
  return {
    root, head, set, feetY: 0,
    pose(t, speed, air, dt, act = null, since = 0) {
      if (held) { held.scale.setScalar(1.2); held.position.set(-0.15, -0.35, 0.06); const k = Math.floor(toolIn(act) / 10); digging = k === 3; if (k === 2) held.rotation.set(1.3, 0, -0.5); else if (k === 1) held.rotation.set(1.35, 0, 0); else if (k === 3) held.rotation.set(2.15, 0, 0.1); else if (has > 40) held.rotation.set(0.5, 0, 0); else held.rotation.set(-0.25, 0, 0.5); } // carried, or swung
      head.visible = trunk.visible = true; acting = !!act; rest(rig); if (act) { swing = 0; play(rig, act, since); return; }
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (5 + speed * 1.3);
      const s = Math.sin(phase) * swing;
      if (air) { feet[0].rotation.x = -0.45; feet[1].rotation.x = 0.4; arms[0].rotation.set(-0.3, 0, -1.9); arms[1].rotation.set(-0.3, 0, 1.9); }
      else {
        feet[0].rotation.x = -s * 0.75; feet[1].rotation.x = s * 0.75; const calm = Math.sin(t * 1.9) * 0.05 * (1 - swing);
        arms[0].rotation.set(s * 0.95, 0, -calm); arms[1].rotation.set(-s * 0.95, 0, calm);
      }
      body.position.y = Math.abs(Math.cos(phase)) * 0.05 * swing + Math.sin(t * 1.9) * 0.008 * (1 - swing);
      body.rotation.set(swing * 0.07, 0, Math.sin(phase) * 0.035 * swing); head.rotation.z = Math.sin(t * 0.9) * 0.015 * (1 - swing);
    },
    inside(pitch) {
      head.visible = trunk.visible = false;
      const c = Math.cos(pitch), n = Math.sin(pitch), y = 0.31 - 1.24, z = 0.16; body.rotation.set(pitch, 0, 0); body.position.set(0, 1.24 + y * c - z * n, y * n + z * c); // the arms turn with the view, about the eyes
      if (!acting) for (const [i, a] of arms.entries()) a.rotation.set(-1.28 + a.rotation.x * 0.22, (i ? 1 : -1) * -0.1, (i ? 1 : -1) * -0.06);
      if (held && acting && digging) for (const a of arms) a.rotation.x -= 0.5; // the strokes stay in sight
      if (held && !acting) { if (has > 40) { held.scale.setScalar(0.5); held.position.set(-0.11, -0.44, 0.1); held.rotation.set(1.75, 0, -0.1); } else { held.scale.setScalar(0.8); held.rotation.set(2.05, has > 30 ? 0.5 : 0, -0.5); } } // standing up out of the hand, leaning in
    },
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; for (const m of lids) { m.visible = shut > 0.02; m.scale.y = Math.max(0.001, shut) / K; } },
    talk(level, dt) { // the head swells a little, as in EP World, and the mouth opens
      said += (Math.min(1, level) - said) * (1 - Math.exp(-(level > said ? 26 : 12) * dt)); if (said < 0.01) said = 0;
      head.scale.setScalar(HEAD_K * (1 + said * 0.14)); mouth.visible = said > 0.06; mouth.scale.set((0.052 - said * 0.012) * wide, 0.008 + said * 0.036, 0.024);
    },
    tool(n) { if (n === has) return; has = n; held?.removeFromParent(); held = n ? toolMesh(n) : null; if (held) arms[0].add(held); },
    dispose() { root.removeFromParent(); },
  };
}
