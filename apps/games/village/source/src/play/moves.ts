// What a villager can do besides walking: sitting, lying down, EP World's gestures (E) and dances (R), fitted to this little body.
import * as THREE from 'three';
import { TIERS, isCode, type Kind } from '../low/tools';
export interface Rig { body: THREE.Object3D; head: THREE.Object3D; arms: THREE.Object3D[]; feet: THREE.Object3D[]; /** whole figure: lift, lean */ all: THREE.Object3D }
export interface Move { k: string; n: string; /** seconds; 0 = until you walk */ d: number }
export const EMOTES: Move[] = [{ k: 'up', n: '따봉', d: 2.5 }, { k: 'down', n: '역따봉', d: 2.5 }, { k: 'cry', n: '눈물', d: 5 }, { k: 'clap', n: '박수', d: 3 }, { k: 'hello', n: '손 인사', d: 2.5 }, { k: 'laugh', n: '빵 터짐', d: 3 }, { k: 'heart', n: '하트', d: 3 }, { k: 'bow', n: '꾸벅', d: 2 }];
export const DANCES: Move[] = [{ k: 'dumchit', n: '둠칫둠칫', d: 0 }, { k: 'dance', n: '그루브', d: 0 }, { k: 'robot', n: '로봇', d: 0 }, { k: 'shuffle', n: '셔플', d: 0 }, { k: 'floss', n: '플로스', d: 0 }, { k: 'disco', n: '디스코', d: 0 }, { k: 'wave', n: '웨이브', d: 0 }, { k: 'hiproll', n: '실룩샐룩', d: 0 }];
/** one blow: pickaxe, axe, shovel, hoe, sword (the digit says which one) or a bare fist. It is drawn to last SWING and lands at HIT_AT; wood is heavier going, so there it all takes longer */
export const SWING = 0.52, HIT_AT = 0.3, TIMES = [0.74, 0.62, 0.53, 0.46];
const BLOWS: Record<string, Kind> = { mine: 'pick', chop: 'axe', dig: 'shovel', till: 'hoe', slash: 'sword' }, FROM: Record<Kind, number> = { pick: 10, axe: 20, shovel: 30, hoe: 100, sword: 110 };
/** the move each tool makes */
export const BLOW: Record<Kind, string> = { pick: 'mine', axe: 'chop', shovel: 'dig', hoe: 'till', sword: 'slash' };
/** kind and tier of a blow; kind null = a fist */
export const blowIn = (act: string | null | undefined): { kind: Kind | null; tier: number } | null => { if (act === 'punch') return { kind: null, tier: 0 }; const m = /^(mine|chop|dig|till|slash)([1-4])$/.exec(act ?? ''); return m && { kind: BLOWS[m[1]], tier: +m[2] }; };
/** seconds one blow takes, and after how many it lands */
export const swingOf = (act: string | null | undefined) => { const b = blowIn(act); return b && b.tier ? TIMES[b.tier - 1] : SWING; };
export const hitAt = (act: string | null | undefined) => (HIT_AT * swingOf(act)) / SWING;
export const MOVES = new Map([...EMOTES, ...DANCES, ...['punch', ...Object.keys(BLOWS).flatMap((k) => TIMES.map((_, n) => k + (n + 1)))].map((k): Move => ({ k, n: '', d: swingOf(k) }))].map((m) => [m.k, m]));
/** the tool a blow is struck with (tools.ts numbers), or 0 */
export const toolIn = (act: string | null | undefined) => { const b = blowIn(act), n = b?.kind ? FROM[b.kind] + b.tier : 0; return isCode(n) && b!.tier <= TIERS ? n : 0; };
export const KINDS = new Set([...MOVES.keys(), 'sit', 'ground', 'lie']);

