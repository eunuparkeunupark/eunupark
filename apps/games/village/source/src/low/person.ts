// The Village character: the same low-poly person as EP World (apps/world/js/low: face, hair, clothes), here always in a white T-shirt and black trousers.
// The hair and its colour, the skin, the eyes and every part of the face (apps/world/js/low/facelook.js) can be chosen; never clothes, hats or ears. What is in the chosen slot is in the right hand (`tool`).
import * as THREE from 'three';
import { BROW, IRISES, SKINS } from '../../../../../world/js/low/face.js';
import { FACE0, cleanFace, openFace } from '../../../../../world/js/low/facelook.js';
import { HAIR } from '../../../../../world/js/low/hair.js';
import { K, shapes } from '../../../../../world/js/low/folk.js';
import { Lump as WLump } from '../../../../../world/js/low/kit.js';
import { patch, shade } from '../../../../../world/js/low/wear.js';
import { FLAT, Lump } from './kit';
import { hand } from './hands';
import { makeArmor, type Armor } from './armor';
import { levelOf, wearOf } from './species';
import { HIP, LEG, slim } from './slim';
import { forearm, leg, sleeve, trunk as shirt } from './body';
import { GRIPS, kindOf, toolMesh } from './tools';
import { SWING, aimed, blowIn, play, rest, swingOf, toolPose, type Hold, type Rig } from '../play/moves';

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
  /** the leather armour over the shirt: 0 none, or a number from species.ts */
  armor(n: number): void;
  /** in the water, out of my depth */
  swim(on: boolean): void;
  dispose(): void;
}

