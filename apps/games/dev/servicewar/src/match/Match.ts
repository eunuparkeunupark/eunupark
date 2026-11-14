import * as THREE from 'three';
import { CameraRig } from '../camera/CameraRig';
import { raySegmentDistance, segmentSegment } from '../combat/geometry';
import { Book } from '../combat/Projectile';
import { CONFIG } from '../config';
import type { Input } from '../core/Input';
import { BotController } from '../controllers/BotController';
import { PlayerController } from '../controllers/PlayerController';
import { Character, type Team } from '../entities/Character';
import { HEROES, heroById } from '../heroes/roster';
import { WHY_STUDY, WhyStudyKit } from '../heroes/whyStudy';
import type { Hud } from '../ui/Hud';
import { buildArena, spawnPoint } from '../world/Arena';
import { reportResult } from '../whygames';
import type { DamageKind, World } from './World';

export type MatchMode = 'practice' | '1v1' | '2v2' | '5v5';

export class Match implements World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 300);
  readonly characters: Character[] = [];
  time = 0;
  readonly player: Character;
  readonly rig: CameraRig;
  private playerCtrl: PlayerController;
  private bots = new Map<Character, BotController>();
  private books: Book[] = [];
  private spawns = new Map<Character, THREE.Vector3>();
  private pendingNumbers = new Map<Character, number>();
  private numberTimer = 0;
  private aimTarget: Character | null = null;
  ended = false;
  private endTimer = 0;
  private size = CONFIG.arenaSize;

  constructor(readonly mode: MatchMode, private input: Input, private hud: Hud, private onExit: () => void) {
    this.scene.add(this.camera);
    buildArena(this.scene, this.size);
    this.rig = new CameraRig(this.camera);

    const study = heroById('whystudy');
    this.player = this.addCharacter(new Character(study, 0, 'You', true), spawnPoint(0, 0, 1, this.size));

    if (mode === 'practice') {
      this.player.position.set(0, 0, -8);
      const looks = HEROES.filter((h) => h.id !== 'whystudy');
      const dummySpots = [new THREE.Vector3(-6, 0, 6), new THREE.Vector3(0, 0, 9), new THREE.Vector3(6, 0, 6)];
      dummySpots.forEach((p, i) => {
        const d = this.addCharacter(new Character(looks[i % looks.length], 1, `Dummy ${i + 1}`), p);
        d.dummy = true;
        d.intent.yaw = Math.PI;
        this.bots.set(d, new BotController(d, this, 'idle'));
      });
      const mover = this.addCharacter(new Character(looks[3], 1, 'Moving Dummy'), new THREE.Vector3(0, 0, 18));
      mover.dummy = true;
      mover.intent.yaw = Math.PI;
      this.bots.set(mover, new BotController(mover, this, 'strafe'));
      this.player.kit!.addUltCharge(100); // 연습모드는 궁 바로 사용 가능
    } else {
      const n = Number(mode[0]);
      for (let i = 1; i < n; i++) {
        const a = this.addCharacter(new Character(study, 0, `Ally ${i}`), spawnPoint(0, i, n, this.size));
        this.bots.set(a, new BotController(a, this, 'fight', 0.55));
      }
      for (let i = 0; i < n; i++) {
        const e = this.addCharacter(new Character(study, 1, `Enemy ${i + 1}`), spawnPoint(1, i, n, this.size));
        e.intent.yaw = Math.PI;
        this.bots.set(e, new BotController(e, this, 'fight', 0.5));
      }
      // 같은 시작 위치 기준 정렬
      this.player.position.copy(spawnPoint(0, 0, n, this.size));
    }

    this.rig.yaw = 0;
    this.rig.pitch = -0.05;
    this.playerCtrl = new PlayerController(this.player, input, this.rig, this);
    hud.showMatch(this);
  }

  private addCharacter(c: Character, pos: THREE.Vector3) {
    c.position.copy(pos);
    c.kit = new WhyStudyKit(c, this);
    c.addTo(this.scene);
    this.characters.push(c);
    this.spawns.set(c, pos.clone());
    return c;
  }

  setSensitivity(v: number) {
    this.playerCtrl.sensitivity = v;
  }

  // ---------- World ----------
  spawnBook(owner: Character, from: THREE.Vector3, dir: THREE.Vector3) {
    const b = new Book(owner, from, dir);
    this.books.push(b);
    this.scene.add(b.mesh);
    if (owner === this.player) this.rig.playThrow();
  }

  raycastEnemies(owner: Character, origin: THREE.Vector3, dir: THREE.Vector3, range: number, radius: number) {
    let best: { target: Character; dist: number } | null = null;
    for (const c of this.characters) {
      if (!c.alive || c.team === owner.team) continue;
      const [a, b] = c.capsule();
      const r = raySegmentDistance(origin, dir, range, a, b);
      const R = radius + CONFIG.characterRadius;
      if (r.dist < R) {
        // 캡슐 표면까지의 거리 (중심축 최근접점에서 되돌아감)
        const entry = Math.max(0, r.along - Math.sqrt(R * R - r.dist * r.dist));
        if (!best || entry < best.dist) best = { target: c, dist: entry };
      }
    }
    return best;
  }

  dealDamage(source: Character, target: Character, amount: number, kind: DamageKind) {
    const dealt = target.takeDamage(amount, this.time);
    if (dealt <= 0) return;
    if (kind === 'book') source.kit?.addUltCharge(dealt * CONFIG.ultChargePerDamage);
    if (source === this.player) {
      this.hud.hitMarker(!target.alive);
      this.pendingNumbers.set(target, (this.pendingNumbers.get(target) ?? 0) + dealt);
      if (kind === 'book') this.flushNumber(target);
    }
    if (target === this.player) this.hud.damageFlash();
    if (!target.alive) this.hud.killFeed(source, target);
  }

  private flushNumber(target: Character) {
    const v = this.pendingNumbers.get(target);
    if (!v) return;
    this.pendingNumbers.delete(target);
    const p = target.position.clone();
    p.y += 2.2;
    this.hud.damageNumber(p, this.camera, v);
  }

  // ---------- Loop ----------
  update(dt: number) {
    this.time += dt;
    if (this.player.alive) this.aimTarget = this.playerCtrl.update();
    else {
      this.player.intent.attack = this.player.intent.skill = this.player.intent.ult = false;
      this.player.intent.moveX = this.player.intent.moveZ = 0;
      this.rig.yaw -= this.input.mouseDX * this.playerCtrl.sensitivity;
    }
    for (const [, bot] of this.bots) bot.update(dt);
    for (const c of this.characters) c.update(dt, this.size / 2);
    this.separate();

    // 허수아비: 회복/부활
    for (const c of this.characters) {
      if (!c.dummy) continue;
      if (c.alive && this.time - c.lastDamagedAt > 3) c.hp = Math.min(c.maxHp, c.hp + 60 * dt);
      if (!c.alive && this.time - c.deadAt > 2.5) c.respawn(this.spawns.get(c)!);
    }

    this.updateBooks(dt);

    this.numberTimer += dt;
    if (this.numberTimer > 0.5) {
      this.numberTimer = 0;
      for (const t of [...this.pendingNumbers.keys()]) this.flushNumber(t);
    }

    // 카메라: 죽으면 살아있는 아군 관전
    let follow = this.player;
    if (!this.player.alive && this.time - this.player.deadAt > 2) {
      follow = this.characters.find((c) => c.team === 0 && c.alive) ?? this.player;
    }
    const fp = this.rig.firstPerson && follow === this.player && this.player.alive;
    for (const c of this.characters) c.setFirstPerson(fp && c === this.player);
    const kit = follow.kit as WhyStudyKit | null;
    const moving = Math.abs(follow.intent.moveX) + Math.abs(follow.intent.moveZ) > 0;
    this.rig.update(follow, dt, moving, (kit?.remind ?? 0) > 0, fp);

    this.checkEnd(dt);
    this.hud.updateMatch(this, follow, this.aimTarget);
  }

  private updateBooks(dt: number) {
    for (const b of this.books) {
      const prev = b.mesh.position.clone();
      b.update(dt);
      const cur = b.mesh.position;
      for (const c of this.characters) {
        if (!c.alive || c.team === b.owner.team) continue;
        const [a, top] = c.capsule();
        if (segmentSegment(prev, cur, a, top).dist < CONFIG.characterRadius + 0.2) {
          this.dealDamage(b.owner, c, WHY_STUDY.bookDamage, 'book');
          b.dead = true;
          break;
        }
      }
    }
    this.books = this.books.filter((b) => {
      if (b.dead) this.scene.remove(b.mesh);
      return !b.dead;
    });
  }

  /** 캐릭터끼리 겹치지 않게 */
  private separate() {
    const r2 = CONFIG.characterRadius * 2;
    for (let i = 0; i < this.characters.length; i++) {
      const a = this.characters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.characters.length; j++) {
        const b = this.characters[j];
        if (!b.alive) continue;
        const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.0001 && d < r2) {
          const push = (r2 - d) / 2;
          const nx = dx / d, nz = dz / d;
          const am = a.kit && a.kit.moveSpeedMultiplier() === 0 ? 0 : 1;
          const bm = b.kit && b.kit.moveSpeedMultiplier() === 0 ? 0 : 1;
          a.position.x -= nx * push * am * (bm ? 1 : 2);
          a.position.z -= nz * push * am * (bm ? 1 : 2);
          b.position.x += nx * push * bm * (am ? 1 : 2);
          b.position.z += nz * push * bm * (am ? 1 : 2);
        }
      }
    }
  }

  private checkEnd(dt: number) {
    if (this.mode === 'practice') return;
    if (this.ended) {
      this.endTimer += dt;
      return;
    }
    const alive = (t: Team) => this.characters.some((c) => c.team === t && c.alive);
    if (!alive(1) || !alive(0)) {
      this.ended = true;
      const win = !alive(1);
      this.input.unlock();
      reportResult(win);
      this.hud.showResult(win, () => this.onExit());
    }
  }

  leave() {
    this.onExit();
  }

  dispose() {
    this.input.unlock();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  }
}
