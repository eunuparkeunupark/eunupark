import * as THREE from 'three';
import { instantiate } from '../assets/Assets';
import { headMesh } from '../assets/Icons';
import { CONFIG } from '../config';
import type { HeroInfo } from '../heroes/roster';

/** 컨트롤러(플레이어 입력 / 봇 AI / 추후 네트워크)가 매 프레임 채우는 의도 */
export interface Intent {
  moveX: number; // -1..1 (오른쪽 +)
  moveZ: number; // -1..1 (앞 +)
  jump: boolean;
  yaw: number; // 바라보는 방향 (rad)
  aimPoint: THREE.Vector3; // 조준 지점 (월드)
  attack: boolean; // 누르고 있는 동안 true
  skill: boolean; // 이번 프레임에 눌렀으면 true
  ult: boolean; // 이번 프레임에 눌렀으면 true
}

export interface KitHud {
  attackCd: number;
  skillCd: number;
  skillCdMax: number;
  skillActive: number; // 남은 지속시간 (0이면 비활성)
  ultCharge: number; // 0..100
  ultActive: number; // 남은 지속시간
  ultShots: number; // 남은 레이저 발수
}

export interface Kit {
  update(dt: number): void;
  damageTakenMultiplier(): number;
  moveSpeedMultiplier(): number; // 0이면 이동 불가
  canJump(): boolean;
  heightOffset(): number;
  animOverride(): string | null;
  addUltCharge(v: number): void;
  hud(): KitHud;
  reset(): void;
}

export type Team = 0 | 1;
export const TEAM_COLORS = ['#3d8bff', '#ff4d4d'];

export class Character {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly actions: Record<string, THREE.AnimationAction> = {};
  readonly head: THREE.Group;
  private headBone: THREE.Object3D | null;
  private headOffset = new THREE.Quaternion();
  private flashMats: THREE.MeshLambertMaterial[] = [];
  private hitFlash = 0;
  readonly ring: THREE.Mesh;
  private shield: THREE.Mesh;
  private baseAnim = '';
  private overrideAnim: string | null = null;

  hp = CONFIG.maxHp;
  maxHp = CONFIG.maxHp;
  alive = true;
  velocityY = 0;
  groundY = 0; // 발 높이 (점프)
  yaw = 0;
  kit: Kit | null = null;
  dummy = false; // 허수아비 (공격 안 함, 자동 회복)
  lastDamagedAt = -999;
  deadAt = 0;
  intent: Intent = {
    moveX: 0, moveZ: 0, jump: false, yaw: 0, aimPoint: new THREE.Vector3(), attack: false, skill: false, ult: false,
  };

  constructor(
    readonly hero: HeroInfo,
    readonly team: Team,
    readonly name: string,
    readonly isPlayer = false,
  ) {
    const inst = instantiate(hero.model, hero.colors);
    this.model = inst.model;
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const [name, clip] of Object.entries(inst.clips)) {
      this.actions[name] = this.mixer.clipAction(clip);
    }
    const once = (n: string) => {
      const a = this.actions[n];
      if (!a) return;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    };
    once('Death');
    once('Sitting');
    once('Jump');
    const pu = this.actions.PunchUpper;
    if (pu) {
      pu.setLoop(THREE.LoopOnce, 1);
      pu.clampWhenFinished = false;
    }