/** how big a tool is in their hands, how far in front of the wrist the handle sits, and the way it is carried */
const SIZE = 1.06, PALM = 0.034, CARRY = aimed([0, 0, 0], [-0.3, 0.86, 0.4], [-0.9, -0.2, 0.55]), FLAT_ON = aimed([0, 0, 0], [-0.3, 0.86, 0.4], [-0.35, 0, 1]) /* a shovel shows its blade, not its edge */, EYES2 = aimed([0, 0, 0], [0.12, 0.9, 0.42], [0.45, -0.2, 0.9]), EYES = aimed([0, 0, 0], [0.12, 0.9, 0.42], [0.5, -0.2, 0.85]), DOWN = new THREE.Vector3(0, -1, 0), FRONT = new THREE.Vector3(0, 0, 1);
/** an apron: a bib, a skirt and the string round the waist */
function apron(color: string) {
  const L = new WLump(4), d = shade(color, 0.86), o = 0.056; patch(L, -1.15, 1.15, 0.13, 0.44, o + 0.01, color, { cols: 6, rows: 2, base: 0 }); patch(L, 0, Math.PI * 2, 0.425, 0.465, o + 0.016, d, { cols: 16, base: 0 }); patch(L, -0.5, 0.5, 0.27, 0.36, o + 0.018, d, { cols: 2 });
  patch(L, -0.72, 0.72, 0.46, 0.665, o - 0.006, color, { cols: 4, base: 0 }); for (const s of [-1, 1]) patch(L, s * 0.62 - 0.09, s * 0.62 + 0.09, 0.66, 0.83, o - 0.008, d, { rows: 2, base: 0 }); return slim(L.geometry(K), K);
}
/** the head is a good deal smaller than EP World's; its chin stays where it sat on the body */
const HEAD_K = 0.736, HEAD_AT = 1.172 - 0.42 * (1 - HEAD_K);
export function makePerson(look: Look, more: { bd?: number; hc?: string; apron?: string; /** rubber gloves, in this colour */ glove?: string; ew?: string } = {}): Person {
  const root = new THREE.Group(), all = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), feet: THREE.Group[] = [], arms: THREE.Group[] = [];
  root.add(all); all.add(body); body.add(head); head.position.y = HEAD_AT; head.scale.setScalar(HEAD_K);
  // shapes() draws in EP World's unit: 1 / K brings it to ours. The shapes are shared, never thrown away
  const part = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(undefined, FLAT); m.scale.setScalar(1 / K); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const skull = part(head), gaze = part(head), hair = part(head), lids = [0, 1].map(() => part(head)), brows = [-1, 1].map((s) => part(head, s * BROW[0], BROW[1], BROW[2])), mouth = new Lump(3).ico(1, 1, '#3b1719', { tint: 0 }).mesh(false, false);
  mouth.visible = false; head.add(mouth);
  const solid = () => { const m = new THREE.Mesh(undefined, FLAT); m.castShadow = m.receiveShadow = true; return m; }, trunk = solid(), limbs: THREE.Mesh[][] = [], hands: THREE.Mesh[] = [], shoes: THREE.Mesh[] = [], far: THREE.Vector3[] = [];
  /** the tool and the fists that hold it, round the body: the arms reach for them */
  const kit = new THREE.Group(), fists = [solid(), solid()]; trunk.geometry = shirt(); body.add(trunk); kit.add(...fists); body.add(kit);
  for (const s of [-1, 1]) {
    const foot = new THREE.Group(); foot.position.set(s * HIP, LEG, 0); all.add(foot); feet.push(foot); const shoe = part(foot, 0, 0.058 - LEG, 0.052), l = solid(); shoe.scale.multiplyScalar(0.84); shoes.push(shoe); l.geometry = leg(); foot.add(l);
    const a = new THREE.Group(), h = new THREE.Vector3(s * 0.058, -0.354, 0.046), q = new THREE.Quaternion().setFromUnitVectors(DOWN, h.clone().normalize()); a.position.set(s * 0.204, 0.716, 0); body.add(a); arms.push(a); far.push(h);
    limbs.push([solid(), solid()]); for (const m of limbs[limbs.length - 1]) { m.quaternion.copy(q); a.add(m); } const m = solid(); m.position.copy(h); a.add(m); hands.push(m);
  }
  const LEN = far[0].length(), along = far.map((v) => v.clone().normalize()), D = new THREE.Vector3(), T = new THREE.Vector3(), Qi = new THREE.Quaternion();
  const stretch = (i: number, k: number) => { for (const m of limbs[i]) m.scale.y = k; hands[i].position.copy(far[i]).multiplyScalar(k); };
  /** fist i shut round the handle at height y of it, and its arm turned, and made a little longer or shorter, to get there */
  const reach = (i: number, y: number) => {
    const f = fists[i]; f.visible = true; hands[i].visible = false; f.position.set(0, y, 0); T.copy(f.position).applyQuaternion(kit.quaternion).add(kit.position); D.subVectors(T, arms[i].position); const l = D.length() || 1e-3; D.divideScalar(l);
    arms[i].quaternion.setFromUnitVectors(along[i], D); stretch(i, Math.max(0.3, (l - PALM) / LEN)); D.applyQuaternion(Qi.copy(kit.quaternion).invert()); f.rotation.set(0, Math.atan2(D.x, D.z), 0);
  };
  /** the tool is there: both hands on it, or only the right one */
  const grasp = (h: Hold, two: boolean) => { kit.position.copy(h.at); kit.quaternion.copy(h.q); const g = GRIPS[kindOf(has)!]; reach(0, g[1] * SIZE); if (two) reach(1, g[0] * SIZE); };
  /** carried in one hand, wherever that arm is now */
  const carry = (lean = has > 30 && has < 41 ? FLAT_ON.q : CARRY.q) => { const g = GRIPS[kindOf(has)!][1] * SIZE; T.copy(far[0]).applyQuaternion(arms[0].quaternion); D.copy(T).normalize(); kit.position.copy(T).addScaledVector(D, PALM).add(arms[0].position); kit.quaternion.copy(lean); reach(0, g); };
  const rig: Rig = { body, head, arms, feet, all };
  let held: THREE.Mesh | null = null, has = 0, wide = 1, coat: Armor | null = null, coatN = 0;
  const put = (m: THREE.Mesh, g: THREE.BufferGeometry | null) => { m.visible = !!g; if (g) m.geometry = g; };
  const set = (l: Look) => {
    const g = shapes(worn(l, more)) as any; put(skull, g.head); put(gaze, g.eyes); put(hair, g.hair); mouth.position.fromArray(g.mouth); wide = g.mouthW;
    for (const i of [0, 1]) { put(lids[i], g.lid[i]); lids[i].position.y = g.lidY; lids[i].visible = false; put(brows[i], g.brow[i]); limbs[i][0].geometry = sleeve(i ? 1 : -1); limbs[i][1].geometry = forearm(SKINS[l.skin], LEN); hands[i].geometry = hand(i ? 1 : -1, false, SKINS[l.skin], more.glove); fists[i].geometry = hand(i ? 1 : -1, true, SKINS[l.skin], more.glove); put(shoes[i], g.foot); }
  };
  set(look); if (more.apron) part(body).geometry = apron(more.apron);
  /** something gathered lies on the open hand */
  const offer = () => { T.copy(far[0]).applyQuaternion(arms[0].quaternion).add(arms[0].position); kit.position.set(T.x, T.y + 0.15, T.z + 0.03); kit.quaternion.identity(); };
  let acting = false, wet = false, dip = 0, phase = 0, swing = 0, said = 0, at: Hold | null = null;
  return {
    root, head, set, feetY: 0,
    pose(t, speed, air, dt, act = null, since = 0) {
      const blow = blowIn(act), tool = kindOf(has); if (blow) since %= swingOf(act); // someone who keeps at it is seen to strike again and again
      head.visible = trunk.visible = true; if (coat) { coat.root.visible = true; coat.beat(t, air, dt); } acting = !!act; kit.visible = true; rest(rig); fists[0].visible = fists[1].visible = false; hands[0].visible = hands[1].visible = true; stretch(0, 1); stretch(1, 1); at = null;
      if (act) { swing = 0; play(rig, act, since); if (blow?.kind && tool) { at = toolPose(blow.kind, (since * SWING) / swingOf(act)); grasp(at, blow.kind !== 'sword'); } else if (blow) for (const i of [0, 1]) { hands[i].visible = false; fists[i].visible = true; kit.position.set(0, 0, 0); kit.quaternion.identity(); fists[i].position.copy(far[i]).applyQuaternion(arms[i].quaternion).add(arms[i].position); fists[i].quaternion.setFromUnitVectors(FRONT, D.copy(along[i]).applyQuaternion(arms[i].quaternion)); } return; }
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (5 + speed * 1.3);
      const s = Math.sin(phase) * swing;
      if (air) { feet[0].rotation.x = -0.45; feet[1].rotation.x = 0.4; arms[0].rotation.set(-0.3, 0, -1.9); arms[1].rotation.set(-0.3, 0, 1.9); }
      else {
        feet[0].rotation.x = -s * 0.68; feet[1].rotation.x = s * 0.68; const calm = Math.sin(t * 1.9) * 0.05 * (1 - swing);
        arms[0].rotation.set(s * 0.95, 0, -calm); arms[1].rotation.set(-s * 0.95, 0, calm);
      }
      dip += ((wet ? 1 : 0) - dip) * (1 - Math.exp(-9 * dt)); if (dip > 0.02 && !air) { // swimming: flat on the water when I move, upright and paddling when I do not
        const go = dip * swing, tread = dip * (1 - swing), w = phase * 0.62; all.rotation.x = 1.28 * go; all.position.set(0, 0.5 * go + 0.1 * tread + Math.sin(t * 2.2) * 0.04 * dip, -0.85 * go); head.rotation.x = -0.95 * go; kit.visible = false;
        for (const i of [0, 1]) { const a = (w + i * Math.PI) % (Math.PI * 2); arms[i].rotation.set(-a * go - (0.55 + Math.sin(t * 3 + i * Math.PI) * 0.35) * tread, 0, (i ? 1 : -1) * (0.12 * go + 0.95 * tread)); feet[i].rotation.x = Math.sin(t * (4 + swing * 9) + i * Math.PI) * (0.4 * tread + 0.38 * go); }
        body.position.y = 0; body.rotation.set(0, Math.sin(w) * 0.22 * go, 0); return;
      }
      if (tool) { arms[0].rotation.set(-0.66 + s * 0.22, 0, -0.27 - Math.sin(t * 1.9) * 0.02); carry(); } else if (held) { arms[0].rotation.set(-1.12 + s * 0.12, 0, 0.12); offer(); }
      body.position.y = Math.abs(Math.cos(phase)) * 0.05 * swing + Math.sin(t * 1.9) * 0.008 * (1 - swing);
      body.rotation.set(swing * 0.07, 0, Math.sin(phase) * 0.035 * swing); head.rotation.z = Math.sin(t * 0.9) * 0.015 * (1 - swing);
    },
    inside(pitch) {
      head.visible = trunk.visible = false; if (coat) coat.root.visible = false;
      const c = Math.cos(pitch), n = Math.sin(pitch), y = 0.31 - 1.24, z = 0.16; body.rotation.set(pitch, 0, 0); body.position.set(0, 1.24 + y * c - z * n, y * n + z * c); // the arms turn with the view, about the eyes
      if (at) { const k = kindOf(has), low = k === 'shovel' ? -0.02 : k === 'hoe' ? 0.09 : 0.17; at.at.y += low; at.at.z += k === 'shovel' ? 0.13 : 0.06; grasp(at, true); return; } if (acting) return; // the strokes stay in sight
      const tool = kindOf(has); if (!held) for (const [i, a] of arms.entries()) a.rotation.set(-1.28 + a.rotation.x * 0.22, (i ? 1 : -1) * -0.1, (i ? 1 : -1) * -0.06);
      else { const sway = (arms[0].rotation.x + 0.62) * 0.2; arms[1].rotation.set(-1.28, -0.1, -0.06); arms[0].rotation.set(-1.5 + (tool ? sway : 0), 0.1, tool ? -0.12 : 0.16); if (tool) carry(tool === 'shovel' ? EYES2.q : EYES.q); else offer(); }
    },
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; for (const m of lids) { m.visible = shut > 0.02; m.scale.y = Math.max(0.001, shut) / K; } },
    talk(level, dt) { // the head swells a little, as in EP World, and the mouth opens
      said += (Math.min(1, level) - said) * (1 - Math.exp(-(level > said ? 26 : 12) * dt)); if (said < 0.01) said = 0;
      head.scale.setScalar(HEAD_K * (1 + said * 0.14)); mouth.visible = said > 0.06; mouth.scale.set((0.052 - said * 0.012) * wide, 0.008 + said * 0.036, 0.024);
    },
    tool(n) { if (n === has) return; has = n; held?.removeFromParent(); held = n ? toolMesh(n) : null; if (held) { held.scale.setScalar(kindOf(n) ? SIZE : 0.95); kit.add(held); } },
    armor(n) { if (n === coatN) return; coatN = n; coat?.root.removeFromParent(); const k = wearOf(n); coat = k && makeArmor(k, levelOf(n)); if (coat) body.add(coat.root); },
    swim(on) { wet = on; },
    dispose() { root.removeFromParent(); },
  };
}
