// What a villager can do besides walking: sitting, lying down, EP World's gestures (E) and dances (R), fitted to this little body.
import type * as THREE from 'three';
export interface Rig { body: THREE.Object3D; head: THREE.Object3D; arms: THREE.Object3D[]; feet: THREE.Object3D[]; /** whole figure: lift, lean */ all: THREE.Object3D }
export interface Move { k: string; n: string; /** seconds; 0 = until you walk */ d: number }
export const EMOTES: Move[] = [{ k: 'up', n: '따봉', d: 2.5 }, { k: 'down', n: '역따봉', d: 2.5 }, { k: 'cry', n: '눈물', d: 5 }, { k: 'clap', n: '박수', d: 3 }, { k: 'hello', n: '손 인사', d: 2.5 }, { k: 'laugh', n: '빵 터짐', d: 3 }, { k: 'heart', n: '하트', d: 3 }, { k: 'bow', n: '꾸벅', d: 2 }];
export const DANCES: Move[] = [{ k: 'dumchit', n: '둠칫둠칫', d: 0 }, { k: 'dance', n: '그루브', d: 0 }, { k: 'robot', n: '로봇', d: 0 }, { k: 'shuffle', n: '셔플', d: 0 }, { k: 'floss', n: '플로스', d: 0 }, { k: 'disco', n: '디스코', d: 0 }, { k: 'wave', n: '웨이브', d: 0 }, { k: 'hiproll', n: '실룩샐룩', d: 0 }];
/** one blow with the pickaxe or the axe, or a stroke of the shovel (the digit says which one); it lands at HIT_AT */
export const SWING = 0.52, HIT_AT = 0.3;
export const MOVES = new Map([...EMOTES, ...DANCES, ...['mine', 'chop', 'dig'].flatMap((k) => [1, 2, 3, 4].map((n) => k + n)).map((k): Move => ({ k, n: '', d: SWING }))].map((m) => [m.k, m]));
/** the tool a blow is struck with (tools.ts numbers), or 0 */
export const toolIn = (act: string | null | undefined) => { const m = /^(mine|chop|dig)([1-4])$/.exec(act ?? ''); return m ? { mine: 10, chop: 20, dig: 30 }[m[1] as 'mine']! + +m[2] : 0; };
export const KINDS = new Set([...MOVES.keys(), 'sit', 'ground', 'lie']);

const { sin, cos, abs, PI, min, floor } = Math, ease = (v: number) => { const k = Math.max(0, min(1, v)); return k * k * (3 - 2 * k); };
/** arm angles: f = forward and up, o = out to the side and up, both from hanging down */
const arm = (r: Rig, i: number, f: number, o: number, twist = 0) => r.arms[i].rotation.set(-f, twist, (i ? 1 : -1) * o);
const both = (r: Rig, f: number, o: number) => { arm(r, 0, f, o); arm(r, 1, f, o); };
/** t = seconds since it started; the same everywhere, so everyone sees the same move */
export function play(r: Rig, kind: string, t: number) {
  const { body: b, head: h, feet, all } = r, beat = (t * 110) / 60, p = beat * PI, s = sin(p), bounce = abs(s), into = ease(t / 0.25), step = (i: number, v: number) => { feet[i].rotation.x = v; };
  switch (toolIn(kind) ? kind.slice(0, -1) : kind) {
    case 'sit': step(0, -1.25 + sin(t * 2.1) * 0.12); step(1, -1.25 - sin(t * 2.1) * 0.12); both(r, 0.45, 0.12); all.position.y = -0.1; break;
    case 'ground': step(0, -1.35); step(1, -1.35); both(r, -0.35, 0.35); all.position.y = -0.1; b.rotation.x = -0.12; break;
    case 'lie': all.rotation.x = -PI / 2; all.position.set(0, 0.34, 0.6); both(r, 0.1, 0.5); step(0, 0.1); step(1, -0.05); break;
    case 'mine': { const a = t < HIT_AT ? ease(t / (HIT_AT * 0.62)) * (t < HIT_AT * 0.62 ? 1 : 1 - ((t - HIT_AT * 0.62) / (HIT_AT * 0.38)) ** 2) : 0, k = t < HIT_AT ? a : 0, down = t < HIT_AT * 0.62 ? 0 : t < HIT_AT ? 1 - a : 1 - ease((t - HIT_AT) / (SWING - HIT_AT)); arm(r, 0, 0.55 + k * 2.1 + down * 0.25, 0.04); arm(r, 1, 0.45 + k * 1.5 + down * 0.3, -0.2); b.rotation.x = -k * 0.2 + down * 0.3; b.rotation.y = -k * 0.18; h.rotation.x = k * 0.1 - down * 0.1; break; }
    case 'chop': { const k = t < HIT_AT ? ease(t / (HIT_AT * 0.6)) * (t < HIT_AT * 0.6 ? 1 : 1 - ((t - HIT_AT * 0.6) / (HIT_AT * 0.4)) ** 2) : 0, down = t < HIT_AT * 0.6 ? 0 : t < HIT_AT ? 1 - k : 1 - ease((t - HIT_AT) / (SWING - HIT_AT)); arm(r, 0, 0.95 + k * 0.9 - down * 0.1, 0.15 + k * 0.5); arm(r, 1, 0.95 + k * 0.7, -0.35); b.rotation.y = -k * 0.75 + down * 0.5; b.rotation.x = down * 0.16; h.rotation.y = k * 0.5 - down * 0.35; break; }
    // both hands on the handle: push it in low, then throw what it holds up and to the side
    case 'dig': { const q = HIT_AT * 0.55, back = t < q ? ease(t / q) : t < HIT_AT ? 1 - ease((t - q) / (HIT_AT - q)) : 0, toss = t < HIT_AT ? 0 : sin(ease((t - HIT_AT) / (SWING - HIT_AT)) * PI); arm(r, 0, 0.62 - back * 0.5 + toss * 0.75, 0.05 + toss * 0.1); arm(r, 1, 0.95 - back * 0.45 + toss * 0.55, -0.42); b.rotation.x = 0.3 - back * 0.14 - toss * 0.22; b.rotation.y = -back * 0.28 + toss * 0.4; b.position.z = -back * 0.05 + (t >= q && t < HIT_AT ? 0.05 : 0); h.rotation.x = 0.12; step(0, 0.12); step(1, -0.14); break; }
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
