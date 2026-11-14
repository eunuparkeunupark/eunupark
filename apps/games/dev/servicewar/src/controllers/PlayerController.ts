import * as THREE from 'three';
import type { CameraRig } from '../camera/CameraRig';
import { CONFIG } from '../config';
import type { Input } from '../core/Input';
import type { Character } from '../entities/Character';
import type { World } from '../match/World';

/** 키보드/마우스 → Intent */
export class PlayerController {
  sensitivity = CONFIG.mouseSensitivity;

  constructor(private char: Character, private input: Input, private rig: CameraRig, private world: World) {}

  update() {
    const inp = this.input;
    const it = this.char.intent;
    const active = inp.active;
    this.rig.yaw -= inp.mouseDX * this.sensitivity;
    this.rig.pitch = THREE.MathUtils.clamp(this.rig.pitch - inp.mouseDY * this.sensitivity, -1.35, 1.35);

    const k = (c: string) => (active && inp.keys.has(c) ? 1 : 0);
    it.moveZ = k('KeyW') - k('KeyS');
    it.moveX = k('KeyD') - k('KeyA');
    it.jump = k('Space') === 1;
    it.yaw = this.rig.yaw;
    it.attack = active && (inp.buttons.has(0) || inp.wasClicked(0)); // 빠른 클릭도 놓치지 않게
    it.skill = active && (inp.wasClicked(2) || inp.wasPressed('KeyE'));
    it.ult = active && (inp.wasPressed('ShiftLeft') || inp.wasPressed('ShiftRight'));
    if (inp.wasPressed('ControlLeft') || inp.wasPressed('ControlRight') || inp.wasPressed('KeyV')) {
      this.rig.firstPerson = !this.rig.firstPerson;
    }

    // 조준점: 카메라 중심 레이가 처음 닿는 곳
    const cam = this.rig.camera;
    const origin = cam.position.clone();
    const dir = this.rig.forward();
    const range = 80;
    const hit = this.world.raycastEnemies(this.char, origin, dir, range, 0.2);
    let dist = range;
    if (hit) dist = hit.dist;
    else if (dir.y < -1e-3) dist = Math.min(range, -origin.y / dir.y);
    it.aimPoint.copy(origin).addScaledVector(dir, dist);
    return hit?.target ?? null;
  }
}
