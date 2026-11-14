import * as THREE from 'three';

/** 궁극기 레이저 빔 비주얼 (판정은 킷에서 World.raycastEnemies로) */
export class LaserBeam {
  readonly group = new THREE.Group();
  private core: THREE.Mesh;
  private glow: THREE.Mesh;
  private tip: THREE.Mesh;

  constructor() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    geo.translate(0, 0.5, 0);
    geo.rotateX(Math.PI / 2); // +Z 방향으로 길이
    this.core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
    this.glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.tip = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.group.add(this.core, this.glow, this.tip);
    this.group.visible = false;
  }

  set(from: THREE.Vector3, to: THREE.Vector3, t: number) {
    const len = from.distanceTo(to);
    this.group.visible = true;
    this.group.position.copy(from);
    this.group.lookAt(to);
    const pulse = 1 + Math.sin(t * 40) * 0.15;
    this.core.scale.set(0.06 * pulse, 0.06 * pulse, len);
    this.glow.scale.set(0.16 * pulse, 0.16 * pulse, len);
    this.tip.position.set(0, 0, len);
    this.tip.scale.setScalar(pulse);
  }

  hide() {
    this.group.visible = false;
  }
}