const { sin, cos, abs, PI, min, floor } = Math, ease = (v: number) => { const k = Math.max(0, min(1, v)); return k * k * (3 - 2 * k); };
/** arm angles: f = forward and up, o = out to the side and up, both from hanging down */
const arm = (r: Rig, i: number, f: number, o: number, twist = 0) => r.arms[i].rotation.set(-f, twist, (i ? 1 : -1) * o);
const both = (r: Rig, f: number, o: number) => { arm(r, 0, f, o); arm(r, 1, f, o); };
// ---------- both hands on the handle ----------
/** where the upper hand is (round the body's feet, its own right is -x), which way the handle points and which way the edge looks */
export interface Hold { at: THREE.Vector3; q: THREE.Quaternion }
type V = [number, number, number];
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M4 = new THREE.Matrix4();
/** a hold from a place, the way the handle points and roughly where the edge looks */
export const aimed = (at: V, up: V, edge: V): Hold => { Y.set(...up).normalize(); Z.set(...edge); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); return { at: new THREE.Vector3(...at), q: new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(X, Y, Z)) }; };
/** ready, drawn back, where it lands, and what comes after that */
const SWINGS: Record<Kind, [Hold, Hold, Hold, Hold]> = {
  pick: [aimed([-0.16, 0.6, 0.37], [-0.3, 0.8, 0.5], [0, -0.4, 1]), aimed([-0.33, 0.95, 0.15], [-0.5, 0.78, -0.42], [-0.1, 0.4, 1]), aimed([-0.07, 0.62, 0.43], [0.02, -0.02, 1], [0, -1, 0]), aimed([-0.07, 0.66, 0.42], [0, 0.18, 1], [0, -1, 0.2])],
  axe: [aimed([-0.18, 0.6, 0.36], [-0.5, 0.75, 0.4], [0.4, 0, 1]), aimed([-0.39, 0.74, 0.13], [-0.72, 0.5, -0.5], [-0.5, 0, 0.86]), aimed([-0.02, 0.63, 0.43], [0, 0.1, 1], [1, -0.15, 0]), aimed([0.02, 0.63, 0.42], [0.2, 0.12, 1], [1, -0.15, -0.2])],
  shovel: [aimed([-0.13, 0.52, 0.42], [-0.05, -0.72, 0.68], [0, 0.68, 0.72]), aimed([-0.15, 0.62, 0.38], [-0.08, -0.86, 0.48], [0, 0.5, 0.86]), aimed([-0.11, 0.44, 0.46], [-0.03, -0.78, 0.62], [0, 0.62, 0.78]), aimed([-0.1, 0.66, 0.44], [0.5, 0.12, 0.86], [0, 1, 0])],
  hoe: [aimed([-0.16, 0.58, 0.38], [-0.25, 0.6, 0.75], [0, -0.8, 0.6]), aimed([-0.27, 0.9, 0.24], [-0.4, 0.88, 0.05], [0, 0, 1]), aimed([-0.07, 0.54, 0.44], [-0.03, -0.42, 0.9], [0, -0.9, -0.42]), aimed([-0.08, 0.5, 0.34], [-0.03, -0.56, 0.82], [0, -0.82, -0.56])],
  sword: [aimed([-0.24, 0.58, 0.34], [-0.3, 0.86, 0.4], [0.3, -0.4, 1]), aimed([-0.36, 0.86, 0.12], [-0.5, 0.78, -0.4], [0.4, 0.3, 1]), aimed([-0.08, 0.62, 0.44], [0.12, 0.05, 1], [0.7, -0.75, 0]), aimed([0.08, 0.5, 0.38], [0.85, -0.3, 0.5], [0.1, -0.9, -0.5])],
};
const now: Hold = { at: new THREE.Vector3(), q: new THREE.Quaternion() };
const between = (a: Hold, b: Hold, k: number) => { now.at.lerpVectors(a.at, b.at, k); now.q.slerpQuaternions(a.q, b.q, k); return now; };
/** the tool, t (of SWING) into a blow; the arms reach for it */
export function toolPose(kind: Kind, t: number): Hold {
  const [rest, back, hit, end] = SWINGS[kind], u = HIT_AT * 0.64, v = HIT_AT + 0.07;
  return t < u ? between(rest, back, ease(t / u)) : t < HIT_AT ? between(back, hit, ((t - u) / (HIT_AT - u)) ** 2) : t < v ? between(hit, end, ease((t - HIT_AT) / (v - HIT_AT))) : between(end, rest, ease((t - v) / (SWING - v)));
}
/** t = seconds since it started; the same everywhere, so everyone sees the same move */
export function play(r: Rig, kind: string, t: number) {
  t *= blowIn(kind) ? SWING / swingOf(kind) : 1; const { body: b, head: h, feet, all } = r, beat = (t * 110) / 60, p = beat * PI, s = sin(p), bounce = abs(s), into = ease(t / 0.25), step = (i: number, v: number) => { feet[i].rotation.x = v; };
  const q = HIT_AT * 0.64, back = t < q ? ease(t / q) : t < HIT_AT ? 1 - ((t - q) / (HIT_AT - q)) ** 2 : 0, down = t < q ? 0 : t < HIT_AT ? 1 - back : 1 - ease((t - HIT_AT) / (SWING - HIT_AT)); // blows: drawn back, then down
  switch (toolIn(kind) ? kind.slice(0, -1) : kind) {
    case 'sit': step(0, -1.25 + sin(t * 2.1) * 0.12); step(1, -1.25 - sin(t * 2.1) * 0.12); both(r, 0.45, 0.12); all.position.y = -0.1; break;
    case 'ground': step(0, -1.35); step(1, -1.35); both(r, -0.35, 0.35); all.position.y = -0.1; b.rotation.x = -0.12; break;
    case 'lie': all.rotation.x = -PI / 2; all.position.set(0, 0.34, 0.6); both(r, 0.1, 0.5); step(0, 0.1); step(1, -0.05); break;
    case 'mine': b.rotation.x = -back * 0.16 + down * 0.3; b.rotation.y = -back * 0.2; h.rotation.x = back * 0.1 - down * 0.14; step(0, back * 0.1); step(1, -0.16); break;
    case 'chop': b.rotation.y = -back * 0.62 + down * 0.42; b.rotation.x = 0.05 + down * 0.12; h.rotation.y = back * 0.45 - down * 0.32; step(0, 0.1); step(1, -0.16); break;
    case 'slash': b.rotation.y = -back * 0.5 + down * 0.5; b.rotation.x = 0.04 + down * 0.14; h.rotation.y = back * 0.36 - down * 0.4; arm(r, 1, -0.2 - down * 0.35, 0.3); step(0, -0.14 - down * 0.14); step(1, 0.16); break;
    // push it in low, then throw what it holds up and to the side
    case 'dig': { const toss = t < HIT_AT ? 0 : sin(ease((t - HIT_AT) / (SWING - HIT_AT)) * PI); b.rotation.x = 0.26 - back * 0.1 + (t >= q && t < HIT_AT ? down * 0.1 : 0) - toss * 0.16; b.rotation.y = toss * 0.35; h.rotation.x = 0.1; step(0, 0.12); step(1, -0.18); break; }
    case 'till': b.rotation.x = 0.1 - back * 0.16 + down * 0.3; b.rotation.y = -back * 0.12; h.rotation.x = down * -0.06 + 0.06; step(0, 0.12); step(1, -0.16); break;
    case 'punch': arm(r, 0, 1.0 - back * 1.5 + down * 0.65, 0.1 + back * 0.25 - down * 0.25); arm(r, 1, 1.15 - down * 0.3, -0.12); b.rotation.y = -back * 0.45 + down * 0.5; b.rotation.x = 0.06 + down * 0.1; h.rotation.y = back * 0.35 - down * 0.35; step(0, 0.14); step(1, -0.16); break;
    case 'up': arm(r, 1, 1.5 * into, 0.05, 0); arm(r, 0, 0, 0.1); h.rotation.x = -0.05 + sin(t * 7) * 0.05 * into; b.position.y = abs(sin(t * 7)) * 0.02; break;
    case 'down': arm(r, 1, 1.5 * into, 0.05, 0); r.arms[1].rotation.z += PI * into; h.rotation.y = sin(t * 9) * 0.22 * into; break;
    case 'cry': both(r, 2.25 * into, -0.28 * into); h.rotation.x = 0.3 * into + sin(t * 16) * 0.02; b.position.y = abs(sin(t * 8)) * 0.025; b.rotation.x = 0.16 * into; break;
    case 'clap': { const c = abs(sin((t * PI) / 0.26)); both(r, 1.35, -0.42 + c * 0.55); b.position.y = (1 - c) * 0.015; break; }
    case 'hello': arm(r, 1, 0.1, (2.35 + sin(t * 13) * 0.35) * into); arm(r, 0, 0, 0.08); h.rotation.z = sin(t * 6.5) * 0.08; break;
    case 'laugh': both(r, 0.95, -0.25); h.rotation.x = -0.28 + sin(t * 22) * 0.06; b.rotation.x = -0.12 + sin(t * 11) * 0.08; b.position.y = abs(sin(t * 11)) * 0.04; break;
    case 'heart': both(r, 0.15, 2.75 * into); b.rotation.z = sin(t * 4) * 0.1; h.rotation.z = sin(t * 4) * 0.1; break;
    case 'bow': { const k = sin(min(1, t / 1.6) * PI); b.rotation.x = k * 0.75; b.position.z = -k * 0.08; h.rotation.x = k * 0.25; both(r, k * 0.1, 0.05); break; }
    case 'dumchit': b.position.y = -bounce * 0.05; h.rotation.x = bounce * 0.16; both(r, 0.75 + bounce * 0.35, 0.2); b.rotation.z = s * 0.06; break;
    case 'dance': { const up = floor(beat / 8) % 2 === 1; b.position.x = s * 0.1; b.position.y = bounce * 0.03; b.rotation.z = -s * 0.12; step(0, s > 0 ? -0.35 * s : 0); step(1, s < 0 ? 0.35 * s : 0); if (up) both(r, 0.2, 2.5 + s * 0.3); else { arm(r, 0, 0.9 + s * 0.6, 0.2); arm(r, 1, 0.9 - s * 0.6, 0.2); } h.rotation.z = s * 0.08; break; }
    case 'robot': { const q = floor(beat * 2) % 8, A = [[0, 1.5], [1.5, 1.5], [1.5, 0], [0.4, 0.9], [1.5, 1.5], [0, 1.5], [1.5, 0.3], [0.3, 1.5]][q]; arm(r, 0, A[0], q % 2 ? 0.9 : 0); arm(r, 1, A[1], q % 2 ? 0 : 0.9); h.rotation.y = [0.5, 0, -0.5, 0, 0.5, -0.5, 0, 0.3][q]; b.rotation.y = [0, 0.3, 0, -0.3][q % 4]; break; }
    case 'shuffle': step(0, s * 0.8); step(1, -s * 0.8); b.position.y = bounce * 0.07; b.rotation.x = 0.1; arm(r, 0, 0.7 - s * 0.8, 0.1); arm(r, 1, 0.7 + s * 0.8, 0.1); break;
    case 'floss': { const c = cos(p), side = floor(beat) % 4 < 2 ? 1 : -1; b.position.x = -c * 0.1; b.rotation.z = c * 0.14; arm(r, 0, side * 0.35, -c * 0.9); arm(r, 1, side * 0.35, c * 0.9); break; }
    case 'disco': { const up = 0.5 + 0.5 * s; arm(r, 1, 0.3 + up * 0.3, 0.3 + up * 2.2); arm(r, 0, 0.2, 0.6); b.rotation.y = s * 0.25; b.position.y = bounce * 0.03; h.rotation.y = -s * 0.2; break; }
    case 'wave': b.rotation.z = sin(p / 2) * 0.2; h.rotation.z = sin(p / 2 - 0.9) * 0.24; arm(r, 0, 0, 1.5 + sin(p / 2) * 0.5); arm(r, 1, 0, 1.5 + sin(p / 2 - 1.6) * 0.5); break;
    case 'hiproll': b.position.x = sin(p) * 0.08; b.position.z = cos(p) * 0.05; b.rotation.z = -sin(p) * 0.13; b.rotation.x = cos(p) * 0.1; both(r, 0.5, 0.75); h.rotation.z = sin(p) * 0.1; break;
  }
}
/** back to standing still */
export function rest(r: Rig) { r.all.position.set(0, 0, 0); r.all.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); r.body.rotation.set(0, 0, 0); r.head.rotation.set(0, 0, 0); for (const f of r.feet) f.rotation.set(0, 0, 0); for (const a of r.arms) a.rotation.set(0, 0, 0); }
