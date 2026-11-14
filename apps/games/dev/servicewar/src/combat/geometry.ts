import * as THREE from 'three';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** 두 선분 p1q1, p2q2 사이 최단거리 (Ericson, Real-Time Collision Detection 5.1.9). s는 첫 선분 매개변수 0..1 */
export function segmentSegment(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3) {
  const d1 = new THREE.Vector3().subVectors(q1, p1);
  const d2 = new THREE.Vector3().subVectors(q2, p2);
  const r = new THREE.Vector3().subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s: number, t: number;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = clamp01(f / e); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-9) { t = 0; s = clamp01(-c / a); }
    else {
      const b = d1.dot(d2);
      const den = a * e - b * b;
      s = den !== 0 ? clamp01((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp01(-c / a); }
      else if (t > 1) { t = 1; s = clamp01((b - c) / a); }
    }
  }
  const c1 = p1.clone().addScaledVector(d1, s);
  const c2 = p2.clone().addScaledVector(d2, t);
  return { dist: c1.distanceTo(c2), s };
}

/** 반직선(정규화된 dir, 길이 range)과 선분 ab: 최단거리와 반직선상 거리 */
export function raySegmentDistance(origin: THREE.Vector3, dir: THREE.Vector3, range: number, a: THREE.Vector3, b: THREE.Vector3) {
  const end = origin.clone().addScaledVector(dir, range);
  const r = segmentSegment(origin, end, a, b);
  return { dist: r.dist, along: r.s * range };
}
