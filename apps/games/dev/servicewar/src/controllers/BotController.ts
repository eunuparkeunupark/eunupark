import * as THREE from 'three';
import type { Character } from '../entities/Character';
import type { WhyStudyKit } from '../heroes/whyStudy';
import type { World } from '../match/World';

export type BotMode = 'fight' | 'strafe' | 'idle';

/** 단순 AI: 가장 가까운 적 추적 → 거리 유지하며 좌우 무빙 + 책 투척, 위기 시 Remind, 게이지 차면 궁 */
export class BotController {
  private strafeDir = Math.random() < 0.5 ? -1 : 1;
  private strafeTimer = 0;
  private reaction = 0;
  private target: Character | null = null;
  private aimError = new THREE.Vector3();
  private preferred = 9 + Math.random() * 6;
  private jumpTimer = 2 + Math.random() * 4;

  constructor(private char: Character, private world: World, private mode: BotMode = 'fight', private skill = 0.6) {}

  update(dt: number) {
    const c = this.char;
    const it = c.intent;
    it.attack = it.skill = it.ult = it.jump = false;
    it.moveX = it.moveZ = 0;
    if (!c.alive || this.mode === 'idle') return;

    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeDir *= -1;
      this.strafeTimer = 0.6 + Math.random() * 1.6;
      this.aimError.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2.2 * (1 - this.skill));
    }

    if (this.mode === 'strafe') {
      it.moveX = this.strafeDir;
      return;
    }

    this.reaction -= dt;
    if (this.reaction <= 0 || !this.target?.alive) {
      this.reaction = 0.5;
      this.target = this.pickTarget();
    }
    const t = this.target;
    if (!t) return;

    const to = t.position.clone().sub(c.position);
    to.y = 0;
    const dist = to.length();
    const desiredYaw = Math.atan2(to.x, to.z);
    // 부드럽게 회전
    let dy = desiredYaw - it.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    it.yaw += dy * Math.min(1, dt * (4 + this.skill * 6));

    if (dist > this.preferred + 2) it.moveZ = 1;
    else if (dist < this.preferred - 3) it.moveZ = -1;
    it.moveX = this.strafeDir;

    this.jumpTimer -= dt;
    if (this.jumpTimer <= 0) {
      it.jump = true;
      this.jumpTimer = 3 + Math.random() * 5;
    }

    // 조준: 몸통 + 오차 + 약간의 리드
    it.aimPoint.copy(t.chest()).add(this.aimError.clone().multiplyScalar(Math.min(1.5, dist / 10)));
    const facing = Math.abs(dy) < 0.35;
    const kit0 = c.kit as WhyStudyKit | null;
    // 궁 중엔 띄엄띄엄 레이저
    it.attack = facing && dist < 40 && (!kit0 || kit0.ult <= 0 || Math.random() < dt * 2.2);

    const kit = c.kit as WhyStudyKit | null;
    if (kit) {
      const recentlyHit = this.world.time - c.lastDamagedAt < 1;
      if (c.hp < c.maxHp * 0.4 && recentlyHit && kit.skillCd <= 0 && kit.ult <= 0 && Math.random() < dt * 2) it.skill = true;
      if (kit.remind > 0 && c.hp > c.maxHp * 0.6 && Math.random() < dt * 0.5) it.skill = true; // 회복은 없지만 가끔 일찍 풀기
      if (kit.ultCharge >= 100 && dist < 25 && facing && Math.random() < dt) it.ult = true;
    }
  }

  private pickTarget(): Character | null {
    let best: Character | null = null;
    let bestD = Infinity;
    for (const o of this.world.characters) {
      if (o === this.char || !o.alive || o.team === this.char.team) continue;
      const d = o.position.distanceToSquared(this.char.position);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }
}
