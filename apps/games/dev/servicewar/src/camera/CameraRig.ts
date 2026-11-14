import * as THREE from 'three';
import type { Character } from '../entities/Character';

/** 3인칭 어깨 시점 / 1인칭(손) 시점 */
export class CameraRig {
  firstPerson = false;
  yaw = 0;
  pitch = 0;
  readonly hands = new THREE.Group();
  private leftHand: THREE.Group;
  private rightHand: THREE.Group;
  private bob = 0;
  private throwT = 1;

  constructor(readonly camera: THREE.PerspectiveCamera) {
    const skin = new THREE.MeshLambertMaterial({ color: '#f6dfc4' });
    const sleeve = new THREE.MeshLambertMaterial({ color: '#ecb92a' });
    const makeHand = (side: number) => {
      const g = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.2), skin);
      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.12), skin);
      fingers.position.set(0, -0.005, -0.15);
      fingers.rotation.x = 0.25;
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), skin);
      thumb.position.set(-0.09 * side, 0.01, -0.05);
      thumb.rotation.y = 0.5 * side;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.4), skin);
      arm.position.set(0, -0.01, 0.28);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), sleeve);
      cuff.position.set(0, -0.01, 0.5);
      g.add(palm, fingers, thumb, arm, cuff);
      g.position.set(0.32 * side, -0.3, -0.5);
      g.rotation.set(0.15, 0.25 * side, -0.4 * side);
      return g;
    };
    this.leftHand = makeHand(-1);
    this.rightHand = makeHand(1);
    this.hands.add(this.leftHand, this.rightHand);
    this.hands.traverse((o) => ((o as THREE.Mesh).renderOrder = 10));
    this.hands.scale.setScalar(0.55);
    this.hands.position.set(0, -0.02, -0.08);
    camera.add(this.hands);
    this.hands.visible = false;
  }

  playThrow() {
    this.throwT = 0;
  }

  /** 카메라 정면 방향 */
  forward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  update(target: Character, dt: number, moving: boolean, meditating: boolean, fp = this.firstPerson) {
    const fwd = this.forward();
    const head = target.eye();
    this.hands.visible = fp && target.alive;
    if (fp) {
      this.camera.position.copy(head).addScaledVector(new THREE.Vector3(fwd.x, 0, fwd.z).normalize(), 0.12);
      if (meditating) this.camera.position.y -= 0.7;
    } else {
      const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const pivot = head.clone().addScaledVector(right, 0.6);
      const lift = target.kit?.heightOffset() ?? 0;
      pivot.y += 0.15 - lift * 0.12; // 궁 부양이 보이도록 카메라는 살짝 덜 올라가고 뒤로 빠짐
      this.camera.position.copy(pivot).addScaledVector(fwd, -(3.4 + lift * 0.45));
      if (this.camera.position.y < 0.3) this.camera.position.y = 0.3;
    }
    this.camera.lookAt(this.camera.position.clone().add(fwd));

    // 손 흔들림 + 던지기
    this.bob += dt * (moving ? 10 : 2);
    const amp = moving ? 0.02 : 0.006;
    this.throwT = Math.min(1, this.throwT + dt * 4);
    const punch = Math.sin(Math.min(1, this.throwT) * Math.PI);
    this.leftHand.position.y = -0.3 + Math.sin(this.bob) * amp;
    this.rightHand.position.y = -0.3 + Math.sin(this.bob + Math.PI) * amp + punch * 0.08;
    this.rightHand.position.z = -0.5 - punch * 0.25;
    this.rightHand.rotation.x = 0.15 - punch * 0.5;
    if (meditating) {
      // 명상: 두 손을 모은다
      this.leftHand.position.set(-0.12, -0.32, -0.42);
      this.rightHand.position.set(0.12, -0.32, -0.42);
    } else {
      this.leftHand.position.x = -0.32;
      this.leftHand.position.z = -0.5;
      this.rightHand.position.x = 0.32;
    }
  }
}
