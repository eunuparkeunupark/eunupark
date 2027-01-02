// The animals of the village: they graze, hop and peck about, run or fight back when you hit them, and leave their hide behind. Mine alone, like the trees and the veins.
import * as THREE from 'three';
import { LOOKS } from './animals';
import { makeChips } from './chips';
import { FLAT, Lump, rng } from './kit';
import { POND, canStand, edge, inMine, shore, type Walls } from './land';
import { BEASTS, SPECIES, hideOf, type Hide, type Species } from './species';
import { code, toolMesh } from './tools';

export interface Animal { k: Species; x: number; y: number; z: number; ry: number; hp: number; /** seconds until it is back, 0 = alive */ gone: number; /** someone hit it, or came too close */ mad: boolean; /** hp shown over it until then */ shown: number; /** off the ground: hopping or flying */ up: number;
  hx: number; hz: number; home: number; tx: number; tz: number; wait: number; scare: number; stun: number; wind: number; rest: number; step: number; len: number; fly: boolean; kx: number; kz: number; red: number; dying: number; tilt: number; flap: number; going: boolean }
/** back = seconds until another one comes; aim = how far a sword reaches; lunge = seconds from rearing up to the bite */
export const WILD = { back: 50, aim: 2.1, lunge: 0.5, pause: 1.3, leash: 13, far: 62 };
interface Me { x: number; y: number; z: number; /** not now: in a window, fallen over, in the lobby */ safe?: boolean }
const turnTo = (a: Animal, want: number, k: number) => { a.ry += Math.atan2(Math.sin(want - a.ry), Math.cos(want - a.ry)) * Math.min(1, k); };

