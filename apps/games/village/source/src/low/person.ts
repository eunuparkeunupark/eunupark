// The Village character: EP World's low-poly face and hair (apps/world/js/low) on its own body (body.ts), four heads tall, always in a white T-shirt and black trousers.
// Only the hairstyle, the skin and the eyes can be chosen. In the mine a pickaxe is in the right hand (`tool`).
import * as THREE from 'three';
import { BROW, IRISES, LID_Y, SKINS } from '../../../../../world/js/low/face.js';
import { HAIR } from '../../../../../world/js/low/hair.js';
import { K, shapes } from '../../../../../world/js/low/folk.js';
import { FORE, HEAD_AT, HEAD_K, HIP, SHIN, SHOULDER, STANCE, THIGH, UPPER, bodyIn, makeBody } from './body';
import { FLAT, Lump } from './kit';
import { pickaxe } from './mine';
import { axe } from './woods';
import { play, rest, type Rig } from '../play/moves';

export { IRISES, SKINS };
/** saved looks keep the number, so new styles go at the end */
export const HAIR_KEYS = ['buzz', 'hightop', 'spiky', 'bob', 'bun', 'pony', 'curly', 'part', 'slick', 'dandy', 'wolf', 'mush', 'dread', 'corn', 'long', 'wave', 'hipony', 'hime', 'braids', 'undercut', 'shag', 'midbang', 'longside', 'fullbang', 'curlmid', 'curllong', 'bangpony', 'twinwave', 'twinbun', 'topbun', 'sidebraid'];
export const HAIRS: string[] = HAIR_KEYS.map((k) => (HAIR as Record<string, string>)[k]);
/** the order the editor shows them in */
export const HAIR_ORDER = [0, 19, 9, 7, 8, 1, 2, 6, 10, 20, 11, 12, 13, 3, 21, 14, 23, 17, 15, 22, 24, 25, 5, 16, 26, 4, 29, 28, 27, 18, 30];
export interface Look { hair: number; skin: number; eye: number }
export const PARTS: { key: keyof Look; n: number }[] = [{ key: 'hair', n: HAIRS.length }, { key: 'skin', n: SKINS.length }, { key: 'eye', n: IRISES.length }];
export const DEFAULT_LOOK: Look = { hair: 0, skin: 0, eye: 0 };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out = { ...DEFAULT_LOOK };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}
/** six digits, to send along with where I am: skin, hair (ones, tens), eyes, 0, and a 9 that tells it from the looks of before (they ended in 0..5) */
export const packLook = (l: Look) => `${l.skin}${l.hair % 10}${Math.floor(l.hair / 10)}${l.eye}09`;
export const openLook = (s: string | null) => {
  if (!s || !/^\d{6}$/.test(s)) return cleanLook(null); const d = [...s].map(Number);
  return cleanLook(d[5] === 9 ? { skin: d[0], hair: d[1] + d[2] * 10, eye: d[3] } : { hair: d[1] + (d[2] >= 5 ? 10 : 0) });
};
/** the parts of this look, for shapes() */
const worn = (l: Look) => ({ hair: HAIR_KEYS[l.hair], hc: '#2a2320', fr: 0, ln: 0, bd: 0, skin: SKINS[l.skin], iris: IRISES[l.eye], top: 'tee', tc: '#ffffff', bot: 'pants', bc: '#000000', ow: null, ew: null, ch: null, wt: null });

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
  /** the tool in the right hand: 0 none, 1.. which pickaxe, AXE */
  tool(n: number): void;
  dispose(): void;
}

export const AXE = 9;
/** how high the eyes and the top of the head are while doing this */
export const eyesAt = (act?: string | null) => (act === 'lie' ? 0.45 : act === 'ground' ? 1.02 : act === 'sit' ? 1.26 : HEAD_AT), topAt = (act?: string | null) => (act === 'lie' ? 0.75 : eyesAt(act) + 0.33);

