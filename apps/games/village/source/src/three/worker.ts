// The little helpers: white body, round head, dot eyes, a hat (straw fedora on farms, hard hat elsewhere).
import * as THREE from 'three';
import { TRIP } from '../core/data';
import type { ItemId } from '../core/data';
import { ball, box, cyl, group, itemMesh, mat, shadowy } from './kit';

export interface Worker {
  root: THREE.Group;
  body: THREE.Group; // bends when digging
  hand: THREE.Group; // holds the carried item
  carried: ItemId | null;
}

export function makeWorker(hat: 'straw' | 'hard'): Worker {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.26, 12), mat('#FFFFFF', { flat: false, rough: 0.6 }));
  torso.position.y = 0.13;
  const head = ball(0.105, '#FFFFFF', [0, 0.34, 0], 2);
  head.material = mat('#FFFFFF', { flat: false, rough: 0.6 });
  const eyeL = ball(0.018, '#111111', [-0.038, 0.35, 0.092], 1);
  const eyeR = ball(0.018, '#111111', [0.038, 0.35, 0.092], 1);
  const hatG = hat === 'straw'
    ? group(cyl(0.17, 0.17, 0.012, '#8B5E3C', [0, 0.41, 0], 16), cyl(0.075, 0.095, 0.08, '#8B5E3C', [0, 0.42, 0], 12), cyl(0.097, 0.097, 0.015, '#5B3A22', [0, 0.425, 0], 12))
    : group(cyl(0.14, 0.14, 0.012, '#F2C230', [0, 0.405, 0.02], 16), ball(0.105, '#F2C230', [0, 0.41, 0], 1, [1, 0.75, 1]));
  body.add(shadowy(torso), head, eyeL, eyeR, hatG);
  const hand = new THREE.Group();
  hand.position.set(0, 0.24, 0.13);
  body.add(hand);
  root.add(body);
  root.scale.setScalar(1.25);
  return { root, body, hand, carried: null };
}

export function setCarry(w: Worker, item: ItemId | null) {
  if (w.carried === item) return;
  w.hand.clear();
  if (item) { const m = itemMesh(item, 0.85); w.hand.add(m); }
  w.carried = item;
}

const tmp = new THREE.Vector3();
/** place a worker along its round trip: drop → walk out → dig → carry back */
export function poseWorker(w: Worker, p: number, drop: THREE.Vector3, dig: THREE.Vector3, item: ItemId, t: number) {
  let pos: THREE.Vector3, face: THREE.Vector3, bend = 0, carrying = false, moving = false;
  if (p < TRIP.drop) { // just set the item down on the mat
    pos = drop; face = dig; bend = Math.sin((p / TRIP.drop) * Math.PI) * 0.4;
  } else if (p < TRIP.dig0) {
    const k = (p - TRIP.drop) / (TRIP.dig0 - TRIP.drop);
    pos = tmp.lerpVectors(drop, dig, k).clone(); face = dig; moving = true;
    face = tmp.copy(dig).sub(drop).add(pos).clone();
  } else if (p < TRIP.dig1) { // dig: three quick bows
    pos = dig; face = tmp.copy(dig).multiplyScalar(2).sub(drop).clone();
    const k = (p - TRIP.dig0) / (TRIP.dig1 - TRIP.dig0);
    bend = Math.abs(Math.sin(k * Math.PI * 3)) * 0.45;
    carrying = k > 0.85;
  } else {
    const k = (p - TRIP.dig1) / (1 - TRIP.dig1);
    pos = tmp.lerpVectors(dig, drop, k).clone(); moving = true; carrying = true;
    face = tmp.copy(drop).sub(dig).add(pos).clone();
  }
  w.root.position.set(pos.x, pos.y + (moving ? Math.abs(Math.sin(t * 14 + w.root.id)) * 0.05 : 0), pos.z);
  const dx = face.x - pos.x, dz = face.z - pos.z;
  if (dx * dx + dz * dz > 1e-6) w.root.rotation.y = Math.atan2(dx, dz);
  w.body.rotation.x = bend;
  w.body.rotation.z = moving ? Math.sin(t * 14 + w.root.id) * 0.08 : 0;
  setCarry(w, carrying ? item : null);
  w.hand.position.y = carrying && moving ? 0.27 : 0.2;
}

/** tiny shovel/pick prop next to a plot sign etc. */
export const shovel = () => group(box(0.02, 0.3, 0.02, '#7A5532', [0, 0, 0]), box(0.08, 0.1, 0.012, '#9AA3AA', [0, -0.08, 0]));
