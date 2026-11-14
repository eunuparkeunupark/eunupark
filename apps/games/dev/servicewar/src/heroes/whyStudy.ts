import * as THREE from 'three';
import { LaserBeam } from '../combat/Laser';
import { CONFIG } from '../config';
import type { Character, Kit, KitHud } from '../entities/Character';
import type { World } from '../match/World';

/** WhyStudy 수치. 데미지/지속시간은 기획서(WhySelf.pdf) 값, 쿨다운 등은 임시 튜닝값 */
export const WHY_STUDY = {
  bookDamage: 3,
  attackCooldown: 0.45,
  remindReduction: 0.3,
  remindDuration: 8,
  remindCooldown: 14,
  laserDps: 5,
  ultDuration: 7,
  levitateHeight: 1.5,
  laserRange: 45,
  laserRadius: 0.35,
  ultMoveMultiplier: 0.45,
};

export class WhyStudyKit implements Kit {
  attackCd = 0;
  skillCd = 0;
  remind = 0;
  ult = 0;
  ultCharge = 0;
  lift = 0;
  laserTarget: Character | null = null;
  private beam = new LaserBeam();

  constructor(private owner: Character, private world: World) {
    world.scene.add(this.beam.group);
  }

  reset() {
    this.attackCd = this.skillCd = this.remind = this.ult = this.lift = 0;
    this.beam.hide();
  }

  addUltCharge(v: number) {
    if (this.ult > 0) return;
    this.ultCharge = Math.min(100, this.ultCharge + v);
  }

  damageTakenMultiplier() {
    return this.remind > 0 ? 1 - WHY_STUDY.remindReduction : 1;
  }

  moveSpeedMultiplier() {
    if (this.remind > 0) return 0;
    if (this.ult > 0) return WHY_STUDY.ultMoveMultiplier;
    return 1;
  }

  canJump() {
    return this.ult <= 0;
  }

  heightOffset() {
    return this.lift;
  }

  animOverride() {
    return this.remind > 0 ? 'Sitting' : null;
  }

  hud(): KitHud {
    return {
      attackCd: this.attackCd,
      skillCd: this.skillCd,
      skillCdMax: WHY_STUDY.remindCooldown,
      skillActive: this.remind,
      ultCharge: this.ultCharge,
      ultActive: this.ult,
    };
  }

  update(dt: number) {
    const o = this.owner;
    const it = o.intent;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    if (this.ult <= 0) this.addUltCharge(CONFIG.ultChargePerSecond * dt);

    // 우클릭: Remind (다시 누르면 취소)
    if (this.remind > 0) {
      this.remind = Math.max(0, this.remind - dt);
      if (it.skill) this.remind = 0;
    } else if (it.skill && this.skillCd <= 0 && this.ult <= 0) {
      this.remind = WHY_STUDY.remindDuration;
      this.skillCd = WHY_STUDY.remindCooldown;
    }

    // R: Respect of Studying
    if (it.ult && this.ultCharge >= 100 && this.ult <= 0) {
      this.ult = WHY_STUDY.ultDuration;
      this.ultCharge = 0;
      this.remind = 0;
      o.velocityY = 0;
    }

    const targetLift = this.ult > 0 ? WHY_STUDY.levitateHeight : 0;
    this.lift += (targetLift - this.lift) * Math.min(1, dt * 3);
    if (this.ult <= 0 && this.lift < 0.01) this.lift = 0;

    if (this.ult > 0) {
      this.ult = Math.max(0, this.ult - dt);
      this.fireLaser(dt);
      if (this.ult <= 0) this.beam.hide();
    } else {
      this.beam.hide();
      this.laserTarget = null;
    }

    // 좌클릭: 책 던지기
    if (it.attack && this.attackCd <= 0 && this.remind <= 0 && this.ult <= 0) {
      this.attackCd = WHY_STUDY.attackCooldown;
      const fwd = new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
      const right = new THREE.Vector3(-Math.cos(o.yaw), 0, Math.sin(o.yaw));
      const from = o.position.clone().add(new THREE.Vector3(0, 1.45, 0)).addScaledVector(right, 0.3).addScaledVector(fwd, 0.45);
      const dir = it.aimPoint.clone().sub(from);
      if (dir.lengthSq() < 0.01) dir.copy(fwd);
      this.world.spawnBook(o, from, dir.normalize());
      o.playThrow();
    }
  }

  private fireLaser(dt: number) {
    const o = this.owner;
    const fwd = new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    const origin = o.eye().addScaledVector(fwd, 0.3);
    origin.y -= 0.12;
    const dir = o.intent.aimPoint.clone().sub(origin);
    if (dir.lengthSq() < 0.01) dir.copy(fwd);
    dir.normalize();
    let len = WHY_STUDY.laserRange;
    if (dir.y < -1e-3) len = Math.min(len, -origin.y / dir.y);
    const hit = this.world.raycastEnemies(o, origin, dir, len, WHY_STUDY.laserRadius);
    this.laserTarget = hit?.target ?? null;
    if (hit) {
      len = hit.dist;
      this.world.dealDamage(o, hit.target, WHY_STUDY.laserDps * dt, 'laser');
    }
    this.beam.set(origin, origin.clone().addScaledVector(dir, len), this.world.time);
  }
}