export function makePerson(look: Look): Person {
  const G = () => new THREE.Group(), root = G(), all = G(), waist = G(), body = G(), head = G(), feet: THREE.Group[] = [], knees: THREE.Group[] = [], arms: THREE.Group[] = [], elbows: THREE.Group[] = [];
  root.add(all); waist.position.y = HIP; all.add(waist); waist.add(body); body.add(head); head.position.y = HEAD_AT - HIP; head.scale.setScalar(HEAD_K);
  // EP World draws the head, hands and shoes in its own unit: 1 / K brings it to ours
  const part = (p: THREE.Object3D, x = 0, y = 0, z = 0, k = 1) => { const m = new THREE.Mesh(undefined, FLAT); m.scale.setScalar(k / K); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const skull = part(head), gaze = part(head), hair = part(head), lids = [0, 1].map(() => part(head, 0, LID_Y, 0)), brows = [-1, 1].map((s) => part(head, s * BROW[0], BROW[1], BROW[2])), mouth = new Lump(3).ico(1, 1, '#3b1719', { tint: 0 }).mesh(false, false);
  mouth.position.set(0, -0.283, 0.335); mouth.visible = false; head.add(mouth);
  const hands: THREE.Mesh[] = [], shoes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const leg = G(), knee = G(); leg.position.set(s * STANCE, HIP - 0.03, 0); all.add(leg); knee.position.y = -THIGH; leg.add(knee); feet.push(leg); knees.push(knee);
    const a = G(), e = G(); a.position.set(s * SHOULDER[0], SHOULDER[1] - HIP, 0); body.add(a); e.position.y = -UPPER; a.add(e); arms.push(a); elbows.push(e);
    shoes.push(part(knee, 0, -SHIN + 0.005, 0.045, 0.7)); hands.push(part(e, s * 0.012, -FORE - 0.042, 0.01, 0.7));
  }
  const trunk = makeBody(root, { waist, body, arms, elbows, feet, knees }); let flesh = bodyIn(SKINS[0]);
  const rig: Rig = { body, head, arms, elbows, feet, knees, all };
  let held: THREE.Mesh | null = null, has = 0;
  const put = (m: THREE.Mesh, g: THREE.BufferGeometry | null) => { m.visible = !!g; if (g) m.geometry = g; };
  const set = (l: Look) => {
    const w = worn(l), g = shapes(w) as any, b = bodyIn(w.skin); flesh = b; trunk.geometry = b.all; put(skull, g.head); put(gaze, g.eyes); put(hair, g.hair);
    for (const i of [0, 1]) { put(lids[i], g.lid[i]); lids[i].visible = false; put(brows[i], g.brow[i]); put(hands[i], g.hand[i]); put(shoes[i], g.foot); }
  };
  set(look);
  let acting = false, phase = 0, swing = 0, said = 0;
  return {
    root, head, set, feetY: 0,
    pose(t, speed, air, dt, act = null, since = 0) {
      if (held) { if (act === 'chop') held.rotation.set(1.3, 0, -0.5); else if (act?.startsWith('mine')) held.rotation.set(1.35, 0, 0); else held.rotation.set(0.35, 0, 0.25); } // swung, or carried
      head.visible = true; for (const f of feet) f.visible = true; trunk.geometry = flesh.all; acting = !!act; rest(rig); if (act) { swing = 0; play(rig, act, since); return; }
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (4.6 + speed * 1.15);
      const s = Math.sin(phase) * swing, c = Math.cos(phase) * swing;
      if (air) { feet[0].rotation.x = -0.95; knees[0].rotation.x = 1.25; feet[1].rotation.x = 0.15; knees[1].rotation.x = 0.75; arms[0].rotation.set(-0.5, 0, -0.95); arms[1].rotation.set(0.35, 0, 0.95); for (const e of elbows) e.rotation.x = -0.9; }
      else {
        feet[0].rotation.x = -s * 0.72; feet[1].rotation.x = s * 0.72; knees[0].rotation.x = 0.12 * swing + Math.max(0, c) * 1.05; knees[1].rotation.x = 0.12 * swing + Math.max(0, -c) * 1.05; const calm = 0.05 + Math.sin(t * 1.9) * 0.02 * (1 - swing);
        arms[0].rotation.set(s * 0.8, 0, -calm); arms[1].rotation.set(-s * 0.8, 0, calm); for (const e of elbows) e.rotation.x = -0.16 - swing * 0.95;
      }
      all.position.y = -0.03 * swing + Math.abs(Math.cos(phase)) * 0.045 * swing; body.position.y = Math.sin(t * 1.9) * 0.006 * (1 - swing);
      body.rotation.set(swing * 0.1, s * 0.16, 0); head.rotation.y = -s * 0.12; head.rotation.z = Math.sin(t * 0.9) * 0.015 * (1 - swing);
    },
    inside(pitch) {
      head.visible = false; for (const f of feet) f.visible = false; trunk.geometry = flesh.arms;
      const c = Math.cos(pitch), n = Math.sin(pitch), e = eyesAt() - HIP, y = 0.22 - e, z = 0.1; body.rotation.set(pitch, 0, 0); body.position.set(0, e + y * c - z * n, y * n + z * c); // the arms turn with the view, about the eyes
      if (!acting) for (const [i, a] of arms.entries()) { a.rotation.set(-0.95 + a.rotation.x * 0.2, 0, (i ? 1 : -1) * -0.12); elbows[i].rotation.set(-0.45, 0, 0); }
    },
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; for (const m of lids) { m.visible = shut > 0.02; m.scale.y = Math.max(0.001, shut) / K; } },
    talk(level, dt) { // the head swells a little, as in EP World, and the mouth opens
      said += (Math.min(1, level) - said) * (1 - Math.exp(-(level > said ? 26 : 12) * dt)); if (said < 0.01) said = 0;
      head.scale.setScalar(HEAD_K * (1 + said * 0.14)); mouth.visible = said > 0.06; mouth.scale.set(0.052 - said * 0.012, 0.008 + said * 0.036, 0.024);
    },
    tool(n) { if (n === has) return; has = n; held?.removeFromParent(); held = n === AXE ? axe() : n ? pickaxe(n) : null; if (held) { held.scale.setScalar(1.15); held.position.set(-0.012, -FORE - 0.045, 0.03); elbows[0].add(held); } },
    dispose() { root.removeFromParent(); trunk.skeleton.dispose(); },
  };
}