export function makeBeasts(scene: THREE.Scene, walls: Walls, floor: (x: number, z: number) => number) {
  const r = rng(311), group = new THREE.Group(); scene.add(group); const chips = makeChips(group, 32);
  /** in the pond the ones that swim lie in the water, the others never get there */
  const water = (x: number, z: number) => shore(x, z) < 0.15;
  const level = (k: Species, x: number, z: number) => (BEASTS[k].swim && water(x, z) ? Math.max(floor(x, z), POND.y - { duck: 0.1, frog: 0.08, croc: 0.26, turtle: 0.2 }[k as 'duck']) : floor(x, z));
  const fits = (k: Species, x: number, z: number) => { if (edge(x, z) > 0.93 || inMine(x, z) || !(BEASTS[k].swim || canStand(x, z))) return false; const [a, b] = walls.push(x, z); return Math.hypot(a - x, b - z) < 0.01; };
  const spot = (k: Species, hx: number, hz: number, d: number): [number, number] | null => { for (let i = 0; i < 24; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * d, x = hx + Math.cos(a) * q, z = hz + Math.sin(a) * q; if (fits(k, x, z)) return [x, z]; } return null; };
  const list: Animal[] = [];
  for (const k of SPECIES) for (const [hx, hz, home, n] of BEASTS[k].homes) for (let i = 0; i < n; i++) { const [x, z] = spot(k, hx, hz, home) ?? [hx, hz]; list.push({ k, x, z, y: level(k, x, z), ry: r() * 6.283, hp: BEASTS[k].hp, gone: 0, mad: false, shown: 0, up: 0, hx, hz, home, tx: x, tz: z, wait: r() * 5, scare: 0, stun: 0, wind: 0, rest: 0, step: r() * 6, len: 1, fly: false, kx: 0, kz: 0, red: 0, dying: 0, tilt: 0, flap: 0, going: false }); }
  // ---------- one instanced mesh for each piece of each kind: what nobody can see is not drawn ----------
  const kinds = SPECIES.map((k) => {
    const all = list.filter((a) => a.k === k), P = LOOKS[k], make = (draw: (L: Lump) => void, n: number) => { const L = new Lump(61); draw(L); const m = new THREE.InstancedMesh(L.geometry(), FLAT, n * all.length); m.setColorAt(0, new THREE.Color('#ffffff')); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; group.add(m); return m; };
    return { k, all, P, body: make(P.body, 1), legs: P.leg ? make(P.leg.draw, P.leg.at.length) : null, wings: P.wing ? make(P.wing.draw, 2) : null };
  });
  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), tone = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1), MIRROR = new THREE.Vector3(-1, 1, 1);
  /** the pieces of the one the cross rests on, for the line round it */
  let marked: Animal | null = null; const shape: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [], keep = (m: THREE.InstancedMesh, w: THREE.Matrix4) => shape.push({ g: m.geometry, m: w.clone() });
  const draw = (t: number, me: Me) => {
    shape.length = 0;
    for (const { all, P, body, legs, wings } of kinds) {
      let n = 0, l = 0, w = 0;
      for (const a of all) {
        if (a.gone && a.dying <= 0) continue; if (Math.hypot(a.x - me.x, a.z - me.z) > WILD.far) continue; const fall = a.gone ? Math.min(1, (1 - a.dying) / 0.35) : 0, s = (P.s ?? 1) * (a.gone ? Math.min(1, a.dying / 0.25) : 1), R = BEASTS[a.k].r;
        E.set(a.tilt, a.ry, fall * 1.5, 'YXZ'); M.compose(V.set(a.x, a.y + a.up + fall * R * 0.7, a.z), Q.setFromEuler(E), S.setScalar(Math.max(0.001, s))); body.setMatrixAt(n, M); if (a === marked) keep(body, M); tone.setRGB(1, 1 - a.red * 0.75, 1 - a.red * 0.75); body.setColorAt(n++, tone);
        if (legs) P.leg!.at.forEach((at, i) => { const two = P.leg!.at.length === 2, go = a.going && !a.fly ? Math.sin(a.step + ((two ? i : i === 0 || i === 3 ? 0 : 1) ? Math.PI : 0)) * 0.55 : a.fly ? 1.1 : 0; A.compose(V.set(...at), Q.setFromEuler(E.set(go, 0, 0, 'XYZ')), ONE); legs.setMatrixAt(l, B.multiplyMatrices(M, A)); if (a === marked) keep(legs, B); legs.setColorAt(l++, tone); });
        if (wings) for (const s of [1, -1]) { const beat = a.flap > 0.01 ? Math.sin(t * (a.k === 'pigeon' ? 26 : 34)) * 0.9 : 0, fold = (1 - a.flap) * 1.28; E.set(0, s * (1 - a.flap) * 0.95, s * (beat * a.flap - fold), 'ZYX'); A.compose(V.set(s * P.wing!.at[0], P.wing!.at[1], P.wing!.at[2]), Q.setFromEuler(E), s > 0 ? ONE : MIRROR); wings.setMatrixAt(w, B.multiplyMatrices(M, A)); if (a === marked) keep(wings, B); wings.setColorAt(w++, tone); }
      }
      for (const [m, c] of [[body, n], [legs, l], [wings, w]] as const) if (m) { m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
    }
  };
  // ---------- hides on the grass: they jump out, lie there, and come to you when you are close ----------
  const drops: { g: Hide; n: number; m: THREE.Mesh; x: number; y: number; z: number; t: number; a: number }[] = [];
  const shed = (a: Animal) => { const b = BEASTS[a.k], m = toolMesh(code(hideOf(a.k))); m.scale.setScalar(1.25); group.add(m); drops.push({ g: hideOf(a.k), n: b.drop, m, x: a.x, y: a.y + 0.4, z: a.z, t: 0, a: r() * 6.283 }); };
  const say: { k: Species; x: number; z: number; why: 'hurt' | 'dead' | 'bite' | 'mad' }[] = [];
  const scared = (a: Animal, me: Me, d: number, sec: number) => { a.scare = sec; const go = Math.atan2(a.x - me.x, a.z - me.z); for (let i = 0; i < 9; i++) { const q = go + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55 + (r() - 0.5) * 0.3, x = a.x + Math.sin(q) * d, z = a.z + Math.cos(q) * d; if (fits(a.k, x, z)) { a.tx = x; a.tz = z; a.wait = 0; return; } } const p = spot(a.k, a.hx, a.hz, a.home); if (p) [a.tx, a.tz] = p; a.wait = 0; };
  /** one step towards where it is going; false when it is there, or cannot go on */
  const go = (a: Animal, v: number, dt: number) => {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz), m = Math.min(d, v * dt); if (d < 0.08) return false; const nx = a.x + (dx / d) * m, nz = a.z + (dz / d) * m;
    if (a.fly) { a.x = nx; a.z = nz; } else { const [px, pz] = walls.push(nx, nz); if (edge(px, pz) > 0.94 || inMine(px, pz) || !(BEASTS[a.k].swim || canStand(px, pz)) || Math.hypot(px - a.x, pz - a.z) < m * 0.3) return false; a.x = px; a.z = pz; }
    turnTo(a, Math.atan2(dx, dz), dt * (a.scare > 0 || a.mad ? 12 : 4.5)); return true;
  };
  return {
    list, drops, group,
    /** sounds to make since the last time this was read */
    get said() { return say.splice(0); },
    /** the one a line goes round; its pieces as they were last drawn */
    mark(a: Animal | null) { marked = a; }, shape,
    /** can I reach it from here */
    reach(a: Animal, x: number, y: number, z: number) { return !a.gone && Math.hypot(a.x - x, a.z - z) - BEASTS[a.k].r < WILD.aim && Math.abs(a.y + a.up * 0.6 - y) < 1.7; },
    /** a blow lands on it; true when that was the last one */
    hit(a: Animal, points: number, me: Me) {
      if (a.gone) return false; const b = BEASTS[a.k], d = Math.hypot(a.x - me.x, a.z - me.z) || 1, ux = (a.x - me.x) / d, uz = (a.z - me.z) / d; a.hp = Math.max(0, a.hp - points); a.red = 1; a.shown = 6; a.stun = 0.3; a.wind = 0; const k = 3.4 / (0.6 + b.r); a.kx = ux * k; a.kz = uz * k;
      chips.burst(a.x, a.y + b.r + 0.1, a.z, ux, uz, a.hp ? 5 : 14, b.hide); if (!a.hp) { a.gone = WILD.back; a.dying = 1; a.mad = false; a.fly = false; shed(a); say.push({ k: a.k, x: a.x, z: a.z, why: 'dead' }); return true; }
      say.push({ k: a.k, x: a.x, z: a.z, why: 'hurt' }); if (b.mad) a.mad = true; else { scared(a, me, b.gait === 'bird' ? 7 : 6, 4); a.fly = b.gait === 'bird'; a.len = Math.max(0.5, Math.hypot(a.tx - a.x, a.tz - a.z)); } return false;
    },
    /** nearest living one of these kinds, for the guide */
    closest(x: number, z: number, ok: (k: Species) => boolean) { return list.reduce<Animal | null>((b, a) => (a.gone || !ok(a.k) || (b && Math.hypot(a.x - x, a.z - z) >= Math.hypot(b.x - x, b.z - z)) ? b : a), null); },
    update(t: number, dt: number, me: Me, bite: (points: number, from: Animal) => void = () => {}, got: (g: Hide, n: number) => void = () => {}) {
      for (const a of list) {
        const b = BEASTS[a.k]; a.red = Math.max(0, a.red - dt * 4); if (a.shown > 0) a.shown -= dt;
        if (a.gone) { if (a.dying > 0) a.dying -= dt; a.up = Math.max(0, a.up - dt * 4); a.gone -= dt; if (a.gone <= 0) { const p = spot(a.k, a.hx, a.hz, a.home), q = p ?? [a.hx, a.hz]; if (Math.hypot(q[0] - me.x, q[1] - me.z) < 7) { a.gone = 2; continue; } Object.assign(a, { x: q[0], z: q[1], tx: q[0], tz: q[1], gone: 0, hp: b.hp, mad: false, scare: 0, stun: 0, wind: 0, tilt: 0, red: 0, shown: 0, up: 0, dying: 0, wait: 1 }); a.y = level(a.k, a.x, a.z); } continue; }
        const dx = me.x - a.x, dz = me.z - a.z, near = Math.hypot(dx, dz); if (near > WILD.far) continue; a.going = false; a.tilt *= Math.exp(-8 * dt);
        if (Math.abs(a.kx) + Math.abs(a.kz) > 0.05) { const x = a.x + a.kx * dt, z = a.z + a.kz * dt; if (fits(a.k, x, z)) { a.x = x; a.z = z; } const q = Math.exp(-7 * dt); a.kx *= q; a.kz *= q; }
        if (a.scare > 0) a.scare -= dt; if (a.rest > 0) a.rest -= dt; const calm = !!me.safe;
        if (!calm && !a.mad && b.mad?.near && near < b.mad.near && Math.hypot(me.x - a.hx, me.z - a.hz) < WILD.leash) { a.mad = true; say.push({ k: a.k, x: a.x, z: a.z, why: 'mad' }); }
        if (a.mad && (calm || near > 16 || Math.hypot(a.x - a.hx, a.z - a.hz) > WILD.leash)) { a.mad = false; a.wind = 0; a.tx = a.hx; a.tz = a.hz; a.wait = 0; }
        if (!a.mad && a.hp < b.hp && a.shown <= 0) a.hp = Math.min(b.hp, a.hp + b.hp * 0.15 * dt);
        if (a.stun > 0) a.stun -= dt;
        else if (a.mad) { // after me: up close it rears up, and a moment later it bites
          turnTo(a, Math.atan2(dx, dz), dt * (a.wind > 0 ? 3 : 9)); const reach = b.r + 0.75 + (a.k === 'croc' ? 0.45 : 0);
          if (a.wind > 0) { a.wind -= dt; a.tilt = -0.3 * Math.sin(Math.min(1, a.wind / WILD.lunge) * Math.PI); if (a.wind <= 0) { a.rest = WILD.pause; a.tilt = 0.28; a.kx = (dx / (near || 1)) * 2.4; a.kz = (dz / (near || 1)) * 2.4; say.push({ k: a.k, x: a.x, z: a.z, why: 'bite' }); if (near < reach + 0.55 && Math.abs(me.y - a.y) < 1.1) bite(b.mad!.bite, a); } }
          else if (near < reach) { if (a.rest <= 0) a.wind = WILD.lunge; } else { a.tx = me.x; a.tz = me.z; a.going = go(a, b.run, dt); a.step += dt * b.run * 3.2; }
        } else {
          // the small ones keep a little away from you, until you are really quick
          if (!calm && !b.mad && near < 1.3 && a.scare <= 0 && a.rest <= 0) { scared(a, me, b.gait === 'bird' ? 5 : 2.6, 1.2); a.rest = 3; a.fly = b.gait === 'bird'; a.len = Math.max(0.5, Math.hypot(a.tx - a.x, a.tz - a.z)); }
          if (a.wait > 0) { a.wait -= dt; if (b.gait !== 'hop' && a.k !== 'croc') a.tilt += ((Math.sin(t * 0.8 + a.hx + a.step) > 0.35 ? (a.k === 'chicken' || a.k === 'pigeon' ? 0.5 + Math.sin(t * 13) * 0.16 : 0.07) : 0) - a.tilt) * Math.min(1, dt * 9); }
          else {
            const v = a.fly || a.scare > 0 ? b.run : b.walk; a.going = go(a, v, dt); a.step += dt * v * (b.r < 0.3 ? 9 : 5.5);
            if (!a.going) { a.fly = false; const quick = a.scare > 0 && b.gait !== 'bird'; a.wait = quick ? 0.1 : b.gait === 'hop' ? 0.5 + r() * 2.5 : 1.5 + r() * 5; if (quick) scared(a, me, 5, a.scare); else { const p = spot(a.k, a.hx, a.hz, a.home); if (p) { const q = Math.hypot(p[0] - a.x, p[1] - a.z), c = Math.min(1, 4.5 / (q || 1)), x = a.x + (p[0] - a.x) * c, z = a.z + (p[1] - a.z) * c; if (fits(a.k, x, z)) { a.tx = x; a.tz = z; } } } }
          }
        }
        if (!a.mad && !a.fly && near < b.r + 0.32 && near > 0.01) { const k = b.r + 0.32 - near, x = a.x - (dx / near) * k, z = a.z - (dz / near) * k; if (fits(a.k, x, z)) { a.x = x; a.z = z; } } // not inside me
        const f = level(a.k, a.x, a.z); a.y += (f - a.y) * Math.min(1, dt * 14); a.flap += ((a.fly || (a.k === 'chicken' && a.scare > 0 && a.going) ? 1 : 0) - a.flap) * Math.min(1, dt * 12);
        if (b.gait === 'hop' && a.going) { const q = (a.step / 5.6) % 1; a.up = Math.sin(q * Math.PI) * (a.k === 'frog' ? 0.5 : 0.28); a.tilt = (q - 0.5) * 0.7; } else if (a.fly) { const q = 1 - Math.min(1, Math.hypot(a.tx - a.x, a.tz - a.z) / a.len); a.up += (Math.sin(Math.max(0.12, q) * Math.PI) * 2.3 - a.up) * Math.min(1, dt * 7); } else a.up = Math.max(0, a.up - dt * 3.5);
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i], f = floor(d.x, d.z) + 0.2, dx = me.x - d.x, dz = me.z - d.z, q = Math.hypot(dx, dz); d.t += dt; if (d.t < 0.55) { d.x += Math.sin(d.a) * 0.8 * dt; d.z += Math.cos(d.a) * 0.8 * dt; d.y = Math.max(f, d.y + (3.2 - d.t * 11) * dt); }
        else if (q < 3.2 && !me.safe && Math.abs(me.y - d.y) < 3) { const k = Math.min(1, (dt * 9) / (q || 1)); d.x += dx * k; d.z += dz * k; d.y += (me.y + 0.7 - d.y) * Math.min(1, dt * 8); if (q < 0.5) { d.m.removeFromParent(); drops.splice(i, 1); got(d.g, d.n); continue; } } else d.y += (f + Math.sin(t * 2.4 + d.a) * 0.05 + 0.1 - d.y) * Math.min(1, dt * 8);
        if (d.t > 120) { d.m.removeFromParent(); drops.splice(i, 1); continue; } d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(-0.5, t * 1.5 + d.a, 0);
      }
      chips.update(dt); draw(t, me);
    },
  };
}
