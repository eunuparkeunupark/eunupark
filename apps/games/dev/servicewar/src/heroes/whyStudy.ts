import * as THREE from 'three';
import { segmentSegment } from '../combat/geometry';
import { LaserFx } from '../combat/Laser';
import { CONFIG } from '../config';
import type { Character, Kit, KitHud } from '../entities/Character';
import type { World } from '../match/World';

/** WhyStudy 수치 (밸런스 조정은 여기서) */
export const WHY_STUDY = {
  bookDamage: 12,
  attackCooldown: 0.45,
  remindReduction: 0.8,
  remindDuration: 8,
  remindCooldown: 14,
  // 궁: Shift로 발동 → 높이 떠서 좌클릭 5번 레이저
  ultShots: 5,
  laserDamage: 30, // 발당
  laserInterval: 0.35,
  laserRange: 70,
  laserBeamRadius: 2.5, // 빔 축 주변 판정 반경
  laserBlastRadius: 3.5, // 착탄 지점 폭발 반경
  ultDuration: 8, // 최대 체공 시간
  levitateHeight: 6,
  ultMoveMultiplier: 0.5,
};

export class WhyStudyKit implements Kit {
  attackCd = 0;
  skillCd = 0;
  remind = 0;
  ult = 0;
  ultShots = 0;
  ultCharge = 0;
  lift = 0;
  private shotCd = 0;
  private queued = false;
  private fx = new LaserFx();

  constructor(private owner: Character, private world: World) {
    world.scene.add(this.fx.group);
  }

  reset() {
    this.attackCd = this.skillCd = this.remind = this.ult = this.lift = this.ultShots = 0;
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
    return this.ult <= 0 && this.lift <= 0;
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
      ultShots: this.ultShots,
    };
  }

  update(dt: number) {
    const o = this.owner;
    const it = o.intent;
    this.fx.update(dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.shotCd = Math.max(0, this.shotCd - dt);
    if (this.ult <= 0) this.addUltCharge(CONFIG.ultChargePerSecond * dt);

    // 우클릭: Remind (다시 누르면 취소)
    if (this.remind > 0) {
      this.remind = Math.max(0, this.remind - dt);
      if (it.skill) this.remind = 0;
    } else if (it.skill && this.skillCd <= 0 && this.ult <= 0) {
      this.remind = WHY_STUDY.remindDuration;
      this.skillCd = WHY_STUDY.remindCooldown;
    }

    // Shift: Respect of Studying
    if (it.ult && this.ultCharge >= 100 && this.ult <= 0) {
      this.ult = WHY_STUDY.ultDuration;
      this.ultShots = WHY_STUDY.ultShots;
      this.ultCharge = 0;
      this.remind = 0;
      this.shotCd = 0.6; // 떠오르는 동안 잠깐
      this.queued = false;
      o.velocityY = 0;
    }

    if (this.ult > 0) {
      this.ult = Math.max(0, this.ult - dt);
      if (it.attack) this.queued = true; // 쿨 중에 누른 클릭도 기억했다가 발사
      if (this.queued && this.shotCd <= 0 && this.ultShots > 0) {
        this.queued = false;
        this.fireLaser();
        this.ultShots--;
        this.shotCd = WHY_STUDY.laserInterval;
        if (this.ultShots === 0) this.ult = Math.min(this.ult, 0.5); // 다 쏘면 곧 하강
      }
      if (this.ult <= 0) this.ultShots = 0;
    }

    const targetLift = this.ult > 0 ? WHY_STUDY.levitateHeight : 0;
    const rate = this.ult > 0 ? 2.5 : 1.6;
    this.lift += (targetLift - this.lift) * Math.min(1, dt * rate);
    if (this.ult <= 0 && this.lift < 0.02) this.lift = 0;

    // 좌클릭: 책 던지기 (궁 중엔 레이저)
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

  /** 광범위 레이저 한 발: 빔 축 주변 + 착탄 지점 폭발 */
  private fireLaser() {
    const o = this.owner;
    const fwd = new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    const origin = o.eye().addScaledVector(fwd, 0.3);
    origin.y -= 0.1;
    const dir = o.intent.aimPoint.clone().sub(origin);
    if (dir.lengthSq() < 0.01) dir.copy(fwd);
    dir.normalize();
    let len = WHY_STUDY.laserRange;
    if (dir.y < -1e-3) len = Math.min(len, -origin.y / dir.y);
    const end = origin.clone().addScaledVector(dir, len);
    for (const c of this.world.characters) {
      if (!c.alive || c.team === o.team) continue;
      const [a, b] = c.capsule();
      const nearBeam = segmentSegment(origin, end, a, b).dist < WHY_STUDY.laserBeamRadius;
      const nearBlast = segmentSegment(end, end, a, b).dist < WHY_STUDY.laserBlastRadius;
      if (nearBeam || nearBlast) this.world.dealDamage(o, c, WHY_STUDY.laserDamage, 'laser');
    }
    this.fx.fire(origin, end, WHY_STUDY.laserBlastRadius);
    o.playThrow();
  }
}