    this.headBone = this.model.getObjectByName('Head') ?? null;
    const hm = headMesh(hero.icon, hero.color);
    this.head = hm.group;
    this.flashMats.push(hm.materials[0]);
    this.model.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) if ((x as THREE.MeshLambertMaterial).isMeshLambertMaterial) this.flashMats.push(x as THREE.MeshLambertMaterial);
    });
    // 바인드 포즈 기준 머리 본 회전 → 정면(+Z) 보정값
    if (this.headBone) {
      this.model.updateMatrixWorld(true);
      this.headOffset.copy(this.headBone.getWorldQuaternion(new THREE.Quaternion())).invert();
    }

    const ringMat = new THREE.MeshBasicMaterial({ color: TEAM_COLORS[team], transparent: true, opacity: 0.55, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 40), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    this.root.add(this.ring);

    const shieldMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), shieldMat);
    this.shield.position.y = 0.6;
    this.shield.visible = false;
    this.root.add(this.shield);

    this.playBase('Idle');
  }

  addTo(scene: THREE.Scene) {
    scene.add(this.root);
    scene.add(this.head);
  }

  removeFrom(scene: THREE.Scene) {
    scene.remove(this.root);
    scene.remove(this.head);
  }

  get position() {
    return this.root.position;
  }

  /** 몸통 중심 (조준용) */
  chest(out = new THREE.Vector3()) {
    return out.copy(this.root.position).add(new THREE.Vector3(0, 1.25, 0));
  }

  /** 눈 높이 */
  eye(out = new THREE.Vector3()) {
    return out.copy(this.root.position).add(new THREE.Vector3(0, 1.62, 0));
  }

  /** 피격 판정용 세로 캡슐 (하단, 상단) */
  capsule(): [THREE.Vector3, THREE.Vector3] {
    const p = this.root.position;
    return [new THREE.Vector3(p.x, p.y + 0.15, p.z), new THREE.Vector3(p.x, p.y + 1.95, p.z)];
  }

  playBase(name: string, fade = 0.2) {
    if (this.baseAnim === name || !this.actions[name]) return;
    const prev = this.actions[this.baseAnim];
    const next = this.actions[name];
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play();
    if (prev) prev.fadeOut(fade);
    this.baseAnim = name;
  }

  private setOverride(name: string | null) {
    if (this.overrideAnim === name) return;
    if (this.overrideAnim) this.actions[this.overrideAnim]?.fadeOut(0.25);
    this.overrideAnim = name;
    if (name) {
      const a = this.actions[name];
      a.reset().setEffectiveWeight(1).fadeIn(0.25).play();
      // 오버라이드 동안 기본 애니는 끈다
      if (this.baseAnim) this.actions[this.baseAnim].fadeOut(0.25);
      this.baseAnim = '';
    }
  }

  /** 상체 던지기 모션 */
  playThrow() {
    const a = this.actions.PunchUpper;
    if (!a) return;
    a.reset();
    a.setEffectiveTimeScale(2.2);
    a.setEffectiveWeight(4);
    a.play();
  }

  /** 피해 적용 후 실제 들어간 양 반환 */
  takeDamage(amount: number, now: number): number {
    if (!this.alive) return 0;
    const mult = this.kit ? this.kit.damageTakenMultiplier() : 1;
    const dealt = Math.min(this.hp, amount * mult);
    this.hp -= dealt;
    this.lastDamagedAt = now;
    if (dealt > 0) this.hitFlash = 0.18;
    if (this.hp <= 0.0001) {
      this.hp = 0;
      this.die(now);
    }
    return dealt;
  }

  die(now: number) {
    this.alive = false;
    this.deadAt = now;
    this.shield.visible = false;
    this.ring.visible = false;
    this.setOverride('Death');
  }

  respawn(pos: THREE.Vector3) {
    this.alive = true;
    this.hp = this.maxHp;
    this.root.position.copy(pos);
    this.velocityY = 0;
    this.groundY = 0;
    this.ring.visible = true;
    this.kit?.reset();
    this.setOverride(null);
    this.baseAnim = '';
    for (const a of Object.values(this.actions)) a.stop();
    this.playBase('Idle', 0);
  }

  update(dt: number, half: number) {
    const it = this.intent;
    if (this.alive) {
      this.kit?.update(dt);
      this.yaw = it.yaw;
      this.root.rotation.y = this.yaw;

      const speedMul = this.kit ? this.kit.moveSpeedMultiplier() : 1;
      let mx = it.moveX, mz = it.moveZ;
      const len = Math.hypot(mx, mz);
      if (len > 1) { mx /= len; mz /= len; }
      // 모델 정면 = +Z (yaw=0)
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const fx = sin, fz = cos; // forward
      const rx = -cos, rz = sin; // right
      const speed = CONFIG.moveSpeed * speedMul;
      const p = this.root.position;
      p.x += (fx * mz + rx * mx) * speed * dt;
      p.z += (fz * mz + rz * mx) * speed * dt;
      const lim = half - 1;
      p.x = THREE.MathUtils.clamp(p.x, -lim, lim);
      p.z = THREE.MathUtils.clamp(p.z, -lim, lim);

      // 점프 / 중력
      const onGround = this.groundY <= 0.0001;
      if (it.jump && onGround && speedMul > 0 && (this.kit?.canJump() ?? true)) this.velocityY = CONFIG.jumpVelocity;
      this.velocityY -= CONFIG.gravity * dt;
      this.groundY = Math.max(0, this.groundY + this.velocityY * dt);
      if (this.groundY === 0) this.velocityY = Math.max(0, this.velocityY);
      const lift = this.kit ? this.kit.heightOffset() : 0;
      p.y = this.groundY + lift;
      this.ring.position.y = 0.02 - p.y; // 링은 항상 바닥에

      // 애니메이션
      const ov = this.kit?.animOverride() ?? null;
      this.setOverride(ov);
      if (!ov) {
        const moving = len > 0.1 && speedMul > 0;
        if (this.groundY > 0.05 && lift < 0.05) this.playBase('Jump', 0.1);
        else if (moving) this.playBase(speedMul < 0.8 || lift > 0.05 ? 'Walk' : 'Run');
        else this.playBase('Idle');
        const base = this.actions[this.baseAnim];
        if (base && (this.baseAnim === 'Run' || this.baseAnim === 'Walk')) base.timeScale = mz < -0.1 ? -1 : 1;
      }

      const shieldOn = !!this.kit && this.kit.damageTakenMultiplier() < 1;
      this.shield.visible = shieldOn;
      if (shieldOn) (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(performance.now() / 180) * 0.05;
    } else {
      // 사망: 공중에 있었다면 떨어짐
      this.velocityY -= CONFIG.gravity * dt;
      this.root.position.y = Math.max(0, this.root.position.y + this.velocityY * dt);
    }

    this.mixer.update(dt);
    this.updateHead();

    // 피격 시 빨갛게
    if (this.hitFlash > 0 || this.flashOn) {
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      const k = this.hitFlash / 0.18;
      for (const m of this.flashMats) m.emissive.setRGB(0.9 * k, 0.05 * k, 0.05 * k);
      this.flashOn = this.hitFlash > 0;
    }
  }
  private flashOn = false;

  /** 원래 머리는 본 스케일로 숨기고, 그 자리에 아이콘 머리(앞면만 문양) */
  updateHead() {
    if (this.headBone) {
      this.headBone.scale.setScalar(0.001);
      this.model.updateMatrixWorld(true);
      const a = new THREE.Vector3().setFromMatrixPosition(this.headBone.matrixWorld);
      const q = this.headBone.getWorldQuaternion(new THREE.Quaternion()).multiply(this.headOffset);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      this.head.position.copy(a).addScaledVector(up, 0.15);
      this.head.quaternion.copy(q);
    } else {
      this.eye(this.head.position);
    }
  }

  setFirstPerson(fp: boolean) {
    this.model.visible = !fp;
    this.head.visible = !fp;
    this.ring.visible = !fp && this.alive;
    this.shield.visible = this.shield.visible && !fp;
  }
}
