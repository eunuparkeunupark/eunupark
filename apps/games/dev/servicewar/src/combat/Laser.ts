import * as THREE from 'three';

interface Shot { group: THREE.Group; ring: THREE.Mesh; flash: THREE.Mesh; t: number; len: number }

const LIFE = 0.28;

/** 궁극기 레이저 "찌직" 이펙트: 굵은 빔 + 착탄 지점 폭발 링. 판정은 킷에서 */
export class LaserFx {
  readonly group = new THREE.Group();
  private shots: Shot[] = [];
  private beamGeo: THREE.CylinderGeometry;

  constructor() {
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
    this.beamGeo.translate(0, 0.5, 0);
    this.beamGeo.rotateX(Math.PI / 2); // +Z 방향으로 길이
  }

  fire(from: THREE.Vector3, to: THREE.Vector3, blastRadius: number) {
    const g = new THREE.Group();
    const len = from.distanceTo(to);
    g.position.copy(from);
    g.lookAt(to);
    const add = (c: number, op: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending });
    const core = new THREE.Mesh(this.beamGeo, add(0xffffff, 1));
    core.scale.set(0.18, 0.18, len);
    const glow = new THREE.Mesh(this.beamGeo, add(0xff9a1f, 0.6));
    glow.scale.set(0.6, 0.6, len);
    const outer = new THREE.Mesh(this.beamGeo, add(0xff5a00, 0.25));
    outer.scale.set(1.3, 1.3, len);
    g.add(core, glow, outer);
    this.group.add(g);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 48), add(0xffb040, 0.9));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(to.x, Math.max(0.05, to.y < 0.6 ? 0.05 : to.y), to.z);
    ring.userData.max = blastRadius;
    this.group.add(ring);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), add(0xfff1c0, 0.8));
    flash.position.copy(to);
    this.group.add(flash);
    this.shots.push({ group: g, ring, flash, t: 0, len });
  }

  update(dt: number) {
    for (const s of this.shots) {
      s.t += dt;
      const k = Math.min(1, s.t / LIFE);
      const jitter = 1 + (Math.random() - 0.5) * 0.5 * (1 - k);
      s.group.children.forEach((m, i) => {
        const base = [0.18, 0.6, 1.3][i];
        m.scale.set(base * jitter * (1 - k * 0.7), base * jitter * (1 - k * 0.7), s.len);
        ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = [1, 0.6, 0.25][i] * (1 - k);
      });
      const R = s.ring.userData.max as number;
      s.ring.scale.setScalar(0.3 + k * R);
      (s.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      s.flash.scale.setScalar(0.4 + k * R * 0.6);
      (s.flash.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
    this.shots = this.shots.filter((s) => {
      if (s.t < LIFE) return true;
      this.group.remove(s.group, s.ring, s.flash);
      s.ring.geometry.dispose();
      s.flash.geometry.dispose();
      return false;
    });
  }
}
